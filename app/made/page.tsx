import type { Metadata } from "next";
import { MADE_TEXT } from "@/lib/aiMade";
import Made from "./Made";

export const metadata: Metadata = {
  title: `${MADE_TEXT.title.ru} · Open Abundance`,
  description: MADE_TEXT.intro.ru,
  alternates: { canonical: "/made" },
  openGraph: { title: `${MADE_TEXT.title.ru} · Open Abundance`, description: MADE_TEXT.intro.ru, url: "/made" }
};

export default function MadePage() {
  return <Made />;
}
