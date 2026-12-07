// Bundles the Express app (and the TypeScript shared package) into one ESM file for Vercel.
// Output: dist/app.mjs, whose default export is the Express app (the Vercel entrypoint).
import { build } from 'esbuild';

await build({
  entryPoints: ['src/app.ts'],
  outfile: 'dist/app.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  // Some bundled CommonJS dependencies call require(); give ESM output a working require.
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info',
});
