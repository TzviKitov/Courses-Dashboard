/**
 * The hosting refuses requests over about 4.5MB, and phone photos are often bigger.
 * Shrink them in the browser before uploading.
 */
export const UPLOAD_LIMIT_BYTES = 3.5 * 1024 * 1024;
const TOO_BIG = "הקובץ גדול מדי (עד 3.5MB). בחרו קובץ קטן יותר.";

export async function shrinkForUpload(file: File): Promise<File> {
  if (file.size <= UPLOAD_LIMIT_BYTES) return file;
  if (!file.type.startsWith("image/") || file.type === "image/svg+xml") throw new Error(TOO_BIG);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("לא הצלחנו לקרוא את התמונה. שמרו אותה כ-JPG (או צלמו מסך) ונסו שוב.");
  }

  // PNG keeps a transparent background (logos), everything else becomes JPEG.
  const png = file.type === "image/png";
  for (const side of [2200, 1600, 1100]) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, png ? "image/png" : "image/jpeg", 0.85)
    );
    if (blob && blob.size <= UPLOAD_LIMIT_BYTES) {
      const name = file.name.replace(/\.[^.]*$/, "") + (png ? ".png" : ".jpg");
      return new File([blob], name, { type: blob.type });
    }
  }
  throw new Error(TOO_BIG);
}
