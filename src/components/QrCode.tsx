"use client";

import { useEffect, useState } from "react";

/** Renders `value` as a QR code image, generated on the device. */
export function QrCode({ value, label, size = 220 }: { value: string; label: string; size?: number }) {
  const [src, setSrc] = useState<{ value: string; url: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("qrcode")
      .then((QR) => QR.toDataURL(value, { margin: 1, width: size * 2, errorCorrectionLevel: "M", color: { dark: "#0f172a", light: "#ffffff" } }))
      .then((url) => !cancelled && setSrc({ value, url }))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  return (
    <div className="flex items-center justify-center rounded-2xl bg-white p-3" style={{ width: size + 24, height: size + 24 }}>
      {src?.value === value ? (
        // eslint-disable-next-line @next/next/no-img-element -- generated data URL
        <img src={src.url} alt={label} width={size} height={size} />
      ) : (
        <span className="text-xs text-slate-400">Making QR…</span>
      )}
    </div>
  );
}
