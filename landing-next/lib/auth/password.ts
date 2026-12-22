/**
 * Password strength rules for instructor / email sign-up.
 */

export const PASSWORD_REQUIREMENTS = [
  { id: "length", label: "לפחות 6 תווים", test: (p: string) => p.length >= 6 },
] as const;

export function validatePassword(password: string): {
  ok: boolean;
  failed: string[];
} {
  const failed = PASSWORD_REQUIREMENTS.filter((r) => !r.test(password)).map(
    (r) => r.label
  );
  return { ok: failed.length === 0, failed };
}
