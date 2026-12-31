import Link from "next/link";
import { followText, overviewOrder, type Participant } from "@/lib/followups/model";

const Chip = ({ text, bg, color = "#2B2418" }: { text: string; bg: string; color?: string }) => (
  <span className="inline-block rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: bg, color }}>{text}</span>
);
const yes = (t: string) => <Chip text={t} bg="#DCEFD9" color="#1F5129" />;
const no = (t: string) => <Chip text={t} bg="#F4D3C8" color="#7A2410" />;
const dash = <Chip text="—" bg="#EEE6CF" color="#5A4E33" />;

/** Where everyone of an activity stands, on one table. A name opens the participant card. */
export function OverviewTable({ landingId, people }: { landingId: string; people: Participant[] }) {
  if (people.length === 0) return null;
  const count = (f: (p: Participant) => boolean) => people.filter(f).length;
  return (
    <section className="space-y-2" aria-label="התמונה הכללית">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold" style={{ color: "var(--brand-text)" }}>התמונה הכללית</h2>
        <span className="text-xs" style={{ color: "var(--brand-text-muted)" }}>
          {people.length} נרשמו · {count((p) => p.acceptance_status === "accepted")} התקבלו · {count((p) => p.completion_status === "completed")} סיימו · {count((p) => Boolean(p.followup_outcomes?.some((o) => o !== "לא יודעים")) || p.placement_status === true)} בהשמה/המשך
        </span>
      </div>
      <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: "var(--brand-border)", background: "var(--brand-surface)" }}>
        <table className="w-full text-sm">
          <thead style={{ background: "var(--brand-accent-soft)" }}>
            <tr>
              {["שם", "התקבל/ה", "סיים/ה", "השמה/המשך"].map((h) => <th key={h} className="p-2 text-right text-xs">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {overviewOrder(people).map((p) => (
              <tr key={p.id} className="border-t" style={{ borderColor: "var(--brand-border)" }}>
                <td className="p-2">
                  <Link href={`/dashboard/my/${landingId}/registrants/${p.id}`} className="underline font-semibold" style={{ color: "var(--brand-accent)" }}>{p.full_name}</Link>
                </td>
                <td className="p-2">{p.acceptance_status === "accepted" ? yes("✓") : p.acceptance_status === "rejected" ? no("✗") : dash}</td>
                <td className="p-2">{p.completion_status === "completed" ? yes("✓") : p.completion_status === "dropped" ? no("נשר/ה") : dash}</td>
                <td className="p-2">{followText(p) ? yes(followText(p)) : dash}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
