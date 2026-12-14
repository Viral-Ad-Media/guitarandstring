import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

/** Lets phones "Add to Home Screen" with the site's own icon and colours. Icons come from scripts/brand. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: site.name,
    short_name: "Guitar & String",
    description: site.description,
    start_url: "/",
    display: "standalone",
    background_color: "#fbf8f3",
    theme_color: "#211b17",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
