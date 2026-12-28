"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Truck, ArrowLeft } from "lucide-react";
import { apiRequest, setToken } from "@/lib/api";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string }>("/api/admin/login/", {
        method: "POST",
        body: { email: email.trim(), pin: pin.trim() },
      });
      setToken("admin", data.token);
      router.push("/admin/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid email or PIN.");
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
          <h1 className="text-2xl font-extrabold text-white">Fleet Admin Login</h1>
          <p className="text-xs text-slate-400">Enter your registered email and 4–6 digit Admin PIN.</p>
        </div>

        {error && (
          <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@demo.fleet"
              className="w-full px-3.5 py-3 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Admin PIN</label>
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
            {loading ? "Signing in..." : "Open Admin Dashboard"}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Need a company account?{" "}
          <Link href="/admin/register" className="text-amber-400 font-semibold hover:underline">
            Sign Up as Fleet Admin
          </Link>
        </p>
      </div>
    </div>
  );
}
