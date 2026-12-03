import { AppClient } from "@/components/ClientOnly";
import { SITE } from "@/lib/site";

export default function HomePage() {
  return (
    <main>
      <h1 className="sr-only">{SITE.title}</h1>
      <AppClient />
    </main>
  );
}
