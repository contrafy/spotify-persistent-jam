import { Database } from "bun:sqlite"
import { drizzle } from "drizzle-orm/bun-sqlite"
import * as schema from "./schema.ts"
import { config } from "../config.ts"
import { mkdirSync } from "fs"
import { dirname } from "path"

const dbPath = config.databaseUrl.replace("file:", "")

// Ensure data directory exists
try {
  mkdirSync(dirname(dbPath), { recursive: true })
} catch {
  // directory already exists
}

const sqlite = new Database(dbPath, { create: true })

// Enable WAL mode for better concurrent read performance
sqlite.exec("PRAGMA journal_mode = WAL")
sqlite.exec("PRAGMA foreign_keys = ON")

export const db = drizzle(sqlite, { schema })
export type DB = typeof db
