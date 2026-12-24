// Every past build on this computer, newest first.
import { $, el, getJSON, money, duration, word } from "/static/common.js";
import { modelPicture } from "/static/model.js";

let builds = [], only = "All";

// Each card's picture is drawn from the model itself when the card comes near the screen,
// one at a time, and kept until the page closes.
const drawn = new Map();   // build id -> picture
const cards = new Map();   // element -> build
const queue = [];
let busy = false;
const near = new IntersectionObserver((entries) => {
  for (const entry of entries) if (entry.isIntersecting) { near.unobserve(entry.target); queue.push(entry.target); }
  work();
}, { rootMargin: "300px" });

// The saved picture is a sheet of four views on black: use its front view if there is no 3D.
function savedView(box, b) { box.classList.add("saved"); box.style.backgroundImage = 'url("' + b.picture + '")'; }
function put(box, src) { box.replaceChildren(el("img", { src, alt: "" })); }

async function work() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const box = queue.shift(), b = cards.get(box);
    if (!box.isConnected) continue;
    try {
      if (!drawn.has(b.id)) drawn.set(b.id, await modelPicture("/records/" + encodeURIComponent(b.id) + "/model.ldr", 760, 640));
      put(box, drawn.get(b.id));
    } catch (_) { savedView(box, b); }
  }
  busy = false;
}

function card(b) {
  const open = "/manual?id=" + encodeURIComponent(b.id);
  const name = b.request ? word(b.request) : "Request not recorded";
  const fact = (dt, dd) => el("div", {}, el("dt", {}, dt), el("dd", {}, dd));
  const box = b.model3d ? el("a", { class: "pic mat", href: open, tabindex: "-1", "aria-hidden": "true" }) : el("div", { class: "pic mat" });
  if (drawn.has(b.id)) put(box, drawn.get(b.id));
  else if (b.model3d) { cards.set(box, b); near.observe(box); }
  else savedView(box, b);
  return el("li", { class: "card" },
    box,
    el("h2", { title: name }, name),
    el("dl", { class: "nums" }, b.model && fact("Model", b.model), fact("Cost", typeof b.cost_usd === "number" ? money(b.cost_usd) : "–"), fact("Time", typeof b.seconds === "number" ? duration(b.seconds) : "–")),
    b.review && el("p", { class: "note" }, "Review: " + b.review.passed_count + " of " + b.review.total + " checks passed"),
    b.model3d && el("div", {}, el("a", { class: "btn", href: open }, b.manual ? "Open the manual" : "See it in 3D")));
}

function draw() {
  const shown = builds.filter((b) => only === "All" || b.model === only);
  $("cards").replaceChildren(...shown.map(card));
  $("status").textContent = shown.length + (shown.length === 1 ? " build" : " builds");
}

getJSON("/api/gallery").then((data) => {
  builds = data.builds || [];
  if (!builds.length) { $("status").replaceChildren("No builds yet. ", el("a", { href: "/" }, "Start your first one.")); return; }
  const models = ["Haiku", "Sonnet", "Opus"].filter((m) => builds.some((b) => b.model === m));
  if (models.length > 1) {
    const chips = ["All", ...models].map((m) => el("button", { class: "chip", type: "button", "aria-pressed": String(m === only), onclick: () => {
      only = m;
      for (const chip of chips) chip.setAttribute("aria-pressed", String(chip.textContent === m));
      draw();
    } }, m));
    $("filters").append(...chips);
    $("filters").hidden = false;
  }
  draw();
}).catch((err) => { $("status").textContent = err.message; $("status").classList.add("bad"); });
