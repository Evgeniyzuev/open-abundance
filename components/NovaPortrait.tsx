"use client";

import Image from "next/image";
import { PORTRAIT_EMOTIONS, type PortraitEmotion, type PortraitSet } from "@/lib/novaCharacters";

/**
 * Live portrait of the character Nova appears as («Нова в образе», docs/CHARACTERS_AND_AVATARS.md).
 * All frames are the same picture with a different face, stacked and crossfaded; blinking and talking are
 * small overlays (eyes only / mouth only). Animation is plain CSS, so reduced motion simply stops it.
 */
export default function NovaPortrait({ set, emotion, talking, size }: { set: PortraitSet; emotion: PortraitEmotion; talking: boolean; size: "hero" | "strip" }) {
  const eyesClosed = emotion === "laugh";
  return (
    <div className={`nova-portrait nova-portrait-${size}`} data-emotion={emotion} aria-hidden="true">
      {PORTRAIT_EMOTIONS.map((key) => (
        <Image key={key} className="nova-portrait-frame" data-on={key === emotion} src={set.frames[key]} alt="" width={640} height={960} priority={key === "calm"} />
      ))}
      {eyesClosed ? null : <Image className="nova-portrait-blink" src={set.blink} alt="" width={640} height={960} />}
      {talking && emotion === "calm" ? <Image className="nova-portrait-talk" src={set.talk} alt="" width={640} height={960} /> : null}
    </div>
  );
}
