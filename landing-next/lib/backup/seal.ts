import { constants, createCipheriv, createDecipheriv, privateDecrypt, publicEncrypt, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

/**
 * File layout: "ABY1" | 2 bytes key length | wrapped AES key | 12 bytes IV | 16 bytes tag | data.
 * The data is gzipped, then AES-256-GCM. Only the holder of the private key can open it.
 */
const MAGIC = Buffer.from("ABY1");
const OAEP = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" };

export function sealBackup(data: Buffer, publicKey: string): Buffer {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(gzipSync(data)), cipher.final()]);
  const wrapped = publicEncrypt({ key: publicKey, ...OAEP }, key);
  const length = Buffer.alloc(2);
  length.writeUInt16BE(wrapped.length);
  return Buffer.concat([MAGIC, length, wrapped, iv, cipher.getAuthTag(), body]);
}

export function openBackup(sealed: Buffer, privateKey: string): Buffer {
  if (!sealed.subarray(0, 4).equals(MAGIC)) throw new Error("Not a backup file");
  const keyEnd = 6 + sealed.readUInt16BE(4);
  const key = privateDecrypt({ key: privateKey, ...OAEP }, sealed.subarray(6, keyEnd));
  const decipher = createDecipheriv("aes-256-gcm", key, sealed.subarray(keyEnd, keyEnd + 12));
  decipher.setAuthTag(sealed.subarray(keyEnd + 12, keyEnd + 28));
  return gunzipSync(Buffer.concat([decipher.update(sealed.subarray(keyEnd + 28)), decipher.final()]));
}
