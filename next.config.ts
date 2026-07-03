import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sta HMR toe vanaf de cloudflared-tunnel (test op telefoon).
  allowedDevOrigins: ["*.trycloudflare.com"],
};

export default nextConfig;
