import type { NextConfig } from "next";
import { existsSync, readFileSync } from "node:fs";
const preview = process.env.APP_MODE === "preview";
const assetPath = "/marketquest-assets";
const authUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const authOrigin = authUrl ? new URL(authUrl) : null;
if (authOrigin && authOrigin.protocol !== "https:")
  throw Error("Supabase Auth requires an HTTPS URL");
const authConnections = authOrigin
  ? authOrigin.origin + " wss://" + authOrigin.host
  : "https://*.supabase.co wss://*.supabase.co";
const config: NextConfig = {
  assetPrefix: preview ? assetPath : undefined,
  async rewrites() {
    return [
      {
        source: assetPath + "/_next/static/:asset*",
        destination: "/_next/static/:asset*",
      },
    ];
  },
  poweredByHeader: false,
  webpack(config, { isServer, webpack }) {
    if (isServer) {
      const certificatePath = ".deploy/supabase-ca.pem";
      const certificate = existsSync(certificatePath)
        ? readFileSync(certificatePath, "utf8")
        : "";
      config.plugins.push(
        new webpack.DefinePlugin({
          "process.env.MQ_RUNTIME_SUPABASE_CA": JSON.stringify(certificate),
        }),
      );
    }
    return config;
  },
  devIndicators: false,
  serverExternalPackages: ["postgres"],
  async headers() {
    const rules = [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline'" +
              (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "") +
              "; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' " +
              authConnections +
              (process.env.NODE_ENV === "development" ? " ws:" : "") +
              "; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
          },
        ],
      },
    ];
    if (!preview) return rules;
    const origin = new URL(process.env.APP_ORIGIN!);
    const hosts = [
      origin.hostname,
      ...(process.env.MQ_PREVIEW_BACKEND_HOSTS || "")
        .split(",")
        .filter(Boolean)
        .map((host) => new URL("http://" + host.trim()).hostname),
    ];
    const csp = rules[0].headers.find(
      (header) => header.key === "Content-Security-Policy",
    )!;
    return [
      ...rules,
      ...hosts.map((host) => ({
        source: "/:path*",
        has: [{ type: "host" as const, value: host.replaceAll(".", "\\.") }],
        headers: [
          {
            ...csp,
            value: csp.value.replace(
              "frame-ancestors 'none'",
              "frame-ancestors 'self' https://chatgpt.com https://codex.openai.com",
            ),
          },
        ],
      })),
    ];
  },
};
export default config;
