"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Truck, ArrowLeft } from "lucide-react";
import { apiRequest, setToken } from "@/lib/api";

export default function DriverRegisterPage() {
  const router = useRouter();
  const [companyCode, setCompanyCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [passcode, setPasscode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!/^\d{4}$/.test(passcode.trim())) {
      setError("Driver passcode must be exactly 4 digits.");
      return;
    }
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string }>("/api/driver/register/", {
        method: "POST",
        body: {
          company_code: companyCode.trim().toUpperCase(),
          full_name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          passcode: passcode.trim(),
        },
      });
      setToken("driver", data.token);
      router.push("/driver/claim-truck");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register driver.");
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
          <div className="w-10 h-10 rounded-xl bg-emerald-500 text-black flex items-center justify-center mb-3">
            <Truck className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-extrabold text-white">Driver Sign Up</h1>
          <p className="text-xs text-slate-400">
            Ask your Fleet Admin for your Company ID (e.g. TRK-4821).
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 text-xs">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Company ID</label>
            <input
              type="text"
              required
              value={companyCode}
              onChange={(e) => setCompanyCode(e.target.value.toUpperCase())}
              placeholder="TRK-4821"
              className="w-full px-3.5 py-3.5 rounded-xl bg-black border border-slate-700 font-mono text-sm text-white uppercase placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Emeka Okafor"
              className="w-full px-3.5 py-3.5 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Phone Number</label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08030001111"
              className="w-full px-3.5 py-3.5 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email (Optional)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="driver@example.com"
              className="w-full px-3.5 py-3.5 rounded-xl bg-black border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">4-Digit Passcode</label>
            <input
              type="password"
              inputMode="numeric"
              required
              maxLength={4}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              className="w-full px-3.5 py-3.5 rounded-xl bg-black border border-slate-700 text-sm text-white tracking-widest placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm disabled:opacity-50 transition-colors"
          >
            {loading ? "Registering..." : "Continue to Pick My Truck"}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Already have an account?{" "}
          <Link href="/driver/login" className="text-emerald-400 font-semibold hover:underline">
            Driver Login
          </Link>
        </p>
      </div>
    </div>
  );
}
