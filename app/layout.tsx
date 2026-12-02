import type { Metadata, Viewport } from "next";
import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "./style.css";
export const metadata: Metadata = {
  title: "MarketQuest · Adventure dashboard",
  description:
    "Explore financial worlds, build money skills and practise in a virtual exchange.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
  appleWebApp: {
    capable: true,
    title: "MarketQuest",
    statusBarStyle: "black-translucent",
    startupImage: [
      [390, 844, 3],
      [393, 852, 3],
      [375, 667, 2],
      [430, 932, 3],
    ].map(([w, h, ratio]) => ({
      url: "/launch-" + w + ".png",
      media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
    })),
  },
};
export const viewport: Viewport = {
  themeColor: "#0a1114",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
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
