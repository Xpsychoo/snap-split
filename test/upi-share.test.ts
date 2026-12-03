import { decodeSplit, encodeSplit, payloadFromHash, shareUrl } from "@/lib/share";
import { newSplit } from "@/lib/split";
import { isValidUpiId, upiLink } from "@/lib/upi";

describe("upi", () => {
  it("validates UPI IDs", () => {
    expect(isValidUpiId("ajay.k@okhdfcbank")).toBe(true);
    expect(isValidUpiId("9876543210@ybl")).toBe(true);
    expect(isValidUpiId("ajay")).toBe(false);
    expect(isValidUpiId("a@b")).toBe(false);
    expect(isValidUpiId("x@y&am=1")).toBe(false);
  });

  it("builds a payment link", () => {
    expect(upiLink({ upiId: "ajay@ybl", payeeName: "Ajay K", amount: 12550, note: "Dinner & drinks" })).toBe(
      "upi://pay?pa=ajay@ybl&pn=Ajay%20K&am=125.50&cu=INR&tn=Dinner%20%26%20drinks",
    );
    expect(() => upiLink({ upiId: "bad", payeeName: "", amount: 1, note: "" })).toThrow();
  });
});

describe("share links", () => {
  it("round-trips a split through the URL", async () => {
    const s = newSplit("Lunch");
    s.items.push({ id: "i1", name: "Thali ₹", amount: 25000, people: [] });
    const payload = await encodeSplit(s);
    expect(payload).toMatch(/^[\w-]+$/);
    const url = shareUrl("https://x.test", payload);
    expect(payloadFromHash(new URL(url).hash)).toBe(payload);
    expect(await decodeSplit(payload)).toEqual(s);
  });

  it("rejects garbage", async () => {
    await expect(decodeSplit("")).rejects.toThrow();
    await expect(decodeSplit("not valid!")).rejects.toThrow();
    await expect(decodeSplit("AAAA")).rejects.toThrow();
  });
});
