import type { MetadataRoute } from "next";

const BASE = "https://fleet-management-gamma.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  const routes: { path: string; priority: number; freq: "daily" | "weekly" | "monthly" }[] = [
    { path: "", priority: 1.0, freq: "daily" },
    { path: "/pricing", priority: 0.9, freq: "weekly" },
    { path: "/admin/register", priority: 0.8, freq: "monthly" },
    { path: "/admin/login", priority: 0.7, freq: "monthly" },
    { path: "/driver/register", priority: 0.8, freq: "monthly" },
    { path: "/driver/login", priority: 0.7, freq: "monthly" },
  ];

  return routes.map((r) => ({
    url: `${BASE}${r.path}`,
    lastModified: new Date(),
    changeFrequency: r.freq,
    priority: r.priority,
  }));
}
