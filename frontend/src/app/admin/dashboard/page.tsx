"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Truck,
  Copy,
  Check,
  FileDown,
  LogOut,
  Plus,
  RotateCcw,
  Trash2,
  CheckCircle2,
  XCircle,
  X,
  Image as ImageIcon,
  History,
} from "lucide-react";
import { apiRequest, clearToken, downloadPdf, getToken } from "@/lib/api";
import { formatNaira, TRUCK_COLORS } from "@/lib/format";
import { TruckBadge } from "@/components/TruckBadge";
import { StatusBadge } from "@/components/StatusBadge";

interface CompanyInfo {
  id: number;
  name: string;
  company_code: string;
  is_paid_company: boolean;
}

interface TruckItem {
  id: number;
  plate_number: string;
  color: string | null;
  is_assigned: boolean;
  assigned_driver_id: number | null;
  assigned_driver_name: string | null;
  assigned_driver_phone: string | null;
}

interface DriverItem {
  id: number;
  full_name: string;
  phone: string;
  email: string | null;
  assigned_trucks: { id: number; plate_number: string; color: string | null }[];
}

interface ReceiptItem {
  id: number;
  url: string;
  original_name: string;
}

interface LogItem {
  id: number;
  driver_name: string;
  driver_phone: string;
  truck: number;
  plate_number: string;
  truck_color: string | null;
  title: string;
  log_date: string;
  revenue_ngn: string;
  expense_ngn: string;
  net_profit_ngn: string;
  notes: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejection_reason: string;
  receipts: ReceiptItem[];
}

interface Summary {
  total_revenue: number;
  total_expenses: number;
  net_profit: number;
  pending_count: number;
  approved_count: number;
  rejected_count: number;
  filtered_count: number;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"queue" | "history" | "fleet" | "drivers">("queue");
  const [queueFilter, setQueueFilter] = useState<"PENDING" | "REJECTED">("PENDING");
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [freeLimit, setFreeLimit] = useState(2);
  const [freeDriverLimit, setFreeDriverLimit] = useState(2);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [trucks, setTrucks] = useState<TruckItem[]>([]);
  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [summary, setSummary] = useState<Summary>({
    total_revenue: 0,
    total_expenses: 0,
    net_profit: 0,
    pending_count: 0,
    approved_count: 0,
    rejected_count: 0,
    filtered_count: 0,
  });

  // Filters
  const [rangeFilter, setRangeFilter] = useState<string>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [truckFilter, setTruckFilter] = useState("");

  // UI state
  const [copied, setCopied] = useState(false);
  const [plateInput, setPlateInput] = useState("");
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LogItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [assignTarget, setAssignTarget] = useState<TruckItem | null>(null);
  const [assignDriverId, setAssignDriverId] = useState("");
  const [assignColor, setAssignColor] = useState("Red");
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);

  const buildLogQuery = useCallback(() => {
    const p = new URLSearchParams();
    if (tab === "history") {
      p.set("status", "APPROVED");
    } else if (tab === "queue") {
      p.set("status", queueFilter);
    }
    p.set("range", rangeFilter);
    if (rangeFilter === "custom") {
      if (startDate) p.set("start_date", startDate);
      if (endDate) p.set("end_date", endDate);
    }
    if (truckFilter) p.set("truck_id", truckFilter);
    return p.toString();
  }, [tab, queueFilter, rangeFilter, startDate, endDate, truckFilter]);

  const loadAll = useCallback(async () => {
    try {
      const [meRes, truckRes, driverRes, logRes] = await Promise.all([
        apiRequest<{ admin: { company: CompanyInfo }; free_tier_max_trucks: number; free_tier_max_drivers?: number }>("/api/admin/me/", {
          role: "admin",
        }),
        apiRequest<{ trucks: TruckItem[]; free_tier_max_trucks: number }>("/api/admin/trucks/", {
          role: "admin",
        }),
        apiRequest<{ drivers: DriverItem[] }>("/api/admin/drivers/", { role: "admin" }),
        apiRequest<{ logs: LogItem[]; summary: Summary }>(`/api/admin/logs/?${buildLogQuery()}`, {
          role: "admin",
        }),
      ]);
      setCompany(meRes.admin.company);
      setFreeLimit(meRes.free_tier_max_trucks);
      if (meRes.free_tier_max_drivers) setFreeDriverLimit(meRes.free_tier_max_drivers);
      setTrucks(truckRes.trucks);
      setDrivers(driverRes.drivers);
      setLogs(logRes.logs);
      setSummary(logRes.summary);
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) {
        clearToken("admin");
        router.replace("/admin/login");
      } else {
        setMessage({ text: err instanceof Error ? err.message : "Failed to load dashboard.", tone: "err" });
      }
    } finally {
      setLoading(false);
    }
  }, [buildLogQuery, router]);

  useEffect(() => {
    if (!getToken("admin")) {
      router.replace("/admin/login");
      return;
    }
    loadAll();
  }, [loadAll, router]);

  const handleCopyCode = async () => {
    if (!company) return;
    await navigator.clipboard.writeText(company.company_code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAddTrucks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plateInput.trim()) return;
    setMessage(null);
    try {
      const res = await apiRequest<{ created: TruckItem[]; skipped: string[] }>("/api/admin/trucks/", {
        method: "POST",
        role: "admin",
        body: { plate_numbers: plateInput },
      });
      setPlateInput("");
      const skippedText = res.skipped.length ? ` (skipped duplicates: ${res.skipped.join(", ")})` : "";
      setMessage({ text: `Added ${res.created.length} truck(s)${skippedText}.`, tone: "ok" });
      loadAll();
    } catch (err) {
      const apiErr = err as { code?: string; status?: number; message?: string };
      if (apiErr.code === "FREE_TIER_LIMIT" || apiErr.status === 403) {
        setUpgradeModalOpen(true);
      } else {
        setMessage({ text: err instanceof Error ? err.message : "Could not add trucks.", tone: "err" });
      }
    }
  };

  const handleAssignTruck = async () => {
    if (!assignTarget || !assignDriverId) return;
    try {
      const res = await apiRequest<{ detail: string }>(`/api/admin/trucks/${assignTarget.id}/assign/`, {
        method: "POST",
        role: "admin",
        body: { driver_id: Number(assignDriverId), color: assignColor },
      });
      setAssignTarget(null);
      setMessage({ text: res.detail, tone: "ok" });
      loadAll();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Assign failed.", tone: "err" });
    }
  };

  const handleResetTruck = async (id: number) => {
    try {
      await apiRequest(`/api/admin/trucks/${id}/reset/`, { method: "POST", role: "admin" });
      setMessage({ text: "Truck unlocked & driver assignment reset.", tone: "ok" });
      loadAll();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Reset failed.", tone: "err" });
    }
  };

  const handleDeleteTruck = async (id: number) => {
    try {
      await apiRequest(`/api/admin/trucks/${id}/`, { method: "DELETE", role: "admin" });
      setMessage({ text: "Truck removed from fleet.", tone: "ok" });
      loadAll();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Delete failed.", tone: "err" });
    }
  };

  const handleReview = async (logId: number, action: "approve" | "reject", reason = "") => {
    try {
      await apiRequest(`/api/admin/logs/${logId}/review/`, {
        method: "POST",
        role: "admin",
        body: { action, rejection_reason: reason },
      });
      setRejectTarget(null);
      setRejectReason("");
      setMessage({
        text: action === "approve" ? "Log approved and moved to History!" : "Log rejected.",
        tone: "ok",
      });
      loadAll();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Action failed.", tone: "err" });
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await downloadPdf(buildLogQuery());
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "PDF export failed.", tone: "err" });
    } finally {
      setExporting(false);
    }
  };

  const renderLogCard = (log: LogItem) => (
    <div
      key={log.id}
      className="rounded-2xl border border-slate-800 bg-card p-4 space-y-3"
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <TruckBadge plateNumber={log.plate_number} color={log.truck_color} />
            <StatusBadge status={log.status} />
            <span className="text-xs font-mono text-slate-400">{log.log_date}</span>
          </div>
          {log.title && <h3 className="text-base font-bold text-white">{log.title}</h3>}
          <p className="text-xs text-slate-300">
            Driver: <strong className="text-white">{log.driver_name}</strong> ({log.driver_phone})
          </p>
          {log.notes && <p className="text-xs text-slate-300 leading-relaxed">{log.notes}</p>}
          {log.rejection_reason && (
            <p className="text-xs text-red-400">Rejection reason: {log.rejection_reason}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 shrink-0">
          <div className="grid grid-cols-3 gap-3 text-right text-xs font-mono">
            <div>
              <span className="block text-[10px] text-slate-500 font-sans">Revenue</span>
              <span className="font-bold text-white">{formatNaira(log.revenue_ngn)}</span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500 font-sans">Expenses</span>
              <span className="font-bold text-amber-400">{formatNaira(log.expense_ngn)}</span>
            </div>
            <div>
              <span className="block text-[10px] text-slate-500 font-sans">Profit</span>
              <span className="font-bold text-emerald-400">{formatNaira(log.net_profit_ngn)}</span>
            </div>
          </div>

          {log.status !== "APPROVED" && (
            <button
              type="button"
              onClick={() => handleReview(log.id, "approve")}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
            </button>
          )}
          {log.status !== "REJECTED" && (
            <button
              type="button"
              onClick={() => {
                setRejectTarget(log);
                setRejectReason("");
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 text-xs font-bold"
            >
              <XCircle className="w-3.5 h-3.5" /> Reject
            </button>
          )}
        </div>
      </div>

      {/* Receipt Thumbnails */}
      {log.receipts && log.receipts.length > 0 && (
        <div className="pt-2 border-t border-slate-800/80 flex items-center gap-2 overflow-x-auto">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 shrink-0 mr-1">
            <ImageIcon className="w-3.5 h-3.5" /> {log.receipts.length} receipt(s):
          </span>
          {log.receipts.map((rc) => (
            <button
              key={rc.id}
              type="button"
              onClick={() => setLightboxUrl(rc.url)}
              className="w-12 h-12 rounded-lg overflow-hidden border border-slate-700 hover:border-amber-400 shrink-0 transition-colors"
              title={rc.original_name}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={rc.url} alt={rc.original_name} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-sm text-slate-400">
        Loading FleetLog Admin Console...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-slate-50">
      <header className="sticky top-0 z-30 glass-header">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/" className="w-8 h-8 rounded-lg bg-amber-500 text-black flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">{company?.name}</p>
              <div className="flex items-center gap-2">
                {company?.is_paid_company ? (
                  <Link href="/pricing" className="text-[10px] font-semibold text-emerald-400 hover:underline">
                    Paid Company • View Plans
                  </Link>
                ) : (
                  <Link
                    href="/pricing"
                    className="text-[10px] font-semibold text-amber-400 hover:text-amber-300 underline decoration-amber-500/60 underline-offset-2"
                  >
                    Free: {freeLimit} trucks • {freeDriverLimit} drivers — Upgrade →
                  </Link>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {company && (
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-300 font-mono text-xs font-bold hover:bg-amber-500/20"
              >
                <span>{company.company_code}</span>
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                clearToken("admin");
                router.push("/admin/login");
              }}
              aria-label="Log out"
              className="p-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {message && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
              message.tone === "ok"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                : "border-red-500/40 bg-red-500/10 text-red-300"
            }`}
          >
            <span>{message.text}</span>
            <button type="button" onClick={() => setMessage(null)} className="opacity-70 hover:opacity-100">
              Dismiss
            </button>
          </div>
        )}

        {/* Auto-Calculator Summary Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-slate-800 bg-card p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Gross Revenue</p>
            <p className="text-xl sm:text-2xl font-extrabold text-white mt-1 font-mono">
              {formatNaira(summary.total_revenue)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-card p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Fuel / Expenses</p>
            <p className="text-xl sm:text-2xl font-extrabold text-amber-400 mt-1 font-mono">
              {formatNaira(summary.total_expenses)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-card p-4">
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Net Profit</p>
            <p className="text-xl sm:text-2xl font-extrabold text-emerald-400 mt-1 font-mono">
              {formatNaira(summary.net_profit)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-card p-4 space-y-1">
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Log Overview</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold">
              <span className="text-amber-400">{summary.pending_count} Pending</span>
              <span className="text-emerald-400">{summary.approved_count} Approved</span>
              <span className="text-red-400">{summary.rejected_count} Rejected</span>
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab("queue")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === "queue"
                  ? "bg-amber-500 text-black"
                  : "bg-card border border-slate-800 text-slate-300 hover:border-slate-600"
              }`}
            >
              Pending Queue ({summary.pending_count})
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === "history"
                  ? "bg-emerald-500 text-black"
                  : "bg-card border border-slate-800 text-slate-300 hover:border-slate-600"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              History ({summary.approved_count})
            </button>
            <button
              type="button"
              onClick={() => setTab("fleet")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === "fleet"
                  ? "bg-amber-500 text-black"
                  : "bg-card border border-slate-800 text-slate-300 hover:border-slate-600"
              }`}
            >
              Fleet Trucks ({trucks.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("drivers")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === "drivers"
                  ? "bg-amber-500 text-black"
                  : "bg-card border border-slate-800 text-slate-300 hover:border-slate-600"
              }`}
            >
              Drivers ({drivers.length})
            </button>
          </div>

          {tab === "history" && (
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold disabled:opacity-50"
            >
              <FileDown className="w-4 h-4" />
              <span>{exporting ? "Generating..." : "Export Approved PDF"}</span>
            </button>
          )}
        </div>

        {/* PENDING QUEUE & HISTORY TABS */}
        {(tab === "queue" || tab === "history") && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {tab === "queue" && (
                <select
                  value={queueFilter}
                  onChange={(e) => setQueueFilter(e.target.value as "PENDING" | "REJECTED")}
                  className="px-3 py-2 rounded-xl bg-card border border-slate-700 text-xs text-white"
                >
                  <option value="PENDING">Pending Review ({summary.pending_count})</option>
                  <option value="REJECTED">Rejected ({summary.rejected_count})</option>
                </select>
              )}

              <select
                value={rangeFilter}
                onChange={(e) => setRangeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-card border border-slate-700 text-xs text-white"
              >
                <option value="all">All Time</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
                <option value="custom">Custom Date Range</option>
              </select>

              {rangeFilter === "custom" && (
                <>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-card border border-slate-700 text-xs text-white"
                  />
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-card border border-slate-700 text-xs text-white"
                  />
                </>
              )}

              <select
                value={truckFilter}
                onChange={(e) => setTruckFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-card border border-slate-700 text-xs text-white"
              >
                <option value="">All Trucks</option>
                {trucks.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.plate_number} {t.color ? `(${t.color})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {logs.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-card p-10 text-center text-sm text-slate-400">
                {tab === "queue"
                  ? "No logs waiting for review right now. Approved logs live in History."
                  : "No approved logs in History for the selected filter yet."}
              </div>
            ) : (
              <div className="space-y-3">{logs.map(renderLogCard)}</div>
            )}
          </div>
        )}

        {/* FLEET TAB */}
        {tab === "fleet" && (
          <div className="space-y-5">
            <form onSubmit={handleAddTrucks} className="rounded-2xl border border-slate-800 bg-card p-5 space-y-3">
              <h2 className="text-sm font-bold text-white">Add Truck Plate Numbers (Single or Bulk)</h2>
              <p className="text-xs text-slate-400">
                Paste one plate per line or separate with commas. You can assign multiple trucks to the same driver below.
              </p>
              <textarea
                rows={3}
                value={plateInput}
                onChange={(e) => setPlateInput(e.target.value)}
                placeholder={"KJA-482-AA\nAPP-915-XB"}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 font-mono text-sm text-white placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
              >
                <Plus className="w-4 h-4" /> Add Truck(s)
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {trucks.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-slate-800 bg-card p-4 flex items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0">
                    <TruckBadge plateNumber={t.plate_number} color={t.color} />
                    <p className="text-xs text-slate-400">
                      {t.is_assigned
                        ? `Assigned to ${t.assigned_driver_name || "driver"} (${t.assigned_driver_phone || ""})`
                        : "Unassigned — available for driver claim or admin assign"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {drivers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAssignTarget(t);
                          setAssignDriverId(String(t.assigned_driver_id || drivers[0].id));
                          setAssignColor(t.color || "Red");
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-emerald-500/40 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/10"
                      >
                        {t.is_assigned ? "Reassign" : "Assign"}
                      </button>
                    )}
                    {t.is_assigned && (
                      <button
                        type="button"
                        onClick={() => handleResetTruck(t.id)}
                        title="Unlock truck"
                        className="p-2 rounded-lg border border-amber-500/40 text-amber-300 hover:bg-amber-500/10"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteTruck(t.id)}
                      aria-label={`Delete ${t.plate_number}`}
                      className="p-2 rounded-lg border border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DRIVERS TAB */}
        {tab === "drivers" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {drivers.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-card p-10 text-center text-sm text-slate-400 md:col-span-2">
                Share Company ID <strong className="font-mono text-amber-400">{company?.company_code}</strong> with drivers to register.
              </div>
            ) : (
              drivers.map((d) => (
                <div key={d.id} className="rounded-2xl border border-slate-800 bg-card p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-sm text-white">{d.full_name}</p>
                    <span className="font-mono text-xs text-slate-400">{d.phone}</span>
                  </div>
                  {d.assigned_trucks && d.assigned_trucks.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {d.assigned_trucks.map((t) => (
                        <TruckBadge key={t.id} plateNumber={t.plate_number} color={t.color} />
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-amber-400">No truck assigned yet</span>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </main>

      {/* Free Tier Truck Limit → Go Pro Modal */}
      {upgradeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setUpgradeModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-amber-500/60 bg-[#0D111A] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-amber-500" />
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    Free Plan Limit Reached
                  </span>
                  <h3 className="text-lg font-extrabold text-white mt-0.5">
                    You can only add {freeLimit} trucks on Free
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setUpgradeModalOpen(false)}
                  aria-label="Close upgrade modal"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                To add your <strong>3rd, 4th, 5th</strong> truck (up to <strong>15 vehicles &amp; 10 drivers</strong>), upgrade to the{" "}
                <strong className="text-amber-400">Pro Plan for ₦50,000</strong>. Or go <strong>Max (₦150,000)</strong> for unlimited vehicles, unlimited drivers, and a free personal website.
              </p>
              <div className="flex flex-col gap-2">
                <Link
                  href="/pricing"
                  className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold text-center transition-colors"
                >
                  Go Pro — ₦50,000
                </Link>
                <button
                  type="button"
                  onClick={() => setUpgradeModalOpen(false)}
                  className="w-full py-2.5 rounded-xl border border-slate-700 text-xs text-slate-300 hover:text-white"
                >
                  Maybe Later
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-surface p-6 space-y-4">
            <h3 className="font-bold text-base text-white">Reject log for {rejectTarget.plate_number}?</h3>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Optional rejection reason (e.g. attach fuel receipt)"
              className="w-full px-3 py-2 rounded-xl bg-black border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleReview(rejectTarget.id, "reject", rejectReason)}
                className="flex-1 py-2.5 rounded-xl bg-red-500 hover:bg-red-400 text-black text-xs font-bold"
              >
                Confirm Reject
              </button>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Truck to Driver Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-surface p-6 space-y-4">
            <h3 className="font-bold text-base text-white">
              Assign {assignTarget.plate_number} to Driver
            </h3>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Driver</label>
              <select
                value={assignDriverId}
                onChange={(e) => setAssignDriverId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white"
              >
                {drivers.map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.full_name} ({d.phone})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Color</label>
              <select
                value={assignColor}
                onChange={(e) => setAssignColor(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white"
              >
                {TRUCK_COLORS.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAssignTruck}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold"
              >
                Save Assignment
              </button>
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-700 text-xs text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-size Receipt Lightbox */}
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
