import type { MetadataRoute } from "next";
import { brandAssets } from "@aelpg/assets";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AeLPG",
    short_name: "AeLPG",
    description: "Find authorized LPG suppliers near you in the Philippines.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8FAFC",
    theme_color: "#C2410C",
    icons: [
      {
        src: brandAssets.pwa.icon192,
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: brandAssets.pwa.icon512,
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: brandAssets.pwa.iconMaskable512,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
