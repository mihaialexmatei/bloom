// Fit check for the round-2 boards. Open a board with "check" in the hash (for example
// index.html#check or #time=night&check) and a report replaces the page title and fills #fit-report.
// Every phone screen is an element with data-screen; its content must fit without scrolling,
// and no text may be cut off sideways.
(() => {
  if (!location.hash.includes("check")) return;

  const problems = [];
  const label = (el) => {
    const text = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
    return `<${el.tagName.toLowerCase()}${el.className ? "." + String(el.className).split(" ")[0] : ""}> "${text}"`;
  };

  const run = () => {
    for (const screen of document.querySelectorAll("[data-screen]")) {
      const name = screen.dataset.screen;
      if (screen.scrollHeight > screen.clientHeight + 1) {
        problems.push(`${name}: content is ${screen.scrollHeight - screen.clientHeight}px taller than the screen`);
      }
      const box = screen.getBoundingClientRect();
      for (const el of screen.querySelectorAll("*")) {
        if (el.closest("svg") || el.closest("[data-fit-ignore]")) continue;
        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;
        if (el.scrollWidth > el.clientWidth + 1 && style.overflowX !== "visible") {
          problems.push(`${name}: text cut off sideways in ${label(el)}`);
        }
        if (style.textOverflow === "ellipsis") problems.push(`${name}: ellipsis in ${label(el)}`);
        const r = el.getBoundingClientRect();
        if (r.width && r.height && (r.right > box.right + 1 || r.left < box.left - 1)) {
          problems.push(`${name}: ${label(el)} sticks out of the screen`);
        }
        const size = parseFloat(style.fontSize);
        if (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && size < 13) {
          problems.push(`${name}: ${size}px text in ${label(el)} (minimum 13px)`);
        }
      }
    }
    const report = problems.length ? `FIT FAIL (${problems.length})\n${problems.join("\n")}` : "FIT OK";
    document.title = report.split("\n")[0];
    const pre = document.getElementById("fit-report") || document.body.appendChild(document.createElement("pre"));
    pre.id = "fit-report";
    pre.textContent = report;
  };

  addEventListener("load", () => document.fonts.ready.then(() => setTimeout(run, 300)));
})();
