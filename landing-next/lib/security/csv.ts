/**
 * CSV cell for the registrants export.
 *
 * Registrant-written text (name, note, answers to the guide's own questions) ends up in a
 * file the guide opens in a spreadsheet: a cell that starts with = + - @ would run as a
 * formula. A leading apostrophe makes it plain text. Phone-like values (digits, spaces,
 * brackets, a leading + or -) are left alone.
 */
export function csvEscape(raw: string): string {
  let value = raw;
  const risky =
    /^[=@\t\r]/.test(value) || (/^[+-]/.test(value) && !/^[+-]?[\d\s().-]+$/.test(value));
  if (risky) value = `'${value}`;
  if (risky || value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
