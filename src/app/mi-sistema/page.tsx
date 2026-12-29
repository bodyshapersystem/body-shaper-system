import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { yearEndOpen } from "@/lib/year-end-offer";
import SystemPicker from "./SystemPicker";

export const dynamic = "force-dynamic";
export const metadata: Metadata = buildMetadata({
  title: "Elige tu sistema",
  description: "Elige tu sistema Sculpt Signature™ y empieza en enero.",
  path: "/mi-sistema",
  noIndex: true,
});

export default async function Page({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams;
  return <SystemPicker lang={lang === "en" ? "en" : "es"} open={yearEndOpen()} />;
}
