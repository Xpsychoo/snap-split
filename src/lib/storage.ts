import { normalizeSplit, type Split } from "./split";

/** Splits are kept only in this browser's localStorage. */

const KEY = "snapsplit:splits";
const UPI_KEY = "snapsplit:upi";
const MAX_SPLITS = 50;

export function loadSplits(): Split[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((s) => {
      try {
        return [normalizeSplit(s)];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}

export function saveSplits(splits: Split[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(splits.slice(0, MAX_SPLITS)));
  } catch {
    // Storage full or blocked (private mode): the app keeps working for this session.
  }
}

/** The user's own UPI ID, remembered so it's filled in on the next bill. */
export function loadUpiId(): string {
  try {
    return localStorage.getItem(UPI_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveUpiId(value: string) {
  try {
    localStorage.setItem(UPI_KEY, value);
  } catch {}
}

const NAME_KEY = "snapsplit:name";

/** The user's own name, used instead of "Me" on new bills so friends see who to pay. */
export function loadMyName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveMyName(value: string) {
  try {
    localStorage.setItem(NAME_KEY, value);
  } catch {}
}
