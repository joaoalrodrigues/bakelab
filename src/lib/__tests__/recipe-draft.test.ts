import assert from "node:assert/strict";
import {
  moveRowToSectionId,
  reconcileRowsWithSections,
  type EditorSectionMeta,
} from "../editor-groups";
import { computeFormulaSummary } from "../formula";
import {
  areDraftStatesEqual,
  clearRecipeDraft,
  formatDraftTime,
  getRecipeDraftStorageKey,
  parseStoredRecipeDraft,
  readRecipeDraft,
  writeRecipeDraft,
  type RecipeDraftFormState,
  type StoredRecipeDraft,
} from "../recipe-draft";

function createMemoryStorage(): Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
> {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

const baseState: RecipeDraftFormState = {
  title: "Pão Campagne",
  categorySelect: "Pães",
  customCategory: "",
  commitMessage: "Versão inicial da fórmula",
  isPublic: false,
  yieldUnits: "12",
  yieldUnitWeightGrams: "80",
  yieldPanSize: "forma de bolo inglês 22 cm",
  instructions: "Autólise 45 min",
  rows: [
    {
      localId: "row-1",
      name: "Farinha T65",
      weightGrams: "500",
      pricePerKg: "24",
      isPriceOverride: false,
      groupName: "Massa",
      isBaseFlour: true,
    },
    {
      localId: "row-2",
      name: "Água",
      weightGrams: "375",
      pricePerKg: "",
      isPriceOverride: false,
      groupName: "Massa",
      isBaseFlour: false,
    },
  ],
};

// 1. Storage keys are isolated by user, mode, and recipeId
assert.equal(
  getRecipeDraftStorageKey("user-1", "create"),
  "fornolab:draft:user-1:new"
);
assert.equal(
  getRecipeDraftStorageKey("user-2", "create"),
  "fornolab:draft:user-2:new"
);
assert.equal(
  getRecipeDraftStorageKey("user-1", "edit", "rec-99"),
  "fornolab:draft:user-1:edit:rec-99"
);
assert.throws(() => getRecipeDraftStorageKey("", "create"));
assert.throws(() => getRecipeDraftStorageKey("user-1", "edit"));

// 2. Draft time formatting produces HH:MM
const sampleDate = new Date(2026, 0, 15, 8, 5, 0);
assert.equal(formatDraftTime(sampleDate.getTime()), "08:05");

// 3. State equality ignores transient localId differences
const clonedWithDifferentIds: RecipeDraftFormState = {
  ...baseState,
  rows: baseState.rows.map((r, idx) => ({
    ...r,
    localId: `other-${idx}`,
  })),
};
assert.equal(areDraftStatesEqual(baseState, clonedWithDifferentIds), true);

const modifiedState: RecipeDraftFormState = {
  ...baseState,
  title: "Pão Campagne 75%",
};
assert.equal(areDraftStatesEqual(baseState, modifiedState), false);

const yieldModifiedState: RecipeDraftFormState = {
  ...baseState,
  yieldUnits: "16",
};
assert.equal(areDraftStatesEqual(baseState, yieldModifiedState), false);

const priceModifiedState: RecipeDraftFormState = {
  ...baseState,
  rows: baseState.rows.map((r, idx) =>
    idx === 0 ? { ...r, pricePerKg: "28" } : r
  ),
};
assert.equal(areDraftStatesEqual(baseState, priceModifiedState), false);

const groupModifiedState: RecipeDraftFormState = {
  ...baseState,
  rows: baseState.rows.map((r, idx) =>
    idx === 0 ? { ...r, groupName: "Pré-fermento" } : r
  ),
};
assert.equal(areDraftStatesEqual(baseState, groupModifiedState), false);

// Legacy stored draft without yield or pricePerKg fields remains compatible
const legacyDraftRaw = JSON.stringify({
  version: 1,
  userId: "user-1",
  mode: "create",
  recipeId: null,
  savedAt: sampleDate.getTime(),
  state: {
    title: "Pão Antigo",
    categorySelect: "Pães",
    customCategory: "",
    commitMessage: "v1",
    isPublic: false,
    instructions: "Assar",
    rows: [
      {
        localId: "row-1",
        name: "Farinha T65",
        weightGrams: "500",
        isBaseFlour: true,
      },
    ],
  },
});
const parsedLegacyDraft = parseStoredRecipeDraft(
  legacyDraftRaw,
  "user-1",
  "create"
);
assert.ok(parsedLegacyDraft);
assert.equal(parsedLegacyDraft.state.yieldUnits, "");
assert.equal(parsedLegacyDraft.state.yieldUnitWeightGrams, "");
assert.equal(parsedLegacyDraft.state.yieldPanSize, "");
assert.equal(parsedLegacyDraft.state.rows[0].pricePerKg, "");
assert.equal(parsedLegacyDraft.state.rows[0].isPriceOverride, false);
assert.equal(parsedLegacyDraft.state.rows[0].groupName, "");
assert.equal(parsedLegacyDraft.state.percentageBaseMode, "total_flour");
assert.equal(parsedLegacyDraft.state.showHydrationMode, "auto");
assert.deepEqual(parsedLegacyDraft.state.prefermentGroups, []);
assert.equal(parsedLegacyDraft.state.rows[0].isPreferment, false);

// Preferment, base mode & hydration changes are detected in draft equality
const prefermentModifiedState: RecipeDraftFormState = {
  ...baseState,
  percentageBaseMode: "custom_base",
  prefermentGroups: ["Poolish"],
  rows: baseState.rows.map((r, idx) =>
    idx === 1
      ? {
          ...r,
          isPreferment: true,
          prefermentType: "levain",
          prefermentHydrationPct: "100",
        }
      : r
  ),
};
assert.equal(areDraftStatesEqual(baseState, prefermentModifiedState), false);

// 4. Write, read, and user isolation
const storage = createMemoryStorage();
const user1Draft: StoredRecipeDraft = {
  version: 1,
  userId: "user-1",
  mode: "create",
  recipeId: null,
  savedAt: sampleDate.getTime(),
  state: baseState,
};

assert.equal(writeRecipeDraft(storage, user1Draft), true);

// User 1 can read their own draft
const restoredUser1 = readRecipeDraft(storage, "user-1", "create");
assert.ok(restoredUser1);
assert.equal(restoredUser1.state.title, "Pão Campagne");
assert.equal(restoredUser1.state.rows.length, 2);

// User 2 cannot read User 1's draft (different key)
const restoredUser2 = readRecipeDraft(storage, "user-2", "create");
assert.equal(restoredUser2, null);

// Even if raw JSON from User 1 were copied under User 2's key, parser rejects mismatched userId
storage.setItem(
  getRecipeDraftStorageKey("user-2", "create"),
  JSON.stringify(user1Draft)
);
assert.equal(readRecipeDraft(storage, "user-2", "create"), null);

// Edit mode draft isolation by recipeId
const editDraft: StoredRecipeDraft = {
  version: 1,
  userId: "user-1",
  mode: "edit",
  recipeId: "rec-1",
  savedAt: sampleDate.getTime(),
  state: modifiedState,
};
assert.equal(writeRecipeDraft(storage, editDraft), true);
assert.ok(readRecipeDraft(storage, "user-1", "edit", "rec-1"));
assert.equal(readRecipeDraft(storage, "user-1", "edit", "rec-2"), null);

// 5. Clearing removes the draft
clearRecipeDraft(storage, "user-1", "create");
assert.equal(readRecipeDraft(storage, "user-1", "create"), null);

// 6. Malformed JSON is rejected gracefully
assert.equal(parseStoredRecipeDraft("{not-json", "user-1", "create"), null);
assert.equal(
  parseStoredRecipeDraft(
    JSON.stringify({ version: 1, userId: "user-1", mode: "create", recipeId: null, savedAt: 123, state: { ...baseState, rows: [] } }),
    "user-1",
    "create"
  ),
  null
);

// 7. P0.1 Regression: create section -> move Levain -> remove empty row -> autosave -> restore
{
  const initialSections: EditorSectionMeta[] = [
    { id: "sec-levain-1", name: "Levain", lastValidName: "Levain", isPreferment: true },
  ];
  const initialRows: RecipeDraftFormState["rows"] = [
    { localId: "r-flour", name: "Farinha", weightGrams: "500", pricePerKg: "", isPriceOverride: false, groupName: "", sectionId: null, ingredientType: "flour", isBaseFlour: true },
    { localId: "r-water", name: "Água", weightGrams: "150", pricePerKg: "", isPriceOverride: false, groupName: "", sectionId: null, ingredientType: "liquid", hydrationContributionPct: "100", isBaseFlour: false },
    { localId: "r-milk", name: "Leite", weightGrams: "200", pricePerKg: "", isPriceOverride: false, groupName: "", sectionId: null, ingredientType: "dairy", hydrationContributionPct: "87", isBaseFlour: false },
    { localId: "r-salt", name: "Sal", weightGrams: "10", pricePerKg: "", isPriceOverride: false, groupName: "", sectionId: null, ingredientType: "salt", isSaltMode: "yes", isBaseFlour: false },
    { localId: "r-levain", name: "Levain", weightGrams: "100", pricePerKg: "", isPriceOverride: false, groupName: "", sectionId: null, ingredientType: "preferment", isPreferment: true, prefermentType: "levain", prefermentHydrationPct: "100", isBaseFlour: false },
    { localId: "r-empty", name: "", weightGrams: "", pricePerKg: "", isPriceOverride: false, groupName: "Levain", sectionId: "sec-levain-1", ingredientType: null, isBaseFlour: false },
  ];

  // Move Levain into new section, then remove the empty placeholder row
  const movedRows = moveRowToSectionId(initialRows, initialSections, "r-levain", "sec-levain-1");
  const afterRemoveEmpty = movedRows.filter((r) => r.localId !== "r-empty");

  const draftBeforeReload: RecipeDraftFormState = {
    ...baseState,
    sections: initialSections,
    prefermentGroups: ["levain"],
    rows: afterRemoveEmpty,
  };

  const draftStorage = createMemoryStorage();
  assert.equal(
    writeRecipeDraft(draftStorage, {
      version: 1,
      userId: "user-1",
      mode: "create",
      recipeId: null,
      savedAt: sampleDate.getTime(),
      state: draftBeforeReload,
    }),
    true
  );

  const restored = readRecipeDraft(draftStorage, "user-1", "create");
  assert.ok(restored);
  assert.ok(restored.state.sections);
  const reconciled = reconcileRowsWithSections(restored.state.rows, restored.state.sections);
  const levainRow = reconciled.find((r) => r.name === "Levain");
  assert.ok(levainRow, "Levain must remain after move, remove empty, and draft restore");
  assert.equal(levainRow.weightGrams, "100");
  assert.equal(levainRow.ingredientType, "preferment");
  assert.equal(levainRow.isPreferment, true);
  assert.equal(levainRow.sectionId, "sec-levain-1");
  assert.equal(levainRow.groupName, "Levain");

  const summaryAfterRestore = computeFormulaSummary(
    reconciled.map((r) => ({
      name: r.name,
      weightGrams: Number(r.weightGrams || 0),
      isBaseFlour: r.isBaseFlour,
      ingredientType: r.ingredientType,
      isPreferment: r.isPreferment,
      prefermentType: r.prefermentType,
      prefermentHydrationPct: r.prefermentHydrationPct ? Number(r.prefermentHydrationPct) : null,
      hydrationContributionPct: r.hydrationContributionPct ? Number(r.hydrationContributionPct) : null,
      groupName: r.groupName,
    }))
  );
  assert.equal(summaryAfterRestore.totalWeightGrams, 960);
  assert.equal(summaryAfterRestore.totalFlourGrams, 550);

  // Legacy draft without sectionId still reconciles by groupName
  const legacyNoSectionIdRaw = JSON.stringify({
    version: 1,
    userId: "user-1",
    mode: "create",
    recipeId: null,
    savedAt: sampleDate.getTime(),
    state: {
      ...draftBeforeReload,
      rows: afterRemoveEmpty.map(({ sectionId: _ignored, ...rest }) => rest),
    },
  });
  const parsedLegacyNoSid = parseStoredRecipeDraft(legacyNoSectionIdRaw, "user-1", "create");
  assert.ok(parsedLegacyNoSid);
  const legacyReconciled = reconcileRowsWithSections(
    parsedLegacyNoSid.state.rows,
    parsedLegacyNoSid.state.sections ?? []
  );
  assert.equal(legacyReconciled.find((r) => r.name === "Levain")?.sectionId, "sec-levain-1");

  // areDraftStatesEqual detects sectionId and section metadata changes
  const differentSectionId: RecipeDraftFormState = {
    ...draftBeforeReload,
    rows: afterRemoveEmpty.map((r) =>
      r.localId === "r-levain" ? { ...r, sectionId: null } : r
    ),
  };
  assert.equal(areDraftStatesEqual(draftBeforeReload, differentSectionId), false);

  const differentSectionPrefFlag: RecipeDraftFormState = {
    ...draftBeforeReload,
    sections: initialSections.map((s) => ({ ...s, isPreferment: false })),
  };
  assert.equal(areDraftStatesEqual(draftBeforeReload, differentSectionPrefFlag), false);
}

console.log("All recipe draft tests passed!");
