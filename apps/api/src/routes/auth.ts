import { Hono } from "hono"
import { config } from "../config.ts"
import { db } from "../db/client.ts"
import { spotifyAccounts, tenants } from "../db/schema.ts"
import { eq } from "drizzle-orm"
import { randomUUID, randomBytes } from "crypto"
import { encrypt } from "../lib/crypto.ts"
import { createSession, setSessionCookie, clearSessionCookie, getSessionId, deleteSession } from "../lib/session.ts"
import { requireAuth } from "../lib/middleware.ts"
import type { SpotifyTokenResponse, SpotifyUserProfile } from "../lib/spotify.ts"

const SPOTIFY_SCOPES = [
  "user-read-email",
  "user-read-private",
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
].join(" ")

// In-memory CSRF state store (fine for single-process local app)
const pendingStates = new Map<string, number>()

function getDefaultTenantId(): string {
  const tenant = db.select().from(tenants).get()
  if (!tenant) throw new Error("No default tenant found — run db:seed first")
  return tenant.id
}

export const authRoutes = new Hono()

authRoutes.get("/spotify/login", (c) => {
  const state = randomBytes(16).toString("hex")
  pendingStates.set(state, Date.now() + 10 * 60 * 1000) // 10 min TTL

  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.spotifyClientId,
    scope: SPOTIFY_SCOPES,
    redirect_uri: config.spotifyRedirectUri,
    state,
    show_dialog: "false",
  })

  return c.redirect(`https://accounts.spotify.com/authorize?${params}`)
})

authRoutes.get("/spotify/callback", async (c) => {
  const { code, state, error } = c.req.query()

  if (error) {
    return c.redirect(`${config.webBaseUrl}/?error=${encodeURIComponent(error)}`)
  }

  if (!state || !pendingStates.has(state)) {
    return c.redirect(`${config.webBaseUrl}/?error=invalid_state`)
  }

  const stateExpiry = pendingStates.get(state)!
  pendingStates.delete(state)

  if (Date.now() > stateExpiry) {
    return c.redirect(`${config.webBaseUrl}/?error=state_expired`)
  }

  if (!code) {
    return c.redirect(`${config.webBaseUrl}/?error=no_code`)
  }

  // Exchange code for tokens
  const credentials = Buffer.from(
    `${config.spotifyClientId}:${config.spotifyClientSecret}`
  ).toString("base64")

  const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: config.spotifyRedirectUri,
    }).toString(),
  })

  if (!tokenRes.ok) {
    const body = await tokenRes.text()
    console.error("[auth] Token exchange failed:", body)
    return c.redirect(`${config.webBaseUrl}/?error=token_exchange_failed`)
  }

  const tokens: SpotifyTokenResponse = await tokenRes.json()
  const expiresAt = new Date(Date.now() + tokens.expires_in * 1000)

  // Fetch user profile
  const profileRes = await fetch("https://api.spotify.com/v1/me", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  })

  if (!profileRes.ok) {
    return c.redirect(`${config.webBaseUrl}/?error=profile_fetch_failed`)
  }

  const profile: SpotifyUserProfile = await profileRes.json()

  const tenantId = getDefaultTenantId()
  const now = new Date().toISOString()
  const isPremium = profile.product === "premium"

  // Upsert account
  const existingAccount = db
    .select()
    .from(spotifyAccounts)
    .where(eq(spotifyAccounts.spotifyUserId, profile.id))
    .get()

  let accountId: string

  if (existingAccount) {
    accountId = existingAccount.id
    db.update(spotifyAccounts)
      .set({
        displayName: profile.display_name ?? existingAccount.displayName,
        email: profile.email,
        imageUrl: profile.images?.[0]?.url ?? null,
        accessTokenEncrypted: encrypt(tokens.access_token),
        refreshTokenEncrypted: tokens.refresh_token
          ? encrypt(tokens.refresh_token)
          : existingAccount.refreshTokenEncrypted,
        tokenExpiresAt: expiresAt.toISOString(),
        isPremiumKnown: isPremium,
        updatedAt: now,
        lastSeenAt: now,
      })
      .where(eq(spotifyAccounts.id, accountId))
      .run()
  } else {
    accountId = randomUUID()
    db.insert(spotifyAccounts)
      .values({
        id: accountId,
        tenantId,
        spotifyUserId: profile.id,
        displayName: profile.display_name ?? profile.id,
        email: profile.email,
        imageUrl: profile.images?.[0]?.url ?? null,
        accessTokenEncrypted: encrypt(tokens.access_token),
        refreshTokenEncrypted: encrypt(tokens.refresh_token ?? ""),
        tokenExpiresAt: expiresAt.toISOString(),
        isPremiumKnown: isPremium,
        isHostEligible: true,
        hostPriority: 0,
        createdAt: now,
        updatedAt: now,
        lastSeenAt: now,
      })
      .run()
  }

  const sessionId = createSession(accountId)
  setSessionCookie(c, sessionId)

  return c.redirect(`${config.webBaseUrl}/`)
})

authRoutes.post("/logout", (c) => {
  const sessionId = getSessionId(c)
  if (sessionId) deleteSession(sessionId)
  clearSessionCookie(c)
  return c.json({ ok: true })
})

authRoutes.get("/me", requireAuth, (c) => {
  const account = c.get("account")
  return c.json({
    id: account.id,
    tenantId: account.tenantId,
    spotifyUserId: account.spotifyUserId,
    displayName: account.displayName,
    email: account.email,
    imageUrl: account.imageUrl,
    isPremiumKnown: account.isPremiumKnown,
    isHostEligible: account.isHostEligible,
    hostPriority: account.hostPriority,
    lastSeenAt: account.lastSeenAt,
  })
})

// Standalone /api/me route (mounted separately)
export const meRoutes = new Hono()
meRoutes.get("/", requireAuth, (c) => {
  const account = c.get("account")
  return c.json({
    id: account.id,
    tenantId: account.tenantId,
    spotifyUserId: account.spotifyUserId,
    displayName: account.displayName,
    email: account.email,
    imageUrl: account.imageUrl,
    isPremiumKnown: account.isPremiumKnown,
    isHostEligible: account.isHostEligible,
    hostPriority: account.hostPriority,
    lastSeenAt: account.lastSeenAt,
  })
})
