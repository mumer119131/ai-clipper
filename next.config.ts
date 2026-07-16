import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Remotion's bundler/renderer must run as plain node modules — bundling
  // them into the Next server build breaks their internal binaries.
  serverExternalPackages: ["@remotion/bundler", "@remotion/renderer"],
  // Allow reaching the dev server through a tunnel host (e.g. ngrok) so OAuth
  // callbacks that need an HTTPS URL work locally. Extend via TUNNEL_HOST.
  allowedDevOrigins: [
    ...(process.env.TUNNEL_HOST ? [process.env.TUNNEL_HOST] : []),
    "enactment-snippet-expletive.ngrok-free.dev",
  ],
  // The Python venv is invoked as an external process, not imported — keep it
  // out of Next's file tracing so its binaries don't bloat/break the build.
  outputFileTracingExcludes: {
    "*": ["./.venv/**", "./storage/**"],
  },
};

export default nextConfig;
