import type { Metadata } from "next";
import Queue from "./Queue";

export const metadata: Metadata = { title: "Очередь заказов · Сделает ИИ", robots: { index: false, follow: false } };

export default function QueuePage() {
  return <Queue />;
}
