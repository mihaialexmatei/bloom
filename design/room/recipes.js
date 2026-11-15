import { BLOOM } from './content.js';

// Authored example recipes, not AI output or personalised nutrition advice.
// Amounts refer to the whole recipe. Canned pulses are weighed after draining.
const catalog = {
  asparagus: ['White asparagus', 'g', 'Fruit & vegetables'],
  radish: ['Radishes', 'g', 'Fruit & vegetables'],
  tomato: ['Tomatoes', 'g', 'Fruit & vegetables'],
  courgette: ['Courgettes', 'g', 'Fruit & vegetables'],
  greenbeans: ['Green beans', 'g', 'Fruit & vegetables'],
  potato: ['Potatoes', 'g', 'Fruit & vegetables'],
  pumpkin: ['Pumpkin or squash', 'g', 'Fruit & vegetables'],
  leek: ['Leeks', 'g', 'Fruit & vegetables'],
  mushroom: ['Mushrooms', 'g', 'Fruit & vegetables'],
  onion: ['Onions', '', 'Fruit & vegetables'],
  garlic: ['Garlic', 'cloves', 'Fruit & vegetables'],
  carrot: ['Carrots', 'g', 'Fruit & vegetables'],
  parsnip: ['Parsnips', 'g', 'Fruit & vegetables'],
  witloof: ['Witloof', 'g', 'Fruit & vegetables'],
  sprouts: ['Brussels sprouts', 'g', 'Fruit & vegetables'],
  springonion: ['Spring onions', '', 'Fruit & vegetables'],
  cucumber: ['Cucumber', 'g', 'Fruit & vegetables'],
  peach: ['Peaches', '', 'Fruit & vegetables'],
  sweetpotato: ['Sweet potatoes', 'g', 'Fruit & vegetables'],
  orange: ['Oranges', '', 'Fruit & vegetables'],
  fennel: ['Fennel', 'g', 'Fruit & vegetables'],
  cauliflower: ['Cauliflower', 'g', 'Fruit & vegetables'],
  lemon: ['Lemons', '', 'Fruit & vegetables'],
  mint: ['Fresh mint', 'g', 'Fruit & vegetables'],
  parsley: ['Fresh parsley', 'g', 'Fruit & vegetables'],
  spinach: ['Spinach', 'g', 'Fruit & vegetables'],
  egg: ['Eggs', '', 'Chilled'],
  ricotta: ['Ricotta with vegetarian rennet', 'g', 'Chilled'],
  feta: ['Feta with vegetarian rennet', 'g', 'Chilled'],
  cheese: ['Vegetarian grated cheese', 'g', 'Chilled'],
  yoghurt: ['Plain yoghurt', 'g', 'Chilled'],
  milk: ['Milk', 'ml', 'Chilled'],
  butter: ['Butter', 'g', 'Chilled'],
  peas: ['Frozen peas', 'g', 'Frozen'],
  broadbeans: ['Frozen broad beans', 'g', 'Frozen'],
  artichoke: ['Artichoke hearts in a jar, drained', 'g', 'Pantry'],
  butterbeans: ['Canned butter beans, drained', 'g', 'Pantry'],
  whitebeans: ['Canned white beans, drained', 'g', 'Pantry'],
  chickpeas: ['Canned chickpeas, drained', 'g', 'Pantry'],
  cookedlentils: ['Canned lentils, drained', 'g', 'Pantry'],
  redlentils: ['Dry red lentils', 'g', 'Pantry'],
  lentils: ['Dry green lentils', 'g', 'Pantry'],
  bread: ['Bread', 'slices', 'Bakery'],
  pasta: ['Pasta', 'g', 'Pantry'],
  rice: ['Round rice', 'g', 'Pantry'],
  barley: ['Pearl barley', 'g', 'Pantry'],
  stock: ['Vegetable stock, prepared', 'ml', 'Pantry'],
  oliveoil: ['Olive oil', 'tbsp', 'Pantry'],
  vinegar: ['Wine vinegar', 'tbsp', 'Pantry'],
  mustard: ['Mustard', 'tsp', 'Pantry'],
  flour: ['Plain flour', 'g', 'Pantry'],
  paprika: ['Smoked paprika', 'tsp', 'Pantry'],
  cumin: ['Ground cumin', 'tsp', 'Pantry'],
  turmeric: ['Ground turmeric', 'tsp', 'Pantry'],
  thyme: ['Dried thyme', 'tsp', 'Pantry'],
  tinnedtomato: ['Tinned chopped tomatoes', 'g', 'Pantry'],
};

function amount(quantity, unit) {
  const value = { 0.25: '¼', 0.5: '½', 0.75: '¾', 1.5: '1½', 2.5: '2½' }[quantity]
    || quantity.toLocaleString('en', { maximumFractionDigits: 2 });
  return `${value}${unit ? ` ${unit}` : ''}`;
}
function ingredient(id, quantity) {
  const [name, unit, section] = catalog[id];
  return { id, name, quantity, unit, section, amount: amount(quantity, unit) };
}
const i = ingredient;
function recipe(region, season, number, servings, minutes, ingredients, steps) {
  const [title, description] = BLOOM.regions[region].seasons[season].meals[number - 1];
  return { id: `${region}-${season}-${number}`, region, season, title, description, servings, minutes, ingredients, steps };
}
const r = recipe;

const recipes = [
  r('kortrijk', 'spring', 1, 2, 20, [i('asparagus', 400), i('egg', 4), i('bread', 4), i('butter', 15), i('lemon', .5)], [
    'Peel the asparagus and trim the woody ends. Simmer in a wide pan of water for 8–12 minutes, until tender.',
    'Meanwhile, boil the eggs for 9–10 minutes, then cool under cold water, peel and halve.',
    'Toast the bread and spread with butter. Drain the asparagus and arrange it on the toast with the eggs.',
    'Finish with a squeeze of lemon. Season to your taste and eat while warm.',
  ]),
  r('kortrijk', 'spring', 2, 2, 20, [i('pasta', 180), i('peas', 200), i('ricotta', 150), i('mint', 5), i('lemon', .5), i('oliveoil', 1)], [
    'Boil the pasta following its packet instructions. Add the frozen peas for the last 3 minutes.',
    'Finely chop the mint. Mix the ricotta with the olive oil, lemon zest and a little lemon juice.',
    'Keep a mug of pasta water, then drain the pasta and peas.',
    'Stir in the ricotta mixture and mint. Loosen with a splash of pasta water and season to taste.',
  ]),
  r('kortrijk', 'spring', 3, 2, 15, [i('radish', 200), i('butterbeans', 400), i('bread', 4), i('parsley', 10), i('lemon', .5), i('oliveoil', 1)], [
    'Rinse the butter beans and drain well. Wash and thinly slice the radishes.',
    'Chop the parsley, then mix with the beans and radishes.',
    'Dress with the olive oil and lemon juice. Taste before adding seasoning.',
    'Serve with bread, toasted if you like.',
  ]),
  r('kortrijk', 'summer', 1, 2, 15, [i('tomato', 400), i('whitebeans', 400), i('bread', 4), i('parsley', 10), i('oliveoil', 1), i('vinegar', 1)], [
    'Wash and chop the tomatoes. Rinse the white beans and drain well.',
    'Toss the tomatoes and beans with the oil and vinegar.',
    'Chop and fold in the parsley. Let everything sit for a few minutes so the juices mingle.',
    'Season to taste and serve with bread for the tomato juices.',
  ]),
  r('kortrijk', 'summer', 2, 2, 35, [i('courgette', 500), i('tomato', 250), i('feta', 150), i('chickpeas', 240), i('oliveoil', 1), i('thyme', 1)], [
    'Heat the oven to 200°C. Slice the courgettes and cut the tomatoes into wedges.',
    'Put the vegetables and drained chickpeas in a roasting dish. Toss with the oil and thyme.',
    'Roast for 20 minutes, stir, then crumble over the feta.',
    'Roast for another 10 minutes, until the courgettes are tender and the edges are golden.',
  ]),
  r('kortrijk', 'summer', 3, 2, 25, [i('greenbeans', 250), i('potato', 500), i('egg', 2), i('oliveoil', 1), i('vinegar', 1), i('mustard', 1)], [
    'Cut the potatoes into small chunks and simmer for 12–15 minutes, until tender. Add the trimmed green beans for the last 5 minutes.',
    'In a separate pan, boil the eggs for 9–10 minutes. Cool, peel and quarter them.',
    'Whisk the oil, vinegar and mustard together. Drain the vegetables and toss with the dressing.',
    'Add the eggs and serve warm, or cool and refrigerate for later.',
  ]),
  r('kortrijk', 'autumn', 1, 4, 35, [i('pumpkin', 700), i('redlentils', 160), i('onion', 1), i('garlic', 2), i('stock', 1200), i('oliveoil', 1), i('cumin', 1)], [
    'Peel and deseed the pumpkin, then cut into small cubes. Chop the onion and garlic and rinse the lentils.',
    'Warm the oil in a large pot. Soften the onion for 5 minutes, then stir in the garlic and cumin for a minute.',
    'Add the pumpkin, lentils and stock. Bring to a simmer and cook for 20–25 minutes, until the pumpkin and lentils are soft.',
    'Blend carefully, or leave it chunky. Add water if you prefer a thinner soup and season to taste.',
  ]),
  r('kortrijk', 'autumn', 2, 4, 30, [i('leek', 500), i('potato', 500), i('onion', 1), i('stock', 1200), i('oliveoil', 1), i('bread', 4)], [
    'Trim and slice the leeks, then wash them well to remove any grit. Peel and dice the potatoes and onion.',
    'Warm the oil in a large pot. Gently soften the leeks and onion for 7 minutes without browning.',
    'Add the potatoes and stock. Simmer for about 20 minutes, until the potatoes are tender.',
    'Blend carefully or mash a little with a potato masher. Season to taste and serve with bread.',
  ]),
  r('kortrijk', 'autumn', 3, 4, 50, [i('mushroom', 400), i('barley', 150), i('carrot', 200), i('onion', 1), i('garlic', 2), i('stock', 1400), i('oliveoil', 1), i('thyme', 1)], [
    'Slice the mushrooms and dice the carrot and onion. Rinse the barley.',
    'Warm the oil in a large pot. Cook the onion and carrot for 5 minutes, then add the mushrooms and cook for 5 more.',
    'Stir in the chopped garlic and thyme, followed by the barley and stock.',
    'Simmer for 30–40 minutes, or until the barley is tender. Add water as needed and season to taste.',
  ]),
  r('kortrijk', 'winter', 1, 2, 45, [i('witloof', 500), i('potato', 400), i('milk', 300), i('cheese', 80), i('flour', 20), i('butter', 20)], [
    'Heat the oven to 200°C. Halve the witloof and trim its base. Steam or simmer for 10–12 minutes, then drain very well.',
    'Boil the potatoes in chunks for 12–15 minutes, until tender.',
    'Melt the butter in a saucepan, stir in the flour, then gradually whisk in the milk. Simmer gently until thickened. Stir in half the cheese.',
    'Place the witloof and potatoes in a baking dish, cover with sauce and the remaining cheese, then bake for 15–20 minutes until golden.',
  ]),
  r('kortrijk', 'winter', 2, 4, 35, [i('carrot', 500), i('parsnip', 400), i('onion', 1), i('stock', 1200), i('oliveoil', 1), i('bread', 4)], [
    'Peel and chop the carrots, parsnips and onion.',
    'Warm the oil in a large pot and soften the onion for 5 minutes.',
    'Add the carrots, parsnips and stock. Simmer for 25 minutes, until the vegetables are soft.',
    'Blend carefully, adding a little water if needed. Season and serve with toast.',
  ]),
  r('kortrijk', 'winter', 3, 2, 35, [i('sprouts', 400), i('chickpeas', 400), i('potato', 300), i('oliveoil', 2), i('paprika', 1), i('lemon', .5)], [
    'Heat the oven to 200°C. Halve the sprouts and cut the potatoes into small cubes.',
    'Drain and dry the chickpeas. Toss everything on a tray with the oil and paprika.',
    'Roast for 25–30 minutes, turning halfway, until the potatoes are tender and the sprouts are golden.',
    'Finish with lemon juice and season to taste.',
  ]),
  r('valencia', 'spring', 1, 2, 30, [i('artichoke', 250), i('peas', 150), i('rice', 180), i('onion', 1), i('garlic', 2), i('stock', 650), i('oliveoil', 1), i('lemon', .5)], [
    'Drain and quarter the artichoke hearts. Chop the onion and garlic.',
    'Soften the onion in the oil in a wide pan for 5 minutes. Add the garlic and rice and stir for a minute.',
    'Add the stock and artichokes. Cover and simmer gently, following the rice packet time and adding water if needed.',
    'Add the peas for the last 5 minutes. Once the rice is tender, rest off the heat for 5 minutes and finish with lemon juice.',
  ]),
  r('valencia', 'spring', 2, 2, 20, [i('broadbeans', 400), i('mint', 10), i('feta', 100), i('bread', 4), i('lemon', .5), i('oliveoil', 1)], [
    'Cook the broad beans following the packet instructions. Drain and cool briefly.',
    'Slip off the outer skins if you prefer a softer texture.',
    'Toss with the olive oil, lemon juice and chopped mint. Crumble over the feta.',
    'Season to taste and serve with bread.',
  ]),
  r('valencia', 'spring', 3, 4, 35, [i('springonion', 6), i('potato', 500), i('egg', 6), i('oliveoil', 2), i('bread', 4)], [
    'Thinly slice the potatoes and spring onions. Simmer the potatoes for 7–10 minutes until almost tender, then drain.',
    'Warm the oil in a non-stick pan with a lid. Soften the spring onions for 2 minutes, then add the potatoes.',
    'Beat the eggs, season lightly and pour into the pan. Cover and cook over low heat for 12–15 minutes, until the eggs are fully set. Finish under a grill only if the pan is grill-safe.',
    'Rest for a few minutes before cutting into wedges. Serve with bread; cool and refrigerate any portions for later.',
  ]),
  r('valencia', 'summer', 1, 2, 15, [i('tomato', 600), i('cucumber', 200), i('chickpeas', 400), i('bread', 2), i('garlic', 1), i('oliveoil', 1), i('vinegar', 1)], [
    'Wash and roughly chop the tomatoes and cucumber. Tear the bread into pieces.',
    'Blend the tomatoes, cucumber, bread, garlic, oil and vinegar until smooth. Add cold water to get the texture you like.',
    'Taste and season, then chill if you have time.',
    'Rinse the chickpeas and divide between two bowls. Pour over the gazpacho and serve cold.',
  ]),
  r('valencia', 'summer', 2, 2, 15, [i('tomato', 350), i('peach', 2), i('whitebeans', 400), i('feta', 80), i('mint', 5), i('oliveoil', 1), i('vinegar', 1)], [
    'Wash and slice the tomatoes and peaches. Rinse and drain the beans.',
    'Arrange them in a bowl or on a large plate.',
    'Whisk the oil and vinegar together and spoon over the salad.',
    'Finish with crumbled feta and torn mint, then season to taste.',
  ]),
  r('valencia', 'summer', 3, 2, 15, [i('tomato', 300), i('egg', 4), i('bread', 4), i('garlic', 1), i('oliveoil', 1)], [
    'Boil the eggs for 9–10 minutes. Cool under cold water, peel and slice.',
    'Halve the tomatoes and grate the cut sides into a bowl, leaving the skins behind.',
    'Toast the bread and rub lightly with the cut garlic clove.',
    'Spoon over the tomato, drizzle with olive oil and add the eggs. Season to taste.',
  ]),
  r('valencia', 'autumn', 1, 2, 40, [i('pumpkin', 600), i('chickpeas', 400), i('onion', 1), i('oliveoil', 2), i('paprika', 1), i('yoghurt', 100), i('lemon', .5)], [
    'Heat the oven to 200°C. Peel and deseed the squash, then cut into small cubes. Slice the onion.',
    'Drain the chickpeas and toss with the squash, onion, oil and paprika on a roasting tray.',
    'Roast for 30–35 minutes, stirring halfway, until the squash is tender.',
    'Stir lemon juice into the yoghurt and spoon it over each portion.',
  ]),
  r('valencia', 'autumn', 2, 4, 45, [i('pumpkin', 500), i('lentils', 200), i('carrot', 200), i('onion', 1), i('garlic', 2), i('tinnedtomato', 400), i('stock', 800), i('oliveoil', 1), i('paprika', 1)], [
    'Rinse the lentils. Peel and dice the pumpkin, carrots and onion, and chop the garlic.',
    'Soften the onion and carrot in the oil for 5 minutes. Add the garlic and paprika for another minute.',
    'Add the pumpkin, lentils, tomatoes and stock. Cover loosely and simmer for 30–35 minutes, following the lentil packet guidance.',
    'When the lentils and pumpkin are tender, season to taste. Add a splash of water for a looser stew.',
  ]),
  r('valencia', 'autumn', 3, 2, 30, [i('sweetpotato', 350), i('spinach', 150), i('rice', 180), i('onion', 1), i('garlic', 2), i('stock', 650), i('oliveoil', 1)], [
    'Peel and finely dice the sweet potato and onion. Chop the garlic.',
    'Soften the onion in the oil for 5 minutes. Add the sweet potato, garlic and rice, and stir.',
    'Add the stock, cover and simmer gently until the rice and sweet potato are tender, following the rice packet time. Add water if needed.',
    'Stir in the spinach for the final 2 minutes, until wilted. Season to taste and let rest briefly before serving.',
  ]),
  r('valencia', 'winter', 1, 2, 20, [i('orange', 2), i('fennel', 250), i('cookedlentils', 400), i('parsley', 10), i('oliveoil', 1), i('vinegar', 1), i('bread', 4)], [
    'Peel and segment the oranges over a bowl to catch their juice. Thinly slice the fennel.',
    'Drain the lentils and warm gently in a small pan with a splash of water.',
    'Whisk the orange juice with the olive oil and vinegar. Toss with the lentils, fennel and orange segments.',
    'Finish with chopped parsley and serve with bread.',
  ]),
  r('valencia', 'winter', 2, 4, 35, [i('cauliflower', 600), i('chickpeas', 480), i('onion', 1), i('garlic', 2), i('tinnedtomato', 400), i('stock', 500), i('oliveoil', 1), i('turmeric', 1), i('cumin', 1)], [
    'Break the cauliflower into small florets and chop its tender stem. Dice the onion and garlic.',
    'Soften the onion in the oil for 5 minutes, then add the garlic, turmeric and cumin for a minute.',
    'Add the cauliflower, drained chickpeas, tomatoes and stock. Simmer for 20–25 minutes, until the cauliflower is tender.',
    'Season to taste and add water if you prefer a thinner stew.',
  ]),
  r('valencia', 'winter', 3, 2, 30, [i('spinach', 200), i('whitebeans', 400), i('rice', 160), i('onion', 1), i('garlic', 2), i('stock', 600), i('oliveoil', 1), i('lemon', .5)], [
    'Chop the onion and garlic. Rinse and drain the beans.',
    'Soften the onion in the oil for 5 minutes, then add the garlic and rice and stir for a minute.',
    'Add the stock and simmer gently, covered, following the rice packet time. Add the beans for the last 5 minutes, with more water if needed.',
    'Stir in the spinach until wilted and the rice is tender. Finish with lemon juice and season to taste.',
  ]),
];

export function getRecipes(region, season) {
  return recipes.filter(recipe => recipe.region === region && recipe.season === season);
}

export function getRecipe(id) {
  return recipes.find(recipe => recipe.id === id);
}

export function getShoppingGroups(region, season, selectedIds) {
  const selected = selectedIds === undefined ? null : new Set(selectedIds);
  const totals = new Map();
  for (const recipe of getRecipes(region, season)) {
    if (selected && !selected.has(recipe.id)) continue;
    for (const item of recipe.ingredients) {
      const existing = totals.get(item.id);
      if (existing) existing.quantity += item.quantity;
      else totals.set(item.id, { ...item });
    }
  }
  const groups = {};
  for (const section of ['Fruit & vegetables', 'Chilled', 'Frozen', 'Bakery', 'Pantry']) {
    const items = [...totals.values()].filter(item => item.section === section);
    if (!items.length) continue;
    groups[section] = items.map(({ id, name, quantity, unit }) => ({ id, name, amount: amount(quantity, unit) }));
  }
  return groups;
}
