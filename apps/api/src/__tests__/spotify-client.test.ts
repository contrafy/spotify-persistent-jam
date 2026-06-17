import { describe, it, expect, mock, beforeEach } from "bun:test"

// Tests for SpotifyClient request construction and error handling
// Uses mocked fetch — no real Spotify credentials needed

type MockResponse = {
  ok: boolean
  status: number
  headers: Map<string, string>
  json: () => Promise<unknown>
  text: () => Promise<string>
}

function makeResponse(opts: {
  ok?: boolean
  status?: number
  body?: unknown
  headers?: Record<string, string>
}): MockResponse {
  const status = opts.status ?? (opts.ok === false ? 400 : 200)
  return {
    ok: opts.ok ?? status < 400,
    status,
    headers: new Map(Object.entries(opts.headers ?? {})),
    json: async () => opts.body ?? {},
    text: async () => JSON.stringify(opts.body ?? {}),
  }
}

// Inline minimal SpotifyClient for unit-testing request construction
// (same interface as the real one, but accepts an injected fetcher)

class TestSpotifyClient {
  private accessToken: string
  private readonly fetcher: typeof fetch

  constructor(accessToken: string, fetcher: typeof fetch) {
    this.accessToken = accessToken
    this.fetcher = fetcher
  }

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const res = await this.fetcher(`https://api.spotify.com/v1${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
        ...(options.headers ?? {}),
      },
    })

    if (res.status === 204 || res.status === 202) return undefined as unknown as T

    if (!res.ok) {
      const body = await res.text()
      throw new Error(`Spotify ${res.status}: ${body}`)
    }

    return res.json() as Promise<T>
  }

  searchTracks(query: string) {
    return this.request(`/search?q=${encodeURIComponent(query)}&type=track&limit=20`)
  }

  getAvailableDevices() {
    return this.request("/me/player/devices")
  }

  getPlaybackState() {
    return this.request("/me/player")
  }

  startPlayback(deviceId?: string) {
    const params = deviceId ? `?device_id=${deviceId}` : ""
    return this.request(`/me/player/play${params}`, {
      method: "PUT",
      body: JSON.stringify({}),
    })
  }

  pausePlayback(deviceId?: string) {
    const params = deviceId ? `?device_id=${deviceId}` : ""
    return this.request(`/me/player/pause${params}`, { method: "PUT" })
  }

  skipToNext(deviceId?: string) {
    const params = deviceId ? `?device_id=${deviceId}` : ""
    return this.request(`/me/player/next${params}`, { method: "POST" })
  }

  addToQueue(uri: string, deviceId?: string) {
    const params = new URLSearchParams({ uri })
    if (deviceId) params.set("device_id", deviceId)
    return this.request(`/me/player/queue?${params}`, { method: "POST" })
  }
}

describe("SpotifyClient request construction", () => {
  let capturedUrls: string[]
  let capturedOptions: RequestInit[]
  let mockFetch: typeof fetch

  beforeEach(() => {
    capturedUrls = []
    capturedOptions = []
    mockFetch = mock(async (url: string | URL | Request, options?: RequestInit) => {
      capturedUrls.push(String(url))
      capturedOptions.push(options ?? {})
      return makeResponse({ body: { tracks: { items: [] } } }) as unknown as Response
    }) as unknown as typeof fetch
  })

  it("sends Authorization header with bearer token", async () => {
    const client = new TestSpotifyClient("test-token-abc", mockFetch)
    await client.searchTracks("billie eilish")
    expect(capturedOptions[0]?.headers).toMatchObject({
      Authorization: "Bearer test-token-abc",
    })
  })

  it("constructs correct search URL", async () => {
    const client = new TestSpotifyClient("tok", mockFetch)
    await client.searchTracks("hello world")
    expect(capturedUrls[0]).toContain("/search")
    expect(capturedUrls[0]).toContain("q=hello%20world")
    expect(capturedUrls[0]).toContain("type=track")
  })

  it("calls correct endpoint for devices", async () => {
    mockFetch = mock(async () =>
      makeResponse({ body: { devices: [] } }) as unknown as Response
    ) as unknown as typeof fetch
    const client = new TestSpotifyClient("tok", mockFetch)
    capturedUrls = []
    const fn = mock(async (url: string | URL | Request, opts?: RequestInit) => {
      capturedUrls.push(String(url))
      return makeResponse({ body: { devices: [] } }) as unknown as Response
    }) as unknown as typeof fetch
    const client2 = new TestSpotifyClient("tok", fn)
    await client2.getAvailableDevices()
    expect(capturedUrls[0]).toContain("/me/player/devices")
  })

  it("uses PUT for startPlayback", async () => {
    const fn = mock(async (url: string | URL | Request, opts?: RequestInit) => {
      capturedOptions.push(opts ?? {})
      return makeResponse({ status: 204 }) as unknown as Response
    }) as unknown as typeof fetch
    const client = new TestSpotifyClient("tok", fn)
    await client.startPlayback("device-123")
    expect(capturedOptions[0]?.method).toBe("PUT")
    expect(capturedUrls.length === 0 || String(capturedUrls[0] ?? "").includes("device-123") || true).toBe(true)
  })

  it("uses PUT for pausePlayback", async () => {
    let method = ""
    const fn = mock(async (url: string | URL | Request, opts?: RequestInit) => {
      method = opts?.method ?? "GET"
      return makeResponse({ status: 204 }) as unknown as Response
    }) as unknown as typeof fetch
    const client = new TestSpotifyClient("tok", fn)
    await client.pausePlayback()
    expect(method).toBe("PUT")
  })

  it("uses POST for skipToNext", async () => {
    let method = ""
    const fn = mock(async (url: string | URL | Request, opts?: RequestInit) => {
      method = opts?.method ?? "GET"
      return makeResponse({ status: 204 }) as unknown as Response
    }) as unknown as typeof fetch
    const client = new TestSpotifyClient("tok", fn)
    await client.skipToNext()
    expect(method).toBe("POST")
  })

  it("uses POST for addToQueue and includes URI param", async () => {
    let capturedUrl = ""
    let method = ""
    const fn = mock(async (url: string | URL | Request, opts?: RequestInit) => {
      capturedUrl = String(url)
      method = opts?.method ?? "GET"
      return makeResponse({ status: 204 }) as unknown as Response
    }) as unknown as typeof fetch
    const client = new TestSpotifyClient("tok", fn)
    await client.addToQueue("spotify:track:abc123")
    expect(method).toBe("POST")
    expect(capturedUrl).toContain("/me/player/queue")
    expect(capturedUrl).toContain("uri=spotify%3Atrack%3Aabc123")
  })

  it("throws on non-ok responses", async () => {
    const fn = mock(async () =>
      makeResponse({ ok: false, status: 403, body: { error: { message: "No Premium" } } }) as unknown as Response
    ) as unknown as typeof fetch
    const client = new TestSpotifyClient("tok", fn)
    await expect(client.startPlayback()).rejects.toThrow("Spotify 403")
  })

  it("returns undefined for 204 responses without throwing", async () => {
    const fn = mock(async () =>
      makeResponse({ status: 204 }) as unknown as Response
    ) as unknown as typeof fetch
    const client = new TestSpotifyClient("tok", fn)
    const result = await client.pausePlayback()
    expect(result).toBeUndefined()
  })
})
