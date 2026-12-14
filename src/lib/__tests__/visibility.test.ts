import assert from "node:assert/strict";
import { canViewRecipe } from "../recipes-data";

function run() {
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

  console.log("All recipe visibility tests passed!");
}

run();
