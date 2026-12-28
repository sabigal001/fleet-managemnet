import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FleetLog — Truck Fleet & Driver Logbook",
  description:
    "Low-data, offline-first commercial truck fleet management and daily driver revenue/expense logging PWA.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-black text-slate-50 font-sans selection:bg-amber-500 selection:text-black">
        {children}
      </body>
    </html>
  );
}
