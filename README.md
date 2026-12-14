# Ask AWS Prototype Kit

A click-through prototype template for Ask AWS concepts. Viewers pick a concept in the sidebar and step through its flow inside a desktop (laptop) or mobile frame. The sidebar shows the ask, each concept's design hypothesis, user story, expected value, KPIs and data.

Most prototypes only need two things changed: **`content.js`** (all the words, flows and data) and the **`screens/`** folder (the images). You shouldn't need to touch `app.js`, `styles.css` or `index.html`.

- [How the kit is laid out](#how-the-kit-is-laid-out)
- [Update it by hand](#update-it-by-hand)
- [Update it with an AI agent](#update-it-with-an-ai-agent)
- [Reference: step types](#reference-step-types)
- [Reference: concept fields](#reference-concept-fields)
- [Preview, share and check](#preview-share-and-check)

---

## How the kit is laid out

```
index.html          page shell (don't edit)
app.js              prototype engine (don't edit)
styles.css          styling (don't edit unless you're changing the kit itself)
content.js          everything you edit: header, concepts, steps, data
screens/desktop/    1440 × 900 screen exports, .jpg
screens/mobile/     mobile screen exports, .jpg (480 × 896 in this kit)
embeds/<name>/      optional live coded prototypes shown inside the frame
build.py            checks content.js and builds the share copies into dist/
tools/capture.py    captures screens from a live page or a Figma frame
tools/import_figma.py  turns a Figma prototype link into screens and a concept
kit.lock            fingerprints of the shared files, so build.py notices if they change
dist/               the built share copies (made by build.py, not kept in git)
```

**Concepts and variations.** Each concept is one flow. Concepts that share a number are variations of one idea: `1a`, `1b`, `1c` list under a "1 · group" heading and step through together. Use `2`, `3` for a concept with only one version.

**Steps.** Each concept has `steps`. A step shows one screen and says how the viewer moves on (`go`): a click, typing, a drag, a scroll or a wait. The ← → arrows and the arrow keys always walk through every step of every concept. Steps that need typing, dragging or scrolling animate themselves into place when the viewer uses the arrows instead.

**Design pixels.** Every position in `content.js` (hotspot boxes, scroll depths, sheet heights) is in the design pixels of the exported frame: 1440 wide for desktop, and the `devices.mobile` width for mobile. Read them straight off Figma (X, Y, W, H of the layer, measured from the top-left of the frame).

---

## Update it by hand

### 1. Export the screens

1. In Figma, select each frame in the flow and export it as **JPG at 2x** (1x works, but looks soft on high-density screens).
2. Export frames **without** hover states, click highlights or callouts baked in. The kit draws those live.
3. Name them in lowercase with hyphens, e.g. `hero-input.jpg`, and drop them into `screens/desktop/` or `screens/mobile/`.
4. Desktop frames are 1440 wide. A frame taller than 900 scrolls inside the laptop.
5. For mobile, set `devices.mobile` in `content.js` to the frame size you used, e.g. `{ width: 480, height: 896 }` or `{ width: 390, height: 844 }`.

**Or capture them with `tools/capture.py`.** It saves a screen straight into `screens/` under the name you give it:

```
python3 tools/capture.py https://example.com/page --name landing
python3 tools/capture.py "https://www.figma.com/design/<file>/<name>?node-id=1-2" --name landing --device desktop
```

- **From a live page,** it takes full-page screenshots at 1440 wide for desktop and at `devices.mobile.width` (2x) for mobile. Add `--device desktop` or `--device mobile` for just one. It needs Playwright, once: `pip install playwright`, then `python3 -m playwright install chromium`. Close cookie banners first.
- **From Figma,** give one frame link per device with `--device`. It needs a Figma personal access token in the `FIGMA_TOKEN` environment variable. Set it in your own shell, and never paste it into a chat or save it in a file.

**Or import a whole Figma prototype with `tools/import_figma.py`.** Give it the prototype's link (Share prototype → Copy link) and it builds the concept for you:

```
python3 tools/import_figma.py "https://www.figma.com/proto/<file>/<name>?node-id=1-2&starting-point-node-id=1%3A2"
python3 tools/import_figma.py "<the same link>" --write --id 5 --name "Return to chat"
```

- It follows the prototype from its starting frame and exports each frame it reaches into `screens/`, 1x for desktop (frames 1440 wide) and 2x for mobile.
- Each step's click box, and so its cue, is the hotspot that leads to the next frame. The frame's other hotspots become `hovers`. "After delay" becomes a wait step. Overlays are drawn over the frame they open on (this needs Pillow: `pip install pillow`).
- Where a frame leads several ways, it follows the route through the most frames. On a tie it takes the hotspot that comes first in reading order. Smart Animate, "Scroll to", component state changes, variables and conditionals aren't reproduced.
- Without `--write` it prints the concept to paste into `content.js`. With `--write` it adds it to the end of the concept list. Either way, fill in the story, hypothesis and KPI, which it leaves as `[fill-ins]`.
- It uses the same `FIGMA_TOKEN` as `capture.py`. If the frames' width doesn't match `devices.mobile.width`, it says so. Set the width and height to match so the boxes line up.

### 2. Fill in the header

In `content.js`, under `meta`:

| Field | What it shows |
| --- | --- |
| `project` | Small label above the title (e.g. "Ask AWS · Ingress") |
| `title` | The prototype's title |
| `brief.text` | "The ask": the ticket or stakeholder request in one or two sentences |
| `brief.from`, `brief.fromUrl` | Where the ask came from, with a link |
| `versions` | Newest first. The top one shows in the header; older ones show under "History" |

Add a new entry at the top of `versions` every time you share a new round.

### 3. Write each concept

Copy an existing concept block and change it. At minimum, set:

```js
{
  id: "2a",
  group: "Return to chat",            // on the first version of a group only
  name: "Drag bar",
  funnel: "Optional label",           // small tag beside the name; leave out to hide
  hypothesis: "Visitors … when …",
  story: "As a …, I want …, so I …",
  value: { category: "Discoverability", today: "…", metric: "…", lift: "[x]%", outcome: "[y] more … a week" },
  kpis: { primary: "…", guardrails: ["…", "…"] },
  steps: [ … ]
}
```

Put `[square brackets]` around any number you don't have yet. It shows as a highlighted fill-in so nobody mistakes it for real data.

### 4. Build the steps

Each step needs a `screen` and, unless it's the last step, a `go`:

```js
steps: [
  { screen: { desktop: "landing", mobile: "landing" }, bar: true,
    go: { type: "click", target: "bar" } },
  { screen: { desktop: "promise-open" },
    go: { type: "click", box: { desktop: [450, 721, 568, 30] }, hover: true } },
  { screen: { desktop: "promise-answer" } }
]
```

- `screen` names the image without `.jpg`. Leave a device out and that view shows an empty placeholder.
- `bar: true` draws the live floating Ask AWS input over the screen. Use `bar: { prompts: [ … ] }` to give that step its own sample prompts.
- See [step types](#reference-step-types) for every kind of `go`.

**Finding a hotspot box.** In Figma, select the thing to click and copy its X, Y, W, H relative to the frame. That's `[x, y, w, h]`.

### 5. Add the data

- **Current data** comes from the shared `baseline` at the top of `content.js`. Give a concept its own panel by adding `baseline: { … }` to it in the same shape, or `baseline: false` to hide it.
- **External research validation** is the concept's `data` list. The chart is picked from the value: `"6 of 6 users"` or `"87%"` draws a dot grid, `"40% vs 23%"` draws two nested squares. Add `sourceUrl` to link the [Source] tag.

### 6. Check it

Run `python3 build.py`. It checks `content.js` for misspelled or missing fields, unknown step types and missing screens, and says what to fix. Then open the page, click through every concept with the mouse, then again with only the → arrow, on both Desktop and Mobile. See [Preview, share and check](#preview-share-and-check).

---

## Update it with an AI agent

The kit is built to be edited by an agent such as Claude: everything lives in one data file with its rules written in comments, and the screens are plain images.

### What to give the agent

1. **This folder** (or the artifact link, or the repo).
2. **The screens**, either as exported JPGs or as Figma frame links. If the agent has the Figma connector, it can read layer positions and export the frames itself.
3. **The content**: the ticket or ask, the concepts and what each one tests, the flow for each (which screen leads to which and what the viewer does), and any data you have with its sources.
4. **What's placeholder**: say which numbers you don't have yet, so they stay as `[x]` fill-ins.

### Prompt you can copy

> Update the Ask AWS Prototype Kit for a new prototype. Read `README.md` first, then edit only `content.js` and the `screens/` folder. Don't change `app.js`, `styles.css` or `index.html` unless I ask.
>
> **Header:** project "…", title "…", the ask: "…" (from: …, link: …). Add version 0.1, shared today, "Review round 1".
>
> **Screens:** export these Figma frames as 2x JPGs into `screens/desktop/` and `screens/mobile/`: [links]. Name them after what they show.
>
> **Concepts:**
> - 1a "…": hypothesis "…", story "…". Flow: [screen] → click [element] → [screen] → type "…" (trigger "…", suggestions "…", "…") → [screen].
> - 1b "…": …
>
> **Data:** current data "…" (source …). Research: "…" (source …). Use [x] for anything I haven't given you.
>
> Take hotspot boxes from the Figma layer positions. When you're done, click through every concept with the mouse and with only the → arrow, on desktop and mobile, and tell me anything that didn't fit.

### Rules for the agent

If you're an agent editing this kit:

- **Edit `content.js` and `screens/` only.** The engine (`app.js`) and styles are shared across prototypes. Change them only when the user asks for a new behavior, and keep the change generic and documented in the comment block above `concepts`.
- **Read the comment block above `concepts` in `content.js`.** It's the authoritative spec for every field and step type.
- **Use design pixels from Figma** for every box and depth. Don't guess positions from a screenshot if you can read the layer.
- **Never invent data.** Numbers and quotes come from the user or a cited source. Use `[x]` for anything missing, and keep `source` / `sourceUrl` on every figure.
- **Export screens clean**: no hover states, highlights or callouts baked in, since the kit draws them live (`hover: true`, `hovers`).
- **Mobile-only interactions** get `only: "mobile"` on the concept, so the frame switches and Desktop is disabled.
- **Keep the arrow-only path working**: every step except the last needs a `go`, and → must reach every state.
- **Importing a Figma prototype?** Use `tools/import_figma.py` rather than exporting frames one by one, then fill in the `[fill-ins]` it leaves.
- **Run `python3 build.py`** and fix anything it reports. Don't run `--relock` for a single prototype.
- **Verify before you hand back**: load `index.html` (a local server or the artifact), step through every concept with clicks and with → only, on both devices, and check the console for errors.
- **Keep content and notes in sync**: if you add a field or step type, update the comment block in `content.js` and this README.

---

## Reference: step types

Set on a step as `go: { type: … }`. Leave `go` out on a concept's last step: the → arrow then pulses to point to the next concept.

| Type | Use it for | Example |
| --- | --- | --- |
| **click** on the bar | Clicking the live input | `{ type: "click", target: "bar" }` |
| **click** on a box | Clicking something in the screen image | `{ type: "click", box: { desktop: [x, y, w, h] }, hover: true }` |
| **type** | Typing into the input, with suggestions | `{ type: "type", target: "bar", text: "How do I keep downtime near zero when…", trigger: "downtime", suggestions: ["…", "…"] }` |
| **drag** | Dragging the mobile half sheet | `{ type: "drag", to: "full" }` with `sheet: "half"` on the step |
| **scroll** | Scrolling to a section | `{ type: "scroll", to: { desktop: 780 } }` or `{ type: "scroll", at: 0.4 }` |
| **wait** | Time passing | `{ type: "wait", ms: 1600, note: "30 seconds later…" }` |

**click**
- The cue is a pulsing orange dot on the target's top-right corner. Move it with `cue: { desktop: [x, y] }`.
- `hover: true` gives the target the screen's grey hover fill under the pointer. List other options that should highlight on hover, without moving on, as `hovers: { desktop: [[x, y, w, h], …] }` on the step.

**type**
- An orange "Start typing: “…”" badge sits above the input. `directive: "…"` changes its wording.
- Once the viewer's text contains `trigger`, the badge clears and `suggestions` rise from behind the bar, with the trigger in bold. Clicking a suggestion, Enter or → moves on. Clicking the bar does not.
- With the arrows, → types the text up to the trigger, shows the suggestions, then the next → moves on.
- `box: { desktop: [x, y, w, h] }` types into an input drawn in the screen image instead (no suggestions).

**drag** (mobile)
- Add `sheet: "half"` (or `"bar"`, `"full"`, `"closed"`) to the step to show the Ask AWS half sheet at that stop. Its text and stop heights are under `sheet` at the top of `content.js`.
- A flick goes to the next stop, a slow release to the nearest. × or a tap on the page closes it. Reaching `to` moves on, and → animates there.
- Put `only: "mobile"` on the concept.

**scroll**
- Shows an orange "Scroll" badge over an orange down-arrow circle. `label: "…"` changes the word.
- `to` is a depth in design px (a number, or `{ desktop, mobile }`). Clicking the cue scrolls there. `at` is a share of the page instead (0.4 = 40% down).
- To show the input reacting to a section, follow it with a step on the same screen that has `scroll:` at the same depth and its own `bar: { prompts: [ … ] }`. The page eases down and the new prompts type out.

---

## Reference: concept fields

| Field | Required | Notes |
| --- | --- | --- |
| `id` | yes | `"1a"`, `"1b"`… for variations; `"2"` for a one-off |
| `group` | on the first variation | Heading for the group |
| `name` | yes | Variation title |
| `funnel` | no | Small tag beside the name |
| `only` | no | `"mobile"` or `"desktop"` for a one-device interaction |
| `hypothesis`, `story` | yes | Shown under the active concept in the sidebar |
| `value` | no | Expected value: `category`, `today`, `metric`, `lift`, `outcome` |
| `kpis` | yes | `primary` and `guardrails` |
| `baseline` | no | This concept's own "Current data"; `false` hides it |
| `data` | no | External research findings with sources |
| `steps` | yes | See above |

**Step fields:** `screen`, `go`, `bar`, `hovers`, `sheet`, `scroll`, `header` (sticky-header height override in design px) and `embed`.

### Live coded steps

A step can run a coded prototype in the frame instead of an image: `embed: { desktop: "embeds/<name>/index.html" }` or an `https://` link. Build it at the frame's design width (1440, or the mobile width). The kit scales it to fit. Add `bar: false` if it has its own input.

**Let the kit place the cues.** Steps in a row with the same `embed` share one running prototype, so give each click in the flow its own step with `go: { type: "click" }` and no box:

```js
steps: [
  { embed: { desktop: "embeds/signup/index.html" }, bar: false, go: { type: "click" } },
  { embed: { desktop: "embeds/signup/index.html" }, bar: false, go: { type: "click", text: "Team plan" } },
  { embed: { desktop: "embeds/signup/index.html" }, bar: false }
]
```

- The kit looks inside the prototype for the next control and puts the cue on it. It picks the most prominent button or link in view: filled buttons, words like "Continue", and controls that just appeared after the last click (a dialog's button, say) rank higher. Nav links, "Cancel" and "Close" rank lower.
- When the guess is wrong, name the control: `text: "Team plan"` matches its label, `selector: "#start"` is a CSS selector.
- Clicking the control moves on to the next step. → clicks it for the viewer, so the arrow-only path works. Opening a later step directly (a dot, a link, ←) replays the earlier clicks to get the prototype there.
- This needs the prototype's built files in `embeds/`, so the kit can read it. A link to another site can't be read: its steps pulse the → arrow instead, and the viewer clicks through the prototype on their own.

---

## Preview, share and check

- **Locally:** serve the folder (e.g. `npx serve .` or `python3 -m http.server`) and open it in a browser. Opening `index.html` directly from disk also works.
- **Build the share copies:** `python3 build.py` checks `content.js`, then writes two files to `dist/`:
  - `<folder>-standalone.html`: one file with the images inside it, to email, post in Slack or open from disk. Live coded steps (`embed`) show a note here instead of running.
  - `<folder>-site.zip`: `index.html`, the code and `screens/`, ready to upload to Protozoa (Root File: `index.html`). Live coded steps run here.
- **Changing the kit itself:** `build.py` stops if `app.js`, `styles.css` or `index.html` differ from `kit.lock`, so a single prototype can't drift from the shared look. After an intended change to those files, run `python3 build.py --relock` once and commit `kit.lock` with them.
- **As an artifact:** publish the whole folder (all files and `screens/`) to the same artifact so the link stays the same. Bump `versions` first.
- **Deep links:** the address ends in `#1b-s2` (concept 1b, step 2), so you can link straight to a step.
- **Checklist before sharing:**
  - Every concept steps through with clicks, and with only the → arrow.
  - Desktop and Mobile both look right, and mobile-only concepts lock to Mobile.
  - No baked-in hover states or highlights in the screens.
  - Every number has a source or is a `[x]` fill-in.
  - The top `versions` entry has today's date and round.
  - The sidebar's collapse button gives a larger frame for presenting.
