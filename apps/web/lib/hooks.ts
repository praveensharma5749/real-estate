"use client";
import { useEffect, useState } from "react";
import { api } from "./api";
import type { Meta } from "./types";

let metaPromise: Promise<Meta> | null = null;
/** Master data, loaded once per page load. */
export function useMeta() {
  const [meta, setMeta] = useState<Meta | null>(null);
  useEffect(() => {
    metaPromise ??= api<Meta>("/meta").catch((e) => { metaPromise = null; throw e; });
    metaPromise.then(setMeta, () => {});
  }, []);
  return meta;
}

export interface StateRow { id: number; code: string; name: string }
export interface CityRow { id: number; name: string; centreLat: number | null; centreLng: number | null }
export interface LocalityRow { id: number; name: string }

/** Cached cascading lookups (LST-004). */
const cache = new Map<string, Promise<unknown>>();
export function useLookup<T>(path: string | null) {
  const [rows, setRows] = useState<T[] | null>(null);
  useEffect(() => {
    if (!path) { setRows(null); return; }
    let live = true;
    if (!cache.has(path)) cache.set(path, api<T[]>(path).catch((e) => { cache.delete(path); throw e; }));
    (cache.get(path) as Promise<T[]>).then((r) => live && setRows(r), () => live && setRows([]));
    return () => { live = false; };
  }, [path]);
  return rows;
}

export function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
