import { defineConfig, env } from "prisma/config";

// Prisma 6 CLI config. Declaring a config file disables Prisma's implicit .env
// loading, so load it here (dotenv is a transitive dependency of the Prisma CLI,
// not an app dependency). The app runtime itself still loads .env via Next.js.
import "dotenv/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
