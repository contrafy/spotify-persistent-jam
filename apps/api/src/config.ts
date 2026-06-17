import { z } from "zod"

const EnvSchema = z.object({
  APP_BASE_URL: z.string().url().default("http://localhost:4320"),
  WEB_BASE_URL: z.string().url().default("http://localhost:4310"),
  API_PORT: z.coerce.number().default(4320),
  DATABASE_URL: z.string().default("file:./data/app.db"),
  SPOTIFY_CLIENT_ID: z.string().min(1),
  SPOTIFY_CLIENT_SECRET: z.string().min(1),
  SPOTIFY_REDIRECT_URI: z
    .string()
    .url()
    .default("http://localhost:4320/auth/spotify/callback"),
  SESSION_SECRET: z.string().min(32),
  TOKEN_ENCRYPTION_SECRET: z.string().min(32),
  DEFAULT_TENANT_NAME: z.string().default("Office Jam"),
  RECONCILER_INTERVAL_MS: z.coerce.number().default(5000),
})

function loadConfig() {
  const result = EnvSchema.safeParse(process.env)
  if (!result.success) {
    const missing = result.error.issues
      .map((i) => `  ${i.path.join(".")}: ${i.message}`)
      .join("\n")
    console.error(`[config] Invalid environment variables:\n${missing}`)
    process.exit(1)
  }
  return {
    appBaseUrl: result.data.APP_BASE_URL,
    webBaseUrl: result.data.WEB_BASE_URL,
    apiPort: result.data.API_PORT,
    databaseUrl: result.data.DATABASE_URL,
    spotifyClientId: result.data.SPOTIFY_CLIENT_ID,
    spotifyClientSecret: result.data.SPOTIFY_CLIENT_SECRET,
    spotifyRedirectUri: result.data.SPOTIFY_REDIRECT_URI,
    sessionSecret: result.data.SESSION_SECRET,
    tokenEncryptionSecret: result.data.TOKEN_ENCRYPTION_SECRET,
    defaultTenantName: result.data.DEFAULT_TENANT_NAME,
    reconcilerIntervalMs: result.data.RECONCILER_INTERVAL_MS,
  }
}

export type Config = ReturnType<typeof loadConfig>
export const config = loadConfig()
