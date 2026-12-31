"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_SUPPLIERS, cleanSuppliers, sameValue, type Supplier } from "@/lib/followups/model";
import { Choice, border, panel, strong, type Save } from "./fields";

const EMPTY: Supplier = { name: "", what: "", contact: "", opinion: "" };
const FIELDS: { key: Exclude<keyof Supplier, "rating">; label: string; long?: boolean }[] = [
  { key: "name", label: "שם הספק" },
  { key: "what", label: "מה העביר" },
  { key: "contact", label: "איש קשר, טלפון ומייל" },
  { key: "opinion", label: "חוות דעת על הספק", long: true },
];

/** The outside suppliers of an activity: as many as there were, saved together. */
export function Suppliers({ value, save }: { value: Supplier[]; save: Save }) {
  const [rows, setRows] = useState<Supplier[]>(value.length ? value : [EMPTY]);
  const [status, setStatus] = useState("");
  const [base, setBase] = useState(value);
  const dirty = !sameValue(cleanSuppliers(rows), base);

  // what another guide saved shows up, unless there is unsaved typing here
  if (!dirty && !sameValue(value, base)) {
    setBase(value);
    setRows(value.length ? value : [EMPTY]);
  }

  // saved by themselves a moment after typing stops, on the way out, and by the button
  const latest = useRef({ rows, base });
  const queue = useRef<Promise<void>>(Promise.resolve());
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
    latest.current = { rows, base: latest.current.base };
  }, [save, rows]);
  useEffect(() => {
    latest.current.base = base;
  }, [base]);

  const submit = (force = false) => {
    queue.current = queue.current.then(async () => {
      const next = cleanSuppliers(latest.current.rows);
      if (!force && sameValue(next, latest.current.base)) return;
      setStatus("שומר…");
      const r = await saveRef.current(next, latest.current.base, force);
      if (r.ok) {
        latest.current.base = next;
        setBase(next);
        setStatus("✓ נשמר");
      } else if (r.conflict) {
        if (confirm("מדריך אחר עדכן את הספקים בינתיים. לשמור את הגרסה שלך במקומה?")) return void submit(true);
        const theirs = cleanSuppliers(r.current);
        latest.current = { base: theirs, rows: theirs };
        setBase(theirs);
        setRows(theirs.length ? theirs : [EMPTY]);
        setStatus("נטענה הגרסה שלהם");
      } else setStatus("השמירה נכשלה, ננסה שוב");
    });
  };
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  });

  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => submitRef.current(), 1500);
    return () => clearTimeout(timer);
  }, [rows, dirty]);

  useEffect(() => {
    const now = () => submitRef.current();
    window.addEventListener("pagehide", now);
    window.addEventListener("online", now);
    window.addEventListener("focus", now);
    return () => {
      window.removeEventListener("pagehide", now);
      window.removeEventListener("online", now);
      window.removeEventListener("focus", now);
      now();
    };
  }, []);

  return (
    <div className="space-y-3">
      {rows.map((s, i) => (
        <div key={i} className="rounded-2xl border p-4 space-y-2" style={panel}>
          <div className="font-bold" style={strong}>ספק {rows.length > 1 ? i + 1 : ""}</div>
          {FIELDS.map((f) => {
            const change = (v: string) => {
              setStatus("");
              setRows((cur) => cur.map((x, k) => (k === i ? { ...x, [f.key]: v } : x)));
            };
            return (
              <label key={f.key} className="block space-y-1">
                <span className="block text-sm font-semibold" style={strong}>{f.label}</span>
                {f.long ? (
                  <textarea rows={3} className="w-full rounded-lg border bg-white px-3 py-2.5 text-base" style={{ ...border, ...strong }} value={s[f.key]} onChange={(e) => change(e.target.value)} />
                ) : (
                  <input className="h-11 w-full rounded-lg border bg-white px-3 text-base" style={{ ...border, ...strong }} value={s[f.key]} onChange={(e) => change(e.target.value)} />
                )}
              </label>
            );
          })}
          <div className="space-y-1" role="group" aria-label="דירוג הספק">
            <span className="block text-sm font-semibold" style={strong}>דירוג הספק</span>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <Choice
                  key={n}
                  on={s.rating === n}
                  aria-label={`דירוג ${n} מתוך 5`}
                  onClick={() => setRows((cur) => cur.map((row, k) => (k === i ? { ...row, rating: row.rating === n ? undefined : n } : row)))}
                >
                  {n}
                </Choice>
              ))}
            </div>
          </div>
        </div>
      ))}
      {rows.length < MAX_SUPPLIERS && (
        <button type="button" className="av-btn av-btn-ghost w-full" onClick={() => setRows((cur) => [...cur, EMPTY])}>+ הוספת ספק</button>
      )}
      <button type="button" className="av-btn av-btn-primary w-full" disabled={!dirty} onClick={() => submit()}>שמירה</button>
      <p role="status" className="text-sm" style={{ color: "var(--brand-text-muted)" }}>{status}</p>
    </div>
  );
}
