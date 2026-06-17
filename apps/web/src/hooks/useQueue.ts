import { useState, useEffect, useCallback, useRef } from "react"
import { api } from "../lib/api.ts"
import type { QueueResponse } from "@jam/shared"

export function useQueue(pollIntervalMs = 3000) {
  const [queue, setQueue] = useState<QueueResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchQueue = useCallback(async () => {
    try {
      const data = await api.queue.get()
      setQueue(data)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load queue")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchQueue()
    intervalRef.current = setInterval(fetchQueue, pollIntervalMs)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [fetchQueue, pollIntervalMs])

  return { queue, loading, error, refetch: fetchQueue }
}
