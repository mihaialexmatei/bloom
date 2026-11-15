// Local-only interaction study. No model calls or personal data are sent anywhere.
const root = document.documentElement;
const params = new URLSearchParams(location.hash.slice(1));
Object.assign(root.dataset, readHash({ time: "evening", season: "autumn", region: "kortrijk" }));
let sceneNumber = 0;
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const caps = value => value[0].toUpperCase() + value.slice(1);
const sourceLinks = {
  efsa: "https://www.efsa.europa.eu/en/press/news/120209",
  who: "https://www.ncbi.nlm.nih.gov/books/NBK566046/"
};
const link = (url, text) => `<a href="${url}" target="_blank" rel="noreferrer">${text}</a>`;
const smallNames = {
  "Pumpkin and red lentil soup": "Pumpkin & lentil soup", "Mushroom and barley soup": "Mushroom & barley soup",
  "Orange, fennel and lentil salad": "Orange & lentil salad", "Cauliflower and chickpea stew": "Cauliflower & chickpeas",
  "Asparagus and egg on toast": "Asparagus & egg toast", "Pea, mint and ricotta pasta": "Pea & ricotta pasta",
  "Radish and butter bean salad": "Radish & butter beans", "Courgette and feta traybake": "Courgette & feta traybake",
  "Green bean and potato salad": "Green beans & potatoes", "Tomato and white bean salad": "Tomato & white beans",
  "Carrot and parsnip soup": "Carrot & parsnip soup", "Sprouts and chickpea traybake": "Sprouts & chickpeas",
  "Tomato, peach and bean salad": "Tomato, peach & beans", "Roast squash with garbanzos": "Roast squash & chickpeas",
  "Sweet potato and spinach rice": "Sweet potato & spinach rice", "Spinach and white bean rice": "Spinach & white bean rice",
  "Witloof and cheese gratin": "Witloof & cheese gratin", "Broad bean and mint salad": "Broad beans & mint",
  "Pan con tomate with eggs": "Tomato toast & eggs", "Lentil and pumpkin stew": "Pumpkin & lentil stew"
};
const treats = {
  kortrijk: { spring: "rhubarb crumble", summer: "strawberries", autumn: "apple crumble", winter: "hot chocolate" },
  valencia: { spring: "strawberries", summer: "horchata", autumn: "persimmon", winter: "dark chocolate" }
};

function mug() {
  return `<svg viewBox="0 0 120 96" aria-hidden="true"><ellipse cx="55" cy="86" rx="52" ry="7" fill="#6d52671c"/><ellipse cx="55" cy="81" rx="48" ry="8" fill="#e4cbb5"/><path d="M87 36 H95 C120 36 120 70 95 70 H85 V60 H96 C108 60 108 46 96 46 H87Z" fill="#f8f0df"/><path d="M14 32 H91 L87 68 Q86 80 72 80 H34 Q20 80 18 68Z" fill="#f8f0df"/><path d="M19 53 Q53 60 88 53 L87 61 Q53 69 20 61Z" fill="#b9aacb"/><ellipse cx="53" cy="32" rx="39" ry="8" fill="#e1c8b0"/><ellipse cx="53" cy="32" rx="32" ry="5" fill="#97745c"/><path d="M39 21 Q28 14 39 5 M60 20 Q70 12 60 3" stroke="#fff9e9" stroke-width="3" stroke-linecap="round" fill="none"/></svg>`;
}
function littleBook() {
  return `<svg viewBox="0 0 140 90" aria-hidden="true"><path d="M6 22 Q37 8 69 27 Q101 8 134 22 L138 76 Q103 67 70 84 Q35 67 2 76Z" fill="#9686a8"/><path d="M8 17 Q38 5 69 22 Q101 5 132 17 L133 69 Q102 60 69 77 Q36 60 7 69Z" fill="#fff8e8"/><path d="M69 22 V77 L75 73 V19Z" fill="#e5dac3"/><path d="M20 32 Q37 27 54 34 M20 43 Q37 38 54 45 M20 54 Q36 49 48 56 M88 51 Q103 45 119 51 M88 61 Q102 55 119 61" stroke="#c0b4c8" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M94 26 Q106 17 115 29 Q118 40 106 42 Q93 40 94 26Z" fill="#b0bd99"/><path d="M77 18 87 14 V44 L82 39 77 46Z" fill="#b3a3c5"/></svg>`;
}
function littleCalendar() {
  return `<svg viewBox="0 0 64 80" aria-hidden="true"><rect x="3" y="10" width="58" height="66" rx="3" fill="#fffdf2"/><path d="M3 13 Q3 10 6 10 H58 Q61 10 61 13 V29 H3Z" fill="#b5a4c5"/><rect x="15" y="4" width="4" height="15" rx="2" fill="#74677e"/><rect x="46" y="4" width="4" height="15" rx="2" fill="#74677e"/><g fill="#b8adbf"><circle cx="17" cy="41" r="3"/><circle cx="32" cy="41" r="3"/><circle cx="47" cy="41" r="3"/><circle cx="17" cy="56" r="3"/><circle cx="32" cy="56" r="3"/></g><circle cx="47" cy="56" r="8" fill="#b1c2a7"/><path d="m43 56 3 3 5-6" stroke="#4b604a" stroke-width="2" fill="none"/></svg>`;
}
function plant(x, y, scale = 1) {
  return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="M0 0 Q-5-40 4-69" stroke="#819176" stroke-width="3" fill="none"/><path d="M0-29 Q-24-29-22-45 Q-4-44 0-29 M1-44 Q23-45 22-61 Q6-59 1-44 M3-57 Q-13-61-9-75 Q4-71 3-57" fill="#99ad8e"/><path d="M-20-9 H21 L16 18 Q0 24-16 18Z" fill="#b9a5c6"/><ellipse cy="-9" rx="21" ry="4" fill="#a594b1"/></g>`;
}

function outside(id, x, y, w, h, bay = false) {
  const { region, season, time } = root.dataset;
  const belgium = region === "kortrijk";
  const winter = season === "winter";
  const sunY = winter ? 185 : time === "day" ? 66 : time === "morning" ? 125 : 205;
  const sunX = time === "morning" ? 70 : 281;
  const sky = time === "night"
    ? `<path d="M280 56 A23 23 0 1 0 300 86 A25 25 0 0 1 280 56" fill="var(--sun)"/><g fill="#f4ead2">${[[45,55],[114,82],[193,42],[320,126],[71,155]].map(([a,b]) => `<circle cx="${a}" cy="${b}" r="1.6"/>`).join("")}</g>`
    : `<circle cx="${sunX}" cy="${sunY}" r="${winter ? 23 : 27}" fill="var(--sun)"/><path d="M30 109 Q22 95 37 92 Q46 73 62 88 Q79 80 85 97 Q106 96 104 109Z" fill="#f5f3e8" opacity=".6"/>`;
  const city = belgium
    ? `<g fill="var(--building)"><path d="M0 243 V207 L23 180 45 207 V243 M47 244 V192 L71 158 94 192 V244 M96 243 V202 L122 173 147 202 V243 M152 247 V213 L177 194 204 213 V247 M210 243 V164 H220 V145 H234 V164 H245 V243Z"/></g><g fill="var(--roof)"><path d="m0 207 23-34 24 34-24-22Z M45 192 71 152 99 192 71 168Z M91 203 122 167 151 203 122 183Z M205 165 227 128 249 165Z"/><path d="M14 216 H24 V235 H14Z M64 206 H74 V225 H64Z M114 211 H125 V230 H114Z"/></g><path d="M0 269 Q84 252 172 275 T360 280 V360 H0Z" fill="var(--hill)"/><path d="M0 298 Q101 272 175 303 T360 310 V360 H0Z" fill="#a9bfc0"/><path d="M0 316 Q110 292 179 319 T360 326" stroke="#dce4db" stroke-width="3" opacity=".45" fill="none"/>`
    : `<g fill="#d5bf9e"><path d="M0 258 V191 H53 V258 M60 257 V214 H127 V257 M140 251 V189 H194 V251 M194 250 V157 H210 V143 H225 V157 H242 V250Z"/></g><g fill="var(--building)"><path d="M0 191 H55 V201 H0Z M60 214 H128 V222 H60Z M140 189 H194 V198 H140Z"/></g><path d="M208 144 217 121 227 144Z" fill="#c8ad8b"/><g fill="#f8e7c7"><path d="M13 212 H23 V229 H13Z M31 212 H41 V229 H31Z M75 232 H86 V248 H75Z M101 232 H112 V248 H101Z"/></g><path d="M0 271 Q118 245 360 273 V360 H0Z" fill="var(--hill)"/><path d="M19 360 Q80 284 179 281 Q267 277 360 288 V305 Q194 278 118 312 L70 360Z" fill="#dbccb1"/><path d="M275 278 Q283 226 277 185" stroke="#9b8d73" stroke-width="8" fill="none"/><g fill="#89a18b"><path d="M278 187 Q244 169 225 193 Q251 160 278 177 Q260 146 241 149 Q278 144 282 178 Q301 147 326 160 Q304 161 286 185 Q324 174 337 201 Q307 188 286 192Z"/></g>`;
  let tree = `<path d="M302 315 299 232 M300 274 279 246 M300 261 320 239" stroke="var(--outside-ink)" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  if (!winter || !belgium) {
    tree += `<g fill="var(--leaf)"><circle cx="298" cy="229" r="39"/><circle cx="272" cy="246" r="25"/><circle cx="327" cy="243" r="26"/></g>`;
    if (season === "spring") tree += `<g fill="#f7d8e2"><circle cx="280" cy="228" r="5"/><circle cx="309" cy="214" r="5"/><circle cx="326" cy="246" r="5"/></g>`;
    if (season === "autumn") tree += `<g fill="#b48762"><ellipse cx="289" cy="222" rx="4" ry="7"/><ellipse cx="318" cy="240" rx="4" ry="7"/></g><path d="M253 323 Q265 310 273 320 Q263 329 253 323Z" fill="var(--leaf)"/>`;
    if (winter) tree += `<g fill="#e3b471"><circle cx="280" cy="235" r="6"/><circle cx="309" cy="218" r="6"/><circle cx="322" cy="251" r="6"/></g>`;
  } else {
    tree += `<path d="M280 246 267 227 M299 244 290 213 M302 238 313 211 M320 239 335 225" stroke="var(--outside-ink)" stroke-width="3" fill="none"/><path d="M272 242 279 246 M312 216 309 222" stroke="#fff9ef" stroke-width="5" stroke-linecap="round"/>`;
  }
  let seasonDetail = "";
  if (season === "summer") seasonDetail = `<path d="M78 170 Q84 163 90 170 Q96 163 102 170" fill="none" stroke="var(--outside-ink)" stroke-width="2"/><path d="M247 334 V315" stroke="#879776" stroke-width="3"/><g fill="#fff2cc"><circle cx="247" cy="308" r="8"/><circle cx="240" cy="316" r="8"/><circle cx="254" cy="316" r="8"/></g><circle cx="247" cy="314" r="5" fill="#d8b16f"/>`;
  if (season === "spring") seasonDetail = `<g fill="#f4d0df"><path d="M233 337 V326 Q218 312 233 316 Q248 312 236 326 V337Z"/><path d="M250 342 V331 Q235 317 250 321 Q265 317 253 331 V342Z"/></g>`;
  if (season === "autumn") seasonDetail = `<path d="M233 335 V324 H240 V335Z" fill="#f3e4ce"/><path d="M220 324 Q235 300 251 324Z" fill="#b89a8d"/>`;
  const weather = belgium && (season === "autumn" || season === "spring")
    ? `<g stroke="#f2f3ef" stroke-width="1.8" opacity=".65">${[[28,46],[124,29],[192,118],[323,69],[55,200],[225,183],[160,263],[342,285]].map(([a,b])=>`<path d="M${a} ${b} l-6 16"/>`).join("")}</g>`
    : belgium && winter ? `<g fill="#fffaf2">${[[28,46],[124,29],[192,118],[323,69],[55,200],[225,183],[160,263]].map(([a,b])=>`<circle cx="${a}" cy="${b}" r="2.5"/>`).join("")}</g>` : "";
  const frame = bay
    ? `<path d="M-14-7 0 9 V${h} L-14 ${h+14}Z M${w+20}-7 ${w} 9 V${h} L${w+20} ${h+14}Z" fill="var(--wood-dark)"/><path d="M-14-7 H${w+20} L${w} 9 H0Z" fill="var(--wood-light)"/>`
    : "";
  return `<g transform="translate(${x} ${y})"><defs><clipPath id="window-${id}"><rect width="${w}" height="${h}" rx="4"/></clipPath><linearGradient id="sky-${id}" x2="0" y2="1"><stop stop-color="var(--sky)"/><stop offset="1" stop-color="var(--sky-low)"/></linearGradient></defs><rect x="-7" y="-7" width="${w+14}" height="${h+14}" rx="7" fill="var(--wood)"/>${frame}<g clip-path="url(#window-${id})"><rect width="${w}" height="${h}" fill="url(#sky-${id})"/><g transform="scale(${w/360} ${h/360})">${sky}${city}${tree}${seasonDetail}${weather}</g></g><path d="M${w*.34} 0 V${h} M${w*.68} 0 V${h}" stroke="var(--wood)" stroke-width="5"/><rect y="${h*.34}" width="${w}" height="5" fill="var(--wood)"/><path d="M-15 ${h} H${w+20} V${h+14} H-15Z" fill="var(--wood-light)"/><path d="M-15 ${h+14} H${w+20} V${h+20} H-15Z" fill="var(--wood-dark)"/></g>`;
}

function scenery(view) {
  const id = ++sceneNumber;
  let art = `<rect width="390" height="844" fill="var(--wall)"/><path d="M366 0 H390 V844 H366Z" fill="var(--wall-side)"/><path d="M0 543 H390 V844 H0Z" fill="var(--floor)"/>`;
  if (view === "home") {
    art += outside(id, 26, 145, 274, 322, true);
    art += `<path d="M16 491 Q17 480 32 480 H304 Q315 480 315 491 V542 H16Z" fill="var(--wood)"/><rect x="13" y="477" width="305" height="25" rx="8" fill="var(--seat)"/><path d="M27 531 V555 H38 L43 531 M289 531 295 555 H306 V531" fill="var(--wood-dark)"/><rect x="172" y="450" width="69" height="38" rx="10" transform="rotate(-8 205 468)" fill="var(--cushion)"/><path d="M139 480 Q157 477 181 484 L176 535 Q157 541 138 534Z" fill="#e8dfc5"/><path d="M148 484 147 531 M159 484 157 534 M171 485 168 532" stroke="var(--seat)" stroke-width="3"/><path d="M229 528 H390 V546 H229Z" fill="var(--wood-light)"/><path d="M244 546 V569 M373 546 V569" stroke="var(--wood-dark)" stroke-width="9"/><ellipse cx="186" cy="775" rx="180" ry="55" fill="#c3b8b6" opacity=".7"/><path d="M0 578 H390" stroke="var(--wood-dark)" opacity=".2"/>`;
    art += plant(350, 455, .68);
  } else if (view === "food") {
    art += outside(id, 22, 108, 346, 275);
    art += `<rect y="400" width="390" height="444" fill="var(--wood-light)"/><path d="M0 412 H390" stroke="var(--wood-dark)" opacity=".3"/><path d="M0 401 Q18 389 45 408 Q225 378 372 406 L381 810 Q222 792 46 820 Q17 804 0 811Z" fill="#9b8cae"/><path d="M0 394 Q22 386 46 401 Q217 373 365 399 L370 798 Q223 782 46 811 Q18 798 0 803Z" fill="#fffdf2"/><path d="M45 401 Q35 603 46 811 L55 807 Q48 603 55 400Z" fill="#e2d9c7"/><path d="M304 396 321 395 V431 L313 423 304 432Z" fill="#b6a5c9"/>`;
  } else if (view === "ask") {
    art += outside(id, 18, 106, 354, 626);
    art += `<path d="M0 752 Q180 732 390 754 V844 H0Z" fill="var(--seat)"/><path d="M0 785 Q194 765 390 788 V844 H0Z" fill="var(--wood)"/><path d="M16 810 H151" stroke="var(--wood-light)" stroke-width="6" stroke-linecap="round"/>`;
  } else if (view === "week") {
    art += outside(id, 22, 108, 346, 625);
    art += `<path d="M0 772 H390 V844 H0Z" fill="var(--wood-light)"/>`;
  } else {
    art += outside(id, 22, 144, 346, 322);
    art += `<path d="M0 0 H10 V844 H0Z" fill="var(--wood-dark)"/><path d="M13 507 H377 V522 H13Z" fill="var(--wood-light)"/><path d="M18 522 H372 V531 H18Z" fill="var(--wood-dark)"/>${plant(335, 490, .58)}`;
  }
  return `<svg class="scenery" viewBox="0 0 390 844" aria-hidden="true">${art}</svg>`;
}

function status() {
  return `<div class="status"><span>${BLOOM.clock[root.dataset.time]}</span><span>Bloom</span><i class="battery" aria-hidden="true"></i></div>`;
}
const back = () => `<button class="back" data-go="home" type="button">‹ Room</button>`;
const primary = (text, action, extra = "") => `<button class="primary ${extra}" type="button" data-action="${action}">${text}</button>`;

function homeContent() {
  const { time, season, region } = root.dataset;
  const titles = {
    spring: region === "kortrijk" ? "Asparagus is in. Dinner is easy." : "Artichokes are in. Dinner is easy.",
    summer: "Warm days, three easy dinners",
    autumn: region === "kortrijk" ? "Rainy week, three cozy soups" : "Squash season, three cozy dinners",
    winter: region === "kortrijk" ? "Cold week, three warm dinners" : "Orange season, three bright dinners"
  };
  const bodies = {
    spring: "From your usual shops.", summer: "Less cooking, more outside.",
    autumn: "From your usual shops.", winter: "Seasonal, easy on your budget."
  };
  return `<header class="greeting"><h2>${BLOOM.greetings[time]}</h2><p class="meta">${caps(season)} in ${BLOOM.regions[region].name}</p></header>
    <nav aria-label="Objects in your room">
      <button class="object mug-object" type="button" data-go="ask">${mug()}<span>Ask</span></button>
      <button class="object book-object" type="button" data-go="food">${littleBook()}<span>Food</span></button>
      <button class="object calendar-object" type="button" data-go="week">${littleCalendar()}<span>Week</span></button>
    </nav>
    <article class="idea paper"><i class="pin" aria-hidden="true"></i><h3>${titles[season]}</h3><p>${bodies[season]}</p><div class="actions">${primary("Try it", "try")}<button class="text-button" type="button" data-action="later">Later</button><button class="text-button" type="button" data-action="mute">Not this kind</button></div></article>
    <section class="session" aria-label="Today's session"><p class="session-title">${time === "night" ? "Tomorrow" : "Today"}: easy run, 25 min</p><div class="actions"><button class="secondary" type="button" data-action="start">Start</button><button class="text-button" type="button" data-action="swap">Not feeling it</button></div></section>
    <p class="feedback paper" role="status" aria-live="polite" hidden></p>`;
}

function askContent() {
  const trace = params.get("trace") || "quotes";
  const steps = [
    ["question", "Read: daily protein", "<p>Find an adult protein reference.</p><p>Check whether it covers lifting.</p>"],
    ["profile", "Used: 62 kg, lifts 3×/week", "<p>Age 22; vegetarian.</p><p>Cycle tracking is off; excluded.</p>"],
    ["sources", "Picked: EFSA + WHO 2020", "<p>Enabled: EFSA for protein; WHO for training.</p><p>HGR + Gezond Leven: on, off-topic.</p>"],
    ["quotes", "Checked the passages", `<p>✓ ${link(sourceLinks.efsa, "EFSA [1]")} “0.83 g per kg”</p><p>✓ ${link(sourceLinks.who, "WHO 2020 [2]")} “2 or more days a week”</p>`],
    ["safety", "Checked safety & limits", "<p>No supplement doses.</p><p>General guidance, not medical advice.</p>"]
  ];
  return `${back()}<h2 class="view-title">Ask the coach</h2><p class="question paper">How much protein do I need if I lift three times a week?</p>
    <article class="answer paper" aria-label="Bloom's answer"><p>EFSA baseline at 62 kg:<br><strong>about 51 g/day.</strong> ${link(sourceLinks.efsa, "[1]")}</p><p>Not a lifting-specific target.</p></article>
    <section class="reasoning" aria-label="How Bloom decided"><h3>How Bloom decided</h3><ol class="note-trace">${steps.map(([id, title, detail], i) => `<li><details data-trace="${id}" ${id === trace ? "open" : ""}><summary><span class="step-number">${i+1}</span>${title}</summary><div class="trace-detail">${detail}</div></details><svg class="peg" viewBox="0 0 12 26" aria-hidden="true"><rect x="2" y="1" width="8" height="24" rx="2" fill="#c2a582"/><path d="M5 2 V23 M2 12 H10" stroke="#967b5c" stroke-width="1.5"/></svg></li>`).join("")}</ol></section>
    <div class="ask-mug" aria-hidden="true">${mug()}</div>${primary("Ask another", "ask", "ask-again")}
    <form class="question-form paper" hidden><label>What's on your mind?<textarea rows="2" aria-label="Your question" required></textarea></label><div class="actions"><button class="primary" type="submit">Keep question</button><button class="text-button" type="button" data-action="cancel-ask">Close</button></div><p class="meta" role="status"></p></form>`;
}

function foodContent(showList = false) {
  const { region, season } = root.dataset;
  const content = BLOOM.regions[region].seasons[season];
  return `${back()}<section class="book-content" aria-label="Your open recipe book">
    <h2>${showList ? "Your shopping list" : "This week's food"}</h2><p class="meta">${showList ? "Eight things, your usual shops" : `${caps(season)} in ${BLOOM.regions[region].name}<br>Vegetarian, €€ budget`}</p>
    ${showList ? `<div class="shopping-groups">${Object.entries(content.list).map(([shop, items]) => `<section><h3>${shop === "Mercado" ? "Market" : shop}</h3><p>${items.map(item => item.replace("~", "")).join(", ")}</p></section>`).join("")}</div>` : `<ol class="meals">${content.meals.map(([name], i) => `<li><h3>${smallNames[name] || name}</h3><p>${["Make extra for tomorrow.", "Simple, seasonal, low effort.", "A cozy lunch or dinner."][i]}</p></li>`).join("")}</ol><p class="treat">Room for ${treats[region][season]} too.</p>`}
    <button class="primary shopping-button" type="button" data-action="shopping" aria-expanded="${showList}"><span>${showList ? "Back to meals" : "Shopping list"}</span><span aria-hidden="true">${showList ? "−" : "+"}</span></button></section>`;
}
function welcomeContent(next = false) {
  return `<button class="skip" type="button" data-go="home">Skip for now</button><article class="welcome-note paper"><i class="pin" aria-hidden="true"></i>${next
    ? `<h2>What do you enjoy?</h2><p>Add your tastes when you're ready.</p>${primary("Take a look around", "enter")}`
    : `<h2>Hi Ada.<br>Come on in.</h2><ul class="promises"><li>Official guidelines, no named diets.</li><li>Room for cake and fries.</li><li>Your pace. Always.</li></ul>${primary("Sounds good", "welcome")}`}</article>`;
}
function weekContent() {
  return `${back()}<h2 class="view-title">Your wall calendar</h2><section class="week-calendar" aria-label="Your week"><h3 class="calendar-top">A little space this week</h3><p>Three lifting days, with rest between.</p><ul class="week-days"><li><b>Mon</b><span>Lift, 40 min</span></li><li><b>Tue</b><span>Rest or a walk</span></li><li><b>Wed</b><span>Lift, 40 min</span></li><li><b>Thu</b><span>Rest</span></li><li><b>Fri</b><span>Lift, 40 min</span></li><li><b>Sat</b><span>Easy run, 25 min</span></li><li><b>Sun</b><span>Room to rest</span></li></ul>${primary("Back to the room", "enter")}</section>`;
}
function paint(screen, view, options = {}) {
  screen.dataset.view = view;
  screen.dataset.foodList = String(Boolean(options.list));
  const content = view === "home" ? homeContent() : view === "ask" ? askContent() : view === "food" ? foodContent(options.list) : view === "week" ? weekContent() : welcomeContent(options.next);
  screen.innerHTML = `<div class="interior">${scenery(view)}${status()}${content}</div>`;
  screen.querySelectorAll("details").forEach(details => details.addEventListener("toggle", () => {
    if (!details.open) return;
    screen.querySelectorAll("details").forEach(other => { if (other !== details) other.open = false; });
    setHash("trace", details.dataset.trace);
  }));
}
function setHash(key, value) {
  params.set(key, value);
  history.replaceState(null, "", `#${params}`);
}
async function moveTo(screen, view, target) {
  if (screen.dataset.moving === "true") return;
  screen.dataset.moving = "true";
  const interior = screen.querySelector(".interior");
  if (!reducedMotion()) {
    const scale = screen.getBoundingClientRect().width / 390;
    const box = screen.getBoundingClientRect();
    const object = target.getBoundingClientRect();
    interior.style.transformOrigin = `${(object.x-box.x+object.width/2)/scale}px ${(object.y-box.y+object.height/2)/scale}px`;
    await interior.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.7)", opacity: .25 }], { duration: 220, easing: "ease-in", fill: "forwards" }).finished;
  }
  paint(screen, view);
  if (!reducedMotion()) screen.querySelector(".interior").classList.add("arriving");
  if (screen.dataset.screen === "today") setHash("object", view);
  screen.dataset.moving = "false";
  screen.setAttribute("tabindex", "-1");
  screen.focus({ preventScroll: true });
}

document.querySelectorAll(".screen").forEach(screen => {
  let view = screen.dataset.view;
  if (screen.dataset.screen === "today") {
    if (["ask", "food", "week"].includes(params.get("object"))) view = params.get("object");
    if (params.get("week") === "open") view = "week";
  }
  paint(screen, view, { list: view === "food" && params.get("food") === "list" });
  screen.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.go) { moveTo(screen, button.dataset.go, button); return; }
    const action = button.dataset.action;
    if (action === "try") moveTo(screen, "food", screen.querySelector(".book-object"));
    if (action === "enter") moveTo(screen, "home", button);
    if (action === "later" || action === "mute") {
      screen.querySelector(".idea").hidden = true;
      const feedback = screen.querySelector(".feedback");
      feedback.hidden = false;
      feedback.textContent = action === "later" ? "Kept for another day." : "Food ideas paused. Your choice, always.";
    }
    if (action === "swap") {
      screen.querySelector(".session-title").textContent = "A gentle walk, 10 min";
      button.textContent = "That feels better";
    }
    if (action === "start") button.textContent = "Session ready";
    if (action === "shopping") {
      const list = screen.dataset.foodList !== "true";
      setHash("food", list ? "list" : "meals");
      paint(screen, "food", { list });
    }
    if (action === "welcome") paint(screen, "welcome", { next: true });
    if (action === "ask" || action === "cancel-ask") {
      screen.querySelector(".question-form").hidden = action === "cancel-ask";
      if (action === "ask") screen.querySelector("textarea").focus();
    }
  });
  screen.addEventListener("submit", event => {
    event.preventDefault();
    event.target.querySelector('[role="status"]').textContent = "Kept here for this preview.";
  });
});
document.querySelector(".switches").addEventListener("change", event => {
  root.dataset[event.target.name] = event.target.value;
  setHash(event.target.name, event.target.value);
  document.querySelectorAll(".screen").forEach(screen => paint(screen, screen.dataset.view, { list: screen.dataset.foodList === "true" }));
});
document.querySelectorAll(".switches input").forEach(input => { input.checked = root.dataset[input.name] === input.value; });
