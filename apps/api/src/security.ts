import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function encryptionKey(): Buffer {
  const raw = process.env.CREDENTIALS_ENCRYPTION_KEY;
  if (!raw || !/^[a-fA-F0-9]{64}$/.test(raw)) {
    throw new Error("CREDENTIALS_ENCRYPTION_KEY must be a 32-byte hex value");
  }
  return Buffer.from(raw, "hex");
}

export function encryptSecret(plainText: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  return {
    secretCiphertext: ciphertext.toString("base64"),
    secretIv: iv.toString("base64"),
    secretTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptSecret(input: {
  secretCiphertext: string;
  secretIv: string;
  secretTag: string;
}) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    Buffer.from(input.secretIv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(input.secretTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(input.secretCiphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}
