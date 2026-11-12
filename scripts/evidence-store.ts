import { mkdir, readFile, open, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

/** Keep immutable, content-addressed receipts as well as a convenient latest copy.
 * A later pass never erases an earlier failed or inconclusive result.
 */
export async function storeEvidence(artifactDirectory: string, kind: string, report: unknown): Promise<{ sha256: string; historyPath: string; latestPath: string }> {
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(kind)) throw new Error('Invalid evidence kind');
  const serialized = JSON.stringify(report, (_, value) => typeof value === 'number' && !Number.isFinite(value) ? String(value) : value, 2);
  if (typeof serialized !== 'string') throw new TypeError('Evidence must be a JSON value');
  const body = serialized + '\n';
  const sha256 = createHash('sha256').update(body).digest('hex');
  const directory = join(artifactDirectory, 'history', kind);
  await mkdir(directory, { recursive: true });
  const historyPath = join(directory, `${sha256}.json`);
  let exists = false;
  try { const previous = await readFile(historyPath, 'utf8'); if (previous !== body) throw new Error('Immutable evidence content differs from its digest'); exists = true; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  async function durableTemporary(directory: string): Promise<string> {
    const temporary = join(directory, `.${kind}-${randomUUID()}.tmp`);
    const handle = await open(temporary, 'wx');
    try { await handle.writeFile(body); await handle.sync(); } finally { await handle.close(); }
    return temporary;
  }
  if (!exists) await rename(await durableTemporary(directory), historyPath);
  const latestPath = join(artifactDirectory, `${kind}.json`);
  await rename(await durableTemporary(artifactDirectory), latestPath);
  for (const directoryPath of [directory, artifactDirectory]) {
    try { const directoryHandle = await open(directoryPath, 'r'); try { await directoryHandle.sync(); } finally { await directoryHandle.close(); } }
    catch (error) { if (!['EISDIR', 'EPERM', 'EACCES', 'EINVAL', 'ENOTSUP'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error; }
  }
  return { sha256, historyPath, latestPath };
}
