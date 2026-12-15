import { getIngredientGroupKey, normalizeGroupName } from "./formula";

export interface EditorGroupSection<T extends { groupName: string }> {
  key: string;
  name: string | null;
  items: Array<{ row: T; index: number }>;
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
