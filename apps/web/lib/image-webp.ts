export interface ConvertedWebPResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  originalSize: number;
  webpSize: number;
  fileName: string;
}

/**
 * Converts any browser-supported image file (PNG, JPG, GIF, SVG, BMP, AVIF, WebP)
 * into a resized, space-optimized WebP Blob + data URL on the client side.
 */
export async function convertImageFileToWebP(
  file: File,
  options?: { maxDimension?: number; quality?: number },
): Promise<ConvertedWebPResult> {
  const maxDimension = options?.maxDimension ?? 1024;
  const quality = options?.quality ?? 0.85;

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(new Error("Could not read selected image file."));
    reader.readAsDataURL(file);
  });

  if (typeof window === "undefined") {
    return {
      blob: file,
      dataUrl: rawDataUrl,
      width: 0,
      height: 0,
      originalSize: file.size,
      webpSize: file.size,
      fileName: file.name,
    };
  }

  return new Promise<ConvertedWebPResult>((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const longest = Math.max(img.width || 1, img.height || 1);
      const scale = Math.min(1, maxDimension / longest);
      const width = Math.max(1, Math.round((img.width || 512) * scale));
      const height = Math.max(1, Math.round((img.height || 512) * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas context unavailable for WebP conversion."));
        return;
      }

      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      const webpDataUrl = canvas.toDataURL("image/webp", quality);
      const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
      const fileName = `${baseName}.webp`;

      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve({
              blob,
              dataUrl: webpDataUrl,
              width,
              height,
              originalSize: file.size,
              webpSize: blob.size,
              fileName,
            });
          } else {
            resolve({
              blob: file,
              dataUrl: webpDataUrl,
              width,
              height,
              originalSize: file.size,
              webpSize: webpDataUrl.length,
              fileName,
            });
          }
        },
        "image/webp",
        quality,
      );
    };
    img.onerror = () =>
      reject(
        new Error(
          `Unsupported or corrupted image format (${file.type || file.name}).`,
        ),
      );
    img.src = rawDataUrl;
  });
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}
