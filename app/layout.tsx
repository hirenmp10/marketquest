import type { Metadata, Viewport } from "next";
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
  themeColor: "#0b1014",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: 'try { if (localStorage.getItem("mq-theme") === "light") document.documentElement.dataset.theme = "light"; } catch {}',
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
