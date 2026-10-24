const root = document.documentElement;

const regions = {
  kortrijk: {
    name: "Kortrijk",
    meals: {
      spring: ["Asparagus and egg on toast", ["Supermarket", "€", "Asparagus in season"]],
      summer: ["Tomato and white bean salad", ["Market", "€", "Tomatoes in season"]],
      autumn: ["Pumpkin and red lentil soup", ["Supermarket", "€", "Pumpkin in season"]],
      winter: ["Leek and potato stew", ["Supermarket", "€", "Leeks in season"]],
    },
  },
  valencia: {
    name: "Valencia",
    meals: {
      spring: ["Artichoke and pea rice", ["Mercado", "€€", "Artichokes in season"]],
      summer: ["Gazpacho with chickpeas", ["Mercado", "€", "Tomatoes in season"]],
      autumn: ["Roasted squash with garbanzos", ["Supermarket", "€", "Squash in season"]],
      winter: ["Orange, fennel and lentil salad", ["Mercado", "€", "Oranges in season"]],
    },
  },
};

const greetings = { morning: "Good morning", day: "Hi", evening: "Good evening", night: "Still up" };

function render() {
  const { time, season, region } = root.dataset;
  const place = regions[region];
  const [meal, chips] = place.meals[season];
  document.getElementById("greeting").textContent = `${greetings[time]}, Ada`;
  document.getElementById("weather").textContent = `A soft ${season} ${time} in ${place.name}.`;
  document.getElementById("meal-title").textContent = meal;
  document.getElementById("meal-chips").replaceChildren(
    ...chips.map((text) => Object.assign(document.createElement("li"), { textContent: text })),
  );
}

function set(name, value) {
  root.dataset[name] = value;
  document.querySelector(`input[name="${name}"][value="${value}"]`).checked = true;
}

document.querySelector(".dial").addEventListener("change", (event) => {
  root.dataset[event.target.name] = event.target.value;
  render();
});

document.getElementById("now").addEventListener("click", () => {
  const now = new Date();
  const hour = now.getHours();
  const month = now.getMonth();
  set("time", hour < 6 || hour >= 22 ? "night" : hour < 11 ? "morning" : hour < 18 ? "day" : "evening");
  set("season", ["winter", "spring", "summer", "autumn"][Math.floor(((month + 1) % 12) / 3)]);
  render();
});

for (const input of document.querySelectorAll(".dial input:checked")) {
  root.dataset[input.name] = input.value;
}
render();
