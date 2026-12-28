import type { Product } from '@craftiful/shared';

/** The finished product: one round pin, or a sheet with every sticker in the set. */
export function ProductPreview({ product, url, pieces = 1 }: { product: Product; url: string | null; pieces?: number }) {
  if (!url) return null;
  if (product === 'pin') {
    return (
      <div className="pin-mock">
        <img src={url} alt="Your finished pin" />
      </div>
    );
  }
  const columns = Math.ceil(Math.sqrt(pieces));
  return (
    <div className="sticker-sheet" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }} role="img" aria-label={`Preview: ${pieces} stickers`}>
      {Array.from({ length: pieces }, (_, i) => (
        <img key={i} src={url} alt="" />
      ))}
    </div>
  );
}
