import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";

/**
 * A guide invited at one address who entered from the invitation link with another account has two
 * mailboxes and one account. The invited address keeps pointing at that account: mail goes to both,
 * and adding, inviting or resetting a password by the old address reaches the same person.
 * The pairs come from the "claim_invite" audit records (kept by the retention job).
 */
export interface LinkedAccount {
  /** The address the invitation was sent to; its account is closed. */
  invitedEmail: string;
  /** The account that holds the permissions. */
  userId: string;
  email: string;
}

export async function linkedAccounts(): Promise<LinkedAccount[]> {
  if (!isSupabaseDbEnabled()) return [];
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("audit_events")
    .select("resource_id, metadata")
    .eq("metadata->>action", "claim_invite");
  if (error) throw new Error(error.message);
  const links: LinkedAccount[] = [];
  for (const row of data ?? []) {
    const from = (row.metadata as { from?: string } | null)?.from;
    if (!from || !row.resource_id) continue;
    const [old, current] = await Promise.all([
      admin.auth.admin.getUserById(from),
      admin.auth.admin.getUserById(row.resource_id),
    ]);
    const invitedEmail = old.data.user?.email?.toLowerCase();
    const email = current.data.user?.email?.toLowerCase();
    // an admin who re-opened the old account made it a separate one again
    if (!invitedEmail || !email || old.data.user?.app_metadata?.status !== "disabled") continue;
    links.push({ invitedEmail, userId: row.resource_id, email });
  }
  return links;
}

/** The account an invited address now belongs to, or null. Never throws. */
export async function accountForInvitedEmail(address: string): Promise<LinkedAccount | null> {
  const wanted = address.trim().toLowerCase();
  try {
    return (await linkedAccounts()).find((l) => l.invitedEmail === wanted) ?? null;
  } catch (e) {
    console.error("[linked-emails] lookup failed:", e);
    return null;
  }
}

/** Every address a message to `address` should reach: itself, plus the person's other one. */
export async function addressesFor(address: string): Promise<string[]> {
  const wanted = address.trim().toLowerCase();
  const out = [address];
  try {
    for (const l of await linkedAccounts()) {
      if (l.invitedEmail === wanted) out.push(l.email);
      else if (l.email === wanted) out.push(l.invitedEmail);
    }
  } catch (e) {
    // the mail itself must still go out
    console.error("[linked-emails] lookup failed:", e);
  }
  return out;
}
