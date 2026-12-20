# Content outline — every tutorial, by track

**Written 2026-12-18.** Companion to `BUILD-PLAN.md`. This is the topic list,
not the writing. Page counts are first-pass targets; §1.2 of the build plan
governs — depth before volume, and nothing ships unreviewed.

Totals at the bottom. Nothing here is implemented.

---

## 1. Language tracks

### 1.1 The 45-lesson template, applied to every language

Every language track uses the same seven blocks in the same order, so a reader
who learns one can navigate any other, and so a new track is a known quantity
rather than a fresh design.

**A. Getting started (1–8)**
what the language is and where it runs · install + first program · variables ·
data types · printing and input · operators · comments and style · type
conversion

**B. Control flow (9–14)**
if / else if / else · while loops · for loops · break and continue ·
nested loops · switch / match

**C. Data structures (15–22)**
strings and their methods · arrays / lists · immutable sequences (tuples) ·
maps / dictionaries · sets · indexing and slicing · looping over collections ·
copy vs reference (the bug every beginner hits)

**D. Functions (23–29)**
defining and calling · parameters and defaults · return values · scope and
shadowing · variable arguments · anonymous functions / lambdas ·
recursion basics

**E. Errors, files, debugging (30–34)**
try / catch · raising your own errors · reading and writing files ·
closing resources properly · how to debug (read the stack trace top-down)

**F. Objects (35–40)**
class and object · fields vs methods · constructor · inheritance ·
encapsulation and access · equality, hashing and printing an object

**G. Real code (41–45)**
modules and imports · installing packages · isolated environments ·
async basics · build one small project end-to-end

**Plus, per language:** 15–25 error pages · 8–10 "X vs Y" pages ·
5 "why does this happen" pages · 1 ordered roadmap page · 1 cheat sheet.
**≈ 80 pages per language.**

### 1.2 Language order

1. **Python** (phase 1) — biggest worldwide beginner volume, runs in-browser.
2. **JavaScript** (phase 5) — free playground, huge error long tail.
3. **Java** (later) — large DSA audience, no in-browser run (§5.3).
4. **C++** (later) — DSA and competitive audience.
5. TypeScript, Go, C# — only if the first four earn their traffic.

### 1.3 Python error pages (write these early — best traffic per hour)

`TypeError: 'NoneType' object is not subscriptable` ·
`IndentationError: unexpected indent` ·
`ModuleNotFoundError: No module named 'x'` ·
`IndexError: list index out of range` ·
`KeyError: 'x'` ·
`ValueError: invalid literal for int() with base 10` ·
`AttributeError: 'NoneType' object has no attribute 'x'` ·
`UnboundLocalError: local variable referenced before assignment` ·
`RecursionError: maximum recursion depth exceeded` ·
`ZeroDivisionError` ·
`TypeError: unhashable type: 'list'` ·
`FileNotFoundError` ·
`SyntaxError: invalid syntax` ·
`UnicodeDecodeError` ·
`TypeError: can only concatenate str (not "int") to str` ·
`TypeError: 'int' object is not callable` ·
`ImportError: cannot import name 'x' (circular import)` ·
`IndentationError: expected an indented block` ·
`TypeError: missing 1 required positional argument: 'self'` ·
mutable default argument · `is` vs `==` giving the wrong answer

### 1.4 Python "why" and "vs" pages

why `0.1 + 0.2 != 0.3` · why Python is slower than C · why lists are mutable
and tuples are not · why `is` is not `==` · why the GIL matters ·
list vs tuple · list vs set · `append` vs `extend` · `sort` vs `sorted` ·
shallow vs deep copy · `range` vs list · class vs instance variable ·
`__str__` vs `__repr__` · generator vs list comprehension ·
`@staticmethod` vs `@classmethod`

### 1.5 JavaScript error pages

`Cannot read properties of undefined (reading 'x')` ·
`x is not a function` ·
`x is not defined` ·
`Cannot access 'x' before initialization` ·
`Maximum call stack size exceeded` ·
`Unexpected token < in JSON at position 0` ·
`undefined is not iterable` ·
`Assignment to constant variable` ·
`CORS policy: No 'Access-Control-Allow-Origin' header` ·
`NaN` appearing from nowhere ·
`this` is undefined inside a callback ·
a `Promise { <pending> }` instead of a value ·
`Cannot set properties of null` ·
`Unexpected end of input` ·
infinite re-render / infinite loop

### 1.6 JavaScript "why" and "vs" pages

why `0.1 + 0.2 != 0.3` · why `typeof null === "object"` · why `==` coerces ·
what the event loop really does · what a closure actually is ·
`var` vs `let` vs `const` · `==` vs `===` · `map` vs `forEach` ·
`null` vs `undefined` · callback vs promise vs async/await ·
`function` vs arrow function (`this`) · shallow vs deep copy ·
`for...in` vs `for...of` · mutating vs returning a new array

---

## 2. SQL track (~60 pages)

**Basics (1–7)** what a table, row and column are · `SELECT` · `WHERE` ·
`ORDER BY` · `LIMIT` / `TOP` · `DISTINCT` · aliases

**Filtering (8–13)** comparison operators · `IN` · `BETWEEN` · `LIKE` and
wildcards · `IS NULL` and why `= NULL` fails · `CASE WHEN`

**Aggregation (14–18)** `COUNT` `SUM` `AVG` `MIN` `MAX` · `GROUP BY` ·
`HAVING` · `WHERE` vs `HAVING` · counting with conditions

**Joins (19–26)** what a join is, drawn · `INNER JOIN` · `LEFT JOIN` ·
`RIGHT` and `FULL OUTER` · `CROSS JOIN` · self join · joining three or more
tables · join vs subquery (and which is faster)

**Subqueries and CTEs (27–32)** scalar subquery · subquery in `WHERE` ·
correlated subquery · `EXISTS` vs `IN` · `WITH` (CTE) · recursive CTE

**Window functions (33–39)** what a window is · `ROW_NUMBER` ·
`RANK` vs `DENSE_RANK` · `PARTITION BY` · `LAG` / `LEAD` · running total ·
window vs `GROUP BY`

**Changing data (40–45)** `INSERT` · `UPDATE` · `DELETE` · upsert ·
transactions and rollback · ACID in plain words

**Schema and keys (46–53)** `CREATE TABLE` · data types · primary key ·
foreign key · `UNIQUE` and `NOT NULL` · what an index does · normalisation
1NF → 3NF · when to denormalise

**Performance (54–57)** reading `EXPLAIN` · when an index is ignored ·
the N+1 query problem · `SELECT *` and why it costs

**Interview queries (25 pages, original datasets)** second-highest salary ·
Nth highest · find duplicates · delete duplicates keeping one ·
employees earning more than their manager · department-wise top earner ·
running total per group · month-over-month growth · consecutive login days ·
gaps and islands · pivot rows into columns · median without a median function ·
first and last event per user · customers with no orders ·
self-join pairs · percentage of total · rank with ties ·
date-range overlap · cumulative distinct count · top N per category ·
funnel conversion · retention cohort · dedupe by latest timestamp ·
hierarchical manager chain · sessionising events by gap

---

## 3. DevOps track (~40 pages)

**Linux and networking (1–8)** files and permissions · processes and signals ·
SSH and keys · bash scripting basics · cron and systemd · reading logs ·
ports, DNS and `curl` · environment variables and secrets in a shell

**Git (9–14)** commits and branches · merge vs rebase · resolving conflicts ·
reset vs revert vs restore · the pull-request flow · tags and releases

**Docker (15–23)** image vs container · writing a Dockerfile ·
layers and build cache · volumes and persistence · networks and port mapping ·
docker compose · multi-stage builds · shrinking an image ·
containers vs virtual machines

**CI/CD (24–30)** what CI actually is · a first GitHub Actions workflow ·
build → test → deploy · secrets in CI · caching dependencies ·
matrix builds · why a green pipeline can mean nothing ran

**Kubernetes (31–38)** why k8s, and when not to use it · pods ·
deployments and replicas · services · ingress · configmaps and secrets ·
liveness and readiness probes · autoscaling

**Cloud and delivery (39–45)** VM vs container vs serverless ·
load balancers · DNS and TLS certificates · CDN and caching headers ·
object storage · IAM and least privilege ·
blue-green vs canary vs rolling deploys and rollback

**Infrastructure as code (46–49)** why IaC · Terraform basics ·
state files and locking · modules and reuse

**Observability (50–54)** logs vs metrics vs traces · Prometheus basics ·
dashboards that are actually read · alerting without alert fatigue ·
SLI, SLO and error budgets

---

## 4. System design — HLD (~32 pages)

**Primitives (18)** client–server and the request path · DNS ·
load balancing (L4 vs L7, algorithms) · caching: where, what, and
invalidation · CDN · database replication (leader/follower, lag) ·
sharding and partition keys · SQL vs NoSQL, chosen on access pattern ·
consistency models · CAP in plain words · message queues · pub/sub ·
rate limiting (4 algorithms) · idempotency keys · consistent hashing ·
bloom filters · search indexing basics ·
polling vs long-polling vs SSE vs WebSocket · back-of-the-envelope estimation

**Case studies (14)** each with: requirements · scale estimate with the
arithmetic shown · API sketch · data model · diagram · two deep dives ·
bottlenecks · trade-offs.

URL shortener · pastebin · distributed rate limiter · chat / messaging ·
social feed and fan-out · video streaming · ride matching ·
notification system (push/SMS/email) · search autocomplete · web crawler ·
payments and exactly-once · cloud file storage and sync · leaderboard ·
ticket booking under contention

---

## 5. System design — LLD (~43 pages)

**Principles (10)** single responsibility · open/closed ·
Liskov substitution · interface segregation · dependency inversion ·
DRY, KISS, YAGNI · composition over inheritance · coupling and cohesion ·
reading and drawing a class diagram · sequence diagrams

**Patterns (18)** strategy · factory method · abstract factory · builder ·
singleton (and why interviewers dislike it) · observer · decorator ·
adapter · facade · command · state · template method ·
chain of responsibility · proxy · repository · dependency injection ·
null object · iterator

**Design problems (15)** each with: requirement clarification · entities and
relationships · class diagram · key method signatures · concurrency concerns ·
one extension question the interviewer always asks.

parking lot · elevator bank · ATM · vending machine · library ·
movie ticket booking · expense splitting · tic-tac-toe and chess ·
snakes and ladders · food ordering · car rental · hotel booking ·
LRU cache · logging framework · in-memory key-value store

`LLD-The-Missing-Half.pdf` may be used to sanity-check this list for gaps —
topic scoping only, never as prose to paraphrase (licence unconfirmed).

---

## 6. Problem / practice track (~115 pages)

**Shape pending the user's concept** (`BUILD-PLAN.md` §1.4, §10.1). The topic
list below is the part that holds regardless of format. **Every problem
statement, example and test case is written from scratch** — no platform's
wording, ever.

**Meta pages (5)** how to approach any problem in 7 steps ·
the constraint → complexity table (`n ≤ 10^5` means what) ·
time and space complexity, taught properly · how to talk while you solve ·
what interviewers actually score

**Patterns (22), each: explainer + recognition signals + 4–6 original problems**

two pointers · fixed-size sliding window · variable-size sliding window ·
prefix sums · binary search on a sorted array · binary search on the answer ·
hashing and frequency maps · sorting as a preprocessing step · stacks ·
monotonic stack · queues and deques · fast and slow pointers ·
linked-list surgery · tree DFS · tree BFS · binary search trees ·
heaps and top-K · graph traversal · topological sort · union–find ·
backtracking · greedy choices · 1-D dynamic programming ·
grid dynamic programming · intervals and merging · bit manipulation ·
tries · matrix traversal

**Find-the-bug drills (15)** plausible code that fails on one class of
input; the reader predicts the failing input before the reveal.

---

## 7. Totals and phasing

| Track | Pages | Phase |
|---|---|---|
| Python | ~80 | 1 |
| SQL | ~60 | 2 |
| Problem / practice | ~115 | 3 |
| System design HLD | ~32 | 4 |
| System design LLD | ~43 | 4 |
| JavaScript | ~80 | 5 |
| DevOps | ~40 | 5 |
| **Total** | **~450** | |

450 pages at 8–12 reviewed pages a week is **roughly 10–14 months**. That is
the real size of this project, and the phase gates exist so that value ships
at month 2 rather than month 14.

**If the schedule has to shrink**, cut in this order: JavaScript (phase 5),
DevOps depth (keep Linux + Git + Docker + CI, drop Kubernetes and IaC), LLD
patterns (keep the 8 that appear in interviews). **Never** cut the error
pages, the runnable examples, or the review pass.

---

## 8. Second wave — requested 20 December 2026

Added by the user as a second scope. Recorded here with notes on overlap and
on what can and cannot be machine-verified, because that distinction decides
how each one gets built.

### 8.1 Already covered, or already in progress

| Requested | Status |
|---|---|
| JavaScript: variables/scope, closures, `this`, arrays/objects, promises, async/await, DOM, events, event loop | **Done.** All nine exist as lessons or concept pages in the JavaScript track. |
| SQL: SELECT, WHERE, GROUP BY, JOINs (inner/left/right/full), subqueries, CTEs, window functions, basic indexing | **In progress.** All eight are in the SQL track being written now. |
| SQL via in-browser SQLite | **Playground, not yet built.** See BUILD-PLAN §5 and §8.6 below. |

Nothing in those two rows needs new planning. The rest is new.

### 8.2 New language tracks

**HTML & CSS** (~50 pages). Document structure, semantic elements, forms and
validation, the box model, flexbox, grid, positioning, specificity and the
cascade, custom properties, media and container queries, transitions and
animations, responsive images.
*Verification:* no runner today. Needs either a headless-browser runner that
asserts computed styles, or pages that render live in an iframe. Decide
before writing — these would otherwise be the first unverified pages here.

**TypeScript** (~45 pages). Structural typing, primitives and literals,
unions and narrowing, interfaces vs type aliases, generics, utility types,
`unknown` vs `any`, declaration files, strictness flags, and the gap between
compile-time and runtime.
*Verification:* straightforward. Add a `typescript` runner that compiles with
`tsc --noEmit` and runs the emitted JS. Type *errors* are the interesting
output on many of these pages, and those are exactly checkable.

**k6** (~15 pages). Load-testing scripts, virtual users, stages and ramping,
thresholds, checks vs assertions, scenarios, reading the summary output,
correlating with server metrics.
*Verification:* needs the k6 binary, which is not installed. Either install
it on the build machine or mark the track transcript-only and say so on the
pages. **Do not publish invented k6 output.**

### 8.3 Computer science core

**Big-O notation** (~12 pages). Time and space complexity, the growth classes
side by side with measured timings, best/average/worst, amortised cost, why
constants matter in practice, reading a complexity off code.

**Data structures** (~24 pages). Arrays and dynamic arrays, linked lists
(singly, doubly), stacks, queues and deques, hash maps and collision
handling, binary search trees, AVL/balancing, heaps and priority queues,
graphs (adjacency list vs matrix).

**Algorithms and patterns** (~22 pages). Binary search and binary search on
the answer, merge sort, quicksort, heapsort, two pointers, sliding window,
BFS, DFS, Dijkstra, introductory dynamic programming (1-D and grid).

*Verification:* excellent. All three are pure Python or JavaScript, so every
structure can be implemented, exercised and timed by the existing runner.
These overlap heavily with section 6 (problem/practice) — build the
structures and algorithms here and have the practice track link to them
rather than re-explain them.

### 8.4 The web platform

**HTTP, REST and APIs** (~18 pages). Methods and their semantics, status
codes with 200, 401, 403, 404, 429 and 500 each treated properly, headers,
content negotiation, caching headers, CORS, cookies vs localStorage vs
sessionStorage, JSON and its limits, idempotency, pagination, versioning.
*Verification:* good. The CORS error page already proves the pattern — start
a real node:http server in the example and show real status codes and real
headers.

**Auth and security basics** (~16 pages). What a JWT actually is
(header/payload/signature, decoded by hand), signing vs encryption, OAuth 2
and OIDC flows conceptually, session cookies vs tokens, XSS and its three
kinds, CSRF and why SameSite changed it, SQL injection and parameterised
queries, password hashing, secrets handling.
*Verification:* good. A JWT can be built and verified in Node with `crypto`;
SQL injection can be demonstrated against the real SQLite runner, showing the
unsafe string-concatenation version actually succeeding and the parameterised
version refusing. **Defensive framing only** — show the attack to show the fix.

**Web performance and accessibility** (~18 pages). Core Web Vitals, lazy
loading, debouncing vs throttling with a live scroll and typing counter, the
critical path and render blocking, image formats and sizing, caching and
immutable assets, ARIA roles and when not to use them, keyboard navigation
and focus order, colour contrast with a working checker, screen-reader basics.
*Verification:* mixed. Contrast ratios and debounce/throttle logic are pure
functions and fully checkable. The interactive demos are browser widgets and
belong with the playground work.
*Note:* `docs/PERFORMANCE.md` already records this site's own measured work
and is the obvious source for several of these pages.

### 8.5 Working with AI coding tools

(~12 pages). Writing a specification an AI can act on, giving it the context
it cannot infer, spotting subtle hallucinations in generated code, the
failure modes that look correct, reviewing a diff rather than a file,
generating unit tests worth keeping, when to reject output entirely, and
verification as the thing that makes any of it safe.

Worth doing well, and unusually credible from this site: the whole build is
an argument for it. Roughly one in eight examples written for the Python and
JavaScript tracks was wrong until it was executed, and every correction is in
the git history. That is primary evidence, not an opinion, and no competitor
has it.

### 8.6 Browser APIs — zero-backend superpowers

(~16 pages, all runnable on the page). localStorage and IndexedDB, Web
Workers, Canvas 2D, Drag and Drop, Intersection Observer, Web Audio,
Clipboard, plus File/Blob, fetch streaming and AbortController.

*Verification:* this is the one group the Node/Python runner fundamentally
cannot execute — these APIs exist only in a browser. Two options, and the
choice should be made once for all of them:

1. **Live demos.** Each page embeds a working widget. Honest, far better for
   the reader, and the strongest thing on the site. Costs real JavaScript per
   page, and `script-src 'self'` means no inline handlers.
2. **Headless-browser verification.** Drive Chrome over the DevTools protocol
   at build time and assert the result, which this estate already does for
   screenshots. Keeps the "every example was run" promise literally true.

Doing both is the right answer: the widget is the page, the headless run is
the check. This is the same infrastructure the SQL playground needs, so build
it once and both land together.

### 8.7 Revised totals

| Group | Pages |
|---|---|
| Original plan (sections 1-6) | ~450 |
| HTML & CSS | ~50 |
| TypeScript | ~45 |
| k6 | ~15 |
| Big-O, data structures, algorithms | ~58 |
| HTTP/REST, auth and security | ~34 |
| Performance and accessibility | ~18 |
| AI coding tools | ~12 |
| Browser APIs | ~16 |
| **New total** | **~700** |

At 8-12 reviewed pages a week that is **well over a year** of writing. The
scope is now large enough that sequencing matters more than the list does.

### 8.8 Suggested order, and why

1. **Finish SQL** (in progress). Highest search demand of anything open.
2. **HTTP/REST and auth/security.** Fully verifiable with the existing runner
   via real local servers, high search demand, nothing new to build.
3. **Big-O, data structures, algorithms.** Fully verifiable, and it unlocks
   the problem/practice track instead of duplicating it.
4. **Browser APIs and the SQL playground together.** One piece of
   infrastructure serves both, and it is the site's biggest differentiator
   once it exists.
5. **TypeScript**, once the tsc runner is written.
6. **HTML & CSS**, after the headless-browser runner from step 4 exists —
   that is what makes these pages verifiable rather than asserted.
7. **AI coding tools.** Cheap to write, credible from this project, and a good
   candidate to bring forward if something else stalls.
8. **k6** last: it needs a binary on the build machine and has the smallest
   audience of the group.

**The constraint to hold on to:** every page here carries a "code tested"
badge. Three of these groups cannot satisfy that with today's tooling —
HTML/CSS, browser APIs and k6. Either build the runner first, or drop the
badge on those pages and say plainly why. Publishing an unverified result
under a badge that claims otherwise would cost more than the pages are worth.
