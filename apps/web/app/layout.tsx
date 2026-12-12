import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
export const metadata: Metadata = {
  title: { default: "SEVAK (सेवक)", template: "%s | SEVAK (सेवक)" },
  description:
    "Bringing the city closer to your village. शहर का सामान, गाँव तक आसान।",
  applicationName: "SEVAK (सेवक)",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#164a37",
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const jar = await cookies();
  return (
    <html lang={jar.get("sevak-language")?.value === "en" ? "en" : "hi"}>
      <body>{children}</body>
    </html>
  );
}
