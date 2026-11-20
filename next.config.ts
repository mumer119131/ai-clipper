import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Windows package is type-checked before it is distributed.
  typescript: { ignoreBuildErrors: process.env.AI_CLIPPER_WINDOWS_PACKAGE_BUILD === "1" },
  // Remotion's bundler/renderer must run as plain node modules — bundling
  // them into the Next server build breaks their internal binaries.
  // ws must also stay native: bundling its optional bufferutil dependency can
  // replace the missing addon with a stub and break Discord Identify frames.
  serverExternalPackages: ["@remotion/bundler", "@remotion/renderer", "kokoro-js", "ws"],
  // Allow reaching the dev server through a tunnel host (e.g. ngrok) so OAuth
  // callbacks that need an HTTPS URL work locally. Set TUNNEL_HOST to the
  // tunnel's hostname (no scheme), e.g. TUNNEL_HOST=abc-123.ngrok-free.dev
  allowedDevOrigins: process.env.TUNNEL_HOST ? [process.env.TUNNEL_HOST] : [],
  // The Python venv is invoked as an external process, not imported — keep it
  // out of Next's file tracing so its binaries don't bloat/break the build.
  outputFileTracingExcludes: {
    "*": ["./.venv/**", "./storage/**"],
  },
};

export default nextConfig;
