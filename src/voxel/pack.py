"""One LDraw file that holds a model and every part shape it uses.

The 3D view on the website loads a model with one request instead of hundreds:
pack_model() puts the LDraw colors first, then the model, then each part file the
model needs (found in your LDraw library) as a `0 FILE` block. A part that is not
in the library is left out and its number is returned, so the page can say so.

model_steps() lists the parts each manual page adds, with plain names and colors.
Nothing here runs a build's code: it only reads .ldr and .dat text.
"""

from __future__ import annotations

import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

MAIN = "model.ldr"


def _name(raw: str) -> str:
    return raw.strip().replace("\\", "/").lower()


def _embedded(name: str) -> str:
    """The name the page's loader looks a sub-file up by: it adds the folder itself."""
    if name.startswith("s/"):
        return "parts/" + name
    if name.startswith("48/"):
        return "p/" + name
    return name


def _refs(text: str) -> list[str]:
    """File names on the type-1 lines (sub-file references)."""
    out = []
    for line in text.splitlines():
        fields = line.split(None, 14)
        if len(fields) == 15 and fields[0] == "1":
            out.append(_name(fields[14]))
    return out


def _blocks(text: str) -> tuple[str, dict[str, str]]:
    """(the main model, its own sub-models by name) of a plain or multipart file."""
    main: list[str] = []
    subs: dict[str, list[str]] = {}
    current = main
    seen = 0
    for line in text.splitlines():
        match = re.match(r"0\s+FILE\s+(.+)", line, re.I)
        if match:
            seen += 1
            if seen > 1:
                current = subs.setdefault(_name(match.group(1)), [])
            continue
        if re.match(r"0\s+NOFILE\b", line, re.I):
            continue
        current.append(line)
    return "\n".join(main), {name: "\n".join(lines) for name, lines in subs.items()}


@lru_cache(maxsize=8192)
def _read_part(ldraw: str, name: str) -> str | None:
    root = Path(ldraw).resolve()
    for folder in ("parts", "p"):
        target = (root / folder / name).resolve()
        if root in target.parents and target.is_file():
            return target.read_text(encoding="utf-8", errors="replace")
    return None


@lru_cache(maxsize=4)
def colors(ldraw: str) -> tuple[str, dict[int, str]]:
    """(the !COLOUR lines of LDConfig.ldr, color code -> plain name)."""
    path = next((p for p in Path(ldraw).glob("*") if p.name.lower() == "ldconfig.ldr"), None)
    if path is None:
        return "", {}
    lines, names = [], {}
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        match = re.match(r"0\s+!COLOUR\s+(\S+)\s+CODE\s+(\d+)", line)
        if match:
            lines.append(line)
            names[int(match.group(2))] = match.group(1).replace("_", " ")
    return "\n".join(lines), names


def pack_model(text: str, ldraw: Path | str) -> tuple[str, list[str]]:
    """(one multipart LDraw file, part numbers missing from the library)."""
    ldraw = str(ldraw)
    main, subs = _blocks(text)
    blocks = dict(subs)
    missing: list[str] = []
    todo = _refs(main) + [r for body in subs.values() for r in _refs(body)]
    while todo:
        name = todo.pop()
        if name in blocks or name in missing:
            continue
        body = _read_part(ldraw, name)
        if body is None:
            missing.append(name)
            continue
        blocks[name] = body
        todo.extend(_refs(body))
    table, _ = colors(ldraw)

    def kept(body: str) -> str:
        """The block without lines that point at a part the library does not have."""
        if not missing:
            return body
        out = []
        for line in body.splitlines():
            fields = line.split(None, 14)
            if len(fields) == 15 and fields[0] == "1" and _name(fields[14]) in missing:
                continue
            out.append(line)
        return "\n".join(out)

    out = [f"0 FILE {MAIN}", table, kept(main), "0 NOFILE"]
    for name, body in blocks.items():
        out += [f"0 FILE {_embedded(name)}", kept(body), "0 NOFILE"]
    return "\n".join(out) + "\n", sorted(missing)


def _title(ldraw: str, part: str) -> str:
    """The part's plain name. Renumbered parts say "~Moved to 6141": use the new part's name."""
    title = ""
    for _ in range(5):
        first = (_read_part(ldraw, part) or "").splitlines()[:1]
        title = " ".join(first[0][1:].split()) if first else ""
        moved = re.match(r"~Moved to (\S+)", title)
        if not moved:
            break
        part = _name(moved.group(1)) + ".dat"
    return title.lstrip("~=_")


def model_steps(text: str, ldraw: Path | str) -> list[list[dict]]:
    """For each step of the main model: [{part, name, color, count}], biggest count first."""
    ldraw = str(ldraw)
    main, subs = _blocks(text)
    _, names = colors(ldraw)

    def add(step: Counter, line: str, depth: int = 0) -> None:
        """Count a part line; a line that places a sub-model counts the sub-model's parts."""
        fields = line.split(None, 14)
        if len(fields) != 15 or fields[0] != "1":
            return
        name = _name(fields[14])
        if name in subs and depth < 20:
            for inner in subs[name].splitlines():
                add(step, inner, depth + 1)
            return
        step[(name, int(fields[1]) if fields[1].isdigit() else -1)] += 1

    steps: list[Counter] = [Counter()]
    for line in main.splitlines():
        if re.match(r"0\s+STEP\b", line, re.I):
            steps.append(Counter())
            continue
        add(steps[-1], line)
    out = []
    for step in steps:
        if not step:
            continue
        rows = []
        for (part, code), count in step.most_common():
            rows.append({"part": part, "name": _title(ldraw, part), "code": code, "color": names.get(code, ""), "count": count})
        out.append(rows)
    return out
