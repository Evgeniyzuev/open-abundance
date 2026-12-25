import Fork from "./Fork";

export const metadata = {
  title: "Развилка · 12 выборов с Алиной",
  description: "Выбери близкие тебе сцены и посмотри на три варианта своего будущего. Бесплатно, без регистрации.",
  alternates: { canonical: "/fork" },
};

export default function Page() {
  return <Fork />;
}
