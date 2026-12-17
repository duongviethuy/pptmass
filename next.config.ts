import os from "node:os";
import type { NextConfig } from "next";

/** Tự động thu thập các địa chỉ IP mạng LAN (IPv4) của máy hiện tại để máy khác truy cập dev server qua IP không bị chặn HMR/JS. */
function collectAllowedDevOrigins(): string[] {
  const origins = new Set<string>(["localhost", "127.0.0.1", "*.local"]);

  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === "IPv4" && !entry.internal && entry.address) {
        origins.add(entry.address);
      }
    }
  }

  const extra = process.env.ALLOWED_DEV_ORIGINS?.split(",") ?? [];
  for (const item of extra) {
    const cleaned = item
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/:\d+$/, "")
      .replace(/\/.*$/, "");
    if (cleaned) origins.add(cleaned);
  }

  return Array.from(origins);
}

const nextConfig: NextConfig = {
  /* config options here */
  allowedDevOrigins: collectAllowedDevOrigins(),
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["mupdf", "sharp"],
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
