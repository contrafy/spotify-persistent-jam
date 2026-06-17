import { Hono } from "hono"
import { hostname } from "os"

const PORT = parseInt(process.env.HOST_AGENT_PORT ?? "4330", 10)

const app = new Hono()

app.get("/health", (c) =>
  c.json({
    ok: true,
    service: "jam-host-agent",
    host: hostname(),
    uptime: process.uptime(),
  })
)

app.get("/info", (c) =>
  c.json({
    hostname: hostname(),
    platform: process.platform,
    arch: process.arch,
  })
)

// Optional: open Spotify locally (macOS/Linux only)
app.post("/open-spotify", async (c) => {
  const platform = process.platform
  try {
    if (platform === "darwin") {
      Bun.spawn(["open", "-a", "Spotify"])
    } else if (platform === "linux") {
      Bun.spawn(["spotify"])
    } else if (platform === "win32") {
      Bun.spawn(["cmd", "/c", "start", "spotify:"])
    }
    return c.json({ ok: true })
  } catch (e) {
    return c.json({ ok: false, error: String(e) }, 500)
  }
})

const server = Bun.serve({
  port: PORT,
  fetch: app.fetch,
})

console.log(`[host-agent] Listening on http://localhost:${server.port}`)
