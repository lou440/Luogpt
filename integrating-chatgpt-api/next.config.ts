import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/Luogpt",
  assetPrefix: "/Luogpt/",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
