"use client";

import { useEffect, useState } from "react";
import { splitMessage } from "@/lib/message";
import { formatINR } from "@/lib/money";
import { encodeSplit, shareUrl } from "@/lib/share";
import { summarize, type Share, type Split } from "@/lib/split";
import { saveMyName, saveUpiId } from "@/lib/storage";
import { isValidUpiId, upiLink } from "@/lib/upi";
import { QrCode } from "./QrCode";
import { Avatar, Button, Card, cn, Icon, IconButton } from "./ui";

export function Settle({ split, update, onBack }: { split: Split; update: (fn: (s: Split) => Split) => void; onBack: () => void }) {
  const summary = summarize(split);
  const payer = split.people.find((p) => p.id === split.payerId) ?? split.people[0];
  const upiOk = isValidUpiId(split.upiId);
  const payerIsMe = /^me$/i.test(payer?.name.trim() ?? "");
  const [askName, setAskName] = useState(payerIsMe);
  const [myName, setMyName] = useState("");
  const payerName = payerIsMe ? "you" : payer?.name || "the payer";
  const [qrFor, setQrFor] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const others = summary.shares.filter((s) => s.person.id !== payer?.id);
  const owed = others.reduce((a, s) => a + Math.max(0, s.total), 0);
  const collected = others.filter((s) => split.settled.includes(s.person.id)).reduce((a, s) => a + Math.max(0, s.total), 0);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((m) => (m === msg ? null : m)), 2500);
  };

  // The link is the split itself (compressed), so rebuild it whenever the split changes.
  const [link, setLink] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    encodeSplit(split)
      .then((payload) => !cancelled && setLink(shareUrl(location.origin, payload)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [split]);

  const message = splitMessage(split, summary, link);

  const shareNative = async () => {
    if (!link) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: split.title, text: splitMessage(split, summary, null), url: link });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    await copy(message, "Copied. Paste it in any chat.");
  };

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(done);
    } catch {
      flash("Couldn't copy. Long-press the link instead.");
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 pt-3 pb-16">
      <header className="flex items-center gap-2">
        <IconButton label="Back to items" onClick={onBack}>
          <Icon.Back />
        </IconButton>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold text-slate-900">{split.title || "Bill"}</h1>
          <p className="text-sm text-slate-500">
            {formatINR(summary.total)} · {split.people.length} people
          </p>
        </div>
      </header>

      <div className="mt-4 space-y-4">
        <Card>
          <h2 className="font-bold text-slate-900">Who paid the bill?</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {split.people.map((p, i) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === payer?.id}
                onClick={() => update((s) => ({ ...s, payerId: p.id, settled: s.settled.filter((x) => x !== p.id) }))}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-full border pr-4 pl-1 text-sm font-semibold",
                  p.id === payer?.id ? "border-brand-600 bg-brand-50 text-brand-800" : "border-slate-200 text-slate-600",
                )}
              >
                <Avatar name={p.name} index={i} className="h-8 w-8" />
                {p.name || "?"}
              </button>
            ))}
          </div>
          {askName && payer && (
            <form
              className="mt-4"
              onSubmit={(e) => {
                e.preventDefault();
                const name = myName.trim();
                if (!name) return;
                update((s) => ({ ...s, people: s.people.map((p) => (p.id === payer.id ? { ...p, name } : p)) }));
                saveMyName(name);
                setAskName(false);
              }}
            >
              <label htmlFor="my-name" className="block text-sm font-medium text-slate-700">
                Your name <span className="font-normal text-slate-400">(so friends know who they&apos;re paying)</span>
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="my-name"
                  value={myName}
                  maxLength={60}
                  autoComplete="given-name"
                  placeholder="e.g. Ajay"
                  onChange={(e) => setMyName(e.target.value)}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:border-brand-500 focus:bg-white"
                />
                <Button type="submit" variant="primary" disabled={!myName.trim()}>
                  Save
                </Button>
              </div>
            </form>
          )}
          <label htmlFor="upi" className="mt-4 block text-sm font-medium text-slate-700">
            {payerIsMe ? "Your" : `${payer?.name || "Their"}'s`} UPI ID <span className="font-normal text-slate-400">(for payment QR codes)</span>
          </label>
          <input
            id="upi"
            value={split.upiId}
            placeholder="name@okaxis"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="email"
            onChange={(e) => {
              const upiId = e.target.value.trim();
              update((s) => ({ ...s, upiId }));
              if (isValidUpiId(upiId)) saveUpiId(upiId);
            }}
            className={cn(
              "mt-1 h-11 w-full rounded-xl border bg-slate-50 px-3 text-sm focus:bg-white",
              split.upiId && !upiOk ? "border-amber-400" : "border-slate-200 focus:border-brand-500",
            )}
          />
          {split.upiId && !upiOk && <p className="mt-1 text-xs text-amber-700">That doesn&apos;t look like a UPI ID (e.g. 98xxxxxx10@ybl).</p>}
        </Card>

        {owed > 0 && (
          <div>
            <div className="flex justify-between text-sm">
              <span className="font-medium text-slate-700">Collected</span>
              <span className="text-slate-500 tabular-nums">
                {formatINR(collected)} of {formatINR(owed)}
              </span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-brand-500 transition-[width]" style={{ width: `${(collected / owed) * 100}%` }} />
            </div>
          </div>
        )}

        <ul className="space-y-3">
          {summary.shares.map((share, i) => {
            const isPayer = share.person.id === payer?.id;
            const paid = split.settled.includes(share.person.id);
            const pay =
              upiOk && payer && !isPayer && share.total > 0
                ? upiLink({ upiId: split.upiId, payeeName: payer.name, amount: share.total, note: `${split.title} split` })
                : null;
            return (
              <li key={share.person.id}>
                <Card className={cn("p-0", paid && "opacity-70")}>
                  <div className="flex items-center gap-3 p-4">
                    <Avatar name={share.person.name} index={i} className="h-11 w-11 text-base" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900">{share.person.name || "Someone"}</p>
                      <p className="text-xs text-slate-500">
                        {isPayer ? "Paid the bill · own share" : paid ? `Paid ${payerName}` : `Pays ${payerName}`}
                      </p>
                    </div>
                    <p className={cn("text-xl font-bold tabular-nums", paid ? "text-slate-400 line-through" : "text-slate-900")}>{formatINR(share.total)}</p>
                  </div>
                  <Breakdown share={share} />
                  {!isPayer && share.total > 0 && (
                    <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3">
                      {pay ? (
                        <Button variant={qrFor === share.person.id ? "primary" : "secondary"} className="min-h-9" onClick={() => setQrFor((q) => (q === share.person.id ? null : share.person.id))}>
                          <Icon.Qr /> {qrFor === share.person.id ? "Hide QR" : "Show QR"}
                        </Button>
                      ) : (
                        <p className="flex-1 self-center text-xs text-slate-400">Add the UPI ID above to get a payment QR.</p>
                      )}
                      <Button
                        variant="ghost"
                        className={cn("ml-auto min-h-9", paid && "text-emerald-700")}
                        aria-pressed={paid}
                        onClick={() =>
                          update((s) => ({
                            ...s,
                            settled: paid ? s.settled.filter((x) => x !== share.person.id) : [...s.settled, share.person.id],
                          }))
                        }
                      >
                        <Icon.Check /> {paid ? "Paid" : "Mark paid"}
                      </Button>
                    </div>
                  )}
                  {pay && qrFor === share.person.id && (
                    <div className="flex flex-col items-center gap-2 border-t border-slate-100 bg-brand-50/60 px-4 py-5 text-center">
                      <QrCode value={pay} label={`UPI QR to pay ${formatINR(share.total)} to ${payer?.name}`} />
                      <p className="text-sm font-semibold text-slate-800">
                        {share.person.name}, scan with any UPI app to pay {formatINR(share.total)}
                      </p>
                      <p className="text-xs text-slate-500">To {split.upiId}</p>
                    </div>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>

        <Card>
          <h2 className="font-bold text-slate-900">Send everyone their share</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            The link carries the whole split, so nothing is uploaded. Each person can open it, see their items and pay by UPI.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!link}
              className={cn(
                "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1ebe5a]",
                !link && "pointer-events-none opacity-50",
              )}
            >
              <Icon.WhatsApp /> WhatsApp
            </a>
            <Button onClick={shareNative} disabled={!link}>
              <Icon.Share /> Share
            </Button>
            <Button onClick={() => link && copy(link, "Link copied")} disabled={!link}>
              <Icon.Copy /> Copy link
            </Button>
          </div>
        </Card>
      </div>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-4">
        {notice && <p className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg">{notice}</p>}
      </div>
    </div>
  );
}

export function Breakdown({ share }: { share: Share }) {
  if (!share.items.length && !share.extras.length) return null;
  return (
    <details className="group border-t border-slate-100 px-4 py-2 text-sm">
      <summary className="cursor-pointer list-none py-1 text-xs font-medium text-slate-500 group-open:mb-1">
        {share.items.length} item{share.items.length === 1 ? "" : "s"}
        {share.extras.length > 0 && ` + tax & charges`} <span className="group-open:hidden">▸</span>
        <span className="hidden group-open:inline">▾</span>
      </summary>
      <ul className="space-y-0.5 pb-1 text-slate-600">
        {share.items.map((l, i) => (
          <li key={`i${i}`} className="flex justify-between gap-3">
            <span className="truncate">
              {l.label}
              {l.sharedBy && l.sharedBy > 1 ? <span className="text-slate-400"> · ÷{l.sharedBy}</span> : null}
            </span>
            <span className="tabular-nums">{formatINR(l.amount)}</span>
          </li>
        ))}
        {share.extras.map((l, i) => (
          <li key={`e${i}`} className="flex justify-between gap-3 text-slate-500">
            <span className="truncate">{l.label}</span>
            <span className="tabular-nums">{formatINR(l.amount)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
