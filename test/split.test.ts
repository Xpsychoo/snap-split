import { newSplit, normalizeSplit, summarize, type Split } from "@/lib/split";

function sample(): Split {
  const s = newSplit("Dinner");
  s.people = [
    { id: "a", name: "Ajay" },
    { id: "b", name: "Riya" },
    { id: "c", name: "Sam" },
  ];
  s.payerId = "a";
  s.items = [
    { id: "1", name: "Paneer Tikka", amount: 30000, people: ["a", "b"] },
    { id: "2", name: "Biryani", amount: 40000, people: ["c"] },
    { id: "3", name: "Naan", amount: 10000, people: [] },
  ];
  s.extras = [
    { id: "t", kind: "tax", label: "GST 5%", amount: 4000 },
    { id: "d", kind: "discount", label: "Offer", amount: 1000 },
    { id: "r", kind: "other", label: "Round off", amount: -1 },
  ];
  return s;
}

describe("summarize", () => {
  it("splits items between the people sharing them and charges in proportion", () => {
    const sum = summarize(sample());
    expect(sum.itemsTotal).toBe(80000);
    expect(sum.extrasTotal).toBe(2999);
    expect(sum.total).toBe(82999);
    expect(sum.sharedByAll).toBe(1);
    const [a, b, c] = sum.shares;
    // Ajay: 150 + 33.34 naan; Sam: 400 + 33.33
    expect(a!.subtotal).toBe(18334);
    expect(b!.subtotal).toBe(18333);
    expect(c!.subtotal).toBe(43333);
    expect(a!.total + b!.total + c!.total).toBe(82999);
  });

  it("adds up to the bill for awkward amounts", () => {
    const s = sample();
    s.items.push({ id: "4", name: "Water", amount: 7, people: ["a", "b", "c"] });
    s.extras.push({ id: "tip", kind: "tip", label: "Tip", amount: 1001 });
    const sum = summarize(s);
    expect(sum.shares.reduce((x, p) => x + p.total, 0)).toBe(sum.total);
  });

  it("ignores assignments to people who were removed", () => {
    const s = sample();
    s.people = s.people.filter((p) => p.id !== "c");
    const sum = summarize(s);
    expect(sum.shares).toHaveLength(2);
    expect(sum.shares.reduce((x, p) => x + p.total, 0)).toBe(sum.total);
  });

  it("handles no people", () => {
    const s = sample();
    s.people = [];
    expect(summarize(s).shares).toEqual([]);
  });
});

describe("normalizeSplit", () => {
  it("keeps a valid split intact", () => {
    const s = sample();
    expect(normalizeSplit(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it("drops malformed and hostile data", () => {
    const s = normalizeSplit({
      title: 5,
      people: [{ id: "a", name: "A".repeat(500) }, { id: "a", name: "dup" }, null, "x"],
      items: [{ id: "<script>", name: "X", amount: 1e20, people: ["a", "zzz"] }, 4],
      extras: [{ kind: "evil", amount: -50 }, { kind: "tax", amount: -50 }],
      payerId: "nobody",
      upiId: "javascript:alert(1)",
      billTotal: "100",
    });
    expect(s.title).toBe("Bill");
    expect(s.people).toHaveLength(2);
    expect(s.people[0]!.name).toHaveLength(60);
    expect(s.people[1]!.id).not.toBe("a");
    expect(s.items[0]!.id).not.toBe("<script>");
    expect(s.items[0]!.amount).toBe(1_00_00_000_00);
    expect(s.items[0]!.people).toEqual(["a"]);
    expect(s.extras).toEqual([
      expect.objectContaining({ kind: "other", amount: -50 }),
      expect.objectContaining({ kind: "tax", amount: 0 }),
    ]);
    expect(s.payerId).toBe("a");
    expect(s.upiId).toBe("");
    expect(s.billTotal).toBeNull();
  });

  it("rejects non-objects", () => {
    expect(() => normalizeSplit(null)).toThrow();
    expect(() => normalizeSplit("x")).toThrow();
  });
});
