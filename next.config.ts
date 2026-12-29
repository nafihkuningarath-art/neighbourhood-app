import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" }, // camera: selfie with face oval; microphone: speak to Sahai
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false, // hide the round "N" button while testing (it covered the Home tab)
  // Forms can carry 2 photos (made small on the phone first, ~300 KB each). Vercel's own limit is 4.5 MB.
  // staleTimes: going back to a tab opened in the last 30 seconds is instant (any save clears this at once)
  experimental: { serverActions: { bodySizeLimit: "4mb" }, staleTimes: { dynamic: 30 } },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Logo pieces, icons, face-check files and city list never change under the same name: the phone keeps them
      ...["brand", "icons", "models", "vendor", "data"].map((dir) => ({
        source: `/${dir}/:path*`,
        headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }],
      })),
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
