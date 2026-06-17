import { Hono } from "hono"
import { db } from "../db/client.ts"
import { queueItems, spotifyAccounts } from "../db/schema.ts"
import { eq, and, asc, desc, inArray } from "drizzle-orm"
import { requireAuth } from "../lib/middleware.ts"
import { AddQueueItemBodySchema, ReorderQueueBodySchema } from "@jam/shared"
import { randomUUID } from "crypto"

const ACTIVE_STATUSES = ["queued", "enqueued_to_spotify", "playing"] as const
const TERMINAL_STATUSES = ["played", "skipped", "removed", "failed"] as const

export const queueRoutes = new Hono()

queueRoutes.use("*", requireAuth)

function parseArtistNames(raw: string): string[] {
  try {
    return JSON.parse(raw) as string[]
  } catch {
    return [raw]
  }
}

queueRoutes.get("/", (c) => {
  const account = c.get("account")
  const tenantId = account.tenantId

  const playing = db
    .select()
    .from(queueItems)
    .where(and(eq(queueItems.tenantId, tenantId), eq(queueItems.status, "playing")))
    .orderBy(desc(queueItems.updatedAt))
    .get()

  const queued = db
    .select()
    .from(queueItems)
    .where(
      and(
        eq(queueItems.tenantId, tenantId),
        inArray(queueItems.status, ["queued", "enqueued_to_spotify"])
      )
    )
    .orderBy(asc(queueItems.position))
    .all()

  const recentlyPlayed = db
    .select()
    .from(queueItems)
    .where(
      and(
        eq(queueItems.tenantId, tenantId),
        inArray(queueItems.status, ["played", "skipped"])
      )
    )
    .orderBy(desc(queueItems.playedAt))
    .limit(20)
    .all()

  // Get display names for addedBy
  const allAccountIds = [
    ...(playing ? [playing.addedByAccountId] : []),
    ...queued.map((q) => q.addedByAccountId),
    ...recentlyPlayed.map((r) => r.addedByAccountId),
  ]
  const uniqueIds = [...new Set(allAccountIds)]
  const accountMap = new Map<string, string>()

  if (uniqueIds.length > 0) {
    const accts = db
      .select({ id: spotifyAccounts.id, displayName: spotifyAccounts.displayName })
      .from(spotifyAccounts)
      .where(inArray(spotifyAccounts.id, uniqueIds))
      .all()
    for (const a of accts) accountMap.set(a.id, a.displayName)
  }

  const mapItem = (item: typeof queueItems.$inferSelect) => ({
    id: item.id,
    tenantId: item.tenantId,
    spotifyTrackUri: item.spotifyTrackUri,
    spotifyTrackId: item.spotifyTrackId,
    trackName: item.trackName,
    artistNames: parseArtistNames(item.artistNames),
    albumName: item.albumName,
    albumImageUrl: item.albumImageUrl,
    durationMs: item.durationMs,
    addedByAccountId: item.addedByAccountId,
    addedByDisplayName: accountMap.get(item.addedByAccountId) ?? "Unknown",
    position: item.position,
    status: item.status,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    playedAt: item.playedAt,
    failureReason: item.failureReason,
  })

  return c.json({
    playing: playing ? mapItem(playing) : null,
    queued: queued.map(mapItem),
    recentlyPlayed: recentlyPlayed.map(mapItem),
  })
})

queueRoutes.post("/", async (c) => {
  const account = c.get("account")
  const body = await c.req.json().catch(() => ({}))
  const parsed = AddQueueItemBodySchema.safeParse(body)

  if (!parsed.success) {
    return c.json({ error: "Invalid request body", details: parsed.error.issues }, 400)
  }

  // Find next position
  const lastItem = db
    .select({ position: queueItems.position })
    .from(queueItems)
    .where(
      and(
        eq(queueItems.tenantId, account.tenantId),
        inArray(queueItems.status, ["queued", "enqueued_to_spotify"])
      )
    )
    .orderBy(desc(queueItems.position))
    .get()

  const position = (lastItem?.position ?? 0) + 1000

  const now = new Date().toISOString()
  const id = randomUUID()

  db.insert(queueItems)
    .values({
      id,
      tenantId: account.tenantId,
      spotifyTrackUri: parsed.data.spotifyTrackUri,
      spotifyTrackId: parsed.data.spotifyTrackId,
      trackName: parsed.data.trackName,
      artistNames: JSON.stringify(parsed.data.artistNames),
      albumName: parsed.data.albumName,
      albumImageUrl: parsed.data.albumImageUrl ?? null,
      durationMs: parsed.data.durationMs,
      addedByAccountId: account.id,
      position,
      status: "queued",
      createdAt: now,
      updatedAt: now,
      playedAt: null,
      failureReason: null,
    })
    .run()

  const inserted = db.select().from(queueItems).where(eq(queueItems.id, id)).get()!

  return c.json(
    {
      id: inserted.id,
      tenantId: inserted.tenantId,
      spotifyTrackUri: inserted.spotifyTrackUri,
      spotifyTrackId: inserted.spotifyTrackId,
      trackName: inserted.trackName,
      artistNames: parseArtistNames(inserted.artistNames),
      albumName: inserted.albumName,
      albumImageUrl: inserted.albumImageUrl,
      durationMs: inserted.durationMs,
      addedByAccountId: inserted.addedByAccountId,
      position: inserted.position,
      status: inserted.status,
      createdAt: inserted.createdAt,
      updatedAt: inserted.updatedAt,
      playedAt: inserted.playedAt,
      failureReason: inserted.failureReason,
    },
    201
  )
})

queueRoutes.patch("/reorder", async (c) => {
  const account = c.get("account")
  const body = await c.req.json().catch(() => ({}))
  const parsed = ReorderQueueBodySchema.safeParse(body)

  if (!parsed.success) {
    return c.json({ error: "Invalid request body", details: parsed.error.issues }, 400)
  }

  const now = new Date().toISOString()
  for (const { id, position } of parsed.data.items) {
    // Verify item belongs to tenant
    const item = db
      .select()
      .from(queueItems)
      .where(and(eq(queueItems.id, id), eq(queueItems.tenantId, account.tenantId)))
      .get()
    if (!item) continue

    db.update(queueItems)
      .set({ position, updatedAt: now })
      .where(eq(queueItems.id, id))
      .run()
  }

  return c.json({ ok: true })
})

queueRoutes.delete("/:queueItemId", (c) => {
  const account = c.get("account")
  const id = c.req.param("queueItemId")

  const item = db
    .select()
    .from(queueItems)
    .where(and(eq(queueItems.id, id), eq(queueItems.tenantId, account.tenantId)))
    .get()

  if (!item) return c.json({ error: "Queue item not found" }, 404)

  if (!["queued", "enqueued_to_spotify"].includes(item.status)) {
    return c.json({ error: "Only queued items can be removed" }, 400)
  }

  db.update(queueItems)
    .set({ status: "removed", updatedAt: new Date().toISOString() })
    .where(eq(queueItems.id, id))
    .run()

  return c.json({ ok: true })
})

queueRoutes.post("/:queueItemId/skip", (c) => {
  const account = c.get("account")
  const id = c.req.param("queueItemId")

  const item = db
    .select()
    .from(queueItems)
    .where(and(eq(queueItems.id, id), eq(queueItems.tenantId, account.tenantId)))
    .get()

  if (!item) return c.json({ error: "Queue item not found" }, 404)

  if (!["queued", "enqueued_to_spotify", "playing"].includes(item.status)) {
    return c.json({ error: "Item cannot be skipped in its current state" }, 400)
  }

  const now = new Date().toISOString()
  db.update(queueItems)
    .set({ status: "skipped", updatedAt: now, playedAt: now })
    .where(eq(queueItems.id, id))
    .run()

  return c.json({ ok: true })
})
