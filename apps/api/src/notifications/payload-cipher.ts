import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const VERSION = 1;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

function keyFromEnvironment(value: string | undefined): Buffer {
  if (!value) throw new Error("Notification encryption is not configured.");
  const key = Buffer.from(value, "base64");
  if (key.length !== 32) throw new Error("NOTIFICATION_ENCRYPTION_KEY must encode 32 bytes.");
  return key;
}

export function encryptNotificationPayload(value: unknown): Buffer {
  const key = keyFromEnvironment(process.env.NOTIFICATION_ENCRYPTION_KEY);
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(value), "utf8")),
    cipher.final(),
  ]);
  return Buffer.concat([Buffer.from([VERSION]), nonce, cipher.getAuthTag(), encrypted]);
}

export function decryptNotificationPayload<T>(payload: Uint8Array): T {
  const key = keyFromEnvironment(process.env.NOTIFICATION_ENCRYPTION_KEY);
  const data = Buffer.from(payload);
  if (data.length < 1 + NONCE_BYTES + TAG_BYTES || data[0] !== VERSION) {
    throw new Error("Notification payload format is invalid.");
  }
  const nonce = data.subarray(1, 1 + NONCE_BYTES);
  const tag = data.subarray(1 + NONCE_BYTES, 1 + NONCE_BYTES + TAG_BYTES);
  const ciphertext = data.subarray(1 + NONCE_BYTES + TAG_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8")) as T;
}
