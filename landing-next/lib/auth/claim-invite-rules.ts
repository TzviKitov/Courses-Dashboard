/** When may an invitation move to another account? Kept free of imports so it can be tested. */
export function canClaimInvite(opts: {
  invitedUser: { last_sign_in_at?: string | null; user_metadata?: Record<string, unknown> | null };
  invited: { role: string; status: string };
  mine: { status: string } | null;
}): boolean {
  const { invitedUser, invited, mine } = opts;
  // Only a guide or admin invitation that is still open.
  if (invited.status !== "active" || (invited.role !== "instructor" && invited.role !== "admin")) return false;
  // Nobody ever finished signing in to it (same rule as the welcome page).
  if (invitedUser.last_sign_in_at && invitedUser.user_metadata?.needs_password !== true) return false;
  // A disabled person does not come back through an invitation.
  return mine?.status !== "disabled";
}
