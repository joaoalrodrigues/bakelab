export interface ResizeImageOptions {
  maxDimension?: number;
  quality?: number;
  maxDataUrlLength?: number;
  locale?: "pt" | "en";
}

export async function resizeImageFileToDataUrl(
  file: File,
  options: ResizeImageOptions = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 1200;
  const initialQuality = options.quality ?? 0.82;
  const maxDataUrlLength = options.maxDataUrlLength ?? 680_000;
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
    return canvas.toDataURL("image/jpeg", quality);
  };

  let result = renderAt(maxDimension, initialQuality);
  if (result.length > maxDataUrlLength) {
    result = renderAt(Math.min(maxDimension, 960), 0.72);
  }
  if (result.length > maxDataUrlLength) {
    result = renderAt(Math.min(maxDimension, 720), 0.62);
  }

  return result;
}
