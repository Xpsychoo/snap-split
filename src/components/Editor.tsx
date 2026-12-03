"use client";

import { useState } from "react";
import { allocate, formatINR } from "@/lib/money";
import type { ParsedReceipt } from "@/lib/receipt";
import { EXTRA_LABELS, LIMITS, summarize, uid, type Extra, type ExtraKind, type Item, type Split } from "@/lib/split";
import { Scanner } from "./Scanner";
import { AmountInput, Avatar, Button, Card, cn, Icon, IconButton } from "./ui";

type Update = (fn: (s: Split) => Split) => void;

const TIP_ID = "tip";
const TIP_OPTIONS = [0, 5, 10, 15];

export function Editor({
  split,
  update,
  scan,
  onScan,
  onScanDone,
  onBack,
  onSettle,
}: {
  split: Split;
  update: Update;
  scan: File | null;
  onScan: (file: File) => void;
  onScanDone: () => void;
  onBack: () => void;
  onSettle: () => void;
}) {
  const summary = summarize(split);
  const [newItemId, setNewItemId] = useState<string | null>(null);

  const applyReceipt = (r: ParsedReceipt) =>
    update((s) => {
      const items: Item[] = r.items.map((i) => ({ id: uid(), name: i.name, amount: i.amount, people: [] }));
      const extras: Extra[] = r.extras.map((e) => ({ id: uid(), ...e }));
      // A fresh bill takes the scan as-is; otherwise the scan adds to what's there.
      const fresh = s.items.length === 0 && s.extras.length === 0;
      return {
        ...s,
        title: fresh && r.merchant && /^Bill\b/.test(s.title) ? titleCase(r.merchant) : s.title,
        items: [...s.items, ...items].slice(0, LIMITS.items),
        extras: [...s.extras, ...extras].slice(0, LIMITS.extras),
        billTotal: fresh ? r.total : s.billTotal,
      };
    });

  const setItem = (id: string, patch: Partial<Item>) => update((s) => ({ ...s, items: s.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  // Reads the latest item inside the update, so quick taps on several people all count.
  const togglePerson = (itemId: string, pid: string) =>
    update((s) => ({
      ...s,
      items: s.items.map((i) => (i.id !== itemId ? i : { ...i, people: i.people.includes(pid) ? i.people.filter((x) => x !== pid) : [...i.people, pid] })),
    }));
  const setExtra = (id: string, patch: Partial<Extra>) => update((s) => ({ ...s, extras: s.extras.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

  const addItem = () => {
    const id = uid();
    setNewItemId(id);
    update((s) => ({ ...s, items: [...s.items, { id, name: "", amount: 0, people: [] }].slice(0, LIMITS.items) }));
  };

  const addExtra = (kind: ExtraKind) =>
    update((s) => ({ ...s, extras: [...s.extras, { id: uid(), kind, label: EXTRA_LABELS[kind], amount: 0 }].slice(0, LIMITS.extras) }));

  const tip = split.extras.find((e) => e.id === TIP_ID);
  const tipPct = tip && summary.itemsTotal ? Math.round((tip.amount / summary.itemsTotal) * 100) : 0;
  const setTip = (pct: number) =>
    update((s) => {
      const rest = s.extras.filter((e) => e.id !== TIP_ID);
      if (!pct) return { ...s, extras: rest };
      const amount = Math.round((summarize(s).itemsTotal * pct) / 100);
      return { ...s, extras: [...rest, { id: TIP_ID, kind: "tip", label: `Tip ${pct}%`, amount }] };
    });

  const canSplit = split.people.length >= 2 && summary.total > 0;
  const diff = split.billTotal !== null ? summary.total - split.billTotal : 0;

  return (
    <div className="mx-auto max-w-2xl px-4 pt-3 pb-32">
      <header className="flex items-center gap-2">
        <IconButton label="Back to all bills" onClick={onBack}>
          <Icon.Back />
        </IconButton>
        <input
          aria-label="Bill name"
          value={split.title}
          maxLength={LIMITS.title}
          onChange={(e) => update((s) => ({ ...s, title: e.target.value }))}
          className="min-w-0 flex-1 rounded-lg bg-transparent px-1 py-1 text-xl font-bold text-slate-900 hover:bg-white focus:bg-white"
        />
        <ScanButton onFile={onScan} compact />
      </header>

      <div className="mt-3 space-y-4">
        {scan && <Scanner key={`${scan.name}-${scan.lastModified}-${scan.size}`} file={scan} onResult={applyReceipt} onClose={onScanDone} />}

        <People split={split} update={update} />

        <Card>
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold text-slate-900">Items</h2>
            <span className="text-sm text-slate-500 tabular-nums">{formatINR(summary.itemsTotal)}</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">Tap who had each item. Nobody tapped means everyone shares it.</p>

          <ul className="mt-3 divide-y divide-slate-100">
            {split.items.map((item) => (
              <li key={item.id} className="py-3">
                <div className="flex items-center gap-2">
                  <input
                    aria-label="Item name"
                    placeholder="Item name"
                    value={item.name}
                    maxLength={LIMITS.name}
                    autoFocus={item.id === newItemId}
                    onChange={(e) => setItem(item.id, { name: e.target.value })}
                    className="h-10 min-w-0 flex-1 rounded-xl border border-transparent px-1 text-sm font-medium sm:px-2 hover:border-slate-200 focus:border-brand-500"
                  />
                  <AmountInput aria-label={`Price of ${item.name || "item"}`} className="w-24 shrink-0 sm:w-28" value={item.amount} onChange={(amount) => setItem(item.id, { amount })} />
                  <IconButton label={`Remove ${item.name || "item"}`} onClick={() => update((s) => ({ ...s, items: s.items.filter((i) => i.id !== item.id) }))}>
                    <Icon.Trash />
                  </IconButton>
                </div>
                <WhoHad split={split} item={item} onToggle={(pid) => togglePerson(item.id, pid)} />
              </li>
            ))}
          </ul>
          {split.items.length === 0 && !scan && (
            <p className="rounded-xl bg-slate-50 px-3 py-6 text-center text-sm text-slate-500">No items yet. Scan the bill or add them by hand.</p>
          )}
          <Button className="mt-2 w-full" onClick={addItem}>
            <Icon.Plus /> Add item
          </Button>
        </Card>

        <Card>
          <div className="flex items-baseline justify-between">
            <h2 className="font-bold text-slate-900">Tax, charges & tip</h2>
            <span className="text-sm text-slate-500 tabular-nums">{formatINR(summary.extrasTotal)}</span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">Shared in proportion to what each person ordered.</p>

          <ul className="mt-3 space-y-2">
            {split.extras.map((e) => (
              <li key={e.id} className="flex items-center gap-2">
                <span
                  className={cn(
                    "hidden w-16 shrink-0 rounded-md px-1.5 py-0.5 text-center text-[11px] font-semibold uppercase sm:inline-block",
                    e.kind === "discount" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600",
                  )}
                >
                  {e.kind === "other" ? "adjust" : e.kind === "service" ? "charge" : e.kind}
                </span>
                <input
                  aria-label="Charge name"
                  value={e.label}
                  maxLength={LIMITS.name}
                  onChange={(ev) => setExtra(e.id, { label: ev.target.value })}
                  className="h-10 min-w-0 flex-1 rounded-xl border border-transparent px-2 text-sm hover:border-slate-200 focus:border-brand-500"
                />
                <AmountInput
                  aria-label={`Amount of ${e.label}`}
                  className="w-24 shrink-0 sm:w-28"
                  value={e.amount}
                  allowNegative={e.kind === "other"}
                  onChange={(amount) => setExtra(e.id, { amount })}
                />
                <IconButton label={`Remove ${e.label}`} onClick={() => update((s) => ({ ...s, extras: s.extras.filter((x) => x.id !== e.id) }))}>
                  <Icon.Trash />
                </IconButton>
              </li>
            ))}
          </ul>

          <div className="mt-3 flex flex-wrap gap-2">
            {(["tax", "service", "discount"] as const).map((k) => (
              <Button key={k} variant="secondary" className="min-h-9 px-3 text-xs" onClick={() => addExtra(k)}>
                <Icon.Plus width={16} height={16} /> {EXTRA_LABELS[k]}
              </Button>
            ))}
          </div>

          <div className="mt-4 flex items-center gap-3">
            <span className="text-sm font-medium text-slate-700">Tip</span>
            <div className="flex flex-1 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Tip">
              {TIP_OPTIONS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  role="radio"
                  aria-checked={tipPct === pct && (pct !== 0 || !tip)}
                  onClick={() => setTip(pct)}
                  className={cn(
                    "h-8 flex-1 rounded-lg text-xs font-semibold transition-colors",
                    tipPct === pct && (pct !== 0 || !tip) ? "bg-white text-slate-900 shadow-sm" : "text-slate-500",
                  )}
                >
                  {pct ? `${pct}%` : "None"}
                </button>
              ))}
            </div>
          </div>
        </Card>

        <Card className={cn(split.billTotal !== null && diff !== 0 && "border-amber-300 bg-amber-50")}>
          <dl className="space-y-1 text-sm">
            <Row label="Items" value={formatINR(summary.itemsTotal)} />
            <Row label="Tax, charges & tip" value={formatINR(summary.extrasTotal)} />
            <div className="flex items-baseline justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatINR(summary.total)}</dd>
            </div>
          </dl>
          <div className="mt-3 flex items-center gap-2 text-sm">
            <label htmlFor="bill-total" className="flex-1 text-slate-600">
              Total printed on the bill
            </label>
            <AmountInput id="bill-total" className="w-32" value={split.billTotal ?? 0} onChange={(v) => update((s) => ({ ...s, billTotal: v || null }))} />
          </div>
          {split.billTotal !== null && (
            <p className={cn("mt-2 flex items-center gap-1.5 text-sm font-medium", diff === 0 ? "text-emerald-700" : "text-amber-800")}>
              {diff === 0 ? (
                <>
                  <Icon.Check width={16} height={16} /> Matches the bill
                </>
              ) : (
                <>
                  {formatINR(Math.abs(diff))} {diff > 0 ? "more" : "less"} than the bill. Check the items and charges.
                </>
              )}
            </p>
          )}
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500">{canSplit ? `${split.people.length} people` : split.people.length < 2 ? "Add at least 2 people" : "Add the items"}</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums">{formatINR(summary.total)}</p>
          </div>
          <Button variant="primary" className="min-h-12 px-6 text-base" disabled={!canSplit} onClick={onSettle}>
            Split it <Icon.Next />
          </Button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between text-slate-600">
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function titleCase(s: string) {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
}

function WhoHad({ split, item, onToggle }: { split: Split; item: Item; onToggle: (personId: string) => void }) {
  const everyone = item.people.length === 0;
  const each = split.people.length ? allocate(item.amount, (everyone ? split.people : item.people).map(() => 1))[0] ?? 0 : 0;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-2">
      {split.people.map((p, i) => {
        const on = item.people.includes(p.id);
        return (
          <button
            key={p.id}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(p.id)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border pr-3 pl-1 text-xs font-semibold transition-colors",
              on ? "border-brand-600 bg-brand-600 text-white" : everyone ? "border-dashed border-slate-300 text-slate-500" : "border-slate-200 text-slate-400",
            )}
          >
            <Avatar name={p.name} index={i} className={cn("h-6 w-6 text-[11px]", !on && "opacity-60")} />
            {p.name || "?"}
          </button>
        );
      })}
      {item.amount > 0 && split.people.length > 0 && (
        <span className="text-xs text-slate-400">
          {everyone ? "Everyone" : item.people.length === 1 ? "" : `${item.people.length} share`}
          {(everyone || item.people.length > 1) && ` · ~${formatINR(each)} each`}
        </span>
      )}
    </div>
  );
}

function People({ split, update }: { split: Split; update: Update }) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const names = draft
      .split(",")
      .map((n) => n.trim().slice(0, LIMITS.name))
      .filter(Boolean);
    if (!names.length) return;
    update((s) => ({ ...s, people: [...s.people, ...names.map((name) => ({ id: uid(), name }))].slice(0, LIMITS.people) }));
    setDraft("");
  };

  const remove = (id: string) =>
    update((s) => {
      const people = s.people.filter((p) => p.id !== id);
      return {
        ...s,
        people,
        payerId: s.payerId === id ? (people[0]?.id ?? "") : s.payerId,
        items: s.items.map((i) => ({ ...i, people: i.people.filter((p) => p !== id) })),
        settled: s.settled.filter((p) => p !== id),
      };
    });

  return (
    <Card>
      <h2 className="font-bold text-slate-900">Who&apos;s splitting?</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {split.people.map((p, i) => (
          <li key={p.id} className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-1 pr-1 pl-1">
            <Avatar name={p.name} index={i} className="h-7 w-7 text-xs" />
            <input
              aria-label="Name"
              value={p.name}
              maxLength={LIMITS.name}
              size={Math.max(2, p.name.length)}
              onChange={(e) => update((s) => ({ ...s, people: s.people.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)) }))}
              className="min-w-0 rounded-md bg-transparent px-1 text-sm font-medium focus:bg-white"
            />
            {split.payerId === p.id && <span className="rounded-full bg-brand-100 px-1.5 text-[10px] font-bold text-brand-700 uppercase">paid</span>}
            <button
              type="button"
              aria-label={`Remove ${p.name || "person"}`}
              onClick={() => remove(p.id)}
              className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <Icon.X width={16} height={16} />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          aria-label="Add people"
          placeholder="Add names, e.g. Riya, Sam"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          enterKeyHint="done"
          className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-brand-500 focus:bg-white"
        />
        <Button type="submit" disabled={!draft.trim() || split.people.length >= LIMITS.people}>
          <Icon.Plus /> Add
        </Button>
      </form>
    </Card>
  );
}

/** A label wrapping a hidden file input, so tapping it opens the camera on phones. */
export function ScanButton({ onFile, compact = false, capture = true, children }: { onFile: (f: File) => void; compact?: boolean; capture?: boolean; children?: React.ReactNode }) {
  return (
    <label
      className={cn(
        "relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-600",
        children ? "flex-1" : compact ? "h-10 px-3 text-sm text-brand-700 hover:bg-brand-50" : "min-h-14 w-full px-6 text-base",
      )}
      onPointerDown={() => import("@/lib/ocr").then((m) => m.warmUpOcr())}
    >
      {children ?? (
        <>
          <Icon.Camera /> {compact ? "Scan" : "Scan a bill"}
        </>
      )}
      <input
        type="file"
        accept="image/*"
        {...(capture ? { capture: "environment" as const } : {})}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
    </label>
  );
}
