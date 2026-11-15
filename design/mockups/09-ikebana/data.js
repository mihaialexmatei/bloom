// Sample content for the mockup: seasonal meals, shopping lists and proactive ideas per region.
// dish: soup | bowl | plate | salad | toast | sweet (used for the small drawings).

const BLOOM_DATA = {
  kortrijk: {
    name: "Kortrijk",
    market: "Market",
    seasons: {
      spring: {
        idea: ["Asparagus are in at the market: a 15-minute dinner for Tuesday", "White asparagus, eggs and good bread. It fits your €€ budget and needs one pan."],
        meals: [
          ["Asparagus and egg on toast", "Ten minutes, one pan.", "toast"],
          ["Spring pea and mint pasta", "Frozen peas work just as well.", "bowl"],
          ["Radish, lentil and herb salad", "Keeps for two lunches.", "salad"],
          ["Rhubarb and yoghurt pot", "Something sweet, because spring.", "sweet"],
        ],
        shop: {
          market: ["White asparagus", "Radishes", "Fresh mint", "Rhubarb"],
          supermarket: ["Eggs", "Wholegrain bread", "Greek yoghurt", "Green lentils, tinned"],
          discount: ["Frozen peas", "Pasta", "Oats"],
        },
      },
      summer: {
        idea: ["Warm days ahead: 3 no-cook dinners from your usual shop", "Tomatoes and courgettes are at their best, and nothing needs the oven."],
        meals: [
          ["Tomato and white bean salad", "Ready in the time the kettle boils.", "salad"],
          ["Courgette and feta frittata", "Half for dinner, half for lunch.", "plate"],
          ["Cold cucumber and yoghurt soup", "Cool on a warm evening.", "soup"],
          ["Strawberries with a spoon of cream", "A treat that counts as fruit too.", "sweet"],
        ],
        shop: {
          market: ["Tomatoes", "Courgettes", "Cucumber", "Strawberries"],
          supermarket: ["Feta", "Eggs", "Greek yoghurt", "Fresh basil"],
          discount: ["White beans, tinned", "Olive oil", "Wholegrain bread"],
        },
      },
      autumn: {
        idea: ["Rainy week ahead: 3 cozy soups from your usual shop", "Pumpkin and leeks are in season, and all three fit your €€ budget."],
        meals: [
          ["Pumpkin and red lentil soup", "Makes four bowls, so tomorrow's lunch is sorted.", "soup"],
          ["Leek and mushroom oven pasta", "Twenty minutes, then the oven does the rest.", "bowl"],
          ["Witloof and apple salad with walnuts", "Crunchy, fresh, very Belgian.", "salad"],
          ["Baked apple with cinnamon", "For a slow Sunday evening.", "sweet"],
        ],
        shop: {
          market: ["Pumpkin", "Leeks", "Apples", "Chestnut mushrooms"],
          supermarket: ["Red lentils", "Witloof", "Walnuts", "Vegetable stock"],
          discount: ["Pasta", "Oats", "Tinned tomatoes"],
        },
      },
      winter: {
        idea: ["Cold week ahead: 2 warm stews from your usual shop", "Leeks, carrots and red cabbage are cheap now and keep well."],
        meals: [
          ["Carrot stoemp with a fried egg", "Mashed, buttery, done in 25 minutes.", "plate"],
          ["Leek and potato soup", "Freezes well for a busy week.", "soup"],
          ["Red cabbage, apple and lentils", "Sweet and sour, good the next day.", "bowl"],
          ["Hot chocolate and a speculoos", "Because it's winter.", "sweet"],
        ],
        shop: {
          market: ["Carrots", "Leeks", "Red cabbage", "Apples"],
          supermarket: ["Eggs", "Potatoes", "Brown lentils", "Milk"],
          discount: ["Speculoos", "Cocoa", "Frozen spinach"],
        },
      },
    },
  },
  valencia: {
    name: "Valencia",
    market: "Mercado",
    seasons: {
      spring: {
        idea: ["Artichokes are in at the mercado: a pea rice for two evenings", "One pan, two dinners, and it fits your €€ budget."],
        meals: [
          ["Artichoke and pea rice", "One pan, two dinners.", "bowl"],
          ["Broad bean and mint tostada", "A quick lunch on good bread.", "toast"],
          ["Strawberry and spinach salad", "Sweet, green, five minutes.", "salad"],
          ["Natillas with cinnamon", "A small, soft treat.", "sweet"],
        ],
        shop: {
          market: ["Artichokes", "Broad beans", "Strawberries", "Fresh mint"],
          supermarket: ["Bomba rice", "Spinach", "Eggs", "Milk"],
          discount: ["Frozen peas", "Olive oil", "Bread"],
        },
      },
      summer: {
        idea: ["Hot week ahead: a gazpacho that keeps for three days", "Tomatoes and peppers are at their best at the mercado. No stove needed."],
        meals: [
          ["Gazpacho with chickpeas", "Keeps three days in the fridge.", "soup"],
          ["Pisto with a fried egg", "Slow vegetables, quick egg.", "plate"],
          ["Watermelon and feta salad", "Cold and salty-sweet.", "salad"],
          ["Horchata with fartons", "A Valencian evening treat.", "sweet"],
        ],
        shop: {
          market: ["Tomatoes", "Peppers", "Watermelon", "Cucumber"],
          supermarket: ["Feta", "Eggs", "Chickpeas, in a jar"],
          discount: ["Horchata", "Olive oil", "Bread"],
        },
      },
      autumn: {
        idea: ["Squash is cheap at the mercado: a tray bake for two evenings", "Roasted with chickpeas, it fits your €€ budget and the oven does the work."],
        meals: [
          ["Roasted squash with garbanzos", "One tray, two evenings.", "plate"],
          ["Arroz al horno with chickpeas", "A cozy oven rice.", "bowl"],
          ["Pomegranate, lentil and rocket salad", "Bright on a grey day.", "salad"],
          ["Persimmon with yoghurt", "Soft, sweet and in season.", "sweet"],
        ],
        shop: {
          market: ["Squash", "Pomegranate", "Persimmons", "Mushrooms"],
          supermarket: ["Chickpeas", "Rice", "Greek yoghurt", "Rocket"],
          discount: ["Lentils, in a jar", "Olive oil", "Oats"],
        },
      },
      winter: {
        idea: ["Oranges are at their best: a fresh lentil salad for busy days", "Oranges and fennel from the mercado, lentils from the cupboard."],
        meals: [
          ["Orange, fennel and lentil salad", "Fresh, keeps for two lunches.", "salad"],
          ["Chickpea and chard stew", "Warm and slow, cheap to make.", "soup"],
          ["Tortilla de patatas with salad", "Half tonight, half tomorrow.", "plate"],
          ["Oranges with dark chocolate", "A simple winter dessert.", "sweet"],
        ],
        shop: {
          market: ["Oranges", "Fennel", "Chard", "Cauliflower"],
          supermarket: ["Eggs", "Potatoes", "Chickpeas"],
          discount: ["Lentils", "Dark chocolate", "Olive oil"],
        },
      },
    },
  },
};

const BLOOM_GREETING = { morning: "Good morning, Ada", day: "Hi Ada", evening: "Good evening, Ada", night: "Still up, Ada?" };
