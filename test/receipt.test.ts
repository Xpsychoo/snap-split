import { normalizeNumber, parseReceipt } from "@/lib/receipt";

const BILL = `
SPICE GARDEN RESTAURANT
12, MG Road, Bengaluru
GSTIN: 29ABCDE1234F1Z5
Bill No: 1042   Date: 03/12/26
Table: 7   Pax: 3
Item            Qty  Rate   Amount
PANEER TIKKA     1  280.00  280.00
Butter Naan      4   60.00  240.00
Veg Biryani      2  220.00  44O.00
Masala Chaas     3   60.00  180,00
Sub Total                 1140.00
CGST @ 2.5%                 28.50
SGST @ 2.5%                 28.50
Service Charge 5%           57.00
Discount                   -50.00
Round Off                    0.00
Grand Total               1204.00
Total Qty: 10
Cash                      1500.00
Change                     296.00
Thank you! Visit again
`;

describe("parseReceipt", () => {
  const r = parseReceipt(BILL);

  it("finds the shop name", () => {
    expect(r.merchant).toBe("SPICE GARDEN RESTAURANT");
  });

  it("finds the items with OCR fixes", () => {
    expect(r.items).toEqual([
      { name: "Paneer Tikka", amount: 28000, qty: 1 },
      { name: "Butter Naan", amount: 24000, qty: 4 },
      { name: "Veg Biryani", amount: 44000, qty: 2 },
      { name: "Masala Chaas", amount: 18000, qty: 3 },
    ]);
  });

  it("finds taxes, charges and totals", () => {
    expect(r.subtotal).toBe(114000);
    expect(r.total).toBe(120400);
    expect(r.extras).toEqual([
      { kind: "tax", label: "CGST 2.5%", amount: 2850 },
      { kind: "tax", label: "SGST 2.5%", amount: 2850 },
      { kind: "service", label: "Service Charge 5%", amount: 5700 },
      { kind: "discount", label: "Discount", amount: 5000 },
    ]);
  });

  it("adds a round off when the bill total differs by under a rupee", () => {
    const p = parseReceipt("Coffee 120.00\nSandwich 99.60\nGrand Total 220.00");
    expect(p.extras).toEqual([{ kind: "other", label: "Round off", amount: 40 }]);
  });

  it("leaves larger differences for the user to see", () => {
    const p = parseReceipt("Coffee 120.00\nGrand Total 500.00");
    expect(p.extras).toEqual([]);
    expect(p.total).toBe(50000);
  });

  it("keeps a printed round off", () => {
    const p = parseReceipt("Coffee 120.00\nTea 99.60\nRound off 0.40\nNet Amount 220.00");
    expect(p.extras).toEqual([{ kind: "other", label: "Round off", amount: 40 }]);
  });

  it("handles leading quantities and Grand Total incl. taxes", () => {
    const p = parseReceipt("2 x Cold Coffee 300\nGrand Total (incl. taxes) 315");
    expect(p.items).toEqual([{ name: "Cold Coffee", amount: 30000, qty: 2 }]);
    expect(p.total).toBe(31500);
  });

  it("ignores junk lines", () => {
    expect(parseReceipt("~~~ 123\n|| 12.00\nPh: 9876543210\n").items).toEqual([]);
  });
});

describe("normalizeNumber", () => {
  it.each([
    ["280.00", "280.00"],
    ["28O.OO", "280.00"],
    ["1,280.00", "1280.00"],
    ["1,28,000", "128000"],
    ["280,00", "280.00"],
    ["₹80", "80"],
    ["Rs.80", "80"],
    ["50.00-", "-50.00"],
    ["(50.00)", "50.00"],
    ["l20", "120"],
    ["Naan", null],
    ["2.5%", null],
  ])("%s -> %s", (input, out) => {
    expect(normalizeNumber(input)).toBe(out);
  });
});

describe("OCR casing", () => {
  it("capitalises a lowercased first letter", () => {
    const p = parseReceipt("paneer Tikka 1 280.00\nservice Charge 5% 14.00");
    expect(p.items[0]!.name).toBe("Paneer Tikka");
    expect(p.extras[0]!.label).toBe("Service Charge 5%");
  });
});
