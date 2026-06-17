import { describe, it, expect, beforeEach } from "bun:test"

// Test token encryption/decryption without real config
// We inline the logic to avoid config.ts side effects requiring real env vars

import { createCipheriv, createDecipheriv, randomBytes, createHash } from "crypto"

const ALGORITHM = "aes-256-gcm"
const IV_LENGTH = 12

function deriveKey(secret: string): Buffer {
  return createHash("sha256").update(secret).digest()
}

function encrypt(plaintext: string, secret: string): string {
  const key = deriveKey(secret)
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`
}

function decrypt(ciphertext: string, secret: string): string {
  const [ivHex, tagHex, encHex] = ciphertext.split(":")
  const key = deriveKey(secret)
  const iv = Buffer.from(ivHex, "hex")
  const tag = Buffer.from(tagHex, "hex")
  const encrypted = Buffer.from(encHex, "hex")
  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)
  return decipher.update(encrypted, undefined, "utf8") + decipher.final("utf8")
}

describe("token encryption", () => {
  const secret = "my-32-byte-minimum-secret-string!!"

  it("encrypts and decrypts round-trip correctly", () => {
    const original = "spotify-access-token-abc123"
    const ciphertext = encrypt(original, secret)
    const decrypted = decrypt(ciphertext, secret)
    expect(decrypted).toBe(original)
  })

  it("produces different ciphertext each invocation (random IV)", () => {
    const token = "same-token"
    const c1 = encrypt(token, secret)
    const c2 = encrypt(token, secret)
    expect(c1).not.toBe(c2)
  })

  it("decrypted value matches original after multiple round-trips", () => {
    const tokens = ["BQA1x2y", "AQD...", "long-refresh-token-xyz-" + "a".repeat(200)]
    for (const token of tokens) {
      expect(decrypt(encrypt(token, secret), secret)).toBe(token)
    }
  })

  it("throws on tampered ciphertext", () => {
    const ciphertext = encrypt("secret-data", secret)
    const parts = ciphertext.split(":")
    // corrupt the payload
    const corrupted = `${parts[0]}:${parts[1]}:0000${parts[2].slice(4)}`
    expect(() => decrypt(corrupted, secret)).toThrow()
  })

  it("throws on wrong secret", () => {
    const ciphertext = encrypt("my-token", secret)
    expect(() => decrypt(ciphertext, "wrong-secret-value-that-is-32-bytes")).toThrow()
  })

  it("rejects malformed ciphertext", () => {
    expect(() => decrypt("not-a-valid-format", secret)).toThrow()
  })
})
