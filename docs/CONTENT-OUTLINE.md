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
