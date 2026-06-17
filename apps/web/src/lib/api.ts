import type {
  Tenant,
  Account,
  TrackSearchResult,
  QueueItem,
  QueueResponse,
  Device,
  AddQueueItemBody,
  ReorderQueueBody,
  PatchTenantBody,
  PatchAccountBody,
  SelectDeviceBody,
} from "@jam/shared"

const BASE = ""

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
    ...options,
  })

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }))
    throw new ApiError(res.status, body.error ?? "Unknown error")
  }

  if (res.status === 204) return undefined as unknown as T
  return res.json() as Promise<T>
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message)
    this.name = "ApiError"
  }
}

// ─── Auth ──────────────────────────────────────────────────────────────────

export type MeResponse = {
  id: string
  tenantId: string
  spotifyUserId: string
  displayName: string
  email: string
  imageUrl: string | null
  isPremiumKnown: boolean
  isHostEligible: boolean
  hostPriority: number
  lastSeenAt: string
}

export const api = {
  auth: {
    me: () => apiFetch<MeResponse>("/api/me"),
    logout: () => apiFetch<{ ok: boolean }>("/auth/logout", { method: "POST" }),
    loginUrl: "/auth/spotify/login",
  },

  tenant: {
    get: () => apiFetch<Tenant>("/api/tenant"),
    update: (body: PatchTenantBody) =>
      apiFetch<Tenant>("/api/tenant", { method: "PATCH", body: JSON.stringify(body) }),
    accounts: () => apiFetch<Account[]>("/api/tenant/accounts"),
    updateAccount: (accountId: string, body: PatchAccountBody) =>
      apiFetch<Account>(`/api/tenant/accounts/${accountId}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
  },

  devices: {
    list: () => apiFetch<Device[]>("/api/spotify/devices"),
    select: (body: SelectDeviceBody) =>
      apiFetch<{ ok: boolean; deviceId: string; deviceName: string }>(
        "/api/spotify/devices/select",
        { method: "POST", body: JSON.stringify(body) }
      ),
  },

  search: {
    tracks: (q: string) =>
      apiFetch<{ tracks: TrackSearchResult[] }>(`/api/search/tracks?q=${encodeURIComponent(q)}`),
  },

  queue: {
    get: () => apiFetch<QueueResponse>("/api/queue"),
    add: (body: AddQueueItemBody) =>
      apiFetch<QueueItem>("/api/queue", { method: "POST", body: JSON.stringify(body) }),
    reorder: (body: ReorderQueueBody) =>
      apiFetch<{ ok: boolean }>("/api/queue/reorder", {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    remove: (id: string) =>
      apiFetch<{ ok: boolean }>(`/api/queue/${id}`, { method: "DELETE" }),
    skip: (id: string) =>
      apiFetch<{ ok: boolean }>(`/api/queue/${id}/skip`, { method: "POST" }),
  },

  playback: {
    get: () =>
      apiFetch<{
        id: string | null
        isPlaying: boolean
        currentTrackUri: string | null
        currentTrackName: string | null
        currentTrackArtists: string[] | null
        currentTrackAlbumImageUrl: string | null
        progressMs: number | null
        durationMs: number | null
        deviceId: string | null
        deviceName: string | null
        observedAt: string | null
      }>("/api/playback"),
    start: () => apiFetch<{ ok: boolean }>("/api/playback/start", { method: "POST" }),
    pause: () => apiFetch<{ ok: boolean }>("/api/playback/pause", { method: "POST" }),
    skip: () => apiFetch<{ ok: boolean }>("/api/playback/skip", { method: "POST" }),
    reconcile: () => apiFetch<{ ok: boolean }>("/api/playback/reconcile", { method: "POST" }),
  },
}
