import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "./style.css";
export const metadata: Metadata = {
  title: "MarketQuest · Adventure dashboard",
  description:
    "Explore financial worlds, build money skills and practise in a virtual exchange.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png" },
};
export const viewport: Viewport = {
  themeColor: "#0a1114",
  width: "device-width",
  initialScale: 1,
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
