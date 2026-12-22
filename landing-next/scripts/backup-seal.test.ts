import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { openBackup, sealBackup } from "../lib/backup/seal";
import { BACKUP_PUBLIC_KEY } from "../lib/backup/public-key";

const pair = () =>
  generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

describe("backup encryption", () => {
  const data = Buffer.from(JSON.stringify({ name: "שירי", rows: "x".repeat(5000) }));

  it("opens with the matching private key only", () => {
    const mine = pair();
    const sealed = sealBackup(data, mine.publicKey);
    assert.deepEqual(openBackup(sealed, mine.privateKey), data);
    assert.throws(() => openBackup(sealed, pair().privateKey));
    assert.ok(!sealed.includes(Buffer.from("שירי")));
  });

  it("refuses a changed file", () => {
    const mine = pair();
    const sealed = sealBackup(data, mine.publicKey);
    sealed[sealed.length - 1] ^= 1;
    assert.throws(() => openBackup(sealed, mine.privateKey));
  });

  it("has a usable public key", () => {
    assert.ok(sealBackup(data, BACKUP_PUBLIC_KEY).length > 0);
  });
});
