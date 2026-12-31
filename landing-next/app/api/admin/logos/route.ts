export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { requireAdminApi } from "@/lib/admin/require-admin";
import { listBrandLogosAdmin } from "@/lib/logos/library";
import { handleLogoUpload } from "@/lib/logos/upload";

export async function GET() {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  try {
    const result = await listBrandLogosAdmin();
    return Response.json({
      success: true,
      items: result.items,
      source: result.source,
      tableMissing: result.tableMissing,
    });
  } catch (error) {
    console.error("admin logos list:", error);
    return Response.json(
      { success: false, error: "לא ניתן לטעון את ספריית הלוגואים" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;
  return handleLogoUpload(req, gate.user.id);
}
