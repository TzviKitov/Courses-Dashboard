import Link from "next/link";

export const metadata = { title: "הדף לא נמצא" };

export default function NotFound() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6 text-center">
      <div className="max-w-md">
        <h1 className="av-h2 mb-2">הדף לא נמצא</h1>
        <p className="text-sm mb-1">ייתכן שהקישור ישן או שחסר בו חלק.</p>
        <p className="text-sm mb-6" lang="ar">
          الصفحة غير موجودة.
        </p>
        <Link href="/" className="av-btn av-btn-primary">
          לעמוד הראשי
        </Link>
      </div>
    </main>
  );
}
