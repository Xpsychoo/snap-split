import { allocate, formatINR, parseRupees, toRupeeInput } from "@/lib/money";

describe("money", () => {
  it("parses rupee input into paise", () => {
    expect(parseRupees("1,250.5")).toBe(125050);
    expect(parseRupees("₹ 80")).toBe(8000);
    expect(parseRupees("Rs. 12.345")).toBe(1235);
    expect(parseRupees("-0.40")).toBe(-40);
    expect(parseRupees("abc")).toBeNull();
    expect(parseRupees("")).toBeNull();
    expect(parseRupees(".")).toBeNull();
  });

  it("formats Indian currency", () => {
    expect(formatINR(12345000)).toBe("₹1,23,450");
    expect(formatINR(12550)).toBe("₹125.50");
    expect(toRupeeInput(12550)).toBe("125.50");
    expect(toRupeeInput(8000)).toBe("80");
  });

  it("allocates exactly, with leftover paise to the largest remainders", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(1000, [1, 3])).toEqual([250, 750]);
    expect(allocate(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(allocate(50, [0, 0])).toEqual([25, 25]);
    expect(allocate(5, [])).toEqual([]);
    const parts = allocate(99999, [3, 7, 11, 13]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(99999);
  });
});
