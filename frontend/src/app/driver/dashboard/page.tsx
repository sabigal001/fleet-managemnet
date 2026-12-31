"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  Send,
  Camera,
  X,
  Calendar,
} from "lucide-react";
import { apiRequest, apiUpload, clearToken, getToken } from "@/lib/api";
import { formatNaira } from "@/lib/format";
import { compressReceiptImage } from "@/lib/imageCompress";
import {
  enqueueOfflineLog,
  generateOfflineId,
  loadOfflineQueue,
  removeSyncedOfflineLogs,
  type OfflineLogItem,
} from "@/lib/offlineQueue";
import { TruckBadge } from "@/components/TruckBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { CustomFieldsInput, type CustomFieldDef } from "@/components/CustomFieldsInput";

interface AssignedTruck {
  id: number;
  plate_number: string;
  color: string | null;
}

interface DriverInfo {
  id: number;
  full_name: string;
  phone: string;
  company_name: string;
  company_code: string;
  assigned_trucks?: AssignedTruck[];
  assigned_truck: AssignedTruck | null;
}

interface ReceiptInfo {
  id: number;
  url: string;
  original_name: string;
}

interface DriverLog {
  id: number;
  plate_number: string;
  truck_color: string | null;
  title: string;
  origin?: string;
  destination?: string;
  log_date: string;
  revenue_ngn: string;
  expense_ngn: string;
  net_profit_ngn: string;
  notes: string;
  custom_data?: Record<string, string>;
  logged_by_admin_email?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejection_reason: string;
  receipts: ReceiptInfo[];
}

interface PendingReceipt {
  id: string;
  file: File;
  previewUrl: string;
}

export default function DriverDashboardPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [driver, setDriver] = useState<DriverInfo | null>(null);
  const [selectedTruckId, setSelectedTruckId] = useState<number | null>(null);
  const [logs, setLogs] = useState<DriverLog[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineLogItem[]>([]);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Form fields
  const [customFields, setCustomFields] = useState<CustomFieldDef[]>([]);
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const [title, setTitle] = useState("");
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [logDate, setLogDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [revenue, setRevenue] = useState("");
  const [expense, setExpense] = useState("");
  const [notes, setNotes] = useState("");
  const [receipts, setReceipts] = useState<PendingReceipt[]>([]);
  const [compressing, setCompressing] = useState(false);
  const [banner, setBanner] = useState<{ text: string; tone: "ok" | "offline" | "err" } | null>(null);
  const [sending, setSending] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const assignedTrucks: AssignedTruck[] =
    driver?.assigned_trucks && driver.assigned_trucks.length > 0
      ? driver.assigned_trucks
      : driver?.assigned_truck
      ? [driver.assigned_truck]
      : [];

  const loadDriverData = useCallback(async () => {
    try {
      const [meRes, logsRes] = await Promise.all([
        apiRequest<{ driver: DriverInfo; custom_fields?: CustomFieldDef[] }>("/api/driver/me/", { role: "driver" }),
        apiRequest<{ logs: DriverLog[] }>("/api/driver/logs/", { role: "driver" }),
      ]);
      const list =
        meRes.driver.assigned_trucks && meRes.driver.assigned_trucks.length > 0
          ? meRes.driver.assigned_trucks
          : meRes.driver.assigned_truck
          ? [meRes.driver.assigned_truck]
          : [];
      if (list.length === 0) {
        router.replace("/driver/claim-truck");
        return;
      }
      setDriver(meRes.driver);
      setCustomFields(meRes.custom_fields || []);
      setSelectedTruckId((prev) => (prev && list.some((t) => t.id === prev) ? prev : list[0].id));
      setLogs(logsRes.logs);
      try {
        localStorage.setItem("fleetlog_cached_driver", JSON.stringify(meRes.driver));
        localStorage.setItem("fleetlog_cached_custom_fields", JSON.stringify(meRes.custom_fields || []));
      } catch {
        // ignore
      }
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        clearToken("driver");
        router.replace("/driver/login");
      } else {
        try {
          const cached = localStorage.getItem("fleetlog_cached_driver");
          if (cached) {
            const parsed = JSON.parse(cached) as DriverInfo;
            setDriver(parsed);
            const first = parsed.assigned_trucks?.[0] ?? parsed.assigned_truck;
            if (first) setSelectedTruckId(first.id);
          }
          const cachedFields = localStorage.getItem("fleetlog_cached_custom_fields");
          if (cachedFields) setCustomFields(JSON.parse(cachedFields));
        } catch {
          // ignore
        }
      }
    }
  }, [router]);

  const syncQueue = useCallback(async () => {
    const queue = await loadOfflineQueue();
    if (queue.length === 0 || !getToken("driver")) return;
    setSyncing(true);
    const syncedIds: string[] = [];

    for (const item of queue) {
      try {
        const fd = new FormData();
        fd.append("client_offline_id", item.client_offline_id);
        if (item.truck_id) fd.append("truck_id", String(item.truck_id));
        fd.append("title", item.title || "Offline Log");
        fd.append("origin", item.origin || "");
        fd.append("destination", item.destination || "");
        fd.append("log_date", item.log_date);
        fd.append("revenue_ngn", item.revenue_ngn);
        fd.append("expense_ngn", item.expense_ngn);
        fd.append("notes", item.notes || "Submitted offline");
        if (item.custom_data) {
          fd.append("custom_data", JSON.stringify(item.custom_data));
        }
        if (item.receipts && item.receipts.length > 0) {
          for (const r of item.receipts) {
            fd.append("receipts", r.blob, r.name);
          }
        }
        await apiUpload("/api/driver/logs/", fd, "driver");
        syncedIds.push(item.client_offline_id);
      } catch {
        // Keep failed items queued safely for next retry
      }
    }

    const remaining = await removeSyncedOfflineLogs(syncedIds);
    setOfflineQueue(remaining);
    if (syncedIds.length > 0) {
      setBanner({ text: `Synced ${syncedIds.length} offline log(s) to Admin!`, tone: "ok" });
      await loadDriverData();
    }
    setSyncing(false);
  }, [loadDriverData]);

  useEffect(() => {
    if (!getToken("driver")) {
      router.replace("/driver/login");
      return;
    }
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    loadOfflineQueue().then(setOfflineQueue);
    loadDriverData().then(() => {
      if (navigator.onLine) syncQueue();
    });

    const onOnline = () => {
      setOnline(true);
      syncQueue();
    };
    const onOffline = () => setOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [loadDriverData, router, syncQueue]);

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files || []);
    if (rawFiles.length === 0) return;
    setCompressing(true);
    try {
      const processed: PendingReceipt[] = [];
      for (const f of rawFiles) {
        const compressed = await compressReceiptImage(f);
        processed.push({
          id: generateOfflineId(),
          file: compressed,
          previewUrl: URL.createObjectURL(compressed),
        });
      }
      setReceipts((prev) => [...prev, ...processed]);
    } finally {
      setCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const removePendingReceipt = (id: string) => {
    setReceipts((prev) => {
      const target = prev.find((r) => r.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((r) => r.id !== id);
    });
  };

  const clearForm = () => {
    setTitle("");
    setOrigin("");
    setDestination("");
    setLogDate(new Date().toISOString().slice(0, 10));
    setRevenue("");
    setExpense("");
    setNotes("");
    setCustomValues({});
    receipts.forEach((r) => URL.revokeObjectURL(r.previewUrl));
    setReceipts([]);
  };

  const handleSubmitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

    if (!title.trim()) {
      setBanner({ text: "Please enter a short Trip / Log Title.", tone: "err" });
      return;
    }
    if (!origin.trim() || !destination.trim()) {
      setBanner({ text: "Please enter both Origin and Destination.", tone: "err" });
      return;
    }
    if (notes.trim().length < 3) {
      setBanner({ text: "Notes are required — describe the route, fuel stop, or repairs.", tone: "err" });
      return;
    }
    for (const cf of customFields.filter((f) => f.is_active && f.is_required)) {
      if (!(customValues[cf.field_key] || "").trim()) {
        setBanner({ text: `"${cf.label}" is required.`, tone: "err" });
        return;
      }
    }
    const revNum = Number(revenue);
    const expNum = Number(expense || "0");
    if (!revenue || Number.isNaN(revNum) || revNum < 0) {
      setBanner({ text: "Enter a valid revenue amount.", tone: "err" });
      return;
    }
    if (Number.isNaN(expNum) || expNum < 0) {
      setBanner({ text: "Enter a valid expense amount.", tone: "err" });
      return;
    }

    const offlineId = generateOfflineId();
    const queueLocally = async () => {
      const queuedReceipts = receipts.map((r) => ({
        name: r.file.name,
        type: r.file.type || "image/jpeg",
        blob: r.file,
      }));
      const next = await enqueueOfflineLog({
        client_offline_id: offlineId,
        truck_id: selectedTruckId ?? undefined,
        title: title.trim(),
        origin: origin.trim(),
        destination: destination.trim(),
        log_date: logDate,
        revenue_ngn: String(revNum),
        expense_ngn: String(expNum),
        notes: notes.trim(),
        custom_data: customValues,
        queued_at: new Date().toISOString(),
        receipts: queuedReceipts,
      });
      setOfflineQueue(next);
      clearForm();
      setBanner({
        text: "Saved Offline (with receipts) — Will Auto-Sync when signal returns.",
        tone: "offline",
      });
    };

    if (!navigator.onLine) {
      await queueLocally();
      return;
    }

    setSending(true);
    try {
      const fd = new FormData();
      fd.append("client_offline_id", offlineId);
      if (selectedTruckId) fd.append("truck_id", String(selectedTruckId));
      fd.append("title", title.trim());
      fd.append("origin", origin.trim());
      fd.append("destination", destination.trim());
      fd.append("log_date", logDate);
      fd.append("revenue_ngn", String(revNum));
      fd.append("expense_ngn", String(expNum));
      fd.append("notes", notes.trim());
      fd.append("custom_data", JSON.stringify(customValues));
      for (const r of receipts) {
        fd.append("receipts", r.file, r.file.name);
      }

      await apiUpload("/api/driver/logs/", fd, "driver");
      clearForm();
      setBanner({ text: "Log & receipts sent to Admin successfully!", tone: "ok" });
      await loadDriverData();
    } catch {
      await queueLocally();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-slate-50 pb-12">
      <header className="sticky top-0 z-30 glass-header">
        <div className="max-w-xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">{driver?.full_name || "Driver"}</p>
            <div className="flex items-center gap-1.5 text-[11px]">
              {online ? (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <Wifi className="w-3 h-3" /> Online
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <WifiOff className="w-3 h-3" /> Offline Mode
                </span>
              )}
              {driver?.company_code && (
                <span className="text-slate-500 font-mono">• {driver.company_code}</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              clearToken("driver");
              router.push("/driver/login");
            }}
            aria-label="Log out"
            className="p-2.5 rounded-xl border border-slate-700 text-slate-300 hover:text-white"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-5 space-y-5">
        {/* Truck Selector / Toggle (supports 1 or 2+ assigned trucks!) */}
        {assignedTrucks.length > 0 && (
          <div className="rounded-2xl border border-slate-800 bg-card p-4 space-y-2.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              {assignedTrucks.length > 1 ? "Select Truck for This Log" : "Assigned Truck (Locked)"}
            </p>
            <div className="flex flex-wrap gap-2">
              {assignedTrucks.map((t) => {
                const active = t.id === selectedTruckId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTruckId(t.id)}
                    className={`rounded-xl p-0.5 border-2 transition-colors ${
                      active ? "border-emerald-500" : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    <TruckBadge plateNumber={t.plate_number} color={t.color} size="lg" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {banner && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-semibold ${
              banner.tone === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : banner.tone === "offline"
                ? "border-sky-500/40 bg-sky-500/10 text-sky-200"
                : "border-red-500/40 bg-red-500/10 text-red-300"
            }`}
          >
            {banner.text}
          </div>
        )}

        {offlineQueue.length > 0 && (
          <div className="rounded-2xl border border-sky-500/35 bg-sky-500/10 p-3.5 flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-bold text-sky-200">{offlineQueue.length} log(s) saved offline</p>
              <p className="text-sky-300/80">Will auto-sync when connection returns.</p>
            </div>
            <button
              type="button"
              disabled={syncing || !online}
              onClick={syncQueue}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-400 text-black text-xs font-bold disabled:opacity-40 shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>{syncing ? "Syncing..." : "Sync Now"}</span>
            </button>
          </div>
        )}

        {/* Daily Log Form */}
        <form onSubmit={handleSubmitLog} className="rounded-2xl border border-slate-800 bg-card p-5 space-y-4">
          <h1 className="text-lg font-extrabold text-white">Submit Activity Log</h1>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Trip / Log Title <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Lagos to Ibadan Cement Drop"
              className="w-full px-4 py-3.5 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Origin <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="e.g. Lagos"
                className="w-full px-4 py-3.5 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Destination <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="e.g. Ibadan"
                className="w-full px-4 py-3.5 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Trip Date <span className="text-red-400">*</span>
            </label>
            <div className="relative">
              <input
                type="date"
                required
                value={logDate}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setLogDate(e.target.value)}
                className="w-full px-4 py-3.5 rounded-xl bg-black border border-slate-700 font-mono text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
              <Calendar className="w-4 h-4 text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Revenue Made (₦) <span className="text-red-400">*</span>
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                required
                value={revenue}
                onChange={(e) => setRevenue(e.target.value)}
                placeholder="150000"
                className="w-full px-4 py-3.5 rounded-xl bg-black border border-slate-700 font-mono text-base font-bold text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Fuel / Expenses (₦)
              </label>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={expense}
                onChange={(e) => setExpense(e.target.value)}
                placeholder="45000"
                className="w-full px-4 py-3.5 rounded-xl bg-black border border-slate-700 font-mono text-base font-bold text-amber-300 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Notes <span className="text-red-400">*</span>
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Route, diesel station, toll fees, or repair details..."
              className="w-full px-4 py-3 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <CustomFieldsInput
            fields={customFields}
            values={customValues}
            onChange={(key, val) => setCustomValues((prev) => ({ ...prev, [key]: val }))}
          />

          {/* Unlimited Compressed Receipts Upload */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300">
                Receipt Photos (Optional, unlimited)
              </label>
              <span className="text-[10px] text-slate-500">Auto-compressed for 3G</span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFilesSelected}
              className="hidden"
            />

            <button
              type="button"
              disabled={compressing}
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-3 rounded-xl border border-dashed border-slate-600 hover:border-emerald-500 bg-black text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Camera className="w-4 h-4 text-emerald-400" />
              <span>
                {compressing
                  ? "Compressing photo(s)..."
                  : receipts.length > 0
                  ? `Add More Receipts (${receipts.length} attached)`
                  : "Take or Attach Receipt Photos"}
              </span>
            </button>

            {receipts.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {receipts.map((r) => (
                  <div key={r.id} className="relative rounded-lg overflow-hidden border border-slate-700 aspect-square bg-black">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.previewUrl} alt="Receipt preview" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removePendingReceipt(r.id)}
                      aria-label="Remove receipt"
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={sending || compressing}
            className="w-full py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-base flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? "Sending..." : "Send Log to Admin"}</span>
          </button>
        </form>

        {/* Queued Offline Logs */}
        {offlineQueue.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-sky-300">
              Pending Offline Sync
            </h2>
            {offlineQueue.map((item) => (
              <div
                key={item.client_offline_id}
                className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <StatusBadge status="OFFLINE" />
                  <p className="font-semibold text-white mt-1 truncate">{item.title}</p>
                  {(item.origin || item.destination) && (
                    <p className="text-[11px] text-emerald-300 truncate">
                      {item.origin || "?"} → {item.destination || "?"}
                    </p>
                  )}
                  <p className="text-slate-400 font-mono">
                    {item.log_date}
                    {item.receipts?.length ? ` • ${item.receipts.length} receipt(s)` : ""}
                  </p>
                </div>
                <div className="text-right font-mono shrink-0">
                  <p className="font-bold text-white">{formatNaira(item.revenue_ngn)}</p>
                  <p className="text-amber-400">-{formatNaira(item.expense_ngn)}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent Server Log History */}
        <div className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Recent Log History
          </h2>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 rounded-xl border border-slate-800 bg-card p-5 text-center">
              No logs submitted yet.
            </p>
          ) : (
            logs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-800 bg-card p-3.5 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={log.status} />
                      <span className="font-mono text-slate-400">{log.log_date}</span>
                      <span className="font-mono text-[10px] text-slate-400">{log.plate_number}</span>
                      {log.logged_by_admin_email && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          Logged by Admin
                        </span>
                      )}
                    </div>
                    {log.title && <p className="font-bold text-sm text-white">{log.title}</p>}
                    {(log.origin || log.destination) && (
                      <p className="text-xs font-semibold text-emerald-400">
                        {log.origin || "?"} → {log.destination || "?"}
                      </p>
                    )}
                    {log.notes && <p className="text-slate-300">{log.notes}</p>}
                    {log.custom_data && Object.keys(log.custom_data).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {Object.entries(log.custom_data).map(([k, v]) => (
                          <span
                            key={k}
                            className="text-[11px] px-2 py-0.5 rounded-md bg-black border border-slate-800 text-slate-300"
                          >
                            <strong className="text-slate-400">{k}:</strong> {String(v)}
                          </span>
                        ))}
                      </div>
                    )}
                    {log.rejection_reason && (
                      <p className="text-red-400">Reason: {log.rejection_reason}</p>
                    )}
                  </div>
                  <div className="text-right font-mono shrink-0">
                    <p className="font-bold text-white">{formatNaira(log.revenue_ngn)}</p>
                    <p className="text-amber-400">-{formatNaira(log.expense_ngn)}</p>
                  </div>
                </div>

                {log.receipts && log.receipts.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pt-1">
                    {log.receipts.map((rc) => (
                      <button
                        key={rc.id}
                        type="button"
                        onClick={() => setLightboxUrl(rc.url)}
                        className="w-12 h-12 rounded-lg overflow-hidden border border-slate-700 shrink-0"
                        title={rc.original_name}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={rc.url} alt={rc.original_name} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </main>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close receipt preview"
            className="absolute top-4 right-4 p-2 rounded-full bg-slate-800 text-white"
          >
            <X className="w-5 h-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxUrl}
            alt="Receipt"
            className="max-h-[85vh] max-w-full rounded-xl border border-slate-700"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
