import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "SEVAK (सेवक)",
    short_name: "SEVAK",
    description: "शहर का सामान, गाँव तक आसान।",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#faf8f1",
    theme_color: "#164a37",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
