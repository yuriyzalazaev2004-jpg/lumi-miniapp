import assert from 'node:assert/strict';
import test from 'node:test';
import { RECIPE_CATALOG } from '../recipes-more.js';
import { matchesRecipeTime, matchesRecipeStock, totalRecipeMinutes } from '../app/food-guide.js';

test('duration bands are exclusive and include announced boundaries', () => {
  const cases = [[15,'quick'],[16,'medium'],[30,'medium'],[31,'slow']];
  for (const [minutes, expected] of cases) {
    const recipe = { minutes };
    assert.deepEqual(['quick','medium','slow'].filter(time => matchesRecipeTime(recipe,time)), [expected]);
  }
  for (const recipe of RECIPE_CATALOG) {
    assert.equal(['quick','medium','slow'].filter(time => matchesRecipeTime(recipe,time)).length, 1, recipe.name);
    assert.ok(matchesRecipeTime(recipe,''));
  }
});

test('passive cooling does not count as a quick recipe', () => {
  const oats = RECIPE_CATALOG.find(recipe => recipe.name.startsWith('Ленивая овсянка'));
  const sweets = RECIPE_CATALOG.find(recipe => recipe.name.startsWith('Трюфели из овсянки'));
  assert.equal(totalRecipeMinutes(oats), 370);
  assert.equal(totalRecipeMinutes(sweets), 35);
  for (const recipe of [oats,sweets]) {
    assert.equal(matchesRecipeTime(recipe,'quick'), false);
    assert.equal(matchesRecipeTime(recipe,'slow'), true);
  }
});

test('stock modes differentiate ready dishes and ones with up to 2 missing ingredients', () => {
  assert.deepEqual([0,1,2,3].filter(count => matchesRecipeStock(count,'ready')), [0]);
  assert.deepEqual([0,1,2,3].filter(count => matchesRecipeStock(count,'almost')), [0,1,2]);
  assert.deepEqual([0,1,2,3].filter(count => matchesRecipeStock(count,'')), [0,1,2,3]);
});
