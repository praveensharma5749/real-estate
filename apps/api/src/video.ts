import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ffmpegPath from "ffmpeg-static";
import ffprobe from "ffprobe-static";
import sharp from "sharp";

/** LST-019 limits */
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 120;
export const VIDEO_MIME = ["video/mp4", "video/quicktime", "video/webm"];
export const AI_FRAMES = 8;

const run = (bin: string, args: string[]) => new Promise<string>((res, rej) =>
  execFile(bin, args, { maxBuffer: 10 * 1024 * 1024, windowsHide: true }, (e, out) => (e ? rej(e) : res(out))));

export interface Probe { duration: number; width: number; height: number }

/** Reads length and size; null when the file is not a video ffprobe understands. */
export async function probe(file: string): Promise<Probe | null> {
  try {
    const out = JSON.parse(await run(ffprobe.path, ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", file]));
    const v = (out.streams ?? []).find((s: { codec_type?: string }) => s.codec_type === "video");
    const duration = Number(out.format?.duration ?? v?.duration);
    if (!v || !Number.isFinite(duration) || duration <= 0) return null;
    return { duration, width: Number(v.width), height: Number(v.height) };
  } catch { return null; }
}

export async function tempDir() { return mkdtemp(join(tmpdir(), "re-video-")); }
export async function writeTemp(dir: string, name: string, data: Buffer) { const p = join(dir, name); await writeFile(p, data); return p; }
export async function removeDir(dir: string) { await rm(dir, { recursive: true, force: true }); }

/**
 * A 720p H.264 MP4 that plays in every browser, without metadata (location data removed), a poster frame (WebP)
 * and AI_FRAMES evenly spaced frames for the AI check.
 */
export async function processVideo(dir: string, input: string, duration: number) {
  const out = join(dir, "out.mp4");
  await run(ffmpegPath as unknown as string, ["-y", "-i", input, "-map_metadata", "-1", "-map", "0:v:0", "-map", "0:a:0?",
    "-vf", "scale=-2:'min(720,ih)':force_divisible_by=2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", out]);
  const posterAt = Math.min(1, duration / 2);
  await run(ffmpegPath as unknown as string, ["-y", "-ss", String(posterAt), "-i", out, "-frames:v", "1", join(dir, "poster.png")]);
  const frames = await extractFrames(dir, out, duration);
  const poster = await sharp(await readFile(join(dir, "poster.png"))).resize(1280, 720, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  const mp4 = await readFile(out);
  const meta = await probe(out);
  return { mp4, poster, frames, width: meta?.width ?? null, height: meta?.height ?? null };
}

/** AI_FRAMES evenly spaced frames (WebP) for the AI check (LST-020). */
export async function extractFrames(dir: string, file: string, duration: number) {
  await run(ffmpegPath as unknown as string, ["-y", "-i", file, "-vf", `fps=${AI_FRAMES}/${Math.max(duration, 0.1)},scale=768:-2`, "-frames:v", String(AI_FRAMES), join(dir, "f%02d.png")]);
  const names = (await readdir(dir)).filter((f) => /^f\d+\.png$/.test(f)).sort();
  return Promise.all(names.map(async (f) => sharp(await readFile(join(dir, f))).webp({ quality: 75 }).toBuffer()));
}
