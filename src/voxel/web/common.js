// Small helpers every page uses. Text from the server only ever goes in as text.
export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (name === "class") node.className = value;
    else node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export async function getJSON(url, options) {
  let response;
  try { response = await fetch(url, options); } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new Error("Voxel did not answer. Is it still running in your terminal?");
  }
  let data = null;
  try { data = await response.json(); } catch (_) { /* not JSON */ }
  if (!response.ok) {
    const err = new Error((data && data.error) || "Voxel did not answer. Is it still running in your terminal?");
    err.status = response.status;
    throw err;
  }
  return data;
}

export const money = (n) => (typeof n === "number" ? "$" + n.toFixed(2) : "Not recorded");

/** 154 -> "2 min 34 s" */
export function duration(seconds) {
  if (typeof seconds !== "number") return "Not recorded";
  const s = Math.round(seconds);
  return s < 60 ? s + " s" : Math.floor(s / 60) + " min" + (s % 60 ? " " + (s % 60) + " s" : "");
}

export const word = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : "");

export const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch (_) { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* private window */ } },
};
export const JOB = "voxel.job";  // the running build's id, so a reload keeps watching it

/** "$0.03 to $0.65": the lowest and highest known value. */
export function span(values, show) {
  const known = values.filter((v) => typeof v === "number");
  if (!known.length) return "";
  const low = show(Math.min(...known)), high = show(Math.max(...known));
  return low === high ? low : low + " to " + high;
}
