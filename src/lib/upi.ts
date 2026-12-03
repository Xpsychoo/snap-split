/**
 * UPI deep links (upi://pay?...) open GPay, PhonePe, Paytm or any bank app
 * with the payee and amount filled in. The same link as a QR code can be
 * scanned by any UPI app. No payment gateway or account is involved.
 */

const UPI_ID = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

export function isValidUpiId(value: string): boolean {
  return UPI_ID.test(value.trim());
}

export interface UpiPayment {
  upiId: string;
  payeeName: string;
  /** Paise. */
  amount: number;
  note: string;
}

export function upiLink({ upiId, payeeName, amount, note }: UpiPayment): string {
  const id = upiId.trim();
  if (!isValidUpiId(id)) throw new Error("Invalid UPI ID");
  // Built by hand: some UPI apps don't decode "+" as a space, which URLSearchParams would produce.
  const parts = [
    `pa=${id}`,
    `pn=${encodeURIComponent(payeeName.trim().slice(0, 50) || id)}`,
    `am=${(amount / 100).toFixed(2)}`,
    "cu=INR",
    `tn=${encodeURIComponent(note.trim().slice(0, 50))}`,
  ];
  return `upi://pay?${parts.join("&")}`;
}
