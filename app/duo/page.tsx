import { duoRu as t, publicCard, scene } from "@/lib/duo";
import Duo from "./Duo";

export function generateMetadata({
  searchParams,
}: {
  searchParams: { card?: string | string[] };
}) {
  const { headline, art } = publicCard(searchParams.card);
  const description =
    searchParams.card === "reply"
      ? t.result
      : headline === t.title
        ? t.og
        : t.noteHint;
  const image = scene(art);
  return {
    title: headline,
    description,
    alternates: { canonical: "/duo" },
    openGraph: { title: headline, description, images: [image] },
    twitter: {
      card: "summary_large_image",
      title: headline,
      description,
      images: [image],
    },
    referrer: "no-referrer",
  };
}
export default function Page() {
  return <Duo />;
}
