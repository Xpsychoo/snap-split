"use client";

import type { Worker } from "tesseract.js";

/**
 * Reads text from a bill photo in the browser with tesseract.js (WebAssembly).
 * The engine and English model are served from /ocr (see scripts/copy-ocr.mjs),
 * and the photo never leaves the device.
 */

export interface OcrProgress {
  stage: "preparing" | "loading" | "reading";
  /** 0..1 */
  progress: number;
}

let workerPromise: Promise<Worker> | null = null;
let onProgress: ((p: OcrProgress) => void) | null = null;

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM, PSM } = await import("tesseract.js");
      const worker = await createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: "/ocr/worker.min.js",
        corePath: "/ocr/core",
        langPath: "/ocr/lang",
        workerBlobURL: false,
        logger: (m) => {
          if (m.status === "recognizing text") onProgress?.({ stage: "reading", progress: m.progress });
          else onProgress?.({ stage: "loading", progress: m.progress });
        },
      });
      // PSM 6 (one uniform block) keeps each bill row together. The automatic layout modes split
      // the price column into its own block, separating item names from their prices.
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" });
      return worker;
    })();
    workerPromise.catch(() => {
      workerPromise = null;
    });
  }
  return workerPromise;
}

/** Start loading the engine early (e.g. when the user opens the camera). */
export function warmUpOcr() {
  getWorker().catch(() => {});
}

/**
 * Scales the photo to a size OCR handles well, rotates it, converts it to
 * grayscale and stretches the contrast so faded thermal-paper print stands out.
 */
export async function prepareImage(file: Blob, rotation = 0): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const longSide = Math.max(bitmap.width, bitmap.height);
  const scale = Math.min(2, 2200 / longSide);
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const turned = rotation % 180 !== 0;

  const canvas = document.createElement("canvas");
  canvas.width = turned ? h : w;
  canvas.height = turned ? w : h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, -w / 2, -h / 2, w, h);
  bitmap.close();

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const y = (d[i]! * 299 + d[i + 1]! * 587 + d[i + 2]! * 114) / 1000;
    d[i] = y;
    hist[y | 0]!++;
  }
  // Stretch between the 1st and 99th percentile of brightness.
  const pixels = d.length / 4;
  let lo = 0;
  let hi = 255;
  for (let acc = 0; lo < 255 && (acc += hist[lo]!) < pixels * 0.01; ) lo++;
  for (let acc = 0; hi > 0 && (acc += hist[hi]!) < pixels * 0.01; ) hi--;
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.max(0, Math.min(255, ((d[i]! - lo) * 255) / range));
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export async function readText(canvas: HTMLCanvasElement, progress: (p: OcrProgress) => void): Promise<string> {
  onProgress = progress;
  try {
    progress({ stage: "loading", progress: 0 });
    const worker = await getWorker();
    progress({ stage: "reading", progress: 0 });
    const { data } = await worker.recognize(canvas);
    return data.text;
  } finally {
    onProgress = null;
  }
}
