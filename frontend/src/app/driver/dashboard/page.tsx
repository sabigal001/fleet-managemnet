"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Wifi, WifiOff, RefreshCw, LogOut, Send } from "lucide-react";
import { apiRequest, clearToken, getToken } from "@/lib/api";
import { formatNaira } from "@/lib/format";
import {
  enqueueOfflineLog,
  generateOfflineId,
  loadOfflineQueue,
  removeSyncedOfflineLogs,
  type OfflineLogItem,
} from "@/lib/offlineQueue";
import { TruckBadge } from "@/components/TruckBadge";
import { StatusBadge } from "@/components/StatusBadge";

interface DriverInfo {
  id: number;
  full_name: string;
  phone: string;
  company_name: string;
  company_code: string;
  assigned_truck: { id: number; plate_number: string; color: string | null } | null;
}

interface DriverLog {
  id: number;
  log_date: string;
  revenue_ngn: string;
  expense_ngn: string;
  net_profit_ngn: string;
  notes: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejection_reason: string;
}

export default function DriverDashboardPage() {
  const router = useRouter();
  const [driver, setDriver] = useState<DriverInfo | null>(null);
  const [logs, setLogs] = useState<DriverLog[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineLogItem[]>([]);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Form fields
  const [revenue, setRevenue] = useState("");
  const [expense, setExpense] = useState("");
  const [notes, setNotes] = useState("");
  const [banner, setBanner] = useState<{ text: string; tone: "ok" | "offline" | "err" } | null>(null);
  const [sending, setSending] = useState(false);

  const loadDriverData = useCallback(async () => {
    try {
      const [meRes, logsRes] = await Promise.all([
        apiRequest<{ driver: DriverInfo }>("/api/driver/me/", { role: "driver" }),
        apiRequest<{ logs: DriverLog[] }>("/api/driver/logs/", { role: "driver" }),
      ]);
      if (!meRes.driver.assigned_truck) {
        router.replace("/driver/claim-truck");
        return;
      }
      setDriver(meRes.driver);
      setLogs(logsRes.logs);
      try {
        localStorage.setItem("fleetlog_cached_driver", JSON.stringify(meRes.driver));
      } catch {
        // ignore
      }
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        clearToken("driver");
        router.replace("/driver/login");
      } else {
        // Weak/offline fallback: show cached driver profile so form still works!
        try {
          const cached = localStorage.getItem("fleetlog_cached_driver");
          if (cached) setDriver(JSON.parse(cached));
        } catch {
          // ignore
        }
      }
    }
  }, [router]);

  const syncQueue = useCallback(async () => {
    const queue = loadOfflineQueue();
    if (queue.length === 0 || !getToken("driver")) return;
    setSyncing(true);
    try {
      const res = await apiRequest<{ synced_offline_ids: string[]; synced_count: number }>(
        "/api/driver/logs/sync/",
        {
          method: "POST",
          role: "driver",
          body: { logs: queue },
        }
      );
      const remaining = removeSyncedOfflineLogs(res.synced_offline_ids);
      setOfflineQueue(remaining);
      if (res.synced_count > 0) {
        setBanner({ text: `Synced ${res.synced_count} offline log(s) to Admin!`, tone: "ok" });
        await loadDriverData();
      }
    } catch {
      // Still offline or flaky network; keep items queued safely
    } finally {
      setSyncing(false);
    }
  }, [loadDriverData]);

  useEffect(() => {
    if (!getToken("driver")) {
      router.replace("/driver/login");
      return;
    }
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    setOfflineQueue(loadOfflineQueue());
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

  const handleSubmitLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);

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

    const payload: OfflineLogItem = {
      client_offline_id: generateOfflineId(),
      log_date: new Date().toISOString().slice(0, 10),
      revenue_ngn: String(revNum),
      expense_ngn: String(expNum),
      notes: notes.trim(),
      queued_at: new Date().toISOString(),
    };

    const queueLocally = () => {
      const next = enqueueOfflineLog(payload);
      setOfflineQueue(next);
      setRevenue("");
      setExpense("");
      setNotes("");
      setBanner({
        text: "Saved Offline — Will Auto-Sync automatically when signal returns.",
        tone: "offline",
      });
    };

    if (!navigator.onLine) {
      queueLocally();
      return;
    }

    setSending(true);
    try {
      await apiRequest("/api/driver/logs/", {
        method: "POST",
        role: "driver",
        body: payload,
      });
      setRevenue("");
      setExpense("");
      setNotes("");
      setBanner({ text: "Log sent to Admin successfully!", tone: "ok" });
      await loadDriverData();
    } catch {
      queueLocally();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-slate-50 pb-12">
      {/* Compact Sticky Driver Header */}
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
        {/* Locked Truck Badge */}
        {driver?.assigned_truck && (
          <div className="rounded-2xl border border-slate-800 bg-card p-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Assigned Truck (Locked)
              </p>
              <div className="mt-1">
                <TruckBadge
                  plateNumber={driver.assigned_truck.plate_number}
                  color={driver.assigned_truck.color}
                  size="lg"
                />
              </div>
            </div>
            <span className="font-mono text-[11px] text-slate-400">{driver.company_code}</span>
          </div>
        )}

        {/* Banner Feedback */}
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

        {/* Offline Queue Sync Bar */}
        {offlineQueue.length > 0 && (
          <div className="rounded-2xl border border-sky-500/35 bg-sky-500/10 p-3.5 flex items-center justify-between gap-3">
            <div className="text-xs">
              <p className="font-bold text-sky-200">
                {offlineQueue.length} log(s) saved offline
              </p>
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

        {/* Ultra-Simple Large-Touch-Target Daily Form */}
        <form onSubmit={handleSubmitLog} className="rounded-2xl border border-slate-800 bg-card p-5 space-y-4">
          <h1 className="text-lg font-extrabold text-white">Submit Today&apos;s Log</h1>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Total Amount / Revenue Made Today (₦)
            </label>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              required
              value={revenue}
              onChange={(e) => setRevenue(e.target.value)}
              placeholder="e.g. 150000"
              className="w-full px-4 py-4 rounded-xl bg-black border border-slate-700 font-mono text-lg font-bold text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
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
              placeholder="e.g. 45000"
              className="w-full px-4 py-4 rounded-xl bg-black border border-slate-700 font-mono text-lg font-bold text-amber-300 placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Route, diesel stop, or repair note..."
              className="w-full px-4 py-3 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={sending}
            className="w-full py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-base flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{sending ? "Sending..." : "Send Log to Admin"}</span>
          </button>
        </form>

        {/* Queued Offline Logs Preview */}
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
                <div>
                  <StatusBadge status="OFFLINE" />
                  <p className="text-slate-300 mt-1 font-mono">{item.log_date}</p>
                </div>
                <div className="text-right font-mono">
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
                className="rounded-xl border border-slate-800 bg-card p-3.5 flex items-start justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={log.status} />
                    <span className="font-mono text-slate-400">{log.log_date}</span>
                  </div>
                  {log.notes && <p className="text-slate-300 truncate">{log.notes}</p>}
                  {log.rejection_reason && (
                    <p className="text-red-400">Reason: {log.rejection_reason}</p>
                  )}
                </div>
                <div className="text-right font-mono shrink-0">
                  <p className="font-bold text-white">{formatNaira(log.revenue_ngn)}</p>
                  <p className="text-amber-400">-{formatNaira(log.expense_ngn)}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
