import type { Metadata, Viewport } from "next";
import "./globals.css";

const SITE_URL = "https://fleet-management-gamma.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "FleetLog — Commercial Truck Fleet & Driver Logbook",
    template: "%s | FleetLog",
  },
  description:
    "Low-data, offline-first commercial truck fleet management and daily driver revenue, fuel & expense logging PWA. Approve driver logs, attach receipts, calculate net profit automatically, and export clean PDF reports.",
  applicationName: "FleetLog",
  category: "business",
  keywords: [
    "fleet management Nigeria",
    "truck fleet logbook app",
    "haulage management software",
    "commercial truck expense tracker",
    "driver daily activity log",
    "offline fleet PWA",
    "logistics profit calculator",
    "diesel and fuel expense log",
    "FleetLog",
    "Nigeria transport business app",
  ],
  authors: [{ name: "FleetLog" }],
  creator: "FleetLog",
  publisher: "FleetLog",
  alternates: {
    canonical: "/",
  },
  manifest: "/manifest.json",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: ["/icon.svg"],
    apple: ["/icon.svg"],
  },
  openGraph: {
    type: "website",
    locale: "en_NG",
    url: SITE_URL,
    siteName: "FleetLog",
    title: "FleetLog — Run Your Truck Fleet Without Paper Logbooks",
    description:
      "Offline-first truck fleet management & daily driver logging. Track revenue, fuel, expenses, receipts, approvals, and PDF profit reports from any phone.",
  },
  twitter: {
    card: "summary_large_image",
    title: "FleetLog — Commercial Truck Fleet & Driver Logbook",
    description:
      "Low-data offline-first fleet management for haulage businesses: driver logs, approvals, receipts, auto net profit, and PDF reports.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "FleetLog",
      url: SITE_URL,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Android, iOS",
      description:
        "Offline-first commercial truck fleet management and daily driver revenue/expense logging Progressive Web App.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "NGN",
      },
    },
    {
      "@type": "Organization",
      name: "FleetLog",
      url: SITE_URL,
      logo: `${SITE_URL}/icon.svg`,
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-screen bg-black text-slate-50 font-sans selection:bg-amber-500 selection:text-black">
        {children}
      </body>
    </html>
  );
}
