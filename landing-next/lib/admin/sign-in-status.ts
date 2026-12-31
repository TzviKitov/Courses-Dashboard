/**
 * Has an invited guide ever signed in? An invitation link works once and only the newest link
 * for a person works, so people who opened an old link or got several invitations can be stuck.
 * The admin list uses this to show who is stuck ("never signed in") and who is fine.
 */

export type SignInState = "never" | "signed_in";

export function signInState(lastSignInAt: string | null | undefined): SignInState {
  return lastSignInAt ? "signed_in" : "never";
}

/** "היום", "אתמול", "לפני N ימים" or a date, in Hebrew. */
export function formatLastSignIn(lastSignInAt: string | null | undefined, now = new Date()): string {
  if (!lastSignInAt) return "עוד לא נכנס/ה";
  const then = new Date(lastSignInAt);
  if (Number.isNaN(then.getTime())) return "עוד לא נכנס/ה";
  const days = Math.floor((now.getTime() - then.getTime()) / 86_400_000);
  if (days <= 0) return "היום";
  if (days === 1) return "אתמול";
  if (days < 14) return `לפני ${days} ימים`;
  return then.toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem" });
}

/** How many accounts never signed in, out of the ones that can (everyone but pending requests). */
export function countNeverSignedIn(rows: { lastSignInAt?: string | null; status?: string | null; role?: string | null }[]): {
  never: number;
  total: number;
} {
  const relevant = rows.filter((r) => r.role !== "student" && r.status !== "pending");
  return { never: relevant.filter((r) => !r.lastSignInAt).length, total: relevant.length };
}
