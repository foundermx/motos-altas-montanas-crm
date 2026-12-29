import type { MetadataRoute } from "next";

import { branding } from "@/lib/branding";

// ponytail: manifest only (Chrome's install prompt needs no service worker); add one if offline use is ever needed.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: branding.appName,
    short_name: branding.appName,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#FE7E01",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
