export function LoginPage() {
  return (
    <div className="min-h-screen bg-spotify-dark flex items-center justify-center">
      <div className="text-center max-w-md px-6">
        <div className="mb-8">
          <div className="text-6xl mb-4">🎵</div>
          <h1 className="text-4xl font-bold text-white mb-2">Persistent Jam</h1>
          <p className="text-spotify-text text-lg">
            A shared Spotify queue for your group
          </p>
        </div>

        <div className="bg-spotify-gray rounded-xl p-6 mb-6 text-left space-y-3">
          <h2 className="text-white font-semibold">How it works</h2>
          <ul className="text-spotify-text text-sm space-y-2">
            <li>&#8226; Sign in with your Spotify account</li>
            <li>&#8226; Everyone in the group joins the same shared queue</li>
            <li>&#8226; Search and add tracks — others see them instantly</li>
            <li>&#8226; One <span className="text-spotify-green font-medium">Premium host account</span> must be active for playback control</li>
            <li>&#8226; The queue persists across reloads and restarts</li>
          </ul>
        </div>

        <a
          href="/auth/spotify/login"
          className="inline-block bg-spotify-green text-black font-bold px-8 py-3 rounded-full text-lg hover:scale-105 transition-transform"
        >
          Sign in with Spotify
        </a>

        <p className="text-xs text-spotify-lightgray mt-4">
          This app uses the official Spotify Web API. Your credentials are stored securely on the local server.
        </p>
      </div>
    </div>
  )
}
