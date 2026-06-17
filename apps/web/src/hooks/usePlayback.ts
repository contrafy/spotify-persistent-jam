import { useState, useEffect, useCallback, useRef } from "react"
import { api } from "../lib/api.ts"

export type PlaybackSnapshot = {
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
}

export function usePlayback(pollIntervalMs = 5000) {
  const [playback, setPlayback] = useState<PlaybackSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchPlayback = useCallback(async () => {
    try {
      const data = await api.playback.get()
      setPlayback(data)
    } catch {
      // silently ignore transient errors
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPlayback()
    intervalRef.current = setInterval(fetchPlayback, pollIntervalMs)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [fetchPlayback, pollIntervalMs])

  return { playback, loading, refetch: fetchPlayback }
}
