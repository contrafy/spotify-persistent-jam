import { Hono } from "hono"
import { db } from "../db/client.ts"
import { tenants, spotifyAccounts } from "../db/schema.ts"
import { eq } from "drizzle-orm"
import { requireAuth } from "../lib/middleware.ts"
import { spotifyClientForAccount } from "../lib/spotify.ts"

export const searchRoutes = new Hono()

searchRoutes.use("*", requireAuth)

searchRoutes.get("/tracks", async (c) => {
  const q = c.req.query("q")?.trim()
  if (!q) return c.json({ error: "Missing query parameter: q" }, 400)

  const account = c.get("account")

  // Prefer logged-in user's token; fall back to host account
  let searchAccount = account
  const tenant = db.select().from(tenants).where(eq(tenants.id, account.tenantId)).get()

  if (!searchAccount.accessTokenEncrypted && tenant?.activeHostAccountId) {
    const hostAccount = db
      .select()
      .from(spotifyAccounts)
      .where(eq(spotifyAccounts.id, tenant.activeHostAccountId))
      .get()
    if (hostAccount) searchAccount = hostAccount
  }

  try {
    const client = spotifyClientForAccount(searchAccount)
    const results = await client.searchTracks(q)

    const tracks = results.tracks.items.map((track) => ({
      id: track.id,
      uri: track.uri,
      name: track.name,
      artists: track.artists.map((a) => a.name),
      album: track.album.name,
      albumImageUrl: track.album.images?.[0]?.url,
      durationMs: track.duration_ms,
    }))

    return c.json({ tracks })
  } catch (e) {
    console.error("[search] Failed:", e)
    return c.json({ error: "Search failed" }, 502)
  }
})
