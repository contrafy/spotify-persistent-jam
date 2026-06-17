import { describe, it, expect } from "bun:test"

// Reconciler logic tests — verify decision-making without hitting Spotify or DB
// Tests the pure logic extracted from the reconciler

type QueueItemStatus =
  | "queued"
  | "enqueued_to_spotify"
  | "playing"
  | "played"
  | "skipped"
  | "removed"
  | "failed"

type Item = { id: string; status: QueueItemStatus; spotifyTrackUri: string }

const BUFFER_SIZE = 3

// Pure functions mirroring reconciler logic

function shouldEnqueueMoreTracks(items: Item[]): boolean {
  const buffered = items.filter((i) =>
    ["enqueued_to_spotify", "playing"].includes(i.status)
  )
  return buffered.length < BUFFER_SIZE
}

function getNextQueuedItems(items: Item[], limit: number): Item[] {
  return items.filter((i) => i.status === "queued").slice(0, limit)
}

function syncCurrentTrack(
  items: Item[],
  currentUri: string | null
): Item[] {
  if (!currentUri) return items

  return items.map((item) => {
    if (item.spotifyTrackUri === currentUri && item.status === "enqueued_to_spotify") {
      return { ...item, status: "playing" as QueueItemStatus }
    }
    if (item.status === "playing" && item.spotifyTrackUri !== currentUri) {
      return { ...item, status: "played" as QueueItemStatus }
    }
    return item
  })
}

describe("reconciler: shouldEnqueueMoreTracks", () => {
  it("returns true when buffer is empty", () => {
    expect(shouldEnqueueMoreTracks([])).toBe(true)
  })

  it("returns true when fewer than BUFFER_SIZE tracks are in flight", () => {
    const items: Item[] = [
      { id: "a", status: "enqueued_to_spotify", spotifyTrackUri: "x" },
    ]
    expect(shouldEnqueueMoreTracks(items)).toBe(true)
  })

  it("returns false when BUFFER_SIZE tracks are in flight", () => {
    const items: Item[] = [
      { id: "a", status: "enqueued_to_spotify", spotifyTrackUri: "a" },
      { id: "b", status: "playing", spotifyTrackUri: "b" },
      { id: "c", status: "enqueued_to_spotify", spotifyTrackUri: "c" },
    ]
    expect(shouldEnqueueMoreTracks(items)).toBe(false)
  })

  it("does not count queued items toward the buffer", () => {
    const items: Item[] = [
      { id: "a", status: "queued", spotifyTrackUri: "a" },
      { id: "b", status: "queued", spotifyTrackUri: "b" },
      { id: "c", status: "queued", spotifyTrackUri: "c" },
    ]
    expect(shouldEnqueueMoreTracks(items)).toBe(true)
  })
})

describe("reconciler: getNextQueuedItems", () => {
  it("returns up to limit items in queued status", () => {
    const items: Item[] = [
      { id: "a", status: "queued", spotifyTrackUri: "a" },
      { id: "b", status: "queued", spotifyTrackUri: "b" },
      { id: "c", status: "queued", spotifyTrackUri: "c" },
      { id: "d", status: "queued", spotifyTrackUri: "d" },
    ]
    expect(getNextQueuedItems(items, 3)).toHaveLength(3)
  })

  it("skips non-queued items", () => {
    const items: Item[] = [
      { id: "a", status: "played", spotifyTrackUri: "a" },
      { id: "b", status: "queued", spotifyTrackUri: "b" },
      { id: "c", status: "enqueued_to_spotify", spotifyTrackUri: "c" },
    ]
    const result = getNextQueuedItems(items, 3)
    expect(result).toHaveLength(1)
    expect(result[0].id).toBe("b")
  })
})

describe("reconciler: syncCurrentTrack", () => {
  it("marks enqueued_to_spotify item as playing when it matches current URI", () => {
    const items: Item[] = [
      { id: "a", status: "enqueued_to_spotify", spotifyTrackUri: "spotify:track:abc" },
    ]
    const result = syncCurrentTrack(items, "spotify:track:abc")
    expect(result[0].status).toBe("playing")
  })

  it("marks previously playing item as played when track changes", () => {
    const items: Item[] = [
      { id: "a", status: "playing", spotifyTrackUri: "spotify:track:old" },
      { id: "b", status: "enqueued_to_spotify", spotifyTrackUri: "spotify:track:new" },
    ]
    const result = syncCurrentTrack(items, "spotify:track:new")
    const oldItem = result.find((i) => i.id === "a")!
    const newItem = result.find((i) => i.id === "b")!
    expect(oldItem.status).toBe("played")
    expect(newItem.status).toBe("playing")
  })

  it("does not change state when current URI is null", () => {
    const items: Item[] = [
      { id: "a", status: "playing", spotifyTrackUri: "spotify:track:abc" },
    ]
    const result = syncCurrentTrack(items, null)
    expect(result[0].status).toBe("playing")
  })

  it("does not affect items in terminal states", () => {
    const items: Item[] = [
      { id: "a", status: "played", spotifyTrackUri: "spotify:track:abc" },
      { id: "b", status: "removed", spotifyTrackUri: "spotify:track:xyz" },
    ]
    const result = syncCurrentTrack(items, "spotify:track:abc")
    expect(result[0].status).toBe("played") // already played, not re-set to playing
    expect(result[1].status).toBe("removed")
  })
})
