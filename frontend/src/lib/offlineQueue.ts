export interface OfflineLogItem {
  client_offline_id: string;
  log_date: string;
  revenue_ngn: string;
  expense_ngn: string;
  notes: string;
  queued_at: string;
}

const QUEUE_KEY = "fleetlog_offline_queue_v1";

export function loadOfflineQueue(): OfflineLogItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineLogItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function enqueueOfflineLog(item: OfflineLogItem): OfflineLogItem[] {
  const current = loadOfflineQueue();
  const next = [item, ...current];
  saveOfflineQueue(next);
  return next;
}

export function removeSyncedOfflineLogs(syncedIds: string[]): OfflineLogItem[] {
  if (syncedIds.length === 0) return loadOfflineQueue();
  const set = new Set(syncedIds);
  const next = loadOfflineQueue().filter((item) => !set.has(item.client_offline_id));
  saveOfflineQueue(next);
  return next;
}

export function generateOfflineId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `off-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
