import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Inter, JetBrains_Mono, Manrope } from "next/font/google";
import { brandAssets } from "@aelpg/assets";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
  preload: false,
});
const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL;
const metadataBase = siteOrigin ? new URL(siteOrigin) : undefined;
const stagingNoIndex = process.env.AELPG_STAGING === "true" || process.env.VERCEL_ENV === "preview";

export const metadata: Metadata = {
  ...(metadataBase ? { metadataBase } : {}),
  title: "AeLPG | Your LPG. Your Location. Delivered.",
  description:
    "AeLPG is building a safer, more convenient way to find authorized LPG suppliers in the Philippines.",
  applicationName: "AeLPG",
  manifest: "/manifest.webmanifest",
  ...(stagingNoIndex ? { robots: { index: false, follow: false, noarchive: true } } : {}),
  icons: {
    icon: [
      { url: brandAssets.pwa.favicon, type: "image/svg+xml" },
      { url: brandAssets.pwa.favicon16, sizes: "16x16", type: "image/png" },
      { url: brandAssets.pwa.favicon32, sizes: "32x32", type: "image/png" },
      { url: brandAssets.pwa.faviconIco, sizes: "48x48" },
    ],
    apple: [{ url: brandAssets.pwa.appleTouchIcon, sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    title: "AeLPG | Your LPG. Your Location. Delivered.",
    description:
      "AeLPG is building a more convenient way to find authorized LPG suppliers in the Philippines.",
    images: [
      {
        url: brandAssets.marketing.openGraph.src,
        width: 2048,
        height: 1152,
        alt: "AeLPG delivery marketplace illustration with location discovery, mobile app, and LPG cylinder",
      },
    ],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${manrope.variable} ${jetBrainsMono.variable}`}
        data-aelpg-theme="customer"
      >
        {children}
      </body>
    </html>
  );
}
