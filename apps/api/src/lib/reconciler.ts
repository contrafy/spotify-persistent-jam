import { db } from "../db/client.ts"
import { tenants, spotifyAccounts, queueItems, playbackSnapshots } from "../db/schema.ts"
import { eq, and, inArray, asc, desc } from "drizzle-orm"
import { spotifyClientForAccount, SpotifyApiError } from "../lib/spotify.ts"
import { randomUUID } from "crypto"
import { config } from "../config.ts"

const BUFFER_SIZE = 3

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function syncCurrentTrackWithLocalQueue(
  tenantId: string,
  currentTrackUri: string | null | undefined
): Promise<void> {
  if (!currentTrackUri) return

  // Mark any item with this URI that's enqueued_to_spotify as playing
  const enqueuedItem = db
    .select()
    .from(queueItems)
    .where(
      and(
        eq(queueItems.tenantId, tenantId),
        eq(queueItems.spotifyTrackUri, currentTrackUri),
        eq(queueItems.status, "enqueued_to_spotify")
      )
    )
    .get()

  if (enqueuedItem) {
    db.update(queueItems)
      .set({ status: "playing", updatedAt: new Date().toISOString() })
      .where(eq(queueItems.id, enqueuedItem.id))
      .run()
  }

  // Mark any previously "playing" item that isn't this URI as "played"
  const playingItems = db
    .select()
    .from(queueItems)
    .where(
      and(
        eq(queueItems.tenantId, tenantId),
        eq(queueItems.status, "playing")
      )
    )
    .all()

  for (const item of playingItems) {
    if (item.spotifyTrackUri !== currentTrackUri) {
      const now = new Date().toISOString()
      db.update(queueItems)
        .set({ status: "played", updatedAt: now, playedAt: now })
        .where(eq(queueItems.id, item.id))
        .run()
    }
  }
}

async function shouldEnqueueMoreTracks(tenantId: string): Promise<boolean> {
  const buffered = db
    .select()
    .from(queueItems)
    .where(
      and(
        eq(queueItems.tenantId, tenantId),
        inArray(queueItems.status, ["enqueued_to_spotify", "playing"])
      )
    )
    .all()

  return buffered.length < BUFFER_SIZE
}

export async function reconcileTenant(tenantId: string): Promise<void> {
  const tenant = db.select().from(tenants).where(eq(tenants.id, tenantId)).get()
  if (!tenant) return
  if (!tenant.desiredPlaybackEnabled) return

  const hostAccountId = tenant.activeHostAccountId
  if (!hostAccountId) {
    console.warn(`[reconciler] Tenant ${tenantId} has no active host account`)
    return
  }

  const hostAccount = db
    .select()
    .from(spotifyAccounts)
    .where(eq(spotifyAccounts.id, hostAccountId))
    .get()

  if (!hostAccount) {
    console.warn(`[reconciler] Host account ${hostAccountId} not found`)
    return
  }

  const spotify = spotifyClientForAccount(hostAccount)

  let playback
  try {
    playback = await spotify.getPlaybackState()
  } catch (e) {
    if (e instanceof SpotifyApiError) {
      if (e.status === 403) {
        console.warn("[reconciler] Host account lacks Premium or scope")
        return
      }
      if (e.status >= 500) {
        console.warn("[reconciler] Spotify 5xx, backing off")
        return
      }
    }
    console.error("[reconciler] Failed to get playback state:", e)
    return
  }

  // Record snapshot
  const now = new Date().toISOString()
  const snapshotId = randomUUID()
  db.insert(playbackSnapshots)
    .values({
      id: snapshotId,
      tenantId,
      hostAccountId,
      deviceId: playback?.device?.id ?? null,
      deviceName: playback?.device?.name ?? null,
      isPlaying: playback?.is_playing ?? false,
      currentTrackUri: playback?.item?.uri ?? null,
      currentTrackName: playback?.item?.name ?? null,
      currentTrackArtists: playback?.item
        ? JSON.stringify(playback.item.artists.map((a) => a.name))
        : null,
      currentTrackAlbumImageUrl: playback?.item?.album?.images?.[0]?.url ?? null,
      progressMs: playback?.progress_ms ?? null,
      durationMs: playback?.item?.duration_ms ?? null,
      observedAt: now,
    })
    .run()

  // Clean up old snapshots (keep last 100)
  const oldSnapshots = db
    .select({ id: playbackSnapshots.id })
    .from(playbackSnapshots)
    .where(eq(playbackSnapshots.tenantId, tenantId))
    .orderBy(desc(playbackSnapshots.observedAt))
    .offset(100)
    .all()
  if (oldSnapshots.length > 0) {
    db.delete(playbackSnapshots)
      .where(inArray(playbackSnapshots.id, oldSnapshots.map((s) => s.id)))
      .run()
  }

  // If no active device, try to transfer
  if (!playback?.device && tenant.preferredDeviceId) {
    try {
      await spotify.transferPlayback(tenant.preferredDeviceId, false)
    } catch (e) {
      if (e instanceof SpotifyApiError && e.status === 404) {
        console.warn("[reconciler] Preferred device not found")
      }
    }
    return // Wait for next cycle
  }

  // Sync local queue state with current Spotify track
  await syncCurrentTrackWithLocalQueue(tenantId, playback?.item?.uri)

  // Enqueue buffer tracks if needed
  if (await shouldEnqueueMoreTracks(tenantId)) {
    const nextItems = db
      .select()
      .from(queueItems)
      .where(
        and(
          eq(queueItems.tenantId, tenantId),
          eq(queueItems.status, "queued")
        )
      )
      .orderBy(asc(queueItems.position))
      .limit(BUFFER_SIZE)
      .all()

    for (const item of nextItems) {
      try {
        await spotify.addToQueue(item.spotifyTrackUri, tenant.preferredDeviceId ?? undefined)
        db.update(queueItems)
          .set({ status: "enqueued_to_spotify", updatedAt: new Date().toISOString() })
          .where(eq(queueItems.id, item.id))
          .run()
      } catch (e) {
        if (e instanceof SpotifyApiError) {
          if (e.status === 403) {
            console.warn("[reconciler] Cannot enqueue, no Premium or missing scope")
            break
          }
          if (e.status === 404) {
            console.warn("[reconciler] No active device for queue")
            break
          }
          const failureReason = `Spotify error ${e.status}`
          db.update(queueItems)
            .set({ status: "failed", failureReason, updatedAt: new Date().toISOString() })
            .where(eq(queueItems.id, item.id))
            .run()
        }
        console.error("[reconciler] Failed to enqueue track:", e)
      }
    }
  }
}

let reconcilerHandle: ReturnType<typeof setInterval> | null = null

export function startReconciler(tenantIds: string[]) {
  if (reconcilerHandle) return

  reconcilerHandle = setInterval(async () => {
    for (const tenantId of tenantIds) {
      try {
        await reconcileTenant(tenantId)
      } catch (e) {
        console.error(`[reconciler] Unhandled error for tenant ${tenantId}:`, e)
      }
    }
  }, config.reconcilerIntervalMs)

  console.log(`[reconciler] Started (interval: ${config.reconcilerIntervalMs}ms)`)
}

export function stopReconciler() {
  if (reconcilerHandle) {
    clearInterval(reconcilerHandle)
    reconcilerHandle = null
  }
}
