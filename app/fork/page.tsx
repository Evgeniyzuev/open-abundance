import { forkRu } from "@/lib/messages/fork";
import Fork from "./Fork";

export const metadata = {
  title: forkRu.title + " · Развилка",
  description: forkRu.description,
  alternates: { canonical: "/fork" },
};

export default function Page() {
  return <Fork />;
}
