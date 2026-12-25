# Decisions and ideas — the conversation of 2026-12-18

**Read this with `BUILD-PLAN.md` (the plan) and `CONTENT-OUTLINE.md` (the
topic list).** This file holds what was *decided* and what was *proposed but
not adopted*, so neither has to be re-argued or re-invented.

---

## 1. Decisions the user made, with dates

| Date | Decision |
|---|---|
| 2026-12-18 | Build an education site: language tutorials, SQL, system design (HLD + LLD), DevOps, and an interview-problem track. Frontend only. |
| 2026-12-18 | **English only.** A deliberate exception to the standing seven-locale convention across the other sites. |
| 2026-12-18 | **Worldwide learners**, not an India-focused site. This is a content decision, not a hosting one — see `BUILD-PLAN.md` §3.4. |
| 2026-12-18 | **No exact LeetCode problems.** The user has their own concept for that track, not yet described. |
| 2026-12-18 | **Banner ads are the entire revenue plan.** Placement modelled on LeetCode's banner inside the problem description, under the constraints. |
| 2026-12-18 | **No paid course, no paid PDF, no YouTube channel.** Proposed and explicitly declined. |
| 2026-12-18 | **Plan only — implement nothing** until the user says to start. |
| 2026-12-24 | **Add difficulty labels to the SQL interview pages** — Easy / Medium / Hard, as LeetCode and GeeksforGeeks do. Reverses an earlier session's reading of "do not label them". |
| 2026-12-24 | **Rewrite the SQL interview problems themselves**, not just their presentation. Original problems from real situations; no LeetCode or GeeksforGeeks wording reproduced. |
| 2026-12-24 | **Remove the Python simulations from all 74 DevOps pages**, and capture real tool output where the tooling exists locally (Helm, Git, Terraform, Docker, Jenkins). |
| 2026-12-24 | **Task 1 cuts both words and whole sections.** Git in particular carries unnecessary concepts and commands that should be deleted, not merely tightened. |
| 2026-12-24 | **Every content session completes one page, then stops for approval** before touching the rest of its track. |
| 2026-12-25 | **Build a Pandas / NumPy track**, scheduled after the Tier 1 work. See §1.1 below — this overrides the stdlib-only reading of the verification rule. |

### 1.1 The stdlib-only rule, corrected on 2026-12-25

The rule was recorded as "verified examples need stdlib only", and it was
quoted back as a reason not to build a Pandas track. That reading was too
strict, and it was wrong on the facts:

- **k6 2.4.0** is an installed binary and a hard build dependency for the k6
  track. It was installed deliberately, on 2026-12-23, with approval.
- **sql.js** is pinned at 1.17.0 for the SQL playground.
- `markdown-it` and `highlight.js` are build dependencies already.

So the real rule is **pin your dependencies**, not **have none**. A Pandas
track is the same class of decision already taken twice.

The one genuine cost: pandas changes its output formatting between versions,
so an upgrade can break the expected output on every page of the track at
once. The mitigation is the one already used everywhere else — pin the
version, and let `verify-examples.js` catch the break on the commit that
bumps it rather than in production.

## 2. The concern that was raised, and how it was resolved

The research says a programming audience is the worst possible audience for
display advertising: **72 % of programmers run ad blockers**, dev/tech sites
lose **40–65 % of impressions**, and a new domain in this niche sees little
search traffic for 6–12 months. The concern was put to the user, who
reaffirmed the ads-only intent. **That is their call and the plan now
optimises for it rather than re-arguing it.** Do not reopen this unless the
user does.

What the plan does with it instead (`BUILD-PLAN.md` §7.5): the same banner
slot is built to hold **either** an AdSense unit **or** a self-hosted
affiliate/sponsor banner, because first-party banners are not blocked — there
is no third-party script to block. AdSense first because it needs no sales
effort; affiliate banners fill what AdSense cannot reach; direct sponsors
later, if traffic arrives.

**The key technical fact behind that design:** LeetCode's in-description
banner is largely LeetCode's *own* first-party promo, served from their own
domain. That is why it is visible with a blocker running. An AdSense unit in
the identical pixel position is blocked for most developer visitors. Same
placement, very different fill rate.

## 3. The opinion that was asked for, recorded in full

Asked directly for a verdict, the answer given was:

1. **The content idea is sound; the ads-as-the-business part is the weak
   link** — because of the audience, not the execution.
2. **Opportunity cost is real.** The 20 existing tool sites serve
   non-technical users who do not block ads, are already built, and are
   already carrying verified ad plumbing that is dormant pending a real
   publisher id (`ADSENSE-WORK-NOTES.md`). That is weeks-away money; this site
   is 9–14 months away. If the only goal is earning, those come first.
3. **The central contradiction:** *the content that monetises with ads is the
   content you cannot differentiate, and the content you can differentiate
   does not monetise with ads.* Beginner tutorials have the non-blocking,
   ad-visible audience but face GFG, W3Schools and AI Overviews. System design
   and LLD are where the genuine gap is, but their readers are senior
   engineers who block ads. Any plan here has to live with that split rather
   than wish it away.
4. **The binding constraint is writing throughput, not engineering.** The site
   itself is 2–3 weeks of work. 450 reviewed pages is 10–14 months. Bulk AI
   output is not an escape: it is the one thing that reliably loses both the
   rankings and the AdSense account.

## 4. Proposed and NOT adopted (kept so it is not re-invented)

### 4.1 Revenue ideas the user declined
A paid interview-prep pack, an email list, and a companion YouTube channel.
All declined on 2026-12-18 in favour of banner ads only. Recorded because
YouTube is the most-cited domain in Google's AI Overviews (22.9 %), so
declining it gives up the largest off-site channel and leaves search carrying
nearly all traffic risk — a known, accepted trade.

### 4.2 A concept for the problem track — offered, awaiting the user's own
The user asked what idea I would propose. This is it, held here as a
candidate only; `BUILD-PLAN.md` §1.4 stays open until the user describes
theirs, and theirs takes precedence.

**The gap:** every site teaches you to solve a problem you have *already
recognised*. The two things that actually make people fail are **recognition**
("what kind of problem is this?") and **recovery** ("I'm stuck — what next?").
An editorial shows the final clean solution, which is the least useful
artefact: the reader feels they understood and fails the same shape next week.

**The format — a reasoning trace instead of an editorial.** The page is the
inner monologue of a strong candidate, made interactive. Original statement,
then a decision path where the reader picks the next move at each fork:

> You need the maximum inside a window that keeps shrinking from the left.
> → a) re-scan the window · b) a max-heap · c) a monotonic deque · d) a sorted
> multiset

Every branch is *explained*, not graded. (b) is correct and O(n log n), and
the page says so — plus when you would ship it and what the interviewer asks
next. (a) is brute force and the page shows which constraint kills it. Only
(c) is optimal. The reader walks the path they would really walk, wrong turns
included — the part every other site deletes. It is also original by
construction: a reasoning trace cannot be copied from anyone, and the
explained wrong branches are entirely your own IP.

**Three supporting pieces:**
- **Recognition drills** — an original two-line statement, pick the pattern
  from six options, explained feedback. ~60 seconds a rep, scheduled by spaced
  repetition in `localStorage`. "Anki for problem recognition"; the only
  mechanism in an account-less, email-less plan that produces daily returns.
- **Find-the-bug drills** — plausible code that fails on one class of input;
  predict the failing input before the reveal. Cheap to author, and an
  interaction rather than an answer, so AI summarisation cannot take it.
- **Constraint-first indexing** — every problem tagged by its constraint
  signal, with one table: `n ≤ 10^5` → O(n log n) or better → these four
  patterns. The most actionable interview trick there is, and almost nobody
  teaches it systematically.

**Cost, honestly:** a branching trace is 3–5× the authoring cost of an
editorial, so this track is ~60 problems done deeply, not 600. In-browser you
*can* run the reader's own JavaScript, Python or SQL against your own tests;
for Java, C++ and Go you cannot without a backend — those get traces and
drills only, never a fake Run button.

## 5. Where the research lives

`BUILD-PLAN.md` §1 carries the findings with figures: ad-blocking rates,
tier-1 vs tier-3 page RPM, the W3Schools −35 % / GeeksforGeeks +11 % split and
why they diverged, AI Overview click loss, the scaled-content-abuse policy,
the audience-geography split between the two incumbents (GFG 46.5 % India /
17.1 % US; W3Schools 22.2 % / 18.3 %), the certified-CMP requirement for
EEA/UK/CH traffic, LeetCode's terms on problem statements, and the Cloudflare
Pages file and size caps. Source links were given in the conversation; the
figures are reproduced in the plan so the file stands alone.
