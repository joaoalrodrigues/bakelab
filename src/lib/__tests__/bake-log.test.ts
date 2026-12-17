import assert from "node:assert/strict";
import {
  canDeleteBakeLog,
  canDeleteRecipeComment,
  canWriteBakeLog,
  canWriteRecipeComment,
  formatBakeMinutes,
  formatTempC,
  normalizeScaleInput,
  validateBakeLogPayload,
  validateRecipeCommentBody,
} from "../bake-log";

function run() {
  // 1. Permissions: Diário exclusivo do dono vs Comentários abertos
  assert.equal(canWriteBakeLog({ authorId: "owner-1" }, "owner-1"), true);
  assert.equal(canWriteBakeLog({ authorId: "owner-1" }, "other-2"), false);
  assert.equal(canWriteBakeLog({ authorId: "owner-1" }, null), false);
  assert.equal(canWriteBakeLog({ authorId: null }, "owner-1"), false);

  assert.equal(
    canDeleteBakeLog({ authorId: "owner-1", recipeAuthorId: "owner-1" }, "owner-1"),
    true
  );
  assert.equal(
    canDeleteBakeLog({ authorId: "legacy-2", recipeAuthorId: "owner-1" }, "owner-1"),
    true
  );
  assert.equal(
    canDeleteBakeLog({ authorId: "legacy-2", recipeAuthorId: "owner-1" }, "legacy-2"),
    true
  );
  assert.equal(
    canDeleteBakeLog({ authorId: "owner-1", recipeAuthorId: "owner-1" }, "other-3"),
    false
  );

  assert.equal(
    canWriteRecipeComment({ isPublic: true, authorId: "owner-1" }, "other-2"),
    true
  );
  assert.equal(
    canWriteRecipeComment({ isPublic: true, authorId: "owner-1" }, null),
    false
  );
  assert.equal(
    canWriteRecipeComment({ isPublic: false, authorId: "owner-1" }, "other-2"),
    false
  );
  assert.equal(
    canWriteRecipeComment({ isPublic: false, authorId: "owner-1" }, "owner-1"),
    true
  );

  assert.equal(
    canDeleteRecipeComment(
      { authorId: "commenter-2", recipeAuthorId: "owner-1" },
      "commenter-2"
    ),
    true
  );
  assert.equal(
    canDeleteRecipeComment(
      { authorId: "commenter-2", recipeAuthorId: "owner-1" },
      "owner-1"
    ),
    true
  );
  assert.equal(
    canDeleteRecipeComment(
      { authorId: "commenter-2", recipeAuthorId: "owner-1" },
      "stranger-3"
    ),
    false
  );

  // 2. Structured bake log validation (temp + time + photo without free-text notes)
  const structuredOnly = validateBakeLogPayload({
    versionNumber: 2,
    outcome: "excelente",
    ovenTempC: "245",
    bakeTimeMinutes: "42",
    fermentationTime: "4h bulk + 14h geladeira",
    ambientTempC: "26,5",
    doughTempC: "24",
    scaleUsed: "1.5",
    photoUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/",
    notes: "",
  });
  assert.equal(structuredOnly.ok, true);
  if (structuredOnly.ok) {
    assert.equal(structuredOnly.data.versionNumber, 2);
    assert.equal(structuredOnly.data.outcome, "excelente");
    assert.equal(structuredOnly.data.ovenTempC, 245);
    assert.equal(structuredOnly.data.bakeTimeMinutes, 42);
    assert.equal(
      structuredOnly.data.fermentationTime,
      "4h bulk + 14h geladeira"
    );
    assert.equal(structuredOnly.data.ambientTempC, 26.5);
    assert.equal(structuredOnly.data.doughTempC, 24);
    assert.equal(structuredOnly.data.scaleUsed, "1.5x");
    assert.ok(structuredOnly.data.photoUrl?.startsWith("data:image/jpeg;base64,"));
    assert.equal(structuredOnly.data.notes, "");
  }

  // 3. Notes-only payload still works
  const notesOnly = validateBakeLogPayload({
    versionNumber: 1,
    outcome: "sucesso",
    notes: "Pestana abriu muito bem hoje.",
  });
  assert.equal(notesOnly.ok, true);

  // 4. Unselected outcome (e.g. after form reset) must be rejected
  const missingOutcome = validateBakeLogPayload({
    versionNumber: 1,
    outcome: "",
    ovenTempC: "230",
    notes: "Teste sem avaliação",
  });
  assert.equal(missingOutcome.ok, false);

  // 5. Empty content with outcome only must be rejected
  const emptyContent = validateBakeLogPayload({
    versionNumber: 1,
    outcome: "sucesso",
    notes: " ",
  });
  assert.equal(emptyContent.ok, false);

  // 6. Invalid bounds & unsafe photo URL
  assert.equal(
    validateBakeLogPayload({
      versionNumber: 1,
      outcome: "ajuste",
      ovenTempC: "800",
    }).ok,
    false
  );
  assert.equal(
    validateBakeLogPayload({
      versionNumber: 1,
      outcome: "ajuste",
      bakeTimeMinutes: "12.5",
    }).ok,
    false
  );
  assert.equal(
    validateBakeLogPayload({
      versionNumber: 1,
      outcome: "ajuste",
      photoUrl: "javascript:alert(1)",
      notes: "Teste XSS",
    }).ok,
    false
  );

  // 7. Scale normalization & formatting
  assert.equal(normalizeScaleInput("2"), "2x");
  assert.equal(normalizeScaleInput("1,5"), "1.5x");
  assert.equal(normalizeScaleInput("2 formas"), "2 formas");
  assert.equal(normalizeScaleInput("  "), null);

  assert.equal(formatTempC(245), "245°C");
  assert.equal(formatTempC(26.5), "26,5°C");
  assert.equal(formatBakeMinutes(42), "42 min");

  // 8. Comment validation
  assert.equal(validateRecipeCommentBody(" ").ok, false);
  assert.equal(validateRecipeCommentBody("a").ok, false);
  const validComment = validateRecipeCommentBody("  Ficou incrível!  ");
  assert.equal(validComment.ok, true);
  if (validComment.ok) {
    assert.equal(validComment.body, "Ficou incrível!");
  }

  console.log("All bake log & comment tests passed!");
}

run();
