import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/admin/login", "/admin/register", "/driver/login", "/driver/register"],
        disallow: ["/admin/dashboard", "/driver/dashboard", "/driver/claim-truck"],
      },
    ],
    sitemap: "https://fleet-management-gamma.vercel.app/sitemap.xml",
    host: "https://fleet-management-gamma.vercel.app",
  };
}
