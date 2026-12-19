# Programming Learning Hub — build plan

**Written 2026-12-18. Read this first if the conversation was lost.**

The ask: a frontend-only education site covering programming language
tutorials, system design (HLD + LLD), SQL, DevOps and important interview
problems — English only — monetised with ads (top banner plus a LeetCode-style
rail). The user's stated reason for building it: GeeksforGeeks and W3Schools
are famous but the content is thin and neither site is built around what the
learner actually needs.

That premise is right, but the 2026 market has moved under it in four ways
that change the *shape* of the build. They are recorded first because every
later decision follows from them.

---

## 1. Four research findings that shape this plan

### 1.1 This is the hardest audience on the web to show ads to

| Measure | Figure |
|---|---|
| Ad-blocker use among programmers | **72 %** (Stack Overflow survey) |
| Ad-blocker use, general web | ~30 % |
| Share of traffic blocked on dev-tool / tech sites | **40–65 %** |
| Page RPM, coding/programming, tier-1 traffic (US/UK/CA/AU/DE) | **$5–$18** |
| Page RPM, tier-2/3 traffic (South Asia, SEA, LatAm, Africa) | **$0.5–$5** |

Consequence, stated plainly: **ads on this site are a floor, not the
business.** A site serving senior engineers on desktop will have most of its
inventory blocked. The ad-visible audience is the *beginner / student /
interview-prep* segment, largely on mobile, largely not running uBlock.

**The audience is worldwide English-speaking learners, and that is a design
decision, not a default.** This niche does not distribute evenly on its own:
GeeksforGeeks pulls **46.5 % of its traffic from India and 17.1 % from the
US**, while W3Schools sits at **22.2 % India / 18.3 % US** on a far more
balanced spread. The difference is the content, not the hosting — GFG writes
for the Indian campus-placement cycle, W3Schools writes for nobody in
particular and therefore for everybody. Since a tier-1 session is worth
roughly 5–10× a tier-3 session, **geography mix is the single largest revenue
lever on this site — larger than placement, larger than slot count.** It is
controlled by what gets written (§3.4) and which queries are targeted (§8),
and almost not at all by anything in the ad setup.

This does not mean "don't run ads" — the user has chosen banner ads as the
entire revenue plan (§7.5) and this document is written to make that work. It
means the content mix must lean where the ad money actually is: beginner
tracks, interview prep, error-message pages, mobile-friendly reading, tier-1
queries. Plan for AdSense to cover hosting and a bit more in year one, with
self-hosted affiliate and sponsor banners in the same slots as the growth path
(§7.5).

### 1.2 Volume is now a liability; depth is the moat

- W3Schools: **20.5M → 13.4M monthly visits, −35 %**.
- GeeksforGeeks: **19.2M → 21.4M, +11 %**.
- When an AI Overview is shown, average click loss is **~46 %**, and the
  overview now fires on a majority of queries in mature markets.

The split is not random. W3Schools is a *reference* — "the syntax of
`array.map`" is exactly what an AI answer absorbs with no risk. GFG's
tutorial-shaped content, with context and worked reasoning, still earns the
click because a wrong answer there has consequences.

Second constraint on volume: Google's **scaled content abuse** policy (live
since 2024-03-05, and the primary target of the March 2026 core update) treats
"many pages that add little value" as spam regardless of whether a human or a
model wrote them. A 5,000-page AI-written tutorial dump is the single most
reliably punished thing you could build in 2026, and it also fails AdSense
review, which asks for "original, rich and useful" content.

**So: do not rebuild W3Schools. 200 pages that are the best page on the
internet for their query beat 5,000 that are the fourth-best.** Volume comes
later, earned, one track at a time.

### 1.3 The real gap — what "they don't know what users want" means concretely

From practitioner commentary the pattern is consistent and specific:

- W3Schools is "a reference document masquerading as a course" — it tells you
  *what* to type, never *why* it works, and stops exactly where real
  understanding starts.
- GFG has "a ton of material but very poor quality control" — inconsistent
  accuracy and voice between articles, no visible review, stale code, and a
  reading experience buried in ad clutter.
- What learners praise elsewhere: javascript.info (explains mechanics —
  *why*), Programiz (zero-setup runnable compiler, visible progress),
  Exercism (small focused problems with real feedback), roadmap.sh (knowing
  what to learn next).

Nobody has put those four properties in one place for the
tutorials + SQL + system design + DevOps + interview span. **That is the
product.** Not "more articles" — a *consistent contract* for every page, plus
zero-setup practice, plus an explicit path.

### 1.4 The problem set must be original — and the user already intends it to be

Two things agree here, which is worth recording because they arrived
independently.

**The legal finding:** LeetCode's terms state the problems are their IP and
forbid copying, republishing or redistributing them; republishing statements
(and especially tests/checkers) is an explicit violation. Mirroring "important
LeetCode problems" verbatim was never available — it is a legal risk and a
duplicate-content SEO dead end at the same time. The same applies to
HackerRank, Codeforces and Project Euler statements.

**The user's position (stated 2026-12-18):** they do not want to reuse exact
LeetCode problems and **have a different concept for this section, not yet
described.** So the design of this track is *deliberately unfixed* in this
plan — §10.1 holds it open. What follows is only the floor that any concept
must clear, not a proposal competing with theirs.

Constraints any version of this track has to satisfy:

- Problem statements **written from scratch**, in original words, with
  original examples and original test data. Nothing paraphrased from a
  platform's wording.
- Where a well-known problem is unavoidable (two-sum-shaped questions are
  older than any platform and not owned by one), teach the **underlying
  pattern** — sliding window, monotonic stack, binary search on the answer,
  union-find — which is the part that is genuinely yours and is also what
  people search for ("how to recognise a sliding-window problem"). Link out to
  a platform to *practise*; never host their text.
- Classical algorithm problems from textbooks and competitive-programming
  folklore are safe ground; a specific company's or platform's phrasing is
  not.

This section is also the most defensible against AI answers in the whole plan:
"here is a problem, and here is how a candidate reasons toward it out loud" is
not a two-line overview.

---

## 2. Product thesis

> **Every page explains why it works, lets you run it without installing
> anything, and tells you what to learn next — and says when it was last
> reviewed.**

Four promises, each enforced by a build check rather than by good intentions
(§6.4). What the site refuses to do, equally important:

- No page without a worked example (no empty stubs, no "coming soon").
- No code block that has not been executed by the author.
- No ads inside the reading column's first screen, and **none at all** in the
  playground (§7.2) — the UX advantage over GFG *is* the product; selling it
  for one extra impression kills the only differentiator.
- No "Top 10 X" listicles, no translated scrapes, no AI-dumped volume.

Target reader, in priority order: (1) a student or career-switcher learning a
language from zero; (2) an engineer with an interview in 2–6 weeks; (3) a
working dev hitting a specific error or "X vs Y" decision.

---

## 3. Content architecture

### 3.1 Five tracks, one page contract

| Track | Phase | First-pass size | Monetisable? |
|---|---|---|---|
| Language tutorials | 1, 5 | 40–50 lessons per language | yes — highest volume |
| SQL | 2 | 30 lessons + playground | yes — strong intent |
| Problem / practice track (concept pending — §1.4, §10.1) | 3 | ~15 patterns × 4–6 problems, provisional | yes — highest value |
| System design HLD | 4 | 12 case studies + 15 primitives | moderate |
| System design LLD | 4 | 12 design problems | moderate |
| DevOps | 5 | 30 lessons, lab-shaped | yes |

`LLD-The-Missing-Half.pdf` sitting in `claudeProjects/` is a *reference for
scoping the LLD curriculum only* — topic list and gaps. Not a source to
paraphrase. Confirm its licence before it influences prose at all.

### 3.2 URL shape (English only, no `/en/` prefix)

```
/                                   home — the paths, not a blog feed
/python/                            track index: the ordered path
/python/variables/                  lesson
/python/decorators/                 lesson
/python/errors/typeerror-not-callable/   error-message page (high intent)
/sql/joins/                         lesson
/sql/playground/                    runnable SQLite, no ads
/patterns/sliding-window/           pattern explainer
/patterns/sliding-window/longest-substring-k-distinct/   problem walkthrough
/system-design/hld/url-shortener/   case study
/system-design/lld/parking-lot/     design problem
/system-design/primitives/consistent-hashing/
/devops/docker/images-and-layers/
/cheatsheets/python-strings/        reference (deliberately few — see §1.2)
/about/ /contact/ /privacy/ /terms/ /changelog/
```

Flat, stable, no dates in URLs, no `/blog/`. **One canonical per page, and
because this is English-only there must be no `hreflang` alternates emitted at
all beyond `x-default`** — the estate's build scripts assume seven locales, so
this is the first thing to strip when the harness is copied (see
`copied-build-harness-carries-stale-config`).

### 3.3 The page contract (what makes every lesson the same quality)

Every lesson page, without exception, carries:

1. **Answer-first box** — 2–3 sentences that fully answer the query, before
   any preamble. (This is also what gets quoted by AI answers; being quoted
   with attribution is now a distribution channel.)
2. **Runnable example** — editable, executes in-browser (§5).
3. **"Why it works"** — the mechanism. This is the W3Schools gap; it is
   mandatory, not optional.
4. **Common mistakes** — 2–4, each with the actual error message, so the page
   also ranks for the error text.
5. **Practice** — 1–3 small exercises with hidden solutions.
6. **What next** — prev/next in the track plus 2–3 related links.
7. **Trust footer** — author, `Last reviewed: <date>`, link to the page's
   history in `/changelog/`.
8. **3+ FAQ entries** feeding `faqNode` in `scripts/seo.js` (use the
   `{question, answer}` shape — the estate's helper reads both shapes, so pick
   one and let `check-seo.js` enforce it).

Authoring format: **one Markdown file per page** with YAML front matter
(`title`, `description`, `track`, `order`, `reviewed`, `runtime`, `faq`), not
content baked into JS modules the way the tool sites do it. At a few hundred
pages the JS-module approach stops scaling and makes review painful.

### 3.4 Writing for a worldwide audience — the rules that make it real

English-only is not the same as worldwide. A page reads as regional through
its examples long before its grammar, and regional examples are what push an
audience to one country. The contract therefore bans, and `check-content.js`
can enforce most of it:

- **No region-locked examples.** No `₹`/`$`-only prices, no PAN/Aadhaar/SSN
  field validation, no "placement season", "fresher", "CTC", "service-based
  company", "sophomore", "GCSE". Model domains that exist everywhere:
  orders, users, messages, files, sensors, payments-in-the-abstract.
- **Dates written unambiguously** — `18 December 2026`, never `12/18/2026`
  (which reads as the 12th of a non-existent month to most of the world).
  This applies to the visible `Last reviewed` stamp above all.
- **Times and zones in UTC** in examples, with any local-time example
  explicitly labelled.
- **Units given both ways** where they appear, and SI first.
- **Names and places rotated across regions** in sample data, not drawn from
  one.
- **No local slang, no idioms, no "doubt" for "question".** Plain
  international English at roughly a B2 reading level: short sentences,
  common words, because a large share of readers are reading their second
  language.
- **Interview content framed by company tier and role, not by country** —
  "a senior backend loop at a large product company" rather than "FAANG" or
  any national hiring convention.

The same rules are what make a page quotable by an AI answer in any market,
so they serve §8 as much as they serve revenue.

### 3.5 What actually attracts learners

Two separate jobs: **pages that bring a stranger in from search**, and
**features that make them read five pages instead of one and come back next
week**. Both are revenue levers under the ads-only plan (§7.5) — the first
creates impressions, the second multiplies them.

**Page types that bring new visitors, best first:**

1. **Error-message pages.** Someone pastes `TypeError: 'NoneType' object is
   not subscriptable` into Google at 11pm. These are the highest-intent,
   lowest-competition pages in all of programming: very long-tail, barely
   covered by GFG or W3Schools, answered badly by AI because the cause depends
   on the reader's code, and cheap to write (three common causes, the fix,
   a runnable reproduction). Collectively they are large traffic. **This is
   the single best traffic idea in this plan** and it is also beginner
   traffic, i.e. the audience that does not block ads.
2. **"Why does this happen" pages** — why `0.1 + 0.2 != 0.3`, why an index
   makes a query faster, why Python is slower than C. Explanation survives AI
   summarisation; syntax lookup does not (§1.2).
3. **"X vs Y" pages** — `LEFT JOIN` vs `INNER JOIN`, list vs tuple, process vs
   thread, Docker vs VM, SQL vs NoSQL. Evergreen and easy to beat everyone on,
   by adding a runnable example and a one-screen decision table.
4. **Ordered learning paths** — "learn Python in order, 40 lessons, start
   here." This is the roadmap.sh gap applied to actual lessons, and it is what
   the beginner audience is really searching for.
5. **Version-specific pages** — what changed in a new release. Fresh, and
   model training data is always stale here.
6. **Cheat sheets** — bookmarked and returned to, but keep them few (§1.2).

**Features that make them stay and return (all frontend-only):**

- **Run it here, no signup, no install.** W3Schools' "Try it Yourself" is the
  most-used thing on their entire site. Zero friction is the feature.
- **Progress that needs no account** — a tick on each finished lesson and a
  progress bar on the track, kept in `localStorage`. Visible progress is why
  people finish courses.
- **A quiz of 3 questions at the end of every lesson**, instant answers, no
  signup. Cheapest way to raise time-on-page and pageviews per visit.
- **A 60-second daily practice with a streak counter.** The only mechanism in
  an account-less, email-less, YouTube-less plan that produces habitual return
  visits.
- **A visible `Last reviewed` date and "code tested" badge.** GFG's weak spot
  is stale and wrong code; being visibly correct is a feature, not hygiene.
- **Speed, dark mode, no popups, no interstitials.** Free with this harness,
  and the clearest felt difference from GFG on a phone.
- **Code blocks that work on a phone** — per-block horizontal scroll, large
  copy button, download-the-file link. Most of the world reads these on a
  390px screen and most sites fail it.
- **Client-side search** over a prebuilt JSON index — instant, no backend.
- **Two depths on hard pages** — a plain-language explanation and a precise
  one, toggled. Serves the beginner and the interview candidate from one page.
- **Shareable SVG diagrams** on system-design pages. Diagrams are the most
  re-shared asset in this topic and the cheapest inbound link there is.

### 3.6 Interactive assets — the ideas worth building as small tools

This is where the estate's existing skill transfers directly: these are
**browser tools attached to content**, which is exactly what the other 20 sites
already are. Each one is frontend-only and needs no backend.

1. **"Paste your error" box.** The reader pastes an error message; the page
   matches it against a prebuilt index in the browser and routes them to the
   right error page. It turns the error pages (§3.5, the best traffic idea in
   the plan) into a *tool* — bookmarkable, shareable, and nothing like it
   exists in this niche. **Build this first of the six.**
2. **SQL join visualiser.** Two small tables, pick `INNER` / `LEFT` / `RIGHT` /
   `FULL`, see exactly which rows survive and why. "LEFT JOIN vs INNER JOIN" is
   one of the largest SQL queries there is and every existing explanation is a
   Venn diagram that does not actually show rows.
3. **Algorithm visualisers.** Sorting step by step, BFS/DFS walking a graph, a
   DP table filling in. The most re-shared asset type in programming
   education; VisuAlgo built an audience on nothing else.
4. **One program, four languages, side by side.** The same small program in
   Python, Java, C++ and JavaScript with the differences marked. Serves the
   large, unserved "I know Python, now I must learn Java" audience, and it is
   cheap once the first language track exists.
5. **Interactive roadmap pages.** A clickable ordered map per track with a tick
   on each finished lesson (`localStorage`). Doubles as a hub page linking all
   45 lessons, which is good for crawling and good for sharing.
6. **Printable / downloadable cheat sheets.** Generated in the browser —
   `pdf-lib` is already well understood in this estate from `pdf-editor` and
   `pdf-compress-merge`. Downloaded, kept, and shared.

**A note for whoever builds these:** an embeddable version of the join
visualiser or an algorithm visualiser, usable in other people's blog posts
with a link back, is the cheapest inbound-link engine available to a site with
no email list and no video channel.

### 3.7 Site feel — three cheap wins against the incumbent

- **Work on slow internet.** GFG ships several megabytes; on a 3G phone that
  is 10+ seconds. A sub-50KB page with system fonts opens in about one second.
  Most of the world's learners are on cheap phones and slow networks, so this
  alone can decide which site they prefer — and this harness gives it for free.
  A service worker then makes already-read lessons work with no connection at
  all, which no competitor offers.
- **"Report an error on this page".** One link to a GitHub issue or a mailto.
  W3Schools only added theirs after years of criticism, and stale wrong code is
  the loudest complaint about GFG (§1.3). Pair it with the public `/changelog/`
  so fixes are visible.
- **`Ctrl+K` search** over the client-side index. Instant, no backend,
  keyboard-first — and GFG's search is genuinely weak.

---

## 4. Why this reuses the existing harness instead of Astro

The 20 tool sites share roughly 5,500 lines of build scripts that already
solve: strict CSP with no inline scripts, `_headers` generation, the
`scripts/seo.js` entity graph (publisher = **Person: Vasanth M** — which, for
a content site with author bios and E-E-A-T, is exactly right), sitemap
generation, legal-page generation, AdSense slots with both-direction
validation, and `check.js` / `check-seo.js` / `check-ads.js` audits running
thousands of assertions.

Astro would give content collections and MDX for free, and cost a re-litigation
of every one of those. **Decision: extend the harness.** What is new here:

- `scripts/content.js` — load and validate Markdown + front matter.
- `markdown-it` for rendering (small, dependency-light, deterministic).
- **`highlight.js` at build time, class-based output.** Not Shiki dual-theme:
  Shiki's dual theme emits per-element `style="--shiki-…"` attributes, i.e.
  inline styles, which would force `style-src 'unsafe-inline'` and break the
  CSP discipline the estate has held across 20 sites. Classes + two CSS
  themes keeps `style-src 'self'`.
- Zero runtime highlighting. Highlighting at runtime is a measurable INP
  regression on long lesson pages and would undo the speed advantage.
- `scripts/build-content.js` replaces `build-landing.js`; `build-legal.js`,
  `seo.js`, `check-seo.js`, `generate-sitemap.js`, `serve.js` port-scanning,
  and the ad plumbing carry over nearly unchanged.

Carry-overs from the estate's standing conventions: generated HTML is
**committed** (Cloudflare still runs `npm run build`); `serve.js` gets its
**own default port — 4180** — and scans upward on `EADDRINUSE`; the footer
copyright year is stamped at build time *and* corrected from JS on load (and
must not render as "2,026" — that bug shipped in eleven projects);
`.gitattributes` pins `* text=auto eol=lf` so a CRLF checkout cannot change a
CSP hash; the project gets its own GitHub repo.

Hosting limits that bound the build: **Cloudflare Pages allows 20,000 files
per deployment on the free plan** (100,000 on paid with
`PAGES_WRANGLER_MAJOR_VERSION=4`) and **refuses any single file over 25 MiB**.
With one directory + `index.html` per page plus assets, 20,000 files is
comfortable at the planned scale — but a vendored Pyodide distribution can
contribute thousands of files on its own, so count files before vendoring, not
after (§5.2).

---

## 5. The practice layer — what can actually run with no backend

This is the differentiator with the most engineering risk, so it is scoped
honestly rather than promised broadly.

### 5.1 Runs in-browser, ship it

| Runtime | How | Size | Phase |
|---|---|---|---|
| **SQL** | `sql.js` (SQLite compiled to WASM) | ~1.5 MB | 2 — **start here** |
| **JavaScript** | sandboxed `<iframe sandbox="allow-scripts">` + Worker, console captured and piped to the parent | 0 | 1 |
| **TypeScript** | self-hosted `typescript.js`, transpile-only, lazy-loaded on first use | ~3 MB min | 3 |
| **Python** | self-hosted Pyodide, lazy-loaded, core + a short package allowlist | ~10–13 MB | 2–3 |

SQL first because the value-per-byte is unbeatable: a seeded database, a real
query box, and instant results is the single best thing the SQL track can
have, and W3Schools' version of it is the most-used feature on their site.

### 5.2 Hard rules for the playground

- **Everything self-hosted.** `new Worker(crossOriginURL)` throws in every
  browser, and no header fixes it — a CDN-hosted Pyodide cannot work. Vendor
  the JS same-origin and keep `script-src`/`worker-src` at `'self'`.
  (`cross-origin-workers-are-forbidden`.)
- CSP needs **`'wasm-unsafe-eval'`** on pages that load a WASM runtime —
  narrow, and only on those pages, not site-wide.
- User code runs in an iframe with `allow-scripts` **and not**
  `allow-same-origin`, so it cannot reach the parent DOM. This matters more
  than usual here: ad scripts and arbitrary visitor-authored JS must never
  share an execution context.
- Every third-party `load()` gets a timeout. A promise that never settles is
  what users report as "stuck at 100 %".
- A build check that the vendored manifest matches pinned versions, or it
  rots silently.

### 5.3 Cannot run in-browser — be explicit, don't fake it

Java, C, C++, Go, C#. In-browser toolchains for these are either enormous or
require a backend, and the site is frontend-only by requirement. For these
tracks: show the code, show **verified expected output** in a labelled block,
offer copy-to-clipboard and a download of a ready-to-run file, and link out to
a runner. Saying so on the page is better than a "Run" button that returns a
canned string — getting caught faking execution would cost the trust the whole
positioning rests on.

This is also an argument for **Python or JavaScript as track one**, not Java —
Java is the bigger DSA audience in India, but it is exactly the track where
the headline feature cannot ship.

---

## 6. Build phases, each with a gate

No phase starts before the previous phase's gate passes. Each gate is a test,
not a feeling.

### Phase 0 — foundation (no content)
Fork the harness from `time-date-age-suite`; strip the six non-English
locales and all `hreflang` output; add the Markdown pipeline; build the three
layouts (track index, lesson, problem walkthrough); wire `seo.js` byte-identical
from the estate; legal pages via `build-legal.js`; `_headers`, `robots.txt`,
sitemap; `serve.js` on 4180 with upward scan; `.gitattributes`.
**Gate:** `npm run build && npm run check` green on 6 placeholder pages;
headless-Chrome pass showing no console errors and a correctly rendered footer
year; artefact grepped, not just the build log.

### Phase 1 — track one, launch-ready (~60 pages)
One language track, 40–50 lessons written to the §3.3 contract, plus the JS
playground, plus about/contact/privacy/terms/changelog and an author page.
**Gate:** every page passes `check-content.js` (§6.4); Lighthouse ≥ 95 on
mobile for three sampled lesson pages; manual read-through of 10 random pages
by the author with no correction needed.
**Then apply to AdSense** — the practical bar is 15–30 pages that each serve a
real query plus the trust pages, and a privacy policy that explicitly names
third-party advertising. Approval, not pageviews, is this phase's real output.

### Phase 2 — SQL track + SQL playground (~35 pages)
Seeded demo database, query box, result grid, reset, and 30 lessons built
around it. **Gate:** playground works offline-after-first-load, on mobile,
with CSP unmodified site-wide except the playground page.

### Phase 3 — the problem / practice track (~80 pages)
**Shape pending the user's concept (§1.4, §10.1).** Sizing assumes roughly 15
pattern explainers plus 4–6 worked problems each; the structure, the page
layout and the gate below are provisional until the concept lands, and this
phase should not be scheduled in detail before then.
**Gate (floor, concept-independent):** no page contains a statement copied or
paraphrased from any platform; every problem has original examples and
original test data; any practice link points out to the platform rather than
reproducing its text.

### Phase 4 — system design, HLD + LLD (~40 pages)
12 HLD case studies, 15 primitives, 12 LLD problems. Diagrams as **inline SVG
with themed CSS variables**, not PNGs — they must be legible in dark mode, and
they are the most-shared asset type on this topic.
**Gate:** every case study carries a requirements table, a capacity estimate
with the arithmetic shown, at least two diagrams, and an explicit trade-off
section.

### Phase 5 — second language track + DevOps (~80 pages)
Only after Phase 1's track shows real indexed traffic. The second track is
chosen by what Phase 1 data says, not by what seems popular now.

**Rough content budget:** ~300 pages across phases 1–4. At a sustainable
8–12 reviewed pages a week that is six to nine months of writing. Any plan
that assumes faster is assuming the thing §1.2 says gets penalised.

### 6.4 `scripts/check-content.js` — the quality control GFG doesn't have

A new audit, in the estate's style, failing the build when a page violates the
contract. Minimum assertions per page: front matter complete and `reviewed`
within 18 months; description 110–160 chars; exactly one `<h1>`; heading
levels never skip; ≥ 1 runnable or verified-output code block; a "why it
works" section present; ≥ 2 common mistakes; ≥ 3 FAQ entries in the chosen key
shape; prev/next resolve to real pages; no orphan page (every page reachable
from a track index in ≤ 2 clicks); no TODO/lorem/placeholder; no bare `http://`
links; every outbound link has `rel` set; no undefined CSS classes
(24 of those shipped across 175 pages once already).

This file is the plan's main insurance policy: "inconsistent quality" is the
loudest complaint about the incumbent, and the only way to not repeat it at
300 pages is to make it unbuildable.

---

## 7. Monetisation

### 7.1 Approval gate first
No ad code ships before AdSense approval. The estate's pattern already does
the right thing — **ads are dormant until `ADSENSE_ID` is set at build time**,
emitting no markup, no loader, no `ads.txt`, and no widened CSP. Keep that,
and keep the rule: never commit a build carrying a placeholder publisher id.

### 7.2 Slot map (the LeetCode-style layout, within policy)

**The placement the user asked for, specifically:** LeetCode shows a banner
inside the problem description, directly under the constraints block. That
maps to **an in-content unit immediately after the last structural block of
the question and before the explanation begins** — on a lesson page, after the
runnable example; on a problem page, after the constraints. It is a good
placement and it is policy-compliant: real content sits above it, it is inside
the content column rather than floating over it, and it lands at the natural
reading pause where the reader stops to think. Make it the **primary** unit on
every page type.

One thing to know about the LeetCode original, because it changes what to
expect: much of what LeetCode shows there is **their own first-party promo**
(premium upsell, direct sponsors) served from their own domain. That is why
you still see it with a blocker running. An AdSense unit in the same position
loads from `googlesyndication.com` and is blocked for most developer visitors.
Same pixel position, very different fill rate — see §7.5.

**Desktop (≥ 1024px):**
- The in-content banner above, after the constraints / first example.
- Sticky **right rail, 300×600**, beside the reading column — the other
  LeetCode-style placement, and the best viewability-per-annoyance on the page.
- Optional **end-of-article** unit.

**Mobile:**
- **No top banner above the H1.** Policy permits above-the-fold ads only when
  real content is visible with them; on a 390px screen a leaderboard above the
  title pushes the answer-first box off-screen, which is both the policy edge
  and the exact UX failure being competed against.
- The in-content banner after the constraints / first example is the
  **primary** mobile unit — same position as desktop, and on mobile it is the
  best-performing slot on the page.
- One further unit before "what next". Max 2 total.
- Anchor ad: **off by default.** It counts toward ad density and it is the
  format developers hate most.

**Zero ads, permanently:** every playground page, legal pages, the author
page, and the first screen of every lesson. Ad density stays under the Better
Ads thresholds (≤ 30 % mobile, ≤ 50 % desktop) by construction, not by audit.

**Auto ads: off.** Manual units only — Auto ads would inject exactly the
layout this site is positioned against, and it is the fastest way to lose the
CLS score.

Every slot wrapper reserves its height in CSS (`min-height` on the wrapper) so
a filled or unfilled slot does not move the text. Ad-driven CLS on a reading
site is a ranking problem, not just an annoyance.

### 7.3 Consent is a hard gate on worldwide traffic
Serving personalised ads to visitors in the **EEA, UK and Switzerland**
requires a **Google-certified CMP integrated with the IAB TCF** — without one,
Google simply stops serving ads to those regions, which is where a large part
of the tier-1 RPM lives. The TCF version requirement also moves (v2.3 from
Feb 2026, v2.4 for web from Oct 2026), so this is a maintained dependency, not
a one-time setup.

Google's own **Privacy & messaging (Funding Choices)** is the zero-cost
certified option and is the right starting point; note that some practitioners
argue it is thin for full TCF compliance, so verify the configuration against
Google's certified-CMP list at setup rather than assuming. Two consequences
for the build:

- The consent banner is a **render-blocking, CLS-producing third party** on
  every page. Budget for it in the performance plan rather than discovering it
  after launch; it is the single biggest threat to the Lighthouse gate.
- The CSP already needs `fundingchoicesmessages` in `frame-src` — that origin
  is in the estate's ad CSP for exactly this reason, so the plumbing exists.

A worldwide audience also means privacy copy that covers GDPR *and* the US
state laws, not one jurisdiction. The estate's `legal-content.js` is the
starting point but was written for tool sites with no login and no comments;
it needs a pass for an ad-funded content site.

### 7.4 What the ads will plausibly earn
With 72 % blocking among the senior-dev slice, the honest range at 50k monthly
sessions is wide and driven almost entirely by mix:

| Scenario | Geography mix | Plausible monthly |
|---|---|---|
| GFG-shaped | ~50 % South Asia, ~15 % tier-1 | **$15–$60** |
| W3Schools-shaped | ~22 % South Asia, ~45 % tier-1 | **$80–$300** |

Same traffic, same placements, roughly 5× the revenue — decided by what was
written, not by the ad setup. The levers in order: *geography mix* (§3.4, §8),
then *audience segment* (beginner/mobile over senior/desktop), then placement.
Placement is the last and smallest lever, which is the opposite of the usual
instinct.

### 7.5 Banner ads are the whole revenue plan — the user's decision

**Decided 2026-12-18:** the site earns from **banner ads only**. No paid
course, no paid PDF, no YouTube channel, no membership. The concern about ad
blocking was raised and the user reaffirmed the ads-only intent, so this plan
optimises for it rather than arguing with it. Everything below is about
getting the most out of banner ads, not about replacing them.

Three ad sources, all the same banner in the same slot, in the order they
become available:

1. **AdSense** (phase 1, from approval). Easy, automatic, pays per impression.
   Blocked for an estimated 40–70 % of this audience. Accept the loss; it is
   still the right starting point because it needs no sales effort.
2. **Affiliate banners** (phase 2 onward, once any traffic exists).
   Your own `<img>` and link, your own HTML, served from your own domain —
   hosting, dev tools, laptops, books. **Blockers largely do not stop these**,
   because there is no third-party ad script to block. Fill the same slot with
   an affiliate banner whenever AdSense is unfilled or blocked.
3. **Direct sponsors** (later, needs real traffic — think 50k+ sessions/month).
   A company pays a flat monthly fee for the slot. Highest rate per
   impression, same self-hosted banner mechanics as affiliate, and the only
   source where developer ad-blocking stops mattering entirely.

The build consequence, and it is a real one: **the ad slot must be a
component that can render either an AdSense unit or a self-hosted banner**,
chosen per slot at build time. Build it that way from Phase 0 — retrofitting a
second ad source into 300 pages later is the expensive version. The estate's
`adSlot()` helper currently only knows how to emit an AdSense `<ins>`, so this
is a genuine extension, not a copy.

Two things not to do:
- **Do not try to defeat ad blockers** by disguising AdSense (renaming
  classes, proxying Google's script, hiding `/ads/` paths). It violates
  AdSense's terms — you may not modify the ad code — and filter lists adapt in
  days. First-party *affiliate and sponsor* banners are the legitimate answer,
  and they work for the opposite reason: there is genuinely nothing
  third-party to block.
- **Do not add more AdSense units** to compensate for blocked ones. Blocked
  visitors see none of them, and unblocked visitors get a worse page — which
  loses the UX advantage that is the only reason to prefer this site over GFG.

The levers that actually raise banner revenue here, in order: **more
pageviews per visit** (strong next-lesson flow), **tier-1 geography mix**
(§3.4, §8), **beginner-weighted content** (they do not block), and **viewable
placement** (§7.2). That is the whole list.

### 7.6 Two ideas that cost nothing and raise the floor

**House ads for the estate's own 20 tool sites.** When AdSense has nothing to
fill a slot with, the box is empty — wasted space on every unfilled
impression. Fill it with a self-hosted banner for the user's own tool sites
(PDF tools, calculators, QR generator, image converter). Costs nothing to
make, never looks broken, and sends visitors to properties whose audience is
non-technical and therefore *does* see ads. The two businesses feed each
other, and because it is a first-party image and link it survives ad blockers.

This is the **third render mode** of the ad-slot component from §7.5 —
AdSense, affiliate/sponsor, or house ad, with house ad as the default
fallback. Design all three into the component in Phase 0.

**"Related errors" blocks.** Every error page links to three or four
neighbouring errors (`KeyError` → `IndexError`, `TypeError`,
`AttributeError`). A reader debugging at midnight follows them, and four pages
is four banner impressions from one visitor who has already proven they are
not blocking. Pageviews per visit is the revenue lever the site controls most
directly, and this is the cheapest way to move it.

---

## 8. Distribution — where the traffic comes from in 2026

- **Query types AI answers serve badly**, which is where to aim: version-specific
  behaviour, error messages pasted verbatim, "X vs Y" with a worked benchmark,
  "why does this happen", and interview-shaped prompts
  ("design WhatsApp — class diagram"). Avoid pure syntax lookups: that is the
  content that got W3Schools cut by a third.
- **Skip `llms.txt`.** A 96,418-page study found no measurable citation lift
  and Google has said it does not support it. What does matter: pages indexed
  and snippet-eligible, and `robots.txt` permitting `OAI-SearchBot` and the
  other AI crawlers — being quoted is distribution now.
- **A YouTube channel was proposed and declined by the user (2026-12-18)** —
  the site is to earn from banner ads, not video. Recording the fact only so
  it is not re-proposed: YouTube is the most-cited domain in AI Overviews at
  22.9 %, so declining it gives up the largest single off-site channel, and
  search is therefore carrying essentially all of the traffic risk.
- **Reddit** is the most-cited domain in ChatGPT answers (16.8 % of its top-50
  domains) and remains available. It works only as genuine answers from a real
  account — drive-by links get the domain banned, which is unrecoverable.
- **Pageviews per visit is now a revenue metric, not a vanity one** (§7.5).
  A strong prev/next flow, a visible track progress indicator and good
  "related" links are worth as much as a new page of content, because every
  extra page in a session is another banner impression from a visitor already
  proven not to be blocking.
- **The cold-start problem is the real one.** A new domain in this niche gets
  almost nothing from Google for 6–12 months, and with video and email both
  declined, there is no owned channel at all. So the first visitors have to be
  earned by hand: genuine answers on Reddit and Stack Overflow that link a page
  only where it actually helps; cross-posts to dev.to / Hashnode with
  `rel=canonical` pointing home; system-design diagrams posted to LinkedIn; and
  a public GitHub repo holding the roadmaps and cheat sheets that links back
  (GitHub repos themselves rank well). None of this scales — all of it is how
  the first 2,000 visitors arrive.
- **Topic clusters, not scattered posts**: a track index that links every
  lesson, each lesson linking back and sideways. The estate's `seo.js`
  breadcrumb + entity graph already gives the machine-readable half for free.
- Author bio, real name, visible review dates and a public `/changelog/`.
  E-E-A-T is the one axis where a small site can beat GFG outright, and the
  entity graph already models the publisher as a Person.

---

## 9. Risks, and the numbers at which to change course

| Risk | Early signal | Response |
|---|---|---|
| Content volume never reaches critical mass | < 8 reviewed pages/week for a month | Narrow to one track, finish it completely |
| AdSense rejects the site | Rejection email | Fix the named reason; usually thin content or a missing trust page, both cheap |
| Ads earn ~nothing (most likely outcome) | RPM < $1 at 3 months post-approval | Do not add more AdSense units — add self-hosted affiliate banners to the same slot and shift the content mix toward beginners and tier-1 queries (§7.5) |
| Indexing stalls | < 60 % of pages indexed at 3 months | Internal linking and dedup first, backlinks second |
| Penalised as scaled content | Sudden sitewide traffic drop | Only avoidable in advance — never ship unreviewed bulk |
| Playground becomes a tar pit | Phase 2 slips past 3 weeks | Ship SQL only; defer Python indefinitely |
| OneDrive locks files mid-build | `EBUSY` on `npm run clean` | Known estate issue — pause sync before builds |

**Kill criterion, stated now so it is honest later:** if at month 9 the site
has < 10k monthly sessions and < $10/month in banner revenue, the ad-funded
content model has not worked *at the current content mix*. The responses, in
order, all still inside the ads-only decision: shift new writing hard toward
beginner and error-message pages (the non-blocking audience), push the
geography mix with tier-1-targeted queries, and fill every slot with
self-hosted affiliate banners instead of waiting on AdSense fill. If month 15
is still under those numbers with that done, the niche has answered the
question and the hours are worth more on the tool sites.

---

## 10. Open decisions for the user

1. **The problem-track concept — the biggest open item.** The user has a
   different idea for this section and has not yet described it (§1.4). It is
   blocking only Phase 3, so everything else can be planned around it, but it
   should be written down here as soon as it is stated, because it may change
   the page contract (§3.3), the playground scope (§5) and whether this track
   needs state the browser has to remember (progress, attempts, saved code —
   all of which are possible frontend-only via `localStorage`, but only if
   designed in rather than retrofitted).
2. **First track** — recommendation: **Python** (largest worldwide beginner
   search volume, runs in-browser, strongest error-message long tail) or
   **JavaScript** (zero-cost playground, ships soonest). Java has a large DSA
   audience but cannot carry the headline runnable feature on a frontend-only
   site (§5.3). Decide alongside §3.4: whichever track is chosen, the examples
   decide the geography mix and therefore the revenue.
3. **Domain and brand name** — needed before Phase 0 ends, because `SITE_URL`
   drives canonicals, the entity graph and the sitemap. Separate brand from
   `toolcove`: a tool brand and a learning brand want different trust signals.
   Avoid a name that reads as region-specific.
4. **English-only is confirmed** and is a deliberate exception to the standing
   seven-locale convention — and is compatible with the worldwide audience
   goal, since the readership is worldwide English, not one market. Re-confirm
   before Phase 0, since stripping the locale machinery is hard to reverse
   cheaply.
5. **Repo** — this project gets its own, supplied at push time per convention.
6. **The LLD PDF's licence**, if it is to inform the curriculum at all.

---

## 11. Status

**Plan only. Nothing has been implemented and nothing should be** until the
user says so — confirmed 2026-12-18. The only artefact that exists is this
document; `programming-learning-hub/` contains no code, no harness fork and no
`package.json`.
