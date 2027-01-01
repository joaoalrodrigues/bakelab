import assert from "node:assert/strict";
import {
  validateRecipeYieldPayload,
  YIELD_PAN_SIZE_MAX_LENGTH,
} from "../yield";

function run() {
  // 1. Valid values in PT (comma decimal) and EN (dot decimal)
  const ptValid = validateRecipeYieldPayload(
    {
      yieldUnits: "2",
      yieldUnitWeightGrams: "485,5",
      yieldPanSize: "  Forma   de pão 20x10  ",
    },
    "pt"
  );
  assert.equal(ptValid.ok, true);
  if (ptValid.ok) {
    assert.deepEqual(ptValid.data, {
      yieldUnits: 2,
      yieldUnitWeightGrams: 485.5,
      yieldPanSize: "Forma de pão 20x10",
    });
  }

  const enValid = validateRecipeYieldPayload(
    {
      yieldUnits: 12,
      yieldUnitWeightGrams: "92.256",
      yieldPanSize: "Half sheet pan",
    },
    "en"
  );
  assert.equal(enValid.ok, true);
  if (enValid.ok) {
    assert.deepEqual(enValid.data, {
      yieldUnits: 12,
      yieldUnitWeightGrams: 92.26,
      yieldPanSize: "Half sheet pan",
    });
  }

  // 2. Clearing all fields to null
  const cleared = validateRecipeYieldPayload(
    {
      yieldUnits: "  ",
      yieldUnitWeightGrams: "",
      yieldPanSize: "   ",
    },
    "pt"
  );
  assert.equal(cleared.ok, true);
  if (cleared.ok) {
    assert.deepEqual(cleared.data, {
      yieldUnits: null,
      yieldUnitWeightGrams: null,
      yieldPanSize: null,
    });
  }

  // 3. Invalid units: zero, negative, non-integer, non-numeric
  assert.equal(validateRecipeYieldPayload({ yieldUnits: "0" }, "pt").ok, false);
  assert.equal(validateRecipeYieldPayload({ yieldUnits: "-2" }, "pt").ok, false);
  assert.equal(validateRecipeYieldPayload({ yieldUnits: "2,5" }, "pt").ok, false);
  assert.equal(validateRecipeYieldPayload({ yieldUnits: "2.5" }, "en").ok, false);
  assert.equal(validateRecipeYieldPayload({ yieldUnits: "abc" }, "en").ok, false);

  // 4. Invalid weight per unit: zero, negative, non-numeric
  assert.equal(
    validateRecipeYieldPayload({ yieldUnitWeightGrams: "0" }, "pt").ok,
    false
  );
  assert.equal(
    validateRecipeYieldPayload({ yieldUnitWeightGrams: "-10" }, "pt").ok,
    false
  );
  assert.equal(
    validateRecipeYieldPayload({ yieldUnitWeightGrams: "xyz" }, "en").ok,
    false
  );

  // 5. Pan size length limit
  assert.equal(
    validateRecipeYieldPayload(
      { yieldPanSize: "a".repeat(YIELD_PAN_SIZE_MAX_LENGTH + 1) },
      "pt"
    ).ok,
    false
  );

  console.log("yield.test.ts: ALL PASSED");
}

run();
