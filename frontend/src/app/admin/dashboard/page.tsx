"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
  PhoneCall,
  SlidersHorizontal,
  Camera,
  UserPlus,
} from "lucide-react";
import { apiRequest, apiUpload, clearToken, downloadPdf, getToken } from "@/lib/api";
import { formatNaira, TRUCK_COLORS } from "@/lib/format";
import { compressReceiptImage } from "@/lib/imageCompress";
import { TruckBadge } from "@/components/TruckBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { CustomFieldsInput, type CustomFieldDef } from "@/components/CustomFieldsInput";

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

const PRESET_FIELDS: { label: string; field_type: "text" | "number" | "boolean"; is_required: boolean }[] = [
  { label: "Load / Cargo", field_type: "text", is_required: false },
  { label: "Waybill Number", field_type: "text", is_required: false },
  { label: "Diesel (Litres)", field_type: "number", is_required: false },
  { label: "Road / Toll Expenses", field_type: "number", is_required: false },
];

export default function AdminDashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"queue" | "history" | "fleet" | "drivers" | "fields">("queue");
  const [queueFilter, setQueueFilter] = useState<"PENDING" | "REJECTED">("PENDING");
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [freeLimit, setFreeLimit] = useState(2);
  const [freeDriverLimit, setFreeDriverLimit] = useState(2);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeModalReason, setUpgradeModalReason] = useState<"truck" | "driver">("truck");
  const [trucks, setTrucks] = useState<TruckItem[]>([]);
  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [customFields, setCustomFields] = useState<CustomFieldDef[]>([]);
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

  // Add Nokia-phone Driver form
  const [newDriverName, setNewDriverName] = useState("");
  const [newDriverPhone, setNewDriverPhone] = useState("");
  const [newDriverTruckId, setNewDriverTruckId] = useState("");
  const [addingDriver, setAddingDriver] = useState(false);

  // Custom Field Builder state
  const [cfLabel, setCfLabel] = useState("");
  const [cfType, setCfType] = useState<"text" | "number" | "boolean">("text");
  const [cfRequired, setCfRequired] = useState(false);
  const [addingField, setAddingField] = useState(false);

  // Log-for-Driver Modal (for Nokia / feature-phone call-ins)
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [lfDriverId, setLfDriverId] = useState("");
  const [lfTruckId, setLfTruckId] = useState("");
  const [lfTitle, setLfTitle] = useState("");
  const [lfOrigin, setLfOrigin] = useState("");
  const [lfDestination, setLfDestination] = useState("");
  const [lfDate, setLfDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [lfRevenue, setLfRevenue] = useState("");
  const [lfExpense, setLfExpense] = useState("");
  const [lfNotes, setLfNotes] = useState("");
  const [lfCustomValues, setLfCustomValues] = useState<Record<string, string>>({});
  const [lfAutoApprove, setLfAutoApprove] = useState(true);
  const [lfReceipts, setLfReceipts] = useState<File[]>([]);
  const [lfSaving, setLfSaving] = useState(false);
  const lfFileRef = useRef<HTMLInputElement>(null);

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
        apiRequest<{
          admin: { company: CompanyInfo };
          free_tier_max_trucks: number;
          free_tier_max_drivers?: number;
          custom_fields?: CustomFieldDef[];
        }>("/api/admin/me/", { role: "admin" }),
        apiRequest<{ trucks: TruckItem[] }>("/api/admin/trucks/", { role: "admin" }),
        apiRequest<{ drivers: DriverItem[] }>("/api/admin/drivers/", { role: "admin" }),
        apiRequest<{ logs: LogItem[]; summary: Summary }>(`/api/admin/logs/?${buildLogQuery()}`, {
          role: "admin",
        }),
      ]);
      setCompany(meRes.admin.company);
      setFreeLimit(meRes.free_tier_max_trucks);
      if (meRes.free_tier_max_drivers) setFreeDriverLimit(meRes.free_tier_max_drivers);
      setCustomFields(meRes.custom_fields || []);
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
      const apiErr = err as { code?: string; status?: number };
      if (apiErr.code === "FREE_TIER_LIMIT" || apiErr.status === 403) {
        setUpgradeModalReason("truck");
        setUpgradeModalOpen(true);
      } else {
        setMessage({ text: err instanceof Error ? err.message : "Could not add trucks.", tone: "err" });
      }
    }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDriverName.trim() || !newDriverPhone.trim()) return;
    setAddingDriver(true);
    setMessage(null);
    try {
      await apiRequest("/api/admin/drivers/", {
        method: "POST",
        role: "admin",
        body: {
          full_name: newDriverName.trim(),
          phone: newDriverPhone.trim(),
          truck_id: newDriverTruckId ? Number(newDriverTruckId) : undefined,
        },
      });
      setNewDriverName("");
      setNewDriverPhone("");
      setNewDriverTruckId("");
      setMessage({ text: "Driver added! You can log trips for them anytime.", tone: "ok" });
      loadAll();
    } catch (err) {
      const apiErr = err as { code?: string; status?: number };
      if (apiErr.code === "FREE_TIER_DRIVER_LIMIT" || apiErr.status === 403) {
        setUpgradeModalReason("driver");
        setUpgradeModalOpen(true);
      } else {
        setMessage({ text: err instanceof Error ? err.message : "Could not add driver.", tone: "err" });
      }
    } finally {
      setAddingDriver(false);
    }
  };

  const openLogForDriverModal = (preselectedDriverId?: number) => {
    if (drivers.length === 0) {
      setTab("drivers");
      setMessage({ text: "Add a driver first, then you can log trips for them.", tone: "err" });
      return;
    }
    const targetId = preselectedDriverId || drivers[0].id;
    const drv = drivers.find((d) => d.id === targetId) || drivers[0];
    setLfDriverId(String(drv.id));
    const defaultTruck = drv.assigned_trucks?.[0]?.id || trucks[0]?.id;
    setLfTruckId(defaultTruck ? String(defaultTruck) : "");
    setLfTitle("");
    setLfOrigin("");
    setLfDestination("");
    setLfDate(new Date().toISOString().slice(0, 10));
    setLfRevenue("");
    setLfExpense("");
    setLfNotes("");
    setLfCustomValues({});
    setLfAutoApprove(true);
    setLfReceipts([]);
    setLogModalOpen(true);
  };

  const handleDriverChangeInModal = (nextDriverId: string) => {
    setLfDriverId(nextDriverId);
    const drv = drivers.find((d) => String(d.id) === nextDriverId);
    if (drv?.assigned_trucks?.length) {
      setLfTruckId(String(drv.assigned_trucks[0].id));
    } else if (trucks.length > 0) {
      setLfTruckId(String(trucks[0].id));
    }
  };

  const handleLfFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = Array.from(e.target.files || []);
    if (!raw.length) return;
    const compressed: File[] = [];
    for (const f of raw) {
      compressed.push(await compressReceiptImage(f));
    }
    setLfReceipts((prev) => [...prev, ...compressed]);
    if (lfFileRef.current) lfFileRef.current.value = "";
  };

  const handleSubmitAdminLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lfDriverId || !lfTruckId) {
      setMessage({ text: "Please select both a driver and a truck.", tone: "err" });
      return;
    }
    setLfSaving(true);
    try {
      const fd = new FormData();
      fd.append("driver_id", lfDriverId);
      fd.append("truck_id", lfTruckId);
      fd.append("title", lfTitle.trim());
      fd.append("origin", lfOrigin.trim());
      fd.append("destination", lfDestination.trim());
      fd.append("log_date", lfDate);
      fd.append("revenue_ngn", lfRevenue);
      fd.append("expense_ngn", lfExpense || "0");
      fd.append("notes", lfNotes.trim());
      fd.append("custom_data", JSON.stringify(lfCustomValues));
      fd.append("auto_approve", String(lfAutoApprove));
      for (const file of lfReceipts) {
        fd.append("receipts", file, file.name);
      }

      await apiUpload("/api/admin/logs/create-for-driver/", fd, "admin");
      setLogModalOpen(false);
      setMessage({
        text: lfAutoApprove ? "Trip logged & approved to History!" : "Trip saved to Pending Queue.",
        tone: "ok",
      });
      loadAll();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Could not save trip.", tone: "err" });
    } finally {
      setLfSaving(false);
    }
  };

  const handleCreateCustomField = async (
    label: string,
    fieldType: "text" | "number" | "boolean",
    isRequired: boolean
  ) => {
    if (!label.trim()) return;
    setAddingField(true);
    setMessage(null);
    try {
      await apiRequest("/api/admin/custom-fields/", {
        method: "POST",
        role: "admin",
        body: { label: label.trim(), field_type: fieldType, is_required: isRequired },
      });
      setCfLabel("");
      setCfType("text");
      setCfRequired(false);
      setMessage({ text: `Added "${label.trim()}" to driver log form.`, tone: "ok" });
      loadAll();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Could not add custom field.", tone: "err" });
    } finally {
      setAddingField(false);
    }
  };

  const handleToggleCustomField = async (field: CustomFieldDef, patch: Partial<CustomFieldDef>) => {
    try {
      await apiRequest(`/api/admin/custom-fields/${field.id}/`, {
        method: "PATCH",
        role: "admin",
        body: patch,
      });
      loadAll();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Update failed.", tone: "err" });
    }
  };

  const handleDeleteCustomField = async (id: number) => {
    try {
      await apiRequest(`/api/admin/custom-fields/${id}/`, { method: "DELETE", role: "admin" });
      loadAll();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Delete failed.", tone: "err" });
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
    <div key={log.id} className="rounded-2xl border border-slate-800 bg-card p-4 space-y-3">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <TruckBadge plateNumber={log.plate_number} color={log.truck_color} />
            <StatusBadge status={log.status} />
            <span className="text-xs font-mono text-slate-400">{log.log_date}</span>
            {log.logged_by_admin_email && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                Logged by Admin
              </span>
            )}
          </div>
          {log.title && <h3 className="text-base font-bold text-white">{log.title}</h3>}
          {(log.origin || log.destination) && (
            <p className="text-xs font-semibold text-emerald-400">
              {log.origin || "?"} → {log.destination || "?"}
            </p>
          )}
          <p className="text-xs text-slate-300">
            Driver: <strong className="text-white">{log.driver_name}</strong> ({log.driver_phone})
          </p>
          {log.notes && <p className="text-xs text-slate-300 leading-relaxed">{log.notes}</p>}
          {log.custom_data && Object.keys(log.custom_data).length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {Object.entries(log.custom_data).map(([k, v]) => (
                <span
                  key={k}
                  className="text-[11px] px-2.5 py-0.5 rounded-md bg-black border border-slate-800 text-slate-300"
                >
                  <strong className="text-amber-400">{k}:</strong> {String(v)}
                </span>
              ))}
            </div>
          )}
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

        {/* Tabs + Quick "+ Log for Driver" Action */}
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
              Pending ({summary.pending_count})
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
              Trucks ({trucks.length})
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
            <button
              type="button"
              onClick={() => setTab("fields")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                tab === "fields"
                  ? "bg-amber-500 text-black"
                  : "bg-card border border-slate-800 text-slate-300 hover:border-slate-600"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Form Fields ({customFields.filter((f) => f.is_active).length})
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openLogForDriverModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>+ Log for Driver</span>
            </button>

            {tab === "history" && (
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold disabled:opacity-50"
              >
                <FileDown className="w-4 h-4" />
                <span>{exporting ? "Generating..." : "Export PDF"}</span>
              </button>
            )}
          </div>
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

        {/* DRIVERS TAB (Includes Add Nokia-Phone Driver) */}
        {tab === "drivers" && (
          <div className="space-y-5">
            <form onSubmit={handleAddDriver} className="rounded-2xl border border-slate-800 bg-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-400" />
                <h2 className="text-sm font-bold text-white">Add Driver (No Smartphone Needed)</h2>
              </div>
              <p className="text-xs text-slate-400">
                For drivers using small Nokia phones who call in their daily report, or share Company ID{" "}
                <strong className="font-mono text-amber-400">{company?.company_code}</strong> for smartphone signup.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  value={newDriverName}
                  onChange={(e) => setNewDriverName(e.target.value)}
                  placeholder="Driver Full Name"
                  className="px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  value={newDriverPhone}
                  onChange={(e) => setNewDriverPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
                />
                <select
                  value={newDriverTruckId}
                  onChange={(e) => setNewDriverTruckId(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white"
                >
                  <option value="">Assign Truck (Optional)</option>
                  {trucks.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.plate_number} {t.color ? `(${t.color})` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={addingDriver}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>{addingDriver ? "Adding..." : "Add Driver"}</span>
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {drivers.map((d) => (
                <div key={d.id} className="rounded-2xl border border-slate-800 bg-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-white">{d.full_name}</p>
                      <span className="font-mono text-xs text-slate-400">{d.phone}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openLogForDriverModal(d.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold shrink-0"
                    >
                      <PhoneCall className="w-3 h-3" /> Log Trip
                    </button>
                  </div>
                  {d.assigned_trucks && d.assigned_trucks.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {d.assigned_trucks.map((t) => (
                        <TruckBadge key={t.id} plateNumber={t.plate_number} color={t.color} />
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-amber-400 block">No truck assigned yet</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FORM FIELDS TAB (Custom Log Form Editor) */}
        {tab === "fields" && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-800 bg-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold text-white">Customize Driver Log Form</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Every log already includes <strong>Title, Origin, Destination, Date, Revenue, Fuel/Expenses, Notes &amp; Receipts</strong>. Add extra fields below if you want drivers (and your call-in form) to capture more details.
                </p>
              </div>

              {/* 1-Tap Quick Add Presets */}
              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Quick 1-Tap Additions
                </span>
                <div className="flex flex-wrap gap-2">
                  {PRESET_FIELDS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      disabled={addingField}
                      onClick={() => handleCreateCustomField(p.label, p.field_type, p.is_required)}
                      className="px-3 py-1.5 rounded-lg border border-slate-700 bg-black hover:border-amber-500 text-xs text-slate-200 font-medium transition-colors"
                    >
                      + {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Field Creator */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCreateCustomField(cfLabel, cfType, cfRequired);
                }}
                className="pt-3 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
                <div className="sm:col-span-5">
                  <label className="block text-[11px] text-slate-400 mb-1">Field Label</label>
                  <input
                    type="text"
                    required
                    value={cfLabel}
                    onChange={(e) => setCfLabel(e.target.value)}
                    placeholder="e.g. Tonnage / Bags Carried"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white placeholder:text-slate-600 focus:border-amber-500 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-400 mb-1">Answer Type</label>
                  <select
                    value={cfType}
                    onChange={(e) => setCfType(e.target.value as "text" | "number" | "boolean")}
                    className="w-full px-3 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white"
                  >
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                    <option value="boolean">Yes / No</option>
                  </select>
                </div>
                <label className="sm:col-span-2 flex items-center gap-2 py-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cfRequired}
                    onChange={(e) => setCfRequired(e.target.checked)}
                    className="rounded border-slate-600"
                  />
                  <span>Required</span>
                </label>
                <button
                  type="submit"
                  disabled={addingField}
                  className="sm:col-span-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold disabled:opacity-50"
                >
                  Add Field
                </button>
              </form>
            </div>

            {customFields.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-card p-8 text-center text-xs text-slate-400">
                No custom fields added yet. Tap a preset above or create your own!
              </div>
            ) : (
              <div className="space-y-2.5">
                {customFields.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-2xl border border-slate-800 bg-card p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-white">
                        {f.label}{" "}
                        {f.is_required && <span className="text-xs text-red-400 font-semibold">(Required)</span>}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">
                        Type: {f.field_type === "boolean" ? "Yes / No" : f.field_type}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleCustomField(f, { is_required: !f.is_required })}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-[11px] font-semibold text-slate-300 hover:border-slate-500"
                      >
                        {f.is_required ? "Make Optional" : "Make Required"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCustomField(f, { is_active: !f.is_active })}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${
                          f.is_active
                            ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                            : "border-slate-700 bg-black text-slate-400"
                        }`}
                      >
                        {f.is_active ? "Active" : "Paused"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomField(f.id)}
                        aria-label={`Delete ${f.label}`}
                        className="p-2 rounded-lg border border-slate-700 text-slate-400 hover:text-red-400 hover:border-red-500/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Log Trip on Behalf of Driver Modal (Nokia / Feature-Phone Support) */}
      {logModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLogModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0D111A] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1.5 w-full bg-amber-500" />
            <form
              onSubmit={handleSubmitAdminLog}
              className="p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    Phone Call-In Entry
                  </span>
                  <h3 className="text-lg font-extrabold text-white">Log Trip for Driver</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setLogModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Driver</label>
                  <select
                    required
                    value={lfDriverId}
                    onChange={(e) => handleDriverChangeInModal(e.target.value)}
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
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Truck Used</label>
                  <select
                    required
                    value={lfTruckId}
                    onChange={(e) => setLfTruckId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white"
                  >
                    {trucks.map((t) => (
                      <option key={t.id} value={String(t.id)}>
                        {t.plate_number} {t.color ? `(${t.color})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Trip Title *</label>
                  <input
                    type="text"
                    required
                    value={lfTitle}
                    onChange={(e) => setLfTitle(e.target.value)}
                    placeholder="e.g. Ibadan Cement Run"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Trip Date *</label>
                  <input
                    type="date"
                    required
                    value={lfDate}
                    max={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setLfDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 font-mono text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Origin *</label>
                  <input
                    type="text"
                    required
                    value={lfOrigin}
                    onChange={(e) => setLfOrigin(e.target.value)}
                    placeholder="e.g. Lagos"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Destination *</label>
                  <input
                    type="text"
                    required
                    value={lfDestination}
                    onChange={(e) => setLfDestination(e.target.value)}
                    placeholder="e.g. Ibadan"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Revenue (₦) *</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={lfRevenue}
                    onChange={(e) => setLfRevenue(e.target.value)}
                    placeholder="180000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 font-mono text-sm font-bold text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Expenses (₦)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={lfExpense}
                    onChange={(e) => setLfExpense(e.target.value)}
                    placeholder="45000"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 font-mono text-sm font-bold text-amber-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Notes *</label>
                <textarea
                  rows={2}
                  required
                  minLength={3}
                  value={lfNotes}
                  onChange={(e) => setLfNotes(e.target.value)}
                  placeholder="What the driver reported on the phone..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-slate-700 text-xs text-white"
                />
              </div>

              <CustomFieldsInput
                fields={customFields}
                values={lfCustomValues}
                onChange={(key, val) => setLfCustomValues((prev) => ({ ...prev, [key]: val }))}
              />

              <div>
                <input ref={lfFileRef} type="file" accept="image/*" multiple onChange={handleLfFiles} className="hidden" />
                <button
                  type="button"
                  onClick={() => lfFileRef.current?.click()}
                  className="w-full py-2.5 rounded-xl border border-dashed border-slate-600 text-xs font-semibold text-slate-300 flex items-center justify-center gap-2 hover:border-amber-500"
                >
                  <Camera className="w-4 h-4 text-amber-400" />
                  <span>
                    {lfReceipts.length > 0 ? `${lfReceipts.length} receipt(s) attached` : "Attach Receipts (Optional)"}
                  </span>
                </button>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={lfAutoApprove}
                  onChange={(e) => setLfAutoApprove(e.target.checked)}
                />
                <span>Approve immediately into History</span>
              </label>

              <button
                type="submit"
                disabled={lfSaving}
                className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-sm font-bold disabled:opacity-50"
              >
                {lfSaving ? "Saving Trip..." : "Save Driver Trip"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Free Tier Limit → Go Pro Modal */}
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
                    {upgradeModalReason === "driver"
                      ? `You can only have ${freeDriverLimit} drivers on Free`
                      : `You can only add ${freeLimit} trucks on Free`}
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
                Upgrade to <strong className="text-amber-400">Pro (₦50,000)</strong> for up to{" "}
                <strong>15 vehicles &amp; 10 drivers</strong>, or <strong>Max (₦150,000)</strong> for unlimited vehicles, unlimited drivers, and a free personal website.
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
            <h3 className="font-bold text-base text-white">Assign {assignTarget.plate_number} to Driver</h3>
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
