import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Remotion's bundler/renderer must run as plain node modules — bundling
  // them into the Next server build breaks their internal binaries.
  serverExternalPackages: ["@remotion/bundler", "@remotion/renderer"],
  // The Python venv is invoked as an external process, not imported — keep it
  // out of Next's file tracing so its binaries don't bloat/break the build.
  outputFileTracingExcludes: {
    "*": ["./.venv/**", "./storage/**"],
  },
};

export default nextConfig;
