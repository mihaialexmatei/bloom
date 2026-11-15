// Deterministic room scenes and local interactions; no model or network calls.
const root = document.documentElement;
const defaults = { time: "evening", season: "autumn", region: "kortrijk" };
const params = new URLSearchParams(location.hash.slice(1));
Object.assign(root.dataset, readHash(defaults));
const repeat = (count, fn) => Array.from({ length: count }, (_, i) => fn(i)).join("");

function mug() {
  return `<svg viewBox="0 0 100 80" aria-hidden="true"><ellipse cx="46" cy="70" rx="40" ry="5" fill="#624d6515"/><ellipse cx="46" cy="67" rx="38" ry="6" fill="#e2cbb4"/><path d="M69 28 H76 C95 28 95 56 76 56 H68 V48 H76 C85 48 85 36 76 36 H69Z" fill="#fff7e6"/><path d="M14 24 H72 L68 57 Q67 66 57 66 H29 Q19 66 18 57Z" fill="#fff7e6"/><ellipse cx="43" cy="24" rx="29" ry="6" fill="#dfc1a3"/><ellipse cx="43" cy="24" rx="24" ry="3.5" fill="#8c6a56"/><path d="M20 42 Q44 48 68 42 V48 Q44 54 21 48Z" fill="#b9a6c8"/></svg>`;
}
function book() {
  return `<svg viewBox="0 0 120 80" aria-hidden="true"><path d="M8 20 Q30 10 58 25 Q83 10 110 20 L115 68 Q88 57 60 72 Q31 58 4 68Z" fill="#9689a7"/><path d="M9 15 Q33 8 59 21 Q85 8 110 15 L111 60 Q85 52 59 66 Q34 53 8 60Z" fill="#fff7e7"/><path d="M59 21 V66 L64 63 V19Z" fill="#e6dbc8"/><path d="M20 27 Q32 23 47 29 M20 35 Q34 31 47 36 M20 43 Q33 39 43 44 M75 39 Q89 34 100 39 M75 47 Q89 42 100 47" stroke="#c8b9cf" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M79 23 Q88 15 97 23 Q100 31 91 33 Q82 33 79 23Z" fill="#b4c1a0"/><path d="m64 18 8-3v23l-4-4-4 6Z" fill="#b9a6c8"/></svg>`;
}
function calendar() {
  return `<svg viewBox="0 0 65 72" aria-hidden="true"><rect x="4" y="8" width="57" height="60" rx="3" fill="#fffaf0"/><path d="M4 11 Q4 8 7 8 H58 Q61 8 61 11 V24 H4Z" fill="#b5a8c5"/><rect x="17" y="3" width="4" height="12" rx="2" fill="#756c83"/><rect x="45" y="3" width="4" height="12" rx="2" fill="#756c83"/><g fill="#908499"><circle cx="18" cy="36" r="2.5"/><circle cx="32" cy="36" r="2.5"/><circle cx="46" cy="36" r="2.5"/><circle cx="18" cy="50" r="2.5"/><circle cx="32" cy="50" r="2.5"/></g><circle cx="46" cy="50" r="6" fill="#d2c4df"/><path d="m43 50 2 2 4-5" fill="none" stroke="#665777" stroke-width="2"/></svg>`;
}

function landscape(id) {
  // The same view stays recognisable across all four screen crops.
  return `<defs><linearGradient id="sky-${id}" x2="0" y2="1"><stop stop-color="var(--sky)"/><stop offset="1" stop-color="var(--sky-low)"/></linearGradient></defs>
    <rect width="350" height="380" fill="url(#sky-${id})"/>
    <g class="t t-morning"><circle cx="93" cy="102" r="25" fill="var(--light)"/><path d="M0 334 140 180 350 296 V380 H0Z" fill="#fff6d6" opacity=".13"/></g>
    <circle class="t t-day" cx="270" cy="58" r="26" fill="var(--light)"/>
    <circle class="t t-evening" cx="270" cy="177" r="27" fill="var(--light)"/>
    <g class="t t-night" fill="var(--light)"><path d="M275 41 A25 25 0 1 0 297 77 A25 25 0 0 1 275 41"/>${[[38,43],[92,76],[148,33],[226,102],[319,124]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="1.5"/>`).join("")}</g>
    <g class="t t-morning t-day" fill="#fffaf0" opacity=".6"><path d="M48 84 C40 70 58 61 68 71 C75 51 100 61 97 76 C115 70 124 90 107 94 H55Z"/><path d="M227 132 C219 118 236 111 245 120 C249 102 272 106 271 121 C289 114 294 134 280 137 H234Z"/></g>
    <g class="r r-kortrijk">
      <path d="M0 222 Q75 200 160 219 T350 214 V307 H0Z" fill="var(--far)"/>
      <g fill="var(--houses)"><path d="M-12 211 H43 V302 H-12Z M53 221 H103 V302 H53Z M111 203 H157 V302 H111Z M166 221 H207 V302 H166Z M218 212 H268 V302 H218Z M280 224 H329 V302 H280Z"/></g>
      <g fill="var(--roof)"><path d="M-18 211 15 180 48 211Z M48 221 78 190 108 221Z M107 203 V196 H116 V187 H123 V180 H132 V172 H140 V180 H148 V187 H155 V196 H161 V203Z M161 221 186 195 212 221Z M212 212 243 180 274 212Z M275 224 304 194 335 224Z"/><path d="M72 192 V177 H79 V188 M229 193 V176 H236 V185"/></g>
      <g fill="var(--light)" opacity=".75">${repeat(5,i=>`<rect x="${9+i*59}" y="236" width="7" height="13" rx="2"/><rect x="${25+i*59}" y="236" width="7" height="13" rx="2"/>`)}</g>
      <path d="M0 290 Q164 271 350 289 V380 H0Z" fill="var(--water)"/><path d="M0 291 Q160 277 350 291 V300 Q158 288 0 302Z" fill="#ddd3bb"/>
      <path d="M76 322 H124 M105 333 H163 M244 312 H283" stroke="#f8f3e1" stroke-width="3" stroke-linecap="round" opacity=".35"/>
      <g class="s s-autumn"><g class="rain" stroke="#f9f3ef" stroke-width="1.7" stroke-linecap="round" opacity=".7">${[[35,103],[75,148],[119,67],[162,136],[204,52],[238,113],[304,91],[319,187],[47,262],[178,257],[281,275]].map(([x,y])=>`<path d="m${x} ${y}-4 14"/>`).join("")}</g></g>
      <g class="s s-winter" fill="#f6f7f3"><path d="M-18 211 15 180 48 211 40 207 15 185 -10 207Z M48 221 78 190 108 221 100 217 78 196 56 217Z M212 212 243 180 274 212 266 209 243 186 220 209Z"/>${[[42,113],[122,44],[184,164],[223,68],[294,132],[67,281]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.5"/>`).join("")}</g>
    </g>
    <g class="r r-valencia">
      <path d="M0 232 Q173 209 350 228 V321 H0Z" fill="var(--far)"/>
      <g fill="var(--houses)"><path d="M-7 210 H52 V305 H-7Z M59 224 H108 V305 H59Z M121 166 H153 V307 H121Z M162 218 H215 V307 H162Z M222 197 H287 V307 H222Z M296 227 H356 V307 H296Z"/></g>
      <g fill="var(--roof)"><path d="M-7 204 H52 V214 H-7Z M59 217 H108 V228 H59Z M117 160 H157 V171 H117Z M125 144 H149 V160 H125Z M130 135 H144 V145 H130Z M134 126 H140 V136 H134Z M159 211 H218 V222 H159Z M219 191 H290 V201 H219Z M294 220 H356 V230 H294Z"/></g>
      <g fill="#fff3d7" opacity=".8"><path d="M130 184 Q137 173 144 184 V201 H130Z"/>${repeat(4,i=>`<rect x="${18+i*69}" y="244" width="8" height="18" rx="3"/>`)}</g>
      <path d="M0 303 Q167 279 350 302 V380 H0Z" fill="var(--grass)"/>
      <path d="M282 311 Q289 250 276 207 L282 204 Q299 262 290 311Z" fill="#9e8c72"/>
      <g fill="#849a7c"><path d="M280 212 Q246 196 234 217 Q248 185 279 205 Q261 174 244 184 Q269 166 283 204 Q290 174 315 180 Q296 188 287 207 Q318 191 333 211 Q304 204 284 216Z"/></g>
      <path d="M187 380 Q183 343 204 312 H219 Q202 341 214 380Z" fill="#e5d5b5"/>
    </g>
    <path d="M0 348 Q71 326 125 344 L143 380 H0Z" fill="var(--grass)"/>
    <path d="M52 357 Q63 300 54 251 M58 298 35 274 M57 281 77 258" stroke="#97806c" stroke-width="6" fill="none" stroke-linecap="round"/>
    <g class="s s-spring s-summer s-autumn" fill="var(--leaf)"><ellipse cx="55" cy="249" rx="34" ry="39"/><circle cx="31" cy="268" r="23"/><circle cx="80" cy="268" r="23"/></g>
    <g class="s s-spring" fill="#f5d8e0">${[[34,248],[60,224],[78,260],[48,274],[65,252]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5"/>`).join("")}<path d="M123 344 V333 Q110 326 116 321 L123 325 128 319 Q136 328 126 333 V344Z"/></g>
    <g class="s s-summer"><path d="M126 348 V323" stroke="#839b79" stroke-width="3"/><g fill="#fff2cd">${repeat(5,i=>`<ellipse cx="126" cy="313" rx="4" ry="8" transform="rotate(${i*72} 126 321)"/>`)}</g><circle cx="126" cy="321" r="4" fill="#c7a367"/><path d="M218 128 C205 113 204 138 218 132 C233 138 233 113 218 128Z" fill="#f4d8a4"/></g>
    <g class="s s-autumn" fill="#b38b66"><path d="M87 357 V346 H92 V357Z" fill="#f7e5c7"/><path d="M77 346 Q89 327 102 346Z"/><path d="M111 304 Q123 290 130 300 Q128 311 111 304Z"/><path d="M34 365 Q47 353 55 362 Q51 370 34 365Z"/></g>
    <g class="s s-winter"><g class="r r-kortrijk"><path d="M54 251 40 231 M54 252 73 230 M36 275 22 259 M77 258 90 246" stroke="#97806c" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M0 348 Q71 326 125 344" stroke="#f5f7f4" stroke-width="5" fill="none"/><ellipse cx="115" cy="352" rx="7" ry="6" fill="#a59a8e"/><circle cx="111" cy="347" r="4" fill="#a59a8e"/><ellipse cx="114" cy="353" rx="4" ry="3" fill="#c39a85"/></g><g class="r r-valencia"><g fill="var(--leaf)"><ellipse cx="55" cy="249" rx="34" ry="39"/><circle cx="31" cy="268" r="23"/><circle cx="80" cy="268" r="23"/></g><g fill="#eac17b">${[[34,249],[62,227],[80,266],[53,280],[60,255]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5"/>`).join("")}</g></g></g>
    <path d="M314 0 159 380 H182 L337 0Z" fill="#fff9e8" opacity=".055"/>`;
}

function room(id) {
  const settings = { today: [166, 330], ask: [122, 284], food: [128, 370], welcome: [110, 418] };
  const [top, height] = settings[id];
  const bottom = top + height;
  return `<svg viewBox="0 0 390 844" aria-hidden="true"><defs><clipPath id="pane-${id}"><rect x="24" y="${top}" width="342" height="${height}" rx="28"/></clipPath></defs>
    <rect width="390" height="844" fill="var(--wall)"/><path d="M374 0 H390 V844 H374Z" fill="var(--wall-side)"/>
    <rect x="16" y="${top-8}" width="358" height="${height+16}" rx="35" fill="var(--wood)"/>
    <g clip-path="url(#pane-${id})"><svg x="24" y="${top}" width="342" height="${height}" viewBox="0 0 350 380" preserveAspectRatio="xMidYMid slice">${landscape(id)}</svg></g>
    <path d="M211 ${top} H218 V${bottom} H211Z" fill="var(--wood)"/><path d="M24 ${top+height*.35} H366 V${top+height*.35+6} H24Z" fill="var(--wood)"/>
    <path d="M16 ${bottom} H374 L390 ${bottom+44} H0Z" fill="var(--wood-light)"/><path d="M0 ${bottom+44} H390 V${bottom+55} H0Z" fill="var(--wood-dark)"/>
    <path d="M0 832 H390 V844 H0Z" fill="var(--wall-side)"/>
    ${id === "welcome" ? `<g transform="translate(278 ${bottom-5}) scale(.65)">${mug().replace(/<svg[^>]*>|<\/svg>/g, "")}</g>` : ""}
  </svg>`;
}
document.querySelectorAll("[data-scene]").forEach(node => { node.innerHTML = room(node.dataset.scene); });
document.querySelectorAll("[data-mug]").forEach(node => { node.innerHTML = mug(); });
document.querySelectorAll("[data-book]").forEach(node => { node.innerHTML = book(); });
document.querySelectorAll("[data-calendar]").forEach(node => { node.innerHTML = calendar(); });

const names = {
  "Pumpkin and red lentil soup": "Pumpkin & lentil soup", "Mushroom and barley soup": "Mushroom & barley soup",
  "Orange, fennel and lentil salad": "Orange & lentil salad", "Cauliflower and chickpea stew": "Cauliflower stew",
  "Asparagus and egg on toast": "Asparagus & egg toast", "Pea, mint and ricotta pasta": "Pea & ricotta pasta",
  "Radish and butter bean salad": "Radish & bean salad", "Courgette and feta traybake": "Courgette & feta",
  "Green bean and potato salad": "Bean & potato salad", "Tomato and white bean salad": "Tomato & white beans",
  "Carrot and parsnip soup": "Carrot & parsnip soup", "Sprouts and chickpea traybake": "Sprouts & chickpeas",
  "Tomato, peach and bean salad": "Tomato, peach & beans", "Roast squash with garbanzos": "Roast squash & chickpeas",
  "Sweet potato and spinach rice": "Sweet potato & rice", "Spinach and white bean rice": "Spinach & bean rice",
  "Witloof and cheese gratin": "Witloof gratin", "Broad bean and mint salad": "Broad beans & mint",
  "Pan con tomate with eggs": "Tomato toast & eggs", "Lentil and pumpkin stew": "Pumpkin & lentil stew",
};
const descriptions = ["Make extra for tomorrow.", "Simple, seasonal, low effort.", "A cozy lunch or dinner."];
const cardTitles = { spring: "Spring, on your plate", summer: "Three cool dinners", autumn: "Three cozy soups", winter: "Three warm one-pots" };
const cardBodies = { spring: "A few seasonal ideas from your usual shops.", summer: "Easy dinners for the warmer days ahead.", autumn: "Pumpkin, leek and lentils, from your usual shops.", winter: "A little warmth for the colder days ahead." };
function fill(key, value) { document.querySelectorAll(`[data-k="${key}"]`).forEach(node => { node.textContent = value; }); }
function render() {
  const { time, season, region } = root.dataset;
  const place = BLOOM.regions[region];
  const content = place.seasons[season];
  fill("clock", BLOOM.clock[time]);
  fill("greeting", BLOOM.greetings[time]);
  const weather = region === "valencia" ? { spring: "Spring light", summer: "Warm and bright", autumn: "Soft autumn light", winter: "Orange season" } : { spring: "Blossom outside", summer: "A little summer sun", autumn: "Rain on the rooftops", winter: "A quiet winter sky" };
  fill("weather", `${weather[season]} in ${place.name}`);
  fill("card-title", region === "valencia" ? { spring: "Spring, on your plate", summer: "Three cool dinners", autumn: "Three cozy autumn dinners", winter: "Dinner in orange season" }[season] : cardTitles[season]);
  fill("card-body", region === "valencia" && season === "winter" ? "Oranges, fennel and cauliflower at the market." : region === "valencia" && season === "autumn" ? "Squash and lentils, from your usual shops." : cardBodies[season]);
  const sessionState = new URLSearchParams(location.hash.slice(1)).get("session");
  fill("session", sessionState === "swap" ? "Gentle walk, 10 min" : sessionState === "ready" ? "Your easy session is ready" : time === "night" ? "Tomorrow: easy run, 25 min" : "Today: easy run, 25 min");
  fill("treat", content.treat);
  document.querySelector('[data-k="meals"]').replaceChildren(...content.meals.map(([name], i) => {
    const item = document.createElement("li");
    const title = document.createElement("h3"); title.textContent = names[name] || name;
    const line = document.createElement("p"); line.textContent = descriptions[i];
    item.append(title, line); return item;
  }));
  document.querySelector('[data-k="shopping"]').replaceChildren(...Object.entries(content.list).map(([shop, items]) => {
    const group = document.createElement("section"); group.className = "shopping-group";
    const title = document.createElement("h4"); title.textContent = shop === "Mercado" ? "Market" : shop;
    const line = document.createElement("p"); line.textContent = items.map(item => item.replace("~", "")).join(", ");
    group.append(title, line); return group;
  }));
  document.querySelectorAll(".switches input").forEach(input => { input.checked = root.dataset[input.name] === input.value; });
}
render();

function hashSet(key, value) {
  const next = new URLSearchParams(location.hash.slice(1));
  value ? next.set(key, value) : next.delete(key);
  history.replaceState(null, "", `#${next}`);
}
document.querySelector(".switches").addEventListener("change", event => {
  root.dataset[event.target.name] = event.target.value;
  hashSet(event.target.name, event.target.value);
  render();
});
function navigate(name, scroll = true) {
  document.querySelectorAll(".phone.is-active").forEach(node => node.classList.remove("is-active"));
  const screen = document.getElementById(`${name}-screen`);
  if (!screen) return;
  screen.closest(".phone").classList.add("is-active");
  hashSet("view", name);
  if (scroll) {
    screen.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest", inline: "center" });
    screen.setAttribute("tabindex", "-1"); screen.focus({ preventScroll: true });
  }
}
document.querySelectorAll("[data-go]").forEach(link => link.addEventListener("click", event => { event.preventDefault(); navigate(link.dataset.go); }));
if (params.get("view")) navigate(params.get("view"), false);

// A single calm thread rises from the mug, curling once at each labelled checkpoint.
const traceSteps = [...document.querySelectorAll("[data-trace]")];
function connectSteam() {
  const section = document.querySelector(".reasoning");
  const svg = section.querySelector(".steam");
  const box = section.getBoundingClientRect();
  const scale = document.getElementById("ask-screen").getBoundingClientRect().width / 390;
  const centers = traceSteps.map(step => {
    const label = step.querySelector("summary").getBoundingClientRect();
    return (label.top - box.top + label.height / 2) / scale;
  });
  const end = 795 - 478;
  svg.style.top = "-36px"; svg.style.height = `${end+36}px`;
  svg.setAttribute("viewBox", `0 0 52 ${end+36}`);
  let path = `M26 ${end+36}`;
  for (const y of [...centers].reverse()) {
    const cy = y + 36;
    path += ` C7 ${cy+30} 18 ${cy+19} 26 ${cy+11} C51 ${cy+11} 50 ${cy-15} 31 ${cy-15} C10 ${cy-15} 13 ${cy+12} 31 ${cy+8}`;
  }
  path += " C13 23 9 8 23 1";
  svg.querySelector("path").setAttribute("d", path);
}
traceSteps.forEach(step => { step.open = step.dataset.trace === (params.get("trace") || "quotes"); });
traceSteps.forEach(step => step.addEventListener("toggle", () => {
  if (step.open) {
    traceSteps.forEach(other => { if (other !== step) other.open = false; });
    hashSet("trace", step.dataset.trace);
  } else if (traceSteps.every(other => !other.open)) hashSet("trace", "none");
  requestAnimationFrame(connectSteam);
}));
document.fonts.ready.then(connectSteam);
addEventListener("resize", connectSteam);

function setWeek(open) {
  document.getElementById("week-note").hidden = !open;
  document.getElementById("calendar-button").setAttribute("aria-expanded", String(open));
  hashSet("week", open ? "open" : "");
}
document.getElementById("calendar-button").addEventListener("click", () => setWeek(document.getElementById("week-note").hidden));
document.querySelectorAll('[data-close="week"]').forEach(button => button.addEventListener("click", () => setWeek(false)));
if (params.get("week") === "open") setWeek(true);
function setShopping(open) {
  document.getElementById("meal-note").hidden = open;
  document.getElementById("shopping-note").hidden = !open;
  const button = document.getElementById("shopping-button");
  button.innerHTML = open ? 'Back to meals <span aria-hidden="true">−</span>' : 'Shopping list <span aria-hidden="true">+</span>';
  button.setAttribute("aria-expanded", String(open));
  hashSet("food", open ? "list" : "");
}
document.getElementById("shopping-button").addEventListener("click", () => setShopping(document.getElementById("shopping-note").hidden));
if (params.get("food") === "list") setShopping(true);
function setCompose(open) {
  document.getElementById("compose").hidden = !open;
  document.getElementById("ask-screen").classList.toggle("composing", open);
  hashSet("ask", open ? "compose" : "");
}
document.getElementById("ask-another").addEventListener("click", () => { setCompose(true); document.getElementById("new-question").focus(); });
document.querySelector('[data-close="compose"]').addEventListener("click", () => setCompose(false));
document.getElementById("compose").addEventListener("submit", event => {
  event.preventDefault();
  document.querySelector(".compose [role=status]").textContent = document.getElementById("new-question").value.trim() ? "Question kept in this local preview." : "Write a question first.";
});
if (params.get("ask") === "compose") setCompose(true);
function setWelcome() {
  document.getElementById("welcome-note").hidden = true;
  document.getElementById("welcome-ready").hidden = false;
  hashSet("welcome", "ready");
}
document.getElementById("welcome-next").addEventListener("click", setWelcome);
if (params.get("welcome") === "ready") setWelcome();
const feedback = document.querySelector(".feedback");
function performAction(action) {
  if (action === "try") { navigate("food"); return; }
  if (action === "later" || action === "mute") {
    document.querySelector(".idea").hidden = true;
    feedback.textContent = action === "later" ? "Saved for another day." : "Food ideas paused. Change this whenever you like.";
    hashSet("idea", action);
  } else if (action === "swap") {
    fill("session", "Gentle walk, 10 min");
    document.querySelector('[data-action="swap"]').textContent = "Feels better";
    hashSet("session", "swap");
  } else {
    fill("session", "Your easy session is ready");
    document.querySelector('[data-action="start"]').textContent = "Ready";
    hashSet("session", "ready");
  }
}
document.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click", () => performAction(button.dataset.action)));
if (["later", "mute"].includes(params.get("idea"))) performAction(params.get("idea"));
if (["swap", "ready"].includes(params.get("session"))) performAction(params.get("session") === "ready" ? "start" : "swap");
