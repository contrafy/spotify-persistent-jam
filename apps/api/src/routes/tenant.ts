import { Hono } from "hono"
import { db } from "../db/client.ts"
import { tenants, spotifyAccounts } from "../db/schema.ts"
import { eq } from "drizzle-orm"
import { requireAuth } from "../lib/middleware.ts"
import { PatchTenantBodySchema, PatchAccountBodySchema } from "@jam/shared"

export const tenantRoutes = new Hono()

tenantRoutes.use("*", requireAuth)

tenantRoutes.get("/", (c) => {
  const account = c.get("account")
  const tenant = db
    .select()
    .from(tenants)
    .where(eq(tenants.id, account.tenantId))
    .get()

  if (!tenant) return c.json({ error: "Tenant not found" }, 404)

  return c.json({
    id: tenant.id,
    name: tenant.name,
    createdAt: tenant.createdAt,
    updatedAt: tenant.updatedAt,
    activeHostAccountId: tenant.activeHostAccountId,
    desiredPlaybackEnabled: tenant.desiredPlaybackEnabled,
    preferredDeviceId: tenant.preferredDeviceId,
    preferredDeviceName: tenant.preferredDeviceName,
    queuePolicy: tenant.queuePolicy,
  })
})

tenantRoutes.patch("/", async (c) => {
  const account = c.get("account")
  const body = await c.req.json().catch(() => ({}))
  const parsed = PatchTenantBodySchema.safeParse(body)

  if (!parsed.success) {
    return c.json({ error: "Invalid request body", details: parsed.error.issues }, 400)
  }

  const now = new Date().toISOString()
  const updates: Partial<typeof tenants.$inferInsert> = { updatedAt: now }

  if (parsed.data.name !== undefined) updates.name = parsed.data.name
  if (parsed.data.activeHostAccountId !== undefined)
    updates.activeHostAccountId = parsed.data.activeHostAccountId
  if (parsed.data.desiredPlaybackEnabled !== undefined)
    updates.desiredPlaybackEnabled = parsed.data.desiredPlaybackEnabled
  if (parsed.data.preferredDeviceId !== undefined)
    updates.preferredDeviceId = parsed.data.preferredDeviceId
  if (parsed.data.preferredDeviceName !== undefined)
    updates.preferredDeviceName = parsed.data.preferredDeviceName
  if (parsed.data.queuePolicy !== undefined)
    updates.queuePolicy = parsed.data.queuePolicy

  db.update(tenants)
    .set(updates)
    .where(eq(tenants.id, account.tenantId))
    .run()

  const updated = db.select().from(tenants).where(eq(tenants.id, account.tenantId)).get()!

  return c.json({
    id: updated.id,
    name: updated.name,
    createdAt: updated.createdAt,
    updatedAt: updated.updatedAt,
    activeHostAccountId: updated.activeHostAccountId,
    desiredPlaybackEnabled: updated.desiredPlaybackEnabled,
    preferredDeviceId: updated.preferredDeviceId,
    preferredDeviceName: updated.preferredDeviceName,
    queuePolicy: updated.queuePolicy,
  })
})

tenantRoutes.get("/accounts", (c) => {
  const account = c.get("account")
  const accounts = db
    .select()
    .from(spotifyAccounts)
    .where(eq(spotifyAccounts.tenantId, account.tenantId))
    .all()

  return c.json(
    accounts.map((a) => ({
      id: a.id,
      tenantId: a.tenantId,
      spotifyUserId: a.spotifyUserId,
      displayName: a.displayName,
      email: a.email,
      imageUrl: a.imageUrl,
      isPremiumKnown: a.isPremiumKnown,
      isHostEligible: a.isHostEligible,
      hostPriority: a.hostPriority,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      lastSeenAt: a.lastSeenAt,
    }))
  )
})

tenantRoutes.patch("/accounts/:accountId", async (c) => {
  const actingAccount = c.get("account")
  const targetAccountId = c.req.param("accountId")

  const targetAccount = db
    .select()
    .from(spotifyAccounts)
    .where(eq(spotifyAccounts.id, targetAccountId))
    .get()

  if (!targetAccount || targetAccount.tenantId !== actingAccount.tenantId) {
    return c.json({ error: "Account not found in your tenant" }, 404)
  }

  const body = await c.req.json().catch(() => ({}))
  const parsed = PatchAccountBodySchema.safeParse(body)

  if (!parsed.success) {
    return c.json({ error: "Invalid request body", details: parsed.error.issues }, 400)
  }

  const now = new Date().toISOString()
  const updates: Partial<typeof spotifyAccounts.$inferInsert> = { updatedAt: now }

  if (parsed.data.isHostEligible !== undefined)
    updates.isHostEligible = parsed.data.isHostEligible
  if (parsed.data.hostPriority !== undefined)
    updates.hostPriority = parsed.data.hostPriority

  db.update(spotifyAccounts)
    .set(updates)
    .where(eq(spotifyAccounts.id, targetAccountId))
    .run()

  const updated = db.select().from(spotifyAccounts).where(eq(spotifyAccounts.id, targetAccountId)).get()!

  return c.json({
    id: updated.id,
    tenantId: updated.tenantId,
    spotifyUserId: updated.spotifyUserId,
    displayName: updated.displayName,
    email: updated.email,
    imageUrl: updated.imageUrl,
    isPremiumKnown: updated.isPremiumKnown,
    isHostEligible: updated.isHostEligible,
    hostPriority: updated.hostPriority,
    lastSeenAt: updated.lastSeenAt,
  })
})
