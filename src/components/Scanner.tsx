"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { formatINR } from "@/lib/money";
import { prepareImage, readText, type OcrProgress } from "@/lib/ocr";
import { parseReceipt, type ParsedReceipt } from "@/lib/receipt";
import { Button, Card, Icon, IconButton } from "./ui";

type Status =
  | { name: "working"; stage: OcrProgress["stage"]; progress: number }
  | { name: "done"; receipt: ParsedReceipt; text: string }
  | { name: "error"; message: string };

const STAGE_TEXT: Record<OcrProgress["stage"], string> = {
  preparing: "Enhancing the photo…",
  loading: "Loading the reader (first time only)…",
  reading: "Reading the bill…",
};

/**
 * Reads a bill photo on the device and hands the parsed items to the editor.
 * The photo stays visible afterwards so the user can compare it with the list.
 */
export function Scanner({ file, onResult, onClose }: { file: File; onResult: (r: ParsedReceipt) => void; onClose: () => void }) {
  const [rotation, setRotation] = useState(0);
  const [status, setStatus] = useState<Status>({ name: "working", stage: "preparing", progress: 0 });
  const [preview, setPreview] = useState<string | null>(null);
  const [showPhoto, setShowPhoto] = useState(true);
  const deliver = useEffectEvent(onResult);

  useEffect(() => {
    let cancelled = false;
    let url: string | null = null;
    (async () => {
      try {
        const canvas = await prepareImage(file, rotation);
        if (cancelled) return;
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
        if (cancelled) return;
        if (blob) {
          url = URL.createObjectURL(blob);
          setPreview(url);
        }
        const text = await readText(canvas, (p) => !cancelled && setStatus({ name: "working", stage: p.stage, progress: p.progress }));
        if (cancelled) return;
        const receipt = parseReceipt(text);
        setStatus({ name: "done", receipt, text });
        deliver(receipt);
      } catch (e) {
        if (!cancelled) setStatus({ name: "error", message: e instanceof Error ? e.message : "Could not read this photo." });
      }
    })();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, rotation]);

  const rotate = () => {
    setStatus({ name: "working", stage: "preparing", progress: 0 });
    setRotation((r) => (r + 90) % 360);
  };

  const pct = status.name === "working" ? Math.round((status.stage === "reading" ? 30 + status.progress * 70 : status.progress * 30)) : 100;

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
          <Icon.Receipt />
        </span>
        <div className="min-w-0 flex-1" aria-live="polite">
          {status.name === "working" && (
            <>
              <p className="text-sm font-semibold text-slate-900">{STAGE_TEXT[status.stage]}</p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-brand-500 transition-[width] duration-300" style={{ width: `${Math.max(4, pct)}%` }} />
              </div>
            </>
          )}
          {status.name === "done" && (
            <>
              <p className="text-sm font-semibold text-slate-900">
                {status.receipt.items.length
                  ? `Found ${status.receipt.items.length} item${status.receipt.items.length === 1 ? "" : "s"}`
                  : "Couldn't find any items"}
                {status.receipt.total !== null && ` · bill total ${formatINR(status.receipt.total)}`}
              </p>
              <p className="text-xs text-slate-500">
                {status.receipt.items.length ? "Check them against the photo and fix anything that's off." : "Try rotating the photo, retake it closer, or type the items in."}
              </p>
            </>
          )}
          {status.name === "error" && <p className="text-sm font-semibold text-rose-600">{status.message}</p>}
        </div>
        <IconButton label="Close photo" onClick={onClose}>
          <Icon.X />
        </IconButton>
      </div>

      {preview && showPhoto && (
        <div className="relative max-h-[55vh] overflow-auto bg-slate-900">
          {/* eslint-disable-next-line @next/next/no-img-element -- a local blob URL, not an optimisable asset */}
          <img src={preview} alt="Your bill" className={status.name === "working" ? "w-full opacity-60" : "w-full"} />
          {status.name === "working" && <div className="scan-line" aria-hidden="true" />}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <Button variant="ghost" onClick={rotate} disabled={status.name === "working"}>
          <Icon.Rotate /> Rotate & read again
        </Button>
        {preview && (
          <Button variant="ghost" onClick={() => setShowPhoto((s) => !s)}>
            <Icon.Image /> {showPhoto ? "Hide photo" : "Show photo"}
          </Button>
        )}
        {status.name === "done" && status.text.trim() && (
          <details className="w-full text-xs text-slate-500">
            <summary className="cursor-pointer py-1">Text the reader saw</summary>
            <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-slate-50 p-2 whitespace-pre-wrap">{status.text}</pre>
          </details>
        )}
      </div>
    </Card>
  );
}
