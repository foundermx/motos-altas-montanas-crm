import { config as loadDotenv } from "dotenv";
import { defineConfig } from "drizzle-kit";

// drizzle-kit does not load .env.local by itself (only Next.js does).
loadDotenv({ path: ".env.local" });
loadDotenv();

const url = process.env.DATABASE_URL_MIGRATIONS || process.env.DATABASE_URL;
if (!url) {
  throw new Error("DATABASE_URL (or DATABASE_URL_MIGRATIONS) is required for drizzle-kit");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle/migrations",
  casing: "snake_case",
  strict: true,
  verbose: true,
  dbCredentials: { url },
});
