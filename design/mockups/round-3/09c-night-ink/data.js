// Seasonal, vegetarian ideas for Ada's tastes, small budget and familiar shop kinds.
const FOOD = {
  kortrijk: {
    name: "Kortrijk", market: "Market",
    spring: {
      idea: ["Spring on toast,\nin fifteen minutes.", "Asparagus, eggs, your € budget."],
      meals: [["Asparagus and egg toast", "One pan, fifteen minutes"], ["Pea and mint pasta", "Frozen peas work too"], ["Rhubarb and yoghurt", "Something sweet for later"]],
      shops: { market: ["Asparagus", "Rhubarb", "Mint"], supermarket: ["Eggs", "Bread", "Yoghurt"], discount: ["Peas", "Pasta"] }
    },
    summer: {
      idea: ["A cool supper,\na slower evening.", "Tomatoes, white beans, your € budget."],
      meals: [["Tomato and bean salad", "No oven needed"], ["Courgette and feta frittata", "Save half for lunch"], ["Strawberries and cream", "A little summer treat"]],
      shops: { market: ["Tomatoes", "Courgettes", "Strawberries"], supermarket: ["Feta", "Eggs", "Cream"], discount: ["White beans", "Bread"] }
    },
    autumn: {
      idea: ["Soup tonight,\nlunch tomorrow.", "Pumpkin, lentils, your € budget."],
      meals: [["Pumpkin and lentil soup", "Tonight, and tomorrow's lunch"], ["Mushroom and leek pasta", "One pan, twenty minutes"], ["Baked apple and cinnamon", "Room for something sweet"]],
      shops: { market: ["Pumpkin", "Leeks", "Apples", "Mushrooms"], supermarket: ["Lentils", "Stock"], discount: ["Pasta", "Cinnamon"] }
    },
    winter: {
      idea: ["Cold outside,\na warm bowl here.", "Leeks, potatoes, your € budget."],
      meals: [["Carrot stoemp and egg", "Warm and simple"], ["Leek and potato soup", "One pot for two days"], ["Hot chocolate and speculoos", "A little winter comfort"]],
      shops: { market: ["Carrots", "Leeks", "Potatoes"], supermarket: ["Eggs", "Milk", "Cocoa"], discount: ["Speculoos"] }
    }
  },
  valencia: {
    name: "Valencia", market: "Produce market",
    spring: {
      idea: ["One pan,\ntwo easy evenings.", "Artichokes, peas, your € budget."],
      meals: [["Artichoke and pea rice", "One pan for two evenings"], ["Broad bean tostada", "A quick market lunch"], ["Natillas with cinnamon", "Something soft and sweet"]],
      shops: { market: ["Artichokes", "Broad beans", "Mint"], supermarket: ["Rice", "Milk", "Bread"], discount: ["Peas", "Cinnamon"] }
    },
    summer: {
      idea: ["Supper can\nskip the stove.", "Gazpacho, chickpeas, your € budget."],
      meals: [["Gazpacho and chickpeas", "Cool and ready in ten"], ["Pisto and a fried egg", "Summer vegetables, one pan"], ["Horchata and fartons", "A Valencian evening treat"]],
      shops: { market: ["Tomatoes", "Peppers", "Cucumber"], supermarket: ["Eggs", "Chickpeas"], discount: ["Horchata", "Fartons"] }
    },
    autumn: {
      idea: ["Let the oven\ntake this evening.", "Squash, chickpeas, your € budget."],
      meals: [["Squash and chickpea traybake", "Two evenings, one tray"], ["Arroz al horno", "Oven rice and chickpeas"], ["Persimmon and yoghurt", "Soft, sweet, in season"]],
      shops: { market: ["Squash", "Persimmons"], supermarket: ["Chickpeas", "Rice", "Yoghurt"], discount: ["Olive oil", "Paprika"] }
    },
    winter: {
      idea: ["Winter has\na sunny side.", "Oranges, lentils, your € budget."],
      meals: [["Orange and lentil salad", "Fennel from the market"], ["Chickpea and chard stew", "Warm, slow, simple"], ["Tortilla de patatas", "Half tonight, half tomorrow"]],
      shops: { market: ["Oranges", "Fennel", "Chard"], supermarket: ["Chickpeas", "Eggs", "Potatoes"], discount: ["Lentils"] }
    }
  }
};
