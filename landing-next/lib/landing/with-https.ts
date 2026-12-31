/** "pay.example.com/x" typed without a scheme becomes a working link. */
export function withHttps(value: string): string {
  const v = value.trim();
  return !v || /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
}
