# Decked

**A gym for your mind: learn, revise and test yourself on anything.**

[Open Decked](https://decked.pages.dev)

Decked does three things, in any subject ([charter](docs/CHARTER.md)):

- **Learn.** Name a concept. Decked breaks it into the ideas it depends on and teaches the ones you do not know yet.
- **Revise.** Spaced repetition brings each idea back before you are likely to forget it.
- **Test.** Take a test with no hints on lessons, system design cards and cards you wrote. Anything you miss goes back into your lessons or revision.

Status: beta.

### How it works

1. Name a concept, such as photosynthesis, Bayes' theorem or inflation.
2. Follow its path. Take a quick check to skip what you already know.
3. Learn one idea at a time: an explanation, an example, then questions.
4. Press **Continue** each day. It picks revision first, then your next lesson, and a test about once a week.
   During revision, you can write an answer and explain why before revealing
   the choices. Only the choice is scored. Compare your reasoning with the
   explanation after answering.
5. Press **Test me** whenever you want to know where you stand.

Mastering a lesson skill requires two successful spaced recalls and at least
one correct first attempt on a question for that skill. This can happen during
initial study. If you miss every new question, you can keep revising, but
mastery waits for a new question. Previously earned mastery carries over.

### What you get

- Learning goals in any subject, grouped by subject, with progress for each.
- Three complete paths that are ready to start and free: photosynthesis, Bayes' theorem and musical scales.
- Spaced repetition across everything you have learned.
- Your own cards: write a question on any topic and Decked schedules its reviews.
- Quests, XP, streaks and achievements that count work in every subject.
- **System design**, a ready-made subject: practice cards with architecture diagrams, a concept map, decision guides and experiments. It is free and needs nothing generated first. Try the [ten sample challenges](docs/marketing/challenges.md).

Writing a new learning path or lesson needs Pro. The ready-made paths, lessons already in the shared library, the system design subject and your own cards are free, up to 100 questions per UTC day.

Lessons and cards are written with AI and can contain mistakes. Report anything confusing from the lesson or card itself.

---

## Product and technical reference

Decked has two ways to learn that share one profile, streak, XP and daily
allowance:

- **Learning goals** work for any subject. See
  [Learn any concept](PRDs/learn-any-concept.md) and
  [Any-subject platform](PRDs/any-subject-platform.md).
- **System design practice** is the built-in subject. Each card presents a
  small problem with a few options, and the app targets the learner's weakest
  topics. The card, rank, world map and sandbox sections below describe it.

## Core features (v1)

**Cards:**
- Each card describes a scenario and constraint: e.g. *"A mobile app uploads
  photos to the cloud. Users see a gallery of their recent 50 photos instantly.
  The backend must process each photo into 3 sizes."*
- A few nodes are named (client, API gateway, worker, object store, database)
- The user selects from 2-4 plausible wiring options (e.g. "sync resize in the
  API process" vs "async worker queue + object store callback")
- After answering, the card shows WHY the better option wins (the trade-offs)
- Answer options are shuffled for each card view while their authored letters
  stay attached, so keyboard positions cannot reveal the answer and explanation
  references remain accurate
- Each option lists the topics needed to evaluate that approach; the card's
  Know First list aggregates the prerequisites from every option
- The world map has a Learning path view (the former Topic Map) that orders
  the drill topics by prerequisite depth and shows stars, card mastery, what to
  know first, what each topic leads to, and focused practice actions without
  locking advanced content. Each drill topic's concept page shows the same
  path links. Old `#/learning-path` links open this view
- Every screen is URL-addressable via hash routes (`#/search`, `#/concepts`,
  `#/concept/<concept>`, `#/design-decisions`, `#/stats`, ...), so any page can
  be bookmarked, shared, or deep-linked and survives refresh and back/forward
  navigation. Legacy `#/wiki` and `#/sandbox` links remain supported as Concept
  Lab aliases.

**Learning goals** ([PRD](PRDs/learn-any-concept.md)):
- Name any concept, in any subject and language. Decked breaks it into the
  concepts it depends on, down to general school knowledge, and orders them so
  nothing is taught before its prerequisites. Each concept is split into 2-6
  testable skills.
- A lesson explains one skill at a time and tests it at once, then tests every
  skill again in a recap. Missed skills come back in the same session with a
  different question. A skill passes after two correct answers in a row.
- Known material is not taught again. A quick check skips a lesson, a concept
  learned for one goal counts in the next, and software concepts already
  understood from Decked's cards count as known.
- Passed skills return for spaced revision, as a warm-up before new lessons or
  across all goals from the dashboard. A goal is mastered when every skill was
  recalled in two spaced reviews. A forgotten skill reopens its lesson. After
  that, deeper levels (up to 3) continue where the path stopped.
- `GET /api/learn/plan` and `GET /api/learn/lesson` write the content with AI
  and keep it in the shared library (`WIKI_CACHE`, `learn:v1:` keys, no
  expiry). Library content is free; writing new content needs Pro. Automatic
  checks verify structure, prerequisite order and question coverage, not
  factual accuracy.
- Every new lesson is solved a second time without its answer key, and
  questions where the two answers differ are dropped. If the solver is
  unavailable, the lesson stays pending until its answers can be checked. Learners see the
  explanation from that second solve, not the writer's. It also says what the
  most tempting wrong option gets wrong. Lessons stored before
  this check are checked when a learner next opens them, and lessons whose
  explanations predate it get new ones in the background. Both make at most one
  attempt an hour and use the AI provider even for a free learner.
- [`lesson-agent/`](lesson-agent/README.md) measures lesson quality and can write
  lessons ahead of time as pull requests. It runs in GitHub Actions, never on the
  live site, and does not publish anything yet.
- When a skill is revised, the app asks for `lesson?...&more=1`. If the lesson has
  no extra questions yet and the learner has Pro, up to three new ones per skill
  are written and solved a second time, and only confirmed ones are added. That
  is two or more provider calls, once per lesson, in the background. Everyone
  then gets them from their next revision.
- The ready-made paths live in `functions/shared/starters/` and never call the
  provider. Do not rename or reorder their concepts, objectives or questions
  after release: progress refers to them.
- Without Pro, a path shows which lessons are written, and Continue only offers
  those.
- A question such as "What is photosynthesis?" opens the path for its topic, and
  a misspelled name suggests the ready-made path it resembles.
- Reloading in the middle of a lesson goes on with it. At the daily limit the
  lesson says so and keeps every answer.
- A test ([PRD](PRDs/mind-gym.md)) asks up to 10 questions, spread over as many concepts
  as possible. A goal's test covers its learned skills. **Test me** covers
  everything: learned skills, system design cards last answered right, and cards
  the learner wrote, taking turns. Nothing is
  marked or shown until the end; leaving early marks nothing. A miss reopens the
  skill's lesson or brings the card back for revision, and a right answer counts
  as a spaced recall only when the skill or card was due. The last 30 scores are kept with the profile.
- Reviews a day or more away come due three hours early, so that someone who
  studies at the same hour each day finds them together.

**Game loop** ([PRD](PRDs/gamified-learning-loop.md)):
- The home screen leads with one **Continue** action that names what is next,
  today's three quests, XP (today, this week, total), and day streak. Continue
  picks due ideas from learning goals, then due practice cards (one session a
  day), then a test (a week after the last one, once there are 8
  learned skills or cards to ask about), then
  the next lesson of the newest goal, then system design practice. Below it,
  **Learn**, **Revise** and **Test** can each be started directly.
  A learner with nothing started is asked to pick a concept. Secondary tools
  sit in the collapsed **More** menu.
- XP comes only from recorded events: 10 × difficulty per correct answer
  (×1.5 from three in a row, ×2 from five), 2 per incorrect answer, 15 per
  correct sandbox prediction (once per situation per day), 10 × level for a
  situation's first correct clear, and 50 per completed quest. Each award has a
  stable event key, so reloads and re-renders never award twice.
- Rank is the existing five-level challenge ladder; XP never unlocks harder
  cards.
- The Concept Lab index is the world map. Each concept earns up to three
  stars: opening its explanation (★), clearing sandbox situations 1–3 with a
  correct prediction (★★), and clearing all five plus two correct drill answers
  on the topic (★★★). Stars never go down, nothing is locked, and the map
  highlights a recommended next concept.
- Three daily quests are chosen from the UTC date and profile identity, so
  they match across reloads and devices; at least one takes under three
  minutes. They only ask for what the learner studies: sandbox and map quests
  need system design activity, and the lesson quest needs a learning goal.
- **Add a concept:** the world map has an Add concept form. A name that
  matches an existing concept opens it. Otherwise the app loads the concept's
  explanation from `GET /api/wiki` (free when it is already in the server
  library, Pro when it must be generated), saves a local copy, and places the
  concept in a **My Concepts** world. Its sandbox is generated when the
  concept page opens, and one difficulty-1 starter card is requested in the
  background so the concept can be practiced. If the explanation cannot be
  loaded, nothing is added.
- **Own cards:** a learner can write a question on any subject. These cards
  have no diagram, are practiced from the home screen, and are scheduled like
  any other card. They do not change the system design rank or topic mastery.
- **Rematches:** a missed card becomes a rematch until it is answered
  correctly. The home screen's Rematch button and the session summary replay
  up to five missed cards exactly as they were shown, and they earn normal XP.
- **Boss challenges:** each world has a boss built on a reviewed sandbox model
  (for example, Social feed for Caching and URL shortener for Databases). It
  appears on the world map once half the world's concepts have ★★. A boss run
  is up to four drill cards from the world's topics with three hearts, then a
  level-4 sandbox situation. Each miss costs a heart. The first clear earns
  250 XP, and the best hearts are kept across unlimited retries.
- **Combo meter and run pips:** during a session a meter fills toward the next
  multiplier (×1.5 at three in a row, ×2 at five), and one pip per card turns
  green or red as the run goes.
- **Strikes:** a Strike crosses out one wrong option on the current card (at
  least one wrong option always stays). That card then earns half XP. A new
  profile holds one Strike; every five-answer combo and every completed daily
  quest earns another, up to three.
- **Results:** the session summary opens with a grade (S for a perfect run of
  five or more, then A at 85%, B at 70%, C at 50%), the XP counting up, the
  best combo, and the run's pips.
- **Game feel** (`js/fx.js`): XP pops from the tapped option, combo and quest
  banners, confetti for combo milestones, ★★★ concepts, boss clears and S/A
  runs, a shake on wrong answers and lost hearts, and short vibrations on
  phones that support them. Effects are decorative, never block input, and
  are skipped when the device asks for reduced motion.
- Game state lives in the synced profile under `game` (see
  `js/game.js`). Profiles that predate it get one star per practiced topic and
  10 XP per past correct answer, once.

**User profile:**
- Tracked per topic across a 29-topic catalog: API design, DNS, caching,
  queues, databases, security, load balancing, storage, messaging, rate
  limiting, observability, real-time, consensus, client-server, IP address,
  HTTP & HTTPS, reverse proxy, CDN, REST API, GraphQL, WebSockets, webhooks,
  API gateway, SQL vs NoSQL, sharding, replication, denormalization,
  consistent hashing, and blob storage
- Strength per topic: accuracy × recency-weighted
- Systematic coverage: the app knows which topics you haven't seen enough of
  and surfaces cards from those areas

**Adaptive deck:**
- Cards due for review on a spaced repetition schedule (1d, 3d, 7d, 14d)
- When picking a new card: weight by (1 - topic strength) × (coverage gap)
- Standard session: exactly 8 distinct cards drawn from the full 29-topic
  catalog; Quick Review requests 15
- Progressive difficulty ramp: never-studied topics start at difficulty 1, and
  within each session fresh cards play easy → hard (due reviews keep their
  first position), so users start with lower-difficulty problems and move up
  as mastery grows
- Five visible challenge levels — Foundations, Trade-offs, Pressure test,
  Failure modes, and Architecture judgment — make the next milestone clear.
  Fresh-card difficulty is capped at the earned level after real practice;
  scheduled reviews and retries remain available.
- Prerequisite-first ordering: within a difficulty tier, foundational topics
  are served before the topics that build on them
- Adaptive learning path (`js/learning-path.js`): every concept is known,
  learning, ready (all prerequisites understood) or later (a prerequisite is
  not understood yet). A prerequisite counts as understood once it is mastered,
  or practiced on 2+ cards at 60%+ mastery. Each auto-session introduces up to
  2 ready concepts (1 while you are below 60% recent accuracy on a concept in
  progress), then continues concepts in progress, then fills with other ready,
  known, and finally later concepts. Later concepts stay playable from the map;
  nothing is locked. The System design section of the home screen shows "Your path" with the next new
  concepts, and the card counter tags each card as new concept, review,
  refresher or retry.
- Concept-level gating: a card's Know first list (every option's
  prerequisites) is checked against the concepts you have met (understood
  topics, explanations you read, cards you answered). Auto-sessions serve cards
  that bring at most 2 unmet concepts; cards with more are held back unless
  nothing else can fill the session. The card marks unmet concepts as "New to
  you".
- Review mix: scheduled reviews come first but fill at most half a session, so
  a review backlog never stops new learning (overflow stays due). When nothing
  is due, sessions of 6+ cards add one refresher from a known concept, the
  card you are most likely to be forgetting.
- Desirable-difficulty pacing: recent answers (last 10 per topic) steer each
  topic's difficulty toward the 60-80% accuracy band
- Due reviews are ordered by predicted-recall risk (FSRS R = e^(-t/S)), not
  recency alone
- Delayed repetition: a card answered wrong returns at the end of the session
  for an immediate second chance (once per card per session)
- Session end shows a "Review your mistakes" list with the correct answer and
  explanation for every card answered wrong
- Architecture diagrams: every card carries a directed flow graph (`flows`
  with `from`/`to`/`verb`/`kind`) and each option carries a non-empty set of the
  exact wiring it implies. Cards with incomplete or invalid correct-option
  wiring are rejected from server/browser caches, custom-card fallback, saved
  profiles, and resumed sessions so they can be regenerated instead of
  reaching diagram rendering. Options without distinct wiring may inherit the
  validated correct-option graph; cards whose options collapse into one
  identical linear topology are also rejected before rendering.
  Every technology an option names (Memcached, Hazelcast, SQS) must be one of
  the card's nodes, and the one in the option's headline must be wired into
  that option's flows, so no option is drawn on another option's component
  (`functions/shared/option-components.js`). Server caches repair known
  production cards from `functions/shared/production-option-diagrams.js` and
  drop any other card that fails the check; `node
  scripts/repair-option-diagrams.mjs --write` applies the same repairs to the
  committed snapshots.
  Diagrams use Mermaid flowcharts with parallel branches, callback back-edges,
  verb-labeled edges, and theme-aware colors. Immediately after an answer,
  every option's wiring is overlaid in one top-to-bottom diagram, with the
  shared request path no option redraws shown as neutral context edges, and a
  color-coded legend and a checkmark for the correct option. If Mermaid is
  unavailable or fails to render, the app shows a reload message instead of
  generating a second diagram format.

**Data model:**
```json
{
  "card": {
    "id": "cache-003",
    "scenario": "A read-heavy API returns user profiles...",
    "nodes": ["mobile app", "API server", "PostgreSQL"],
    "options": [
      {"id": "A", "label": "Add Redis between API and PG", "prerequisiteTopics": ["caching"]},
      {"id": "B", "label": "Add CDN in front of API", "prerequisiteTopics": ["caching", "dns"]},
      {"id": "C", "label": "Add read replicas to PG", "prerequisiteTopics": ["databases"]}
    ],
    "correct": "A",
    "explanation": "Redis ... because ...",
    "topic": "caching",
    "prerequisiteTopics": ["api-design"],
    "difficulty": 3
  },
  "profile": {
    "user_id": "...",
    "topic_scores": {"caching": 0.75, "queues": 0.3, ...},
    "card_history": [
      {"card_id": "cache-003", "correct": true, "attempted_at": "..."}
    ]
  }
}
```

**Concept Wiki:**
- The full Wiki destination opens the shared Concept Lab with the Wiki
  explanation on one side and the experiment on the other; the topic side
  panel remains clickable for every concept
- Concept Lab opens with every bundled concept grouped by area (API Basics,
  Networking, Databases, Caching, Messaging & Queues, Data Processing,
  Distributed Systems, Reliability & Scaling, Storage, and Security &
  Observability); selecting one opens a child page at `#/concept/<concept>`
  with both views together
- Know First links still provide a quick inline Wiki explanation without
  interrupting the current card
- Entries are bundled with the app as `js/wiki.js` in a fixed schema
  (`topic`, `title`, `summary`, `why_it_matters`, `key_points`,
  `common_pitfalls`, `related_topics`) and shown inline on cards via the Know
  First links and a modal

**Concept Sandbox:**
- A deterministic, offline `#/sandbox` entry point opens the same Concept Lab;
  learners predict, run, and explain a node while its Wiki context stays
  visible alongside it.
- The reviewed node-model catalog includes the original Redis-like cache,
  queue + worker, and relational database, plus eighteen interview patterns:
  social feed, realtime messaging, video pipeline, geospatial dispatch, URL
  shortener, rate limiter, object storage/sync, notification fanout, search
  autocomplete, distributed key-value storage, consistent hashing, load
  balancer, API gateway, reverse proxy, CDN, WebSockets, database sharding,
  and replication. Each model declares its own controls, situations, outputs,
  and teaching assumptions in `js/sandbox.js`.
- The ten additions were prioritized by recurrence across [Hello Interview's
  guided-practice catalog](https://www.hellointerview.com/practice/system-design),
  [SWE Helper's common-question list](https://swehelper.com/blog/common-questions/),
  and [LLDCanvas's most-asked list](https://www.lldcanvas.in/blog/most-asked-system-design-questions).
  Product aliases are collapsed into reusable families; this is a
  prioritization proxy, not a claim about interview odds.
- Results show model-specific derived metrics such as cache misses and backend
  traffic, queue backlog and drops, or database connection pressure and
  replica lag. The lab is explicitly not a production benchmark or capacity
  recommendation.
- The result panel draws a model-specific, responsive simulation trace with a
  three-stage path and observed branches, so learners can see where work went
  instead of reading metrics in isolation. The pre-run state shows the same
  path as a compact preview.
- Each generated experiment names the learner problem it is testing: keep up
  with demand, protect user-visible latency, avoid pressure amplification, or
  find concentrated partition/key pressure. After a run, fixed simulator
  signals provide evidence for that question rather than only a generic status
  label.

**Generated content and quotas:**
- Cards are generated on demand with AI, cached for reuse, and supported by an
  offline seed-card fallback.
- Free users can answer up to 100 questions per UTC day from bundled and
  cached cards. Existing wiki entries and experiments remain free. Fresh AI
  generation for cards, wiki entries, and experiments requires Pro and is
  enforced by the server. Completed answers, including retries, count toward
  the question allowance stored in the learner profile; it resets at midnight UTC.
- When a learner opens a full Concept Lab for a Wiki topic without a reviewed
  node mapping, the app can generate a labeled `bounded-pressure` experiment.
  The provider supplies only escaped copy and bounded situation values; the
  browser owns the simulator, formulas, limits, and trace. Generated
  definitions are cached in `WIKI_CACHE` under `sandbox:v1:<topic>` and in
  local storage for offline replay. A failed generation leaves the Wiki and
  reviewed Sandbox catalog usable.
- Bundled concepts are prewarmed asynchronously by the protected
  `POST /api/sandbox/prewarm` maintenance endpoint and the scheduled/manual
  `sandbox-prewarm.yml` workflow. The workflow derives topics from `js/wiki.js`,
  sends one topic, waits for its result, and only then sends the next; bulk
  provider concurrency is intentionally one. A newly lazy-generated Wiki entry
  schedules the same Sandbox fill in the background.

## Concept wiki

Every option lists prerequisite topics, and the card's Know First list
aggregates them. Each concept name is a clickable wiki link that opens a wiki
side panel/modal with a concise system-design explainer (title, summary, key
points, common pitfalls, and related topics) for that concept.

- A committed snapshot of **96 wiki entries** ships in `js/wiki.js` and loads
  with the app like the card data, so the most common concepts work instantly
  and offline.
- Concepts missing from the snapshot are **lazily generated on demand** by
  `functions/api/wiki.js` (`GET /api/wiki?topic=<kebab-case-concept>`) using
  the same OpenCode Go provider and schema as the card generator. Results are
  cached in the `WIKI_CACHE` Cloudflare KV binding with a **30-day TTL**
  (2592000 s) and merged into the in-app snapshot, so each concept is
  generated at most once per cache window.
- The snapshot can be regenerated in bulk with
  `OPENCODE_API_KEY=... node scripts/generate-wiki.mjs [--limit N]`, which
  walks the topic universe derived from the card catalog, every card/option
  prerequisite, and the production card cache. Generation runs **3-at-a-time
  with one retry per topic** and every entry is validated against the wiki
  schema before it is written.
- `bash check.sh` already syntax-checks `js/wiki.js`,
  `functions/api/wiki.js`, `functions/api/sandbox.js`, and
  `scripts/generate-wiki.mjs`, and runs the Wiki and generated-Sandbox
  contract/API tests.

The wiki UI — the sidebar index and the link affordance on Know First topics
in card question headers — lives in `js/app.js`. The Concept Wiki and Sandbox
now share one Concept Lab screen: the Wiki explains the idea on the left and
the deterministic experiment tests it on the right (stacked in that order on
narrow screens). The legacy `#/wiki/<topic>` and `#/sandbox` links both open
this same surface; changing a concept keeps the visible experiment state,
while explicitly changing the node resets that node to its baseline.

The product contract and implementation verification path for the learning
ladder and sandbox live in
[`PRDs/flashcard-learning-lab-progression.md`](../PRDs/flashcard-learning-lab-progression.md)
and its [implementation plan](../PRDs/flashcard-learning-lab-progression-plan.md).

## Suggested tech stack

- **Backend:** Python (FastAPI) + PostgreSQL + SQLAlchemy
- **Frontend:** React (or plain HTML/CSS/JS PWA) — mobile-first
- **Auth:** optional / email magic link for MVP
- **Deck algorithm:** custom spaced repetition (FSRS-inspired or SM-2 variant)
  adapted for multi-option decisions rather than binary recall
- **AI generation:** cards are generated on demand, with cached results reused
  and bundled seed cards available as an offline fallback

## Design Decisions

This section records the major architecture choices behind the current
implementation. The "Suggested tech stack" above is the original seed sketch;
the decisions below describe what was actually built and why. Each entry is a
decision matrix comparing the viable options across the criteria that matter
for this product, followed by the decision made and its rationale. They are
ordered by dependency: the data-store choice drives several downstream choices,
so it comes first.

### 1. Data store — SQL vs NoSQL (key-value)

**Question.** Where should generated content, learner profiles, and cached wiki
entries live?

The app is read-heavy (a card or profile is read far more often than it is
written), writes are infrequent and user-scoped, and the payloads are
self-contained JSON blobs that are fetched by key and never joined across
records.

| Criterion | SQL (PostgreSQL) | NoSQL document (MongoDB) | NoSQL key-value (Cloudflare KV) |
| --- | --- | --- | --- |
| Read latency at the edge | Weak (origin round-trip) | Weak (origin round-trip) | Strong (edge-replicated) |
| Schema flexibility | Weak (migrations) | Good (flexible docs) | Strong (opaque JSON values) |
| Cross-record joins | Strong | Fair | Weak (not supported) |
| Write-volume fit | Overkill | Overkill | Well matched (low) |
| Operational cost / ops | High (server, backups) | High | Minimal (managed) |
| Time-to-live expiry | Needs cron/jobs | Needs TTL index | Built in |
| Offline first-load path | Needs a live API | Needs a live API | Pairs with bundled JSON |

**Decision:** NoSQL key-value (Cloudflare KV) for generated cards (`CARD_CACHE`),
learner profiles (`profile:v1:`), wiki entries (`WIKI_CACHE`), and sandbox
recipes (`sandbox:v1:`); the seed card catalog and the 96-entry wiki snapshot
ship as static JSON inside the PWA bundle.

**Rationale.** The access pattern is keyed reads of self-contained JSON blobs
with no relational queries, which is exactly KV's sweet spot. Bundling seed
content as static JSON removes the database from the critical first-load path
and keeps the app usable offline. A relational engine would add migrations,
server operations, and origin latency for features the app never uses.

### 2. Compute — serverless edge functions vs self-hosted application server

**Question.** Where does the small amount of server logic (card/wiki generation,
profile sync, sandbox prewarm) actually run?

| Criterion | Self-hosted server (FastAPI on a VPS) | Containerized service | Serverless edge (Cloudflare Pages Functions) |
| --- | --- | --- | --- |
| Global latency | Weak (one region) | Weak (one region) | Strong (edge network) |
| Ops / patching burden | High | Medium | None (managed) |
| Cost at low/idle traffic | Fixed, wasted | Fixed, wasted | Pay per request |
| Cold starts / scaling | Manual | Manual | Automatic |
| Long-running generation calls | Strong | Strong | Fair (CPU-time limits) |
| Vendor lock-in | None | Low | High |

**Decision:** Serverless edge functions on Cloudflare Pages, with the
long-running model call isolated to a single function invoked per request.

**Rationale.** The server surface is tiny — a handful of endpoints that call an
external model, validate the result, and cache it. Serverless removes patching
and scaling entirely, and edge placement puts the endpoints close to users
worldwide. The main risk, CPU-time limits, is avoided because generation is
I/O-bound (waiting on the provider), not compute-bound.

### 3. Frontend delivery — static PWA vs server-rendered vs native app

**Question.** How is the product delivered to the learner's device?

| Criterion | Server-rendered (SSR/MPA) | Static SPA + PWA | Native app (iOS/Android) |
| --- | --- | --- | --- |
| Offline / installable | Weak | Strong | Strong |
| First-load speed | Fair (server work) | Strong (CDN-cached) | Strong (installed) |
| App-store gate | None | None | Required |
| Build/CI complexity | Medium | Low | High (two platforms) |
| Reach (one codebase) | Strong | Strong | Weak (separate builds) |
| Push / device APIs | Weak | Fair (service worker) | Strong |

**Decision:** A static, installable PWA served from a CDN (Cloudflare Pages),
written in vanilla JavaScript with a service worker.

**Rationale.** The experience is one-card-at-a-time and fully client-driven
once the deck is loaded, so there is no server rendering to do. A PWA gives
native-like installability and offline use without the app-store gate or the
cost of maintaining two platform codebases.

### 4. Client framework — vanilla JavaScript vs a frontend framework

**Question.** Should the PWA be built on a framework (React/Svelte/Vue) or plain
JavaScript?

| Criterion | Vanilla JS | React/Vue/Svelte |
| --- | --- | --- |
| Dependency / bundle size | Strong (minimal) | Weak (larger) |
| Build step required | Weak (served directly) | Strong (bundler) |
| Control over SW/routing | Strong | Fair (abstracted) |
| Hiring / ecosystem familiarity | Weak | Strong |
| Long-term refactoring ergonomics | Weak | Strong |
| Suitability for this UI (a few screens) | Strong | Overkill |

**Decision:** Vanilla JavaScript with hash-based routing and a hand-rolled
service worker.

**Rationale.** The surface is a small number of screens (dashboard, card,
concept lab, stats) with modest state. Shipping plain JavaScript means the app
is served directly as static assets with no build step, keeping CI simple and
the bundle tiny, while retaining full control over the service worker and
offline caching that a PWA depends on.

### 5. Profile state — client-side vs server-side vs hybrid sync

**Question.** Where does the learner's progress live, and how does it survive
device changes?

| Criterion | Client-only (localStorage) | Server-only (DB) | Hybrid (local + sync) |
| --- | --- | --- | --- |
| Offline / instant UI | Strong | Weak | Strong |
| Cross-device continuity | Weak | Strong | Strong |
| Privacy / data ownership | Strong | Weak | Fair |
| Conflict handling | None needed | None (single source) | Needed (timestamps) |
| Resilience to server outage | Strong | Weak | Strong |

**Decision:** Hybrid — the browser's local copy is the source of truth for
immediate rendering and offline use, and changes synchronize asynchronously to
Cloudflare KV under `profile:v1:<identity>`; signed-in profiles use the verified
Supabase subject, anonymous profiles use the device id.

**Rationale.** Local-first storage gives instant, offline-capable UI, while the
KV mirror adds cross-device continuity. Because profiles are single-user, the
only conflict is "two devices edited while apart," which is resolved by the
newer-timestamp-wins rule the README already documents.

### 6. Content generation — build-time vs runtime vs hybrid

**Question.** When are cards and wiki entries produced — ahead of time, on
demand, or both?

| Criterion | Build-time only | Runtime only | Hybrid (snapshot + lazy) |
| --- | --- | --- | --- |
| First-load / offline coverage | Strong | Weak | Strong |
| Freshness / long tail | Weak (fixed catalog) | Strong | Strong |
| Model cost control | Strong (bounded) | Weak (unbounded) | Strong (quota + cache) |
| Latency for new content | Instant | Depends on generation | Instant (cached) |
| Content breadth | Weak | Strong | Strong |

**Decision:** Hybrid — a committed snapshot (seed cards and 96 wiki entries)
ships in the bundle, while unseen concepts and fresh cards are lazily generated
at runtime and cached in KV (30-day TTL for wiki, permanent pools for cards).

**Rationale.** The snapshot makes the most common content instant and offline;
lazy generation covers the long tail without pre-paying for it. Pro-only generation and cache reuse bound model cost. Free users study existing content without triggering AI provider calls.

### 7. Offline strategy — cache-first vs network-first

**Question.** When the network is slow or down, what should the PWA serve?

| Criterion | Cache-first | Network-first | Stale-while-revalidate |
| --- | --- | --- | --- |
| Perceived speed offline | Strong | Weak | Strong |
| Freshness of app shell | Weak (stale risk) | Strong | Strong |
| Freshness of generated content | Good (cached by key) | Strong | Fair |
| Complexity | Low | Low | Medium |

**Decision:** Network-first for same-origin application assets (so a deploy
reaches users promptly, keeping the last good response for offline), and
cache-first for generated content and the bundled snapshot (so cached cards,
wiki entries, and profiles render without a request).

**Rationale.** The app shell changes rarely and must update cleanly after a
deploy, so it is refreshed from the network. Content, in contrast, is immutable
by key and cached, so serving it cache-first is both fast and correct.

### 8. Authentication — managed identity vs roll-your-own

**Question.** How are users identified for synced profiles?

| Criterion | Roll-your-own auth | Managed identity (Supabase) |
| --- | --- | --- |
| OAuth flows / security review | Weak (build + audit) | Strong (handled) |
| Anonymous device-id path | Strong | Strong |
| Time to ship | Weak | Strong |
| Operational burden | High | Low |
| Cost | Low (DIY) | Freemium tier |

**Decision:** Supabase for verified signed-in identities, plus an anonymous
browser device-id path; both resolve to a stable identity key for the KV
profile namespace.

**Rationale.** Identity and OAuth are high-risk, low-differentiation work.
Delegating them to a managed provider removes the security review and redirect
handling burden while the anonymous path keeps the product usable without an
account.

### 9. Consistency model — strong vs eventual

**Question.** Must profile and cache writes be immediately consistent across
replicas?

| Criterion | Strong consistency | Eventual consistency |
| --- | --- | --- |
| Cross-device conflict freedom | Strong | Fair (LWW by timestamp) |
| Edge write latency | Weak (coordination) | Strong |
| Offline tolerance | Weak | Strong |
| Operational complexity | High | Low |

**Decision:** Eventual consistency, with last-writer-wins by timestamp for
profile fields and immutable cached keys for generated content.

**Rationale.** This is single-user, single-writer data with rare multi-device
races, so the coordination cost of strong consistency buys nothing. Timestamped
LWW handles the rare two-device race simply, and generated content is immutable
by key so a cached read is always consistent with itself.

### 10. Content storage — KV vs object storage vs relational

**Question.** Is key-value the right store for all content, or do larger or
relational artifacts need something else?

| Criterion | KV (Cloudflare KV) | Object storage (R2) | Relational (SQL) |
| --- | --- | --- | --- |
| Small JSON blobs by key | Strong | Overkill | Overkill |
| Large binaries / media | Weak (25 MB value cap) | Strong | Weak |
| Querying across records | Weak | Weak | Strong |
| Edge replication | Strong | Fair | Weak |
| Cost for this payload profile | Strong | Fair | High |

**Decision:** KV for small, keyed JSON blobs (cards, profiles, wiki entries,
sandbox recipes) and static JSON in the bundle for seed content; no object
store or relational engine is used because there are no large binaries and no
cross-record queries.

**Rationale.** Every stored artifact is small (well under KV's value-size cap)
and read by key, so KV is the cheapest, simplest store that meets the needs.
R2 and SQL would each solve a problem this app does not have.

### 11. Deployment topology — multi-region edge vs single-region origin

**Question.** Should the app be served from many edge locations or one origin
region?

| Criterion | Single-region origin | Multi-region edge (Cloudflare) |
| --- | --- | --- |
| Latency for global learners | Weak | Strong |
| Availability / failover | Fair | Strong |
| Operations / setup | Simple | Simple (managed) |
| Cost | Low | Low (static + edge) |

**Decision:** Multi-region edge via Cloudflare Pages + KV, with a global CDN for
static assets.

**Rationale.** The audience is global, and the payloads are static or
edge-replicated, so serving from the edge collapses round-trip latency with no
additional operational burden.

### 12. Repository structure — monorepo vs polyrepo

**Question.** Should this project live in its own repository or share the lab
monorepo?

| Criterion | Polyrepo (own repo) | Monorepo (lab subdirectory) |
| --- | --- | --- |
| Independent versioning/release | Strong | Fair |
| Shared CI / portfolio context | Weak | Strong |
| Cross-project drift visibility | Weak | Strong |
| Promotion cost (when launched) | None | A one-time split |

**Decision:** Own repository. The project incubated as a top-level subdirectory
of the mamaLab monorepo until the launch trigger fired — live at
`decked.pages.dev` with paid Pro subscriptions — and was promoted to
`vinitasher/decked` on 2026-10-10.

**Rationale.** This follows the lab's governance (AGENTS.md): projects stay in
the incubator until a concrete trigger (launch, independent versioning,
ownership, or bloat) justifies a split; the launch trigger fired first.

## Content strategy

- Seed with ~50 curated fallback cards covering 10 core topics
- Cards are 2-4 options each; one clearly correct, others capturing common
  wrong intuitions
- Explanations are the real value — not just "A is right" but "B fails
  because X, C fails because Y, A wins because Z"
- Future: community-submitted cards with review; curated packs for specific
  companies / domains

## Product values

- **Simple & easy:** one-card-at-a-time mobile UI; allow approximately 5–10 minutes for eight questions
- **Best user experience:** adaptive difficulty means the app never feels too
  hard or too easy — it meets the user where they are
- **Profitable:** subscription ($8/mo or $60/yr) for full deck + progress
  tracking; free users receive up to 100 questions per UTC day from existing
  content, while Pro adds fresh AI generation and unlimited questions.
- **Community:** user-submitted cards with voting; community-ranked "best
  explanations" for each card
- **Force for good:** democratises system design education; transparent about
  the model (users can see why a card was chosen)

## Product strategy

The [LearnHub and MathPath strategic gap analysis](docs/learnhub-mathpath-gap-analysis.md)
assesses the current product against a question-centered adaptive learning
model and today's system-design interview market. It defines the recommended
position, capability gaps, evidence gates, three-year direction, metrics, and a
90-day validation plan for evolving from multiple-choice recognition into
guided architecture judgment.

## Deploy

The production site runs on Cloudflare Pages with OpenCode Go
`gpt-5.6-luna` generation and a KV-backed generated-card cache. The
`OPENCODE_API_KEY` credential is stored as a Cloudflare Pages secret. Node.js
22 or newer and an authenticated Wrangler session are required. The required
runtime is pinned in `.nvmrc`; `deploy.sh` automatically activates an
installed NVM Node 22+ runtime when the shell's default Node is older. If no
compatible runtime is installed, run `nvm install 22` once. Deploy from this
directory:

Generation tries `gpt-5.6-luna` first and uses `deepseek-v4.1-flash` as its
OpenCode Go fallback when the primary attempt fails validation or the provider
is unavailable. Further retries remain on the fallback model.
Every OpenCode Go request sends the `decked/1.0` user agent and an
`x-opencode-session` id shared by one card's attempts; Go rejects chat
requests without that header (`400 MissingSessionID`). `thinkingOptions` in
`functions/shared/model-routing.js` picks the reasoning field for each model: Go
also answers 400 when a GPT model is sent `thinking`.
Each generation attempt designates a uniformly selected correct letter from
A-D, and model output is rejected unless it follows that prompt contract.

Generated cards are stored permanently in Cloudflare KV as bounded
`{"cards": [...]}` pools for each topic and difficulty. The generation endpoint
serves a cached card whose whitespace-normalized, case-insensitive scenario
fingerprint is not present in repeated `exclude` query parameters. When every
cached scenario is excluded, or when `force=1` is supplied, it generates and
appends a distinct card. Pools retain the newest 20 distinct scenarios; legacy
single-card values migrate to one-card pools when read. Responses include
`cached`, `card`, `poolSize`, and `poolLimit` without exposing the other cards.
At most 100 valid exclusion fingerprints are considered per request.
Learner profile progress is stored in the existing `CARD_CACHE` Cloudflare KV
namespace under `profile:v1:<identity>` and is served through
`GET/PUT /api/profile`. Signed-in profiles use the verified Supabase subject;
anonymous profiles use the browser's device id. The browser still keeps a
local copy for immediate rendering and offline use, then synchronizes changes
asynchronously. Existing local profiles migrate on the first successful
profile fetch, and newer local changes win over an older remote timestamp.
SRS reviews and card snapshots (including diagram `nodes`, `flows`, and
option wiring), topic scores, streaks, totals, and displayed-scenario ledgers
are included in the synced profile. Session resume state, bookmarks, theme/UI
preferences, and unpracticed custom cards remain browser-local. A custom card
is saved in the synced profile once it has been practiced.
Generated-card cache metrics and snapshot tooling exclude `profile:v1:` keys.

The browser mirrors the server format with bounded `{"cards": [...]}` pools
under `sdf_gen_<topic>:<difficulty>`. Existing single-card entries migrate on
read, malformed entries are ignored, and each local profile keeps its own
persisted ledger of scenario fingerprints actually displayed. Unseen cached
cards are used before a server request; prefetching does not mark a card seen.
Normal study sessions retain the existing seed-card fallback when generation is
offline, and seed cards are never stored or presented as newly generated cards.
The Regenerate control always requests forced fresh generation: it sends
`force=1` with the current card, all active session cards, and the profile-seen
ledger as repeated `exclude` parameters, bypassing local, in-memory, and seed
pools. The current session slot is replaced and marked seen only after a valid
fingerprint-distinct response arrives; HTTP errors, network failures, timeouts,
malformed or duplicate payloads, and unconfigured generation all leave the
current card and session intact and announce in an accessible live region that
fresh generation is unavailable and can be retried. The control disables itself
while generating and always restores its enabled state, and overlapping clicks
or keyboard presses never issue concurrent requests.
Session planning draws from every topic in the 13-topic catalog (never just the
seed topics) at each topic's mastery-derived target difficulty, ranked by the
existing adaptive weight with a random tie-break; sessions that need more cards
than there are topics add other unique topic+difficulty pairs. Candidates are
fetched with accumulated exclusions so duplicates are refilled rather than
silently dropped, bounded to three plan passes (count × 3 fetches). A session
only starts once its requested count is assembled: when generation and the
offline fallback cannot reach the requested count within the bound, the app
states the requested and available counts and asks the user to start the smaller
session or cancel — it never silently shows `1 / 5` for an advertised 8 or 15.
Offline seed substitution is topic-scoped, so a session slot is never padded
with a card from an unrelated topic. Prefetching and cache warming also draw
from the full catalog so the non-seed topics are not starved.
Each generated option declares prerequisite topics, and the question-level
Know First list is their deduplicated aggregate. Option prerequisites are
specific study concepts such as Cache Invalidation, Replication Lag, or Message
Ordering, not broad category or product-name tags. Legacy cached options receive
reviewed concept metadata for the seven repository-held historical cards;
their question aggregates are rebuilt and normalized cards are rewritten
permanently. Unknown browser-only custom cards retain their authored metadata
and remain in local storage.

The PWA refreshes same-origin application assets from the network after
deployment and keeps the latest successful responses for offline use. Feedback
controls remain navigable when browser progress storage is unavailable.
The question-header back control returns to the dashboard without discarding
the current session, which remains available through Resume Unfinished Session.

Unknown wiki topics are **lazily generated on first view** by
`functions/api/wiki.js` and cached in the `WIKI_CACHE` Cloudflare KV binding
for ~30 days (2592000 s), mirroring the `generate-wiki.mjs` schema and
provider settings (`gpt-5.6-luna` first, `deepseek-v4.1-flash` fallback,
thinking disabled). Cached entries are served without a generation call, so
each concept is generated at most once per cache window.

Full Concept Lab views also request `functions/api/sandbox.js`
(`GET /api/sandbox?topic=<kebab-case-concept>`) when no reviewed Sandbox node
is mapped to the selected Wiki concept. The endpoint validates a data-only
recipe, retries the configured provider sequence, and stores valid recipes
under the separate `sandbox:v1:` prefix. The browser registers the recipe in
the fixed bounded-pressure simulator, with exactly five situations and three
stable outcomes; it never executes provider-authored code or formulas. The
first three fresh definitions per UTC day are free, Pro is unlimited, and
server or local cache hits are free. The contract and rollout details live in
[`PRDs/generated-concept-sandbox.md`](../PRDs/generated-concept-sandbox.md) and
its [implementation plan](../PRDs/generated-concept-sandbox-plan.md).

```sh
bash check.sh
bash deploy.sh
```

`check.sh` includes a read-only audit of the committed production card
snapshot. It verifies that every option has two to four granular prerequisite
concepts and that each card's Know First list is exactly their deduplicated
union. To inspect another local fixture without contacting production KV, run
`node scripts/audit-option-prerequisites.mjs --snapshot <path>`.

The script verifies Cloudflare authentication and configured resource IDs,
stages only public PWA assets, bundles the functions under `functions/`, and
publishes the production branch to `https://decked.pages.dev`.

Cloudflare Git integration uses `bash check.sh && bash build.sh` and deploys
`.pages-dist` from the `main` branch. Pull requests receive preview
deployments.

## PWA installability

The app is installable as a Progressive Web App. To test on each platform:

**Desktop Chrome:**
Open DevTools (F12) > Application > Manifest — verify no errors. An install
icon should appear in the address bar after visiting twice, five minutes apart.

**Android Chrome:**
Visit the site, then look for the "Add to Home Screen" prompt or tap the
menu (⋮) > "Install app" / "Add to Home Screen". The installed app launches
in standalone mode with no browser UI.

**iOS Safari (iPhone):**
Tap the share button (□↑) > "Add to Home Screen". The app icon appears on
the home screen and launches in full-screen mode. `navigator.standalone` is
`true` after installation.

**Lighthouse audit:**
Chrome DevTools > Lighthouse > Progressive Web App — should score 100% on
installability checks (valid manifest, registered service worker, HTTPS,
icons at required sizes).

## Mobile apps (iOS and Android)

The same app ships as iOS and Android store apps built with
[Capacitor](https://capacitorjs.com). The UI is bundled into the app and
calls the production API at `https://decked.pages.dev`. The apps show no ads
and no purchase flow; Pro bought on the web unlocks after GitHub sign-in.

Prerequisites: Node 24+, Xcode 26+ (iOS), Android Studio (Android).

```sh
npm install
npm run cap:sync      # build .native-dist/ and copy it into ios/ and android/
npm run cap:ios       # open Xcode
npm run cap:android   # open Android Studio
```

Signing, store listings, and the owner checklist are in
[docs/mobile-release.md](docs/mobile-release.md).

## Visual verification

The dashboard and study surfaces use the same responsive visual system across
desktop, phone, dark mode, and high-contrast mode. Verify the static shell with
the existing checks, then render `index.html` at 1440px and 390px widths and
inspect the dashboard, card controls, and secondary-screen surfaces.

```sh
bash check.sh
bash build.sh
chromium --headless --no-sandbox --window-size=1440,1200 \
  --screenshot=/tmp/system-design-flashcards-desktop.png index.html
chromium --headless --no-sandbox --window-size=390,1200 \
  --screenshot=/tmp/system-design-flashcards-mobile.png index.html
```

The learning ladder and Concept Sandbox are behavior changes in addition to the
shared visual system: the ladder updates from study evidence, sandbox
prediction aggregates are included in the existing local profile sync path,
and the Wiki and experiment now share one two-pane learning surface.

### Free-tier advertising

A single optional AdSense banner appears below the free dashboard content. Pro
users and study sessions have no ad placements. Ads stay disabled until the
publisher ID, dashboard slot, and consent configuration are ready. See
[AdSense setup](docs/adsense-setup.md) for activation and verification.
