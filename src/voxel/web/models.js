// What Haiku, Sonnet and Opus each built: real runs, with their cost and time.
import { $, el, getJSON, money, duration, span } from "/static/common.js";

const minutes = (runs) => span(runs.map((r) => Math.max(1, Math.round(r.seconds / 60))), String) + " min";
function drawModel(m) {
  const picture = el("img", { alt: "" });
  const cost = el("dd"), time = el("dd"), pieces = el("dd"), what = el("p", { class: "what", "aria-live": "polite" });
  const buttons = m.runs.map((r, i) => el("button", { type: "button", "aria-label": m.name + ", run " + (i + 1) + ": " + r.line, onclick: () => show(i) },
    el("img", { src: "/static/compare/" + r.id + ".webp", alt: "", loading: "lazy" })));
  function show(i) {
    const r = m.runs[i];
    picture.src = "/static/compare/" + r.id + ".webp";
    picture.alt = m.name + "’s guitar: " + r.line;
    cost.textContent = typeof r.cost_usd === "number" ? money(r.cost_usd) : "Not recorded";
    time.textContent = duration(r.seconds);
    pieces.textContent = r.parts;
    what.replaceChildren(r.line + " ", el("span", { class: "note" }, "Asked for: “" + r.request + "”"));
    buttons.forEach((b, n) => b.setAttribute("aria-pressed", String(n === i)));
  }
  show(0);
  const plural = (n, one) => n + " " + one + (n === 1 ? "" : "s");
  return el("article", { class: "model" },
    el("div", { class: "pic mat" }, picture),
    el("h3", {}, m.name),
    el("dl", { class: "nums" }, el("div", {}, el("dt", {}, "Cost"), cost), el("div", {}, el("dt", {}, "Time"), time), el("div", {}, el("dt", {}, "Pieces"), pieces)),
    what,
    m.runs.length > 1 && el("div", { class: "runs", role: "group", "aria-label": "More " + m.name + " runs" }, ...buttons),
    el("p", { class: "sum" }, el("b", {}, m.line), " " + plural(m.tries, "try").replace("trys", "tries") + ", " + m.finished + " finished, " + m.good + " rated good" + (m.unrated ? " (" + m.unrated + " newer ones not rated yet)" : "") + ". " +
      "Finished builds cost " + span(m.runs.map((r) => r.cost_usd), money) + " and took " + minutes(m.runs) + "."));
}

getJSON("/static/compare/compare.json").then((data) => $("compare").replaceChildren(...data.models.map(drawModel)));
