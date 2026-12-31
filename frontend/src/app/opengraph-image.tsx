import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "FleetLog — Commercial Truck Fleet & Driver Logbook";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px",
          backgroundColor: "#050507",
          backgroundImage:
            "linear-gradient(135deg, #050507 0%, #0f172a 55%, #1f1708 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
          border: "1px solid #1e293b",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <div
              style={{
                width: "58px",
                height: "58px",
                borderRadius: "16px",
                backgroundImage: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
                color: "#000000",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "28px",
                fontWeight: 900,
              }}
            >
              FL
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "32px", fontWeight: 800, letterSpacing: "-0.03em" }}>
                FleetLog
              </span>
              <span style={{ fontSize: "14px", color: "#94a3b8", letterSpacing: "0.08em" }}>
                TRUCK FLEET &amp; DRIVER LOGBOOK
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 18px",
              borderRadius: "999px",
              backgroundColor: "rgba(16, 185, 129, 0.14)",
              border: "1px solid rgba(16, 185, 129, 0.4)",
              color: "#6ee7b7",
              fontSize: "16px",
              fontWeight: 700,
            }}
          >
            Offline-First PWA
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "960px" }}>
          <div
            style={{
              fontSize: "60px",
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.03em",
            }}
          >
            Run your truck fleet without paper logbooks.
          </div>
          <div style={{ fontSize: "26px", color: "#cbd5e1", lineHeight: 1.35 }}>
            Daily driver revenue, fuel &amp; expenses, receipt uploads, admin approvals, net profit auto-calculations, and one-click PDF reports.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              gap: "22px",
              fontSize: "19px",
              color: "#fbbf24",
              fontWeight: 700,
            }}
          >
            <span>Low-Data 3G Ready</span>
            <span>•</span>
            <span>PDF Profit Reports</span>
            <span>•</span>
            <span>Custom Driver Forms</span>
          </div>
          <div style={{ fontSize: "18px", color: "#94a3b8", fontWeight: 600 }}>
            fleet-management-gamma.vercel.app
          </div>
        </div>
      </div>
    ),
    size
  );
}
