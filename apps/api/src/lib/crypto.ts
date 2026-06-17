import { createCipheriv, createDecipheriv, randomBytes, createHash } from "crypto"
import { config } from "../config.ts"

const ALGORITHM = "aes-256-gcm"
const IV_LENGTH = 12
const TAG_LENGTH = 16

// Derive a 32-byte key from the secret (allows secrets of any length)
function deriveKey(secret: string): Buffer {
  return createHash("sha256").update(secret).digest()
}

export function encrypt(plaintext: string): string {
  const key = deriveKey(config.tokenEncryptionSecret)
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, key, iv)

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ])
  const tag = cipher.getAuthTag()

  // Format: iv:tag:ciphertext (all hex)
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`
}

export function decrypt(ciphertext: string): string {
  const [ivHex, tagHex, encHex] = ciphertext.split(":")
  if (!ivHex || !tagHex || !encHex) {
    throw new Error("Invalid encrypted token format")
  }

  const key = deriveKey(config.tokenEncryptionSecret)
  const iv = Buffer.from(ivHex, "hex")
  const tag = Buffer.from(tagHex, "hex")
  const encrypted = Buffer.from(encHex, "hex")

  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)

  return decipher.update(encrypted, undefined, "utf8") + decipher.final("utf8")
}
