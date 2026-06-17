import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import type { QueueItem } from "@jam/shared"
import { api } from "../lib/api.ts"
import { useState } from "react"

type Props = {
  items: QueueItem[]
  onRefresh: () => void
}

function formatMs(ms: number): string {
  const secs = Math.floor(ms / 1000)
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

type QueueItemRowProps = {
  item: QueueItem
  onRemove: (id: string) => void
  removing: boolean
}

function QueueItemRow({ item, onRemove, removing }: QueueItemRowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 p-2 rounded group hover:bg-spotify-gray ${
        item.status === "enqueued_to_spotify" ? "opacity-70" : ""
      }`}
    >
      <button
        {...attributes}
        {...listeners}
        className="text-spotify-lightgray hover:text-white cursor-grab active:cursor-grabbing flex-shrink-0 p-1"
        title="Drag to reorder"
      >
        ⠿
      </button>

      {item.albumImageUrl ? (
        <img src={item.albumImageUrl} alt="" className="w-10 h-10 rounded flex-shrink-0" />
      ) : (
        <div className="w-10 h-10 bg-spotify-lightgray rounded flex-shrink-0 flex items-center justify-center text-sm">
          ♫
        </div>
      )}

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{item.trackName}</p>
        <p className="text-xs text-spotify-text truncate">
          {item.artistNames.join(", ")} &bull; {item.albumName}
        </p>
        <p className="text-xs text-spotify-lightgray">
          Added by {item.addedByDisplayName}
          {item.status === "enqueued_to_spotify" && (
            <span className="ml-2 text-spotify-green">&#10003; Sent to Spotify</span>
          )}
        </p>
      </div>

      <span className="text-xs text-spotify-text flex-shrink-0">{formatMs(item.durationMs)}</span>

      <button
        onClick={() => onRemove(item.id)}
        disabled={removing}
        className="flex-shrink-0 text-spotify-lightgray hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-30 p-1"
        title="Remove from queue"
      >
        ✕
      </button>
    </div>
  )
}

export function QueueList({ items, onRefresh }: Props) {
  const [removing, setRemoving] = useState<Set<string>>(new Set())

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  )

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const oldIndex = items.findIndex((i) => i.id === active.id)
    const newIndex = items.findIndex((i) => i.id === over.id)
    if (oldIndex === -1 || newIndex === -1) return

    // Compute new positions using midpoint strategy
    const reordered = [...items]
    const [moved] = reordered.splice(oldIndex, 1)
    reordered.splice(newIndex, 0, moved)

    const updates = reordered.map((item, idx) => ({
      id: item.id,
      position: (idx + 1) * 1000,
    }))

    try {
      await api.queue.reorder({ items: updates })
      onRefresh()
    } catch (e) {
      console.error(e)
    }
  }

  const handleRemove = async (id: string) => {
    setRemoving((prev) => new Set(prev).add(id))
    try {
      await api.queue.remove(id)
      onRefresh()
    } catch (e) {
      console.error(e)
    } finally {
      setRemoving((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
  }

  if (items.length === 0) {
    return (
      <div className="text-center py-8 text-spotify-text">
        <p className="text-2xl mb-2">🎵</p>
        <p>Queue is empty. Search for tracks to add them.</p>
      </div>
    )
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-1">
          {items.map((item) => (
            <QueueItemRow
              key={item.id}
              item={item}
              onRemove={handleRemove}
              removing={removing.has(item.id)}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
