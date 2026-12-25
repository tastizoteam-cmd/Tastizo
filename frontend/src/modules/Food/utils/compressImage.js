/**
 * Compresses large image files client-side before multipart upload so phone camera
 * photos (4-12 MB) upload quickly on mobile connections without hitting timeouts.
 * Non-image files (e.g. PDFs) and files <= maxSizeBytes are returned as-is.
 */
export const compressImageForUpload = async (
  file,
  { maxDimension = 1600, quality = 0.82, maxSizeBytes = 350 * 1024 } = {},
) => {
  if (!(file instanceof File) && !(file instanceof Blob)) return file;
  const type = String(file.type || "").toLowerCase();
  if (!type.startsWith("image/") || type === "image/svg+xml" || type === "image/gif") {
    return file;
  }
  if (file.size <= maxSizeBytes) {
    return file;
  }

  let objectUrl = "";
  try {
    objectUrl = URL.createObjectURL(file);
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return file;

    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    if (type === "image/png" || type === "image/webp") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, dstW, dstH);
    }
    ctx.drawImage(img, 0, 0, dstW, dstH);

    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    if (!blob || blob.size >= file.size) return file;

    const origName = file instanceof File && file.name ? file.name : "image.jpg";
    const jpegName = origName.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], jpegName, { type: "image/jpeg", lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {}
    }
  }
};
