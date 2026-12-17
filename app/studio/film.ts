export async function picture(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

export function paint(
  canvas: HTMLCanvasElement,
  images: HTMLImageElement[],
  captions: string[],
  qr: HTMLCanvasElement,
  time: number,
  ru: boolean,
) {
  const ctx = canvas.getContext("2d")!;
  const i = Math.min(2, Math.floor(time / 3));
  const image = images[i];
  const scale = Math.max(720 / image.naturalWidth, 1280 / image.naturalHeight);
  const w = image.naturalWidth * scale,
    h = image.naturalHeight * scale;
  ctx.drawImage(image, (720 - w) / 2, (1280 - h) / 2, w, h);
  const shade = ctx.createLinearGradient(0, 0, 0, 1280);
  shade.addColorStop(0, "#0a142a99");
  shade.addColorStop(0.35, "#0a142a00");
  shade.addColorStop(0.76, "#0b132ee6");
  shade.addColorStop(1, "#070b1f");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 720, 1280);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 30px sans-serif";
  ctx.fillText("Open Abundance   /   0" + (i + 1), 52, 104);
  ctx.fillStyle = "#ffffff55";
  ctx.fillRect(52, 135, 616, 6);
  ctx.fillStyle = "#ffdc86";
  ctx.fillRect(52, 135, (616 * time) / 9, 6);
  const y = 665 + 26 * Math.pow(1 - Math.min(1, (time - i * 3) * 3), 3);
  ctx.fillText(ru ? "МОЯ ЖИЗНЬ ЧЕРЕЗ 10 ЛЕТ" : "MY LIFE IN 10 YEARS", 52, y);
  ctx.font = "bold 54px sans-serif";
  ctx.fillStyle = "#fff";
  const lines = [""];
  for (const word of captions[i].trim().split(/\s+/)) {
    const next = (lines.at(-1) + " " + word).trim();
    if (ctx.measureText(next).width > 610 && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  lines.forEach((line, n) => ctx.fillText(line, 52, y + 75 + n * 62, 612));
  ctx.drawImage(qr, 52, 968, 204, 204);
  ctx.font = "bold 35px sans-serif";
  ctx.fillText(ru ? "Сделай свой ролик" : "Make yours", 280, 1060, 390);
  ctx.font = "28px sans-serif";
  ctx.fillText("OA Studio", 280, 1105);
}

export async function record(
  canvas: HTMLCanvasElement,
  frame: (t: number) => void,
  signal: AbortSignal,
) {
  const mimeType = [
    "video/mp4;codecs=avc1.42E01F",
    "video/mp4",
    "video/webm;codecs=vp8",
    "video/webm",
  ].find((m) => MediaRecorder.isTypeSupported(m));
  if (!mimeType) throw new Error("Unsupported");
  const stream = canvas.captureStream(25);
  let timer = 0;
  try {
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 3500000,
    });
    return await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = () =>
        chunks.length
          ? resolve(new Blob(chunks, { type: mimeType.split(";")[0] }))
          : reject();
      recorder.onerror = () => reject();
      recorder.start();
      const start = performance.now();
      timer = window.setInterval(() => {
        const elapsed = (performance.now() - start) / 1000;
        if (signal.aborted || document.hidden) {
          reject();
          return;
        }
        try {
          frame(Math.min(9, elapsed));
        } catch (error) {
          reject(error);
          return;
        }
        if (elapsed >= 9) {
          clearInterval(timer);
          recorder.stop();
        }
      }, 40);
    });
  } finally {
    clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
  }
}
