# Future work backlog

Saved 25 December 2026. Everything here is **approved to build later** — not
started, not scheduled. One file so there is a single place to look.

Contents:

0. **What to do, in order** — the plan
1. The coverage gap (measured)
2. What to build — Tier 1, 2, 3
3. What competitors are bad at
4. What users actually struggle with
5. How users behave on tutorial pages
6. Extra ideas from the pain analysis
7. What is blocking everything
8. Honesty about the basis
9. Trending topics not yet covered
10. Beyond tutorials — what else is missing

---

## 0. What to do, in order

### Now — this week

**1. Get the domain live.** Set `SITE_URL`, publish, submit the sitemap. There
are 432 finished lessons that nobody can reach and no ads can run on. Nothing
else on this list earns anything until this is done. This is the only real
blocker.

**2. Start the 5 Round 2 sessions.** Prompts are written and waiting in
`tutorial-fmt/ROUND-2-PROMPTS.md`. They fix problems in content that already
exists — HTML readability, CSS and TypeScript too long, DevOps Python removal,
SQL interview queries. Each session stops after one page so the shape is
approved before it is applied to the rest.

### Next — once those land

**3. Prev / next lesson navigation, then a related-pages block.** See §10. A
few hours of template work on data the frontmatter already carries, no new
content, and it raises pages per session across all 568 existing pages. The
best return per hour in this document, which is why it comes before writing
anything new.

**4. Error pages for the nine tracks that still have none.** In order of
lessons already written: SQL (82), DevOps (74), C# (44), LLD (43), CSS (36),
HTML (15), k6 (14), TypeScript (12), C++ (10). Python, JavaScript, Java, Go and
React are done. Cheapest big traffic win, because the lessons already exist and
the template already exists — and the one thing competitors cannot copy,
because this site actually runs the code.

**5. A cheat sheet for each track.** Four exist. Ten are needed.

**6. On-site search.** 568 pages with no way to search them. Static JSON
index plus client-side filtering; no backend needed.

### Later

**7. Regex, Bash, and Git as a proper track.** In that order.

**8. Pandas / NumPy.** Approved 2026-12-25. Goes after Tier 1 — it is a real
track, not a quick win. Pin the pandas version; see
`DECISIONS-AND-IDEAS.md` §1.1 for why the stdlib-only rule did not block this.

### Approved 27 December 2026, prompts written

**Next.js**, **Rust**, **FastAPI + Pydantic**, **Playwright**, **Tailwind CSS**.
The Next.js condition is satisfied — React is finished at 28 lessons, 11 error
pages and 8 explained pages. Prompts for Next.js, NumPy/Pandas and Rust are in
`tutorial-fmt/NEW-TRACK-PROMPTS.md`; the other three have no prompt yet.

Still conditional: **DuckDB** and **Vite** are candidates, not decisions.

### One rule to apply from today, on every new page

**Answer first, explanation second.** The complete working code block goes at
the top. The "why" goes underneath. That single habit is the main difference
between W3Schools and GeeksforGeeks.

### What will reorder this list

Two weeks after publishing, Search Console will show which pages sit at
**position 8-25** — nearly ranking, needing one push each. That data will order
steps 3-6 better than this document can.

---

## 1. The coverage gap, measured

Re-measured 27 December 2026. **5 of 14 tracks** now carry the
highest-traffic page shapes — up from 2 of 12 on 25 December, because other
sessions added error pages to Java, Go and React in the meantime.

| Track | Lessons | Errors | Explained | Cheat sheet |
|---|---|---|---|---|
| python | 45 | 20 | 15 | 1 |
| javascript | 45 | 20 | 14 | 1 |
| java | 45 | 20 | 10 | 1 |
| go | 45 | 22 | 6 | 1 |
| react | 28 | 11 | 8 | **0** |
| sql | 82 | **0** | **0** | **0** |
| devops | 74 | **0** | **0** | **0** |
| csharp | 44 | **0** | **0** | **0** |
| lld | 43 | **0** | **0** | **0** |
| css | 36 | **0** | **0** | **0** |
| html | 15 | **0** | **0** | **0** |
| k6 | 14 | **0** | **0** | **0** |
| typescript | 12 | **0** | **0** | **0** |
| cpp | 10 | **0** | **0** | **0** |

`CONTENT-OUTLINE.md` §1.3 says error pages are the **"best traffic per hour"**
on the site, and that is now being acted on.

**The two biggest remaining gaps are SQL and DevOps** — 82 and 74 lessons
respectively, with no error page, no explained page and no cheat sheet between
them. C# is third at 44 lessons and nothing else.

---

## 2. What to build

### Tier 1 — finish what exists (~270 pages, all on verified content)

- **Error pages** for the nine tracks still without them. Priority order by
  lessons already written: SQL (82), DevOps (74), C# (44), LLD (43), CSS (36),
  HTML (15), k6 (14), TypeScript (12), C++ (10). Java and Go are done.
  TypeScript and C++ compiler errors are ideal — long, distinctive, and exactly
  what people paste into a search box.
- **A cheat sheet per track.** Four exist (python, javascript, java, go); ten
  do not, including React.
- **"vs" pages** — `interface vs type`, `flex vs grid`,
  `LEFT JOIN vs INNER JOIN`.
- ~~Finish React~~ — **done**, 28 lessons plus 11 error pages.

### Tier 2 — new tracks that fit the verification moat

- **Regex** (~15 pages). Fully verifiable, best ROI on the list.
- **Bash** (~25 pages). Runs natively in the build.
- **Git as its own track** (6 → 30). Session D is building the Git runner
  anyway.
- **Big-O / data structures / algorithms** and **HTTP / REST**. Both already
  in the plan.
- **Pandas / NumPy** (~40 pages). Approved 2026-12-25, scheduled after Tier 1.
  One of the highest-volume tutorial topics there is, and a natural extension
  of the existing 45-lesson Python track. Pin the pandas version: its output
  formatting changes between releases and would otherwise break every page of
  the track at once.

### Tier 3 — big volume, bad fit, named honestly

- **AWS** — cannot be verified at all.
- **MongoDB** — needs a running server, the same wall the DevOps track just
  hit.

### What not to add yet

More languages: C, PHP, Kotlin, Swift. Nine of fourteen tracks are still
missing their highest-traffic pages, and depth on what exists beats another
language.

Two exceptions already taken: **C++ and C#** were built by other sessions, and
**Rust** was approved on 27 December — see `tutorial-fmt/NEW-TRACK-PROMPTS.md`
session H for why Rust is a better fit than the rest of that list.

---

## 3. What competitors are bad at

| Site | Good at | What users complain about |
|---|---|---|
| **W3Schools** | Syntax lookup. Fast, answer-first, Try-it editor. | Oversimplified to the point of being wrong. Outdated practice. No depth. **No help when your code breaks.** |
| **GeeksforGeeks** | Breadth — something exists on every topic. | Five contradictory articles per topic. Code that does not compile. Definitions instead of mechanism. Rote interview framing. Ad-choked and slow. |
| **TutorialsPoint** | Obscure topics. | Shallow, flat, outdated. Low trust. |
| **MDN** | Accuracy. Best web-platform reference there is. | Written as reference, not teaching. Assumes vocabulary beginners lack, so they bounce. |
| **Official docs** | Authority. | Assume you already know the domain and the jargon. |
| **freeCodeCamp** | Long-form, free, friendly. | Quality varies hugely. The answer is buried in paragraph forty. |
| **Stack Overflow** | The real answer exists somewhere. | It is in comment seven of a 2013 thread, contradicted by a 2021 edit, closed as a duplicate. Hostile to beginners. |

**The pattern:** every one of them teaches the happy path. None of them helps a
person whose code is broken right now — which is the state a learner is in most
of the time.

---

## 4. What users actually struggle with

1. **"It works on the site and breaks in my project."** Tutorials show code in a
   vacuum. Real failure happens at the seams — versions, imports, paths,
   config — and nobody teaches the seam.
2. **"I can read it but I cannot write it."** Explanation-first teaching
   produces recognition, not recall.
3. **"Error messages are terrifying and nobody explains them."** The single
   largest unserved need in the category.
4. **"Which of the five ways is right in 2026?"** Tutorial, blog, 2012 Stack
   Overflow answer and the AI all disagree, and almost nothing is
   version-stamped honestly.
5. **"I learned syntax but I cannot debug."** Reading a stack trace, bisecting,
   reproducing — essentially no site teaches it.
6. **Tutorial hell.** Endless tutorials, nothing finished.
7. **Recovery, not commands.** People search "accidentally committed to main",
   not "git reset documentation".
8. **Interview prep is rote.** Fifty flashcards, no follow-up chain.
9. **The AI shift — the important one.** People ask an AI first now. What still
   reaches a search engine is narrower and more valuable:

```
before AI   "how do I parse a date in python"   -> the AI answers this now
after AI    "why does the code it gave me fail" -> still a search
            "is what it told me actually true"  -> still a search
            "it ran but the output is wrong"    -> still a search
```

Search is moving from *how do I* toward *why did this not work*. Both are
verification problems — exactly what a site that executes every example is for.

---

## 5. How users behave on tutorial pages

| Behaviour | What it implies |
|---|---|
| They arrive from search on one deep page, never the homepage. | Every page must stand alone. No "as we saw in chapter 3". |
| They scan for the code block before reading a word. | The first code block must be the complete, correct, runnable answer. |
| They copy-paste that first block. | A deliberately broken example must be labelled unmistakably. |
| Over half the traffic is mobile. | Long code lines and wide tables fail. |
| They bounce if the answer is below the fold. | **Answer first, explanation second.** |
| They distrust undated content. | Stamp the version and the date, and mean it. |

The biggest single lesson: **answer first.** W3Schools does this and it is why
it wins. GeeksforGeeks buries the answer under a definition and a history
lesson, which is the most common reason people bounce back to the results page.

---

## 6. Extra ideas that came out of the pain analysis

These are additional to Tier 1-3 above, and they target the pain points
directly. Ranked by pain × how badly competitors cover it × how well this site
can verify it.

**1. "Undo anything in Git" (~20 pages).** Pages named for the *mistake*, not
the command: *I committed to the wrong branch*, *I need to undo the last
commit*, *I force-pushed over someone's work*, *I lost changes after a
checkout*, *my rebase went wrong*, *I committed a secret*. Every one is
reproducible in a throwaway repo and fully verifiable. No competitor organises
Git this way. Possibly the strongest page set available to this site.

**2. Debugging, per language (~15 pages each).** Reading a stack trace
properly. Bisecting a failure. Reproducing intermittent bugs. The debugger
versus print. Narrowing by halving. Almost no competitor teaches it, and it is
the skill that separates someone who can program from someone who finished a
tutorial.

**3. "The four things that silently corrupt your data" (~20 pages).**
Character encoding and Unicode. Dates and timezones. Floating point. Null
versus empty versus missing. Taught badly everywhere, they bite everyone
eventually, and each is provable in a few lines of real output. This site has
already caught one such case — a float-drift demo that no longer reproduces
because SQLite compensates its SUM.

**4. "Why is my query slow" (~15 pages).** Every SQL tutorial stops at syntax.
Nobody teaches `EXPLAIN`, index selection, or why `LIKE '%x'` cannot use an
index. The SQL track already has 82 syntax pages and a real SQLite runner, so
the plans are genuinely checkable.

**5. Environment and dependency hell (~15 pages).** `venv`, `pip`,
`node_modules`, PATH, version managers, lockfiles, "works on my machine". The
universal beginner wall, and almost nothing good exists because it is
unglamorous.

**6. CORS and the HTTP reality (~18 pages).** The most-cursed error in web
development, and most explanations of it are partial or wrong.

**7. Regex built incrementally (~15 pages).** Every existing resource is a
cheat sheet or a theory dump. Nobody shows a pattern being built up against
real input, failing, and being fixed. Pairs with Tier 2's Regex track.

**8. "Fixing AI-generated code" (~12 pages).** Spotting the
plausible-but-wrong. Reviewing a diff rather than a file. The failure modes
that look correct. This site has unique primary evidence: roughly one example
in eight was wrong until it was executed, and every correction is in the git
history.

**9. Interview questions with the follow-up chain (~20 pages).** Not "what is
an index" but "what is an index → so when does it hurt → so why did the plan
not use it". Teaches the shape of a real interview rather than flashcards.

### Considered and rejected

| Idea | Why not |
|---|---|
| "Build one real project" | Answers tutorial hell, but one project page earns a fraction of twenty error pages. Good for credibility, bad for traffic. |
| A learning roadmap | Every site has one and they are all ignored. |

---

## 7. What is blocking all of it

```
SITE_URL    unset  -> canonicals and sitemap name a placeholder
ADSENSE_ID  unset  -> ads dormant
Lessons     432 built
Revenue     nothing, and nothing can arrive
```

432 lessons are finished and none are reachable. Nothing in this backlog earns
anything until the domain is set and the site is published.

Once it is live, two weeks of Search Console data will order this list better
than this document can. The query to look at: **impressions where position is
8-25** — pages that nearly rank and need one more push. That is the cheapest
traffic available anywhere.

---

## 8. Honesty about the basis

No live keyword volumes were used and this site has no Search Console history
yet. Sections 3 to 5 are reasoning from long-standing documented criticism of
those sites and from how programming search behaves — not user research, and
deliberately with no statistics cited that cannot be backed. Section 1 is
measured from the repo. Treat the rest as a hypothesis list worth testing.

---

## 9. Trending topics not yet covered

Added 27 December 2026.

**Knowledge cutoff caveat.** My training runs to about May 2026, so I cannot
see December 2026 trend data. This is "what was rising when I last knew", not
"what is hot today". Check each one against Google Trends, the Stack Overflow
Developer Survey, State of JS, and npm / PyPI download counts before
committing. Treat the ordering as a hypothesis.

Current coverage for reference: 14 tracks, 568 lessons — cpp 9, csharp 43,
css 36, devops 74, go 45, html 15, java 45, javascript 45, k6 14, lld 43,
python 45, react 28, sql 82, typescript 12.

### Tier A — trending, high volume, strong verification fit

**FastAPI + Pydantic, Playwright and Tailwind CSS were approved on
27 December 2026** for later building. DuckDB and Vite remain candidates.

| Topic | Why it is trending | Verification |
|---|---|---|
| **FastAPI + Pydantic** (~30) | Pydantic is one of the most-downloaded Python packages; FastAPI replaced Flask in new projects | **Strong.** Run a real server in the build, exactly as `scripts/k6-target.mjs` already does. Pydantic validation errors are distinctive and heavily searched — error pages write themselves |
| **Playwright** (~20) | Overtook Selenium and Cypress for end-to-end testing | **Strong.** This repo already drives headless Chrome over the DevTools protocol. The infrastructure exists |
| **Tailwind CSS** (~25) | Enormous and still rising; most new projects start with it | **Good.** Same computed-style assertions the CSS and HTML tracks already use |
| **DuckDB** (~20) | Rising fast for analytics; "DuckDB vs pandas" is a live question | **Excellent.** Embedded with no server — the exact shape the SQL track already verifies with SQLite |
| **Vite** (~15) | Replaced webpack and CRA as the default build tool | **Moderate.** Config questions dominate; build output needs masking |

### Tier B — the biggest trend, and the hardest to verify

**Building with LLMs (~35 pages).** RAG, embeddings, vector search, tool
calling, agents, MCP, running local models. This is the largest trend in the
industry and the plan does not cover it. §8.5 covers *using AI to write code*
(~12 pages), which is a different subject from *building AI features*, and the
job demand is in the second one.

The verification problem is real and should be stated on the track index
rather than hidden:

```
NOT verifiable   the model's output. Non-deterministic by design.
VERIFIABLE       chunking strategies, token counting, cosine similarity,
                 embedding maths, vector index behaviour, retry and backoff,
                 streaming response parsing, cost arithmetic
```

That split is itself the differentiator. Every competitor publishes RAG
tutorials with invented output. This site could publish the verifiable half
and say plainly which half is not — which is more honest than anything else in
the category, and cheaper than pretending.

### Tier C — rising, smaller, cheap wins

| Topic | Note |
|---|---|
| **uv** (~8) | Replaced pip and poetry workflows for many. Trivially verifiable CLI. Pairs with session G |
| **Zod** (~10) | Very widely used TypeScript validation. The `ts-run.js` runner already exists |
| **Polars** (~15) | The pandas challenger. Verifiable the same way; pairs with session G |
| **Bun** (~10) | Node alternative with real traction |
| **htmx** (~10) | Had a genuine moment; verifiable in a browser |

### Hyped and worth skipping

| Topic | Why not |
|---|---|
| Blockchain / web3 | Declining interest, and nothing to verify that readers care about |
| "Prompt engineering" as a standalone track | Collapsing into ordinary API usage. Cover it inside the LLM track, not beside it |
| No-code / low-code | Wrong audience for a site whose moat is executed code |

### How to replace the guesswork

Google Trends for relative direction. The Stack Overflow Developer Survey for
adoption and sentiment. State of JS and State of React for the frontend half.
npm and PyPI download counts for real usage rather than noise. GitHub star
velocity for what is accelerating. Check before writing, not after.

---

## 10. Beyond tutorials — what else is missing

Added 27 December 2026, answering "are we missing any topic except tutorial".
Measured against the built output, not assumed.

### Already built — do not re-propose

Copy buttons on code blocks. Breadcrumbs, with `BreadcrumbList` schema.
`FAQPage` schema. A dark-mode script. The SQL playground. Cheat sheets on four
tracks. Error pages and explained pages on five tracks.

### Missing, ranked by effect on ad revenue

Ads are the entire revenue plan, and the number that drives ad revenue is
**pages viewed per session**. Three of the five items below raise it directly,
and they are the cheapest things on this list.

**1. Prev / next lesson navigation. ~~Nothing has it.~~ Mostly built.**
Re-measured 29 December 2026: `prevNextMarkup` in scripts/build-pages.js
renders it on all 638 lessons. It is missing on the **149 error pages and 69
explained pages**, which have no onward link at all.

Note that error pages are not an ordered path, so prev/next is the wrong
mechanism for them — what they need is item 2. See
`tutorial-fmt/FEATURE-PROMPTS.md` session J.

**2. A "related pages" block. Nothing has it.**
Same data, same cost. It raises pages per session and it is a major internal
linking signal for search. A 568-page site with no related-page links is
leaving both on the table.

**3. On-site search. Nothing has it.**
568 pages and no way to search them. A static JSON index plus client-side
filtering needs no backend and fits the static hosting. Readers arrive deep
from search and currently cannot find anything else.

**4. Playgrounds beyond SQL.**
Only SQL has one. "Try it Yourself" is W3Schools' single biggest feature and
the main reason people stay on their pages. Python is feasible in the browser
with Pyodide; JavaScript runs natively. This is a large build and the biggest
single differentiator against GeeksforGeeks, which has nothing like it.

**5. Quizzes or exercises per lesson.**
Nothing has them. They drive repeat visits and they directly address the "I can
read it but I cannot write it" pain in §4. A few questions per lesson is
enough; it does not need to be a product.

### Start with number 1

Prev / next navigation is a few hours of template work, needs no new content,
and multiplies the ad impressions from all 568 pages already written. Nothing
else on this list has that ratio. Do it before any new track.

### Missing, smaller

| Item | Why it is worth something |
|---|---|
| **Glossary** | Ranks for "what is X" queries, and every lesson can link into it |
| **Embedded tools** — regex tester, JSON formatter, cron parser, contrast checker | High traffic, bookmarkable, and this estate already builds web utilities across 19 sites. Obvious reuse |
| **"What's new in version X" pages** | Sharp seasonal traffic on every language release |
| **Project ideas** | Answers tutorial hell (§4.6) and is cheap to write |
| **`Article` / `LearningResource` schema** | Pages carry `WebPage` today; a more specific type may help |
| **RSS feed** | Minor, but free |

### Deliberately not proposed

Certifications and anything paid — the user declined paid products on
2026-12-18. Comments — moderation burden with no revenue. A newsletter — the
email list was declined on the same date.
