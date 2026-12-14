/* ------------------------------------------------------------------
   content.js: the only file most prototypes need to edit. README.md walks through it,
   by hand or with an AI agent.
   Everything on the page (rail copy, flows, hotspots, data) comes from here.
   Screens live in screens/desktop/<name>.jpg and screens/mobile/<name>.jpg.
   Placeholder content below comes from "Ask AWS Ingress and Discoverability:
   Hypotheses and Test Plan" (draft v3, Dec 4, 2026). Replace it per prototype.
------------------------------------------------------------------- */
window.PROTO = {
  meta: {
    project: "Ask AWS · UX Focus Label",
    title: "Prototype Title",
    // The ask: a short summary of the ticket or stakeholder request, the problem and the job to be done.
    // from: who asked or where it came from; fromUrl links it (the ticket, doc or thread). Leave brief out to hide it.
    brief: {
      text: "Ask AWS is shown to about 52,000 visitors a week, but under 1% start a conversation. Find entry points that make it clear what Ask AWS can help with on each page, so visitors with a real question use it.",
      from: "Link to ticket or request"
    },
    // Newest first. The top entry is shown in the header.
    versions: [
      { v: "0.1", shared: "Dec 7, 2026", round: "Review round 1", note: "Base template with placeholder content." }
    ]
  },

  // Design widths the screens were exported at. Hotspot boxes use these units.
  // Mobile frames can be 390 or 480 wide: set mobile.width and height to match the frame the screens came from.
  // header: how many design px at the top of each screen stay pinned when the page scrolls
  // (the site's sticky nav). 0 turns it off. A step can override it with header: <px>.
  devices: {
    desktop: { width: 1440, height: 900, header: 125 },
    mobile:  { width: 480,  height: 896, header: 0 }
  },

  // The floating Ask AWS input. Steps that set `bar` show it live on top of the screen.
  bar: {
    // "type": each prompt types out, holds, then the next one types. "cycle": prompts fade in and out.
    // "static": first prompt only. Reduced motion always shows the first prompt, still.
    motion: "type",
    retract: true,   // scrolling down shrinks the bar to an "Ask AWS ⌘K" pill; scrolling up brings it back
    typeSpeed: 38,   // ms per character ("type")
    hold: 2000,      // ms a typed prompt stays before the next ("type")
    interval: 3200,  // ms between prompts ("cycle")
    prompts: [
      "Ask me anything…",
      "Which migration path fits a 2 TB Postgres database?",
      "Estimate the cost of moving my workloads",
      "Compare AWS Transform and the Migration Acceleration Program",
      "Show me how a company like mine migrated"
    ]
  },

  // The mobile half sheet (steps[].sheet). Stops are sheet heights in design px.
  sheet: {
    title: "Ask AWS",
    question: "What is amazon Ec2?",
    answer: "Amazon EC2 (Elastic Compute Cloud) is AWS's foundational compute service that provides secure, resizable virtual servers in the cloud. You can launch as many or as few instances as you need, configure security and networking, and manage storage — all with complete control over your computing resources.",
    placeholder: "Ask a follow-up question",
    disclaimer: "By chatting you agree to disclaimer. AI can make mistakes.",
    stops: { closed: 0, bar: 144, half: 422, full: 824 }
  },

  // The default "Current data" panel, for any concept that doesn't set its own baseline (see concepts below).
  // headline.viz draws the chart; stats are the smaller figures beside it.
  baseline: {
    source: "Ask AWS, first week live (Nov 18–24, 2026)",
    headline: { value: "0.8%", label: "of people shown Ask AWS started a conversation", viz: { type: "dots", filled: 1, of: 125 } },
    stats: [
      { value: "52,375", label: "people shown Ask AWS" },
      { value: "420",    label: "conversations" }
    ]
  },

  /* Each concept is one flow.
     id: "1", "2"… for a single concept; "1a", "1b", "1c" for versions of one concept. Versions share the number:
       they list under one "1 · group" heading, and the arrows show one group at a time ("Concept 1b" under the frame).
     group: the heading for a set of versions (e.g. "Return to chat"). Set it on the first version.
     funnel: the small label beside the concept name. Leave it out to hide it.
     baseline: this concept's own "Current data" panel, in the same shape as PROTO.baseline above
       ({ source, sourceUrl, headline: { value, label, viz }, stats: [{ value, label }] }). Leave it out to use the shared one;
       baseline: false hides the panel.
     value: the expected value, read as "Today … If this concept lifts [metric] by [lift], then [outcome]".
       category comes from the UX measurement plan (Discoverability, Trust, Usability, Ingress, Outcome success).
       Put [square brackets] around any number you don't have yet; it shows as a fill-in. Leave value out to hide it.
     data[]: { value, label, source, sourceUrl, viz }. sourceUrl links the [Source] tag (baseline takes one too). The chart is picked from the value:
       "6 of 6", "6 of 6 users" or "87%" → dot grid, "40% vs 23%" → two nested squares.
       Or set viz yourself: { type: "dots", filled: 7, of: 12 }, { type: "squares", a: 40, b: 23 },
       { type: "line", points: [3, 4, 4, 6, 7, 7, 9] }. viz: false shows the number only.
       Leave out value to show only the chart; leave out value and viz for a finding with no number.
     only: "mobile" (or "desktop") for an interaction that exists on one device: the frame switches to it and the other
       toggle is disabled while this concept is open.
     steps[].sheet: "closed" | "bar" | "half" | "full" shows the mobile Ask AWS half sheet at that stop (text in PROTO.sheet).
     steps[].screen: { desktop: "name", mobile: "name" }. Leave a side out and that view shows an empty slate.
     steps[].embed: { desktop: "embeds/<name>/index.html" or "https://…", mobile: … } runs a live, coded prototype
       in the frame instead of an image (see README.md, "Live coded steps"). Pair it with bar: false if it has its own input.
       Steps in a row with the same embed share one running prototype, so what the viewer did stays on screen.
       On an embed step, { type: "click" } with no box finds the next control in the prototype and puts the cue on it:
       the most prominent button or link in view, favoring ones that just appeared. Name it when the guess is wrong:
       { type: "click", text: "Get started" } (its label) or { type: "click", selector: "#start" } (a CSS selector).
       Clicking it moves on; → clicks it for the viewer. It needs the prototype in embeds/; an https:// link to another
       site can't be read, so its steps pulse the → arrow instead.
     steps[].scroll: { desktop: 780, mobile: 790 } opens the screen scrolled to that depth, easing down from where the previous
       step on the same screen left off.
     steps[].bar: true, or an object to override the bar for that step ({ prompts, label }).
     steps[].go: how the step moves on. Leave it out on the last step.
       { type: "click", target: "bar" }                       click the live input
       { type: "click", box: { desktop: [x,y,w,h], mobile: [x,y,w,h] } }   a box on the screen, in design px from the top of the page
         The click cue (a pulsing orange dot) sits on the box's top-right corner. To place it elsewhere,
         add cue: { desktop: [x, y] } (design px).
         hover: true gives the box the screen's grey hover fill under the pointer. Export screens without a hover state baked in.
     steps[].hovers: { desktop: [[x,y,w,h], …] } boxes that show the same hover fill but don't move on (the other options).
       { type: "type", target: "bar", text: "How do I keep downtime near zero when…", trigger: "downtime",
         suggestions: ["How do I keep downtime near zero during a Postgres migration?", "How do I keep downtime near zero during [X]"] }
         a typing step on the live input. A "Start typing: “<text>”" badge sits just above the bar (directive: "…"
         changes the badge wording). Viewers type; once their text contains trigger (default: the whole text), the badge clears
         and suggestions rise from behind the bar, with the trigger word in bold. Clicking a suggestion, Enter or → moves on.
         The → arrow types the text in for them first (up to the trigger), so arrow-only viewers still see the suggestions.
         speed: ms per character (45). Clicking the bar doesn't move on.
       { type: "type", box: { desktop: [x,y,w,h] }, text, trigger }   the same, into an input drawn on the screen image.
         Set the box to the input's text area (leave out the send button); it turns white while typing to cover the placeholder
         (fill: "#F5F3EF" to match another color). fontSize sets the text size in design px (15). Suggestions are live-bar only.
       { type: "drag", to: "full" }                          drag the half sheet's handle to a stop (closed, bar, half, full).
         Pair it with sheet: "half" (the stop the step opens at). A flick goes to the next stop, a slow release to the nearest;
         × or a tap on the page closes it. Reaching `to` moves on; → animates there for arrow-only viewers.
       { type: "scroll", at: 0.4 }                             scroll the screen (moves on at 40% depth, or on any scroll if the screen doesn't scroll)
       { type: "scroll", to: { desktop: 780, mobile: 790 } }   scroll down to a section (design px from the top of the page; a plain number works for both).
         Both show an orange "Scroll" badge over an orange down-arrow circle (label: "…" changes the word); with to, clicking it
         scrolls there. Pair the next step with scroll: (the same depth) and its own bar prompts to show the input reacting.
       { type: "wait", ms: 1600, note: "30 seconds later…" }  click the chip, time passes
  */
  concepts: [
    {
      id: "1a",
      group: "Concept group title",
      name: "Click indicator",
      funnel: "Optional label",
      story: "As a visitor reading about migration, I want the input to say what it can help with on this page, so I know asking is worth my time.",
      hypothesis: "Visitors start more conversations when the input names what it can help with on this page, rather than offering open-ended help.",
      value: {
        category: "Discoverability",
        today: "0.8% of people shown Ask AWS start a conversation (420 a week).",
        metric: "conversations started per user", lift: "[x]%",
        outcome: "[y] more conversations a week"
      },
      kpis: {
        primary: "Conversations started per user",
        guardrails: ["Page engagement", "Bounce rate", "Share of conversations beyond the page topic"]
      },
      data: [
        { value: "6 of 6 users", label: "found an embedded prompt unprompted and finished the task", source: "EC2 Mad Libs, n=6" }
      ],
      steps: [
        { screen: { desktop: "landing", mobile: "landing" },
          bar: { prompts: ["Ask a question about migration costs", "Which migration path fits my databases?", "What does AWS Transform automate?"] },
          go: { type: "click", target: "bar" } },
        { screen: { desktop: "promise-open" }, go: { type: "click", box: { desktop: [450, 721, 568, 30] }, hover: true },
          hovers: { desktop: [[450, 750, 568, 30], [450, 779, 568, 30]] } },
        { screen: { desktop: "promise-answer" } }
      ]
    },
    {
      id: "1b",
      name: "Prompt to type",
      funnel: "Optional label",
      story: "As a visitor landing on a product page, I want the assistant to be the page's main action and stay in reach as I scroll, so I always know where to ask.",
      hypothesis: "Visitors learn where Ask AWS lives, and use it more, when the input starts in the hero and docks to the bottom of the screen on scroll.",
      value: {
        category: "Discoverability",
        today: "0.8% of people shown Ask AWS start a conversation (420 a week).",
        metric: "first interaction per exposed visitor", lift: "[x]%",
        outcome: "[y] more first-time users a week"
      },
      kpis: {
        primary: "First interaction per exposed visitor",
        guardrails: ["Clicks on the other hero CTAs", "Scroll depth"]
      },
      data: [
        { value: "40% vs 23%", label: "noticed a centered entry point vs. one on the right", source: "VersA comparative, n=60" },
        { value: "7 of 12",    label: "called bottom-center placement unusual",             source: "Nexus Toolbar, n=12" }
      ],
      steps: [
        { screen: { desktop: "landing", mobile: "landing" }, bar: true,
          go: { type: "type", target: "bar", text: "How do I keep downtime near zero when…", trigger: "downtime",
                suggestions: ["How do I keep downtime near zero during a Postgres migration?", "How do I keep downtime near zero during [X]"] } },
        { screen: { desktop: "rich-reply" } }
      ]
    },
    {
      id: "1c",
      name: "Drag handlebar, mobile-only",
      funnel: "Mobile only",
      only: "mobile",
      baseline: {
        source: "Ask AWS mobile, first week live (Nov 18–24, 2026)",
        headline: { value: "[x]%", label: "of mobile conversations ended after the first reply" },
        stats: [
          { value: "[x]",  label: "mobile conversations" },
          { value: "[x]s", label: "median time the sheet stayed open" }
        ]
      },
      story: "As a visitor on my phone, I want to pull the chat up when I'm reading and push it down when I'm browsing, so it never blocks the page I came for.",
      hypothesis: "Mobile visitors keep conversations going longer when the chat is a half sheet they can drag between bar, half and full, rather than a full-screen takeover.",
      value: {
        category: "Usability",
        today: "[x]% of mobile conversations end after the first reply.",
        metric: "follow-up questions per mobile conversation", lift: "[x]%",
        outcome: "[y] more follow-ups a week"
      },
      kpis: {
        primary: "Follow-up questions per mobile conversation",
        guardrails: ["Sheet closes in the first 5 seconds", "Page scroll depth"]
      },
      steps: [
        { screen: { mobile: "landing" }, sheet: "half", go: { type: "drag", to: "full" } },
        { screen: { mobile: "landing" }, sheet: "full", go: { type: "drag", to: "bar" } },
        { screen: { mobile: "landing" }, sheet: "bar" }
      ]
    },
    {
      id: "1d",
      name: "Prompt to scroll",
      funnel: "Optional label",
      baseline: {
        source: "Ask AWS, first week live (Nov 18–24, 2026)",
        headline: { value: "[x]%", label: "of conversations started below the hero" },
        stats: [
          { value: "[x]%", label: "of visitors scrolled to the solutions" },
          { value: "[x]",  label: "conversations started there" }
        ]
      },
      story: "As a visitor scrolling into the solutions, I want the input to offer questions about what I'm looking at, so I can ask about it without working out what to type.",
      hypothesis: "Visitors start more conversations when the input's sample prompts follow the section in view, rather than staying general for the whole page.",
      value: {
        category: "Discoverability",
        today: "0.8% of people shown Ask AWS start a conversation (420 a week).",
        metric: "conversations started below the hero", lift: "[x]%",
        outcome: "[y] more conversations a week"
      },
      kpis: {
        primary: "Conversations started below the hero",
        guardrails: ["Scroll depth", "Clicks on the solution cards"]
      },
      steps: [
        { screen: { desktop: "landing", mobile: "landing" }, bar: true,
          go: { type: "scroll", to: { desktop: 780 } } },
        { screen: { desktop: "landing", mobile: "landing" }, scroll: { desktop: 780 },
          bar: { prompts: ["Which of these solutions fits my migration?", "What does AWS Transform automate?", "Am I eligible for the Migration Acceleration Program?", "What does a licensing assessment save me?"] } }
      ]
    },
    {
      id: "2a",
      group: "Concept group title",
      name: "Variation title",
      funnel: "Optional label",
      story: "As a visitor scanning the page, I want to recognize the bar as an AI assistant, not site search, so I ask it a real question.",
      hypothesis: "Visitors recognize the input as an AI assistant, separate from site search, when it follows the familiar AI mode pattern: a standalone input with an AI label.",
      value: {
        category: "Discoverability",
        today: "0.8% of people shown Ask AWS start a conversation (420 a week).",
        metric: "engagement with the input bar", lift: "[x]%",
        outcome: "[y] more conversations a week"
      },
      kpis: {
        primary: "User engagement with input bar",
        guardrails: ["Accidental opens", "Dismissals within 3 seconds", "Site search usage"]
      },
      data: [
        { label: "The prompt field and a sample query carried AI recognition; expressive styling did not.", source: "S3 widget study, n=8" }
      ],
      steps: [
        { screen: { desktop: "landing", mobile: "landing" }, bar: true, go: { type: "click", target: "bar" } },
        { screen: { desktop: "panel-docked" } }
      ]
    },
    {
      id: "2b",
      name: "Variation title",
      funnel: "Optional label",
      story: "[As a …, I want …, so …]",
      hypothesis: "[What the team believes this version will change, and why]",
      kpis: { primary: "[Primary KPI]" },
      steps: [
        { screen: { desktop: "landing", mobile: "landing" }, bar: true, go: { type: "click", target: "bar" } },
        { screen: { desktop: "panel-docked" } }
      ]
    },
    {
      id: "3a",
      group: "Concept group title",
      name: "Variation title",
      funnel: "Optional label",
      story: "As a visitor whose question needs a detailed answer, I want the conversation to open into a larger panel when the reply needs room, so I can keep going without hunting for the expand control.",
      hypothesis: "Visitors continue the conversation more often when the side panel opens because a reply needs the room than when they have to expand it themselves.",
      value: {
        category: "Usability",
        today: "[x]% of conversations continue past the first reply.",
        metric: "continued conversation after the panel expands", lift: "[x]%",
        outcome: "[y] more multi-turn conversations a week"
      },
      kpis: {
        primary: "Panel expansion followed by continued conversation",
        guardrails: ["Early dismissal", "Content disruption"]
      },
      data: [
        { label: "Panel expansions followed by a second turn, per day", source: "Placeholder trend: replace with dashboard data", viz: { type: "line", points: [2, 3.4, 3.5, 4.6, 5.6, 6.1, 6.3, 8.4, 9.8] } },
        { label: "Complexity, not turn count, should trigger the move to a larger view; a right-hand sidebar was expected.", source: "VersA Study 1, n=9" }
      ],
      steps: [
        { screen: { desktop: "hero-input" }, go: { type: "scroll", at: 0.3 } },
        { screen: { desktop: "landing", mobile: "landing" }, bar: true }
      ]
    },
    {
      id: "3b",
      name: "Variation title",
      funnel: "Optional label",
      story: "[As a …, I want …, so …]",
      hypothesis: "[What the team believes this version will change, and why]",
      kpis: { primary: "[Primary KPI]" },
      steps: [
        { screen: { desktop: "landing", mobile: "landing" }, bar: true, go: { type: "click", target: "bar" } },
        { screen: { desktop: "rich-reply" } }
      ]
    },
    {
      id: "4a",
      group: "Concept group title",
      name: "Variation title",
      funnel: "Optional label",
      story: "As a visitor ready to talk to sales, I want to share my details as part of the conversation, so it doesn't feel like starting over on a long form.",
      hypothesis: "Visitors who start the Sales Contact form from a chat complete it more often when it continues as a short conversation, with email asked for after they get value.",
      value: {
        category: "Outcome success",
        today: "[x]% of visitors who start the Sales Contact form from chat finish it.",
        metric: "form completion", lift: "[x]%",
        outcome: "[y] more completed forms a month"
      },
      kpis: {
        primary: "Form completion and MQLs",
        guardrails: ["Lead quality", "Drop-off at each step"]
      },
      data: [
        { value: "87%", label: "named mandatory fields as a barrier", source: "Forms Optimization, n=30" }
      ],
      steps: [
        { screen: { desktop: "landing", mobile: "landing" }, bar: true, go: { type: "click", target: "bar" } },
        { screen: { desktop: "panel-docked" }, go: { type: "click", box: { desktop: [1199, 676, 217, 45] } } },
        { screen: { desktop: "form-in-chat" } }
      ]
    },
    {
      id: "4b",
      name: "Variation title",
      funnel: "Optional label",
      story: "[As a …, I want …, so …]",
      hypothesis: "[What the team believes this version will change, and why]",
      kpis: { primary: "[Primary KPI]" },
      steps: [
        { screen: { desktop: "landing", mobile: "landing" }, bar: true, go: { type: "click", target: "bar" } },
        { screen: { desktop: "panel-docked" }, go: { type: "click", box: { desktop: [1199, 676, 217, 45] } } },
        { screen: { desktop: "form-in-chat" } }
      ]
    }
  ]
};
