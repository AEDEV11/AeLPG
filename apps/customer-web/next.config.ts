import type { NextConfig } from "next";

const stagingNoIndex = process.env.AELPG_STAGING === "true" || process.env.VERCEL_ENV === "preview";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ["@aelpg/assets", "@aelpg/ui"],
  experimental: {
    serverActions: { bodySizeLimit: "5mb" },
  },
  async headers() {
    const configuredHeaders = [
      {
        source: "/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/invitation",
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
    if (stagingNoIndex) {
      configuredHeaders.push({
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      });
    }
    return configuredHeaders;
  },
};

export default nextConfig;
