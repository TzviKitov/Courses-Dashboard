import { NextResponse } from "next/server";
import { canCreateCourses } from "@/lib/auth/admin";
import { listLogosForPicker } from "@/lib/logos/library";
import { handleLogoUpload } from "@/lib/logos/upload";
import { getCurrentUser } from "@/lib/supabase/ssr";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/logos - Return logos library for course creators
export async function GET() {
  try {
    const logos = await listLogosForPicker();
    return NextResponse.json(logos);
  } catch (error) {
    console.error("Failed to load logos:", error);
    return NextResponse.json(
      { error: "Failed to load logos library" },
      { status: 500 }
    );
  }
}

// POST /api/logos - every staff member (guide or admin) can add a logo to the library.
// Removing a logo stays with admins (/api/admin/logos/[id]).
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user || !canCreateCourses(user)) {
    return NextResponse.json(
      { success: false, error: "רק צוות מחובר יכול להוסיף לוגו." },
      { status: user ? 403 : 401 }
    );
  }
  return handleLogoUpload(req, user.id);
}
