export const SITE = {
  name: "SnapSplit",
  title: "SnapSplit: Scan a bill, split it fairly, get paid by UPI",
  description:
    "Photograph a restaurant bill, tap who had what, and send everyone their exact share with a UPI QR code. Reads the bill on your phone, works offline, free with no sign-up.",
  keywords: ["bill splitter", "split bill India", "UPI split", "Splitwise alternative", "receipt scanner", "split restaurant bill", "GST split"],
} as const;

export function getSiteUrl(): string {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const raw = process.env.NEXT_PUBLIC_SITE_URL || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000");
  return raw.replace(/\/+$/, "");
}
