export const PASSWORD_MIN_LENGTH = 8;

export function validatePasswordStrength(
  password: string,
  locale: "pt" | "en" = "pt"
): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return locale === "en"
      ? `Password must be at least ${PASSWORD_MIN_LENGTH} characters long, including letters and numbers.`
      : `A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres, incluindo letras e números.`;
  }

  if (password.length > 128) {
    return locale === "en"
      ? "Password must be at most 128 characters long."
      : "A senha deve ter no máximo 128 caracteres.";
  }

  const hasLetter = /[A-Za-zÀ-ÿ]/.test(password);
  const hasNumber = /\d/.test(password);

  if (!hasLetter || !hasNumber) {
    return locale === "en"
      ? "Password must include at least one letter and one number."
      : "A senha deve incluir pelo menos uma letra e um número.";
  }

  return null;
}
