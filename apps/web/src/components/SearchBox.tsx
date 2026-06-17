import { useState, useCallback } from "react"
import { api } from "../lib/api.ts"
import type { TrackSearchResult } from "@jam/shared"

type Props = {
  onAdd: () => void
}

export function SearchBox({ onAdd }: Props) {
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<TrackSearchResult[]>([])
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState<Set<string>>(new Set())
  const [addedUris, setAddedUris] = useState<Set<string>>(new Set())

  const search = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([])
      return
    }
    setLoading(true)
    try {
      const { tracks } = await api.search.tracks(q)
      setResults(tracks)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") search(query)
  }

  const handleAdd = async (track: TrackSearchResult) => {
    setAdding((prev) => new Set(prev).add(track.uri))
    try {
      await api.queue.add({
        spotifyTrackUri: track.uri,
        spotifyTrackId: track.id,
        trackName: track.name,
        artistNames: track.artists,
        albumName: track.album,
        albumImageUrl: track.albumImageUrl,
        durationMs: track.durationMs,
      })
      setAddedUris((prev) => new Set(prev).add(track.uri))
      onAdd()
    } catch (e) {
      console.error(e)
    } finally {
      setAdding((prev) => {
        const next = new Set(prev)
        next.delete(track.uri)
        return next
      })
    }
  }

  function formatMs(ms: number): string {
    const secs = Math.floor(ms / 1000)
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${m}:${s.toString().padStart(2, "0")}`
  }

  return (
    <div>
      <div className="flex gap-2 mb-3">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search for a track..."
          className="flex-1 bg-spotify-gray border border-spotify-lightgray rounded-full px-4 py-2 text-sm text-white placeholder-spotify-text focus:outline-none focus:border-white"
        />
        <button
          onClick={() => search(query)}
          disabled={loading || !query.trim()}
          className="bg-white text-black rounded-full px-5 py-2 text-sm font-bold hover:bg-gray-200 disabled:opacity-50"
        >
          {loading ? "..." : "Search"}
        </button>
      </div>

      {results.length > 0 && (
        <div className="space-y-1 max-h-72 overflow-y-auto">
          {results.map((track) => (
            <div
              key={track.uri}
              className="flex items-center gap-3 p-2 rounded hover:bg-spotify-gray group"
            >
              {track.albumImageUrl ? (
                <img
                  src={track.albumImageUrl}
                  alt=""
                  className="w-10 h-10 rounded flex-shrink-0"
                />
              ) : (
                <div className="w-10 h-10 bg-spotify-lightgray rounded flex-shrink-0 flex items-center justify-center text-sm">
                  ♫
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{track.name}</p>
                <p className="text-xs text-spotify-text truncate">
                  {track.artists.join(", ")} &bull; {track.album}
                </p>
              </div>
              <span className="text-xs text-spotify-text flex-shrink-0">
                {formatMs(track.durationMs)}
              </span>
              <button
                onClick={() => handleAdd(track)}
                disabled={adding.has(track.uri) || addedUris.has(track.uri)}
                className="flex-shrink-0 bg-spotify-green text-black text-xs font-bold px-3 py-1 rounded-full hover:scale-105 transition-transform disabled:opacity-50"
              >
                {adding.has(track.uri) ? "..." : addedUris.has(track.uri) ? "Added" : "+ Add"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
