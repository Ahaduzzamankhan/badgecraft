import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // Keep server bundles lean for serverless functions.
    optimizePackageImports: ["lucide-react"],
  },
};

export default nextConfig;
