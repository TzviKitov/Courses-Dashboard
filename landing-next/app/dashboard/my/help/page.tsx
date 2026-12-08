import { DashboardShell } from "@/components/dashboard";
import { HelpWalkthrough } from "@/components/dashboard/HelpWalkthrough";
import { GUIDE_VIDEO } from "@/lib/help/guides";

export const metadata = { title: "הדרכה למדריך/ה" };

export default function GuideHelpPage() {
  return (
    <DashboardShell title={GUIDE_VIDEO.title}>
      <p className="mb-4">{GUIDE_VIDEO.intro}</p>
      <HelpWalkthrough video={GUIDE_VIDEO} />
    </DashboardShell>
  );
}
