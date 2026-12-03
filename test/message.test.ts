import { splitMessage } from "@/lib/message";
import { newSplit, summarize } from "@/lib/split";

it("writes a WhatsApp summary with each share and the link", () => {
  const s = newSplit("Dinner");
  s.people = [
    { id: "a", name: "Ajay" },
    { id: "b", name: "Riya" },
  ];
  s.payerId = "a";
  s.upiId = "ajay@ybl";
  s.settled = ["b"];
  s.items = [{ id: "1", name: "Pizza", amount: 50000, people: [] }];
  const text = splitMessage(s, summarize(s), "https://x.test/view#s=abc");
  expect(text).toBe(
    "🧾 *Dinner*: ₹500\nPaid by Ajay (UPI: ajay@ybl)\n\n• Ajay: ₹250 (paid the bill)\n• Riya: ₹250 ✅\n\nSee your items and pay by UPI:\nhttps://x.test/view#s=abc",
  );
});
