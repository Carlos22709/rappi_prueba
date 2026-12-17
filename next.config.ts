import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Los CSV se leen con fs en tiempo de ejecución: se incluyen explícitamente
  // en el bundle de servidor para que estén disponibles en Vercel.
  outputFileTracingIncludes: {
    "/*": ["./data/raw/**/*.csv"],
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
