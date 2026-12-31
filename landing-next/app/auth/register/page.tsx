import Link from "next/link";
import { redirect as goTo } from "next/navigation";
import { RegisterForm } from "@/components/auth/RegisterForm";
import { sanitizeRedirectPath } from "@/lib/auth/guards";
import { getCurrentUser } from "@/lib/supabase/ssr";

export const metadata = {
  title: "הרשמת מדריך",
};

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string; error?: string }>;
}) {
  const params = await searchParams;
  const redirect = sanitizeRedirectPath(params.redirect || "/dashboard/my");
  // Already signed in: registering again only confuses. That page shows where they stand.
  if (await getCurrentUser()) goTo("/auth/pending");

  return (
    <main
      className="min-h-screen flex items-center justify-center p-4"
      style={{ background: "var(--brand-bg, #f8fafc)" }}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-6 shadow-sm"
        style={{
          background: "var(--brand-surface, #fff)",
          borderColor: "var(--brand-border, #e2e8f0)",
        }}
      >
        <h1 className="av-h2 mb-1">הרשמת מדריך</h1>
        <p className="text-sm mb-6" style={{ color: "var(--brand-text-muted)" }}>
          ממלאים שם, אימייל, נייד וסיסמה (לפחות 6 תווים). אחרי אישור מנהל אפשר להתחיל.
        </p>
        {params.error && (
          <p className="mb-4 text-sm text-red-600" role="alert">
            {params.error}
          </p>
        )}
        <RegisterForm redirectTo={redirect} />
        <p className="mt-6 text-center text-sm" style={{ color: "var(--brand-text-muted)" }}>
          כבר רשום?{" "}
          <Link
            href={`/auth/login?redirect=${encodeURIComponent(redirect)}`}
            className="font-medium underline"
            style={{ color: "var(--brand-accent)" }}
          >
            התחברות
          </Link>
        </p>
      </div>
    </main>
  );
}
