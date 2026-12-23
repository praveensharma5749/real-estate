import { createClient } from "@supabase/supabase-js";

export const BUCKET_IMAGES = "listing-images";
export const BUCKET_DOCS = "listing-documents";

/** Private file storage; files are served only through the API's ownership checks. */
export interface FileStore {
  put(bucket: string, path: string, data: Buffer, contentType: string): Promise<void>;
  get(bucket: string, path: string): Promise<Buffer | null>;
  remove(bucket: string, paths: string[]): Promise<void>;
}

export async function supabaseStore(url: string, serviceKey: string): Promise<FileStore> {
  const sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  for (const b of [BUCKET_IMAGES, BUCKET_DOCS]) {
    const { error } = await sb.storage.createBucket(b, { public: false });
    if (error && !/exist/i.test(error.message)) throw new Error(`Cannot create bucket ${b}: ${error.message}`);
  }
  return {
    async put(bucket, path, data, contentType) {
      const { error } = await sb.storage.from(bucket).upload(path, data, { contentType, upsert: true });
      if (error) throw new Error(`Upload failed: ${error.message}`);
    },
    async get(bucket, path) {
      const { data, error } = await sb.storage.from(bucket).download(path);
      if (error || !data) return null;
      return Buffer.from(await data.arrayBuffer());
    },
    async remove(bucket, paths) {
      for (let i = 0; i < paths.length; i += 100) await sb.storage.from(bucket).remove(paths.slice(i, i + 100));
    },
  };
}

export function memoryStore(): FileStore & { files: Map<string, Buffer> } {
  const files = new Map<string, Buffer>();
  return {
    files,
    async put(b, p, d) { files.set(`${b}/${p}`, d); },
    async get(b, p) { return files.get(`${b}/${p}`) ?? null; },
    async remove(b, ps) { for (const p of ps) files.delete(`${b}/${p}`); },
  };
}
