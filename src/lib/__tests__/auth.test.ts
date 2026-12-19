import assert from "node:assert/strict";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  normalizeEmail,
  normalizeUsername,
  sanitizeNextPath,
  validateSignupInput,
  verifyPassword,
} from "../password";
import {
  buildPasswordResetUrl,
  buildSignupConfirmationUrl,
  getEmailConfigStatus,
  isPasswordResetEmailConfigured,
  resolvePublicAppUrl,
} from "../email";

async function run() {
  // 1. Password hashing & timing-safe verification
  const hash1 = await hashPassword("fermentacao123");
  const hash2 = await hashPassword("fermentacao123");
  assert.notEqual(hash1, hash2, "Salts should be unique per hash");
  assert.equal(await verifyPassword("fermentacao123", hash1), true);
  assert.equal(await verifyPassword("senha_errada", hash1), false);
  assert.equal(await verifyPassword("fermentacao123", "malformed"), false);

  // 2. Session token & SHA-256 hashing
  const token = generateSessionToken();
  assert.equal(token.length, 64);
  const digest = hashSessionToken(token);
  assert.equal(digest.length, 64);
  assert.notEqual(digest, token);

  // 3. Normalization & signup validation
  assert.equal(normalizeEmail("  Clara@FornoLab.APP "), "clara@fornolab.app");
  assert.equal(normalizeUsername(" @Clara_Levain "), "clara_levain");
  assert.equal(
    validateSignupInput({
      name: "Clara Souza",
      username: "@clara_levain",
      email: "clara@fornolab.app",
      password: "segredo123",
      confirmPassword: "segredo123",
      acceptTerms: true,
    }),
    null
  );
  assert.notEqual(
    validateSignupInput({
      name: "C",
      username: "clara",
      email: "clara@fornolab.app",
      password: "segredo123",
    }),
    null
  );
  assert.notEqual(
    validateSignupInput({
      name: "Clara",
      username: "clara!",
      email: "clara@fornolab.app",
      password: "segredo123",
    }),
    null
  );
  assert.notEqual(
    validateSignupInput({
      name: "Clara",
      username: "clara",
      email: "invalido",
      password: "segredo123",
    }),
    null
  );
  // Password strength: < 8 chars, letters-only, numbers-only
  assert.notEqual(
    validateSignupInput({
      name: "Clara",
      username: "clara",
      email: "clara@fornolab.app",
      password: "abc123",
    }),
    null
  );
  assert.notEqual(
    validateSignupInput({
      name: "Clara",
      username: "clara",
      email: "clara@fornolab.app",
      password: "apenasletras",
    }),
    null
  );
  assert.notEqual(
    validateSignupInput({
      name: "Clara",
      username: "clara",
      email: "clara@fornolab.app",
      password: "12345678",
    }),
    null
  );
  // Confirm password mismatch & terms acceptance
  assert.notEqual(
    validateSignupInput({
      name: "Clara",
      username: "clara",
      email: "clara@fornolab.app",
      password: "segredo123",
      confirmPassword: "segredo456",
      acceptTerms: true,
    }),
    null
  );
  assert.notEqual(
    validateSignupInput({
      name: "Clara",
      username: "clara",
      email: "clara@fornolab.app",
      password: "segredo123",
      confirmPassword: "segredo123",
      acceptTerms: false,
    }),
    null
  );

  // 4. Open-redirect prevention
  assert.equal(sanitizeNextPath("/recipes/123"), "/recipes/123");
  assert.equal(sanitizeNextPath("//evil.com"), "/");
  assert.equal(sanitizeNextPath("https://evil.com"), "/");
  assert.equal(sanitizeNextPath(undefined), "/");

  // 5. Email configuration (SMTP/Nodemailer & Resend) & URL builder
  assert.equal(isPasswordResetEmailConfigured({}), false);
  assert.deepEqual(getEmailConfigStatus({}).missing, [
    "SMTP_HOST / RESEND_API_KEY",
    "EMAIL_FROM",
    "APP_URL",
  ]);
  assert.equal(
    resolvePublicAppUrl({ VERCEL_PROJECT_PRODUCTION_URL: "bakelab.vercel.app" }),
    "https://bakelab.vercel.app"
  );
  assert.equal(
    resolvePublicAppUrl({
      APP_URL: "https://fornolab.app/qualquer-rota",
      VERCEL_PROJECT_PRODUCTION_URL: "bakelab.vercel.app",
    }),
    "https://fornolab.app"
  );
  const resendStatus = getEmailConfigStatus({
    RESEND_API_KEY: "re_test_123",
    EMAIL_FROM: "FornoLab <noreply@fornolab.app>",
    APP_URL: "https://fornolab.app",
  });
  assert.equal(resendStatus.configured, true);
  assert.equal(resendStatus.provider, "resend");

  // SMTP without auth (e.g. local Mailpit / MailHog)
  const smtpLocalStatus = getEmailConfigStatus({
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "1025",
    EMAIL_FROM: "FornoLab <noreply@localhost>",
    APP_URL: "http://localhost:3000",
  });
  assert.equal(smtpLocalStatus.configured, true);
  assert.equal(smtpLocalStatus.provider, "smtp");

  // SMTP with partial auth (user without pass) must report missing SMTP_PASS
  const smtpPartialAuth = getEmailConfigStatus({
    SMTP_HOST: "smtp-relay.brevo.com",
    SMTP_USER: "user@example.com",
    EMAIL_FROM: "FornoLab <noreply@fornolab.app>",
    APP_URL: "https://fornolab.app",
  });
  assert.equal(smtpPartialAuth.configured, false);
  assert.deepEqual(smtpPartialAuth.missing, ["SMTP_PASS"]);

  // Explicit EMAIL_PROVIDER override selects Resend even when SMTP_HOST is set
  const explicitResend = getEmailConfigStatus({
    EMAIL_PROVIDER: "resend",
    SMTP_HOST: "127.0.0.1",
    RESEND_API_KEY: "re_test_123",
    EMAIL_FROM: "FornoLab <noreply@fornolab.app>",
    APP_URL: "https://fornolab.app",
  });
  assert.equal(explicitResend.configured, true);
  assert.equal(explicitResend.provider, "resend");

  assert.equal(
    buildPasswordResetUrl("https://fornolab.app/", "abc123", "pt"),
    "https://fornolab.app/pt/redefinir-senha?token=abc123"
  );
  assert.equal(
    buildPasswordResetUrl("https://fornolab.app/", "abc123", "en"),
    "https://fornolab.app/en/reset-password?token=abc123"
  );
  assert.equal(
    buildSignupConfirmationUrl("https://fornolab.app/", "xyz789", "pt"),
    "https://fornolab.app/pt/confirmar-cadastro?token=xyz789"
  );
  assert.equal(
    buildSignupConfirmationUrl("https://fornolab.app/", "xyz789", "en"),
    "https://fornolab.app/en/confirm-signup?token=xyz789"
  );

  console.log("All auth & security tests passed!");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
