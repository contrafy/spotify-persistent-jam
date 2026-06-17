import type { Context, MiddlewareHandler, Next } from "hono"
import { getSessionId, resolveSession } from "./session.ts"
import type { SessionAccount } from "./session.ts"

declare module "hono" {
  interface ContextVariableMap {
    account: SessionAccount
  }
}

export const requireAuth: MiddlewareHandler = async (c: Context, next: Next) => {
  const sessionId = getSessionId(c)
  if (!sessionId) {
    return c.json({ error: "Unauthorized" }, 401)
  }

  const account = resolveSession(sessionId)
  if (!account) {
    return c.json({ error: "Session expired or invalid" }, 401)
  }

  // Refresh last_seen_at
  const { db } = await import("../db/client.ts")
  const { spotifyAccounts } = await import("../db/schema.ts")
  const { eq } = await import("drizzle-orm")
  db.update(spotifyAccounts)
    .set({ lastSeenAt: new Date().toISOString() })
    .where(eq(spotifyAccounts.id, account.id))
    .run()

  c.set("account", account)
  await next()
}
