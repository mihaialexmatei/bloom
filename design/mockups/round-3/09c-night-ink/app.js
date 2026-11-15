// A static prototype: theme switches, source checkpoints and local preview interactions.
// URL keys: time, season, region, open=0..5, list=open, menu=open, session=gentle.
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const defaults = { time: "night", season: "autumn", region: "kortrijk" };
const allowed = { time: ["morning", "day", "evening", "night"], season: ["spring", "summer", "autumn", "winter"], region: ["kortrijk", "valencia"] };
const greeting = { morning: "Good morning, Ada", day: "Hello, Ada", evening: "Good evening, Ada", night: "Good night, Ada" };
const clock = { morning: "08:10", day: "13:20", evening: "19:40", night: "23:10" };
let state;

function readState() {
  const params = new URLSearchParams(location.hash.slice(1));
  const next = { ...defaults };
  for (const key of Object.keys(defaults)) if (allowed[key].includes(params.get(key))) next[key] = params.get(key);
  const step = Number(params.get("open") ?? 4);
  next.open = Number.isInteger(step) && step >= 0 && step <= 5 ? step : 4;
  next.list = params.get("list") === "open";
  next.menu = params.get("menu") === "open";
  next.gentle = params.get("session") === "gentle";
  return next;
}

function updateHash() {
  const params = new URLSearchParams();
  for (const key of Object.keys(defaults)) params.set(key, state[key]);
  params.set("open", String(state.open));
  if (state.list) params.set("list", "open");
  if (state.menu) params.set("menu", "open");
  if (state.gentle) params.set("session", "gentle");
  if (location.hash.includes("check")) params.set("check", "");
  history.replaceState(null, "", `#${params}`);
}

function multiline(node, text) {
  node.replaceChildren();
  text.split("\n").forEach((line, index) => {
    if (index) node.append(document.createElement("br"));
    node.append(document.createTextNode(line));
  });
}

function renderFood() {
  const region = FOOD[state.region];
  const week = region[state.season];
  $("[data-food-place]").textContent = `${state.season[0].toUpperCase()}${state.season.slice(1)} in ${region.name}`;
  $("[data-meals]").replaceChildren(...week.meals.map(([name, note], index) => {
    const li = document.createElement("li");
    li.dataset.number = String(index + 1).padStart(2, "0");
    const heading = document.createElement("h3");
    const description = document.createElement("p");
    heading.textContent = name;
    description.textContent = note;
    li.append(heading, description);
    return li;
  }));
  const shopNames = { market: region.market, supermarket: "Supermarket", discount: "Discount store" };
  $("[data-shops]").replaceChildren(...Object.entries(week.shops).map(([kind, items]) => {
    const group = document.createElement("section");
    const title = document.createElement("h3");
    const list = document.createElement("p");
    title.textContent = shopNames[kind];
    list.textContent = items.join(", ");
    group.append(title, list);
    return group;
  }));
  setList(state.list);
}

function openStep(number) {
  state.open = number;
  $$(".trace > li > button").forEach((button, index) => {
    const open = index + 1 === number;
    button.setAttribute("aria-expanded", String(open));
    button.lastElementChild.textContent = open ? "−" : "+";
    document.getElementById(button.getAttribute("aria-controls")).hidden = !open;
  });
  drawTrace();
}

// Five smooth tapered curves join the step labels and finish at the answer flower.
// No texture filters: the clean outlines and slight opacity changes carry the ink.
function drawTrace() {
  const svg = $(".trace-stem");
  const trace = $(".trace");
  const rows = $$(".trace > li");
  const ns = "http://www.w3.org/2000/svg";
  const height = trace.offsetHeight + 24;
  svg.setAttribute("viewBox", `0 0 72 ${height}`);
  if (!svg.children.length) {
    const defs = document.createElementNS(ns, "defs");
    svg.append(defs);
    rows.forEach((row, index) => {
      const mask = document.createElementNS(ns, "mask");
      mask.id = `brush-mask-${index}`;
      mask.setAttribute("maskUnits", "userSpaceOnUse");
      mask.setAttribute("x", "0");
      mask.setAttribute("y", "0");
      mask.setAttribute("width", "72");
      const reveal = document.createElementNS(ns, "path");
      reveal.setAttribute("class", "brush-reveal");
      reveal.setAttribute("pathLength", "1");
      reveal.style.animationDelay = `${index * .2}s`;
      mask.append(reveal);
      defs.append(mask);
      const shape = document.createElementNS(ns, "path");
      shape.setAttribute("mask", `url(#brush-mask-${index})`);
      shape.dataset.segment = index;
      shape.style.setProperty("--stroke-opacity", [.84, .9, .86, .88, .85][index]);
      svg.append(shape);
    });
    const flower = document.createElementNS(ns, "g");
    flower.setAttribute("class", "trace-flower");
    for (let angle = 0; angle < 360; angle += 72) {
      const petal = document.createElementNS(ns, "ellipse");
      petal.setAttribute("cy", "-4");
      petal.setAttribute("rx", "2.8");
      petal.setAttribute("ry", "5");
      petal.setAttribute("transform", `rotate(${angle})`);
      flower.append(petal);
    }
    const centre = document.createElementNS(ns, "circle");
    centre.setAttribute("r", "2");
    centre.setAttribute("class", "flower-centre");
    flower.append(centre);
    svg.append(flower);
  }
  const centres = [45, 37, 47, 39, 48, 36];
  const widths = [3, 4.8, 3.6, 5.6, 2.8];
  const bends = [-4, 5, -4, 5, -3];
  const levels = rows.map((row) => row.offsetTop + row.querySelector("button").offsetHeight / 2);
  const flowerY = trace.offsetHeight + 10;
  levels.push(flowerY);
  rows.forEach((row, index) => {
    const startY = levels[index];
    const endY = levels[index + 1];
    const startX = centres[index];
    const endX = centres[index + 1];
    const wide = widths[index];
    const bend = bends[index];
    const upperY = startY + (endY - startY) * .32;
    const lowerY = startY + (endY - startY) * .68;
    const join = 1.25;
    const path = `M${startX + join} ${startY} C${startX + bend + wide} ${upperY},${endX - bend + wide} ${lowerY},${endX + join} ${endY} L${endX - join} ${endY} C${endX - bend - wide} ${lowerY},${startX + bend - wide} ${upperY},${startX - join} ${startY}Z`;
    const shape = svg.querySelector(`[data-segment="${index}"]`);
    shape.setAttribute("d", path);
    shape.setAttribute("class", `brush-segment${state.open === index + 1 ? " is-open" : ""}`);
    const mask = svg.querySelector(`#brush-mask-${index}`);
    mask.setAttribute("height", String(height));
    mask.firstElementChild.setAttribute("d", `M${startX} ${startY} C${startX + bend} ${upperY},${endX - bend} ${lowerY},${endX} ${endY}`);
  });
  svg.querySelector(".trace-flower").setAttribute("transform", `translate(36 ${flowerY})`);
}

function setList(open) {
  state.list = open;
  $("[data-meals]").hidden = open;
  $("[data-shops]").hidden = !open;
  $(".food").classList.toggle("is-shopping", open);
  $(".shopping-toggle").setAttribute("aria-expanded", String(open));
  $(".shopping-toggle").replaceChildren(document.createTextNode(open ? "Back to meals" : "Shopping list"));
  const mark = document.createElement("span");
  mark.setAttribute("aria-hidden", "true");
  mark.textContent = open ? "−" : "+";
  $(".shopping-toggle").append(mark);
  multiline($("[data-food-heading]"), open ? "Just these\nfew things." : "Three ideas,\nroom for you.");
}

function setMenu(open) {
  state.menu = open;
  $(".explore").setAttribute("aria-expanded", String(open));
  $(".explore > span").textContent = open ? "−" : "+";
  $(".explore-menu").hidden = !open;
}

function renderSession() {
  $("[data-session]").textContent = state.gentle ? "Gentle mobility, 10 min" : "Full body, 40 min";
  $("[data-swap]").textContent = state.gentle ? "Keep original" : "Not feeling it";
  $("[data-start]").textContent = "Start";
}

function apply() {
  for (const key of Object.keys(defaults)) {
    document.documentElement.dataset[key] = state[key];
    $(`.switches [name="${key}"]`).value = state[key];
  }
  const region = FOOD[state.region];
  const week = region[state.season];
  $("[data-greeting]").textContent = greeting[state.time];
  $("[data-place]").textContent = `${state.season[0].toUpperCase()}${state.season.slice(1)} in ${region.name}`;
  $$("[data-clock]").forEach((node) => node.textContent = clock[state.time]);
  multiline($("[data-idea-title]"), week.idea[0]);
  $("[data-idea-note]").textContent = week.idea[1];
  $("[data-try]").textContent = "Try it";
  renderFood();
  openStep(state.open);
  setMenu(state.menu);
  renderSession();
}

function goTo(name) {
  setMenu(false);
  updateHash();
  const phone = $(`[data-screen="${name}"]`);
  phone.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center", inline: "center" });
  phone.focus({ preventScroll: true });
}

$(".switches").addEventListener("change", (event) => {
  const { name, value } = event.target;
  if (!allowed[name]?.includes(value)) return;
  state[name] = value;
  updateHash();
  apply();
});
$$(".trace > li > button").forEach((button, index) => button.addEventListener("click", () => {
  openStep(state.open === index + 1 ? 0 : index + 1);
  updateHash();
}));
$(".shopping-toggle").addEventListener("click", () => { setList(!state.list); updateHash(); });
$(".explore").addEventListener("click", () => { setMenu(!state.menu); updateHash(); });
$$("[data-go]").forEach((button) => button.addEventListener("click", () => goTo(button.dataset.go)));
$("[data-try]").addEventListener("click", () => { setList(true); goTo("food"); });
$("[data-later]").addEventListener("click", () => {
  multiline($("[data-idea-title]"), "Another day\nis fine, too.");
  $("[data-idea-note]").textContent = "Saved for tomorrow";
  $("[data-try]").textContent = "See list";
});
$("[data-mute]").addEventListener("click", () => {
  multiline($("[data-idea-title]"), "A little\nmore quiet.");
  $("[data-idea-note]").textContent = "This kind of idea is paused";
  $("[data-try]").textContent = "See list";
});
$("[data-swap]").addEventListener("click", () => { state.gentle = !state.gentle; renderSession(); updateHash(); });
$("[data-start]").addEventListener("click", () => { $("[data-start]").textContent = "Session ready"; });
$(".pace-form").addEventListener("submit", (event) => {
  event.preventDefault();
  $(".pace-feedback").textContent = "Your pace, chosen";
  $(".continue").textContent = "Pace chosen";
});
$("[data-skip]").addEventListener("click", () => {
  $$("[name=pace]").forEach((radio) => radio.checked = false);
  $(".pace-feedback").textContent = "Proactive ideas stay off";
  $(".continue").textContent = "Continue quietly";
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") { setMenu(false); updateHash(); }
});
addEventListener("hashchange", () => { state = readState(); apply(); });
state = readState();
apply();
document.fonts.ready.then(drawTrace);
new ResizeObserver(drawTrace).observe($(".trace"));
// Keep the finished stem visible even if a browser skips an animation frame.
setTimeout(() => $(".trace-stem").classList.add("painted"), 2000);
