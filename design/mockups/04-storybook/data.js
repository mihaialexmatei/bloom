// Sample content for the Bloom mockups: Ada's day, per region and season.
// Shop kinds are generic (no retailers), produce is seasonal for the region.

const BLOOM_DATA = {
  greetings: {
    morning: ["Good morning, Ada", "The day is still soft. Take it slowly."],
    day: ["Hi, Ada", "Halfway through. You're doing fine."],
    evening: ["Good evening, Ada", "Time to wind down a little."],
    night: ["Still up, Ada?", "Rest counts too. Tomorrow is fine."],
  },
  session: { name: "Upper body", length: "about 40 minutes", day: "Thursday" },
  goals: [
    { name: "Walk 30 minutes a day", stage: "Sprout", leaves: 5, next: "A 20-minute walk today", done: 2, of: 4, unit: "walks" },
    { name: "Lift three times a week", stage: "Seed", leaves: 3, next: "Upper body today, 40 minutes", done: 1, of: 3, unit: "sessions" },
  ],
  regions: {
    kortrijk: {
      name: "Kortrijk",
      shops: { market: "Saturday market", supermarket: "Supermarket", discount: "Discount store" },
      seasons: {
        spring: {
          idea: ["Asparagus is at the market", "Two quick spring dinners from the Saturday market, both under 25 minutes."],
          today: ["Oats with rhubarb", "Pea and mint pasta tonight?"],
          meals: [
            ["Asparagus and egg on toast", "White asparagus, a soft egg, a little butter."],
            ["Pea and mint pasta", "Frozen peas work just as well as fresh."],
            ["Radish, potato and herb salad", "New potatoes, crunchy radish, chives."],
            ["Rhubarb yogurt with oats", "Breakfast for three mornings."],
          ],
          treat: "Speculoos with your coffee",
          list: {
            market: ["White asparagus", "Radishes", "Rhubarb", "Chives"],
            supermarket: ["Eggs", "Wholegrain pasta", "Plain yogurt", "Oats"],
            discount: ["Frozen peas", "New potatoes", "Speculoos"],
          },
        },
        summer: {
          idea: ["Warm week ahead", "Three no-cook dinners with tomatoes from the market."],
          today: ["Yogurt with strawberries", "Tomato and bean salad tonight?"],
          meals: [
            ["Tomato and white bean salad", "Ripe tomatoes, beans, a lot of basil."],
            ["Courgette and feta pasta", "Ten minutes in one pan."],
            ["Cucumber and dill potato salad", "Keeps two days in the fridge."],
            ["Strawberries with yogurt", "Breakfast or dessert, both fine."],
          ],
          treat: "An ice cream in the park",
          list: {
            market: ["Tomatoes", "Strawberries", "Courgettes", "Basil"],
            supermarket: ["White beans in a jar", "Feta", "Plain yogurt"],
            discount: ["Cucumbers", "Potatoes", "Wholegrain pasta"],
          },
        },
        autumn: {
          idea: ["Rainy week ahead", "Three cozy soups from your usual shop, each good for two evenings."],
          today: ["Oats with pear", "Something warm tonight?"],
          meals: [
            ["Pumpkin and red lentil soup", "Makes four bowls, so lunch is sorted."],
            ["Leek stoemp with an egg", "Mashed potato and leek, the Flemish way."],
            ["Mushroom and barley stew", "Slow, warm, very little effort."],
            ["Baked apples with oats", "A sweet ending for a grey day."],
          ],
          treat: "Hot chocolate on Sunday",
          list: {
            market: ["Pumpkin", "Leeks", "Mushrooms", "Apples"],
            supermarket: ["Red lentils", "Pearl barley", "Eggs", "Oats"],
            discount: ["Potatoes", "Onions", "Cocoa"],
          },
        },
        winter: {
          idea: ["Cold week ahead", "One big leek and potato stew that lasts three evenings."],
          today: ["Porridge with pear", "Leek stew from the fridge?"],
          meals: [
            ["Leek and potato stew", "Better on day two."],
            ["Witloof and cheese gratin", "Belgian endive, baked soft."],
            ["Red cabbage with apple and lentils", "Sweet, sour and filling."],
            ["Pear with dark chocolate", "Warm pear, a few squares melted on top."],
          ],
          treat: "Waffles at the weekend",
          list: {
            market: ["Witloof", "Red cabbage", "Pears"],
            supermarket: ["Green lentils", "Grated cheese", "Dark chocolate", "Oats"],
            discount: ["Leeks", "Potatoes", "Apples"],
          },
        },
      },
    },
    valencia: {
      name: "Valencia",
      shops: { market: "Mercado", supermarket: "Supermarket", discount: "Greengrocer" },
      seasons: {
        spring: {
          idea: ["Artichokes are in at the mercado", "A pot of artichoke and pea rice for two evenings."],
          today: ["Toast with tomato", "Artichoke rice tonight?"],
          meals: [
            ["Artichoke and pea rice", "One pan, very Valencian."],
            ["Broad bean and egg salad", "Habas, a boiled egg, mint."],
            ["Spinach with chickpeas", "Espinacas con garbanzos, ready in 15 minutes."],
            ["Strawberries with yogurt", "From the mercado, at their best now."],
          ],
          treat: "Horchata with fartons",
          list: {
            market: ["Artichokes", "Broad beans", "Strawberries"],
            supermarket: ["Round rice", "Chickpeas in a jar", "Eggs", "Plain yogurt"],
            discount: ["Spinach", "Peas", "Lemons"],
          },
        },
        summer: {
          idea: ["Hot week ahead", "Three cold dinners, gazpacho first."],
          today: ["Peach with yogurt", "Gazpacho tonight?"],
          meals: [
            ["Gazpacho with chickpeas", "Cold, quick, filling."],
            ["Pisto with an egg", "Courgette, pepper and tomato, slowly cooked."],
            ["Tomato, peach and bean salad", "Sounds odd, tastes like summer."],
            ["Watermelon and mint", "For the hottest afternoon."],
          ],
          treat: "A helado by the sea",
          list: {
            market: ["Tomatoes", "Peaches", "Watermelon", "Peppers"],
            supermarket: ["Chickpeas in a jar", "Eggs", "Olive oil"],
            discount: ["Courgettes", "Cucumbers", "Mint"],
          },
        },
        autumn: {
          idea: ["Cooler week ahead", "Roast squash twice: once with garbanzos, once in a soup."],
          today: ["Yogurt with kaki", "Roast squash tonight?"],
          meals: [
            ["Roasted squash with garbanzos", "One tray in the oven, nothing else."],
            ["Mushroom and rice soup", "Thick, warm, easy."],
            ["Lentils with pumpkin", "Lentejas, cozy and cheap."],
            ["Kaki with yogurt", "Persimmons are in season here now."],
          ],
          treat: "Buñuelos de calabaza",
          list: {
            market: ["Squash", "Kaki", "Mushrooms"],
            supermarket: ["Chickpeas", "Brown lentils", "Round rice", "Plain yogurt"],
            discount: ["Onions", "Garlic", "Pumpkin"],
          },
        },
        winter: {
          idea: ["Oranges are at their best", "A bright orange, fennel and lentil salad for colder days."],
          today: ["Toast and an orange", "Cauliflower and chickpeas tonight?"],
          meals: [
            ["Orange, fennel and lentil salad", "Fresh oranges from the mercado."],
            ["Cauliflower with chickpeas", "Roasted with paprika."],
            ["Chard and white bean stew", "A warm olla for two evenings."],
            ["Mandarins and almonds", "An easy afternoon snack."],
          ],
          treat: "Chocolate con churros",
          list: {
            market: ["Oranges", "Fennel", "Mandarins"],
            supermarket: ["Green lentils", "White beans", "Almonds"],
            discount: ["Cauliflower", "Chard", "Chickpeas"],
          },
        },
      },
    },
  },
};
