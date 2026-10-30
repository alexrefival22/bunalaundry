import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  // `.next` lives in a OneDrive-synced folder here; syncing locks the output
  // files mid-build (EBUSY / EINVAL readlink). Build outside the synced tree via
  // BUNA_NEXT_DIST_DIR (see README "Build di luar OneDrive"); fall back to
  // `.next` when the variable is not set.
  distDir: process.env.BUNA_NEXT_DIST_DIR || ".next",
  experimental: {
      cpus: 1,
  workerThreads: false,
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
