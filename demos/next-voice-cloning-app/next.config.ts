import type { NextConfig } from "next";

const basePath = "/next-voice-cloning-app";

const nextConfig: NextConfig = {
  // Mounted as a Vercel Service under this subpath on demos.speechify.ai.
  // Standalone (`npm run dev`) also serves under this prefix.
  basePath,
};

export default nextConfig;
