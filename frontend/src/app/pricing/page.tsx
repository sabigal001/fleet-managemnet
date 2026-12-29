import Link from "next/link";
import { Truck, Check, ArrowLeft, Globe, Sparkles, ArrowRight } from "lucide-react";

const PLANS = [
  {
    name: "Free",
    price: "₦0",
    period: "Forever free starter",
    limit: "Up to 2 vehicles",
    accent: "border-slate-800 bg-card",
    ctaStyle: "bg-slate-800 hover:bg-slate-700 text-white",
    ctaLabel: "Start Free",
    ctaHref: "/admin/register",
    features: [
      "Up to 2 indexed trucks/vehicles",
      "Daily driver revenue, fuel & expense logging",
      "Trip title, required notes & date picker",
      "Offline-first IndexedDB sync for weak 3G",
      "Approve / Reject queue & History tab",
      "Auto-calculated profit & PDF export",
    ],
  },
  {
    name: "Pro",
    price: "₦50,000",
    period: "Per fleet license",
    limit: "Up to 15 vehicles",
    badge: "Most Popular",
    accent: "border-amber-500/70 bg-card ring-1 ring-amber-500/30",
    ctaStyle: "bg-amber-500 hover:bg-amber-400 text-black",
    ctaLabel: "Upgrade to Pro",
    ctaHref: "/admin/register",
    features: [
      "Up to 15 indexed trucks/vehicles",
      "Everything in the Free plan",
      "Unlimited receipt photo uploads per log",
      "Multi-truck toggle for drivers (2+ trucks)",
      "Full date-range & per-truck PDF reports",
      "Priority WhatsApp/phone setup support",
    ],
  },
  {
    name: "Max",
    price: "₦150,000",
    period: "Complete enterprise package",
    limit: "Unlimited vehicles",
    badge: "Includes Free Website",
    accent: "border-emerald-500/70 bg-card ring-1 ring-emerald-500/30",
    ctaStyle: "bg-emerald-500 hover:bg-emerald-400 text-black",
    ctaLabel: "Get Max Plan",
    ctaHref: "/admin/register",
    features: [
      "Unlimited trucks, drivers & daily logs",
      "Everything in the Pro plan",
      "FREE custom personal company website",
      "Branded domain & custom fleet onboarding",
      "Unlimited receipt archives & PDF reporting",
      "Dedicated support & future Paystack billing",
    ],
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-black text-slate-50 bg-dot-grid flex flex-col">
      <header className="sticky top-0 z-40 glass-header">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-black flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <span className="font-bold text-base tracking-tight text-white">FleetLog</span>
          </Link>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link
              href="/admin/dashboard"
              className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-200 hover:border-slate-500"
            >
              Dashboard
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-black hover:bg-slate-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-10 sm:py-16 space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-400 text-[11px] font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> Simple Fleet Pricing
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
            Grow your fleet without paper chaos.
          </h1>
          <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
            Start free with up to 2 vehicles, upgrade to Pro for growing haulage operations, or go Max for unlimited vehicles plus a free personal website.
          </p>
        </div>

        {/* Mobile-first responsive 1 → 3 column pricing grid */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 ${plan.accent}`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h2 className="text-xl font-extrabold text-white">{plan.name}</h2>
                  {plan.badge && (
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${
                        plan.name === "Max"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-3xl sm:text-4xl font-extrabold font-mono text-white">
                    {plan.price}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">{plan.period}</p>
                </div>

                <div className="px-3 py-2 rounded-xl bg-black/60 border border-slate-800 text-xs font-semibold text-white inline-flex items-center gap-2">
                  {plan.name === "Max" ? (
                    <Globe className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Truck className="w-4 h-4 text-amber-400 shrink-0" />
                  )}
                  <span>{plan.limit}</span>
                </div>

                <ul className="space-y-2.5 text-xs sm:text-sm text-slate-300">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={plan.ctaHref}
                className={`w-full py-3.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${plan.ctaStyle}`}
              >
                <span>{plan.ctaLabel}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </section>

        <div className="rounded-2xl border border-slate-800 bg-surface p-5 text-center text-xs text-slate-400 leading-relaxed max-w-2xl mx-auto">
          Online Paystack checkout is coming soon. To activate <strong className="text-amber-400">Pro</strong> or{" "}
          <strong className="text-emerald-400">Max</strong> on your Company ID right now, ask the platform owner to toggle{" "}
          <span className="font-mono text-slate-200">is_paid_company</span> inside Django Admin.
        </div>
      </main>
    </div>
  );
}
