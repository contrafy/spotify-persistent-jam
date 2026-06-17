import { config } from "../config.ts"
import { db } from "../db/client.ts"
import { spotifyAccounts } from "../db/schema.ts"
import { eq } from "drizzle-orm"
import { decrypt, encrypt } from "./crypto.ts"

// ─── Spotify API types ────────────────────────────────────────────────────────

export type SpotifyUserProfile = {
  id: string
  display_name: string
  email: string
  images: Array<{ url: string }>
  product: string // "premium" | "free" | ...
}

export type SpotifyTokenResponse = {
  access_token: string
  token_type: string
  scope: string
  expires_in: number
  refresh_token?: string
}

export type SpotifyDevice = {
  id: string
  name: string
  type: string
  is_active: boolean
  is_restricted: boolean
  volume_percent: number | null
}

export type SpotifyPlaybackState = {
  device: SpotifyDevice | null
  is_playing: boolean
  item: {
    id: string
    uri: string
    name: string
    duration_ms: number
    artists: Array<{ name: string }>
    album: {
      name: string
      images: Array<{ url: string }>
    }
  } | null
  progress_ms: number | null
}

export type SpotifySearchResult = {
  tracks: {
    items: Array<{
      id: string
      uri: string
      name: string
      duration_ms: number
      artists: Array<{ name: string }>
      album: {
        name: string
        images: Array<{ url: string; width: number; height: number }>
      }
    }>
  }
}

// ─── SpotifyClient ────────────────────────────────────────────────────────────

export class SpotifyClient {
  private accessToken: string
  private readonly accountId: string
  private tokenExpiresAt: Date

  constructor(opts: {
    accessToken: string
    accountId: string
    tokenExpiresAt: Date
  }) {
    this.accessToken = opts.accessToken
    this.accountId = opts.accountId
    this.tokenExpiresAt = opts.tokenExpiresAt
  }

  private async request<T>(
    path: string,
    options: RequestInit = {},
    retried = false
  ): Promise<T> {
    if (new Date() >= this.tokenExpiresAt) {
      await this.refreshAccessToken()
    }

    const res = await fetch(`https://api.spotify.com/v1${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
        ...(options.headers ?? {}),
      },
    })

    if (res.status === 401 && !retried) {
      await this.refreshAccessToken()
      return this.request<T>(path, options, true)
    }

    if (res.status === 204 || res.status === 202) {
      return undefined as unknown as T
    }

    if (res.status === 429) {
      const retryAfter = parseInt(res.headers.get("Retry-After") ?? "5", 10)
      await sleep(retryAfter * 1000)
      return this.request<T>(path, options, retried)
    }

    if (!res.ok) {
      const body = await res.text()
      throw new SpotifyApiError(res.status, body, path)
    }

    return res.json() as Promise<T>
  }

  async refreshAccessToken(): Promise<void> {
    const account = db
      .select()
      .from(spotifyAccounts)
      .where(eq(spotifyAccounts.id, this.accountId))
      .get()

    if (!account) throw new Error(`Account ${this.accountId} not found`)

    const refreshToken = decrypt(account.refreshTokenEncrypted)

    const params = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    })

    const credentials = Buffer.from(
      `${config.spotifyClientId}:${config.spotifyClientSecret}`
    ).toString("base64")

    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    })

    if (!res.ok) {
      const body = await res.text()
      throw new Error(`Token refresh failed: ${res.status} ${body}`)
    }

    const data: SpotifyTokenResponse = await res.json()
    const now = new Date()
    const expiresAt = new Date(now.getTime() + data.expires_in * 1000)

    this.accessToken = data.access_token
    this.tokenExpiresAt = expiresAt

    db.update(spotifyAccounts)
      .set({
        accessTokenEncrypted: encrypt(data.access_token),
        ...(data.refresh_token
          ? { refreshTokenEncrypted: encrypt(data.refresh_token) }
          : {}),
        tokenExpiresAt: expiresAt.toISOString(),
        updatedAt: now.toISOString(),
      })
      .where(eq(spotifyAccounts.id, this.accountId))
      .run()
  }

  async getMe(): Promise<SpotifyUserProfile> {
    return this.request<SpotifyUserProfile>("/me")
  }

  async searchTracks(query: string, limit = 20): Promise<SpotifySearchResult> {
    const params = new URLSearchParams({
      q: query,
      type: "track",
      limit: String(limit),
    })
    return this.request<SpotifySearchResult>(`/search?${params}`)
  }

  async getAvailableDevices(): Promise<{ devices: SpotifyDevice[] }> {
    return this.request<{ devices: SpotifyDevice[] }>("/me/player/devices")
  }

  async getPlaybackState(): Promise<SpotifyPlaybackState | null> {
    try {
      return await this.request<SpotifyPlaybackState>("/me/player")
    } catch (e) {
      if (e instanceof SpotifyApiError && e.status === 204) return null
      throw e
    }
  }

  async getCurrentlyPlaying(): Promise<SpotifyPlaybackState | null> {
    try {
      return await this.request<SpotifyPlaybackState>(
        "/me/player/currently-playing"
      )
    } catch (e) {
      if (e instanceof SpotifyApiError && e.status === 204) return null
      throw e
    }
  }

  async transferPlayback(deviceId: string, play = false): Promise<void> {
    await this.request("/me/player", {
      method: "PUT",
      body: JSON.stringify({ device_ids: [deviceId], play }),
    })
  }

  async startPlayback(deviceId?: string, uris?: string[]): Promise<void> {
    const params = deviceId ? `?device_id=${deviceId}` : ""
    const body: Record<string, unknown> = {}
    if (uris) body.uris = uris
    await this.request(`/me/player/play${params}`, {
      method: "PUT",
      body: JSON.stringify(body),
    })
  }

  async pausePlayback(deviceId?: string): Promise<void> {
    const params = deviceId ? `?device_id=${deviceId}` : ""
    await this.request(`/me/player/pause${params}`, { method: "PUT" })
  }

  async skipToNext(deviceId?: string): Promise<void> {
    const params = deviceId ? `?device_id=${deviceId}` : ""
    await this.request(`/me/player/next${params}`, { method: "POST" })
  }

  async addToQueue(uri: string, deviceId?: string): Promise<void> {
    const params = new URLSearchParams({ uri })
    if (deviceId) params.set("device_id", deviceId)
    await this.request(`/me/player/queue?${params}`, { method: "POST" })
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

export class SpotifyApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string,
    public readonly path: string
  ) {
    super(`Spotify API ${status} on ${path}: ${body}`)
    this.name = "SpotifyApiError"
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// ─── Factory ──────────────────────────────────────────────────────────────────

export function spotifyClientForAccount(
  account: typeof spotifyAccounts.$inferSelect
): SpotifyClient {
  return new SpotifyClient({
    accessToken: decrypt(account.accessTokenEncrypted),
    accountId: account.id,
    tokenExpiresAt: new Date(account.tokenExpiresAt),
  })
}
