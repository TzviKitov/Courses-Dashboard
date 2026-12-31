/** Client helper: run /api/banner (server-sent events) and return the final result. */

export interface BannerResult {
  banner: string;
  bannerThumb: string;
  background: string;
  backgroundThumb: string;
  sessionId: string;
  colors?: { primary: string; accent: string };
}

export async function requestBanner(
  body: unknown,
  opts: {
    signal?: AbortSignal;
    onProgress?: (message: string, progress: number) => void;
  } = {}
): Promise<BannerResult> {
  const response = await fetch("/api/banner", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: opts.signal,
    body: JSON.stringify(body),
  });

  if (!response.ok && response.headers.get("content-type")?.includes("application/json")) {
    const err = await response.json();
    throw new Error(err.error || "יצירת הבאנר נכשלה");
  }
  if (!response.body) throw new Error("No response stream");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: BannerResult | null = null;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() || "";
    for (const chunk of chunks) {
      const line = chunk.trim();
      if (!line.startsWith("data: ")) continue;
      let event: Record<string, unknown>;
      try {
        event = JSON.parse(line.slice(6));
      } catch {
        continue;
      }
      if (event.type === "progress" || event.type === "retry") {
        opts.onProgress?.(String(event.message ?? ""), Number(event.progress ?? 0));
      } else if (event.type === "result" && event.ok) {
        result = event as unknown as BannerResult;
      } else if (event.type === "error") {
        throw new Error(String(event.error ?? "יצירת הבאנר נכשלה"));
      }
    }
  }
  if (!result) throw new Error("יצירת הבאנר לא הסתיימה");
  return result;
}
