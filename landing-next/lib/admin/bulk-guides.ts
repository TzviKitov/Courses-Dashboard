/**
 * Bulk add of instructors / admins: parsing and validating a pasted list.
 * Pure functions, used by the preview in the browser and again by the server
 * (the server never trusts what the browser says about a row).
 */

export const MAX_BULK_ROWS = 300;
/** Rows handled per request, so one request stays well inside the function time limit. */
export const BULK_BATCH_SIZE = 10;

export type RowProblem = "invalid_email" | "duplicate" | "missing_name";

export interface BulkRow {
  /** 1-based line number in what was pasted, for pointing at problems. */
  line: number;
  name: string;
  email: string;
  /** Set when the row cannot be created as it is. */
  problem?: RowProblem;
}

const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

export function isValidBulkEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_RE.test(email);
}

const HEADER_WORDS = new Set([
  "שם",
  "שם מלא",
  "שם לתצוגה",
  "מייל",
  "אימייל",
  "דוא\"ל",
  "דואל",
  "אי-מייל",
  "name",
  "full name",
  "fullname",
  "email",
  "e-mail",
  "mail",
]);

/** Split one CSV-ish line on tab, semicolon or comma, honouring double quotes. */
function splitCells(line: string): string[] {
  const sep = line.includes("\t") ? "\t" : line.includes(";") ? ";" : ",";
  const cells: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (ch === sep && !quoted) {
      cells.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}

/** Remove invisible marks that Excel and Word paste in (BOM, RTL/LTR marks, zero-width spaces). */
function clean(s: string): string {
  return s.replace(/[​-‏‪-‮⁦-⁩﻿]/g, "").trim();
}

function parseLine(raw: string): { name: string; email: string } | null {
  const line = clean(raw);
  if (!line) return null;

  // "Name <email>" (as copied from a mail client)
  const angle = /^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/.exec(line);
  if (angle) {
    return { name: clean(angle[1]).replace(/^"|"$/g, "").trim(), email: clean(angle[2]).toLowerCase() };
  }

  const cells = splitCells(line).map(clean).filter((c) => c !== "");
  const emailCell = cells.find((c) => c.includes("@"));
  if (emailCell) {
    const name = cells.filter((c) => c !== emailCell).join(" ").trim();
    return { name, email: emailCell.toLowerCase() };
  }

  // No "@" anywhere: keep it as a row with a bad email so the person can see and fix it.
  const first = cells[0] ?? "";
  const rest = cells.slice(1).join(" ").trim();
  return { name: rest ? first : "", email: (rest || first).toLowerCase() };
}

/** Is this line the header row of a spreadsheet ("שם מלא, מייל")? */
function isHeader(raw: string): boolean {
  const cells = splitCells(clean(raw)).map((c) => clean(c).toLowerCase());
  return cells.length > 0 && cells.every((c) => c === "" || HEADER_WORDS.has(c)) && cells.some((c) => c !== "");
}

/**
 * Turn pasted text into rows with their problems. Rows beyond the cap are dropped.
 * A name on one line followed by an email alone on the next line (how a list looks when
 * copied from a chat or a document) is read as one row.
 */
export function parseGuideList(text: string): { rows: BulkRow[]; truncated: boolean } {
  const lines = text.split(/\r\n|\n|\r/);
  const rows: BulkRow[] = [];
  const seen = new Set<string>();
  let truncated = false;
  let first = true;
  const emailOnly = (s: string) => /^[^\s@]+@[^\s@]+$/.test(s);
  for (let i = 0; i < lines.length; i++) {
    const current = clean(lines[i]);
    if (!current) continue;
    if (first) {
      first = false;
      if (isHeader(lines[i])) continue;
    }
    let source = lines[i];
    const lineNo = i + 1;
    if (!current.includes("@")) {
      let j = i + 1;
      while (j < lines.length && !clean(lines[j])) j++;
      if (j < lines.length && emailOnly(clean(lines[j]))) {
        source = `${current}\t${clean(lines[j])}`;
        i = j;
      }
    }
    const parsed = parseLine(source);
    if (!parsed) continue;
    if (rows.length >= MAX_BULK_ROWS) {
      truncated = true;
      break;
    }
    rows.push(withProblem({ line: lineNo, name: parsed.name.replace(/\s+/g, " ").trim(), email: parsed.email }, seen));
  }
  return { rows, truncated };
}

function withProblem(row: BulkRow, seen: Set<string>): BulkRow {
  if (!isValidBulkEmail(row.email)) return { ...row, problem: "invalid_email" };
  if (seen.has(row.email)) return { ...row, problem: "duplicate" };
  seen.add(row.email);
  if (!row.name) return { ...row, problem: "missing_name" };
  return row;
}

/** Server side: validate rows sent by the browser from scratch. */
export function revalidateRows(input: unknown): { rows: BulkRow[]; error?: string } {
  if (!Array.isArray(input)) return { rows: [], error: "רשימה לא תקינה" };
  if (input.length === 0) return { rows: [], error: "הרשימה ריקה" };
  if (input.length > MAX_BULK_ROWS) return { rows: [], error: `יותר מדי שורות (עד ${MAX_BULK_ROWS})` };
  const seen = new Set<string>();
  const rows: BulkRow[] = [];
  input.forEach((item, i) => {
    const r = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const name = typeof r.name === "string" ? clean(r.name).replace(/\s+/g, " ").slice(0, 120) : "";
    const email = typeof r.email === "string" ? clean(r.email).toLowerCase() : "";
    rows.push(withProblem({ line: typeof r.line === "number" ? r.line : i + 1, name, email }, seen));
  });
  return { rows };
}

export const PROBLEM_LABEL_HE: Record<RowProblem, string> = {
  invalid_email: "מייל לא תקין",
  duplicate: "כפול ברשימה",
  missing_name: "חסר שם",
};

/** CSV cell safe for spreadsheets: quotes, and no leading characters that Excel runs as a formula. */
export function csvCell(value: string): string {
  let v = value ?? "";
  if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
  return `"${v.replace(/"/g, '""')}"`;
}

export function toCsv(rows: string[][]): string {
  // BOM so Excel opens Hebrew correctly.
  return "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/** What the system knows about an existing account. */
export interface ExistingAccount {
  /** The account was created but the person never signed in (the invitation was not used). */
  neverSignedIn: boolean;
  /** Auth user id (used to build the person's permanent welcome link). */
  userId?: string;
  /** The account's current role (student, instructor or admin). */
  role?: string;
}

/**
 * Who is already in the system, by email (compared in lower case). A row with a problem is
 * left alone; a row whose email has an account must never be created again.
 */
export function markExisting<T extends BulkRow>(
  rows: T[],
  existing: Map<string, ExistingAccount>
): (T & { exists: boolean; neverSignedIn: boolean; userId?: string; existingRole?: string })[] {
  return rows.map((r) => {
    const found = r.problem ? undefined : existing.get(r.email.toLowerCase());
    return { ...r, exists: Boolean(found), neverSignedIn: Boolean(found?.neverSignedIn), userId: found?.userId, existingRole: found?.role };
  });
}
