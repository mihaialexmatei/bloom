// Sample content for the round-2 mockup: short seasonal ideas, three meals and a short shopping list
// per region. dish: soup | bowl | plate | salad | toast | sweet (used for the small drawings).

const BLOOM_DATA = {
  kortrijk: {
    name: "Kortrijk",
    market: "Market",
    seasons: {
      spring: {
        idea: ["Asparagus are in: a 15-minute dinner", "White asparagus, eggs and good bread, all from the market."],
        meals: [
          ["Asparagus and egg on toast", "Ten minutes, one pan.", "toast"],
          ["Spring pea and mint pasta", "Frozen peas work too.", "bowl"],
          ["Rhubarb and yoghurt pot", "Something sweet.", "sweet"],
        ],
        shop: { market: ["Asparagus", "Rhubarb", "Fresh mint"], supermarket: ["Eggs", "Bread", "Yoghurt"], discount: ["Frozen peas", "Pasta"] },
      },
      summer: {
        idea: ["Warm days ahead: 3 no-cook dinners", "Tomatoes and courgettes are at their best. No oven needed."],
        meals: [
          ["Tomato and white bean salad", "Ready while the kettle boils.", "salad"],
          ["Courgette and feta frittata", "Half is tomorrow's lunch.", "plate"],
          ["Strawberries and cream", "A treat that counts as fruit.", "sweet"],
        ],
        shop: { market: ["Tomatoes", "Courgettes", "Strawberries"], supermarket: ["Feta", "Eggs", "Cream"], discount: ["White beans", "Bread"] },
      },
      autumn: {
        idea: ["Rainy week ahead: 3 cozy soups", "Pumpkin and leeks from your usual shop, all within your €€ budget."],
        meals: [
          ["Pumpkin and red lentil soup", "Makes four bowls.", "soup"],
          ["Mushroom and leek pasta", "The oven does the rest.", "bowl"],
          ["Baked apple with cinnamon", "For a slow Sunday.", "sweet"],
        ],
        shop: { market: ["Pumpkin", "Leeks", "Apples", "Mushrooms"], supermarket: ["Red lentils", "Stock"], discount: ["Pasta", "Cinnamon"] },
      },
      winter: {
        idea: ["Cold week ahead: 2 warm stews", "Leeks, carrots and red cabbage are cheap now and keep well."],
        meals: [
          ["Carrot stoemp with a fried egg", "Done in 25 minutes.", "plate"],
          ["Leek and potato soup", "Freezes well.", "soup"],
          ["Hot chocolate, speculoos", "Because it's winter.", "sweet"],
        ],
        shop: { market: ["Carrots", "Leeks", "Potatoes"], supermarket: ["Eggs", "Milk", "Cocoa"], discount: ["Speculoos"] },
      },
    },
  },
  valencia: {
    name: "Valencia",
    market: "Mercado",
    seasons: {
      spring: {
        idea: ["Artichokes are in: one pan, two dinners", "An artichoke and pea rice from the mercado, within your €€ budget."],
        meals: [
          ["Artichoke and pea rice", "One pan, two dinners.", "bowl"],
          ["Broad bean tostada", "A quick lunch.", "toast"],
          ["Natillas with cinnamon", "A small, soft treat.", "sweet"],
        ],
        shop: { market: ["Artichokes", "Broad beans", "Mint"], supermarket: ["Bomba rice", "Milk", "Bread"], discount: ["Frozen peas", "Cinnamon"] },
      },
      summer: {
        idea: ["Hot week ahead: a 3-day gazpacho", "Tomatoes and peppers from the mercado. No stove needed."],
        meals: [
          ["Gazpacho with chickpeas", "Keeps three days.", "soup"],
          ["Pisto with a fried egg", "Slow vegetables, quick egg.", "plate"],
          ["Horchata with fartons", "A Valencian evening treat.", "sweet"],
        ],
        shop: { market: ["Tomatoes", "Peppers", "Cucumber"], supermarket: ["Eggs", "Chickpeas"], discount: ["Horchata", "Fartons"] },
      },
      autumn: {
        idea: ["Squash is cheap: a two-evening tray bake", "Squash and chickpeas in one tray. The oven does the work."],
        meals: [
          ["Roasted squash with garbanzos", "One tray, two evenings.", "plate"],
          ["Arroz al horno", "Oven rice with chickpeas.", "bowl"],
          ["Persimmon with yoghurt", "Soft and in season.", "sweet"],
        ],
        shop: { market: ["Squash", "Persimmons"], supermarket: ["Chickpeas", "Rice", "Yoghurt"], discount: ["Olive oil", "Paprika"] },
      },
      winter: {
        idea: ["Orange season: a fresh lentil salad", "Oranges and fennel from the mercado, lentils from the cupboard."],
        meals: [
          ["Orange, fennel and lentil salad", "Keeps for two lunches.", "salad"],
          ["Chickpea and chard stew", "Warm, slow and cheap.", "soup"],
          ["Tortilla de patatas", "Half tonight, half tomorrow.", "plate"],
        ],
        shop: { market: ["Oranges", "Fennel", "Chard"], supermarket: ["Chickpeas", "Eggs", "Potatoes"], discount: ["Lentils"] },
      },
    },
  },
};

const BLOOM_GREETING = { morning: "Good morning, Ada", day: "Hi Ada", evening: "Good evening, Ada", night: "Still up, Ada?" };
