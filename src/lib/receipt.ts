import type { ExtraKind } from "./split";

/**
 * Turns OCR text from a restaurant or shop bill into line items and charges.
 * Works on the common Indian bill layout: one item per line with the amount at
 * the end, followed by sub total, CGST/SGST, service charge, round off and total.
 * OCR is never perfect, so the result is always shown to the user for editing.
 */

export interface ParsedItem {
  name: string;
  amount: number;
  qty: number | null;
}

export interface ParsedExtra {
  kind: ExtraKind;
  label: string;
  amount: number;
}

export interface ParsedReceipt {
  merchant: string | null;
  items: ParsedItem[];
  extras: ParsedExtra[];
  subtotal: number | null;
  total: number | null;
}

const NUMBER = /^-?\d{1,8}(?:\.\d{1,2})?$/;

/** Fixes typical OCR mistakes inside a number token and returns it in plain form, or null. */
export function normalizeNumber(token: string): string | null {
  let t = token.replace(/^[₹(]+|[)]+$/g, "").replace(/^(rs\.?|inr)/i, "");
  if (!/\d/.test(t)) return null;
  // Letters OCR confuses with digits, only when the token is otherwise numeric.
  if (/^[\dOoIlSB.,-]+$/.test(t)) t = t.replace(/[Oo]/g, "0").replace(/[Il]/g, "1").replace(/S/g, "5").replace(/B/g, "8");
  let negative = false;
  if (t.endsWith("-")) {
    negative = true;
    t = t.slice(0, -1);
  }
  if (t.startsWith("-")) {
    negative = true;
    t = t.slice(1);
  }
  // "280,00" uses a decimal comma; "1,280.00" and "1,28,000" use thousands separators.
  if (/^\d+,\d{2}$/.test(t)) t = t.replace(",", ".");
  else t = t.replace(/,/g, "");
  // A space or OCR noise sometimes turns "280.00" into "280.00." or "280 .00".
  t = t.replace(/\.$/, "");
  if (!NUMBER.test(t)) return null;
  return negative ? `-${t}` : t;
}

function toPaise(n: string): number {
  return Math.round(Number(n) * 100);
}

const SKIP =
  /\b(bill\s*no|invoice|inv\s*no|gstin|gst\s*no|fssai|phone|ph|mob(ile)?|tel|date|dt|time|table|tbl|cashier|waiter|steward|captain|kot|bot|order\s*(no|id)|token|pax|covers?|guests?|thank|visit|cin|pan|hsn|sac|card|cash|tender(ed)?|change|balance|paid|upi|wallet|items?\s*count|no\.?\s*of\s*items|qty|quantity|total\s*items?|server|user|terminal|txn|ref|bill\s*(dt|date))\b/i;
const TOTAL = /\b(grand\s*total|net\s*(amount|amt|payable|total|bill)|total\s*(amount|amt|payable|due|bill)?|amount\s*(payable|due)|bill\s*amount|payable)\b/i;
const SUBTOTAL = /\b(sub\s*-?\s*total|item\s*total|food\s*total|gross(\s*(amount|amt|total))?|taxable(\s*(amount|amt|value))?|total\s*before\s*tax)\b/i;
const TAX = /\b(c\s*gst|s\s*gst|i\s*gst|ut\s*gst|gst|vat|cess|tax(es)?)\b/i;
const SERVICE = /\b(service|svc|serv\.?\s*ch(g|arge)?|s\.?\s*charge|packing|packaging|parcel|delivery|container)\b/i;
const DISCOUNT = /\b(discount|disc|less|offer|promo|coupon|savings?|loyalty)\b/i;
const ROUND = /\b(round(ed|ing)?\s*(off)?|r\s*\/?\s*off|roundoff)\b/i;
const TIP = /\b(tip|gratuity)\b/i;

function cleanName(tokens: string[]): { name: string; qty: number | null } {
  let qty: number | null = null;
  const t = [...tokens];
  // Leading quantity: "2 Butter Naan", "2x Butter Naan", "2 x Butter Naan"
  const lead = t[0]?.match(/^(\d{1,2})(x|×)?$/i);
  if (lead && t.length > 1) {
    qty = Number(lead[1]);
    t.shift();
    if (/^(x|×)$/i.test(t[0] ?? "")) t.shift();
  }
  const name = t
    .join(" ")
    .replace(/^[^\p{L}\d(]+/u, "")
    .replace(/[\s:=@*.\-|_~]+$/u, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return { name, qty };
}

function letters(s: string): number {
  return (s.match(/\p{L}/gu) ?? []).length;
}

export function parseReceipt(text: string): ParsedReceipt {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/[|]/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const items: ParsedItem[] = [];
  const extras: ParsedExtra[] = [];
  const totals: number[] = [];
  let subtotal: number | null = null;
  let merchant: string | null = null;

  lines.forEach((line, lineNo) => {
    const tokens = line.split(" ");
    const numbers: string[] = [];
    while (tokens.length) {
      const n = normalizeNumber(tokens[tokens.length - 1]!);
      if (n === null) break;
      numbers.unshift(n);
      tokens.pop();
    }

    if (!numbers.length) {
      // The shop name is usually the first line of text without an amount.
      if (merchant === null && lineNo < 4 && letters(line) >= 3 && !SKIP.test(line) && !TAX.test(line)) {
        merchant = line.replace(/[^\p{L}\d &'.-]/gu, "").trim().slice(0, 60) || null;
      }
      return;
    }

    const { name, qty: leadQty } = cleanName(tokens);
    const label = name || line;
    const amountStr = numbers[numbers.length - 1]!;
    const amount = toPaise(amountStr);

    if (ROUND.test(label)) {
      if (amount !== 0) extras.push({ kind: "other", label: "Round off", amount });
      return;
    }
    if (DISCOUNT.test(label)) {
      if (amount !== 0) extras.push({ kind: "discount", label: name || "Discount", amount: Math.abs(amount) });
      return;
    }
    if (SUBTOTAL.test(label)) {
      subtotal = Math.abs(amount);
      return;
    }
    if (SKIP.test(label)) return;
    // "Total GST 50" is a tax line; "Grand Total (incl. taxes)" is still the total.
    if (TOTAL.test(label) && (!TAX.test(label) || /\b(grand|net|payable|incl)/i.test(label))) {
      totals.push(Math.abs(amount));
      return;
    }
    if (TAX.test(label)) {
      if (amount > 0) extras.push({ kind: "tax", label: taxLabel(label), amount });
      return;
    }
    if (TIP.test(label)) {
      if (amount > 0) extras.push({ kind: "tip", label: "Tip", amount });
      return;
    }
    if (SERVICE.test(label)) {
      if (amount > 0) extras.push({ kind: "service", label: titleCase(name) || "Service charge", amount });
      return;
    }

    // A real item: mostly letters, a positive price.
    if (amount <= 0 || letters(name) < 2 || letters(name) / name.replace(/\s/g, "").length < 0.5) return;
    // "Paneer Tikka 2 280.00 560.00": qty, rate, amount.
    let qty = leadQty;
    if (qty === null && numbers.length >= 2) {
      const first = Number(numbers[0]);
      if (Number.isInteger(first) && first > 0 && first <= 50) qty = first;
    }
    items.push({ name: titleCase(name), amount, qty });
  });

  // Prefer the largest total: bills often print "Total" before tax and "Grand Total" after.
  const total = totals.length ? Math.max(...totals) : null;
  reconcileRounding(items, extras, total);
  return { merchant, items, extras, subtotal, total };
}

function taxLabel(label: string): string {
  const kind = label.match(/\b(c\s*gst|s\s*gst|i\s*gst|ut\s*gst|gst|vat|cess|service\s*tax)\b/i)?.[0];
  const rate = label.match(/(\d{1,2}(?:\.\d{1,2})?)\s*%/)?.[1];
  const base = kind ? kind.replace(/\s+/g, "").toUpperCase().replace("SERVICETAX", "Service tax") : "Tax";
  return rate ? `${base} ${rate}%` : base;
}

function titleCase(s: string): string {
  // OCR often lowercases a leading capital: "paneer Tikka" -> "Paneer Tikka".
  if (s !== s.toUpperCase()) return s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  // Bills are often all caps; "PANEER TIKKA" reads better as "Paneer Tikka".
  return s.toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

/**
 * When items + charges miss the printed total by less than ₹1, the bill's
 * round-off line was lost or misread: set it so the split matches the bill.
 */
function reconcileRounding(items: ParsedItem[], extras: ParsedExtra[], total: number | null) {
  if (total === null) return;
  const sum = (withRound: boolean) =>
    items.reduce((a, i) => a + i.amount, 0) +
    extras.reduce((a, e) => {
      if (!withRound && e.kind === "other") return a;
      return a + (e.kind === "discount" ? -e.amount : e.amount);
    }, 0);
  if (sum(true) === total) return;
  const diff = total - sum(false);
  if (Math.abs(diff) >= 100) return;
  const at = extras.findIndex((e) => e.kind === "other" && e.label === "Round off");
  if (at >= 0) extras.splice(at, 1);
  if (diff !== 0) extras.push({ kind: "other", label: "Round off", amount: diff });
}
