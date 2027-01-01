import assert from "node:assert/strict";
import {
  canAddBakeLogPhoto,
  canDeleteBakeLog,
  canDeleteRecipeComment,
  canWriteBakeLog,
  canWriteRecipeComment,
  formatBakeMinutes,
  formatTempC,
  getBakeLogPhotoLimit,
  getBakeLogPhotoPermissions,
  getEffectiveBakeLogPhotos,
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
  // P2.6: private recipes reject new comments even from the owner
  assert.equal(
    canWriteRecipeComment({ isPublic: false, authorId: "owner-1" }, "owner-1"),
    false
  );
  // Returning a recipe to public re-enables commenting
  assert.equal(
    canWriteRecipeComment({ isPublic: true, authorId: "owner-1" }, "owner-1"),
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

  // 9. Multi-photo validation (FREE max 1 vs PRO max 6)
  // P1.1: shared permission helper must be identical regardless of locale (pt/en)
  assert.equal(getBakeLogPhotoLimit("FREE"), 1);
  assert.equal(getBakeLogPhotoLimit(null), 1);
  assert.equal(getBakeLogPhotoLimit("PRO"), 6);
  assert.equal(canAddBakeLogPhoto("FREE", 0), true);
  assert.equal(canAddBakeLogPhoto("FREE", 1), false);
  assert.equal(canAddBakeLogPhoto("PRO", 5), true);
  assert.equal(canAddBakeLogPhoto("PRO", 6), false);

  const freePerm0 = getBakeLogPhotoPermissions("FREE", 0);
  assert.equal(freePerm0.maxPhotos, 1);
  assert.equal(freePerm0.remainingSlots, 1);
  assert.equal(freePerm0.canAddPhoto, true);
  assert.equal(freePerm0.allowMultiple, false);

  const freePerm1 = getBakeLogPhotoPermissions("FREE", 1);
  assert.equal(freePerm1.maxPhotos, 1);
  assert.equal(freePerm1.remainingSlots, 0);
  assert.equal(freePerm1.canAddPhoto, false);
  assert.equal(freePerm1.allowMultiple, false);

  const sampleImg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/";

  // P1.1: Free account with 0 vs 1 photo, outcome selected vs unselected, in pt and en
  for (const loc of ["pt", "en"] as const) {
    const free0Selected = validateBakeLogPayload(
      { versionNumber: 1, outcome: "excelente", notes: "OK" },
      loc,
      { plan: "FREE" }
    );
    assert.equal(free0Selected.ok, true);

    const free1Selected = validateBakeLogPayload(
      {
        versionNumber: 1,
        outcome: "excelente",
        photos: [{ url: sampleImg, caption: "Miolo" }],
      },
      loc,
      { plan: "FREE" }
    );
    assert.equal(free1Selected.ok, true);

    const free0Unselected = validateBakeLogPayload(
      { versionNumber: 1, outcome: "", notes: "OK" },
      loc,
      { plan: "FREE" }
    );
    assert.equal(free0Unselected.ok, false);

    const free1Unselected = validateBakeLogPayload(
      {
        versionNumber: 1,
        outcome: "",
        photos: [{ url: sampleImg }],
      },
      loc,
      { plan: "FREE" }
    );
    assert.equal(free1Unselected.ok, false);

    const free2Selected = validateBakeLogPayload(
      {
        versionNumber: 1,
        outcome: "excelente",
        photos: [{ url: sampleImg }, { url: sampleImg }],
      },
      loc,
      { plan: "FREE" }
    );
    assert.equal(free2Selected.ok, false);
  }

  const freeOnePhoto = validateBakeLogPayload(
    {
      versionNumber: 1,
      outcome: "excelente",
      photos: [{ url: sampleImg, caption: "  Miolo aberto  " }],
    },
    "pt",
    { plan: "FREE" }
  );
  assert.equal(freeOnePhoto.ok, true);
  if (freeOnePhoto.ok) {
    assert.equal(freeOnePhoto.data.photos.length, 1);
    assert.equal(freeOnePhoto.data.photos[0].caption, "Miolo aberto");
    assert.equal(freeOnePhoto.data.photoUrl, sampleImg);
  }

  const freeTwoPhotos = validateBakeLogPayload(
    {
      versionNumber: 1,
      outcome: "excelente",
      photos: [
        { url: sampleImg, caption: "Foto 1" },
        { url: sampleImg, caption: "Foto 2" },
      ],
    },
    "pt",
    { plan: "FREE" }
  );
  assert.equal(freeTwoPhotos.ok, false);

  const proSixPhotos = validateBakeLogPayload(
    {
      versionNumber: 1,
      outcome: "excelente",
      photos: Array.from({ length: 6 }, (_, i) => ({
        url: sampleImg,
        caption: `Etapa ${i + 1}`,
      })),
    },
    "en",
    { plan: "PRO" }
  );
  assert.equal(proSixPhotos.ok, true);
  if (proSixPhotos.ok) {
    assert.equal(proSixPhotos.data.photos.length, 6);
    assert.equal(proSixPhotos.data.photos[5].sortOrder, 5);
    assert.equal(proSixPhotos.data.photoUrl, sampleImg);
  }

  const proSevenPhotos = validateBakeLogPayload(
    {
      versionNumber: 1,
      outcome: "excelente",
      photos: Array.from({ length: 7 }, () => ({ url: sampleImg })),
    },
    "en",
    { plan: "PRO" }
  );
  assert.equal(proSevenPhotos.ok, false);

  // PRO allows larger HD data URL (> 700KB, <= 1.2MB) while FREE rejects it
  const hdDataUrl = `data:image/jpeg;base64,${"A".repeat(800_000)}`;
  assert.equal(
    validateBakeLogPayload(
      { versionNumber: 1, outcome: "sucesso", photos: [{ url: hdDataUrl }] },
      "pt",
      { plan: "FREE" }
    ).ok,
    false
  );
  assert.equal(
    validateBakeLogPayload(
      { versionNumber: 1, outcome: "sucesso", photos: [{ url: hdDataUrl }] },
      "pt",
      { plan: "PRO" }
    ).ok,
    true
  );

  // Caption max length
  assert.equal(
    validateBakeLogPayload(
      {
        versionNumber: 1,
        outcome: "sucesso",
        photos: [{ url: sampleImg, caption: "x".repeat(161) }],
      },
      "pt",
      { plan: "PRO" }
    ).ok,
    false
  );

  // getEffectiveBakeLogPhotos fallback & sorting
  const legacyOnly = getEffectiveBakeLogPhotos({
    photoUrl: "https://example.com/old.jpg",
  });
  assert.equal(legacyOnly.length, 1);
  assert.equal(legacyOnly[0].url, "https://example.com/old.jpg");

  const multiSorted = getEffectiveBakeLogPhotos({
    photoUrl: "https://example.com/old.jpg",
    photos: [
      { id: "p2", url: "https://example.com/2.jpg", caption: "2", sortOrder: 1 },
      { id: "p1", url: "https://example.com/1.jpg", caption: "1", sortOrder: 0 },
    ],
  });
  assert.equal(multiSorted.length, 2);
  assert.equal(multiSorted[0].id, "p1");
  assert.equal(multiSorted[1].id, "p2");

  console.log("All bake log & comment tests passed!");
}

run();
