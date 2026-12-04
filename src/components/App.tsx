"use client";

import { useCallback, useEffect, useState } from "react";
import { formatINR } from "@/lib/money";
import { newSplit, summarize, type Split } from "@/lib/split";
import { loadMyName, loadSplits, loadUpiId, saveSplits } from "@/lib/storage";
import { Editor, ScanButton } from "./Editor";
import { Settle } from "./Settle";
import { Brand, Card, Icon, IconButton } from "./ui";

type Screen = { name: "home" } | { name: "edit"; id: string } | { name: "settle"; id: string };

function screenFromState(state: unknown): Screen {
  const s = (state as { screen?: Screen } | null)?.screen;
  return s && (s.name === "edit" || s.name === "settle") && typeof s.id === "string" ? s : { name: "home" };
}

/**
 * The whole app on one page. Screens are pushed onto the browser history,
 * so the phone's back button and swipe-back move between them.
 */
export default function App() {
  const [splits, setSplits] = useState<Split[]>(loadSplits);
  const [screen, setScreen] = useState<Screen>(() => screenFromState(history.state));
  const [scan, setScan] = useState<File | null>(null);

  useEffect(() => saveSplits(splits), [splits]);

  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      setScreen(screenFromState(e.state));
      setScan(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = useCallback((next: Screen) => {
    history.pushState({ screen: next }, "");
    setScreen(next);
    window.scrollTo(0, 0);
  }, []);

  const update = useCallback(
    (id: string) => (fn: (s: Split) => Split) => setSplits((all) => all.map((s) => (s.id === id ? fn(s) : s))),
    [],
  );

  const create = (file: File | null) => {
    const date = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    const s = { ...newSplit(`Bill · ${date}`), upiId: loadUpiId() };
    const name = loadMyName();
    if (name) s.people = s.people.map((p) => ({ ...p, name }));
    setSplits((all) => [s, ...all]);
    setScan(file);
    go({ name: "edit", id: s.id });
  };

  const current = screen.name !== "home" ? splits.find((s) => s.id === screen.id) : undefined;

  if (current && screen.name === "edit") {
    return (
      <Editor
        split={current}
        update={update(current.id)}
        scan={scan}
        onScan={setScan}
        onScanDone={() => setScan(null)}
        onBack={() => history.back()}
        onSettle={() => {
          setScan(null);
          go({ name: "settle", id: current.id });
        }}
      />
    );
  }
  if (current && screen.name === "settle") {
    return <Settle split={current} update={update(current.id)} onBack={() => history.back()} />;
  }

  return (
    <Home
      splits={splits}
      onScan={(f) => create(f)}
      onManual={() => create(null)}
      onOpen={(id) => go({ name: "edit", id })}
      onDelete={(id) => setSplits((all) => all.filter((s) => s.id !== id))}
    />
  );
}

function Home({
  splits,
  onScan,
  onManual,
  onOpen,
  onDelete,
}: {
  splits: Split[];
  onScan: (f: File) => void;
  onManual: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-4 pb-16">
      <Brand />

      <section className="hero mt-5 overflow-hidden rounded-3xl px-5 pt-7 pb-6 text-white shadow-lg">
        <h1 className="text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">
          Snap the bill.
          <br />
          Split it fair.
          <br />
          <span className="text-brand-200">Get paid by UPI.</span>
        </h1>
        <p className="mt-3 max-w-md text-sm text-white/80">
          Take a photo of any restaurant bill. SnapSplit reads the items, you tap who had what, and everyone gets their exact share with a UPI QR to pay.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <div className="rounded-2xl bg-white text-brand-800 shadow-md transition-transform active:scale-[0.98]">
            <ScanButton onFile={onScan} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <ScanButton onFile={onScan} capture={false}>
              <span className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white/15 px-2 text-sm whitespace-nowrap text-white hover:bg-white/25">
                <Icon.Image className="max-[359px]:hidden" /> Upload photo
              </span>
            </ScanButton>
            <button type="button" onClick={onManual} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-white/15 px-2 text-sm font-semibold whitespace-nowrap hover:bg-white/25 sm:flex-none">
              <Icon.Pencil className="max-[359px]:hidden" /> Type it in
            </button>
          </div>
        </div>
      </section>

      <ul className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px] font-medium text-slate-600">
        <li className="rounded-2xl bg-white p-3 shadow-sm">
          <Icon.Lock className="mx-auto mb-1 text-brand-600" />
          Photos stay on your phone
        </li>
        <li className="rounded-2xl bg-white p-3 shadow-sm">
          <Icon.Wifi className="mx-auto mb-1 text-brand-600" />
          Works offline
        </li>
        <li className="rounded-2xl bg-white p-3 shadow-sm">
          <Icon.Rupee className="mx-auto mb-1 text-brand-600" />
          Free, no sign-up
        </li>
      </ul>

      {splits.length > 0 && (
        <section className="mt-8">
          <h2 className="px-1 text-sm font-bold tracking-wide text-slate-500 uppercase">Your bills</h2>
          <ul className="mt-2 space-y-2">
            {splits.map((s) => {
              const sum = summarize(s);
              const others = s.people.filter((p) => p.id !== s.payerId);
              const done = others.length > 0 && others.every((p) => s.settled.includes(p.id));
              return (
                <li key={s.id}>
                  <Card className="flex items-center gap-3 p-3">
                    <button type="button" onClick={() => onOpen(s.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                        <Icon.Receipt />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-slate-900">{s.title || "Bill"}</span>
                        <span className="block text-xs text-slate-500">
                          {new Date(s.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })} · {s.people.length}{" "}
                          {s.people.length === 1 ? "person" : "people"}
                          {done && <span className="ml-1 font-semibold text-emerald-600">· settled</span>}
                        </span>
                      </span>
                      <span className="font-bold text-slate-900 tabular-nums">{formatINR(sum.total)}</span>
                    </button>
                    <IconButton
                      label={`Delete ${s.title}`}
                      onClick={() => {
                        if (confirm(`Delete "${s.title || "Bill"}"?`)) onDelete(s.id);
                      }}
                    >
                      <Icon.Trash />
                    </IconButton>
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="px-1 text-sm font-bold tracking-wide text-slate-500 uppercase">How it works</h2>
        <ol className="mt-2 space-y-2">
          {[
            ["Snap", "Photograph the bill. Text recognition runs right in your browser, no upload."],
            ["Tap", "Tap who had each dish. Shared starters? Tap several people. Tax and service split fairly by what each person ordered."],
            ["Settle", "Everyone sees their exact share with a UPI QR code. Send the breakdown on WhatsApp in one tap."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
              <span>
                <span className="block font-semibold text-slate-900">{t}</span>
                <span className="block text-sm text-slate-600">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <p className="mt-10 text-center text-xs text-slate-400">
        Built by Ajay Kumar with Next.js and tesseract.js. Your bills are saved only in this browser.
      </p>
      <p className="mt-4 text-center">
        <a href="https://buymeachai.in/kumarajay27" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-br from-amber-400 to-orange-500 px-3.5 py-1.5 text-sm font-bold text-amber-950 shadow-sm shadow-orange-500/30 transition hover:-translate-y-px hover:shadow-md hover:shadow-orange-500/40">
            <span aria-hidden="true">☕</span> Buy me a chai
          </a>
      </p>
    </div>
  );
}
