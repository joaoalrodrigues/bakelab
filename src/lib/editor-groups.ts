import { getIngredientGroupKey, normalizeGroupName } from "./formula";

export interface EditorGroupSection<T extends { groupName: string }> {
  key: string;
  name: string | null;
  items: Array<{ row: T; index: number }>;
}

export interface EditorSectionMeta {
  id: string;
  name: string;
  lastValidName: string;
  isPreferment: boolean;
}

export interface EditorRowWithSection {
  groupName: string;
  sectionId?: string | null;
}

/**
 * Groups editor rows in order of first appearance while preserving each row's
 * original flat index so calculations and reordering stay deterministic.
 */
export function groupEditorRows<T extends { groupName: string }>(
  rows: T[]
): EditorGroupSection<T>[] {
  const sections: EditorGroupSection<T>[] = [];
  const byKey = new Map<string, EditorGroupSection<T>>();

  rows.forEach((row, index) => {
    const cleanName = normalizeGroupName(row.groupName);
    const key = getIngredientGroupKey(cleanName);
    let section = byKey.get(key);
    if (!section) {
      section = { key, name: cleanName, items: [] };
      byKey.set(key, section);
      sections.push(section);
    }
    section.items.push({ row, index });
  });

  return sections;
}

export interface HydratedEditorSections<T extends EditorRowWithSection> {
  sections: EditorSectionMeta[];
  rows: T[];
}

/**
 * Builds stable section entities (`id` independent of the current typed text)
 * from saved recipe rows + `prefermentGroups`.
 */
export function buildInitialEditorSections<T extends EditorRowWithSection>(
  rows: T[],
  prefermentGroupKeys: string[] = []
): HydratedEditorSections<T> {
  const prefSet = new Set(
    prefermentGroupKeys.map((k) => getIngredientGroupKey(k))
  );
  const sections: EditorSectionMeta[] = [];
  const keyToId = new Map<string, string>();
  let seq = 1;

  const updatedRows = rows.map((row) => {
    const cleanName = normalizeGroupName(row.groupName);
    if (!cleanName) {
      return { ...row, groupName: "", sectionId: null };
    }
    const key = getIngredientGroupKey(cleanName);
    let id = keyToId.get(key);
    if (!id) {
      id = `sec-${seq++}`;
      keyToId.set(key, id);
      sections.push({
        id,
        name: cleanName,
        lastValidName: cleanName,
        isPreferment: prefSet.has(key),
      });
    }
    return { ...row, groupName: cleanName, sectionId: id };
  });

  return { sections, rows: updatedRows };
}

/**
 * Groups rows using stable `sectionId` entities so clearing a section's name
 * or keeping an empty section never loses focus, never deletes the section,
 * and never moves rows into "Sem seção".
 */
export function groupRowsBySectionMeta<T extends EditorRowWithSection>(
  rows: T[],
  sections: EditorSectionMeta[]
): Array<{
  id: string;
  section: EditorSectionMeta | null;
  items: Array<{ row: T; index: number }>;
}> {
  const bySectionId = new Map<string, Array<{ row: T; index: number }>>();
  for (const sec of sections) {
    bySectionId.set(sec.id, []);
  }
  const ungrouped: Array<{ row: T; index: number }> = [];

  rows.forEach((row, index) => {
    if (row.sectionId && bySectionId.has(row.sectionId)) {
      bySectionId.get(row.sectionId)!.push({ row, index });
    } else {
      ungrouped.push({ row, index });
    }
  });

  const result: Array<{
    id: string;
    section: EditorSectionMeta | null;
    items: Array<{ row: T; index: number }>;
  }> = sections.map((sec) => ({
    id: sec.id,
    section: sec,
    items: bySectionId.get(sec.id) ?? [],
  }));

  if (ungrouped.length > 0 || sections.length === 0) {
    result.push({
      id: "__ungrouped__",
      section: null,
      items: ungrouped,
    });
  }

  return result;
}

/** Renames every row belonging to `targetGroupKey` to `nextName`. */
export function renameEditorGroup<T extends { groupName: string }>(
  rows: T[],
  targetGroupKey: string,
  nextName: string
): T[] {
  return rows.map((row) =>
    getIngredientGroupKey(row.groupName) === targetGroupKey
      ? { ...row, groupName: nextName }
      : row
  );
}

/** Removes the group assignment from all rows in `targetGroupKey`. */
export function ungroupEditorSection<T extends { groupName: string }>(
  rows: T[],
  targetGroupKey: string
): T[] {
  return rows.map((row) =>
    getIngredientGroupKey(row.groupName) === targetGroupKey
      ? { ...row, groupName: "" }
      : row
  );
}

/** Inserts `newRow` right after the last row belonging to `targetGroupKey`. */
export function appendRowToEditorGroup<T extends { groupName: string }>(
  rows: T[],
  targetGroupKey: string,
  newRow: T
): T[] {
  let lastIndex = -1;
  rows.forEach((row, idx) => {
    if (getIngredientGroupKey(row.groupName) === targetGroupKey) {
      lastIndex = idx;
    }
  });

  if (lastIndex === -1) {
    return [...rows, newRow];
  }

  const copy = [...rows];
  copy.splice(lastIndex + 1, 0, newRow);
  return copy;
}

/** Inserts `newRow` right after the last row belonging to `targetSectionId`. */
export function appendRowToSectionId<T extends EditorRowWithSection>(
  rows: T[],
  targetSectionId: string | null,
  newRow: T
): T[] {
  let lastIndex = -1;
  rows.forEach((row, idx) => {
    const rowSid = row.sectionId ?? null;
    if (rowSid === targetSectionId) {
      lastIndex = idx;
    }
  });

  if (lastIndex === -1) {
    return [...rows, newRow];
  }

  const copy = [...rows];
  copy.splice(lastIndex + 1, 0, newRow);
  return copy;
}

/** Moves an entire group block up (-1) or down (+1) relative to other groups. */
export function moveEditorGroup<T extends { groupName: string }>(
  rows: T[],
  targetGroupKey: string,
  direction: -1 | 1
): T[] {
  const sections = groupEditorRows(rows);
  const currentIdx = sections.findIndex((s) => s.key === targetGroupKey);
  const targetIdx = currentIdx + direction;
  if (currentIdx === -1 || targetIdx < 0 || targetIdx >= sections.length) {
    return rows;
  }

  const reordered = [...sections];
  const [moved] = reordered.splice(currentIdx, 1);
  reordered.splice(targetIdx, 0, moved);
  return reordered.flatMap((section) => section.items.map((item) => item.row));
}

/** Moves a single row up (-1) or down (+1) within its own group section. */
export function moveRowWithinGroup<T extends { groupName: string }>(
  rows: T[],
  flatIndex: number,
  direction: -1 | 1
): T[] {
  if (flatIndex < 0 || flatIndex >= rows.length) return rows;
  const key = getIngredientGroupKey(rows[flatIndex].groupName);
  const sameGroupIndices: number[] = [];
  rows.forEach((row, idx) => {
    if (getIngredientGroupKey(row.groupName) === key) {
      sameGroupIndices.push(idx);
    }
  });

  const posInGroup = sameGroupIndices.indexOf(flatIndex);
  const targetPosInGroup = posInGroup + direction;
  if (
    posInGroup === -1 ||
    targetPosInGroup < 0 ||
    targetPosInGroup >= sameGroupIndices.length
  ) {
    return rows;
  }

  const swapFlatIndex = sameGroupIndices[targetPosInGroup];
  const copy = [...rows];
  const temp = copy[flatIndex];
  copy[flatIndex] = copy[swapFlatIndex];
  copy[swapFlatIndex] = temp;
  return copy;
}

/** Moves a single row to the end of `targetSectionId` (or ungrouped when `null`). */
export function moveRowToSectionId<
  T extends EditorRowWithSection & { localId: string },
>(
  rows: T[],
  sections: EditorSectionMeta[],
  localId: string,
  targetSectionId: string | null
): T[] {
  const movingRow = rows.find((r) => r.localId === localId);
  if (!movingRow) return rows;

  const targetSection = targetSectionId
    ? (sections.find((s) => s.id === targetSectionId) ?? null)
    : null;
  const nextGroupName = targetSection
    ? targetSection.name.trim() || targetSection.lastValidName
    : "";

  const updatedRow: T = {
    ...movingRow,
    sectionId: targetSection ? targetSection.id : null,
    groupName: nextGroupName,
  };
  const remaining = rows.filter((r) => r.localId !== localId);
  return appendRowToSectionId(
    remaining,
    targetSection ? targetSection.id : null,
    updatedRow
  );
}

/**
 * Re-attaches restored draft rows to stable `sectionId` entities.
 * If a row already has a matching `sectionId`, keeps it and syncs `groupName`.
 * If a legacy draft row lost `sectionId` (or was saved before `sectionId` existed),
 * falls back to matching `groupName` against each section's `name` / `lastValidName`.
 */
export function reconcileRowsWithSections<T extends EditorRowWithSection>(
  rows: T[],
  sections: EditorSectionMeta[]
): T[] {
  const byId = new Map<string, EditorSectionMeta>();
  const byKey = new Map<string, EditorSectionMeta>();
  for (const sec of sections) {
    byId.set(sec.id, sec);
    const nameKey = getIngredientGroupKey(sec.name);
    if (nameKey !== "__ungrouped__" && !byKey.has(nameKey)) {
      byKey.set(nameKey, sec);
    }
    const lastValidKey = getIngredientGroupKey(sec.lastValidName);
    if (lastValidKey !== "__ungrouped__" && !byKey.has(lastValidKey)) {
      byKey.set(lastValidKey, sec);
    }
  }

  return rows.map((row) => {
    const matchedById = row.sectionId ? byId.get(row.sectionId) : undefined;
    if (matchedById) {
      return {
        ...row,
        sectionId: matchedById.id,
        groupName: matchedById.name,
      };
    }

    const groupKey = getIngredientGroupKey(row.groupName);
    const matchedByName =
      groupKey !== "__ungrouped__" ? byKey.get(groupKey) : undefined;
    if (matchedByName) {
      return {
        ...row,
        sectionId: matchedByName.id,
        groupName: matchedByName.name,
      };
    }

    return {
      ...row,
      sectionId: null,
    };
  });
}

/** Moves a single row up (-1) or down (+1) within its stable sectionId. */
export function moveRowWithinSectionId<T extends EditorRowWithSection>(
  rows: T[],
  flatIndex: number,
  direction: -1 | 1
): T[] {
  if (flatIndex < 0 || flatIndex >= rows.length) return rows;
  const sid = rows[flatIndex].sectionId ?? null;
  const sameSectionIndices: number[] = [];
  rows.forEach((row, idx) => {
    if ((row.sectionId ?? null) === sid) {
      sameSectionIndices.push(idx);
    }
  });

  const posInSection = sameSectionIndices.indexOf(flatIndex);
  const targetPosInSection = posInSection + direction;
  if (
    posInSection === -1 ||
    targetPosInSection < 0 ||
    targetPosInSection >= sameSectionIndices.length
  ) {
    return rows;
  }

  const swapFlatIndex = sameSectionIndices[targetPosInSection];
  const copy = [...rows];
  const temp = copy[flatIndex];
  copy[flatIndex] = copy[swapFlatIndex];
  copy[swapFlatIndex] = temp;
  return copy;
}
