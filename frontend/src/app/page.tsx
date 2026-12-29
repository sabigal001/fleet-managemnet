import Link from "next/link";
import { Truck, ShieldCheck, WifiOff, FileDown, ArrowRight } from "lucide-react";
import { PwaInstallBanner } from "@/components/PwaInstallBanner";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-black text-slate-50 bg-dot-grid flex flex-col">
      {/* Floating Glassmorphic Header */}
      <header className="sticky top-0 z-40 glass-header">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-black flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <span className="font-bold text-base tracking-tight text-white">FleetLog</span>
          </Link>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link
              href="/pricing"
              className="hidden sm:inline-flex px-3 py-1.5 rounded-lg text-slate-300 hover:text-white transition-colors"
            >
              Pricing
            </Link>
            <Link
              href="/driver/login"
              className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors"
            >
              Driver Login
            </Link>
            <Link
              href="/admin/login"
              className="px-3 py-1.5 rounded-lg bg-white text-black hover:bg-slate-200 transition-colors"
            >
              Admin Login
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-12 sm:py-20 space-y-12">
        <PwaInstallBanner />

        {/* Hero */}
        <section className="text-center max-w-3xl mx-auto space-y-6">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400 text-[11px] font-semibold uppercase tracking-wider">
            Low-Data PWA • Offline-First Sync
          </span>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.08] text-white">
            Paper truck logbooks,{" "}
            <span className="text-emerald-400">rebuilt for weak 3G.</span>
          </h1>

          <p className="text-base sm:text-lg text-slate-400 leading-relaxed max-w-2xl mx-auto">
            Drivers submit daily revenue &amp; fuel logs in seconds—even without signal. Fleet admins approve entries, auto-calculate net profit, and export clean PDF reports in one tap.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-2">
            <Link
              href="/admin/register"
              className="inline-flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-sm sm:text-base transition-colors"
            >
              <span>Sign Up as Fleet Admin</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/driver/register"
              className="inline-flex items-center justify-center gap-2 px-6 py-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm sm:text-base transition-colors"
            >
              <span>Sign Up as Driver</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

        {/* 3-Step Visual Breakdown */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
          <div className="rounded-2xl border border-slate-800 bg-card/90 p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <p className="text-[11px] font-mono text-amber-400">STEP 01</p>
            <h2 className="text-lg font-bold text-white">Index Your Fleet</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Admin registers, gets a shareable Company ID (e.g. <span className="font-mono text-slate-200">TRK-4821</span>), and adds truck plate numbers singly or in bulk.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-card/90 p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
              <WifiOff className="w-5 h-5" />
            </div>
            <p className="text-[11px] font-mono text-emerald-400">STEP 02</p>
            <h2 className="text-lg font-bold text-white">Lock Truck &amp; Log Offline</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Each driver claims their plate + color once for life, then logs daily revenue &amp; fuel. No network? Logs queue locally and auto-sync later.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-card/90 p-6 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center">
              <FileDown className="w-5 h-5" />
            </div>
            <p className="text-[11px] font-mono text-slate-400">STEP 03</p>
            <h2 className="text-lg font-bold text-white">Approve &amp; Export PDF</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              One-tap approve or reject logs. Auto-sum gross revenue, fuel expenses, and net profit by date or truck, then download a print-ready PDF.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-900 py-6 px-4 text-center text-xs text-slate-500">
        FleetLog • Built for commercial truck fleets &amp; low-bandwidth mobile networks.
      </footer>
    </div>
  );
}
