# Programming Learning Hub

A planned frontend-only education site: programming language tutorials, SQL,
system design (HLD + LLD), DevOps, and an interview-problem track. English
only, worldwide audience, monetised with banner ads.

**Status as of 2026-12-18: planning only. No code exists yet** — no
`package.json`, no harness fork, no pages. Nothing should be built until the
user says to start.

## The documents

| File | What is in it |
|---|---|
| [`docs/BUILD-PLAN.md`](docs/BUILD-PLAN.md) | The plan. Research findings with figures, product thesis, content architecture, URL shape, worldwide writing rules, what attracts learners, the six interactive tools (error-paste box, SQL join visualiser, algorithm visualisers, four-language comparison, roadmaps, cheat-sheet PDFs), the harness decision, the in-browser playground scope, build phases with gates, the ad slot map and revenue plan including house ads, distribution, risks and kill criteria, open decisions. |
| [`docs/CONTENT-OUTLINE.md`](docs/CONTENT-OUTLINE.md) | Every tutorial topic, by track — the 45-lesson language template, Python and JavaScript error pages, 60 SQL pages, 40 DevOps pages, 18 HLD primitives + 14 case studies, 10 LLD principles + 18 patterns + 15 design problems, 22 DSA patterns. ~450 pages total, with phasing and what to cut first. |
| [`docs/DECISIONS-AND-IDEAS.md`](docs/DECISIONS-AND-IDEAS.md) | What was decided and when, the ad-blocking concern and how it was resolved, the opinion that was asked for, and the ideas proposed but not adopted — including a candidate concept for the problem track. |

## Read in this order

1. `DECISIONS-AND-IDEAS.md` — what is already settled, so nothing is
   re-argued.
2. `BUILD-PLAN.md` — why the plan is shaped the way it is.
3. `CONTENT-OUTLINE.md` — what actually gets written.

## The three things that decide this project

1. **Writing throughput.** The site is 2–3 weeks of engineering; the content
   is 10–14 months at 8–12 reviewed pages a week. Bulk AI output is not a
   shortcut — it loses the rankings and the AdSense account.
2. **Geography mix.** A tier-1 reader is worth 5–10× a tier-3 reader, and the
   mix is controlled by what gets written, not by the ad setup.
3. **Ad blocking.** ~72 % of programmers block ads, so the ad slot must be
   able to hold a self-hosted banner as well as an AdSense unit — built in
   from the start, not retrofitted across 450 pages.
