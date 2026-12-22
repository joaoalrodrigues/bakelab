import assert from "node:assert/strict";
import {
  classifyDdtWaterTempWarning,
  computeDdtWaterTemp,
  DDT_FRICTION_PRESETS,
  detectFormulaHasPreferment,
} from "../ddt";

function run() {
  // 1. Standard formula WITHOUT preferment: 3 * DDT - ambient - flour - friction
  const noPref = computeDdtWaterTemp({
    targetDdtC: 25,
    ambientTempC: 22,
    flourTempC: 21,
    frictionFactorC: 8,
    hasPreferment: false,
  });
  // 3*25 - 22 - 21 - 8 = 75 - 51 = 24
  assert.equal(noPref.multiplier, 3);
  assert.equal(noPref.usesPreferment, false);
  assert.equal(noPref.waterTempC, 24);
  assert.equal(noPref.warning, "normal");

  // 2. Standard formula WITH preferment: 4 * DDT - ambient - flour - preferment - friction
  const withPref = computeDdtWaterTemp({
    targetDdtC: 26,
    ambientTempC: 24,
    flourTempC: 23,
    prefermentTempC: 25,
    frictionFactorC: 12,
    hasPreferment: true,
  });
  // 4*26 - 24 - 23 - 25 - 12 = 104 - 84 = 20
  assert.equal(withPref.multiplier, 4);
  assert.equal(withPref.usesPreferment, true);
  assert.equal(withPref.waterTempC, 20);
  assert.equal(withPref.warning, "normal");

  // 3. Decimal inputs and rounding to 1 decimal place
  const decimals = computeDdtWaterTemp({
    targetDdtC: 24.5,
    ambientTempC: 23.2,
    flourTempC: 22.1,
    frictionFactorC: 7.5,
    hasPreferment: false,
  });
  // 3*24.5 - 23.2 - 22.1 - 7.5 = 73.5 - 52.8 = 20.7
  assert.equal(decimals.waterTempC, 20.7);
  assert.equal(decimals.warning, "normal");

  // 4. Warning: ice_recommended (< 4°C)
  const iceCase = computeDdtWaterTemp({
    targetDdtC: 23,
    ambientTempC: 32,
    flourTempC: 28,
    frictionFactorC: 12,
    hasPreferment: false,
  });
  // 3*23 - 32 - 28 - 12 = 69 - 72 = -3
  assert.equal(iceCase.waterTempC, -3);
  assert.equal(iceCase.warning, "ice_recommended");
  assert.equal(classifyDdtWaterTempWarning(3.9), "ice_recommended");
  assert.equal(classifyDdtWaterTempWarning(4), "normal");

  // 5. Warning: too_hot_for_yeast (> 45°C)
  const hotCase = computeDdtWaterTemp({
    targetDdtC: 28,
    ambientTempC: 12,
    flourTempC: 14,
    frictionFactorC: 2,
    hasPreferment: false,
  });
  // 3*28 - 12 - 14 - 2 = 84 - 28 = 56
  assert.equal(hotCase.waterTempC, 56);
  assert.equal(hotCase.warning, "too_hot_for_yeast");
  assert.equal(classifyDdtWaterTempWarning(45), "normal");
  assert.equal(classifyDdtWaterTempWarning(45.1), "too_hot_for_yeast");

  // 6. hasPreferment=true but prefermentTempC omitted falls back safely to 3-factor
  const missingPrefTemp = computeDdtWaterTemp({
    targetDdtC: 25,
    ambientTempC: 22,
    flourTempC: 21,
    frictionFactorC: 8,
    hasPreferment: true,
    prefermentTempC: null,
  });
  assert.equal(missingPrefTemp.usesPreferment, false);
  assert.equal(missingPrefTemp.multiplier, 3);
  assert.equal(missingPrefTemp.waterTempC, 24);

  // 7. Non-finite input throws RangeError
  assert.throws(() =>
    computeDdtWaterTemp({
      targetDdtC: Number.NaN,
      ambientTempC: 22,
      flourTempC: 21,
      frictionFactorC: 8,
    })
  );

  // 8. Presets check
  const presetMap = new Map(
    DDT_FRICTION_PRESETS.map((p) => [p.id, p.frictionFactorC])
  );
  assert.equal(presetMap.get("hand"), 2);
  assert.equal(presetMap.get("planetary"), 8);
  assert.equal(presetMap.get("spiral"), 12);
  assert.equal(presetMap.get("custom"), null);

  // 9. Preferment auto-detection
  assert.equal(detectFormulaHasPreferment(null), false);
  assert.equal(
    detectFormulaHasPreferment({
      prefermentGroups: ["Levain"],
      ingredients: [],
    }),
    true
  );
  assert.equal(
    detectFormulaHasPreferment({
      ingredients: [{ name: "Farinha", ingredientType: "flour" }],
    }),
    false
  );
  assert.equal(
    detectFormulaHasPreferment({
      ingredients: [{ name: "Fermento Natural", ingredientType: "preferment" }],
    }),
    true
  );
  assert.equal(
    detectFormulaHasPreferment({
      ingredients: [{ name: "Água", groupName: "Poolish" }],
    }),
    true
  );

  console.log("All DDT calculator tests passed!");
}

run();
