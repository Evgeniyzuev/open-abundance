"use client";

import { useState } from "react";
import s from "./growth.module.css";

/** Share the growth page (system share sheet, or copy the link) and open the 9:16 picture for stories. */
export default function GrowthShare({ path, storyImage, text, labels }: {
  path: string;
  storyImage: string;
  text: string;
  labels: { share: string; copied: string; story: string };
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    if (navigator.share) {
      try {
        await navigator.share({ title: "Open Abundance", text, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt(labels.share, url);
    }
  }

  return (
    <div className={s.shareRow}>
      <button type="button" className={s.shareButton} onClick={share}>{copied ? labels.copied : labels.share}</button>
      <a className={s.shareButton} href={storyImage} target="_blank" rel="noopener">{labels.story}</a>
    </div>
  );
}
