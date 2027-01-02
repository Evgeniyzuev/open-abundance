/* eslint-disable @next/next/no-img-element -- next/og renders plain <img>; next/image does not apply here. */
import { ImageResponse } from "next/og";
import { curvePath } from "@/lib/growthPage";
import { GROWTH_LABELS, growthMoney } from "@/lib/growthPageLabels";
import { loadPublicGrowthPage } from "@/lib/growthPageServer";

export const runtime = "edge";
export const revalidate = 600;

const SITE_HOST = "open-abundance.vercel.app";
const SIZES = { link: { width: 1200, height: 630 }, story: { width: 1080, height: 1920 } } as const;

const fonts = Promise.all([
  fetch(new URL("../../../reality/card/fonts/inter-latin-400-normal.woff", import.meta.url)).then((response) => response.arrayBuffer()),
  fetch(new URL("../../../reality/card/fonts/inter-cyrillic-400-normal.woff", import.meta.url)).then((response) => response.arrayBuffer()),
  fetch(new URL("../../../reality/card/fonts/inter-latin-800-normal.woff", import.meta.url)).then((response) => response.arrayBuffer()),
  fetch(new URL("../../../reality/card/fonts/inter-cyrillic-800-normal.woff", import.meta.url)).then((response) => response.arrayBuffer())
]);

/**
 * The picture of a growth page: 1200x630 for link previews, ?format=story 1080x1920 for stories and TikTok.
 * Only the numbers the public page shows, counted by OA; 404 while the owner keeps the page off.
 */
export async function GET(request: Request, { params }: { params: { username: string } }) {
  const page = await loadPublicGrowthPage(decodeURIComponent(params.username));
  if (!page) return new Response("Not found", { status: 404 });
  const format = new URL(request.url).searchParams.get("format") === "story" ? "story" : "link";
  const size = SIZES[format];
  const story = format === "story";
  const labels = GROWTH_LABELS[page.locale];
  const money = (value: number) => growthMoney(value, page.locale);
  const { growth } = page;
  const chartWidth = story ? 912 : 1056;
  const chartHeight = story ? 360 : 110;
  const path = curvePath(growth.curve, chartWidth, chartHeight);
  const [latin400, cyrillic400, latin800, cyrillic800] = await fonts;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: story ? "150px 84px 170px" : "56px 72px", fontFamily: "Inter, InterCyrillic", color: "#fff", background: "linear-gradient(160deg, #2b2f8f 0%, #0b1f33 60%, #06121f 100%)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", fontSize: story ? 40 : 30, fontWeight: 800, color: "#9cc9ff" }}>Open Abundance</div>
          <div style={{ display: "flex", fontSize: story ? 30 : 24, fontWeight: 800, color: "#0b2a1a", background: "#7ee2a8", borderRadius: 999, padding: "8px 22px" }}>{labels.verified}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: story ? 26 : 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            {page.avatarUrl ? <img src={page.avatarUrl} alt="" width={story ? 120 : 84} height={story ? 120 : 84} style={{ borderRadius: 999, objectFit: "cover", border: "4px solid #fff" }} /> : null}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: story ? 52 : 38, fontWeight: 800 }}>{page.displayName.slice(0, 32)}</div>
              <div style={{ display: "flex", fontSize: story ? 32 : 24, color: "#cfe3ff" }}>{labels.days(growth.days)}</div>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: story ? 92 : 58, fontWeight: 800, lineHeight: 1.05 }}>{labels.eyebrow}</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 24 }}>
            <div style={{ display: "flex", fontSize: story ? 150 : 96, fontWeight: 800, lineHeight: 1 }}>{money(growth.balance)}</div>
            <div style={{ display: "flex", fontSize: story ? 40 : 30, color: "#cfe3ff", paddingBottom: story ? 18 : 10 }}>
              {labels.from(money(growth.start))}{growth.multiple ? ` ×${growth.multiple.toLocaleString(page.locale === "ru" ? "ru-RU" : "en-US")}` : ""}
            </div>
          </div>
        </div>
        {path ? (
          <svg width={chartWidth} height={chartHeight + 10} viewBox={`0 -5 ${chartWidth} ${chartHeight + 10}`}>
            <path d={`${path} L${chartWidth} ${chartHeight} L0 ${chartHeight} Z`} fill="rgba(126,226,168,0.22)" />
            <path d={path} fill="none" stroke="#7ee2a8" strokeWidth={story ? 8 : 6} strokeLinejoin="round" />
          </svg>
        ) : <div style={{ display: "flex" }} />}
        {story ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, fontSize: 38 }}>
            {growth.groups.filter((group) => group.amount > 0).map((group) => (
              <div key={group.key} style={{ display: "flex", gap: 12 }}>
                <span style={{ display: "flex", color: "#cfe3ff" }}>{labels.groups[group.key]}</span>
                <span style={{ display: "flex", fontWeight: 800 }}>{money(group.amount)}</span>
              </div>
            ))}
          </div>
        ) : null}
        <div style={{ display: "flex", justifyContent: "space-between", gap: 24, fontSize: story ? 34 : 26, color: "#cfe3ff" }}>
          {story ? null : <span style={{ display: "flex" }}>{labels.earned}: <b style={{ color: "#fff", marginLeft: 10 }}>{money(growth.earned)}</b></span>}
          <span style={{ display: "flex" }}>{story ? `${SITE_HOST}/@${page.username}/growth` : SITE_HOST}</span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Inter", data: latin400, weight: 400, style: "normal" },
        { name: "InterCyrillic", data: cyrillic400, weight: 400, style: "normal" },
        { name: "Inter", data: latin800, weight: 800, style: "normal" },
        { name: "InterCyrillic", data: cyrillic800, weight: 800, style: "normal" }
      ]
    }
  );
}
