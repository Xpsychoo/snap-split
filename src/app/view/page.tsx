import type { Metadata } from "next";
import { SharedViewClient } from "@/components/ClientOnly";

export const metadata: Metadata = {
  title: "Your share of the bill",
  description: "See what you owe and pay by UPI in one tap.",
  robots: { index: false, follow: false },
};

export default function ViewPage() {
  return (
    <main>
      <SharedViewClient />
    </main>
  );
}
