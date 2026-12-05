export const mealOrder=['Завтрак','Обед','Ужин','Перекус'];

export function portionEnergy(recipe,nutrition) {
  if (!recipe?.parts?.length || !Number.isFinite(recipe.servings) || recipe.servings<=0) return null;
  let total=0;
  for(const part of recipe.parts){
    const kcal=Object.prototype.hasOwnProperty.call(nutrition,part.name)?nutrition[part.name]?.[0]:undefined;
    if(!Number.isFinite(kcal)||!Number.isFinite(part.g)||part.g<0)return null;
    total+=kcal*part.g/100;
  }
  return Math.round(total/recipe.servings);
}

export function mealRanking(rows,goal) {
  if(goal==='all')return rows;
  const energies=rows.map(row=>row.energy).filter(Number.isFinite).sort((a,b)=>a-b);
  const mid=energies.length%2 ? energies[Math.floor(energies.length/2)] : (energies[energies.length/2-1]+energies[energies.length/2])/2;
  const score=value=>!Number.isFinite(value)?Infinity:goal==='lighter'?value:goal==='heartier'?-value:Math.abs(value-mid);
  return [...rows].sort((a,b)=>score(a.energy)-score(b.energy)||a.missing-b.missing||a.recipe.minutes-b.recipe.minutes);
}

export function matchesRecipe(recipe, query) {
  const clean = value => String(value ?? '').toLocaleLowerCase('ru').replaceAll('ё', 'е');
  const words = clean(query).match(/[\p{L}\p{N}]+/gu) || [];
  const fields = [recipe.name, ...recipe.parts.map(part => part.name)].map(clean);
  return words.every(word => fields.some(field => field.includes(word)));
}

export const recipeTimeOptions = [
  ['', 'Любое время'],
  ['quick', 'До 15 мин'],
  ['medium', '16–30 мин'],
  ['slow', 'Больше 30 мин'],
];

export function totalRecipeMinutes(recipe) {
  return recipe.minutes + (recipe.waitMinutes ?? 0);
}

export function matchesRecipeTime(recipe, time) {
  const total = totalRecipeMinutes(recipe);
  if (time === 'quick') return total <= 15;
  if (time === 'medium') return total > 15 && total <= 30;
  if (time === 'slow') return total > 30;
  return true;
}

export function matchesRecipeStock(missing, stockFilter) {
  if (stockFilter === 'ready') return missing === 0;
  if (stockFilter === 'almost') return missing <= 2;
  return true;
}
