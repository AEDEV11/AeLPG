import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

dotenv.config({ path: "../../.env" });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url:
      process.env.DIRECT_DATABASE_URL ??
      process.env.DATABASE_URL ??
      "postgresql://aelpg:aelpg_local_dev_only@localhost:5432/aelpg?schema=public",
  },
});
