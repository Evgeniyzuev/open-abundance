"use client";
import { useEffect, useRef, useState } from "react";
import { duoRu as t } from "@/lib/duo";
import s from "./duo.module.css";

// Render locally and discard the original metadata. The card contains no game link or answers.
async function postcard(file: File, name: string, headline: string) {
  if (
    file.size > 12 * 1024 * 1024 ||
    !/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)
  )
    throw Error();
  const img = new Image();
  const src = URL.createObjectURL(file);
  try {
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 1080;
    c.height = 1350;
    const ctx = c.getContext("2d");
    if (!ctx) throw Error();
    ctx.fillStyle = "#221538";
    ctx.fillRect(0, 0, c.width, c.height);
    const ratio = Math.max(1000 / img.width, 950 / img.height);
    const w = img.width * ratio,
      h = img.height * ratio;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(40, 40, 1000, 950, 58);
    ctx.clip();
    ctx.drawImage(img, 40 + (1000 - w) / 2, 40 + (950 - h) / 2, w, h);
    const shade = ctx.createLinearGradient(0, 540, 0, 990);
    shade.addColorStop(0, "#22153800");
    shade.addColorStop(1, "#221538");
    ctx.fillStyle = shade;
    ctx.fillRect(40, 540, 1000, 450);
    ctx.restore();
    ctx.fillStyle = "#d6ff72";
    ctx.font = "bold 44px sans-serif";
    ctx.fillText(name.trim() || t.brand, 80, 900, 930);
    ctx.font = "800 68px sans-serif";
    ctx.fillStyle = "#fffaf5";
    let line = "",
      y = 993;
    for (const word of headline.split(" ")) {
      if (ctx.measureText(line + " " + word).width > 920) {
        ctx.fillText(line, 80, y);
        line = "";
        y += 80;
      }
      line = (line + " " + word).trim();
    }
    ctx.fillText(line, 80, y);
    ctx.fillStyle = "#ffb5de";
    ctx.font = "bold 35px sans-serif";
    ctx.fillText("✦ " + t.brand + "   /   Open Abundance", 80, 1280);
    return c.toDataURL("image/jpeg", 0.88);
  } finally {
    URL.revokeObjectURL(src);
  }
}
export default function Photo({
  name,
  headline,
}: {
  name: string;
  headline: string;
}) {
  const [image, setImage] = useState("");
  const [error, setError] = useState(false);
  const serial = useRef(0);
  useEffect(
    () => () => {
      serial.current++;
    },
    [],
  );
  async function choose(file?: File) {
    if (!file) return;
    const token = ++serial.current;
    setError(false);
    setImage("");
    try {
      const jpg = await postcard(file, name, headline);
      if (token === serial.current) setImage(jpg);
    } catch {
      if (token === serial.current) setError(true);
    }
  }
  return (
    <details>
      <summary>{t.photo}</summary>
      <p>{t.photoHelp}</p>
      <input
        type="file"
        aria-label={t.extra}
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {error && <p role="alert">{t.photoError}</p>}
      {image && (
        <>
          <img className={s.postcard} src={image} alt={t.photo} />
          <a className={s.cta} download="oa-duo.jpg" href={image}>
            {t.savePhoto}
          </a>
          <button className={s.link} onClick={() => setImage("")}>
            {t.remove}
          </button>
        </>
      )}
    </details>
  );
}
