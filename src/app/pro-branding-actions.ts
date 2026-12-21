"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { isProPlan } from "@/lib/constants";
import { validateImageInput } from "@/lib/media";
import {
  DEFAULT_APP_LOCALE,
  isAppLocale,
  LOCALE_COOKIE_NAME,
  type AppLocale,
} from "@/i18n/routing";

export const MAX_BAKERY_NAME_LENGTH = 80;
export const MAX_BAKERY_LOGO_DATA_URL_LENGTH = 350_000;

export interface UpdateBakeryBrandingPayload {
  bakeryName: string | null;
  bakeryLogoUrl: string | null;
}

export interface BakeryBrandingActionResult {
  ok: boolean;
  error?: string;
  data?: {
    bakeryName: string | null;
    bakeryLogoUrl: string | null;
  };
}

async function getActionLocale(userLocale?: string | null): Promise<AppLocale> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
    if (isAppLocale(raw)) return raw;
  } catch {
    // Ignore outside request context
  }
  if (isAppLocale(userLocale)) return userLocale;
  return DEFAULT_APP_LOCALE;
}

function tErr(locale: AppLocale, pt: string, en: string): string {
  return locale === "en" ? en : pt;
}

export async function updateBakeryBrandingAction(
  payload: UpdateBakeryBrandingPayload
): Promise<BakeryBrandingActionResult> {
  const currentUser = await getCurrentUser();
  const locale = await getActionLocale(currentUser?.locale);

  if (!currentUser) {
    return {
      ok: false,
      error: tErr(
        locale,
        "Você precisa estar autenticado para salvar a identidade da padaria.",
        "You must be signed in to save your bakery branding."
      ),
    };
  }

  if (!isProPlan(currentUser.plan)) {
    return {
      ok: false,
      error: tErr(
        locale,
        "A personalização de impressão com marca e logo é exclusiva do Plano PRO.",
        "Custom print branding with bakery name and logo is exclusive to the PRO Plan."
      ),
    };
  }

  const trimmedName = (payload.bakeryName ?? "").trim();
  if (trimmedName.length > MAX_BAKERY_NAME_LENGTH) {
    return {
      ok: false,
      error: tErr(
        locale,
        `O nome da padaria deve ter no máximo ${MAX_BAKERY_NAME_LENGTH} caracteres.`,
        `Bakery name must be at most ${MAX_BAKERY_NAME_LENGTH} characters.`
      ),
    };
  }

  const logoValidation = validateImageInput(payload.bakeryLogoUrl, {
    maxDataUrlLength: MAX_BAKERY_LOGO_DATA_URL_LENGTH,
    maxHttpUrlLength: 500,
    locale,
    label: locale === "en" ? "for the bakery logo" : "do logo da padaria",
  });

  if (!logoValidation.valid) {
    return {
      ok: false,
      error:
        logoValidation.error ??
        tErr(
          locale,
          "Logo inválido. Envie uma imagem PNG, JPG ou WEBP, ou informe uma URL válida.",
          "Invalid logo. Upload a PNG, JPG, or WEBP image, or enter a valid URL."
        ),
    };
  }

  const cleanedName = trimmedName.length > 0 ? trimmedName : null;
  const cleanedLogoUrl = logoValidation.value;

  try {
    await prisma.user.update({
      where: { id: currentUser.id },
      data: {
        bakeryName: cleanedName,
        bakeryLogoUrl: cleanedLogoUrl,
      },
    });

    revalidatePath("/conta");
    revalidatePath("/pt/conta");
    revalidatePath("/en/conta");
    revalidatePath("/pt/recipes", "layout");
    revalidatePath("/en/recipes", "layout");

    return {
      ok: true,
      data: {
        bakeryName: cleanedName,
        bakeryLogoUrl: cleanedLogoUrl,
      },
    };
  } catch {
    return {
      ok: false,
      error: tErr(
        locale,
        "Não foi possível salvar a identidade da padaria agora. Tente novamente.",
        "Could not save your bakery branding right now. Please try again."
      ),
    };
  }
}
