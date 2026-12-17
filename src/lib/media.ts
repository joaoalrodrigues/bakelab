const SAFE_IMAGE_DATA_URL_REGEX =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export interface ImageValidationOptions {
  maxDataUrlLength?: number;
  maxHttpUrlLength?: number;
  label?: string;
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
  const label = options.label ?? "da imagem";

  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }

  if (trimmed.startsWith("data:image/")) {
    if (trimmed.length > maxDataUrlLength) {
      return {
        valid: false,
        value: null,
        error:
          "A imagem selecionada é muito grande. Escolha uma foto menor ou informe uma URL.",
      };
    }
    if (!SAFE_IMAGE_DATA_URL_REGEX.test(trimmed)) {
      return {
        valid: false,
        value: null,
        error: "Formato de imagem inválido. Use PNG, JPG, WEBP ou GIF.",
      };
    }
    return { valid: true, value: trimmed };
  }

  if (trimmed.length > maxHttpUrlLength) {
    return {
      valid: false,
      value: null,
      error: `A URL ${label} deve ter no máximo ${maxHttpUrlLength} caracteres.`,
    };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return {
        valid: false,
        value: null,
        error:
          "Informe uma URL de imagem válida iniciando com http:// ou https://.",
      };
    }
    return { valid: true, value: trimmed };
  } catch {
    return {
      valid: false,
      value: null,
      error:
        "Informe uma URL de imagem válida iniciando com http:// ou https://.",
    };
  }
}
