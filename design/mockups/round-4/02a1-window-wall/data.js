// Seasonal sample content for Window wall, adapted from the Window seat family.
// Card titles stay under 7 words, bodies under one sentence. Items starting with "~" are in season.

const BLOOM = {
  greetings: { morning: "Good morning, Ada", day: "Hi Ada", evening: "Good evening, Ada", night: "Still up, Ada?" },
  clock: { morning: "07:45", day: "12:30", evening: "19:20", night: "23:40" },
  dates: { spring: "Saturday 11 April", summer: "Saturday 11 July", autumn: "Saturday 24 October", winter: "Saturday 9 January" },
  regions: {
    kortrijk: {
      name: "Kortrijk",
      river: "along the Leie",
      seasons: {
        spring: {
          card: ["Asparagus is in: 2 quick dinners", "With egg on toast, or through pasta."],
          meals: [["Asparagus and egg on toast", "Spring on a plate, 15 minutes."], ["Pea, mint and ricotta pasta", "Frozen peas do the work."], ["Radish and butter bean salad", "Crunchy, cheap, good for lunch."]],
          treat: "rhubarb yoghurt with crumble",
          list: { Market: ["~White asparagus", "~Radishes", "~Rhubarb"], Supermarket: ["Eggs", "Ricotta", "Butter beans"], "Discount store": ["Frozen peas", "Pasta"] },
        },
        summer: {
          card: ["Warm days: 3 no-stove dinners", "Tomatoes and courgettes are cheap this week."],
          meals: [["Tomato and white bean salad", "No cooking, just good bread."], ["Courgette and feta traybake", "One tray, the oven does it."], ["Green bean and potato salad", "Nice warm or cold."]],
          treat: "strawberries with yoghurt",
          list: { Market: ["~Tomatoes", "~Courgettes", "~Green beans"], Supermarket: ["Feta", "White beans", "New potatoes"], "Discount store": ["Olive oil", "Wraps"] },
        },
        autumn: {
          card: ["Rainy week: 3 cozy soups", "Pumpkin and leek are cheap, and lunch is sorted."],
          meals: [["Pumpkin and red lentil soup", "Four bowls, so lunch is sorted."], ["Leek and potato soup", "Soft, simple, very Belgian."], ["Mushroom and barley soup", "Earthy and filling."]],
          treat: "apple and oat crumble",
          list: { Market: ["~Pumpkin", "~Leeks", "~Mushrooms"], Supermarket: ["Red lentils", "Potatoes", "Stock cubes"], "Discount store": ["Pearl barley", "Oats"] },
        },
        winter: {
          card: ["Cold week: 3 warm one-pots", "Leeks, parsnips and witloof are at their best."],
          meals: [["Witloof and cheese gratin", "A Belgian classic, made lighter."], ["Carrot and parsnip soup", "Sweet, warm, good with toast."], ["Sprouts and chickpea traybake", "Roasted, not boiled. Promise."]],
          treat: "hot chocolate and a speculoos",
          list: { Market: ["~Witloof", "~Parsnips", "~Brussels sprouts"], Supermarket: ["Carrots", "Grated cheese", "Chickpeas"], "Discount store": ["Milk", "Cocoa"] },
        },
      },
    },
    valencia: {
      name: "Valencia",
      river: "in the Turia gardens",
      seasons: {
        spring: {
          card: ["Artichokes are in: 2 easy dinners", "Artichoke rice, or a spring onion tortilla."],
          meals: [["Artichoke and pea rice", "A weeknight cousin of paella."], ["Broad bean and mint salad", "With bread and a little cheese."], ["Spring onion tortilla", "Half is tomorrow's bocadillo."]],
          treat: "strawberries with honey",
          list: { Mercado: ["~Artichokes", "~Broad beans", "~Spring onions"], Supermarket: ["Round rice", "Eggs", "Frozen peas"], "Discount store": ["Potatoes", "Olive oil"] },
        },
        summer: {
          card: ["Hot week: 3 dinners, no stove", "Gazpacho, chickpea salad, pan con tomate."],
          meals: [["Gazpacho with chickpeas", "Cold, quick and filling."], ["Tomato, peach and bean salad", "Sweet and salty."], ["Pan con tomate with eggs", "Boil the eggs in the cool morning."]],
          treat: "a glass of horchata",
          list: { Mercado: ["~Tomatoes", "~Cucumbers", "~Peaches"], Supermarket: ["Chickpeas", "White beans", "Eggs"], "Discount store": ["Bread", "Garlic"] },
        },
        autumn: {
          card: ["Squash and persimmons: 3 cozy ideas", "Roast squash, lentil stew, persimmon for afters."],
          meals: [["Roast squash with garbanzos", "One tray, lots of paprika."], ["Lentil and pumpkin stew", "Even better on day two."], ["Sweet potato and spinach rice", "Cozy and cheap."]],
          treat: "persimmon with yoghurt",
          list: { Mercado: ["~Squash", "~Sweet potatoes", "~Persimmons"], Supermarket: ["Lentils", "Chickpeas", "Spinach"], "Discount store": ["Round rice", "Paprika"] },
        },
        winter: {
          card: ["Orange season: 3 bright dinners", "Oranges, fennel and cauliflower at the mercado."],
          meals: [["Orange, fennel and lentil salad", "Fresh, on warm lentils."], ["Cauliflower and chickpea stew", "Golden with a little turmeric."], ["Spinach and white bean rice", "One pot, half an hour."]],
          treat: "oranges with dark chocolate",
          list: { Mercado: ["~Oranges", "~Fennel", "~Cauliflower"], Supermarket: ["Lentils", "Chickpeas", "White beans"], "Discount store": ["Round rice", "Bread"] },
        },
      },
    },
  },
};

// Reads #time=..&season=..&region=.. so a render can be pinned from the URL.
function readHash(defaults) {
  const params = new URLSearchParams(location.hash.slice(1));
  const allowed = { time: ["morning", "day", "evening", "night"], season: ["spring", "summer", "autumn", "winter"], region: ["kortrijk", "valencia"] };
  const state = { ...defaults };
  for (const key of Object.keys(allowed)) {
    const value = params.get(key);
    if (allowed[key].includes(value)) state[key] = value;
  }
  return state;
}
