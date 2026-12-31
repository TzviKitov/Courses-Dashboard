import { notFound, redirect } from "next/navigation";
import { hashToken } from "@/lib/followups/tokens";
import { getSupabaseAdmin, isSupabaseDbEnabled } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const TABS: Record<string, string> = { "1": "accept", "2": "finish", "3": "follow" };

/**
 * Links from older mails. They used to open the form without signing in; now they lead to the
 * same activity inside the site, which asks to sign in. Old and expired links lead there too.
 */
export default async function OldFormLink({ params }: { params: Promise<{ token: string; form: string }> }) {
  const { token, form } = await params;
  const tab = TABS[form];
  if (!tab || !isSupabaseDbEnabled()) notFound();
  const { data } = await getSupabaseAdmin().from("form_access_tokens").select("landing_id").eq("token_hash", hashToken(token)).maybeSingle();
  redirect(data ? `/dashboard/my/${data.landing_id}/followup?tab=${tab}` : "/dashboard/my");
}
