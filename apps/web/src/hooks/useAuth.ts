import { useState, useEffect, useCallback } from "react"
import { api, type MeResponse } from "../lib/api.ts"

export type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: MeResponse }
  | { status: "unauthenticated" }

export function useAuth() {
  const [state, setState] = useState<AuthState>({ status: "loading" })

  const fetchMe = useCallback(async () => {
    try {
      const user = await api.auth.me()
      setState({ status: "authenticated", user })
    } catch {
      setState({ status: "unauthenticated" })
    }
  }, [])

  useEffect(() => {
    fetchMe()
  }, [fetchMe])

  const logout = async () => {
    await api.auth.logout()
    setState({ status: "unauthenticated" })
  }

  return { state, logout, refetch: fetchMe }
}
