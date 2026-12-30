import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { asyncBufferFromFile, parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import type { Row } from '../../src/data/bulk.ts';

const BASE = 'https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/';
export const AGENT = { 'user-agent': 'brazil-grid-atlas/0.1' };
const CACHE = new URL('../../.cache/', import.meta.url);

/** Downloads a Parquet file once per version. null when ONS has not published it (yet). */
async function download(path: string): Promise<string | null> {
  // A dropped connection is tried again. A refusal is not.
  for (let left = 4, wait = 3000; ; left--, wait *= 2) {
    try { return await fetchFile(path); } catch (e) {
      if (left === 0 || /^HTTP/.test((e as Error).message)) throw e;
      console.log(`  ${path}: ${(e as Error).message}, trying again`);
      await new Promise(r => setTimeout(r, wait));
    }
  }
}

async function fetchFile(path: string): Promise<string | null> {
  await mkdir(CACHE, { recursive: true });
  const file = new URL(path.split('/').pop()! + '.parquet', CACHE);
  const tag = new URL(file.href + '.etag');
  const known = (await stat(file).catch(() => null)) && (await readFile(tag, 'utf8').catch(() => ''));
  const res = await fetch(`${BASE}${path}.parquet`, { headers: { ...AGENT, ...(known ? { 'if-none-match': known } : {}) }, signal: AbortSignal.timeout(240_000) });
  if (res.status === 304) { await res.body?.cancel(); return decode(file); }
  if (res.status === 403 || res.status === 404) {
    const body = await res.text();
    if (/NoSuchKey|<Code>AccessDenied/.test(body)) return null;
    throw new Error(`HTTP ${res.status}`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const part = new URL(file.href + '.part');
  const body = Buffer.from(await res.arrayBuffer());
  await writeFile(part, body);
  console.log(`  ${path.split('/').pop()} ${(body.length / 1e6).toFixed(1)} MB`);
  await rename(part, file);
  await writeFile(tag, res.headers.get('etag') ?? '');
  return decode(file);
}
const decode = (u: URL): string => decodeURIComponent(u.pathname).replace(/^\/(\w:)/, '$1');

export async function read(path: string, columns: string[]): Promise<Row[] | null> {
  const file = await download(path);
  if (!file) return null;
  const rows = (await parquetReadObjects({ file: await asyncBufferFromFile(file), columns, compressors })) as Row[];
  const missing = columns.filter(c => rows.length > 0 && !(c in rows[0]!));
  if (missing.length) throw new Error(`${path}: no column ${missing.join(', ')}`);
  return rows;
}

/** This year's file joined to last year's when the year is younger than `days`, or its file does not exist yet or is still empty. */
export async function readYear(stem: string, columns: string[], now: Date, days: number): Promise<Row[]> {
  const y = now.getUTCFullYear();
  const young = (now.getTime() - Date.UTC(y, 0, 1)) / 86400e3 < days;
  const current = await read(`${stem}_${y}`, columns);
  const before = young || !current?.length ? await read(`${stem}_${y - 1}`, columns) : null;
  const rows = [...(before ?? []), ...(current ?? [])];
  if (!rows.length) throw new Error(`${stem}: no file for ${y} or ${y - 1}`);
  return rows;
}
