import type { NextConfig } from "next";

const basePath = "/ivr-ssml";

const nextConfig: NextConfig = {
  // Mounted as a Vercel Service under this subpath on demos.speechify.ai.
  // Standalone (`pnpm dev`) also serves under this prefix.
  basePath,
};

export default nextConfig;
