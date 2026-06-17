import { Hono } from "hono"
import { cors } from "hono/cors"
import { logger } from "hono/logger"
import { config } from "./config.ts"
import { runMigrations } from "./db/migrate.ts"
import { seed } from "./db/seed.ts"
import { authRoutes, meRoutes } from "./routes/auth.ts"
import { tenantRoutes } from "./routes/tenant.ts"
import { deviceRoutes } from "./routes/devices.ts"
import { searchRoutes } from "./routes/search.ts"
import { queueRoutes } from "./routes/queue.ts"
import { playbackRoutes } from "./routes/playback.ts"
import { startReconciler } from "./lib/reconciler.ts"
import { db } from "./db/client.ts"
import { tenants } from "./db/schema.ts"

// Bootstrap DB
runMigrations()
await seed()

// Get all tenant IDs for reconciler
const allTenants = db.select({ id: tenants.id }).from(tenants).all()
const tenantIds = allTenants.map((t) => t.id)

const app = new Hono()

// ─── Global middleware ────────────────────────────────────────────────────────

app.use("*", logger())

app.use(
  "*",
  cors({
    origin: config.webBaseUrl,
    credentials: true,
    allowHeaders: ["Content-Type"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  })
)

// ─── Health ───────────────────────────────────────────────────────────────────

app.get("/health", (c) => c.json({ ok: true, service: "jam-api" }))

// ─── Routes ───────────────────────────────────────────────────────────────────

app.route("/auth", authRoutes)
app.route("/api/me", meRoutes)
app.route("/api/tenant", tenantRoutes)
app.route("/api/spotify/devices", deviceRoutes)
app.route("/api/search", searchRoutes)
app.route("/api/queue", queueRoutes)
app.route("/api/playback", playbackRoutes)

// ─── Error handler ────────────────────────────────────────────────────────────

app.onError((err, c) => {
  console.error("[error]", err)
  return c.json({ error: "Internal server error" }, 500)
})

app.notFound((c) => c.json({ error: "Not found" }, 404))

// ─── Start ────────────────────────────────────────────────────────────────────

startReconciler(tenantIds)

const server = Bun.serve({
  port: config.apiPort,
  fetch: app.fetch,
})

console.log(`[api] Listening on http://localhost:${server.port}`)
