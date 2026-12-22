import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;

  return {
    distDir: isDev ? ".next-dev" : ".next",
    outputFileTracingIncludes: {
      "/*": ["./prisma/template.db", "./node_modules/.prisma/client/**/*"],
      "/**": ["./prisma/template.db", "./node_modules/.prisma/client/**/*"],
    },
    images: {
      unoptimized: true,
    },
    ...(process.env.TURBOPACK
      ? {}
      : {
          webpack: (config, { dev }) => {
            if (dev) {
              // Prevent Windows PackFileCacheStrategy ENOENT (.pack.gz) errors in next dev
              config.cache = {
                type: "memory",
              };
            }
            return config;
          },
        }),
  };
}
