"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Truck } from "lucide-react";
import { apiRequest, clearToken, getToken } from "@/lib/api";
import { TRUCK_COLORS } from "@/lib/format";

interface UnassignedTruck {
  id: number;
  plate_number: string;
}

export default function ClaimTruckPage() {
  const router = useRouter();
  const [trucks, setTrucks] = useState<UnassignedTruck[]>([]);
  const [selectedTruckId, setSelectedTruckId] = useState<string>("");
  const [selectedColor, setSelectedColor] = useState<string>("Red");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!getToken("driver")) {
      router.replace("/driver/login");
      return;
    }
    (async () => {
      try {
        const me = await apiRequest<{ driver: { assigned_truck: { id: number } | null } }>("/api/driver/me/", {
          role: "driver",
        });
        if (me.driver.assigned_truck) {
          router.replace("/driver/dashboard");
          return;
        }
        const res = await apiRequest<{ trucks: UnassignedTruck[] }>("/api/driver/unassigned-trucks/", {
          role: "driver",
        });
        setTrucks(res.trucks);
        if (res.trucks.length > 0) {
          setSelectedTruckId(String(res.trucks[0].id));
        }
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (status === 401) {
          clearToken("driver");
          router.replace("/driver/login");
        } else {
          setError(err instanceof Error ? err.message : "Could not load trucks.");
        }
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  const selectedTruck = trucks.find((t) => String(t.id) === selectedTruckId);

  const handleConfirmClaim = async () => {
    if (!selectedTruckId) return;
    setSubmitting(true);
    setError("");
    try {
      await apiRequest("/api/driver/claim-truck/", {
        method: "POST",
        role: "driver",
        body: { truck_id: Number(selectedTruckId), color: selectedColor },
      });
      router.push("/driver/dashboard");
    } catch (err) {
      setConfirmOpen(false);
      setError(err instanceof Error ? err.message : "Could not claim truck.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-sm text-slate-400">
        Loading available trucks...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black bg-dot-grid flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-surface p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-black flex items-center justify-center mb-3">
            <Truck className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-extrabold text-white">Claim Your Truck (One-Time)</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            Pick your assigned plate number and truck color. This locks permanently to your profile—only your Fleet Admin can reset it.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 text-xs">
            {error}
          </div>
        )}

        {trucks.length === 0 ? (
          <div className="p-5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 text-xs leading-relaxed">
            No unassigned trucks are available right now. Please ask your Fleet Admin to add your truck plate number first.
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Unassigned Plate Number
              </label>
              <select
                value={selectedTruckId}
                onChange={(e) => setSelectedTruckId(e.target.value)}
                className="w-full px-3.5 py-3.5 rounded-xl bg-black border border-slate-700 font-mono text-sm text-white focus:border-emerald-500 focus:outline-none"
              >
                {trucks.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.plate_number}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                Truck Color
              </label>
              <div className="grid grid-cols-3 gap-2">
                {TRUCK_COLORS.map((c) => {
                  const active = selectedColor === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColor(c.name)}
                      className={`px-3 py-3 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors ${
                        active
                          ? "border-emerald-500 bg-emerald-500/15 text-white"
                          : "border-slate-700 bg-black text-slate-300 hover:border-slate-500"
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/30 shrink-0"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="w-full py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition-colors"
            >
              Lock This Truck to My Account
            </button>
          </div>
        )}
      </div>

      {/* Strict Lifetime Confirmation Modal */}
      {confirmOpen && selectedTruck && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-amber-500/50 bg-surface p-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <p className="text-sm text-white leading-relaxed">
                Are you sure you drive{" "}
                <strong className="font-mono text-amber-300">
                  {selectedTruck.plate_number} ({selectedColor})
                </strong>
                ? You can only choose your truck <strong>ONCE for life</strong>. Only an Admin can reset this.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmClaim}
                className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold disabled:opacity-50"
              >
                {submitting ? "Locking..." : "Yes, Lock My Truck"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-3 rounded-xl border border-slate-700 text-xs text-slate-300"
              >
                Go Back
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
