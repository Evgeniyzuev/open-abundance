import Secretary from "./Secretary";

export const metadata = {
  title: "Скажи за меня · Нова",
  description:
    "Нова поможет начать разговор или ответить с юмором. На русском и английском, без регистрации.",
  alternates: { canonical: "/secretary" },
};

export default function Page() {
  return <Secretary />;
}
