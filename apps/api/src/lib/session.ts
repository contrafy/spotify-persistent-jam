import { db } from "../db/client.ts"
import { sessions, spotifyAccounts } from "../db/schema.ts"
import { eq, and, gt } from "drizzle-orm"
import { randomBytes } from "crypto"
import { config } from "../config.ts"
import type { Context } from "hono"
import { getCookie, setCookie, deleteCookie } from "hono/cookie"

const SESSION_COOKIE = "jam_session"
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

export function createSession(accountId: string): string {
  const id = randomBytes(32).toString("hex")
  const now = new Date()
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS)

  db.insert(sessions)
    .values({
      id,
      accountId,
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    })
    .run()

  return id
}

export function setSessionCookie(c: Context, sessionId: string) {
  setCookie(c, SESSION_COOKIE, sessionId, {
    httpOnly: true,
    secure: config.appBaseUrl.startsWith("https://"),
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  })
}

export function clearSessionCookie(c: Context) {
  deleteCookie(c, SESSION_COOKIE, { path: "/" })
}

export function getSessionId(c: Context): string | undefined {
  return getCookie(c, SESSION_COOKIE)
}

export type SessionAccount = typeof spotifyAccounts.$inferSelect

export function resolveSession(sessionId: string): SessionAccount | null {
  const now = new Date().toISOString()

  const row = db
    .select({ account: spotifyAccounts })
    .from(sessions)
    .innerJoin(spotifyAccounts, eq(sessions.accountId, spotifyAccounts.id))
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, now)))
    .get()

  return row?.account ?? null
}

export function deleteSession(sessionId: string) {
  db.delete(sessions).where(eq(sessions.id, sessionId)).run()
}

export function pruneExpiredSessions() {
  const now = new Date().toISOString()
  db.delete(sessions).where(
    and(
      // expires_at < now
      gt(now, sessions.expiresAt)
    )
  ).run()
}
