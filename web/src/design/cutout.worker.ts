import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import type { InferenceSession } from 'onnxruntime-web/wasm';
import { MODEL_SIZE, applyMask, cutPlainBackground, hasTransparency, toModelInput, trim, type Pixels, type Trimmed } from './cutout';

export type CutoutRequest = { id: number; pixels: Pixels };
/** pixels is null when no background could be separated from the design. */
export type CutoutReply = { id: number; pixels: Trimmed | null } | { id: number; error: string };

const scope = self as unknown as {
  onmessage: (e: MessageEvent<CutoutRequest>) => void;
  postMessage: (reply: CutoutReply, transfer?: Transferable[]) => void;
};

let loading: Promise<{ ort: typeof import('onnxruntime-web/wasm'); session: InferenceSession }> | null = null;

/** The model (about 30 MB with its runtime) is only downloaded when a photo or busy background needs it. */
function loadModel() {
  loading ??= (async () => {
    const ort = await import('onnxruntime-web/wasm');
    ort.env.wasm.numThreads = 1; // more threads need special hosting headers
    ort.env.wasm.wasmPaths = { wasm: wasmUrl };
    const res = await fetch('/models/background-removal.bin');
    if (!res.ok || !res.body) throw new Error(`Model download failed (${res.status})`);
    const model = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const session = await ort.InferenceSession.create(model);
    return { ort, session };
  })().catch((err) => {
    loading = null; // let the buyer try again
    throw err;
  });
  return loading;
}

async function cut(px: Pixels): Promise<Trimmed | null> {
  if (hasTransparency(px) || cutPlainBackground(px)) return trim(px);
  const { ort, session } = await loadModel();
  const input = new ort.Tensor('float32', toModelInput(px), [1, 3, MODEL_SIZE, MODEL_SIZE]);
  const result = await session.run({ [session.inputNames[0]]: input });
  const mask = result[session.outputNames[0]].data as Float32Array;
  return applyMask(px, mask) ? trim(px) : null;
}

scope.onmessage = async ({ data: { id, pixels } }) => {
  try {
    const out = await cut(pixels);
    scope.postMessage({ id, pixels: out }, out ? [out.data.buffer] : []);
  } catch (err) {
    console.error('Background removal failed', err);
    scope.postMessage({ id, error: String(err) });
  }
};
