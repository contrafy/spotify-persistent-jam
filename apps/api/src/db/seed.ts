import { db } from "./client.ts"
import { tenants } from "./schema.ts"
import { config } from "../config.ts"
import { randomUUID } from "crypto"

export async function seed() {
  const existing = db.select().from(tenants).all()
  if (existing.length > 0) {
    return
  }

  const now = new Date().toISOString()
  const tenantId = randomUUID()

  db.insert(tenants).values({
    id: tenantId,
    name: config.defaultTenantName,
    createdAt: now,
    updatedAt: now,
    activeHostAccountId: null,
    desiredPlaybackEnabled: false,
    preferredDeviceId: null,
    preferredDeviceName: null,
    queuePolicy: "anyone_can_add",
  }).run()

  console.log(`[seed] Created default tenant: "${config.defaultTenantName}" (${tenantId})`)
}

// Allow running directly: bun run src/db/seed.ts
if (import.meta.main) {
  seed().catch(console.error)
}
