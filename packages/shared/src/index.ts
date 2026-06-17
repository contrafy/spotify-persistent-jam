import { z } from "zod"

// ─── Tenant ────────────────────────────────────────────────────────────────

export const QueuePolicySchema = z.enum(["anyone_can_add", "host_only"])
export type QueuePolicy = z.infer<typeof QueuePolicySchema>

export const TenantSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  activeHostAccountId: z.string().nullable(),
  desiredPlaybackEnabled: z.boolean(),
  preferredDeviceId: z.string().nullable(),
  preferredDeviceName: z.string().nullable(),
  queuePolicy: QueuePolicySchema,
})
export type Tenant = z.infer<typeof TenantSchema>

// ─── Account ───────────────────────────────────────────────────────────────

export const AccountSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  spotifyUserId: z.string(),
  displayName: z.string(),
  email: z.string(),
  imageUrl: z.string().nullable(),
  isPremiumKnown: z.boolean(),
  isHostEligible: z.boolean(),
  hostPriority: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastSeenAt: z.string(),
})
export type Account = z.infer<typeof AccountSchema>

// ─── Queue Item ────────────────────────────────────────────────────────────

export const QueueItemStatusSchema = z.enum([
  "queued",
  "enqueued_to_spotify",
  "playing",
  "played",
  "skipped",
  "removed",
  "failed",
])
export type QueueItemStatus = z.infer<typeof QueueItemStatusSchema>

export const QueueItemSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  spotifyTrackUri: z.string(),
  spotifyTrackId: z.string(),
  trackName: z.string(),
  artistNames: z.array(z.string()),
  albumName: z.string(),
  albumImageUrl: z.string().nullable(),
  durationMs: z.number(),
  addedByAccountId: z.string(),
  addedByDisplayName: z.string().optional(),
  position: z.number(),
  status: QueueItemStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  playedAt: z.string().nullable(),
  failureReason: z.string().nullable(),
})
export type QueueItem = z.infer<typeof QueueItemSchema>

// ─── Track Search ──────────────────────────────────────────────────────────

export const TrackSearchResultSchema = z.object({
  id: z.string(),
  uri: z.string(),
  name: z.string(),
  artists: z.array(z.string()),
  album: z.string(),
  albumImageUrl: z.string().optional(),
  durationMs: z.number(),
})
export type TrackSearchResult = z.infer<typeof TrackSearchResultSchema>

// ─── Device ────────────────────────────────────────────────────────────────

export const DeviceSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  isActive: z.boolean(),
  isRestricted: z.boolean(),
  volumePercent: z.number().nullable(),
})
export type Device = z.infer<typeof DeviceSchema>

// ─── Playback State ────────────────────────────────────────────────────────

export const PlaybackStateSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  hostAccountId: z.string().nullable(),
  deviceId: z.string().nullable(),
  deviceName: z.string().nullable(),
  isPlaying: z.boolean(),
  currentTrackUri: z.string().nullable(),
  currentTrackName: z.string().nullable(),
  currentTrackArtists: z.array(z.string()).nullable(),
  currentTrackAlbumImageUrl: z.string().nullable(),
  progressMs: z.number().nullable(),
  durationMs: z.number().nullable(),
  observedAt: z.string(),
})
export type PlaybackState = z.infer<typeof PlaybackStateSchema>

// ─── API Request/Response helpers ─────────────────────────────────────────

export const AddQueueItemBodySchema = z.object({
  spotifyTrackUri: z.string().min(1),
  spotifyTrackId: z.string().min(1),
  trackName: z.string().min(1),
  artistNames: z.array(z.string()),
  albumName: z.string(),
  albumImageUrl: z.string().optional(),
  durationMs: z.number().int().positive(),
})
export type AddQueueItemBody = z.infer<typeof AddQueueItemBodySchema>

export const ReorderQueueBodySchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      position: z.number().int().nonnegative(),
    })
  ),
})
export type ReorderQueueBody = z.infer<typeof ReorderQueueBodySchema>

export const PatchTenantBodySchema = z.object({
  name: z.string().min(1).optional(),
  activeHostAccountId: z.string().nullable().optional(),
  desiredPlaybackEnabled: z.boolean().optional(),
  preferredDeviceId: z.string().nullable().optional(),
  preferredDeviceName: z.string().nullable().optional(),
  queuePolicy: QueuePolicySchema.optional(),
})
export type PatchTenantBody = z.infer<typeof PatchTenantBodySchema>

export const PatchAccountBodySchema = z.object({
  isHostEligible: z.boolean().optional(),
  hostPriority: z.number().int().min(0).optional(),
})
export type PatchAccountBody = z.infer<typeof PatchAccountBodySchema>

export const SelectDeviceBodySchema = z.object({
  deviceId: z.string().min(1),
  deviceName: z.string().min(1),
})
export type SelectDeviceBody = z.infer<typeof SelectDeviceBodySchema>

// ─── Queue API response ────────────────────────────────────────────────────

export const QueueResponseSchema = z.object({
  playing: QueueItemSchema.nullable(),
  queued: z.array(QueueItemSchema),
  recentlyPlayed: z.array(QueueItemSchema),
})
export type QueueResponse = z.infer<typeof QueueResponseSchema>

// ─── Error response ────────────────────────────────────────────────────────

export const ApiErrorSchema = z.object({
  error: z.string(),
  details: z.unknown().optional(),
})
export type ApiError = z.infer<typeof ApiErrorSchema>
