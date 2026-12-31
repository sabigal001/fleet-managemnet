export interface QueuedReceipt {
  name: string;
  type: string;
  blob: Blob;
}

export interface OfflineLogItem {
  client_offline_id: string;
  truck_id?: number;
  title: string;
  origin: string;
  destination: string;
  log_date: string;
  revenue_ngn: string;
  expense_ngn: string;
  notes: string;
  custom_data?: Record<string, string>;
  queued_at: string;
  receipts?: QueuedReceipt[];
}

const DB_NAME = "fleetlog_offline_db";
const STORE_NAME = "queued_logs";
const FALLBACK_KEY = "fleetlog_offline_queue_v2";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "client_offline_id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadOfflineQueue(): Promise<OfflineLogItem[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const items = (req.result as OfflineLogItem[]) || [];
        items.sort((a, b) => (b.queued_at || "").localeCompare(a.queued_at || ""));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
}

export async function enqueueOfflineLog(item: OfflineLogItem): Promise<OfflineLogItem[]> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      const list = raw ? (JSON.parse(raw) as OfflineLogItem[]) : [];
      const lite = { ...item, receipts: [] };
      localStorage.setItem(FALLBACK_KEY, JSON.stringify([lite, ...list]));
    } catch {
      // ignore
    }
  }
  return loadOfflineQueue();
}

export async function removeSyncedOfflineLogs(syncedIds: string[]): Promise<OfflineLogItem[]> {
  if (syncedIds.length === 0) return loadOfflineQueue();
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      syncedIds.forEach((id) => store.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      const list = raw ? (JSON.parse(raw) as OfflineLogItem[]) : [];
      const set = new Set(syncedIds);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(list.filter((i) => !set.has(i.client_offline_id))));
    } catch {
      // ignore
    }
  }
  return loadOfflineQueue();
}

export function generateOfflineId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `off-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
