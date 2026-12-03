import { formatINR } from "./money";
import type { Split, Summary } from "./split";

/** Plain-text summary for WhatsApp or any chat app. *bold* is WhatsApp markup. */
export function splitMessage(split: Split, summary: Summary, link: string | null): string {
  const payer = split.people.find((p) => p.id === split.payerId);
  const lines = [`🧾 *${split.title || "Bill"}*: ${formatINR(summary.total)}`];
  if (payer) lines.push(`Paid by ${payer.name || "someone"}${split.upiId ? ` (UPI: ${split.upiId})` : ""}`);
  lines.push("");
  for (const s of summary.shares) {
    const isPayer = s.person.id === split.payerId;
    const done = !isPayer && split.settled.includes(s.person.id);
    lines.push(`• ${s.person.name || "Someone"}: ${formatINR(s.total)}${isPayer ? " (paid the bill)" : done ? " ✅" : ""}`);
  }
  if (link) {
    lines.push("", "See your items and pay by UPI:", link);
  }
  return lines.join("\n");
}
