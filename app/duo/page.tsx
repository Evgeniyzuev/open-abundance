import { duoRu as t } from "@/lib/duo";
import Duo from "./Duo";

export const metadata = {
  title: t.title,
  description: t.og,
  alternates: { canonical: "/duo" },
  openGraph: {
    title: t.title,
    description: t.og,
    images: ["/challenges/scenes/acquisition_metric_comments.webp"],
  },
  referrer: "no-referrer",
};
export default function Page() {
  return <Duo />;
}
