import { useQueue } from "../hooks/useQueue.ts"
import { usePlayback } from "../hooks/usePlayback.ts"
import { NowPlaying } from "../components/NowPlaying.tsx"
import { SearchBox } from "../components/SearchBox.tsx"
import { QueueList } from "../components/QueueList.tsx"
import type { MeResponse } from "../lib/api.ts"
import { useState } from "react"

type Props = {
  user: MeResponse
  onLogout: () => void
  onSettings: () => void
}

export function JamPage({ user, onLogout, onSettings }: Props) {
  const { queue, loading: queueLoading, refetch: refetchQueue } = useQueue()
  const { playback, refetch: refetchPlayback } = usePlayback()
  const [activeTab, setActiveTab] = useState<"queue" | "history">("queue")

  const handleRefresh = () => {
    refetchQueue()
    refetchPlayback()
  }

  return (
    <div className="min-h-screen bg-spotify-dark">
      {/* Header */}
      <header className="bg-spotify-black border-b border-spotify-gray sticky top-0 z-10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-xl">🎵</span>
            <h1 className="font-bold text-white">Persistent Jam</h1>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={onSettings}
              className="text-spotify-text hover:text-white text-sm"
            >
              Settings
            </button>
            <div className="flex items-center gap-2">
              {user.imageUrl && (
                <img
                  src={user.imageUrl}
                  alt=""
                  className="w-7 h-7 rounded-full"
                />
              )}
              <span className="text-sm text-spotify-text">{user.displayName}</span>
              <button
                onClick={onLogout}
                className="text-xs text-spotify-lightgray hover:text-white ml-1"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        {/* Now Playing */}
        <section>
          <h2 className="text-xs font-bold text-spotify-text uppercase tracking-wider mb-3">
            Now Playing
          </h2>
          <NowPlaying
            playback={playback}
            isPlaying={playback?.isPlaying ?? false}
            onRefresh={handleRefresh}
          />
        </section>

        {/* Search */}
        <section>
          <h2 className="text-xs font-bold text-spotify-text uppercase tracking-wider mb-3">
            Add to Queue
          </h2>
          <div className="bg-spotify-black rounded-lg p-4">
            <SearchBox onAdd={refetchQueue} />
          </div>
        </section>

        {/* Queue / History tabs */}
        <section>
          <div className="flex gap-4 border-b border-spotify-gray mb-4">
            <button
              onClick={() => setActiveTab("queue")}
              className={`pb-2 text-sm font-semibold border-b-2 transition-colors ${
                activeTab === "queue"
                  ? "border-white text-white"
                  : "border-transparent text-spotify-text hover:text-white"
              }`}
            >
              Queue
              {(queue?.queued.length ?? 0) > 0 && (
                <span className="ml-1.5 bg-spotify-lightgray text-xs px-1.5 py-0.5 rounded-full">
                  {queue?.queued.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`pb-2 text-sm font-semibold border-b-2 transition-colors ${
                activeTab === "history"
                  ? "border-white text-white"
                  : "border-transparent text-spotify-text hover:text-white"
              }`}
            >
              Recently Played
            </button>
          </div>

          {queueLoading ? (
            <div className="text-center py-8 text-spotify-text">Loading queue...</div>
          ) : activeTab === "queue" ? (
            <QueueList items={queue?.queued ?? []} onRefresh={refetchQueue} />
          ) : (
            <div className="space-y-1">
              {(queue?.recentlyPlayed ?? []).length === 0 ? (
                <p className="text-center py-8 text-spotify-text">No tracks played yet</p>
              ) : (
                (queue?.recentlyPlayed ?? []).map((item) => (
                  <div key={item.id} className="flex items-center gap-3 p-2 rounded opacity-60">
                    {item.albumImageUrl ? (
                      <img src={item.albumImageUrl} alt="" className="w-10 h-10 rounded flex-shrink-0" />
                    ) : (
                      <div className="w-10 h-10 bg-spotify-lightgray rounded flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate">{item.trackName}</p>
                      <p className="text-xs text-spotify-text truncate">
                        {item.artistNames.join(", ")}
                      </p>
                    </div>
                    <span className="text-xs text-spotify-lightgray">
                      {item.status === "skipped" ? "Skipped" : "Played"}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
