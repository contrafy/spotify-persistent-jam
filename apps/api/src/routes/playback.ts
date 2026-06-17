import { Hono } from "hono"
import { db } from "../db/client.ts"
import { tenants, spotifyAccounts, playbackSnapshots } from "../db/schema.ts"
import { eq, desc } from "drizzle-orm"
import { requireAuth } from "../lib/middleware.ts"
import { spotifyClientForAccount, SpotifyApiError } from "../lib/spotify.ts"
import { reconcileTenant } from "../lib/reconciler.ts"

export const playbackRoutes = new Hono()

playbackRoutes.use("*", requireAuth)

function getHostClient(tenantId: string, fallbackAccountId: string) {
  const tenant = db.select().from(tenants).where(eq(tenants.id, tenantId)).get()
  if (!tenant) return null

  const hostAccountId = tenant.activeHostAccountId ?? fallbackAccountId
  const hostAccount = db
    .select()
    .from(spotifyAccounts)
    .where(eq(spotifyAccounts.id, hostAccountId))
    .get()

  if (!hostAccount) return null
  return { client: spotifyClientForAccount(hostAccount), tenant }
}

playbackRoutes.get("/", (c) => {
  const account = c.get("account")
  const snapshot = db
    .select()
    .from(playbackSnapshots)
    .where(eq(playbackSnapshots.tenantId, account.tenantId))
    .orderBy(desc(playbackSnapshots.observedAt))
    .get()

  if (!snapshot) {
    return c.json({
      id: null,
      tenantId: account.tenantId,
      hostAccountId: null,
      deviceId: null,
      deviceName: null,
      isPlaying: false,
      currentTrackUri: null,
      currentTrackName: null,
      currentTrackArtists: null,
      currentTrackAlbumImageUrl: null,
      progressMs: null,
      durationMs: null,
      observedAt: null,
    })
  }

  return c.json({
    id: snapshot.id,
    tenantId: snapshot.tenantId,
    hostAccountId: snapshot.hostAccountId,
    deviceId: snapshot.deviceId,
    deviceName: snapshot.deviceName,
    isPlaying: snapshot.isPlaying,
    currentTrackUri: snapshot.currentTrackUri,
    currentTrackName: snapshot.currentTrackName,
    currentTrackArtists: snapshot.currentTrackArtists
      ? JSON.parse(snapshot.currentTrackArtists)
      : null,
    currentTrackAlbumImageUrl: snapshot.currentTrackAlbumImageUrl,
    progressMs: snapshot.progressMs,
    durationMs: snapshot.durationMs,
    observedAt: snapshot.observedAt,
  })
})

playbackRoutes.post("/start", async (c) => {
  const account = c.get("account")
  const result = getHostClient(account.tenantId, account.id)
  if (!result) return c.json({ error: "No host account configured" }, 400)

  const { client, tenant } = result
  const now = new Date().toISOString()

  // Set desired enabled
  db.update(tenants)
    .set({ desiredPlaybackEnabled: true, updatedAt: now })
    .where(eq(tenants.id, account.tenantId))
    .run()

  try {
    await client.startPlayback(tenant.preferredDeviceId ?? undefined)
    return c.json({ ok: true })
  } catch (e) {
    if (e instanceof SpotifyApiError) {
      if (e.status === 403) return c.json({ error: "Spotify Premium required for playback control" }, 403)
      if (e.status === 404) return c.json({ error: "No active Spotify device" }, 404)
    }
    console.error("[playback/start]", e)
    return c.json({ error: "Failed to start playback" }, 502)
  }
})

playbackRoutes.post("/pause", async (c) => {
  const account = c.get("account")
  const result = getHostClient(account.tenantId, account.id)
  if (!result) return c.json({ error: "No host account configured" }, 400)

  const { client, tenant } = result
  const now = new Date().toISOString()

  db.update(tenants)
    .set({ desiredPlaybackEnabled: false, updatedAt: now })
    .where(eq(tenants.id, account.tenantId))
    .run()

  try {
    await client.pausePlayback(tenant.preferredDeviceId ?? undefined)
    return c.json({ ok: true })
  } catch (e) {
    if (e instanceof SpotifyApiError) {
      if (e.status === 403) return c.json({ error: "Spotify Premium required" }, 403)
      if (e.status === 404) return c.json({ error: "No active Spotify device" }, 404)
    }
    console.error("[playback/pause]", e)
    return c.json({ error: "Failed to pause playback" }, 502)
  }
})

playbackRoutes.post("/skip", async (c) => {
  const account = c.get("account")
  const result = getHostClient(account.tenantId, account.id)
  if (!result) return c.json({ error: "No host account configured" }, 400)

  const { client, tenant } = result

  try {
    await client.skipToNext(tenant.preferredDeviceId ?? undefined)
    return c.json({ ok: true })
  } catch (e) {
    if (e instanceof SpotifyApiError) {
      if (e.status === 403) return c.json({ error: "Spotify Premium required" }, 403)
      if (e.status === 404) return c.json({ error: "No active Spotify device" }, 404)
    }
    console.error("[playback/skip]", e)
    return c.json({ error: "Failed to skip track" }, 502)
  }
})

playbackRoutes.post("/reconcile", async (c) => {
  const account = c.get("account")
  try {
    await reconcileTenant(account.tenantId)
    return c.json({ ok: true })
  } catch (e) {
    console.error("[playback/reconcile]", e)
    return c.json({ error: "Reconciler failed" }, 500)
  }
})
