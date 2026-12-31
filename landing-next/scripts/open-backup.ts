/** npx tsx scripts/open-backup.ts <private-key.pem> <backup.aby> : writes <backup>.json next to the file. */
import { readFileSync, writeFileSync } from "node:fs";
import { openBackup } from "../lib/backup/seal";

const [keyPath, file] = process.argv.slice(2);
if (!keyPath || !file) throw new Error("Usage: open-backup.ts <private-key.pem> <backup.aby>");
writeFileSync(`${file}.json`, openBackup(readFileSync(file), readFileSync(keyPath, "utf8")));
console.log(`Wrote ${file}.json`);
