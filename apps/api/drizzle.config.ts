import { defineConfig } from "drizzle-kit"

const dbPath = (process.env.DATABASE_URL ?? "file:./data/app.db").replace("file:", "")

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "sqlite",
  dbCredentials: {
    url: dbPath,
  },
  verbose: true,
  strict: true,
})
