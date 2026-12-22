"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="min-h-screen flex items-center justify-center p-6 text-center">
      <div className="max-w-md">
        <h1 className="av-h2 mb-2">משהו השתבש</h1>
        <p className="text-sm mb-1">זה לא בגללכם. נסו שוב.</p>
        <p className="text-sm mb-6" lang="ar">
          حدث خطأ. جرّبوا مرة أخرى.
        </p>
        <div className="flex flex-wrap gap-2 justify-center">
          <button type="button" onClick={reset} className="av-btn av-btn-primary">
            לנסות שוב
          </button>
          <Link href="/" className="av-btn av-btn-ghost">
            לעמוד הראשי
          </Link>
        </div>
      </div>
    </main>
  );
}
