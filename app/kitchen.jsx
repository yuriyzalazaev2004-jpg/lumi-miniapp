import React, { useState } from 'react';
import { AlertCircle, BookOpen, CalendarDays, Check, ChefHat, ChevronRight, Clock3, Package, Refrigerator, ShoppingBasket, SlidersHorizontal, Users, X } from 'lucide-react';
import KitchenArt from './kitchen-art.jsx';
import { mealOrder, mealRanking, matchesRecipe, matchesRecipeStock, matchesRecipeTime, portionEnergy, recipeTimeOptions, totalRecipeMinutes } from './food-guide.js';
import { RECIPE_NUTRITION, RECIPE_CATALOG } from '../recipes-more.js';
import { dayLabel, keys, kindOf, list, shift, titleOf, uid, when } from './model.js';
import { field, required } from './records.js';
import { Add, Dialog, Heading, Rows, Section } from './ui.jsx';
import './kitchen-polish.css';

const modes = [['fridge', 'Холодильник'], ['shopping', 'Покупки'], ['recipes', 'Рецепты'], ['plan', 'Меню']];
const icons = { fridge: Refrigerator, shopping: ShoppingBasket, recipes: BookOpen, plan: CalendarDays };
const mealTypes = mealOrder;
const amountLabel = (n, labels) => n + ' ' + labels[(n % 100 > 10 && n % 100 < 20) ? 2 : n % 10 === 1 ? 0 : [2,3,4].includes(n % 10) ? 1 : 2];
const categories = {
  'Овощи и зелень': 'Картофель|Огурцы|Помидоры|Морковь|Свёкла|Лук|Чеснок|Капуста|Тыква|Брокколи|Болгарский перец|Укроп|Петрушка|Кабачки|Баклажаны|Шпинат|Сельдерей',
  'Фрукты и ягоды': 'Яблоки|Груши|Бананы|Лимон|Клубника|Черника|Апельсины|Авокадо|Виноград',
  'Молочные и яйца': 'Яйца|Молоко|Сыр|Творог|Сметана|Сливочное масло|Йогурт|Кефир|Сливки|Моцарелла',
  'Мясо и рыба': 'Курица|Говядина|Фарш|Рыба|Колбаса варёная|Сосиски|Ветчина|Индейка|Лосось|Тунец|Тунец консервированный|Креветки',
  'Крупы и бакалея': 'Рис|Гречка|Овсянка|Перловка|Манка|Манная крупа|Мука|Макароны|Фасоль|Чечевица|Нут|Булгур|Киноа|Хлеб|Красная чечевица|Нут консервированный|Лаваш|Арахисовая паста|Соевый соус|Тофу',
};
const byName = Object.fromEntries(Object.entries(categories).flatMap(([category, products]) => products.split('|').map(name => [name, category])));
const products = [...new Set([...Object.keys(byName), ...Object.keys(RECIPE_NUTRITION), ...RECIPE_CATALOG.flatMap(recipe => recipe.parts.map(part => part.name))])]
  .sort((a, b) => a.localeCompare(b, 'ru'));
const normalize = value => String(value || '').trim().toLowerCase().replaceAll('ё', 'е');
const categoryOf = name => Object.hasOwn(byName, name) ? byName[name] : 'Прочее';
const categoryOptions = [...Object.keys(categories), 'Прочее'].map(value => [value, value]);
const recipeDurationLabel = recipe => {
  if (!recipe.waitMinutes) return recipe.minutes + ' мин';
  const rest = recipe.waitMinutes % 60 === 0 ? (recipe.waitMinutes / 60) + ' ч' : recipe.waitMinutes + ' мин';
  return recipe.minutes + ' мин + от ' + rest + ' ожидания';
};
const units = [['г', 'г'], ['кг', 'кг'], ['мл', 'мл'], ['л', 'л'], ['шт', 'шт'], ['уп.', 'уп.']];
const quantity = field('quantity', 'Количество', 'number', { min: 0, step: 0.01 });
const unit = field('unit', 'Единица', null, { options: units });
const foodDetail = row => [row.quantity !== undefined && row.quantity !== '' ? `${row.quantity} ${row.unit || ''}` : '',
  row.expiry ? 'Годен до ' + dayLabel(row.expiry) : '', row.category].filter(Boolean).join(' · ');

export default function Kitchen({ store, items, actions, today, kitchenMode }) {
  const [mode, setMode] = useState(()=>modes.some(([key])=>key===kitchenMode)?kitchenMode:'fridge');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [goal,setGoal]=useState('all');
  const [meal, setMeal] = useState('');
  const [opened, setOpened] = useState(null);
  const [servings, setServings] = useState(1);
  const [date, setDate] = useState(today);
  const [notice, setNotice] = useState('');
  const [recipeFiltersOpen, setRecipeFiltersOpen] = useState(false);
  const [cookTime, setCookTime] = useState('');
  const [stockFilter, setStockFilter] = useState('');
  const [extraStock, setExtraStock] = useState([]);
  const [stockInput, setStockInput] = useState('');
  const [stockError, setStockError] = useState('');
  const recipeFilterCount = [meal, cookTime, stockFilter, goal !== 'all', extraStock.length > 0].filter(Boolean).length;
  const [onlyExpiring, setOnlyExpiring] = useState(false);
  const [allProducts, setAllProducts] = useState(false);
  const choose = value => { setMode(value); setQuery(''); setOnlyExpiring(false); setAllProducts(false); };
  const savedCatalog = store.read(keys.catalog);
  const catalog = savedCatalog && typeof savedCatalog === 'object' && !Array.isArray(savedCatalog) ? savedCatalog : {};
  const fridge = [
    ...Object.entries(catalog).filter(([, row]) => row?.have).map(([name, row]) => ({ ...row, id: name, name, title: name, category: row.category || categoryOf(name) })),
    ...items.filter(row => kindOf(row) === 'kitchen' && !['shopping', 'purchase'].includes(row.kind))
      .map(row => ({ ...row, expiry: row.expiry ?? row.due, category: row.category || categoryOf(titleOf(row)) })),
  ];
  const shopping = list(store.read(keys.shopping));
  const pending = shopping.filter(row => !row.done);
  const purchased = shopping.filter(row => row.done);
  const plans = list(store.read(keys.meals)).sort(when);
  const match = name => normalize(name).includes(normalize(query));
  const available = fridge.filter(row => (!row.expiry || row.expiry >= today) && (row.quantity == null || row.quantity === '' || Number(row.quantity) > 0));
  const pantryNames = [...new Set(available.map(titleOf).filter(Boolean))].sort((a,b) => a.localeCompare(b, 'ru'));
  const selectedStock = new Set(extraStock.map(normalize));
  function missingGrams(recipe, count, part) {
    if (selectedStock.has(normalize(part.name))) return 0;
    const food = available.filter(row => normalize(titleOf(row)) === normalize(part.name));
    // Legacy stock may be marked available without a weighed quantity.
    if (food.some(row => row.quantity == null || row.quantity === '' || !['г', 'кг'].includes(row.unit))) return 0;
    const stocked = food.reduce((sum, row) => sum + (Number(row.quantity) || 0) * (row.unit === 'кг' ? 1000 : 1), 0);
    return Math.max(0, part.g * count / recipe.servings - stocked);
  }
  function missingParts(recipe, count = recipe.servings) {
    return recipe.parts.filter(part => missingGrams(recipe, count, part) > 0);
  }
  const expiring = fridge.filter(row => row.expiry && row.expiry <= shift(today, 3));
  const expiryLabel = row => !row.expiry ? '' : row.expiry < today ? 'Просрочен' : row.expiry === today ? 'Годен до сегодня' : '';
  const ranked = RECIPE_CATALOG.filter(recipe => matchesRecipe(recipe, query) && (!meal || recipe.meal === meal) && matchesRecipeTime(recipe, cookTime))
    .map(recipe => ({ recipe, missing: missingParts(recipe).length, energy:portionEnergy(recipe,RECIPE_NUTRITION) }))
    .filter(row => matchesRecipeStock(row.missing, stockFilter))
    .sort((a, b) => a.missing - b.missing || totalRecipeMinutes(a.recipe) - totalRecipeMinutes(b.recipe));
  const shownStock = (onlyExpiring ? expiring : fridge).filter(row => match(titleOf(row)) && (!category || row.category === category))
    .sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999') || titleOf(a).localeCompare(titleOf(b), 'ru'));
  const listedProducts = [...new Set([...products, ...Object.keys(catalog)])]
    .filter(name => match(name) && (!category || (catalog[name]?.category || categoryOf(name)) === category));
  const upcoming = plans.filter(row => row.date >= today);
  const earlier = plans.filter(row => !row.date || row.date < today);
  const missing = opened ? missingParts(opened, servings) : [];

  function addExtraStock(event) {
    event.preventDefault();
    const name = products.find(product => normalize(product) === normalize(stockInput));
    if (!name) { setStockError('Выберите продукт из подсказок.'); return; }
    if (!selectedStock.has(normalize(name))) setExtraStock(previous => [...previous, name]);
    setStockInput(''); setStockError('');
  }

  function resetRecipeFilters() {
    setCookTime(''); setMeal(''); setGoal('all'); setStockFilter('');
    setExtraStock([]); setStockError(''); setStockInput('');
  }

  function stock(name, row) {
    actions.setEditor({ title: row ? 'Изменить продукт' : 'Добавить в холодильник',
      fields: [required('title', 'Продукт', null, { list: 'product-catalog' }), quantity, unit, field('expiry', 'Годен до', 'date'),
        field('category', 'Категория', null, { options: [['', 'Автоматически'], ...categoryOptions] })],
      initial: { title: name, category: name ? categoryOf(name) : '', ...row },
      save: value => {
        const category = value.category || categoryOf(value.title);
        if (row?.type === 'kitchen' || row?.kind === 'kitchen') { actions.upsert(keys.items, { ...value, category }, row); return; }
        store.update(keys.catalog, current => {
          const next = { ...current };
          const existing = Object.keys(next).find(key => normalize(key) === normalize(value.title));
          const target = existing || value.title;
          if (row && row.id !== target) next[row.id] = { ...next[row.id], have: false };
          const { title, id, name, ...properties } = value;
          return { ...next, [target]: { ...(Object.hasOwn(next, target) ? next[target] : {}), ...properties, category, have: true, eat: true } };
        });
      } });
  }

  function removeStock(row) {
    if ((row.type === 'kitchen' || row.kind === 'kitchen')) { actions.remove(keys.items, row); return; }
    if (!window.confirm('Убрать «' + row.title + '» из холодильника?')) return;
    actions.attempt(() => store.update(keys.catalog, value => ({ ...value, [row.id]: { ...value[row.id], have: false } })));
  }

  function addMissing() {
    try {
      let added = 0;
      store.update(keys.shopping, current => {
        const rows = list(current);
        const parts = missing.filter(part => !rows.some(row => !row.done && normalize(titleOf(row)) === normalize(part.name)));
        added = parts.length;
        return [...rows, ...parts.map(part => ({ id: uid(), title: part.name, name: part.name, done: false,
          quantity: Math.ceil(missingGrams(opened, servings, part)), unit: 'г' }))];
      });
      setNotice(added ? 'Добавлено в покупки: ' + added : 'Эти продукты уже в списке покупок');
    } catch { setNotice('Не удалось обновить список покупок'); }
  }

  const planDetail = row => [row.date === today ? 'Сегодня' : dayLabel(row.date), row.meal,
    row.servings && 'Порций: ' + row.servings].filter(Boolean).join(' · ');
  function empty(Icon, title, copy) {
    return <div className="card k-empty"><span className="glyph"><Icon size={20}/></span><strong>{title}</strong>
      <p>{copy}</p></div>;
  }
  function shoppingRows(rows) {
    return <Rows rows={rows} edit={shoppingEditor} toggle={row => actions.toggle(keys.shopping, row)}
      remove={row => actions.remove(keys.shopping, row)} detail={foodDetail}/>;
  }
  function menuRows(rows) {
    return <Rows rows={rows} edit={mealEditor} remove={row => actions.remove(keys.meals, row)} detail={planDetail}/>;
  }

  return <div className="flow kitchen">
    <div className="k-hero"><Heading title="Моя кухня" subtitle="Дом и быт" icon={ChefHat}/>
      <p>Что есть дома, что купить и что приготовить.</p>
      <div className="k-stats" role="group" aria-label="Раздел кухни">{[['fridge', fridge.length, 'Холодильник', 'В запасах'], ['shopping', pending.length, 'Список покупок', 'Докупить'],
        ['recipes', RECIPE_CATALOG.length, 'Рецепты', 'В каталоге'], ['plan', upcoming.length, 'Меню', 'Запланировано']].map(([key,count,label,caption]) =>
        <button key={key} type="button" aria-label={label} aria-pressed={mode===key} onClick={()=>choose(key)}>
          <KitchenArt kind={key}/><span><strong>{label}</strong><small>{caption}: {count}</small></span><ChevronRight size={16}/>
        </button>)}</div>
    </div>
    {mode === 'fridge' && <>
      {(expiring.length > 0 || onlyExpiring) && <button className="k-expiry" type="button" aria-pressed={onlyExpiring} onClick={() => {
        setOnlyExpiring(!onlyExpiring); setQuery(''); setCategory('');
      }}><AlertCircle size={20}/><span><strong>{expiring.length ? amountLabel(expiring.length, ['продукт требует', 'продукта требуют', 'продуктов требуют']) + ' внимания' : 'Сроки в порядке'}</strong>
        <small>{onlyExpiring ? 'Показать все запасы' : 'Просрочены или годны ещё не больше трёх дней'}</small></span><ChevronRight size={17}/></button>}
      <Section title={onlyExpiring ? 'Проверить срок' : 'Запасы'} action={<Add onClick={() => stock('')}/>}>
        <div className="filters k-filters"><label>Поиск продуктов<input type="search" placeholder="Например, молоко" value={query} onChange={event => setQuery(event.target.value)}/></label>
          <label>Категория<select value={category} onChange={event => setCategory(event.target.value)}><option value="">Все категории</option>
            {categoryOptions.map(([value]) => <option key={value}>{value}</option>)}</select></label></div>
        {shownStock.length ? <Rows rows={shownStock} edit={row => stock(titleOf(row), row)} remove={removeStock}
          detail={row => [foodDetail(row), expiryLabel(row)].filter(Boolean).join(' · ')}
          leading={row => <span className={'glyph k-stock-icon' + (expiryLabel(row) ? ' k-stock-late' : '')}>{expiryLabel(row) ? <AlertCircle size={15}/> : <Package size={15}/>}</span>}/>
          : empty(Refrigerator, fridge.length ? 'Ничего не найдено' : 'Холодильник пока пуст', fridge.length
            ? 'Попробуйте другой запрос или категорию.' : 'Добавьте продукты, чтобы следить за сроками и видеть подходящие рецепты.')}
      </Section>
      <Section title="Каталог продуктов" className="card k-catalog">
        <p>Нажмите на продукт, чтобы добавить его в запасы или изменить количество.</p>
        <div className="k-products">{(allProducts || query || category ? listedProducts : listedProducts.slice(0, 12)).map(name => {
          const row = fridge.find(row => normalize(titleOf(row)) === normalize(name));
          return <button key={name} data-in-stock={Boolean(row)} type="button" onClick={() => stock(name, row)}>
            {row ? <Check size={15}/> : <Package size={15}/>}<span>{name}</span></button>;
        })}</div>
        {!listedProducts.length && <p>В каталоге такого продукта нет. Его можно добавить вручную.</p>}
        {!query && !category && listedProducts.length > 12 && <button type="button" className="secondary k-more"
          onClick={() => setAllProducts(!allProducts)}>{allProducts ? 'Свернуть каталог' : 'Показать все продукты'}</button>}
      </Section>
    </>}
    <datalist id="product-catalog">{[...new Set([...products, ...Object.keys(catalog)])].map(name => <option key={name} value={name}/>)}</datalist>
    {mode === 'shopping' && <>
      <Section title="Нужно купить" action={<Add onClick={() => shoppingEditor()}/>}>
        {pending.length ? shoppingRows(pending) : empty(ShoppingBasket, purchased.length ? 'Всё куплено' : 'Список пока пуст',
          'Добавьте продукт вручную или перенесите недостающее из рецепта.')}
      </Section>
      {purchased.length > 0 && <Section className="k-purchased" title={'Уже куплено · ' + purchased.length}>{shoppingRows(purchased)}</Section>}
    </>}
    {mode === 'recipes' && <>
      <div className="k-recipe-toolbar">
        <label>Поиск рецептов<input type="search" placeholder="Блюдо или ингредиент" value={query} onChange={event => setQuery(event.target.value)}/></label>
        <button className="secondary k-filter-trigger" type="button" aria-haspopup="dialog" onClick={() => setRecipeFiltersOpen(true)}>
          <SlidersHorizontal size={18}/><span>Фильтры</span>{recipeFilterCount > 0 && <span className="k-filter-count">{recipeFilterCount}</span>}
        </button>
      </div>
      <Section title="Что приготовить" className="k-recipes">
        {!ranked.length ? empty(BookOpen, 'Нет подходящих рецептов', stockFilter
          ? 'Попробуйте учесть больше продуктов или изменить фильтр «Что есть дома».' : 'Попробуйте другой запрос или измените фильтры.')
          : mealTypes.filter(type=>!meal||type===meal).map(type=>{
            const rows=mealRanking(ranked.filter(row=>row.recipe.meal===type),goal);
            return rows.length>0&&<section key={type} className="k-meal-group" aria-label={type}>
              <header><KitchenArt kind={type}/><h3>{type}</h3><span>{rows.length}</span></header>
              <div className="k-recipe-list">{rows.map(({recipe,missing,energy})=><button key={recipe.name} type="button" onClick={()=>{
                setServings(recipe.servings);setOpened(recipe);setNotice('');setDate(today);
              }}><span className="k-recipe-copy"><strong>{recipe.name}</strong>
                <small>{recipeDurationLabel(recipe)}{energy!==null?` · ≈ ${energy} ккал / порция`:''}</small></span><span className={'k-chip'+(missing?'':' is-ready')}>{missing?'Докупить: '+missing:'Всё есть'}</span><ChevronRight size={16} className="k-arrow"/></button>)}</div>
            </section>;
          })}
      </Section>
    </>}
    {mode === 'plan' && <>
      <Section title="Ближайшее меню" action={<Add onClick={() => choose('recipes')}>Выбрать рецепт</Add>}>
        {upcoming.length ? menuRows(upcoming) : empty(CalendarDays, 'Меню пока не составлено', 'Откройте рецепт, выберите день и укажите число порций.')}
      </Section>
      {earlier.length > 0 && <Section title="Прошедшие дни">{menuRows([...earlier].reverse())}</Section>}
    </>}
    {mode === 'recipes' && recipeFiltersOpen && <Dialog title="Фильтры рецептов" close={() => setRecipeFiltersOpen(false)}>
      <div className="k-filter-sheet">
        <div className="k-filter-selects">
          <label>Время приготовления<select value={cookTime} onChange={event => setCookTime(event.target.value)}>
            {recipeTimeOptions.map(([value, name]) => <option value={value} key={value}>{name}</option>)}
          </select></label>
          <label>Приём пищи<select value={meal} onChange={event => setMeal(event.target.value)}><option value="">Любой</option>
            {mealTypes.map(value => <option key={value}>{value}</option>)}
          </select></label>
        </div>
        <section className="k-filter-pantry">
          <label>Что есть дома<select value={stockFilter} onChange={event => setStockFilter(event.target.value)}>
            <option value="">Показывать все блюда</option><option value="ready">Только если всё есть</option>
            <option value="almost">Не хватает до 2 продуктов</option>
          </select></label>
          {pantryNames.length ? <details>
            <summary>Учтено из холодильника: {pantryNames.length}</summary>
            <p>{pantryNames.join(', ')}</p>
          </details> : <p>В холодильнике LUMI нет отмеченных продуктов.</p>}
          <form className="k-filter-stock-form" onSubmit={addExtraStock}>
            <label>Учесть продукт на этот раз<input value={stockInput} list="product-catalog" placeholder="Например, бананы" onChange={event => {
              setStockInput(event.target.value); setStockError('');
            }}/></label>
            <button type="submit" className="secondary" disabled={!stockInput.trim()}>Учесть</button>
          </form>
          {stockError && <p className="error" role="alert">{stockError}</p>}
          {extraStock.length > 0 && <ul className="k-filter-stock-list" aria-label="Временно учтённые продукты">{extraStock.map(name => <li key={name}>
            <button className="secondary" type="button" aria-label={'Не учитывать: ' + name} onClick={() => setExtraStock(previous => previous.filter(item => item !== name))}>
              {name}<X size={14} aria-hidden="true"/>
            </button>
          </li>)}</ul>}
        </section>
        <label>Порядок по калорийности<select value={goal} onChange={event => setGoal(event.target.value)}>
          <option value="all">По доступности продуктов</option><option value="lighter">Менее калорийные сначала</option>
          <option value="maintain">Средняя калорийность сначала</option><option value="heartier">Более калорийные сначала</option>
        </select></label>
        <small>Калорийность приблизительная и указана на порцию.</small>
        <div className="k-filter-buttons">
          <button type="button" className="secondary" onClick={resetRecipeFilters}>Сбросить</button>
          <button type="button" className="primary" onClick={() => setRecipeFiltersOpen(false)}>Показать рецепты · {ranked.length}</button>
        </div>
      </div>
    </Dialog>}
    {opened && <Dialog title={opened.name} close={() => setOpened(null)}>
      <div className="k-recipe-sheet">
        <KitchenArt kind={opened.meal}/>
        <div className="k-sheet-meta"><span><Clock3 size={15}/> {recipeDurationLabel(opened)}</span><span><ChefHat size={15}/> {opened.meal}</span></div>
        <label className="k-servings"><span><Users size={17}/> Порций</span>
          <input type="number" min="1" max="30" value={servings} onChange={event => setServings(Math.max(1, Math.min(30, Math.floor(Number(event.target.value)) || 1)))}/></label>
        <section><h3>Ингредиенты</h3>
          <ul className="k-ingredients">{opened.parts.map(part => <li key={part.name}>
            <span>{part.name}{missing.includes(part) && <small>Докупить {Math.ceil(missingGrams(opened, servings, part))} г</small>}</span>
            <strong>{Math.round(part.g * servings / opened.servings)} г</strong></li>)}</ul>
          {missing.length > 0 && <button className="secondary k-send-shopping" type="button" onClick={addMissing}><ShoppingBasket size={17}/> В покупки · {missing.length}</button>}
          {notice && <p className="k-notice" role="status">{notice}</p>}
        </section>
        <section><h3>Приготовление</h3><ol className="k-steps">{opened.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></section>
        <form className="form k-plan-form" onSubmit={event => {
          event.preventDefault();
          try { actions.upsert(keys.meals, { name: opened.name, date, meal: opened.meal, servings }); setOpened(null); choose('plan'); }
          catch { setNotice('Не удалось сохранить план'); }
        }}><label>Дата в меню<input required type="date" value={date} onChange={event => setDate(event.target.value)}/></label>
          <button className="primary" type="submit"><CalendarDays size={17}/>Запланировать</button></form>
      </div>
    </Dialog>}
  </div>;

  function shoppingEditor(row) {
    actions.edit(keys.shopping, { title: row ? 'Изменить покупку' : 'Добавить покупку', original: row,
      initial: { done: false, ...row, title: row ? titleOf(row) : '' },
      fields: [required('title', 'Продукт', null, { list: 'product-catalog' }), quantity, unit] });
  }
  function mealEditor(row) {
    actions.edit(keys.meals, { title: 'Изменить план питания', original: row, initial: row,
      fields: [required('date', 'Дата', 'date'), required('servings', 'Порций', 'number', { min: 1, max: 30 }),
        required('meal', 'Приём пищи', null, { options: mealTypes.map(value => [value, value]) })] });
  }
}
