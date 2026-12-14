#!/usr/bin/env python3
"""Build the share copies of this prototype.

    python3 build.py

First it checks the prototype: that content.js keeps the template's fields, and that the
styling files (styles.css, app.js, index.html) match the template. Then it writes to dist/:
  <folder>-standalone.html   one file, images inlined (email, Slack, open from disk)
  <folder>-site.zip          index.html + css/js + screens/, ready for Protozoa (Root File: index.html)
"""
import base64, hashlib, json, pathlib, re, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent
DIST = ROOT / "dist"
NAME = ROOT.name
SITE_FILES = ["index.html", "styles.css", "content.js", "app.js"]
LOCKED = ["styles.css", "app.js", "index.html"]   # the shared look; prototypes only change content.js, screens/ and embeds/
LOCK = ROOT / "kit.lock"

# ---------- content.js check ----------

def read_content():
    """Parse the object literal in content.js (JS syntax: comments, bare keys, trailing commas)."""
    src = (ROOT / "content.js").read_text()
    start = src.index("{", src.index("window.PROTO"))
    out, i, n, depth = [], start, len(src), 0
    while i < n:
        c = src[i]
        if c in "\"'":                                   # string: copy as a JSON string
            q, j, buf = c, i + 1, []
            while src[j] != q:
                if src[j] == "\\":
                    buf.append(src[j:j + 2]); j += 2
                else:
                    buf.append(src[j]); j += 1
            body = "".join(buf)
            if q == "'":
                body = body.replace("\\'", "'").replace('"', '\\"')
            out.append('"' + body + '"'); i = j + 1
        elif src.startswith("//", i):
            i = src.index("\n", i)
        elif src.startswith("/*", i):
            i = src.index("*/", i) + 2
        elif c.isalpha() or c in "_$":                   # bare key or true/false/null
            j = i
            while j < n and (src[j].isalnum() or src[j] in "_$"):
                j += 1
            word = src[i:j]
            k = j
            while src[k].isspace():
                k += 1
            out.append(word if (src[k] != ":" and word in ("true", "false", "null")) else json.dumps(word))
            i = j
        else:
            if c in "{[":
                depth += 1
            elif c in "}]":
                depth -= 1
            out.append(c); i += 1
            if depth == 0:
                break
    text = re.sub(r",(\s*[}\]])", r"\1", "".join(out))  # trailing commas
    return json.loads(text)

STR, OPT = "text", "optional"
BASELINE = {"source": (OPT, STR), "sourceUrl": (OPT, STR),
            "headline": (OPT, {"value": STR, "label": STR, "viz": (OPT, "any")}),
            "stats": (OPT, [{"value": STR, "label": STR}])}
SCHEMA = {
    "meta": {"project": STR, "title": STR,
             "brief": (OPT, {"text": STR, "from": (OPT, STR), "fromUrl": (OPT, STR)}),
             "versions": [{"v": STR, "shared": STR, "round": STR, "note": STR}]},
    "devices": {"desktop": {"width": int, "height": int, "header": (OPT, int)},
                "mobile": {"width": int, "height": int, "header": (OPT, int)}},
    "bar": {"motion": (OPT, STR), "retract": (OPT, "any"), "typeSpeed": (OPT, int), "hold": (OPT, int), "interval": (OPT, int), "prompts": [STR]},
    "sheet": (OPT, {"title": (OPT, STR), "question": (OPT, STR), "answer": (OPT, STR), "placeholder": (OPT, STR),
                    "disclaimer": (OPT, STR), "stops": (OPT, {"closed": (OPT, int), "bar": (OPT, int),
                                                              "half": (OPT, int), "full": (OPT, int)})}),
    "baseline": (OPT, BASELINE),
    "concepts": [{"id": STR, "group": (OPT, STR), "name": STR, "funnel": (OPT, STR), "only": (OPT, STR),
                  "baseline": (OPT, "any"), "story": STR, "hypothesis": STR,
                  "value": (OPT, {"category": (OPT, STR), "source": (OPT, STR), "today": STR,
                                  "metric": STR, "lift": STR, "outcome": STR}),
                  "kpis": {"primary": STR, "guardrails": (OPT, [STR])},
                  "data": (OPT, [{"value": (OPT, STR), "label": STR, "source": (OPT, STR),
                                  "sourceUrl": (OPT, STR), "viz": (OPT, "any")}]),
                  "steps": [{"screen": (OPT, {"desktop": (OPT, STR), "mobile": (OPT, STR)}),
                             "embed": (OPT, {"desktop": (OPT, STR), "mobile": (OPT, STR)}),
                             "bar": (OPT, "any"), "go": (OPT, "any"), "header": (OPT, int),
                             "sheet": (OPT, STR), "scroll": (OPT, "any"), "hovers": (OPT, "any")}]}],
}

GO_TYPES = ("click", "type", "drag", "scroll", "wait")
SHEET_STOPS = ("closed", "bar", "half", "full")

def check(value, rule, path, errors):
    if isinstance(rule, tuple):
        rule = rule[1]
    if rule == "any":
        return
    if rule == STR:
        if not isinstance(value, str) or not value.strip():
            errors.append(f"{path} should be text")
    elif rule is int:
        if not isinstance(value, int):
            errors.append(f"{path} should be a number")
    elif isinstance(rule, list):
        if not isinstance(value, list) or not value:
            errors.append(f"{path} should be a list with at least one entry")
        else:
            for k, v in enumerate(value):
                check(v, rule[0], f"{path}[{k}]", errors)
    elif isinstance(rule, dict):
        if not isinstance(value, dict):
            errors.append(f"{path} should be a {{ ... }} group"); return
        for key in value:
            if key not in rule:
                errors.append(f"{path}.{key} isn't a template field (expected one of: {', '.join(rule)})")
        for key, sub in rule.items():
            if key in value:
                check(value[key], sub, f"{path}.{key}", errors)
            elif not (isinstance(sub, tuple) and sub[0] == OPT):
                errors.append(f"{path}.{key} is missing")

def check_content():
    try:
        data = read_content()
    except Exception as e:
        sys.exit(f"Couldn't read content.js ({e}). Check for a missing comma, quote or bracket near your last edit.")
    errors, warnings = [], []
    check(data, SCHEMA, "PROTO", errors)
    ids = [c.get("id") for c in data.get("concepts", []) if isinstance(c, dict)]
    for d in sorted({x for x in ids if ids.count(x) > 1}):
        errors.append(f"concept id {d!r} is used more than once")
    for c in data.get("concepts", []):
        if not isinstance(c, dict):
            continue
        b = c.get("baseline")
        if b is not None and b is not False:
            check(b, BASELINE, f"concept {c.get('id')} baseline", errors)
        if "only" in c and c["only"] not in ("desktop", "mobile"):
            errors.append(f"concept {c.get('id')}: only should be \"desktop\" or \"mobile\"")
        for k, st in enumerate(c.get("steps", []) if isinstance(c, dict) else []):
            for dev, name in (st.get("screen") or {}).items():
                if isinstance(name, str) and not (ROOT / "screens" / dev / f"{name}.jpg").exists():
                    warnings.append(f"concept {c.get('id')} step {k + 1}: screens/{dev}/{name}.jpg not found (shows an empty slate)")
            emb = st.get("embed") or {}
            if not st.get("screen") and not emb:
                errors.append(f"concept {c.get('id')} step {k + 1}: needs a screen or an embed")
            for dev, url in emb.items():
                if not isinstance(url, str) or re.match(r"https?://", url):
                    continue
                if not (ROOT / url.split("#")[0].split("?")[0]).exists():
                    errors.append(f"concept {c.get('id')} step {k + 1}: embed {url} not found (put the built prototype in embeds/<name>/)")
                else:
                    warnings.append(f"concept {c.get('id')} step {k + 1}: embeds {url}; it runs in the site zip, not the standalone file")
            if "sheet" in st and st["sheet"] not in SHEET_STOPS:
                errors.append(f"concept {c.get('id')} step {k + 1}: sheet should be closed, bar, half or full")
            go = st.get("go")
            if emb and isinstance(go, dict) and (go.get("type") == "scroll" or go.get("box")):
                warnings.append(f"concept {c.get('id')} step {k + 1}: scroll and box hotspots don't work over a live embed; "
                                "use go: {{ type: \"click\" }} without a box to let the kit find the control, or a wait")
            if emb and isinstance(go, dict) and go.get("type") == "click" and not go.get("box") and not go.get("target") \
                    and any(isinstance(u, str) and re.match(r"https?://", u) for u in emb.values()):
                warnings.append(f"concept {c.get('id')} step {k + 1}: the kit can't look inside an https:// prototype to place the cue, "
                                "so the → arrow pulses instead. Put its build in embeds/ for a cue on the control")
            if go is not None and (not isinstance(go, dict) or go.get("type") not in GO_TYPES):
                errors.append(f"concept {c.get('id')} step {k + 1}: go.type should be {', '.join(GO_TYPES[:-1])} or {GO_TYPES[-1]}")
            if isinstance(go, dict) and go.get("type") == "drag" and go.get("to") not in SHEET_STOPS:
                errors.append(f"concept {c.get('id')} step {k + 1}: a drag step needs to: closed, bar, half or full")
    return errors, warnings

# ---------- style lock ----------

def digests():
    return {f: hashlib.sha256((ROOT / f).read_bytes()).hexdigest() for f in LOCKED}

def check_lock():
    if not LOCK.exists():
        return []
    want = json.loads(LOCK.read_text())
    have = digests()
    return [f for f in LOCKED if want.get(f) != have[f]]

# ---------- build ----------

def build_standalone():
    html = (ROOT / "index.html").read_text()
    css = (ROOT / "styles.css").read_text()
    screens = {}
    for img in sorted((ROOT / "screens").glob("*/*.jpg")):
        key = f"{img.parent.name}/{img.stem}"
        screens[key] = "data:image/jpeg;base64," + base64.b64encode(img.read_bytes()).decode()
    screens_js = "window.SCREENS = {\n" + ",\n".join(f'  "{k}": "{v}"' for k, v in screens.items()) + "\n};"
    html = html.replace('<link rel="stylesheet" href="styles.css">', f"<style>\n{css}\n</style>")
    for js in ["content.js", "app.js"]:
        code = (ROOT / js).read_text()
        html = html.replace(f'<script src="{js}"></script>',
                            (f"<script>\n{screens_js}\n</script>\n" if js == "content.js" else "") + f"<script>\n{code}\n</script>")
    out = DIST / f"{NAME}-standalone.html"
    out.write_text(html)
    return out, len(screens)

def build_zip():
    out = DIST / f"{NAME}-site.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for f in SITE_FILES:
            z.write(ROOT / f, f)
        for img in sorted((ROOT / "screens").glob("*/*.jpg")):
            z.write(img, img.relative_to(ROOT).as_posix())
        for f in sorted((ROOT / "embeds").rglob("*")) if (ROOT / "embeds").exists() else []:
            if f.is_file() and f.name != ".DS_Store":
                z.write(f, f.relative_to(ROOT).as_posix())   # live prototypes go along as-is
    return out

if __name__ == "__main__":
    if "--relock" in sys.argv:
        LOCK.write_text(json.dumps(digests(), indent=2) + "\n")
        print("kit.lock updated. Only do this when changing the template itself, not a single prototype.")
        sys.exit()
    changed = check_lock()
    if changed:
        sys.exit("The template's styling files changed: " + ", ".join(changed) + ".\n"
                 "Prototypes only edit content.js, screens/ and embeds/. Restore these files from the template.\n"
                 "(Template maintainers: run  python3 build.py --relock  after an intended change.)")
    errors, warnings = check_content()
    for w in dict.fromkeys(warnings):
        print("Note:", w)
    if errors:
        print("content.js doesn't match the template:")
        for e in errors:
            print("  -", e)
        sys.exit("Fix these and run build.py again. (Leave out optional fields to hide them; don't rename fields.)")
    DIST.mkdir(exist_ok=True)
    s, n = build_standalone()
    z = build_zip()
    print(f"{s.name}  ({n} screens inlined, {s.stat().st_size/1e6:.1f} MB)")
    print(f"{z.name}  ({z.stat().st_size/1e6:.1f} MB)")
