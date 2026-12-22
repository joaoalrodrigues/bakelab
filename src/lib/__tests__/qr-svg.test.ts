import assert from "node:assert/strict";
import { generateQrCode, MAX_QR_BYTE_LENGTH } from "../qr-svg";

function assertFinderPattern(
  modules: boolean[][],
  top: number,
  left: number,
  label: string
) {
  for (let dr = 0; dr < 7; dr++) {
    for (let dc = 0; dc < 7; dc++) {
      const expected =
        dr === 0 ||
        dr === 6 ||
        dc === 0 ||
        dc === 6 ||
        (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
      assert.equal(
        modules[top + dr][left + dc],
        expected,
        `Finder pattern mismatch at ${label} (${dr},${dc})`
      );
    }
  }
}

function run() {
  // 1. Short URL -> Version 1 (21x21)
  const shortQr = generateQrCode("https://forno.io");
  assert.equal(shortQr.version, 1);
  assert.equal(shortQr.size, 21);
  assert.equal(shortQr.modules.length, 21);
  assert.equal(shortQr.modules[0].length, 21);
  assert.ok(shortQr.svgPath.length > 50);
  assert.ok(shortQr.svgPath.startsWith("M"));
  assertFinderPattern(shortQr.modules, 0, 0, "V1 top-left");
  assertFinderPattern(shortQr.modules, 0, 21 - 7, "V1 top-right");
  assertFinderPattern(shortQr.modules, 21 - 7, 0, "V1 bottom-left");

  // 2. Typical FornoLab recipe URL (~58 bytes) -> Version 4 (33x33)
  const recipeUrl =
    "https://fornolab.app/pt/recipes/cm9abc1234567890xyz?v=4";
  const medQr = generateQrCode(recipeUrl);
  assert.equal(medQr.version, 4);
  assert.equal(medQr.size, 21 + 4 * (4 - 1));
  assert.equal(medQr.modules.length, medQr.size);
  assertFinderPattern(medQr.modules, 0, 0, "V4 top-left");
  assertFinderPattern(medQr.modules, 0, medQr.size - 7, "V4 top-right");
  assertFinderPattern(medQr.modules, medQr.size - 7, 0, "V4 bottom-left");
  // Dark module at (4*version + 9, 8)
  assert.equal(medQr.modules[4 * medQr.version + 9][8], true);

  // 3. Long URL (120 bytes) -> Version 6 (41x41, 2 interleaved blocks)
  const longUrl =
    "https://fornolab.app/en/recipes/cm9abc1234567890xyzdefghijklmnopqrstuvwxyz?v=12&scale=2.5&ref=bakery-print-sheet-pro";
  assert.ok(longUrl.length > 106 && longUrl.length <= MAX_QR_BYTE_LENGTH);
  const longQr = generateQrCode(longUrl);
  assert.equal(longQr.version, 6);
  assert.equal(longQr.size, 21 + 4 * (6 - 1));
  assert.equal(longQr.size, 41);
  assert.equal(longQr.modules.length, 41);
  assertFinderPattern(longQr.modules, 0, 0, "V6 top-left");
  assertFinderPattern(longQr.modules, 0, 41 - 7, "V6 top-right");
  assertFinderPattern(longQr.modules, 41 - 7, 0, "V6 bottom-left");
  assert.equal(longQr.modules[4 * 6 + 9][8], true);
  assert.ok(longQr.svgPath.length > 200);

  // 4. Exact boundary capacity (134 bytes) succeeds; 135 bytes throws RangeError
  const maxPayload = "a".repeat(MAX_QR_BYTE_LENGTH);
  const maxQr = generateQrCode(maxPayload);
  assert.equal(maxQr.version, 6);
  assert.equal(maxQr.size, 41);

  assert.throws(() => generateQrCode("a".repeat(MAX_QR_BYTE_LENGTH + 1)), {
    name: "RangeError",
  });

  // 5. UTF-8 multibyte support
  const utf8Qr = generateQrCode("https://fornolab.app/pt/pão");
  assert.equal(utf8Qr.size, 21 + 4 * (utf8Qr.version - 1));
  assert.ok(utf8Qr.svgPath.length > 50);

  // 6. Deterministic output
  const again = generateQrCode(recipeUrl);
  assert.equal(again.svgPath, medQr.svgPath);

  console.log("All QR SVG generator tests passed!");
}

run();
