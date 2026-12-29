"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  Truck,
  Check,
  ArrowLeft,
  Globe,
  ArrowRight,
  Copy,
  Upload,
  X,
  CheckCircle2,
  Building2,
} from "lucide-react";

interface PlanItem {
  id: "free" | "pro" | "max";
  name: string;
  price: string;
  amount: string;
  period: string;
  limit: string;
  badge?: string;
  topBar: string;
  cardBorder: string;
  ctaStyle: string;
  ctaLabel: string;
  features: string[];
}

const PLANS: PlanItem[] = [
  {
    id: "free",
    name: "Free",
    price: "₦0",
    amount: "0",
    period: "Starter plan",
    limit: "2 vehicles • 2 drivers",
    topBar: "bg-slate-600",
    cardBorder: "border-slate-800 hover:border-slate-700",
    ctaStyle: "bg-slate-900 hover:bg-slate-800 text-white border border-slate-700",
    ctaLabel: "Start Free",
    features: [
      "Up to 2 indexed trucks/vehicles",
      "Up to 2 registered drivers",
      "Daily driver revenue, fuel & expense logs",
      "Trip title, required notes & date picker",
      "Offline-first IndexedDB sync for weak 3G",
      "Approve / Reject queue, History & PDF export",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: "₦50,000",
    amount: "50,000",
    period: "Per fleet license",
    limit: "15 vehicles • 10 drivers",
    badge: "Most Popular",
    topBar: "bg-amber-500",
    cardBorder: "border-amber-500/50 hover:border-amber-400",
    ctaStyle: "bg-amber-500 hover:bg-amber-400 text-black",
    ctaLabel: "Upgrade to Pro",
    features: [
      "Up to 15 indexed trucks/vehicles",
      "Up to 10 registered drivers",
      "Everything in the Free plan",
      "Unlimited receipt photo uploads per log",
      "Multi-truck toggle for drivers (2+ trucks)",
      "Full date-range & per-truck PDF reports",
    ],
  },
  {
    id: "max",
    name: "Max",
    price: "₦150,000",
    amount: "150,000",
    period: "Complete enterprise suite",
    limit: "Unlimited vehicles • Unlimited drivers",
    badge: "Free Website Included",
    topBar: "bg-emerald-500",
    cardBorder: "border-emerald-500/50 hover:border-emerald-400",
    ctaStyle: "bg-emerald-500 hover:bg-emerald-400 text-black",
    ctaLabel: "Get Max Plan",
    features: [
      "Unlimited trucks & unlimited drivers",
      "Everything in the Pro plan",
      "FREE custom personal company website",
      "Branded domain & custom fleet onboarding",
      "Full receipt archives & PDF reporting",
      "Dedicated account support",
    ],
  },
];

export default function PricingPage() {
  const [selectedPlan, setSelectedPlan] = useState<PlanItem | null>(null);
  const [copied, setCopied] = useState(false);
  const [receiptName, setReceiptName] = useState<string>("");
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [submittedDemo, setSubmittedDemo] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const openPaymentModal = (plan: PlanItem) => {
    setSelectedPlan(plan);
    setCopied(false);
    setSubmittedDemo(false);
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setReceiptPreview(null);
    setReceiptName("");
  };

  const closeModal = () => {
    setSelectedPlan(null);
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    setReceiptPreview(null);
    setReceiptName("");
    setSubmittedDemo(false);
  };

  const copyAccountNumber = async () => {
    await navigator.clipboard.writeText("8037498774").catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReceiptPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (receiptPreview) URL.revokeObjectURL(receiptPreview);
    // Kept strictly in local browser memory only — never uploaded to any server
    setReceiptName(file.name);
    setReceiptPreview(URL.createObjectURL(file));
  };

  const handleConfirmDemo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptName) return;
    setSubmittedDemo(true);
  };

  return (
    <div className="min-h-screen bg-[#06090F] text-slate-50 flex flex-col">
      {/* Crisp Fleetio-inspired Top Bar */}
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
              className="px-3 py-1.5 rounded-lg border border-slate-700 text-slate-200 hover:border-slate-500 transition-colors"
            >
              Dashboard
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white text-black hover:bg-slate-200 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-4 py-10 sm:py-16 space-y-12">
        {/* Clean Centered Header */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400">
            Transparent Fleet Plans
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
            Built for every stage of your fleet.
          </h1>
          <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
            No bloated GPS hardware contracts. Pick a plan that matches your truck count and scale whenever you&apos;re ready.
          </p>
        </div>

        {/* Fleetio-style Structured Pricing Cards (1 col mobile → 3 col desktop) */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {PLANS.map((plan) => (
            <div
              key={plan.id}
              className={`rounded-2xl bg-[#0D111A] border overflow-hidden flex flex-col justify-between transition-colors ${plan.cardBorder}`}
            >
              <div>
                {/* Crisp top color indicator bar */}
                <div className={`h-1.5 w-full ${plan.topBar}`} />

                <div className="p-6 space-y-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-extrabold text-white">{plan.name}</h2>
                      <p className="text-xs text-slate-400 mt-0.5">{plan.period}</p>
                    </div>
                    {plan.badge && (
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md shrink-0 ${
                          plan.id === "max"
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                        }`}
                      >
                        {plan.badge}
                      </span>
                    )}
                  </div>

                  <div className="pb-5 border-b border-slate-800/90">
                    <p className="text-3xl sm:text-4xl font-extrabold font-mono text-white tracking-tight">
                      {plan.price}
                    </p>
                    <div className="mt-3 inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#06090F] border border-slate-800 text-xs font-semibold text-slate-200">
                      {plan.id === "max" ? (
                        <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Truck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      <span>{plan.limit}</span>
                    </div>
                  </div>

                  <ul className="space-y-3 text-xs sm:text-sm text-slate-300">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5">
                        <Check
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            plan.id === "max" ? "text-emerald-400" : "text-amber-400"
                          }`}
                        />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="p-6 pt-0">
                {plan.id === "free" ? (
                  <Link
                    href="/admin/register"
                    className={`w-full py-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${plan.ctaStyle}`}
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => openPaymentModal(plan)}
                    className={`w-full py-3 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${plan.ctaStyle}`}
                  >
                    <span>{plan.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      </main>

      {/* Demo Manual Payment Modal — Receipt stays strictly local in browser memory */}
      {selectedPlan && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0D111A] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`h-1.5 w-full ${selectedPlan.topBar}`} />

            <div className="p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                    Demo Manual Transfer
                  </span>
                  <h2 className="text-xl font-extrabold text-white mt-0.5">
                    Pay for {selectedPlan.name} Plan ({selectedPlan.price})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeModal}
                  aria-label="Close payment modal"
                  className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {submittedDemo ? (
                <div className="py-4 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-400 mx-auto flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1.5">
                    <h3 className="text-lg font-bold text-white">Demo Receipt Attached</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      This is a <strong className="text-white">demo preview only</strong> — your receipt (
                      <span className="font-mono text-slate-300">{receiptName}</span>) stayed inside your browser and was{" "}
                      <strong>not sent or stored anywhere</strong>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeModal}
                    className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-sm font-bold"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form onSubmit={handleConfirmDemo} className="space-y-4">
                  {/* Bank Transfer Card */}
                  <div className="rounded-xl border border-slate-800 bg-[#06090F] p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 pb-2 border-b border-slate-800">
                      <Building2 className="w-4 h-4 text-amber-400" />
                      <span>Transfer Details</span>
                    </div>

                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-400">Bank / Wallet</span>
                      <span className="font-bold text-white">PalmPay</span>
                    </div>

                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-400">Account Number</span>
                      <button
                        type="button"
                        onClick={copyAccountNumber}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 hover:border-amber-500/60 font-mono font-bold text-sm text-amber-300 transition-colors"
                      >
                        <span>8037498774</span>
                        {copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-400">Account Name</span>
                      <span className="font-bold text-white">Alabi Muiz</span>
                    </div>

                    <div className="flex items-center justify-between text-xs gap-2 pt-2 border-t border-slate-800">
                      <span className="text-slate-400">Amount</span>
                      <span className="font-mono font-extrabold text-base text-emerald-400">
                        {selectedPlan.price}
                      </span>
                    </div>
                  </div>

                  {/* Client-side Only Receipt Picker */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-300">
                      Upload Payment Receipt (Demo Preview)
                    </label>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleReceiptPick}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="w-full py-3.5 px-4 rounded-xl border border-dashed border-slate-600 hover:border-amber-500 bg-[#06090F] text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition-colors"
                    >
                      <Upload className="w-4 h-4 text-amber-400" />
                      <span>{receiptName ? `Selected: ${receiptName}` : "Choose Receipt Image or PDF"}</span>
                    </button>
                    {receiptPreview && (
                      <div className="rounded-xl overflow-hidden border border-slate-800 bg-black p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={receiptPreview}
                          alt="Local receipt preview"
                          className="max-h-40 w-full object-contain rounded-lg"
                        />
                      </div>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Demo only — this receipt stays locally in your browser and is not sent to any server.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={!receiptName}
                    className={`w-full py-3.5 rounded-xl text-sm font-bold disabled:opacity-40 transition-colors ${selectedPlan.ctaStyle}`}
                  >
                    Submit Receipt (Demo)
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
