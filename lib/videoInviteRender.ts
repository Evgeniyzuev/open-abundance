"use client";

// Re-encodes a feed video in the browser with the sharer's end card: the last seconds fade into a card
// with a QR code of their invitation, their name and a short link. Audio is copied as is. Nothing is uploaded.
import { END_CARD_TEXT, endCardOpacity, endCardWindow, shortLinkLabel, type VideoInviteLocale } from "@/lib/videoInvite";

export class VideoInviteUnsupportedError extends Error {}

export async function renderVideoWithInvite(
  source: Blob,
  options: { link: string; name: string; locale: VideoInviteLocale; onProgress?: (share: number) => void }
): Promise<Blob> {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, QUALITY_HIGH, canEncodeVideo } = await import("mediabunny");
  if (typeof VideoEncoder === "undefined" || typeof VideoDecoder === "undefined") throw new VideoInviteUnsupportedError("No WebCodecs.");

  const input = new Input({ source: new BlobSource(source), formats: ALL_FORMATS });
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Error("No video track.");
  const width = even(track.displayWidth);
  const height = even(track.displayHeight);
  if (!(await canEncodeVideo("avc", { width, height }))) throw new VideoInviteUnsupportedError("No H.264 encoder.");
  const duration = await input.computeDuration();
  const window = endCardWindow(duration);
  const qr = await qrImage(options.link);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new VideoInviteUnsupportedError("Canvas is unavailable.");

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const conversion = await Conversion.init({
    input,
    output,
    video: {
      codec: "avc",
      quality: QUALITY_HIGH,
      forceTranscode: true,
      processedWidth: width,
      processedHeight: height,
      process: (sample) => {
        sample.draw(context, 0, 0, width, height);
        const opacity = endCardOpacity(sample.timestamp, window);
        if (opacity > 0) drawEndCard(context, width, height, opacity, qr, options);
        return canvas;
      }
    }
  });
  if (!conversion.isValid) throw new VideoInviteUnsupportedError("The video cannot be converted here.");
  conversion.onProgress = (progress) => options.onProgress?.(progress);
  await conversion.execute();
  options.onProgress?.(1);
  const buffer = (output.target as InstanceType<typeof BufferTarget>).buffer;
  if (!buffer) throw new Error("Video was not produced.");
  return new Blob([buffer], { type: "video/mp4" });
}

function even(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

async function qrImage(link: string): Promise<HTMLImageElement> {
  const [{ createElement }, { renderToStaticMarkup }, { QRCodeSVG }] = await Promise.all([
    import("react"),
    import("react-dom/server"),
    import("qrcode.react")
  ]);
  const markup = renderToStaticMarkup(createElement(QRCodeSVG, { value: link, size: 512, level: "M", marginSize: 0, bgColor: "#ffffff", fgColor: "#111111" }));
  // An SVG loaded as an image needs its namespace, which React leaves out.
  const svg = markup.includes("xmlns=") ? markup : markup.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  return image;
}

function drawEndCard(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  opacity: number,
  qr: HTMLImageElement,
  options: { link: string; name: string; locale: VideoInviteLocale }
) {
  const text = END_CARD_TEXT[options.locale];
  const unit = Math.min(width, height * 0.5625) / 1080;
  context.save();
  context.globalAlpha = opacity * 0.72;
  context.fillStyle = "#0b0f14";
  context.fillRect(0, 0, width, height);
  context.globalAlpha = opacity;

  const cardWidth = 880 * unit;
  const cardHeight = 1080 * unit;
  const x = (width - cardWidth) / 2;
  const y = (height - cardHeight) / 2;
  context.fillStyle = "#ffffff";
  roundRect(context, x, y, cardWidth, cardHeight, 48 * unit);
  context.fill();

  const qrSize = 560 * unit;
  context.drawImage(qr, (width - qrSize) / 2, y + 100 * unit, qrSize, qrSize);

  context.textAlign = "center";
  context.textBaseline = "alphabetic";
  context.fillStyle = "#111111";
  context.font = `700 ${46 * unit}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  context.fillText(fit(context, text.scan, cardWidth - 80 * unit), width / 2, y + 760 * unit);
  context.fillStyle = "#444444";
  context.font = `500 ${34 * unit}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  context.fillText(fit(context, text.from(options.name), cardWidth - 80 * unit), width / 2, y + 840 * unit);
  context.fillStyle = "#0a7d4f";
  context.font = `600 ${34 * unit}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  context.fillText(fit(context, shortLinkLabel(options.link), cardWidth - 60 * unit), width / 2, y + 960 * unit);
  context.restore();
}

function fit(context: CanvasRenderingContext2D, value: string, maxWidth: number): string {
  if (context.measureText(value).width <= maxWidth) return value;
  let cut = value;
  while (cut.length > 1 && context.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

function roundRect(context: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}
