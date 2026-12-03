"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatINR } from "@/lib/money";
import { decodeSplit, payloadFromHash } from "@/lib/share";
import { summarize, type Split } from "@/lib/split";
import { loadSplits, saveSplits } from "@/lib/storage";
import { isValidUpiId, upiLink } from "@/lib/upi";
import { QrCode } from "./QrCode";
import { Breakdown } from "./Settle";
import { Avatar, Brand, Button, Card, cn, Icon } from "./ui";

type State = { name: "loading" } | { name: "error"; message: string } | { name: "ready"; split: Split };

/** What a friend sees when they open a shared link: their share and a button to pay it. */
export default function SharedView() {
  const [hash, setHash] = useState(() => location.hash);
  const [state, setState] = useState<State>({ name: "loading" });
  const [me, setMe] = useState<string | null>(null);
  const router = useRouter();
  const payload = payloadFromHash(hash);

  useEffect(() => {
    const onHash = () => setHash(location.hash);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!payload) return;
    let cancelled = false;
    decodeSplit(payload)
      .then((split) => !cancelled && setState({ name: "ready", split }))
      .catch(() => !cancelled && setState({ name: "error", message: "This link is broken or incomplete. Ask for it to be shared again." }));
    return () => {
      cancelled = true;
    };
  }, [payload]);

  if (!payload || state.name !== "ready") {
    const error = !payload ? "This link is missing the bill. Ask for it to be shared again." : state.name === "error" ? state.message : null;
    return (
      <div className="mx-auto max-w-md px-4 pt-4">
        <Brand />
        <Card className="mt-6 text-center">
          <p className={cn("text-sm", error ? "text-rose-600" : "text-slate-500")} role="status">
            {error ?? "Opening the bill…"}
          </p>
          {error && (
            <Link href="/" className="mt-3 inline-block text-sm font-semibold text-brand-700">
              Split your own bill →
            </Link>
          )}
        </Card>
      </div>
    );
  }

  const { split } = state;
  const summary = summarize(split);
  const payer = split.people.find((p) => p.id === split.payerId);
  const upiOk = isValidUpiId(split.upiId);
  const mine = summary.shares.find((s) => s.person.id === me);
  const mineIsPayer = mine?.person.id === payer?.id;
  const pay = mine && !mineIsPayer && upiOk && payer && mine.total > 0 ? upiLink({ upiId: split.upiId, payeeName: payer.name, amount: mine.total, note: `${split.title} split` }) : null;

  const saveCopy = () => {
    const others = loadSplits().filter((s) => s.id !== split.id);
    saveSplits([split, ...others]);
    router.push("/");
  };

  return (
    <div className="mx-auto max-w-md px-4 pt-4 pb-16">
      <Brand />

      <section className="hero mt-5 rounded-3xl px-5 py-6 text-white shadow-lg">
        <p className="text-sm text-white/75">{payer ? `${payer.name || "Someone"} paid` : "Bill"}</p>
        <h1 className="mt-0.5 text-2xl font-extrabold">{split.title || "Bill"}</h1>
        <p className="mt-2 text-3xl font-extrabold tabular-nums">{formatINR(summary.total)}</p>
        <p className="text-sm text-white/75">
          Split between {split.people.length} {split.people.length === 1 ? "person" : "people"}
        </p>
      </section>

      <Card className="mt-4">
        <h2 className="font-bold text-slate-900">Who are you?</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {split.people.map((p, i) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={me === p.id}
              onClick={() => setMe(p.id)}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full border pr-4 pl-1 text-sm font-semibold",
                me === p.id ? "border-brand-600 bg-brand-50 text-brand-800" : "border-slate-200 text-slate-600",
              )}
            >
              <Avatar name={p.name} index={i} className="h-8 w-8" />
              {p.name || "?"}
            </button>
          ))}
        </div>

        {mine && (
          <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-center">
            <p className="text-sm text-slate-500">{mineIsPayer ? "You paid the bill. Your share:" : `You owe ${payer?.name || "the payer"}`}</p>
            <p className="text-4xl font-extrabold text-slate-900 tabular-nums">{formatINR(mine.total)}</p>
            {split.settled.includes(mine.person.id) && <p className="mt-1 text-sm font-semibold text-emerald-600">Marked as paid ✓</p>}
            {pay && (
              <>
                <a
                  href={pay}
                  className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 text-base font-bold text-white shadow-sm hover:bg-brand-700"
                >
                  <Icon.Rupee /> Pay {formatINR(mine.total)} by UPI
                </a>
                <p className="mt-2 text-xs text-slate-500">Opens GPay, PhonePe, Paytm or your bank app. To {split.upiId}</p>
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-slate-600">On a computer? Show QR code</summary>
                  <div className="mt-3 flex justify-center">
                    <QrCode value={pay} label={`UPI QR to pay ${formatINR(mine.total)}`} />
                  </div>
                </details>
              </>
            )}
            {!pay && !mineIsPayer && mine.total > 0 && <p className="mt-2 text-xs text-slate-500">No UPI ID was added. Pay {payer?.name || "them"} directly.</p>}
          </div>
        )}
      </Card>

      <h2 className="mt-6 px-1 text-sm font-bold tracking-wide text-slate-500 uppercase">Everyone&apos;s share</h2>
      <ul className="mt-2 space-y-2">
        {summary.shares.map((s, i) => (
          <li key={s.person.id}>
            <Card className={cn("p-0", me === s.person.id && "ring-2 ring-brand-500")}>
              <div className="flex items-center gap-3 p-4">
                <Avatar name={s.person.name} index={i} />
                <p className="min-w-0 flex-1 truncate font-semibold text-slate-900">
                  {s.person.name || "Someone"}
                  {s.person.id === payer?.id && <span className="ml-2 rounded-full bg-brand-100 px-1.5 text-[10px] font-bold text-brand-700 uppercase">paid</span>}
                  {s.person.id !== payer?.id && split.settled.includes(s.person.id) && <span className="ml-2 text-xs text-emerald-600">✓ settled</span>}
                </p>
                <p className="font-bold tabular-nums">{formatINR(s.total)}</p>
              </div>
              <Breakdown share={s} />
            </Card>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col items-center gap-2 text-center">
        <Button onClick={saveCopy}>
          <Icon.Copy /> Save to my SnapSplit
        </Button>
        <Link href="/" className="text-sm font-semibold text-brand-700">
          Split your own bill →
        </Link>
      </div>
    </div>
  );
}
