import assert from 'node:assert/strict';
import test from 'node:test';
import { RUSSIAN_RECIPES } from '../recipes-ru.js';
import { EXTRA_RECIPES, RECIPE_CATALOG, RECIPE_NUTRITION } from '../recipes-more.js';
import { mealOrder, matchesRecipe, portionEnergy } from '../app/food-guide.js';

test('new recipes preserve the old catalog and have complete, portion-scalable data', () => {
  assert.deepEqual(RECIPE_CATALOG.slice(0, RUSSIAN_RECIPES.length), RUSSIAN_RECIPES);
  assert.equal(EXTRA_RECIPES.length, 42);
  assert.equal(new Set(RECIPE_CATALOG.map(recipe => recipe.name)).size, RECIPE_CATALOG.length);
  for (const meal of mealOrder) assert.ok(EXTRA_RECIPES.some(recipe => recipe.meal === meal));
  for (const recipe of EXTRA_RECIPES) {
    assert.ok(mealOrder.includes(recipe.meal), recipe.name);
    assert.ok(Number.isInteger(recipe.servings) && recipe.servings >= 1, recipe.name);
    assert.ok(Number.isInteger(recipe.minutes) && recipe.minutes >= 5, recipe.name);
    assert.ok(recipe.steps.length >= 3 && recipe.steps.every(step => step.length > 10), recipe.name);
    assert.ok(recipe.parts.length >= 3 && recipe.parts.every(part => part.g > 0), recipe.name);
    for (const { name } of recipe.parts) assert.ok(Object.hasOwn(RECIPE_NUTRITION, name), name);
    assert.ok(portionEnergy(recipe, RECIPE_NUTRITION) > 0, recipe.name);
  }
});

test('recipe search accepts dish names, ingredients, multiple words and ё/е', () => {
  const soup = RECIPE_CATALOG.find(recipe => recipe.name === 'Суп из красной чечевицы');
  assert.equal(matchesRecipe(soup, 'ЧЕСНОК, чечевиц'), true);
  assert.equal(matchesRecipe(soup, 'суп морковь'), true);
  assert.equal(matchesRecipe(soup, 'чечевиц лосось'), false);
  assert.equal(matchesRecipe(RECIPE_CATALOG.find(recipe => recipe.name.startsWith('Тосты со свёклой')), 'свекл'), true);
  assert.equal(matchesRecipe(soup, ''), true);
});
