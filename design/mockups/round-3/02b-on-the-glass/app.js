// The glass stays quiet; the view, meals and light follow the preview controls.
const root = document.documentElement;
const screenNames = { today: "Today", ask: "Ask", food: "Food", extra: "Welcome" };
const hashDefaults = { time: "evening", season: "autumn", region: "kortrijk" };
let state = readHash(hashDefaults);
const params = () => new URLSearchParams(location.hash.slice(1));
const all = (selector) => [...document.querySelectorAll(selector)];
const setText = (key, value) => all(`[data-k="${key}"]`).forEach((node) => { node.textContent = value; });

function scene(id) {
  return `<svg viewBox="0 0 390 844" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs><linearGradient id="sky-${id}" x2="0" y2="1"><stop stop-color="var(--sky-top)"/><stop offset="1" stop-color="var(--sky-bottom)"/></linearGradient></defs>
    <path fill="url(#sky-${id})" d="M0 0H390V844H0z"/>
    <circle class="time morning" cx="310" cy="224" r="30" fill="var(--sun)"/>
    <circle class="time day" cx="300" cy="170" r="29" fill="var(--sun)"/>
    <circle class="time evening" cx="316" cy="427" r="44" fill="var(--sun)"/>
    <g class="time night" fill="var(--sun)"><path d="M329 173A29 29 0 1 1 293 135A27 27 0 0 0 329 173Z"/><circle cx="57" cy="143" r="2"/><circle cx="339" cy="282" r="2"/><circle cx="261" cy="74" r="1.5"/><circle cx="39" cy="310" r="1.5"/><circle cx="158" cy="251" r="1.7"/></g>
    <g fill="#fff" opacity=".42"><path d="M16 270C14 258 30 251 38 259C44 240 73 245 72 264C95 262 98 282 78 282H23C14 282 10 276 16 270Z"/><path d="M270 390C270 379 281 375 288 380C293 367 309 372 310 382C326 379 329 394 315 397H278Z"/></g>
    <path d="M0 517Q84 481 193 519T390 500V784H0Z" fill="var(--ground)"/>
    <path d="M0 657Q92 606 211 642T390 622V784H0Z" fill="var(--garden)"/>
    <g class="region kortrijk" fill="#9294a3"><path d="M27 512V459L40 435L53 459V512ZM66 512V463L79 440L92 463V512ZM106 512V482L128 467L149 482V512Z"/><path d="M0 710Q106 649 220 679T390 662V705Q285 730 214 708T0 757Z" fill="#afc9cf"/><g fill="#eee5d5"><path d="M20 582H166V588H20Z"/><path d="M27 574H32V608H27ZM46 574H51V608H46ZM65 574H70V608H65ZM84 574H89V608H84ZM103 574H108V608H103ZM122 574H127V608H122ZM141 574H146V608H141Z"/></g></g>
    <g class="region valencia"><path d="M20 513V467H74V513ZM80 513V448H111V513ZM121 513V474H164V513Z" fill="#d2ac98"/><path d="M89 448V431H101V448Z" fill="#b49889"/><path d="M0 726Q164 675 390 701V776H0Z" fill="#b3cab4"/><path d="M344 567V482H351V567Z" fill="#9d917b"/><path d="M347 494Q302 467 307 488Q326 484 345 503Q319 500 315 521Q333 506 350 505Q367 483 388 492Q380 472 347 494Z" fill="#8aa692"/></g>
    <g class="season autumn"><path d="M302 739V616H310V739Z" fill="#9e8c7e"/><path d="M304 656C259 671 242 629 266 606C247 578 277 559 302 579C324 554 357 578 342 606C378 633 352 666 315 657Z" fill="var(--leaf)"/><path d="M266 723L280 716L288 724L275 732ZM331 749L349 737L359 743L346 754Z" fill="var(--leaf)"/><path d="M345 770V756H352V770Z" fill="#f5eee3"/><path d="M334 758Q348 736 364 758Z" fill="#ba9585"/></g>
    <g class="season summer"><path d="M302 739V616H310V739Z" fill="#9e8c7e"/><path d="M304 656C259 671 242 629 266 606C247 578 277 559 302 579C324 554 357 578 342 606C378 633 352 666 315 657Z" fill="var(--leaf)"/><path d="M343 773V746H347V773Z" fill="#8da18b"/><g fill="var(--petal)"><circle cx="345" cy="739" r="7"/><circle cx="352" cy="747" r="7"/><circle cx="339" cy="747" r="7"/></g><circle cx="345" cy="746" r="4" fill="#9d967b"/></g>
    <g class="season spring"><path d="M302 739V616H310V739Z" fill="#9e8c7e"/><path d="M304 656C259 671 242 629 266 606C247 578 277 559 302 579C324 554 357 578 342 606C378 633 352 666 315 657Z" fill="var(--leaf)"/><g fill="var(--petal)"><circle cx="279" cy="609" r="7"/><circle cx="312" cy="587" r="7"/><circle cx="336" cy="628" r="7"/></g><path d="M337 772V751H340V772ZM355 772V745H358V772Z" fill="#8da18b"/><path d="M331 747L335 740L339 747L344 740V750Q337 760 331 750ZM349 741L353 734L357 741L362 734V744Q355 754 349 744Z" fill="var(--petal)"/></g>
    <g class="season winter"><g class="region kortrijk"><path d="M302 739V573H309V739ZM302 656L269 626L273 620L310 649ZM304 621L334 595L340 600L309 629Z" fill="#9e9ba0"/><path d="M268 623L292 644L288 648L262 629ZM316 613L334 597L339 600L320 618Z" fill="#f7f7f3"/><path d="M0 767Q170 741 390 762V786H0Z" fill="#f7f7f3"/><g fill="#fff" opacity=".85"><circle cx="36" cy="404" r="2.5"/><circle cx="352" cy="527" r="2"/><circle cx="116" cy="610" r="3"/><circle cx="325" cy="703" r="2"/><circle cx="73" cy="736" r="2"/></g></g><g class="region valencia"><path d="M302 739V616H310V739Z" fill="#9e8c7e"/><path d="M304 656C259 671 242 629 266 606C247 578 277 559 302 579C324 554 357 578 342 606C378 633 352 666 315 657Z" fill="#8ca99a"/><g fill="#e0b57e"><circle cx="278" cy="605" r="6"/><circle cx="315" cy="590" r="6"/><circle cx="334" cy="630" r="6"/></g></g></g>
    <g fill="#fff" opacity=".4"><path d="M27 126C14 148 18 158 26 158C36 158 41 150 27 126ZM360 329C349 350 352 359 360 359C369 359 374 350 360 329ZM25 561C16 579 20 587 26 587C34 587 36 579 25 561Z"/></g>
    <path d="M0 0H14V785H0ZM376 0H390V785H376Z" fill="var(--wood)"/>
    <path d="M190 0H198V783H190Z" fill="var(--wood-light)" opacity=".65"/>
    <path d="M12 350H378V358H12Z" fill="var(--wood-light)" opacity=".7"/>
    <path d="M0 783H390V800H0Z" fill="var(--wood)"/>
    <path d="M0 783H390V789H0Z" fill="var(--wood-light)"/>
    <path d="M0 800H390V844H0Z" fill="#d9cbc0"/>
    <g transform="translate(47 744)"><ellipse cx="23" cy="39" rx="34" ry="5" fill="#a69b8c" opacity=".22"/><path d="M43 8H52C69 8 69 29 53 31H43V24H52C60 23 61 15 53 15H43Z" fill="#f7f2e8"/><path d="M0 4H47V26Q46 38 34 38H14Q0 38 0 26Z" fill="#f9f3e6"/><ellipse cx="23" cy="5" rx="23" ry="5" fill="#e0d4c0"/><ellipse cx="23" cy="5" rx="19" ry="3" fill="#a38772"/><path d="M0 17H47V23H0Z" fill="var(--petal)"/><g class="steam" fill="#fff" opacity=".65"><path d="M15-3C6-15 22-17 13-30C29-18 15-14 20-5Z"/><path d="M31-5C25-17 38-19 29-32C44-21 32-16 36-7Z"/></g></g>
  </svg>`;
}

// A small water trail marks the visible decision steps; opening a step enlarges its drop.
function traceSkin(id) {
  return `<svg class="drop-skin" viewBox="0 0 24 32" aria-hidden="true">
    <defs><linearGradient id="water-${id}" x2=".7" y2="1"><stop stop-color="#abc7d3"/><stop offset="1" stop-color="#7197a9"/></linearGradient></defs>
    <path d="M12 1C11 8 2 15 2 22A10 10 0 0 0 22 22C22 15 13 8 12 1Z" fill="url(#water-${id})"/>
    <path d="M6 19Q3 24 8 27" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.5" stroke-linecap="round"/>
  </svg><svg class="frost-skin" viewBox="0 0 24 32" aria-hidden="true">
    <path d="M12 3V29M2 10L22 22M2 22L22 10M8 5L12 9L16 5M8 27L12 23L16 27M3 14L7 13L7 8M17 24L17 19L22 18M3 18L7 19L7 24M17 8L17 13L22 14" fill="none" stroke="#789dad" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

all("[data-step] summary").forEach((summary, index) => {
  summary.insertAdjacentHTML("afterbegin", traceSkin(index));
});

all("[data-scene]").forEach((node) => { node.innerHTML = scene(node.dataset.scene); });
all("[data-nav]").forEach((node) => {
  node.innerHTML = `<details class="nav-menu"><summary>${screenNames[node.dataset.nav]}</summary><div class="nav-options">${Object.entries(screenNames).map(([key, name]) => `<button type="button" data-jump="${key}">${name}</button>`).join("")}</div></details>`;
});

function updateTrace() {
  const requested = params().get("trace");
  const allowed = ["question", "profile", "sources", "passages", "safety", "none"];
  const selected = allowed.includes(requested) ? requested : "passages";
  all("[data-step]").forEach((node) => { node.open = node.dataset.step === selected; });
}

function render() {
  Object.assign(root.dataset, state);
  const region = BLOOM.regions[state.region];
  const food = region.seasons[state.season];
  for (const [key, value] of Object.entries(state)) {
    document.querySelector(`.switches input[name="${key}"][value="${value}"]`).checked = true;
  }
  setText("clock", BLOOM.clock[state.time]);
  setText("view-line", `${state.season[0].toUpperCase() + state.season.slice(1)} in ${region.name}`);
  const greeting = { morning: "Good morning,", day: "Hello there,", evening: "Good evening,", night: "Still up," }[state.time];
  document.querySelector('[data-k="greeting"]').innerHTML = `${greeting}<br>Ada${state.time === "night" ? "?" : "."}`;
  setText("card-title", food.card[0]);
  setText("card-body", food.card[1]);
  setText("food-context", `Vegetarian / €€ / ${region.name}`);
  setText("treat", food.treat);
  document.querySelector('[data-k="meals"]').innerHTML = food.meals.map(([title, description]) => `<li><h3>${title}</h3><p>${description}</p></li>`).join("");
  document.querySelector('[data-k="shopping"]').innerHTML = Object.entries(food.list).map(([shop, items]) => `<section><h3>${shop}</h3><p>${items.map((item) => item.replace("~", "")).join(", ")}</p></section>`).join("");
  const shopping = params().get("food") === "shopping";
  document.getElementById("shopping-view").hidden = !shopping;
  document.getElementById("meal-view").hidden = shopping;
  document.querySelector(".food-sources").open = params().get("food") === "why";
  updateTrace();
}

function setHash(key, value) {
  const next = params();
  if (value) next.set(key, value); else next.delete(key);
  history.replaceState(null, "", `${location.pathname}${location.search}#${next}`);
}

document.querySelector(".switches").addEventListener("change", (event) => {
  if (!event.target.name) return;
  state[event.target.name] = event.target.value;
  setHash(event.target.name, event.target.value);
  render();
});
addEventListener("hashchange", () => { state = readHash(hashDefaults); render(); });

all("[data-step]").forEach((node) => node.addEventListener("toggle", () => {
  if (node.open && params().get("trace") !== node.dataset.step) setHash("trace", node.dataset.step);
  else if (!node.open && !document.querySelector("[data-step][open]")) setHash("trace", "none");
}));

document.querySelector(".food-sources").addEventListener("toggle", (event) => {
  const open = event.target.open;
  event.target.querySelector("summary").textContent = open ? "Back to meal ideas" : "Why these meals?";
  if (open) setHash("food", "why");
  else if (params().get("food") === "why") setHash("food", null);
});

let messageTimer;
function announce(message) {
  const node = document.querySelector(".announcement");
  node.textContent = message;
  node.classList.add("visible");
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => node.classList.remove("visible"), 3500);
}

function jump(key) {
  all(".nav-menu").forEach((node) => { node.open = false; });
  const target = document.getElementById(`${key}-phone`);
  target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center", inline: "center" });
  const focus = target.querySelector("summary,button");
  focus.focus({ preventScroll: true });
}
document.addEventListener("click", (event) => {
  const navigation = event.target.closest("[data-jump]");
  if (navigation) jump(navigation.dataset.jump);
  const feedback = event.target.closest("[data-feedback]");
  if (feedback) {
    const later = feedback.dataset.feedback === "later";
    setText("card-title", later ? "We can come back tomorrow" : "Fewer ideas like this");
    setText("card-body", later ? "Your meal ideas will be here when you’re ready." : "You can change this in your preferences.");
    announce(later ? "Saved for later." : "This kind of idea is paused.");
  }
});
document.getElementById("shopping").addEventListener("click", () => { setHash("food", "shopping"); render(); });
document.getElementById("back-meals").addEventListener("click", () => { setHash("food", null); render(); });
document.getElementById("swap-session").addEventListener("click", () => {
  const line = document.getElementById("session-line");
  const swapped = line.dataset.swapped === "yes";
  line.innerHTML = swapped ? '<b>Easy run</b><span class="meta">25 min</span>' : '<b>Gentle walk</b><span class="meta">10 min</span>';
  line.dataset.swapped = swapped ? "no" : "yes";
  document.getElementById("swap-session").textContent = swapped ? "Not feeling it" : "Keep original";
});
document.getElementById("start-session").addEventListener("click", () => {
  document.getElementById("start-session").textContent = "Ready when you are";
  announce("Your session is ready. Take your time.");
});
document.getElementById("follow-up").addEventListener("click", () => {
  document.querySelector(".question").innerHTML = '<label for="follow-up-text">Your follow-up</label><input id="follow-up-text" class="follow-up-input" placeholder="What would you like to ask?" type="text">';
  document.getElementById("follow-up-text").focus();
  document.getElementById("follow-up").textContent = "Send question";
  document.getElementById("follow-up").onclick = () => announce("This is a design preview; no question was sent.");
}, { once: true });
document.getElementById("welcome-next").addEventListener("click", () => {
  document.querySelector(".extra h2").textContent = "What do you enjoy?";
  document.querySelector(".welcome-line").textContent = "We’ll start with your tastes.";
  document.querySelector(".promises").innerHTML = '<li><label><input type="checkbox"> Vegetarian meals</label></li><li><label><input type="checkbox"> Quick cooking</label></li><li><label><input type="checkbox"> Trying something new</label></li>';
  document.getElementById("welcome-next").textContent = "Continue";
  document.getElementById("welcome-next").onclick = () => jump("today");
}, { once: true });

render();
