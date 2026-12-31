import { logAuditEvent } from "@/lib/security/audit";

export async function POST(req: Request) {
  let body: { email?: string; result?: "ok" | "fail" };
  try {
    body = await req.json();
  } catch {
    return Response.json({ success: false }, { status: 400 });
  }
  const email = (body.email || "").trim().toLowerCase();

  if (body.result === "fail") {
    logAuditEvent({
      action: "login_failure",
      metadata: { emailHash: email ? email.slice(0, 3) : null },
      req,
    });
  }

  return Response.json({ success: true });
}
