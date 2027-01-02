/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    // Folders starting with "@" are parallel routes in the App Router, so the short link is a rewrite.
    return [
      { source: "/@:username", destination: "/u/by-username/:username" },
      // The invitation link opens the person's blog first.
      { source: "/@:username/blog", destination: "/u/by-username/:username/blog" },
      // The member's public workshop: their listings for guests.
      { source: "/@:username/shop", destination: "/s/:username" },
      // «Моё изобилие растёт»: the member's growth, counted by OA (shown only after they turn it on).
      { source: "/@:username/growth", destination: "/g/:username" },
      // A person's permanent payment page (QR for a stream page or a till); its form opens the app's transfer.
      { source: "/pay/@:username", destination: "/payto/:username" }
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Telegram Web (web.telegram.org) shows Mini Apps in a frame; every other site may not frame the app.
          { key: "Content-Security-Policy", value: "base-uri 'self'; form-action 'self'; frame-ancestors 'self' https://web.telegram.org; object-src 'none'" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "X-Content-Type-Options", value: "nosniff" }
        ]
      },
      {
        source: "/secretary/live",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" }]
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" }
        ]
      }
    ];
  }
};

export default nextConfig;
