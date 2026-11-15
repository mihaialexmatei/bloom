// Sample content for the Bloom mockups: Ada's profile, regions and seasonal food.
// Items starting with "~" are in season and get a small marker in the shopping list.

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
          weather: "Showers and sun. The magnolias are out.",
          card: ["Asparagus is in at the market: 2 quick spring dinners", "White asparagus with egg, or tossed through pasta. Both are ready in about 20 minutes."],
          meals: [["Asparagus and egg on toast", "Spring on a plate.", 15], ["Pea, mint and ricotta pasta", "Frozen peas do the work.", 20], ["Radish and butter bean salad", "Crunchy, cheap, good for lunch boxes.", 10]],
          treat: ["Rhubarb yoghurt with crumble", "For a slow Sunday."],
          list: { Market: ["~White asparagus", "~Radishes", "~Rhubarb", "Fresh mint"], Supermarket: ["Eggs", "Wholegrain bread", "Ricotta", "Butter beans (jar)"], "Discount store": ["Frozen peas", "Pasta", "Oats"] },
        },
        summer: {
          weather: "Warm and bright, long light evenings.",
          card: ["Warm days ahead: 3 dinners that barely need the stove", "Tomatoes and courgettes are cheap at the market this week. Think salads, wraps and one traybake."],
          meals: [["Tomato and white bean salad", "No cooking, just good bread.", 10], ["Courgette and feta traybake", "One tray, then the oven does it.", 30], ["Green bean and new potato salad", "Nice warm or cold.", 20]],
          treat: ["Strawberries with yoghurt", "Or an ice lolly on the balcony."],
          list: { Market: ["~Tomatoes", "~Courgettes", "~Strawberries", "~Green beans"], Supermarket: ["Feta", "White beans (jar)", "New potatoes", "Greek yoghurt"], "Discount store": ["Olive oil", "Wholegrain wraps", "Ice lollies"] },
        },
        autumn: {
          weather: "Grey and drizzly all week. A soup kind of week.",
          card: ["Rainy week ahead: 3 cozy soups from your usual shop", "Pumpkin and leek are in season and cheap at the supermarket. Each soup makes enough for tomorrow's lunch."],
          meals: [["Pumpkin and red lentil soup", "Four bowls, so lunch is sorted.", 30], ["Leek and potato soup", "Soft, simple, very Belgian.", 25], ["Mushroom and barley soup", "Earthy and filling.", 40], ["Mushroom toast with a fried egg", "For a lazy evening.", 15]],
          treat: ["Apple and oat crumble", "Warm, with a spoon of yoghurt."],
          list: { Market: ["~Pumpkin", "~Leeks", "~Mushrooms", "~Apples"], Supermarket: ["Red lentils", "Potatoes", "Eggs", "Vegetable stock"], "Discount store": ["Pearl barley", "Oats", "Butter"] },
        },
        winter: {
          weather: "Cold and crisp, maybe a little snow.",
          card: ["Cold week ahead: 3 warm one-pot dinners", "Leeks, parsnips and witloof are at their best now, and all fit your budget at the supermarket."],
          meals: [["Witloof and cheese gratin", "A Belgian classic, made lighter.", 35], ["Carrot and parsnip soup", "Sweet, warm, good with toast.", 30], ["Brussels sprouts and chickpea traybake", "Roasted, not boiled. Promise.", 30]],
          treat: ["Hot chocolate and a speculoos", "Exactly what a cold evening asks for."],
          list: { Market: ["~Witloof", "~Parsnips", "~Brussels sprouts", "~Leeks"], Supermarket: ["Carrots", "Grated cheese", "Chickpeas (jar)", "Wholegrain bread"], "Discount store": ["Milk", "Cocoa", "Speculoos"] },
        },
      },
    },
    valencia: {
      name: "Valencia",
      river: "through the Turia gardens",
      seasons: {
        spring: {
          weather: "Mild and sunny. Orange blossom in the air.",
          card: ["Artichokes are at the mercado: 2 easy spring dinners", "Artichoke and pea rice, or a tortilla with spring onion. Both are ready in under 30 minutes."],
          meals: [["Artichoke and pea rice", "A weeknight cousin of paella.", 30], ["Broad bean and mint salad", "With bread and a little cheese.", 15], ["Spring onion tortilla", "Half of it is tomorrow's bocadillo.", 25]],
          treat: ["Strawberries with yoghurt and honey", "Fresas from the huerta."],
          list: { Mercado: ["~Artichokes", "~Broad beans", "~Strawberries", "~Spring onions"], Supermarket: ["Round rice", "Eggs", "Frozen peas", "Yoghurt"], "Discount store": ["Potatoes", "Olive oil", "Bread rolls"] },
        },
        summer: {
          weather: "Hot and humid. The sea breeze helps.",
          card: ["Hot week ahead: 3 dinners with no stove at all", "Gazpacho, a chickpea salad and pan con tomate. Tomatoes are at their cheapest at the mercado."],
          meals: [["Gazpacho with chickpeas", "Cold, quick and filling.", 15], ["Tomato, peach and white bean salad", "Sweet and salty.", 10], ["Pan con tomate with boiled eggs", "Boil the eggs in the cool morning.", 15]],
          treat: ["A glass of horchata", "Very Valencia, very summer."],
          list: { Mercado: ["~Tomatoes", "~Cucumbers", "~Peaches", "~Green peppers"], Supermarket: ["Chickpeas (jar)", "White beans (jar)", "Eggs", "Bread"], "Discount store": ["Olive oil", "Garlic", "Horchata"] },
        },
        autumn: {
          weather: "Soft and sunny. Persimmons at the mercado.",
          card: ["Squash and persimmons are in: 3 cozy ideas", "Roast squash with garbanzos, a lentil stew, and persimmon with yoghurt for afters."],
          meals: [["Roast squash with garbanzos", "One tray, lots of paprika.", 35], ["Lentil and pumpkin stew", "Even better on day two.", 40], ["Sweet potato and spinach rice", "Cozy and cheap.", 30]],
          treat: ["Persimmon with yoghurt", "Or buñuelos on a Sunday."],
          list: { Mercado: ["~Squash", "~Sweet potatoes", "~Persimmons", "~Pomegranates"], Supermarket: ["Lentils", "Chickpeas (jar)", "Yoghurt", "Spinach"], "Discount store": ["Round rice", "Olive oil", "Smoked paprika"] },
        },
        winter: {
          weather: "Cool mornings, bright afternoons.",
          card: ["Orange season: 3 bright winter dinners", "Oranges, fennel and cauliflower are at the mercado. Simple, warm and cheap."],
          meals: [["Orange, fennel and lentil salad", "Fresh, on a warm lentil base.", 20], ["Cauliflower and chickpea stew", "Golden with a pinch of turmeric.", 35], ["Spinach and white bean rice", "One pot, done in half an hour.", 30]],
          treat: ["Orange slices with dark chocolate", "Bright and a little fancy."],
          list: { Mercado: ["~Oranges", "~Fennel", "~Cauliflower", "~Spinach"], Supermarket: ["Lentils", "Chickpeas (jar)", "White beans (jar)"], "Discount store": ["Round rice", "Dark chocolate", "Bread"] },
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
