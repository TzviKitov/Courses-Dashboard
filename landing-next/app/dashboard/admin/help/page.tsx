import { DashboardShell } from "@/components/dashboard";
import { AdminSubNav } from "@/components/dashboard/AdminSubNav";
import { HelpWalkthrough } from "@/components/dashboard/HelpWalkthrough";
import { ADMIN_VIDEO } from "@/lib/help/guides";

export const metadata = { title: "הדרכה למנהל/ת" };

export default function AdminHelpPage() {
  return (
    <DashboardShell title={ADMIN_VIDEO.title}>
      <AdminSubNav />
      <p className="mb-4">{ADMIN_VIDEO.intro}</p>
      <HelpWalkthrough video={ADMIN_VIDEO} />
    </DashboardShell>
  );
}
