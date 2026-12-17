import { getWorkerAuthToken } from '@/lib/appwrite';
import { SPORTS_API } from '@/lib/sports';

const WORKER = SPORTS_API.replace(/\/sports$/, '');

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = await getWorkerAuthToken();
  const res = await fetch(SPORTS_API + path, {
    method,
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json as T;
}

// Shrinks a phone photo to at most 900px on its long side (JPEG) before
// upload, so squads of 10+ photos stay quick to load on mobile data.
async function shrink(file: File, max = 900): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob || file;
  } catch {
    return file;
  }
}

// Uploads through the site's existing image upload (POST /cdn/articles)
// and returns the key the sports API stores as a photo or crest.
export async function uploadImage(file: File, max = 900): Promise<string> {
  const token = await getWorkerAuthToken();
  const fd = new FormData();
  fd.append('file', await shrink(file, max), 'photo.jpg');
  const res = await fetch(WORKER + '/cdn/articles', { method: 'POST', headers: token ? { Authorization: 'Bearer ' + token } : {}, body: fd });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.fileId) throw new Error(json.error || 'Upload failed');
  return json.fileId as string;
}
