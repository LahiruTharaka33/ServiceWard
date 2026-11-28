import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations need a direct (non-pooled) connection on hosts like Neon.
    // Falls back to DATABASE_URL when no separate direct URL is set (e.g. local dev).
    // Read leniently so `prisma generate` (run on `npm install`, e.g. on Vercel)
    // works even when no database variables are set; commands that actually
    // connect will fail with a clear message instead.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});
