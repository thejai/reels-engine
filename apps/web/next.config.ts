import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@reels/db", "@reels/ai"],
  serverExternalPackages: ["pg"],
  allowedDevOrigins: ["*.trycloudflare.com"],
};
export default nextConfig;
