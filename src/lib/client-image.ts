export interface ResizeImageOptions {
  maxDimension?: number;
  quality?: number;
  maxDataUrlLength?: number;
  preferWebp?: boolean;
  locale?: "pt" | "en";
}

export const FREE_IMAGE_RESIZE_PRESET = {
  maxDimension: 1200,
  quality: 0.82,
  maxDataUrlLength: 680_000,
  preferWebp: true,
} as const;

export const PRO_IMAGE_RESIZE_PRESET = {
  maxDimension: 1800,
  quality: 0.86,
  maxDataUrlLength: 1_150_000,
  preferWebp: true,
} as const;

export function getBakePhotoResizePreset(isPro: boolean) {
  return isPro ? PRO_IMAGE_RESIZE_PRESET : FREE_IMAGE_RESIZE_PRESET;
}

export async function resizeImageFileToDataUrl(
  file: File,
  options: ResizeImageOptions = {}
): Promise<string> {
  const maxDimension =
    options.maxDimension ?? FREE_IMAGE_RESIZE_PRESET.maxDimension;
  const initialQuality = options.quality ?? FREE_IMAGE_RESIZE_PRESET.quality;
  const maxDataUrlLength =
    options.maxDataUrlLength ?? FREE_IMAGE_RESIZE_PRESET.maxDataUrlLength;
  const preferWebp = options.preferWebp ?? true;
  const isEn = options.locale === "en";

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(
        new Error(
          isEn
            ? "Failed to read image file."
            : "Falha ao ler arquivo de imagem."
        )
      );
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(
        new Error(
          isEn
            ? "File is not a valid image."
            : "Arquivo não é uma imagem válida."
        )
      );
    image.src = dataUrl;
  });

  const renderAt = (dimensionLimit: number, quality: number): string => {
    const scale = Math.min(1, dimensionLimit / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return dataUrl;
    }

    ctx.drawImage(img, 0, 0, width, height);

    if (preferWebp) {
      const webp = canvas.toDataURL("image/webp", quality);
      if (webp.startsWith("data:image/webp;base64,")) {
        return webp;
      }
    }

    return canvas.toDataURL("image/jpeg", quality);
  };

  let result = renderAt(maxDimension, initialQuality);
  if (result.length > maxDataUrlLength) {
    result = renderAt(Math.round(maxDimension * 0.8), Math.min(initialQuality, 0.78));
  }
  if (result.length > maxDataUrlLength) {
    result = renderAt(Math.min(maxDimension, 960), 0.72);
  }
  if (result.length > maxDataUrlLength) {
    result = renderAt(Math.min(maxDimension, 720), 0.62);
  }

  return result;
}
