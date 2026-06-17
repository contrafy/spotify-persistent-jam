import { Hono } from "hono"
import { db } from "../db/client.ts"
import { tenants, spotifyAccounts } from "../db/schema.ts"
import { eq } from "drizzle-orm"
import { requireAuth } from "../lib/middleware.ts"
import { spotifyClientForAccount } from "../lib/spotify.ts"
import { SelectDeviceBodySchema } from "@jam/shared"

export const deviceRoutes = new Hono()

deviceRoutes.use("*", requireAuth)

deviceRoutes.get("/", async (c) => {
  const account = c.get("account")
  const tenant = db.select().from(tenants).where(eq(tenants.id, account.tenantId)).get()
  if (!tenant) return c.json({ error: "Tenant not found" }, 404)

  const hostAccountId = tenant.activeHostAccountId ?? account.id
  const hostAccount = db
    .select()
    .from(spotifyAccounts)
    .where(eq(spotifyAccounts.id, hostAccountId))
    .get()

  if (!hostAccount) return c.json({ error: "No host account found" }, 404)

  try {
    const client = spotifyClientForAccount(hostAccount)
    const { devices } = await client.getAvailableDevices()
    return c.json(
      devices.map((d) => ({
        id: d.id,
        name: d.name,
        type: d.type,
        isActive: d.is_active,
        isRestricted: d.is_restricted,
        volumePercent: d.volume_percent,
      }))
    )
  } catch (e) {
    console.error("[devices] Failed to fetch devices:", e)
    return c.json({ error: "Failed to fetch devices from Spotify" }, 502)
  }
})

deviceRoutes.post("/select", async (c) => {
  const account = c.get("account")
  const body = await c.req.json().catch(() => ({}))
  const parsed = SelectDeviceBodySchema.safeParse(body)

  if (!parsed.success) {
    return c.json({ error: "Invalid request body", details: parsed.error.issues }, 400)
  }

  const now = new Date().toISOString()
  db.update(tenants)
    .set({
      preferredDeviceId: parsed.data.deviceId,
      preferredDeviceName: parsed.data.deviceName,
      updatedAt: now,
    })
    .where(eq(tenants.id, account.tenantId))
    .run()

  return c.json({ ok: true, deviceId: parsed.data.deviceId, deviceName: parsed.data.deviceName })
})
