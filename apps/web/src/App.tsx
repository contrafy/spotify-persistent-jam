import { useState } from "react"
import { useAuth } from "./hooks/useAuth.ts"
import { LoginPage } from "./pages/LoginPage.tsx"
import { JamPage } from "./pages/JamPage.tsx"
import { SettingsPage } from "./pages/SettingsPage.tsx"

type Page = "jam" | "settings"

export default function App() {
  const { state, logout } = useAuth()
  const [page, setPage] = useState<Page>("jam")

  if (state.status === "loading") {
    return (
      <div className="min-h-screen bg-spotify-dark flex items-center justify-center">
        <div className="text-spotify-text">Loading...</div>
      </div>
    )
  }

  if (state.status === "unauthenticated") {
    return <LoginPage />
  }

  const handleLogout = async () => {
    await logout()
  }

  if (page === "settings") {
    return (
      <SettingsPage
        user={state.user}
        onBack={() => setPage("jam")}
      />
    )
  }

  return (
    <JamPage
      user={state.user}
      onLogout={handleLogout}
      onSettings={() => setPage("settings")}
    />
  )
}
