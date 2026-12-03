import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** App icon: a receipt with a split line, on the brand green. */
export default function Icon() {
  return new ImageResponse(<Mark size={512} />, size);
}

export function Mark({ size: s }: { size: number }) {
  const u = s / 512;
  return (
    <div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #059669, #065f46)" }}>
      <div style={{ display: "flex", flexDirection: "column", width: 240 * u, height: 300 * u, background: "#ffffff", borderRadius: 24 * u, padding: 36 * u, gap: 20 * u }}>
        <div style={{ display: "flex", width: 120 * u, height: 22 * u, borderRadius: 11 * u, background: "#059669" }} />
        <div style={{ display: "flex", width: 168 * u, height: 14 * u, borderRadius: 7 * u, background: "#cbd5e1" }} />
        <div style={{ display: "flex", width: 140 * u, height: 14 * u, borderRadius: 7 * u, background: "#cbd5e1" }} />
        <div style={{ display: "flex", width: 168 * u, height: 0, borderTop: `${6 * u}px dashed #059669`, marginTop: 6 * u }} />
        <div style={{ display: "flex", justifyContent: "space-between", width: 168 * u }}>
          <div style={{ display: "flex", width: 74 * u, height: 26 * u, borderRadius: 13 * u, background: "#fbbf24" }} />
          <div style={{ display: "flex", width: 74 * u, height: 26 * u, borderRadius: 13 * u, background: "#38bdf8" }} />
        </div>
      </div>
    </div>
  );
}
