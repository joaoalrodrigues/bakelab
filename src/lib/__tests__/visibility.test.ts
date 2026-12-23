import assert from "node:assert/strict";
import {
  FREE_MAX_PRIVATE_RECIPES,
  FREE_MONTHLY_IMPORT_LIMIT,
  PLAN_LIMITS,
} from "../constants";
import { canViewRecipe, canViewRecipeCosts } from "../recipes-data";

function run() {
  // Plan limits invariants
  assert.equal(FREE_MONTHLY_IMPORT_LIMIT, 0);
  assert.equal(FREE_MAX_PRIVATE_RECIPES, 5);
  assert.equal(PLAN_LIMITS.FREE.maxImportsPerMonth, 0);
  assert.equal(PLAN_LIMITS.FREE.maxPrivateRecipes, 5);
  assert.equal(PLAN_LIMITS.PRO.maxImportsPerMonth, null);
  assert.equal(PLAN_LIMITS.PRO.maxPrivateRecipes, null);

  // Public recipes are visible to visitors, other users, and owners
  assert.equal(canViewRecipe({ isPublic: true, authorId: "u1" }, null), true);
  assert.equal(canViewRecipe({ isPublic: true, authorId: "u1" }, "u2"), true);
  assert.equal(canViewRecipe({ isPublic: true, authorId: "u1" }, "u1"), true);

  // Private recipes are ONLY visible to their owner
  assert.equal(canViewRecipe({ isPublic: false, authorId: "u1" }, null), false);
  assert.equal(canViewRecipe({ isPublic: false, authorId: "u1" }, undefined), false);
  assert.equal(canViewRecipe({ isPublic: false, authorId: "u1" }, "u2"), false);
  assert.equal(canViewRecipe({ isPublic: false, authorId: "u1" }, "u1"), true);

  // Private orphan recipe (authorId null) is never visible
  assert.equal(canViewRecipe({ isPublic: false, authorId: null }, "u1"), false);
  assert.equal(canViewRecipe({ isPublic: false, authorId: null }, null), false);

  // Recipe costs & PRO pricing are strictly visible ONLY to the PRO owner
  assert.equal(
    canViewRecipeCosts({ authorId: "u1", viewerUserId: "u1", viewerPlan: "PRO" }),
    true
  );
  assert.equal(
    canViewRecipeCosts({ authorId: "u1", viewerUserId: "u1", viewerPlan: "FREE" }),
    false
  );
  assert.equal(
    canViewRecipeCosts({ authorId: "u1", viewerUserId: "u2", viewerPlan: "PRO" }),
    false
  );
  assert.equal(
    canViewRecipeCosts({ authorId: "u1", viewerUserId: "u2", viewerPlan: "FREE" }),
    false
  );
  assert.equal(
    canViewRecipeCosts({ authorId: "u1", viewerUserId: null, viewerPlan: "PRO" }),
    false
  );
  assert.equal(
    canViewRecipeCosts({ authorId: null, viewerUserId: "u1", viewerPlan: "PRO" }),
    false
  );

  console.log("All recipe visibility & cost access tests passed!");
}

run();
