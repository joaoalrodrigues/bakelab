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

  console.log("All auth & security tests passed!");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
