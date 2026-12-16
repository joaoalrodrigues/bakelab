import {
  DEFAULT_PERCENTAGE_BASE_MODE,
  normalizePercentageBaseMode,
  type IngredientType,
  type PercentageBaseMode,
  type PrefermentType,
} from "./constants";
import {
  computeCostPerUnit,
  computeFormulaSummary,
  getIngredientGroupKey,
  normalizeIngredientName,
  normalizePrefermentGroups,
  type FormulaComputationOptions,
  type FormulaIngredientInput,
  type IngredientPriceSource,
} from "./formula";

export interface VersionSnapshot {
  id: string;
  versionNumber: number;
  title: string;
  category: string;
  commitMessage: string;
  instructions: string;
  percentageBaseMode?: PercentageBaseMode | string | null;
  showHydration?: boolean | null;
  prefermentGroups?: string[] | null;
  yieldUnits?: number | null;
  yieldUnitWeightGrams?: number | null;
  yieldPanSize?: string | null;
  createdAt: Date | string;
  ingredients: FormulaIngredientInput[];
}

export interface NormalizedYieldSnapshot {
  yieldUnits: number | null;
  yieldUnitWeightGrams: number | null;
  yieldPanSize: string | null;
}

export interface YieldDiff {
  changed: boolean;
  unitsChanged: boolean;
  unitWeightChanged: boolean;
  panSizeChanged: boolean;
  left: NormalizedYieldSnapshot;
  right: NormalizedYieldSnapshot;
  deltaUnits: number | null;
  deltaUnitWeightGrams: number | null;
}

export interface IngredientDiffSide {
  name: string;
  weightGrams: number;
  pricePerKg: number | null;
  priceSource: IngredientPriceSource | null;
  legacyManualPricePerKg: number | null;
  cost: number | null;
  groupName: string | null;
  bakersPct: number | null;
  massPct: number | null;
  ingredientType: IngredientType;
  effectiveHydrationContributionPct: number;
  isBaseFlour: boolean;
  isPreferment: boolean;
  prefermentType: PrefermentType | null;
  prefermentHydrationPct: number | null;
  hydrationContributionPct: number | null;
  isSalt: boolean | null;
}

export type IngredientDiffStatus =
  | "added"
  | "removed"
  | "modified"
  | "unchanged";

export interface IngredientDiffRow {
  key: string;
  name: string;
  status: IngredientDiffStatus;
  left: IngredientDiffSide | null;
  right: IngredientDiffSide | null;
  deltaGrams: number | null;
  deltaPct: number | null;
  deltaPricePerKg: number | null;
  deltaCost: number | null;
  baseFlourChanged: boolean;
  prefermentChanged: boolean;
  prefermentCostModeChanged: boolean;
  typeChanged: boolean;
  hydrationChanged: boolean;
  priceChanged: boolean;
  groupChanged: boolean;
}

export interface InstructionDiffRow {
  leftLineNumber: number | null;
  leftText: string;
  leftType: "removed" | "unchanged" | "empty";
  rightLineNumber: number | null;
  rightText: string;
  rightType: "added" | "unchanged" | "empty";
}

export interface VersionDiffResult {
  leftVersion: VersionSnapshot;
  rightVersion: VersionSnapshot;
  titleChanged: boolean;
  categoryChanged: boolean;
  yieldDiff: YieldDiff;
  totalWeightLeft: number;
  totalWeightRight: number;
  totalWeightDelta: number;
  baseFlourLeft: number;
  baseFlourRight: number;
  baseFlourDelta: number;
  percentageBaseModeLeft: PercentageBaseMode;
  percentageBaseModeRight: PercentageBaseMode;
  percentageBaseModeChanged: boolean;
  totalHydrationLeft: number | null;
  totalHydrationRight: number | null;
  totalHydrationDelta: number | null;
  finalDoughHydrationLeft: number | null;
  finalDoughHydrationRight: number | null;
  prefermentChanged: boolean;
  totalCostLeft: number | null;
  totalCostRight: number | null;
  totalCostDelta: number | null;
  costPerUnitLeft: number | null;
  costPerUnitRight: number | null;
  costPerUnitDelta: number | null;
  hasAnyCost: boolean;
  costChanged: boolean;
  hasAnyGroup: boolean;
  groupsChanged: boolean;
  leftGroups: string[];
  rightGroups: string[];
  ingredientRows: IngredientDiffRow[];
  ingredientStats: {
    added: number;
    removed: number;
    modified: number;
    unchanged: number;
  };
  instructionRows: InstructionDiffRow[];
  instructionStats: {
    addedLines: number;
    removedLines: number;
  };
}

function approxEqual(a: number | null, b: number | null, epsilon = 0.05): boolean {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  return Math.abs(a - b) < epsilon;
}

export function diffIngredients(
  leftIngredients: FormulaIngredientInput[],
  rightIngredients: FormulaIngredientInput[],
  leftOptions?: FormulaComputationOptions,
  rightOptions?: FormulaComputationOptions
): IngredientDiffRow[] {
  const leftSummary = computeFormulaSummary(leftIngredients, 1, leftOptions);
  const rightSummary = computeFormulaSummary(rightIngredients, 1, rightOptions);

  type IndexedItem = {
    index: number;
    item: (typeof leftSummary.ingredients)[number];
  };

  // Stage 1: match by (groupKey, normalizedName) so same-name ingredients in different groups stay paired
  const leftExactBuckets = new Map<string, IndexedItem[]>();
  leftSummary.ingredients.forEach((item, index) => {
    const exactKey = `${getIngredientGroupKey(item.groupName)}::${normalizeIngredientName(item.name)}`;
    const list = leftExactBuckets.get(exactKey) ?? [];
    list.push({ index, item });
    leftExactBuckets.set(exactKey, list);
  });

  const matchedLeftIndices = new Set<number>();
  const rightMatches = new Map<number, IndexedItem>();

  rightSummary.ingredients.forEach((rightItem, rightIndex) => {
    const exactKey = `${getIngredientGroupKey(rightItem.groupName)}::${normalizeIngredientName(rightItem.name)}`;
    const candidates = leftExactBuckets.get(exactKey);
    const match = candidates?.shift();
    if (match) {
      matchedLeftIndices.add(match.index);
      rightMatches.set(rightIndex, match);
    }
  });

  // Stage 2: match remaining items by normalizedName only (detects moved groups)
  const leftNameBuckets = new Map<string, IndexedItem[]>();
  leftSummary.ingredients.forEach((item, index) => {
    if (matchedLeftIndices.has(index)) return;
    const nameKey = normalizeIngredientName(item.name);
    const list = leftNameBuckets.get(nameKey) ?? [];
    list.push({ index, item });
    leftNameBuckets.set(nameKey, list);
  });

  rightSummary.ingredients.forEach((rightItem, rightIndex) => {
    if (rightMatches.has(rightIndex)) return;
    const nameKey = normalizeIngredientName(rightItem.name);
    const candidates = leftNameBuckets.get(nameKey);
    const match = candidates?.shift();
    if (match) {
      matchedLeftIndices.add(match.index);
      rightMatches.set(rightIndex, match);
    }
  });

  const rowsWithOrder: Array<{ orderKey: number; row: IngredientDiffRow }> = [];

  rightSummary.ingredients.forEach((rightItem, rightIndex) => {
    const key = normalizeIngredientName(rightItem.name);
    const match = rightMatches.get(rightIndex);

    if (match) {
      const leftItem = match.item;
      const weightSame = approxEqual(leftItem.weightGrams, rightItem.weightGrams, 0.01);
      const pctSame = approxEqual(leftItem.bakersPct, rightItem.bakersPct, 0.05);
      const baseFlourChanged = leftItem.isBaseFlour !== rightItem.isBaseFlour;
      const prefermentChanged =
        leftItem.isPreferment !== rightItem.isPreferment ||
        leftItem.prefermentType !== rightItem.prefermentType ||
        !approxEqual(
          leftItem.prefermentBreakdown?.hydrationPct ?? null,
          rightItem.prefermentBreakdown?.hydrationPct ?? null,
          0.05
        ) ||
        !approxEqual(
          leftItem.prefermentBreakdown?.flourGrams ?? null,
          rightItem.prefermentBreakdown?.flourGrams ?? null,
          0.05
        ) ||
        !approxEqual(
          leftItem.prefermentBreakdown?.waterGrams ?? null,
          rightItem.prefermentBreakdown?.waterGrams ?? null,
          0.05
        );
      const typeChanged =
        leftItem.effectiveIngredientType !== rightItem.effectiveIngredientType;
      const hydrationChanged = !approxEqual(
        leftItem.effectiveHydrationContributionPct,
        rightItem.effectiveHydrationContributionPct,
        0.05
      );
      const hydrationRoleChanged =
        typeChanged || hydrationChanged || leftItem.isSalt !== rightItem.isSalt;
      const priceChanged = !approxEqual(leftItem.pricePerKg, rightItem.pricePerKg, 0.005);
      const prefermentCostModeChanged =
        (leftItem.prefermentCostDetails?.legacyManualPricePerKg ?? null) !==
          null &&
        (rightItem.prefermentCostDetails?.legacyManualPricePerKg ?? null) ===
          null;
      const groupChanged = leftItem.groupName !== rightItem.groupName;

      const status: IngredientDiffStatus =
        weightSame &&
        pctSame &&
        !baseFlourChanged &&
        !prefermentChanged &&
        !prefermentCostModeChanged &&
        !hydrationRoleChanged &&
        !priceChanged &&
        !groupChanged
          ? "unchanged"
          : "modified";

      const deltaGrams = rightItem.weightGrams - leftItem.weightGrams;
      const deltaPct =
        leftItem.bakersPct !== null && rightItem.bakersPct !== null
          ? rightItem.bakersPct - leftItem.bakersPct
          : null;
      const deltaPricePerKg =
        leftItem.pricePerKg !== null && rightItem.pricePerKg !== null
          ? rightItem.pricePerKg - leftItem.pricePerKg
          : null;
      const deltaCost =
        leftItem.cost !== null || rightItem.cost !== null
          ? (rightItem.cost ?? 0) - (leftItem.cost ?? 0)
          : null;

      rowsWithOrder.push({
        orderKey: rightIndex,
        row: {
          key: `${key}-${rightIndex}`,
          name: rightItem.name,
          status,
          left: {
            name: leftItem.name,
            weightGrams: leftItem.weightGrams,
            pricePerKg: leftItem.pricePerKg,
            priceSource: leftItem.priceSource ?? null,
            legacyManualPricePerKg:
              leftItem.prefermentCostDetails?.legacyManualPricePerKg ?? null,
            cost: leftItem.cost,
            groupName: leftItem.groupName,
            bakersPct: leftItem.bakersPct,
            massPct: leftItem.massPct,
            ingredientType: leftItem.effectiveIngredientType,
            effectiveHydrationContributionPct:
              leftItem.effectiveHydrationContributionPct,
            isBaseFlour: leftItem.isBaseFlour,
            isPreferment: leftItem.isPreferment,
            prefermentType: leftItem.prefermentType,
            prefermentHydrationPct:
              leftItem.prefermentBreakdown?.hydrationPct ?? null,
            hydrationContributionPct: leftItem.hydrationContributionPct,
            isSalt: leftItem.isSalt,
          },
          right: {
            name: rightItem.name,
            weightGrams: rightItem.weightGrams,
            pricePerKg: rightItem.pricePerKg,
            priceSource: rightItem.priceSource ?? null,
            legacyManualPricePerKg:
              rightItem.prefermentCostDetails?.legacyManualPricePerKg ?? null,
            cost: rightItem.cost,
            groupName: rightItem.groupName,
            bakersPct: rightItem.bakersPct,
            massPct: rightItem.massPct,
            ingredientType: rightItem.effectiveIngredientType,
            effectiveHydrationContributionPct:
              rightItem.effectiveHydrationContributionPct,
            isBaseFlour: rightItem.isBaseFlour,
            isPreferment: rightItem.isPreferment,
            prefermentType: rightItem.prefermentType,
            prefermentHydrationPct:
              rightItem.prefermentBreakdown?.hydrationPct ?? null,
            hydrationContributionPct: rightItem.hydrationContributionPct,
            isSalt: rightItem.isSalt,
          },
          deltaGrams,
          deltaPct,
          deltaPricePerKg,
          deltaCost,
          baseFlourChanged,
          prefermentChanged,
          prefermentCostModeChanged,
          typeChanged,
          hydrationChanged,
          priceChanged,
          groupChanged,
        },
      });
    } else {
      rowsWithOrder.push({
        orderKey: rightIndex,
        row: {
          key: `added-${key}-${rightIndex}`,
          name: rightItem.name,
          status: "added",
          left: null,
          right: {
            name: rightItem.name,
            weightGrams: rightItem.weightGrams,
            pricePerKg: rightItem.pricePerKg,
            priceSource: rightItem.priceSource ?? null,
            legacyManualPricePerKg:
              rightItem.prefermentCostDetails?.legacyManualPricePerKg ?? null,
            cost: rightItem.cost,
            groupName: rightItem.groupName,
            bakersPct: rightItem.bakersPct,
            massPct: rightItem.massPct,
            ingredientType: rightItem.effectiveIngredientType,
            effectiveHydrationContributionPct:
              rightItem.effectiveHydrationContributionPct,
            isBaseFlour: rightItem.isBaseFlour,
            isPreferment: rightItem.isPreferment,
            prefermentType: rightItem.prefermentType,
            prefermentHydrationPct:
              rightItem.prefermentBreakdown?.hydrationPct ?? null,
            hydrationContributionPct: rightItem.hydrationContributionPct,
            isSalt: rightItem.isSalt,
          },
          deltaGrams: rightItem.weightGrams,
          deltaPct: rightItem.bakersPct,
          deltaPricePerKg: rightItem.pricePerKg,
          deltaCost: rightItem.cost,
          baseFlourChanged: false,
          prefermentChanged: rightItem.isPreferment,
          prefermentCostModeChanged: false,
          typeChanged: false,
          hydrationChanged: false,
          priceChanged: rightItem.pricePerKg !== null,
          groupChanged: rightItem.groupName !== null,
        },
      });
    }
  });

  leftSummary.ingredients.forEach((leftItem, leftIndex) => {
    if (matchedLeftIndices.has(leftIndex)) return;
    const key = normalizeIngredientName(leftItem.name);
    rowsWithOrder.push({
      orderKey: leftIndex + 0.5,
      row: {
        key: `removed-${key}-${leftIndex}`,
        name: leftItem.name,
        status: "removed",
        left: {
          name: leftItem.name,
          weightGrams: leftItem.weightGrams,
          pricePerKg: leftItem.pricePerKg,
          priceSource: leftItem.priceSource ?? null,
          legacyManualPricePerKg:
            leftItem.prefermentCostDetails?.legacyManualPricePerKg ?? null,
          cost: leftItem.cost,
          groupName: leftItem.groupName,
          bakersPct: leftItem.bakersPct,
          massPct: leftItem.massPct,
          ingredientType: leftItem.effectiveIngredientType,
          effectiveHydrationContributionPct:
            leftItem.effectiveHydrationContributionPct,
          isBaseFlour: leftItem.isBaseFlour,
          isPreferment: leftItem.isPreferment,
          prefermentType: leftItem.prefermentType,
          prefermentHydrationPct:
            leftItem.prefermentBreakdown?.hydrationPct ?? null,
          hydrationContributionPct: leftItem.hydrationContributionPct,
          isSalt: leftItem.isSalt,
        },
        right: null,
        deltaGrams: -leftItem.weightGrams,
        deltaPct: leftItem.bakersPct !== null ? -leftItem.bakersPct : null,
        deltaPricePerKg:
          leftItem.pricePerKg !== null ? -leftItem.pricePerKg : null,
        deltaCost: leftItem.cost !== null ? -leftItem.cost : null,
        baseFlourChanged: false,
        prefermentChanged: leftItem.isPreferment,
        prefermentCostModeChanged: false,
        typeChanged: false,
        hydrationChanged: false,
        priceChanged: leftItem.pricePerKg !== null,
        groupChanged: leftItem.groupName !== null,
      },
    });
  });

  return rowsWithOrder
    .sort((a, b) => a.orderKey - b.orderKey)
    .map((entry) => entry.row);
}

type RawOp =
  | { type: "unchanged"; text: string }
  | { type: "removed"; text: string }
  | { type: "added"; text: string };

export function diffInstructionsSideBySide(
  leftText: string,
  rightText: string
): { rows: InstructionDiffRow[]; addedLines: number; removedLines: number } {
  const leftLines = leftText.replace(/\r\n/g, "\n").split("\n");
  const rightLines = rightText.replace(/\r\n/g, "\n").split("\n");

  const n = leftLines.length;
  const m = rightLines.length;

  // LCS dynamic programming table
  const dp: number[][] = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0)
  );

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (leftLines[i] === rightLines[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const ops: RawOp[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (leftLines[i] === rightLines[j]) {
      ops.push({ type: "unchanged", text: leftLines[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: "removed", text: leftLines[i] });
      i++;
    } else {
      ops.push({ type: "added", text: rightLines[j] });
      j++;
    }
  }
  while (i < n) {
    ops.push({ type: "removed", text: leftLines[i++] });
  }
  while (j < m) {
    ops.push({ type: "added", text: rightLines[j++] });
  }

  // Pair contiguous removed/added blocks side-by-side
  const rows: InstructionDiffRow[] = [];
  let leftLineNum = 1;
  let rightLineNum = 1;
  let addedLines = 0;
  let removedLines = 0;

  let idx = 0;
  while (idx < ops.length) {
    const op = ops[idx];
    if (op.type === "unchanged") {
      rows.push({
        leftLineNumber: leftLineNum++,
        leftText: op.text,
        leftType: "unchanged",
        rightLineNumber: rightLineNum++,
        rightText: op.text,
        rightType: "unchanged",
      });
      idx++;
      continue;
    }

    const removedBlock: string[] = [];
    const addedBlock: string[] = [];

    while (idx < ops.length && ops[idx].type !== "unchanged") {
      if (ops[idx].type === "removed") {
        removedBlock.push(ops[idx].text);
        removedLines++;
      } else {
        addedBlock.push(ops[idx].text);
        addedLines++;
      }
      idx++;
    }

    const maxLen = Math.max(removedBlock.length, addedBlock.length);
    for (let k = 0; k < maxLen; k++) {
      const hasLeft = k < removedBlock.length;
      const hasRight = k < addedBlock.length;
      rows.push({
        leftLineNumber: hasLeft ? leftLineNum++ : null,
        leftText: hasLeft ? removedBlock[k] : "",
        leftType: hasLeft ? "removed" : "empty",
        rightLineNumber: hasRight ? rightLineNum++ : null,
        rightText: hasRight ? addedBlock[k] : "",
        rightType: hasRight ? "added" : "empty",
      });
    }
  }

  return { rows, addedLines, removedLines };
}

function normalizeYield(version: VersionSnapshot): NormalizedYieldSnapshot {
  const yieldUnits =
    typeof version.yieldUnits === "number" &&
    Number.isFinite(version.yieldUnits) &&
    version.yieldUnits > 0
      ? Math.round(version.yieldUnits)
      : null;

  const yieldUnitWeightGrams =
    typeof version.yieldUnitWeightGrams === "number" &&
    Number.isFinite(version.yieldUnitWeightGrams) &&
    version.yieldUnitWeightGrams > 0
      ? version.yieldUnitWeightGrams
      : null;

  const yieldPanSize =
    typeof version.yieldPanSize === "string" &&
    version.yieldPanSize.trim().length > 0
      ? version.yieldPanSize.trim()
      : null;

  return {
    yieldUnits,
    yieldUnitWeightGrams,
    yieldPanSize,
  };
}

export function diffYield(
  leftVersion: VersionSnapshot,
  rightVersion: VersionSnapshot
): YieldDiff {
  const left = normalizeYield(leftVersion);
  const right = normalizeYield(rightVersion);

  const unitsChanged = left.yieldUnits !== right.yieldUnits;
  const unitWeightChanged = !approxEqual(
    left.yieldUnitWeightGrams,
    right.yieldUnitWeightGrams
  );
  const panSizeChanged = left.yieldPanSize !== right.yieldPanSize;

  return {
    changed: unitsChanged || unitWeightChanged || panSizeChanged,
    unitsChanged,
    unitWeightChanged,
    panSizeChanged,
    left,
    right,
    deltaUnits:
      left.yieldUnits !== null && right.yieldUnits !== null
        ? right.yieldUnits - left.yieldUnits
        : null,
    deltaUnitWeightGrams:
      left.yieldUnitWeightGrams !== null && right.yieldUnitWeightGrams !== null
        ? right.yieldUnitWeightGrams - left.yieldUnitWeightGrams
        : null,
  };
}

export function diffVersions(
  leftVersion: VersionSnapshot,
  rightVersion: VersionSnapshot
): VersionDiffResult {
  const leftOptions: FormulaComputationOptions = {
    percentageBaseMode:
      leftVersion.percentageBaseMode ?? DEFAULT_PERCENTAGE_BASE_MODE,
    showHydration: leftVersion.showHydration ?? null,
    prefermentGroups: leftVersion.prefermentGroups ?? [],
  };
  const rightOptions: FormulaComputationOptions = {
    percentageBaseMode:
      rightVersion.percentageBaseMode ?? DEFAULT_PERCENTAGE_BASE_MODE,
    showHydration: rightVersion.showHydration ?? null,
    prefermentGroups: rightVersion.prefermentGroups ?? [],
  };

  const leftSummary = computeFormulaSummary(
    leftVersion.ingredients,
    1,
    leftOptions
  );
  const rightSummary = computeFormulaSummary(
    rightVersion.ingredients,
    1,
    rightOptions
  );
  const ingredientRows = diffIngredients(
    leftVersion.ingredients,
    rightVersion.ingredients,
    leftOptions,
    rightOptions
  );

  const ingredientStats = ingredientRows.reduce(
    (acc, row) => {
      acc[row.status]++;
      return acc;
    },
    { added: 0, removed: 0, modified: 0, unchanged: 0 }
  );

  const instructionDiff = diffInstructionsSideBySide(
    leftVersion.instructions,
    rightVersion.instructions
  );

  const yieldDiff = diffYield(leftVersion, rightVersion);

  const totalCostLeft = leftSummary.totalCost;
  const totalCostRight = rightSummary.totalCost;
  const totalCostDelta =
    totalCostLeft !== null || totalCostRight !== null
      ? (totalCostRight ?? 0) - (totalCostLeft ?? 0)
      : null;

  const costPerUnitLeft = computeCostPerUnit(
    totalCostLeft,
    yieldDiff.left.yieldUnits
  );
  const costPerUnitRight = computeCostPerUnit(
    totalCostRight,
    yieldDiff.right.yieldUnits
  );
  const costPerUnitDelta =
    costPerUnitLeft !== null && costPerUnitRight !== null
      ? costPerUnitRight - costPerUnitLeft
      : null;

  const hasAnyCost = totalCostLeft !== null || totalCostRight !== null;
  const costChanged =
    !approxEqual(totalCostLeft, totalCostRight, 0.005) ||
    !approxEqual(costPerUnitLeft, costPerUnitRight, 0.005) ||
    ingredientRows.some((row) => row.priceChanged);

  const leftGroups = leftSummary.groups
    .map((g) => g.name)
    .filter((name): name is string => name !== null);
  const rightGroups = rightSummary.groups
    .map((g) => g.name)
    .filter((name): name is string => name !== null);
  const hasAnyGroup = leftGroups.length > 0 || rightGroups.length > 0;
  const groupsChanged =
    ingredientRows.some((row) => row.groupChanged) ||
    leftGroups.join("|") !== rightGroups.join("|");

  const percentageBaseModeLeft = normalizePercentageBaseMode(
    leftVersion.percentageBaseMode
  );
  const percentageBaseModeRight = normalizePercentageBaseMode(
    rightVersion.percentageBaseMode
  );
  const percentageBaseModeChanged =
    percentageBaseModeLeft !== percentageBaseModeRight;

  const totalHydrationLeft = leftSummary.shouldShowHydration
    ? leftSummary.totalHydrationPct
    : null;
  const totalHydrationRight = rightSummary.shouldShowHydration
    ? rightSummary.totalHydrationPct
    : null;
  const totalHydrationDelta =
    totalHydrationLeft !== null && totalHydrationRight !== null
      ? totalHydrationRight - totalHydrationLeft
      : null;

  const leftPrefGroupsKey = normalizePrefermentGroups(
    leftVersion.prefermentGroups
  ).join("|");
  const rightPrefGroupsKey = normalizePrefermentGroups(
    rightVersion.prefermentGroups
  ).join("|");
  const prefermentChanged =
    leftPrefGroupsKey !== rightPrefGroupsKey ||
    ingredientRows.some((row) => row.prefermentChanged);

  return {
    leftVersion,
    rightVersion,
    titleChanged: leftVersion.title !== rightVersion.title,
    categoryChanged: leftVersion.category !== rightVersion.category,
    yieldDiff,
    totalWeightLeft: leftSummary.totalWeightGrams,
    totalWeightRight: rightSummary.totalWeightGrams,
    totalWeightDelta:
      rightSummary.totalWeightGrams - leftSummary.totalWeightGrams,
    baseFlourLeft: leftSummary.totalBaseFlourGrams,
    baseFlourRight: rightSummary.totalBaseFlourGrams,
    baseFlourDelta:
      rightSummary.totalBaseFlourGrams - leftSummary.totalBaseFlourGrams,
    percentageBaseModeLeft,
    percentageBaseModeRight,
    percentageBaseModeChanged,
    totalHydrationLeft,
    totalHydrationRight,
    totalHydrationDelta,
    finalDoughHydrationLeft: leftSummary.shouldShowHydration
      ? leftSummary.finalDoughHydrationPct
      : null,
    finalDoughHydrationRight: rightSummary.shouldShowHydration
      ? rightSummary.finalDoughHydrationPct
      : null,
    prefermentChanged,
    totalCostLeft,
    totalCostRight,
    totalCostDelta,
    costPerUnitLeft,
    costPerUnitRight,
    costPerUnitDelta,
    hasAnyCost,
    costChanged,
    hasAnyGroup,
    groupsChanged,
    leftGroups,
    rightGroups,
    ingredientRows,
    ingredientStats,
    instructionRows: instructionDiff.rows,
    instructionStats: {
      addedLines: instructionDiff.addedLines,
      removedLines: instructionDiff.removedLines,
    },
  };
}
