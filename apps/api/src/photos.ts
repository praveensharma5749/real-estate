import sharp from "sharp";

/**
 * LST-016: 64-bit difference hash ("fingerprint") as a string of 64 '0'/'1' (stored as bit(64)).
 * Grayscale, squeezed to 9×8; each bit says whether a pixel is brighter than its right neighbour.
 * Resizing, re-saving and format changes keep it the same or within a few bits.
 */
export async function fingerprint(img: Buffer): Promise<string> {
  const px = await sharp(img).rotate().grayscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  let bits = "";
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += px[y * 9 + x] > px[y * 9 + x + 1] ? "1" : "0";
  return bits;
}

/**
 * LST-017: sharpness = variance of the Laplacian ÷ variance of brightness × 100, on a grayscale copy at most
 * 1024 px. Dividing by the brightness variance keeps dark or low-contrast but sharp photos from looking blurry.
 * Measured (CHG-003): sharp photos 10–38, slightly soft 3–5, blurred 0.2–1.8, a blank image 0.
 */
export async function sharpness(img: Buffer): Promise<number> {
  const { data, info } = await sharp(img).rotate().grayscale()
    .resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let gs = 0, gq = 0;
  for (const v of data) { gs += v; gq += v * v; }
  const gMean = gs / data.length, gVar = gq / data.length - gMean * gMean;
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const v = data[i - w] + data[i + w] + data[i - 1] + data[i + 1] - 4 * data[i];
    sum += v; sq += v * v; n++;
  }
  if (!n || gVar < 1) return 0;
  const lapVar = sq / n - (sum / n) ** 2;
  return Math.round((lapVar / gVar) * 1000) / 10;
}
