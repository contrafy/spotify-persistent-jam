import { Database } from "bun:sqlite"
import { config } from "../config.ts"
import { mkdirSync } from "fs"
import { dirname } from "path"

export function runMigrations() {
  const dbPath = config.databaseUrl.replace("file:", "")

  try {
    mkdirSync(dirname(dbPath), { recursive: true })
  } catch {
    // exists
  }

  const sqlite = new Database(dbPath, { create: true })
  sqlite.exec("PRAGMA journal_mode = WAL")
  sqlite.exec("PRAGMA foreign_keys = ON")

  const statements = [
    `CREATE TABLE IF NOT EXISTS tenants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      active_host_account_id TEXT,
      desired_playback_enabled INTEGER NOT NULL DEFAULT 0,
      preferred_device_id TEXT,
      preferred_device_name TEXT,
      queue_policy TEXT NOT NULL DEFAULT 'anyone_can_add'
    )`,
    `CREATE TABLE IF NOT EXISTS spotify_accounts (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id),
      spotify_user_id TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      email TEXT NOT NULL,
      image_url TEXT,
      access_token_encrypted TEXT NOT NULL,
      refresh_token_encrypted TEXT NOT NULL,
      token_expires_at TEXT NOT NULL,
      is_premium_known INTEGER NOT NULL DEFAULT 0,
      is_host_eligible INTEGER NOT NULL DEFAULT 1,
      host_priority INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS queue_items (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id),
      spotify_track_uri TEXT NOT NULL,
      spotify_track_id TEXT NOT NULL,
      track_name TEXT NOT NULL,
      artist_names TEXT NOT NULL,
      album_name TEXT NOT NULL,
      album_image_url TEXT,
      duration_ms INTEGER NOT NULL,
      added_by_account_id TEXT NOT NULL REFERENCES spotify_accounts(id),
      position REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'queued',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      played_at TEXT,
      failure_reason TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS playback_snapshots (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id),
      host_account_id TEXT,
      device_id TEXT,
      device_name TEXT,
      is_playing INTEGER NOT NULL DEFAULT 0,
      current_track_uri TEXT,
      current_track_name TEXT,
      current_track_artists TEXT,
      current_track_album_image_url TEXT,
      progress_ms INTEGER,
      duration_ms INTEGER,
      observed_at TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES spotify_accounts(id),
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_queue_items_tenant_status ON queue_items(tenant_id, status)`,
    `CREATE INDEX IF NOT EXISTS idx_queue_items_tenant_position ON queue_items(tenant_id, position)`,
    `CREATE INDEX IF NOT EXISTS idx_playback_snapshots_tenant ON playback_snapshots(tenant_id, observed_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_sessions_account ON sessions(account_id)`,
  ]

  for (const stmt of statements) {
    sqlite.exec(stmt)
  }

  sqlite.close()
  console.log("[migrate] Database schema ready")
}

// Allow running directly: bun run src/db/migrate.ts
if (import.meta.main) {
  runMigrations()
}
