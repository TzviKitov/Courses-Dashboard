import { sendEmail } from "@/lib/email/provider";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { BACKUP_PUBLIC_KEY } from "./public-key";
import { sealBackup } from "./seal";

/** The organisation's own mailbox. Fixed here so a request can never send data elsewhere. */
const BACKUP_TO = "abuyoyo.curses@gmail.com";
const PAGE = 1000;
/** Raw bytes per files email. Stays under the mail size limit after encoding. */
const FILES_PART = 15 * 1024 * 1024;
const FILE_MAX = 24 * 1024 * 1024;

type Spec = { definitions?: Record<string, { properties?: Record<string, { description?: string }> }> };

/** Every table the API exposes, with its primary key, so a new table is never forgotten. */
async function listTables(): Promise<{ name: string; keys: string[] }[]> {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "").trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const res = await fetch(`${url}/rest/v1/`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`table list failed (${res.status})`);
  const spec = (await res.json()) as Spec;
  const tables = Object.entries(spec.definitions ?? {}).map(([name, def]) => ({
    name,
    keys: Object.entries(def.properties ?? {})
      .filter(([, p]) => p.description?.includes("<pk/>"))
      .map(([column]) => column),
  }));
  if (!tables.some((t) => t.name === "profiles")) throw new Error("table list is missing profiles");
  return tables;
}

async function dumpDatabase() {
  const admin = getSupabaseAdmin();
  const tables: Record<string, unknown[]> = {};
  for (const { name, keys } of await listTables()) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      let query = admin.from(name).select("*");
      for (const column of keys) query = query.order(column);
      const { data, error } = await query.range(from, from + PAGE - 1);
      if (error) throw new Error(`${name}: ${error.message}`);
      rows.push(...(data ?? []));
      if ((data ?? []).length < PAGE) break;
    }
    tables[name] = rows;
  }
  const users: unknown[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`users: ${error.message}`);
    users.push(...data.users);
    if (data.users.length < 200) break;
  }
  return { createdAt: new Date().toISOString(), tables, users };
}

async function mail(filename: string, content: Buffer, summary: string, idempotencyKey?: string) {
  const sent = await sendEmail({
    to: BACKUP_TO,
    subject: `גיבוי אבויויו: ${filename}`,
    html: `<div dir="rtl">גיבוי מוצפן. לא למחוק.<br/>${summary}</div>`,
    text: `גיבוי מוצפן. לא למחוק.\n${summary}`,
    attachments: [{ filename, content }],
    idempotencyKey,
  });
  if (!sent.ok || sent.skipped) throw new Error(sent.error ?? "email not sent");
}

/** A few requests at a time: one by one is too slow, all at once floods the storage API. */
async function inBatches<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += 8) {
    results.push(...(await Promise.all(items.slice(i, i + 8).map(work))));
  }
  return results;
}

async function listFiles(bucket: string, prefix = ""): Promise<{ path: string; size: number }[]> {
  const storage = getSupabaseAdmin().storage.from(bucket);
  const found: { path: string; size: number }[] = [];
  const folders: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await storage.list(prefix, { limit: PAGE, offset });
    if (error) throw new Error(`${bucket}: ${error.message}`);
    for (const item of data ?? []) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      // A folder has no id.
      if (!item.id) folders.push(path);
      else found.push({ path, size: Number(item.metadata?.size ?? 0) });
    }
    if ((data ?? []).length < PAGE) break;
  }
  for (const inside of await inBatches(folders, (folder) => listFiles(bucket, folder))) found.push(...inside);
  return found;
}

async function backupFiles(day: string, dedupe: boolean) {
  const admin = getSupabaseAdmin();
  const { data: buckets, error } = await admin.storage.listBuckets();
  if (error) throw new Error(`buckets: ${error.message}`);
  const groups: { bucket: string; path: string }[][] = [[]];
  let size = 0;
  const skipped: string[] = [];
  for (const bucket of buckets ?? []) {
    for (const file of await listFiles(bucket.name)) {
      if (file.size > FILE_MAX) {
        skipped.push(`${bucket.name}/${file.path}`);
        continue;
      }
      if (size + file.size > FILES_PART && groups[groups.length - 1].length > 0) {
        groups.push([]);
        size = 0;
      }
      groups[groups.length - 1].push({ bucket: bucket.name, path: file.path });
      size += file.size;
    }
  }
  let parts = 0;
  let count = 0;
  for (const group of groups) {
    if (group.length === 0) continue;
    const files = await inBatches(group, async ({ bucket, path }) => {
      const { data, error: downloadError } = await admin.storage.from(bucket).download(path);
      if (downloadError) throw new Error(`${bucket}/${path}: ${downloadError.message}`);
      return { bucket, path, base64: Buffer.from(await data.arrayBuffer()).toString("base64") };
    });
    parts += 1;
    count += files.length;
    const sealed = sealBackup(Buffer.from(JSON.stringify({ files })), BACKUP_PUBLIC_KEY);
    await mail(
      `files-${day}-part${parts}.aby`,
      sealed,
      `${files.length} קבצים`,
      dedupe ? `backup-files-${day}-${parts}` : undefined
    );
  }
  return { count, parts, skipped };
}

export async function runBackup(opts: { files: boolean; dedupe: boolean }) {
  const day = new Date().toISOString().slice(0, 10);
  const dump = await dumpDatabase();
  const rows = Object.values(dump.tables).reduce((sum, t) => sum + t.length, 0);
  const summary = `${Object.keys(dump.tables).length} טבלאות, ${rows} שורות, ${dump.users.length} משתמשים`;
  const sealed = sealBackup(Buffer.from(JSON.stringify(dump)), BACKUP_PUBLIC_KEY);
  await mail(`data-${day}.aby`, sealed, summary, opts.dedupe ? `backup-data-${day}` : undefined);
  const files = opts.files ? await backupFiles(day, opts.dedupe) : null;
  return {
    tables: Object.keys(dump.tables).length,
    rows,
    users: dump.users.length,
    bytes: sealed.length,
    files,
  };
}
