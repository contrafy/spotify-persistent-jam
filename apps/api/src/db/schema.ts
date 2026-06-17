import {
  sqliteTable,
  text,
  integer,
  real,
} from "drizzle-orm/sqlite-core"

// ─── Tenants ────────────────────────────────────────────────────────────────

export const tenants = sqliteTable("tenants", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  activeHostAccountId: text("active_host_account_id"),
  desiredPlaybackEnabled: integer("desired_playback_enabled", {
    mode: "boolean",
  })
    .notNull()
    .default(false),
  preferredDeviceId: text("preferred_device_id"),
  preferredDeviceName: text("preferred_device_name"),
  queuePolicy: text("queue_policy").notNull().default("anyone_can_add"),
})

// ─── Spotify Accounts ────────────────────────────────────────────────────────

export const spotifyAccounts = sqliteTable("spotify_accounts", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.id),
  spotifyUserId: text("spotify_user_id").notNull().unique(),
  displayName: text("display_name").notNull(),
  email: text("email").notNull(),
  imageUrl: text("image_url"),
  accessTokenEncrypted: text("access_token_encrypted").notNull(),
  refreshTokenEncrypted: text("refresh_token_encrypted").notNull(),
  tokenExpiresAt: text("token_expires_at").notNull(),
  isPremiumKnown: integer("is_premium_known", { mode: "boolean" })
    .notNull()
    .default(false),
  isHostEligible: integer("is_host_eligible", { mode: "boolean" })
    .notNull()
    .default(true),
  hostPriority: integer("host_priority").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  lastSeenAt: text("last_seen_at").notNull(),
})

// ─── Queue Items ─────────────────────────────────────────────────────────────

export const queueItems = sqliteTable("queue_items", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.id),
  spotifyTrackUri: text("spotify_track_uri").notNull(),
  spotifyTrackId: text("spotify_track_id").notNull(),
  trackName: text("track_name").notNull(),
  artistNames: text("artist_names").notNull(), // JSON array stored as text
  albumName: text("album_name").notNull(),
  albumImageUrl: text("album_image_url"),
  durationMs: integer("duration_ms").notNull(),
  addedByAccountId: text("added_by_account_id")
    .notNull()
    .references(() => spotifyAccounts.id),
  position: real("position").notNull(),
  status: text("status").notNull().default("queued"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  playedAt: text("played_at"),
  failureReason: text("failure_reason"),
})

// ─── Playback State Snapshots ─────────────────────────────────────────────────

export const playbackSnapshots = sqliteTable("playback_snapshots", {
  id: text("id").primaryKey(),
  tenantId: text("tenant_id")
    .notNull()
    .references(() => tenants.id),
  hostAccountId: text("host_account_id"),
  deviceId: text("device_id"),
  deviceName: text("device_name"),
  isPlaying: integer("is_playing", { mode: "boolean" }).notNull().default(false),
  currentTrackUri: text("current_track_uri"),
  currentTrackName: text("current_track_name"),
  currentTrackArtists: text("current_track_artists"), // JSON
  currentTrackAlbumImageUrl: text("current_track_album_image_url"),
  progressMs: integer("progress_ms"),
  durationMs: integer("duration_ms"),
  observedAt: text("observed_at").notNull(),
})

// ─── Sessions ─────────────────────────────────────────────────────────────────

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  accountId: text("account_id")
    .notNull()
    .references(() => spotifyAccounts.id),
  createdAt: text("created_at").notNull(),
  expiresAt: text("expires_at").notNull(),
})
