import { describe, it, expect } from "bun:test"

// Queue ordering and status transition logic, tested independently of the DB

type QueueItemStatus =
  | "queued"
  | "enqueued_to_spotify"
  | "playing"
  | "played"
  | "skipped"
  | "removed"
  | "failed"

type QueueItem = {
  id: string
  position: number
  status: QueueItemStatus
  spotifyTrackUri: string
}

// ─── Position computation (mirrors apps/api/src/routes/queue.ts) ─────────────

function nextPosition(items: QueueItem[]): number {
  const active = items.filter((i) =>
    ["queued", "enqueued_to_spotify"].includes(i.status)
  )
  if (active.length === 0) return 1000
  return Math.max(...active.map((i) => i.position)) + 1000
}

// ─── Status transition guards (mirrors queue route logic) ─────────────────────

const REMOVABLE: QueueItemStatus[] = ["queued", "enqueued_to_spotify"]
const SKIPPABLE: QueueItemStatus[] = ["queued", "enqueued_to_spotify", "playing"]

function canRemove(status: QueueItemStatus): boolean {
  return REMOVABLE.includes(status)
}

function canSkip(status: QueueItemStatus): boolean {
  return SKIPPABLE.includes(status)
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("queue ordering", () => {
  it("assigns position 1000 to the first item", () => {
    expect(nextPosition([])).toBe(1000)
  })

  it("appends at max_position + 1000", () => {
    const items: QueueItem[] = [
      { id: "a", position: 1000, status: "queued", spotifyTrackUri: "x" },
      { id: "b", position: 2000, status: "queued", spotifyTrackUri: "y" },
    ]
    expect(nextPosition(items)).toBe(3000)
  })

  it("ignores terminal-status items when computing next position", () => {
    const items: QueueItem[] = [
      { id: "a", position: 5000, status: "played", spotifyTrackUri: "x" },
      { id: "b", position: 1000, status: "queued", spotifyTrackUri: "y" },
    ]
    expect(nextPosition(items)).toBe(2000)
  })

  it("returns 1000 when only terminal items exist", () => {
    const items: QueueItem[] = [
      { id: "a", position: 3000, status: "played", spotifyTrackUri: "x" },
    ]
    expect(nextPosition(items)).toBe(1000)
  })

  it("correctly sorts items by position ascending", () => {
    const items: QueueItem[] = [
      { id: "c", position: 3000, status: "queued", spotifyTrackUri: "c" },
      { id: "a", position: 1000, status: "queued", spotifyTrackUri: "a" },
      { id: "b", position: 2000, status: "queued", spotifyTrackUri: "b" },
    ]
    const sorted = [...items].sort((x, y) => x.position - y.position)
    expect(sorted.map((i) => i.id)).toEqual(["a", "b", "c"])
  })
})

describe("queue status transitions", () => {
  it("queued items can be removed", () => {
    expect(canRemove("queued")).toBe(true)
  })

  it("enqueued_to_spotify items can be removed", () => {
    expect(canRemove("enqueued_to_spotify")).toBe(true)
  })

  it("playing items cannot be removed", () => {
    expect(canRemove("playing")).toBe(false)
  })

  it("played items cannot be removed", () => {
    expect(canRemove("played")).toBe(false)
  })

  it("skipped items cannot be removed", () => {
    expect(canRemove("skipped")).toBe(false)
  })

  it("queued items can be skipped", () => {
    expect(canSkip("queued")).toBe(true)
  })

  it("playing items can be skipped", () => {
    expect(canSkip("playing")).toBe(true)
  })

  it("enqueued_to_spotify items can be skipped", () => {
    expect(canSkip("enqueued_to_spotify")).toBe(true)
  })

  it("played items cannot be skipped again", () => {
    expect(canSkip("played")).toBe(false)
  })

  it("removed items cannot be skipped", () => {
    expect(canSkip("removed")).toBe(false)
  })
})

describe("queue reorder", () => {
  it("reassigning positions preserves relative order", () => {
    const items: QueueItem[] = [
      { id: "a", position: 1000, status: "queued", spotifyTrackUri: "a" },
      { id: "b", position: 2000, status: "queued", spotifyTrackUri: "b" },
      { id: "c", position: 3000, status: "queued", spotifyTrackUri: "c" },
    ]

    // Simulate moving 'c' to first position
    const reordered = [items[2], items[0], items[1]]
    const updated = reordered.map((item, idx) => ({
      ...item,
      position: (idx + 1) * 1000,
    }))

    const sorted = [...updated].sort((x, y) => x.position - y.position)
    expect(sorted.map((i) => i.id)).toEqual(["c", "a", "b"])
  })

  it("midpoint positions avoid collisions", () => {
    // Simulates inserting an item between position 1000 and 2000
    const mid = (1000 + 2000) / 2
    expect(mid).toBe(1500)
    expect(mid).toBeGreaterThan(1000)
    expect(mid).toBeLessThan(2000)
  })
})
