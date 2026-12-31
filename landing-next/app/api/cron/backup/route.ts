import { requireAdminApi } from "@/lib/admin/require-admin";
import { runBackup } from "@/lib/backup/run";
import { logAuditEvent } from "@/lib/security/audit";
import { assertRateLimit, RateLimitError, rateLimitResponse } from "@/lib/security/rate-limit";
import { isSupabaseDbEnabled } from "@/lib/supabase/server";

/** Downloading every uploaded file takes more than the default minute. */
export const maxDuration = 300;

async function backup(files: boolean, dedupe: boolean) {
  if (!isSupabaseDbEnabled()) {
    return Response.json({ success: false, error: "DB disabled" }, { status: 503 });
  }
  try {
    const result = await runBackup({ files, dedupe });
    return Response.json({ success: true, cronReady: Boolean(process.env.CRON_SECRET), ...result });
  } catch (e) {
    const message = e instanceof Error ? e.message : "backup failed";
    console.error("[backup] failed:", e);
    logAuditEvent({ action: "security_alert", metadata: { alerts: [`backup failed: ${message}`] } });
    return Response.json({ success: false, error: message }, { status: 500 });
  }
}

/** GET: nightly (Vercel cron). Data every night, uploaded files on Sundays. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  return backup(new Date().getUTCDay() === 0, true);
}

/** POST: an admin runs a backup now. It goes to the same fixed mailbox. ?files=1 adds the files. */
export async function POST(req: Request) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;
  try {
    await assertRateLimit({ bucket: "admin_backup", key: gate.user.id, max: 3, windowSec: 3600 });
  } catch (err) {
    if (err instanceof RateLimitError) return rateLimitResponse(err);
    throw err;
  }
  return backup(new URL(req.url).searchParams.get("files") === "1", false);
}
