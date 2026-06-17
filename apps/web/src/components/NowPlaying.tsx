import type { PlaybackSnapshot } from "../hooks/usePlayback.ts"
import { api } from "../lib/api.ts"
import { useState } from "react"

type Props = {
  playback: PlaybackSnapshot | null
  isPlaying: boolean
  onRefresh: () => void
}

function formatDuration(ms: number): string {
  const totalSecs = Math.floor(ms / 1000)
  const mins = Math.floor(totalSecs / 60)
  const secs = totalSecs % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

export function NowPlaying({ playback, onRefresh }: Props) {
  const [busy, setBusy] = useState(false)

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
      onRefresh()
    } catch (e) {
      console.error(e)
    } finally {
      setBusy(false)
    }
  }

  if (!playback?.currentTrackName) {
    return (
      <div className="bg-spotify-gray rounded-lg p-4 flex items-center gap-4">
        <div className="w-16 h-16 bg-spotify-lightgray rounded flex items-center justify-center text-2xl flex-shrink-0">
          ♫
        </div>
        <div>
          <p className="text-spotify-text text-sm">Nothing playing</p>
          <p className="text-xs text-spotify-lightgray mt-1">Add tracks and press play</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button
            onClick={() => act(api.playback.start)}
            disabled={busy}
            className="bg-spotify-green text-black font-bold px-4 py-2 rounded-full text-sm hover:scale-105 transition-transform disabled:opacity-50"
          >
            Play
          </button>
        </div>
      </div>
    )
  }

  const progress = playback.progressMs ?? 0
  const duration = playback.durationMs ?? 1
  const pct = Math.min(100, (progress / duration) * 100)

  return (
    <div className="bg-spotify-gray rounded-lg p-4">
      <div className="flex items-center gap-4">
        {playback.currentTrackAlbumImageUrl ? (
          <img
            src={playback.currentTrackAlbumImageUrl}
            alt="Album art"
            className="w-16 h-16 rounded flex-shrink-0 shadow-lg"
          />
        ) : (
          <div className="w-16 h-16 bg-spotify-lightgray rounded flex items-center justify-center text-2xl flex-shrink-0">
            ♫
          </div>
        )}

        <div className="flex-1 min-w-0">
          <p className="font-semibold truncate">{playback.currentTrackName}</p>
          <p className="text-spotify-text text-sm truncate">
            {playback.currentTrackArtists?.join(", ") ?? ""}
          </p>
          {playback.deviceName && (
            <p className="text-xs text-spotify-lightgray mt-0.5">
              Listening on: {playback.deviceName}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {playback.isPlaying ? (
            <button
              onClick={() => act(api.playback.pause)}
              disabled={busy}
              className="bg-white text-black rounded-full w-10 h-10 flex items-center justify-center hover:scale-105 transition-transform disabled:opacity-50"
              title="Pause"
            >
              ⏸
            </button>
          ) : (
            <button
              onClick={() => act(api.playback.start)}
              disabled={busy}
              className="bg-spotify-green text-black rounded-full w-10 h-10 flex items-center justify-center hover:scale-105 transition-transform disabled:opacity-50"
              title="Play"
            >
              ▶
            </button>
          )}
          <button
            onClick={() => act(api.playback.skip)}
            disabled={busy}
            className="text-spotify-text hover:text-white w-10 h-10 flex items-center justify-center text-xl disabled:opacity-50"
            title="Skip"
          >
            ⏭
          </button>
          <button
            onClick={() => act(api.playback.reconcile)}
            disabled={busy}
            className="text-spotify-lightgray hover:text-white w-8 h-8 flex items-center justify-center text-sm disabled:opacity-50"
            title="Reconcile"
          >
            ↻
          </button>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className="text-xs text-spotify-text w-8 text-right">
          {formatDuration(progress)}
        </span>
        <div className="flex-1 bg-spotify-lightgray rounded-full h-1">
          <div
            className="bg-spotify-green h-1 rounded-full transition-all duration-1000"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-xs text-spotify-text w-8">
          {formatDuration(duration)}
        </span>
      </div>
    </div>
  )
}
