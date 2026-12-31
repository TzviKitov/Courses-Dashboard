import type { User } from "@supabase/supabase-js";
import { roleRank } from "@/lib/admin/elevate-account";
import { ensureProfile, getProfile, syncAuthAppMetadata, updateProfile } from "@/lib/auth/profiles";
import { readWelcomeToken } from "@/lib/auth/welcome-token";
import { persistAudit } from "@/lib/security/audit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { canClaimInvite } from "@/lib/auth/claim-invite-rules";

/**
 * Someone opened their invitation link and chose Google with a different address than the invited
 * one. The invitation (role, permissions, courses) moves to the account they came in with, once,
 * and the invited account that nobody ever used is disabled so the link cannot be used again.
 */
export async function claimInvite(token: string, user: User): Promise<boolean> {
  const invitedId = readWelcomeToken(token);
  if (!invitedId || invitedId === user.id) return false;

  const admin = getSupabaseAdmin();
  const { data } = await admin.auth.admin.getUserById(invitedId);
  const invited = await getProfile(invitedId);
  const mine = await getProfile(user.id);
  if (!data.user || !invited || !canClaimInvite({ invitedUser: data.user, invited, mine })) return false;

  // Close the invitation first: if this fails nothing was given.
  if (!(await updateProfile(invitedId, { status: "disabled" }))) return false;

  const role = mine && roleRank(mine.role) > roleRank(invited.role) ? mine.role : invited.role;
  const name =
    mine?.display_name || invited.display_name || (user.user_metadata?.full_name as string | undefined) || null;
  if (!mine) {
    await ensureProfile({ userId: user.id, displayName: name, role, status: "active", createdVia: "admin_invite" });
  }
  const updated = await updateProfile(user.id, {
    role,
    status: "active",
    display_name: name,
    phone: mine?.phone || invited.phone,
    organization_id: mine?.organization_id || invited.organization_id,
    can_view_all_learners: invited.can_view_all_learners || Boolean(mine?.can_view_all_learners),
    can_export_registrants: invited.can_export_registrants,
    can_view_sensitive_notes: invited.can_view_sensitive_notes,
    can_export_sensitive_notes: invited.can_export_sensitive_notes,
  });
  if (!updated) {
    await updateProfile(invitedId, { status: "active" });
    return false;
  }
  await syncAuthAppMetadata(user.id, role, "active");

  // Anything already assigned to the invited account follows the person.
  const { error: ownErr } = await admin.from("landings").update({ owner_id: user.id }).eq("owner_id", invitedId);
  const { data: co } = await admin.from("landing_instructors").select("landing_id").eq("user_id", invitedId);
  let coFailed = false;
  for (const row of co ?? []) {
    const { error } = await admin
      .from("landing_instructors")
      .upsert({ landing_id: row.landing_id, user_id: user.id }, { onConflict: "landing_id,user_id" });
    if (error) coFailed = true;
  }
  if (ownErr || coFailed) console.error("[claim-invite] courses were not fully moved", invitedId, user.id);
  // The closed invitation leaves the co-guide lists, or the same person shows there twice.
  else if (co?.length) await admin.from("landing_instructors").delete().eq("user_id", invitedId);

  // awaited: this record is what links the invited address to this account (lib/auth/linked-emails)
  await persistAudit({
    actorId: user.id,
    action: "role_change",
    resourceType: "profile",
    resourceId: user.id,
    metadata: { action: "claim_invite", from: invitedId, role },
  });
  return true;
}
