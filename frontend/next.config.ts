import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // El paquete de contratos se publica como TypeScript sin compilar.
  transpilePackages: ["@deskathon/contracts"],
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
