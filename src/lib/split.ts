import { allocate, MAX_AMOUNT } from "./money";
import { isValidUpiId } from "./upi";

export interface Person {
  id: string;
  name: string;
}

export interface Item {
  id: string;
  name: string;
  /** Line total in paise. */
  amount: number;
  /** Who shares this item. Empty means everyone. */
  people: string[];
}

export type ExtraKind = "tax" | "service" | "discount" | "tip" | "other";

export interface Extra {
  id: string;
  kind: ExtraKind;
  label: string;
  /** Paise. Discounts are stored positive and subtracted; "other" (e.g. round off) may be negative. */
  amount: number;
}

export interface Split {
  v: 1;
  id: string;
  title: string;
  createdAt: number;
  people: Person[];
  items: Item[];
  extras: Extra[];
  /** The person who paid the bill and collects from everyone else. */
  payerId: string;
  /** Payer's UPI ID, used for payment links and QR codes. */
  upiId: string;
  /** Grand total printed on the bill, if known, to check the items against. */
  billTotal: number | null;
  /** People who have paid their share. */
  settled: string[];
}

export const EXTRA_LABELS: Record<ExtraKind, string> = {
  tax: "Tax",
  service: "Service charge",
  discount: "Discount",
  tip: "Tip",
  other: "Other",
};

export const LIMITS = { people: 30, items: 200, extras: 30, name: 60, title: 80 } as const;

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID().slice(0, 8);
  return Math.random().toString(36).slice(2, 10);
}

export function newSplit(title = "Bill"): Split {
  const me: Person = { id: uid(), name: "Me" };
  return { v: 1, id: uid(), title, createdAt: Date.now(), people: [me], items: [], extras: [], payerId: me.id, upiId: "", billTotal: null, settled: [] };
}

/** Signed effect of an extra on the bill. */
export function extraValue(e: Extra): number {
  return e.kind === "discount" ? -Math.abs(e.amount) : e.amount;
}

export interface Line {
  label: string;
  amount: number;
  /** For items: how many people share it. */
  sharedBy?: number;
}

export interface Share {
  person: Person;
  items: Line[];
  extras: Line[];
  subtotal: number;
  total: number;
}

export interface Summary {
  shares: Share[];
  itemsTotal: number;
  extrasTotal: number;
  total: number;
  /** Items nobody is assigned to (shared by everyone). */
  sharedByAll: number;
}

/**
 * Who owes what. Each item is split evenly between the people sharing it; tax,
 * service, tips and discounts are split in proportion to what each person ordered.
 * Every amount is allocated to the paisa, so shares always add up to the total.
 */
export function summarize(split: Split): Summary {
  const people = split.people;
  const index = new Map(people.map((p, i) => [p.id, i]));
  const shares: Share[] = people.map((person) => ({ person, items: [], extras: [], subtotal: 0, total: 0 }));
  let itemsTotal = 0;
  let sharedByAll = 0;

  for (const item of split.items) {
    itemsTotal += item.amount;
    if (!people.length) continue;
    let who = item.people.map((id) => index.get(id)).filter((i): i is number => i !== undefined);
    if (!who.length) {
      who = people.map((_, i) => i);
      sharedByAll++;
    }
    const parts = allocate(item.amount, who.map(() => 1));
    who.forEach((i, k) => {
      const s = shares[i]!;
      s.items.push({ label: item.name || "Item", amount: parts[k]!, sharedBy: who.length });
      s.subtotal += parts[k]!;
    });
  }

  let extrasTotal = 0;
  const weights = shares.map((s) => s.subtotal);
  for (const extra of split.extras) {
    const value = extraValue(extra);
    extrasTotal += value;
    if (!people.length || value === 0) continue;
    const parts = allocate(value, weights);
    shares.forEach((s, i) => {
      if (parts[i] === 0) return;
      s.extras.push({ label: extra.label || EXTRA_LABELS[extra.kind], amount: parts[i]! });
    });
  }

  for (const s of shares) s.total = s.subtotal + s.extras.reduce((a, l) => a + l.amount, 0);
  return { shares, itemsTotal, extrasTotal, total: itemsTotal + extrasTotal, sharedByAll };
}

// ---------------------------------------------------------------------------
// Validation for data from localStorage or share links (untrusted input).

function str(v: unknown, max: number, fallback = ""): string {
  return typeof v === "string" ? v.slice(0, max) : fallback;
}

function amount(v: unknown, allowNegative = false): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return 0;
  const n = Math.round(v);
  const clamped = Math.max(allowNegative ? -MAX_AMOUNT : 0, Math.min(MAX_AMOUNT, n));
  return clamped;
}

function id(v: unknown): string {
  return typeof v === "string" && /^[\w-]{1,40}$/.test(v) ? v : uid();
}

const KINDS = new Set<ExtraKind>(["tax", "service", "discount", "tip", "other"]);

/** Turns any parsed JSON into a well-formed Split, dropping anything unexpected. Throws if it isn't a split at all. */
export function normalizeSplit(raw: unknown): Split {
  if (!raw || typeof raw !== "object") throw new Error("Not a split.");
  const r = raw as Record<string, unknown>;
  const arr = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);

  const seen = new Set<string>();
  const people: Person[] = [];
  for (const p of arr(r.people, LIMITS.people)) {
    if (!p || typeof p !== "object") continue;
    const o = p as Record<string, unknown>;
    let pid = id(o.id);
    if (seen.has(pid)) pid = uid();
    seen.add(pid);
    people.push({ id: pid, name: str(o.name, LIMITS.name) });
  }

  const items: Item[] = arr(r.items, LIMITS.items).flatMap((it) => {
    if (!it || typeof it !== "object") return [];
    const o = it as Record<string, unknown>;
    const who = Array.isArray(o.people) ? o.people.filter((x): x is string => typeof x === "string" && seen.has(x)) : [];
    return [{ id: id(o.id), name: str(o.name, LIMITS.name), amount: amount(o.amount), people: [...new Set(who)] }];
  });

  const extras: Extra[] = arr(r.extras, LIMITS.extras).flatMap((e) => {
    if (!e || typeof e !== "object") return [];
    const o = e as Record<string, unknown>;
    const kind = KINDS.has(o.kind as ExtraKind) ? (o.kind as ExtraKind) : "other";
    return [{ id: id(o.id), kind, label: str(o.label, LIMITS.name), amount: amount(o.amount, kind === "other") }];
  });

  const payerId = typeof r.payerId === "string" && seen.has(r.payerId) ? r.payerId : (people[0]?.id ?? "");
  const upiId = typeof r.upiId === "string" && isValidUpiId(r.upiId) ? r.upiId : "";
  const billTotal = typeof r.billTotal === "number" ? amount(r.billTotal) : null;
  const settled = Array.isArray(r.settled) ? r.settled.filter((x): x is string => typeof x === "string" && seen.has(x)) : [];
  const createdAt = typeof r.createdAt === "number" && Number.isFinite(r.createdAt) ? r.createdAt : Date.now();

  return { v: 1, id: id(r.id), title: str(r.title, LIMITS.title, "Bill"), createdAt, people, items, extras, payerId, upiId, billTotal, settled };
}
