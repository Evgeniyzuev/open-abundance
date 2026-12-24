import { enablePlaybackAudioSession } from "./ui/sound";

// Log-scaled speech energy in 50 ms windows, sampled against media time (including pauses).
const levels =
{
  "hello1": "000257745793000000000000047993740437754452340000",
  "hello2": "000779853000000000000257758885753898888978745421000000",
  "hello3": "00058786351699600760427721676567774000000",
  "tease1": "00079999888888872224367760004652026888887500000",
  "tease2": "00057888720007899972000000555877799898887751058666500000000",
  "tease3": "000008999871034000000007955119785178786788705540000000"
};

export type ReactionClip = keyof typeof levels;
export type Clip = ReactionClip | "meet" | "join" | "cup";
export type PlayingClip = { stop(): void; mouth(): number };

export function playAlinaClip(name: Clip, finish: (failed: boolean) => void): PlayingClip {
  enablePlaybackAudioSession();
  const audio = new Audio("/characters/alina/voice/" + name + ".mp3");
  const frames = name in levels ? levels[name as ReactionClip] : "";
  let live = true;
  function stop() {
    live = false;
    audio.onended = audio.onerror = null;
    audio.pause();
  }
  function done(failed: boolean) {
    if (!live) return;
    stop();
    finish(failed);
  }
  audio.onended = () => done(false);
  audio.onerror = () => done(true);
  void audio.play().catch(() => done(true));
  return {
    stop,
    mouth() {
      if (!live || audio.paused || !frames) return 0;
      const pos = audio.currentTime * 20;
      const i = Math.floor(pos);
      const a = Number(frames[i] ?? 0), b = Number(frames[i + 1] ?? 0);
      return (a + (b - a) * (pos - i)) / 9;
    }
  };
}
