import { api } from './api';
import type { TripDetailResponse } from '../types';

const DB_NAME = 'travel-diary-offline-v1';
const QUEUE_STORE = 'queue';
const CACHE_STORE = 'trip_cache';

export type OfflineTask =
  | {
      id: string;
      type: 'update_day';
      dayId: string;
      payload: Record<string, unknown>;
      createdAt: string;
      label: string;
    }
  | {
      id: string;
      type: 'create_day';
      tripId: string;
      payload: Record<string, unknown>;
      createdAt: string;
      label: string;
    }
  | {
      id: string;
      type: 'upload_photo';
      dayId: string;
      blob: Blob;
      meta: {
        filename: string;
        caption?: string;
        lat?: number | null;
        lng?: number | null;
        taken_at?: string | null;
        width?: number | null;
        height?: number | null;
        apply_gps_to_day?: boolean;
      };
      createdAt: string;
      label: string;
    };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(CACHE_STORE)) {
        db.createObjectStore(CACHE_STORE, { keyPath: 'slug' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function cacheTripOffline(slug: string, data: TripDetailResponse): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, 'readwrite');
      tx.objectStore(CACHE_STORE).put({ slug, data, cachedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore IndexedDB errors in private browsing
  }
}

export async function getCachedTripOffline(slug: string): Promise<TripDetailResponse | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, 'readonly');
      const req = tx.objectStore(CACHE_STORE).get(slug);
      req.onsuccess = () => resolve(req.result?.data ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function enqueueOfflineTask(task: OfflineTask): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    tx.objectStore(QUEUE_STORE).put(task);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listOfflineTasks(): Promise<OfflineTask[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readonly');
      const req = tx.objectStore(QUEUE_STORE).getAll();
      req.onsuccess = () => {
        const items = (req.result as OfflineTask[]) || [];
        items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removeOfflineTask(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    tx.objectStore(QUEUE_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function flushOfflineQueue(): Promise<{ synced: number; failed: number }> {
  const tasks = await listOfflineTasks();
  let synced = 0;
  let failed = 0;

  for (const task of tasks) {
    try {
      if (task.type === 'update_day') {
        await api.updateDay(task.dayId, task.payload);
      } else if (task.type === 'create_day') {
        await api.createDay(task.tripId, task.payload as Parameters<typeof api.createDay>[1]);
      } else if (task.type === 'upload_photo') {
        await api.uploadPhoto(task.dayId, task.blob, task.meta);
      }
      await removeOfflineTask(task.id);
      synced++;
    } catch {
      failed++;
    }
  }

  return { synced, failed };
}
