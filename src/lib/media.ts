const SAFE_IMAGE_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export interface ImageValidationOptions {
  maxDataUrlLength?: number;
  maxHttpUrlLength?: number;
  label?: string;
  locale?: "pt" | "en";
}

export function validateImageInput(
  raw: string | null | undefined,
  options: ImageValidationOptions = {}
): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  const maxDataUrlLength = options.maxDataUrlLength ?? 350_000;
  const maxHttpUrlLength = options.maxHttpUrlLength ?? 500;
  const isEn = options.locale === "en";
  const label = options.label ?? (isEn ? "for the image" : "da imagem");

  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }

  if (trimmed.startsWith("data:image/")) {
    if (trimmed.length > maxDataUrlLength) {
      return {
        valid: false,
        value: null,
        error: isEn
          ? "The selected image is too large. Choose a smaller photo or enter a URL."
          : "A imagem selecionada é muito grande. Escolha uma foto menor ou informe uma URL.",
      };
    }
    if (!SAFE_IMAGE_DATA_URL_REGEX.test(trimmed)) {
      return {
        valid: false,
        value: null,
        error: isEn
          ? "Invalid image format. Use PNG, JPG, WEBP, or GIF."
          : "Formato de imagem inválido. Use PNG, JPG, WEBP ou GIF.",
      };
    }
    return { valid: true, value: trimmed };
  }

  if (trimmed.length > maxHttpUrlLength) {
    return {
      valid: false,
      value: null,
      error: isEn
        ? `Image URL ${label} must be at most ${maxHttpUrlLength} characters.`
        : `A URL ${label} deve ter no máximo ${maxHttpUrlLength} caracteres.`,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return {
        valid: false,
        value: null,
        error: isEn
          ? "Enter a valid image URL starting with http:// or https://."
          : "Informe uma URL de imagem válida iniciando com http:// ou https://.",
      };
    }
    return { valid: true, value: trimmed };
  } catch {
    return {
      valid: false,
      value: null,
      error: isEn
        ? "Enter a valid image URL starting with http:// or https://."
        : "Informe uma URL de imagem válida iniciando com http:// ou https://.",
    };
  }
}
