import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page depends on who is logged in, so pages render per request.
  // (Cache Components is left off to keep the permission checks simple to follow.)
  cacheComponents: false,
  // Keep the dev-only Next.js badge away from the sidebar's sign-out button.
  devIndicators: { position: "bottom-right" },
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
