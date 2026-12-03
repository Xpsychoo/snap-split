# SnapSplit

Snap a restaurant bill, tap who had what, and send everyone their exact share with a UPI payment QR.
Everything runs in the browser: no server, no account, no AI subscription.

## How it works

- **Reads the bill on the device.** [tesseract.js](https://github.com/naptha/tesseract.js) (WebAssembly OCR) runs in a Web Worker.
  The photo is straightened, scaled, converted to grayscale and contrast-stretched on a canvas first,
  so faded thermal-paper print reads better. The engine and the English model are served from `/ocr`
  (copied from `node_modules` by `scripts/copy-ocr.mjs`), so there is no CDN dependency and it works offline.
- **Understands Indian bills.** `src/lib/receipt.ts` turns the OCR text into items, CGST/SGST, service charge,
  discounts and round-off, fixes common OCR slips (`28O.OO` → `280.00`, decimal commas, lakh separators),
  skips GSTIN/bill no./cash-tendered lines and checks the result against the printed grand total.
- **Splits to the paisa.** All money is integer paise. Items split evenly between the people who shared them,
  and tax, service, tips and discounts split in proportion to what each person ordered. Leftover paise go to
  the largest remainders, so the shares always add up to the bill exactly.
- **Gets you paid.** Each person gets a `upi://pay` link and QR code with the amount filled in, which works with
  GPay, PhonePe, Paytm and every bank app. No payment gateway is involved.
- **Shares without a backend.** The whole split is compressed (`CompressionStream`) into the URL fragment
  (`/view#s=...`), which browsers never send to the server. Friends open it, pick their name and tap Pay.
- **PWA.** Installable, with a service worker that caches the app and the OCR engine for offline use.

## Development

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm check      # lint + typecheck + tests
pnpm build
```

Accuracy depends on the photo: printed bills photographed flat and in focus read best. Every scanned
item stays editable, and the app shows whether the items add up to the bill's printed total.
