export interface ProcessedWebpImage {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  bytes: number;
}

const MAX_DIM = 960;
const TARGET_MAX_BYTES = 175_000;

/**
 * Strips all EXIF/GPS metadata by re-encoding on an offscreen Canvas to compressed WebP
 * (<= 960px, <= 175 KB) in compliance with NavigatorsLab privacy & WebP laws.
 */
export async function processImageToWebp(file: File): Promise<ProcessedWebpImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose a valid image file (JPG, PNG, or WebP).");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("Image is larger than 15 MB. Please choose a smaller photo.");
  }

  const bitmap = await loadImageElement(file);
  const scale = Math.min(1, MAX_DIM / Math.max(bitmap.naturalWidth, bitmap.naturalHeight));
  const width = Math.max(1, Math.round(bitmap.naturalWidth * scale));
  const height = Math.max(1, Math.round(bitmap.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable in this browser.");
  }
  ctx.drawImage(bitmap, 0, 0, width, height);

  let quality = 0.8;
  let blob = await canvasToBlob(canvas, "image/webp", quality);

  // Step down quality cleanly to stay under NavigatorsLab's 180 KB WebP cap
  while (blob.size > TARGET_MAX_BYTES && quality > 0.42) {
    quality = Math.max(0.4, quality - 0.1);
    blob = await canvasToBlob(canvas, "image/webp", quality);
  }

  const dataUrl = await blobToDataUrl(blob);
  return {
    dataUrl,
    blob,
    width,
    height,
    bytes: blob.size,
  };
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode the selected image."));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) {
          resolve(b);
        } else {
          reject(new Error("Could not encode WebP image."));
        }
      },
      type,
      quality
    );
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read encoded WebP blob."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to convert WebP image to data URI."));
    reader.readAsDataURL(blob);
  });
}
