"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Truck, ArrowLeft } from "lucide-react";
import { apiRequest, setToken } from "@/lib/api";

export default function AdminRegisterPage() {
  const router = useRouter();
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!/^\d{4,6}$/.test(pin.trim())) {
      setError("Admin PIN must be 4 to 6 digits.");
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string }>("/api/admin/register/", {
        method: "POST",
        body: {
          company_name: companyName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          pin: pin.trim(),
        },
      });
      setToken("admin", data.token);
      router.push("/admin/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create admin account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black bg-dot-grid flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-surface p-6 sm:p-8 space-y-6">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to FleetLog
        </Link>

        <div className="space-y-1.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-black flex items-center justify-center mb-3">
            <Truck className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-extrabold text-white">Create Fleet Admin Account</h1>
          <p className="text-xs text-slate-400">
            You&apos;ll receive a unique shareable Company ID (e.g. TRK-4821) immediately.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Company Name</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Apex Haulage Ltd"
              className="w-full px-3.5 py-3 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@yourcompany.com"
              className="w-full px-3.5 py-3 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Phone Number (Optional)</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0803 000 0000"
              className="w-full px-3.5 py-3 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Admin PIN (4–6 digits)</label>
            <input
              type="password"
              inputMode="numeric"
              required
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              className="w-full px-3.5 py-3 rounded-xl bg-black border border-slate-700 text-sm text-white tracking-widest placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm disabled:opacity-50 transition-colors"
          >
            {loading ? "Creating account..." : "Create Admin Account"}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Already registered?{" "}
          <Link href="/admin/login" className="text-amber-400 font-semibold hover:underline">
            Admin Login
          </Link>
        </p>
      </div>
    </div>
  );
}
