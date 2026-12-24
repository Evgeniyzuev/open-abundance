import type { Metadata } from "next";
import PlayGame from "@/components/PlayGame";
import { PLAY_GAME_NAME } from "@/lib/playGame";

export const metadata: Metadata = {
  title: PLAY_GAME_NAME.ru,
  description: "Игра на 2 минуты: свайпай карточки, а Нова угадает, чего ты хочешь, и покажет тебя через 3 года.",
  alternates: { canonical: "/play" },
  openGraph: {
    title: PLAY_GAME_NAME.ru,
    description: "Свайпай карточки, а Нова угадает, чего ты хочешь на самом деле.",
    url: "/play",
    locale: "ru_RU"
  }
};

export default function PlayPage() {
  return <PlayGame />;
}
