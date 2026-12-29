import type { Env } from './env';

export type StorageBackend = 'r2' | 'd1';

export interface StoredMedia {
  body: ArrayBuffer | ReadableStream;
  mimeType: string;
  size?: number;
}

export function activeStorageBackend(env: Env): StorageBackend {
  return env.PHOTOS_BUCKET ? 'r2' : 'd1';
}

export async function putPhotoBinary(
  env: Env,
  storageKey: string,
  bytes: ArrayBuffer,
  mimeType: string
): Promise<StorageBackend> {
  if (env.PHOTOS_BUCKET) {
    await env.PHOTOS_BUCKET.put(storageKey, bytes, {
      httpMetadata: {
        contentType: mimeType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
    return 'r2';
  }

  // Transparent D1 fallback when R2 is not yet enabled on the Cloudflare account
  await env.DB.prepare(
    'INSERT OR REPLACE INTO photo_blobs (storage_key, data, mime_type) VALUES (?, ?, ?)'
  )
    .bind(storageKey, new Uint8Array(bytes), mimeType)
    .run();
  return 'd1';
}

export async function getPhotoBinary(
  env: Env,
  storageKey: string,
  backend?: string
): Promise<StoredMedia | null> {
  if (env.PHOTOS_BUCKET && backend !== 'd1') {
    const obj = await env.PHOTOS_BUCKET.get(storageKey);
    if (obj) {
      return {
        body: obj.body,
        mimeType: obj.httpMetadata?.contentType || 'image/webp',
        size: obj.size,
      };
    }
  }

  const row = await env.DB.prepare(
    'SELECT data, mime_type FROM photo_blobs WHERE storage_key = ? LIMIT 1'
  )
    .bind(storageKey)
    .first<{ data: number[] | ArrayBuffer | Uint8Array; mime_type: string }>();

  if (row && row.data) {
    let buffer: ArrayBuffer;
    if (row.data instanceof ArrayBuffer) {
      buffer = row.data;
    } else if (row.data instanceof Uint8Array) {
      buffer = row.data.buffer.slice(row.data.byteOffset, row.data.byteOffset + row.data.byteLength) as ArrayBuffer;
    } else {
      buffer = new Uint8Array(row.data).buffer;
    }
    return {
      body: buffer,
      mimeType: row.mime_type || 'image/webp',
      size: buffer.byteLength,
    };
  }

  // Last resort check R2 if backend was marked d1 but already migrated
  if (env.PHOTOS_BUCKET) {
    const obj = await env.PHOTOS_BUCKET.get(storageKey);
    if (obj) {
      return {
        body: obj.body,
        mimeType: obj.httpMetadata?.contentType || 'image/webp',
        size: obj.size,
      };
    }
  }

  return null;
}

export async function deletePhotoBinary(
  env: Env,
  storageKey: string,
  backend?: string
): Promise<void> {
  if (env.PHOTOS_BUCKET && backend !== 'd1') {
    await env.PHOTOS_BUCKET.delete(storageKey);
  }
  await env.DB.prepare('DELETE FROM photo_blobs WHERE storage_key = ?').bind(storageKey).run();
}

export async function migrateD1BlobsToR2(env: Env): Promise<{ migrated: number }> {
  if (!env.PHOTOS_BUCKET) {
    throw new Error('R2 bucket binding PHOTOS_BUCKET is not configured.');
  }
  const { results } = await env.DB.prepare(
    'SELECT storage_key, data, mime_type FROM photo_blobs LIMIT 100'
  ).all<{ storage_key: string; data: number[] | Uint8Array; mime_type: string }>();

  let migrated = 0;
  for (const row of results) {
    const bytes = row.data instanceof Uint8Array ? row.data : new Uint8Array(row.data);
    await env.PHOTOS_BUCKET.put(row.storage_key, bytes, {
      httpMetadata: {
        contentType: row.mime_type || 'image/webp',
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
    await env.DB.prepare("UPDATE photos SET storage_backend = 'r2' WHERE storage_key = ?")
      .bind(row.storage_key)
      .run();
    await env.DB.prepare('DELETE FROM photo_blobs WHERE storage_key = ?')
      .bind(row.storage_key)
      .run();
    migrated++;
  }
  return { migrated };
}
