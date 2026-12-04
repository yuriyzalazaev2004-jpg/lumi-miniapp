import assert from 'node:assert/strict';
import test from 'node:test';
import { mealRanking, portionEnergy } from '../app/food-guide.js';
test('portion energy uses servings and returns unknown for missing ingredients',()=>{
  const parts=[{name:'Яйца',g:200},{name:'Соль',g:5}];
  assert.equal(portionEnergy({servings:2,parts},{Яйца:[143],Соль:[0]}),143);
  assert.equal(portionEnergy({servings:2,parts},{Яйца:[143]}),null);
});
test('food goal rankings preserve dishes and put unknown portions last',()=>{
  const rows=[80,null,400,210].map(energy=>({energy,missing:0,recipe:{minutes:10}}));
  assert.deepEqual(mealRanking(rows,'lighter').map(row=>row.energy),[80,210,400,null]);
  assert.deepEqual(mealRanking(rows,'heartier').map(row=>row.energy),[400,210,80,null]);
  assert.equal(mealRanking(rows,'maintain')[0].energy,210);
});
