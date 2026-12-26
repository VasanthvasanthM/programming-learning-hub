---
title: Grouping events into sessions
description: Turning a raw click stream into sessions with a 30-minute idle rule, why the running sum is required, and what a session of one event really means.
kind: lesson
track: sql
block: J · Interview queries
order: 82
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Compare each event to the previous one with LAG. Score a 1 when the gap exceeds the timeout, then take a running SUM of those scores to get a session number. Grouping by that number gives one row per session.
faq:
  - question: Why a running SUM rather than just the flag?
    answer: The flag only marks where sessions begin. A running sum turns a sequence of boundary markers into a number that stays constant between them, which is what GROUP BY needs.
  - question: Why not subtract a row number, like gaps and islands?
    answer: Because the events are not evenly spaced. That trick needs a sequence advancing by exactly one; a timeout is a threshold, and a threshold has to be compared.
  - question: What timeout should I use?
    answer: Thirty minutes is the web-analytics convention, not a fact. The number belongs to the product, and a session table built on it should record which value produced it.
  - question: Does a single event count as a session?
    answer: Yes. A visitor who loaded one page and left had a session of one event and zero duration, and dropping those overstates every average you compute afterwards.
---

**Difficulty: Hard** · Needs: `LAG`, a running `SUM`, a threshold

The analytics table has one row per click. Product wants sessions: how many
visits, how long each lasted, and how many pages were seen.

## The problem

| Rule | Why it is there |
| --- | --- |
| A gap over 30 minutes starts a new session | The industry convention, and a decision |
| Sessions belong to one visitor | Two visitors' clicks must not merge |
| A single click is a session | A bounce is a visit that happened |
| Duration is first click to last | Not to the end of the timeout |

## The data

```sql setup
CREATE TABLE click (
    id         INTEGER PRIMARY KEY,
    visitor    TEXT NOT NULL,
    page       TEXT NOT NULL,
    clicked_at TEXT NOT NULL
) STRICT;

INSERT INTO click (id, visitor, page, clicked_at) VALUES
    -- v1: a session of four, then a gap of 2h, then a session of two
    (1,  'v1', '/',          '2026-07-02T09:00:00'),
    (2,  'v1', '/pricing',   '2026-07-02T09:04:00'),
    (3,  'v1', '/pricing',   '2026-07-02T09:06:00'),
    (4,  'v1', '/signup',    '2026-07-02T09:29:00'),
    (5,  'v1', '/',          '2026-07-02T11:30:00'),
    (6,  'v1', '/docs',      '2026-07-02T11:33:00'),
    -- v2: a bounce, then much later another bounce
    (7,  'v2', '/blog',      '2026-07-02T10:15:00'),
    (8,  'v2', '/blog',      '2026-07-02T14:50:00'),
    -- v3: clicks exactly 30 minutes apart, twice
    (9,  'v3', '/',          '2026-07-02T08:00:00'),
    (10, 'v3', '/features',  '2026-07-02T08:30:00'),
    (11, 'v3', '/features',  '2026-07-02T09:00:00'),
    -- v4: two clicks in the same second
    (12, 'v4', '/',          '2026-07-02T12:00:00'),
    (13, 'v4', '/cart',      '2026-07-02T12:00:00');
```

```sql
SELECT visitor, COUNT(*) AS clicks,
       MIN(clicked_at) AS first_click,
       MAX(clicked_at) AS last_click
FROM click GROUP BY visitor ORDER BY visitor;
```

```output
visitor | clicks | first_click         | last_click
--------+--------+---------------------+--------------------
v1      | 6      | 2026-07-02T09:00:00 | 2026-07-02T11:33:00
v2      | 2      | 2026-07-02T10:15:00 | 2026-07-02T14:50:00
v3      | 3      | 2026-07-02T08:00:00 | 2026-07-02T09:00:00
v4      | 2      | 2026-07-02T12:00:00 | 2026-07-02T12:00:00
(4 rows)
```

Visitor 3 is the awkward one. Its clicks are exactly 30 minutes apart, which
the rule has to decide rather than guess at.

:::syntax
```sql
SELECT visitor, session_no, COUNT(*), MIN(clicked_at), MAX(clicked_at)
FROM (
    SELECT visitor, clicked_at,
           SUM(is_new) OVER (PARTITION BY visitor ORDER BY clicked_at) AS session_no
    FROM (
        SELECT visitor, clicked_at,
               CASE WHEN strftime('%s', clicked_at)
                       - strftime('%s', LAG(clicked_at) OVER w) > 1800
                    OR LAG(clicked_at) OVER w IS NULL
                    THEN 1 ELSE 0 END AS is_new
        FROM click
        WINDOW w AS (PARTITION BY visitor ORDER BY clicked_at)
    )
)
GROUP BY visitor, session_no;
```

"Mark the boundaries, then add them up."
:::

## Step 1: the gap to the previous click

```sql
SELECT visitor, substr(clicked_at, 12, 5) AS at, page,
       strftime('%s', clicked_at)
         - strftime('%s', LAG(clicked_at) OVER (PARTITION BY visitor ORDER BY clicked_at, id))
         AS gap_seconds
FROM click
ORDER BY visitor, clicked_at, id;
```

```output
visitor | at    | page      | gap_seconds
--------+-------+-----------+------------
v1      | 09:00 | /         | NULL
v1      | 09:04 | /pricing  | 240
v1      | 09:06 | /pricing  | 120
v1      | 09:29 | /signup   | 1380
v1      | 11:30 | /         | 7260
v1      | 11:33 | /docs     | 180
v2      | 10:15 | /blog     | NULL
v2      | 14:50 | /blog     | 16500
v3      | 08:00 | /         | NULL
v3      | 08:30 | /features | 1800
v3      | 09:00 | /features | 1800
v4      | 12:00 | /         | NULL
v4      | 12:00 | /cart     | 0
(13 rows)
```

`LAG` reaches back one row inside each visitor. A visitor's first click has
nothing behind it and gets `NULL`. That is the correct answer to "how long
since the previous click" when there was none.

`strftime('%s', …)` converts to Unix seconds so the subtraction is integer
arithmetic. `julianday` would work too and return a float, which then needs a
tolerance when compared against a threshold.

## Step 2: mark the boundaries

```sql
SELECT visitor, substr(clicked_at, 12, 5) AS at,
       strftime('%s', clicked_at) - strftime('%s', LAG(clicked_at) OVER w) AS gap_seconds,
       CASE
           WHEN LAG(clicked_at) OVER w IS NULL THEN 1
           WHEN strftime('%s', clicked_at) - strftime('%s', LAG(clicked_at) OVER w) > 1800
                THEN 1
           ELSE 0
       END AS is_new_session
FROM click
WINDOW w AS (PARTITION BY visitor ORDER BY clicked_at, id)
ORDER BY visitor, clicked_at, id;
```

```output
visitor | at    | gap_seconds | is_new_session
--------+-------+-------------+---------------
v1      | 09:00 | NULL        | 1
v1      | 09:04 | 240         | 0
v1      | 09:06 | 120         | 0
v1      | 09:29 | 1380        | 0
v1      | 11:30 | 7260        | 1
v1      | 11:33 | 180         | 0
v2      | 10:15 | NULL        | 1
v2      | 14:50 | 16500       | 1
v3      | 08:00 | NULL        | 1
v3      | 08:30 | 1800        | 0
v3      | 09:00 | 1800        | 0
v4      | 12:00 | NULL        | 1
v4      | 12:00 | 0           | 0
(13 rows)
```

Six boundaries for thirteen clicks. Four of them are the four visitors' first
clicks, which are boundaries by definition. The other two are real gaps: v1's
two hours and v2's four and a half.

The `IS NULL` branch is written out rather than left to fall through. A
comparison against `NULL` is unknown, so `ELSE 0` would be reached anyway —
but by accident. The first click of a visit genuinely does start a session.

:::warning
`> 1800` and `>= 1800` are different rules, and visitor 3 is in the data to
show it. Clicks exactly 30 minutes apart are one session under `>` and three
separate ones under `>=`.
:::

## Step 3: the running sum

```sql
SELECT visitor, substr(clicked_at, 12, 5) AS at, page, is_new_session,
       SUM(is_new_session) OVER (PARTITION BY visitor ORDER BY clicked_at, id)
         AS session_no
FROM (
    SELECT visitor, clicked_at, page, id,
           CASE
               WHEN LAG(clicked_at) OVER w IS NULL THEN 1
               WHEN strftime('%s', clicked_at) - strftime('%s', LAG(clicked_at) OVER w) > 1800
                    THEN 1
               ELSE 0
           END AS is_new_session
    FROM click
    WINDOW w AS (PARTITION BY visitor ORDER BY clicked_at, id)
)
ORDER BY visitor, clicked_at, id;
```

```output
visitor | at    | page      | is_new_session | session_no
--------+-------+-----------+----------------+-----------
v1      | 09:00 | /         | 1              | 1
v1      | 09:04 | /pricing  | 0              | 1
v1      | 09:06 | /pricing  | 0              | 1
v1      | 09:29 | /signup   | 0              | 1
v1      | 11:30 | /         | 1              | 2
v1      | 11:33 | /docs     | 0              | 2
v2      | 10:15 | /blog     | 1              | 1
v2      | 14:50 | /blog     | 1              | 2
v3      | 08:00 | /         | 1              | 1
v3      | 08:30 | /features | 0              | 1
v3      | 09:00 | /features | 0              | 1
v4      | 12:00 | /         | 1              | 1
v4      | 12:00 | /cart     | 0              | 1
(13 rows)
```

The running sum is what converts markers into a usable key. A 1 bumps the
number; a 0 leaves it where it is. Every click of a session therefore carries
the same `session_no`, and a different session carries a different one.

That is the step most often missed. The flag alone says *where* sessions
start, and `GROUP BY` cannot use that. It cannot group by "the rows after
this marker and before the next". The running sum turns the relationship into
a value sitting on each row.

:::note
The two windows cannot be merged into one. `LAG` has to run before the `SUM`
can add up its results, which is why this needs a subquery rather than two
window functions side by side.
:::

## The answer

```sql
WITH flagged AS (
    SELECT visitor, clicked_at, page, id,
           CASE
               WHEN LAG(clicked_at) OVER w IS NULL THEN 1
               WHEN strftime('%s', clicked_at) - strftime('%s', LAG(clicked_at) OVER w) > 1800
                    THEN 1
               ELSE 0
           END AS is_new_session
    FROM click
    WINDOW w AS (PARTITION BY visitor ORDER BY clicked_at, id)
),
sessioned AS (
    SELECT visitor, clicked_at, page,
           SUM(is_new_session) OVER (PARTITION BY visitor ORDER BY clicked_at, id)
             AS session_no
    FROM flagged
)
SELECT visitor, session_no,
       substr(MIN(clicked_at), 12, 5) AS started,
       substr(MAX(clicked_at), 12, 5) AS ended,
       COUNT(*)                       AS clicks,
       COUNT(DISTINCT page)           AS pages,
       (strftime('%s', MAX(clicked_at)) - strftime('%s', MIN(clicked_at))) / 60
         AS minutes
FROM sessioned
GROUP BY visitor, session_no
ORDER BY visitor, session_no;
```

```output
visitor | session_no | started | ended | clicks | pages | minutes
--------+------------+---------+-------+--------+-------+--------
v1      | 1          | 09:00   | 09:29 | 4      | 3     | 29
v1      | 2          | 11:30   | 11:33 | 2      | 2     | 3
v2      | 1          | 10:15   | 10:15 | 1      | 1     | 0
v2      | 2          | 14:50   | 14:50 | 1      | 1     | 0
v3      | 1          | 08:00   | 09:00 | 3      | 2     | 60
v4      | 1          | 12:00   | 12:00 | 2      | 2     | 0
(6 rows)
```

Six sessions. Read the interesting ones:

- **v1** split into two, 29 minutes and 3 minutes, because the gap between
  them was two hours.
- **v2** has two sessions of one click each. Both are bounces, four and a half
  hours apart, and both are real visits.
- **v3** is one session of an hour, because 30 minutes exactly does not exceed
  the 30-minute timeout.
- **v4** is one session of zero minutes — two clicks in the same second.

`clicks` and `pages` differ wherever a visitor reloaded or returned to a page.
v1's first session has four clicks across three distinct pages.

## The timeout is a parameter

```sql
WITH flagged AS (
    SELECT visitor, clicked_at, id,
           CASE
               WHEN LAG(clicked_at) OVER w IS NULL THEN 1
               WHEN strftime('%s', clicked_at) - strftime('%s', LAG(clicked_at) OVER w) >= 1800
                    THEN 1
               ELSE 0
           END AS is_new_session
    FROM click
    WINDOW w AS (PARTITION BY visitor ORDER BY clicked_at, id)
)
SELECT visitor,
       SUM(is_new_session) AS sessions_at_30min_inclusive
FROM flagged
GROUP BY visitor
ORDER BY visitor;
```

```output
visitor | sessions_at_30min_inclusive
--------+----------------------------
v1      | 2
v2      | 2
v3      | 3
v4      | 1
(4 rows)
```

One character changed, and visitor 3 now has three sessions instead of one.
Nothing else moved.

| Rule | v3's sessions |
| --- | --- |
| `> 1800` — a gap must exceed the timeout | 1 |
| `>= 1800` — a gap of exactly the timeout ends it | 3 |

Neither is wrong, and the difference only shows up on data that lands exactly
on the boundary. That is precisely the data a real click stream contains,
because 30-minute intervals come from polling, cron jobs and bots.

## Why it works

Sessionising is grouping by something the data does not contain. The clicks
know when they happened. They do not know which visit they belong to, so the
query computes it in three moves, each depending on the one before:

```text
1. LAG            how long since the previous click      (a comparison)
2. CASE           did that exceed the timeout?            (a boundary marker)
3. running SUM    how many boundaries so far?             (a group key)
```

The last step is the one with the insight in it. A running sum over a column
of 0s and 1s produces a step function: constant between the 1s, incrementing
at each one. That is exactly the shape of a group key, and it is why the
pattern generalises far past sessions. Any question of the form "group
consecutive rows until condition X" is this same three-step shape with a
different `CASE`.

```text
is_new   1  0  0  0    1  0       ← markers
SUM      1  1  1  1    2  2       ← key
         └─ session 1 ─┘ └─ 2 ─┘
```

Compare it with [gaps and islands](/sql/gaps-and-islands/), where subtracting
a row number does the same job. That trick needs the sequence to advance by
exactly one per row, so it suits consecutive days and not timestamps minutes
apart. The `CASE` form carries its rule explicitly, so it handles any rule at
all: a timeout, a change of value, a new referrer, a price moving more than
five percent.

The ordering inside both windows must match, tie-break included. v4's two
clicks share a timestamp. Without `, id` the two windows could order them
differently, putting a marker on one row and the sum that reads it on
another.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Using the flag as the group key | Every session collapses into two groups, 0 and 1 | Running `SUM` over the flag |
| `LAG` and `SUM` as sibling windows | The sum cannot see the flag; needs it computed first | A subquery or CTE |
| Omitting `PARTITION BY visitor` | One visitor's last click chains to the next visitor's first | Partition both windows |
| `julianday` differences against a threshold | Float comparison needs a tolerance | `strftime('%s', …)` integers |
| Dropping single-click sessions | Bounces vanish and every average is overstated | Keep them |
| No tie-break in the `ORDER BY` | Simultaneous events order differently in the two windows | End with the key |
| Treating 30 minutes as a fact | The boundary case silently changes the session count | Record the value used |

## Practice

<details><summary><strong>Medium.</strong> Report the session funnel: how many sessions reached the pricing page, and of those, how many reached signup.</summary>

Once the sessions exist, "did this session ever see page X" is a conditional
aggregate over the session's clicks.

```sql
WITH flagged AS (
    SELECT visitor, clicked_at, page, id,
           CASE
               WHEN LAG(clicked_at) OVER w IS NULL THEN 1
               WHEN strftime('%s', clicked_at) - strftime('%s', LAG(clicked_at) OVER w) > 1800
                    THEN 1
               ELSE 0
           END AS is_new_session
    FROM click
    WINDOW w AS (PARTITION BY visitor ORDER BY clicked_at, id)
),
sessioned AS (
    SELECT visitor, clicked_at, page,
           SUM(is_new_session) OVER (PARTITION BY visitor ORDER BY clicked_at, id) AS session_no
    FROM flagged
),
per_session AS (
    SELECT visitor, session_no,
           MAX(CASE WHEN page = '/pricing' THEN 1 ELSE 0 END) AS saw_pricing,
           MAX(CASE WHEN page = '/signup'  THEN 1 ELSE 0 END) AS saw_signup
    FROM sessioned
    GROUP BY visitor, session_no
)
SELECT COUNT(*)          AS sessions,
       SUM(saw_pricing)  AS reached_pricing,
       SUM(saw_signup)   AS reached_signup,
       ROUND(100.0 * SUM(saw_signup) / NULLIF(SUM(saw_pricing), 0), 1) AS pricing_to_signup_pct
FROM per_session;
```

```output
sessions | reached_pricing | reached_signup | pricing_to_signup_pct
---------+-----------------+----------------+----------------------
6        | 1               | 1              | 100.0
(1 row)
```

One session out of six reached pricing, and that same session reached signup.
A 100% conversion rate off one session is the right arithmetic and a useless
statistic. It is worth showing, because a funnel over small data produces
exactly this and somebody will quote it.

`MAX(CASE WHEN … THEN 1 ELSE 0 END)` is the "did this ever happen in the
group" idiom. `MAX` over a column of 0s and 1s is 1 if any row scored, so it
answers an existence question with an aggregate.

`NULLIF(…, 0)` guards the division. With no sessions reaching pricing the
denominator would be zero, and SQLite returns `NULL` for that rather than
erroring. The guard makes the `NULL` deliberate instead of accidental.

</details>

<details><summary><strong>Hard.</strong> Compare timeouts. Report how the session count for each visitor changes across 10, 30 and 60 minutes, in one query.</summary>

Three timeouts means three boundary rules evaluated over the same `LAG`. The
gap only has to be computed once.

```sql
WITH gaps AS (
    SELECT visitor,
           strftime('%s', clicked_at)
             - strftime('%s', LAG(clicked_at) OVER (PARTITION BY visitor ORDER BY clicked_at, id))
             AS gap_seconds
    FROM click
)
SELECT visitor,
       SUM(CASE WHEN gap_seconds IS NULL OR gap_seconds >  600 THEN 1 ELSE 0 END) AS at_10min,
       SUM(CASE WHEN gap_seconds IS NULL OR gap_seconds > 1800 THEN 1 ELSE 0 END) AS at_30min,
       SUM(CASE WHEN gap_seconds IS NULL OR gap_seconds > 3600 THEN 1 ELSE 0 END) AS at_60min
FROM gaps
GROUP BY visitor
ORDER BY visitor;
```

```output
visitor | at_10min | at_30min | at_60min
--------+----------+----------+---------
v1      | 3        | 2        | 2
v2      | 2        | 2        | 2
v3      | 3        | 1        | 1
v4      | 1        | 1        | 1
(4 rows)
```

Counting sessions needs no session numbers at all. Each marker starts exactly
one session, so summing the markers counts them directly. The running sum is
only needed to *group* by session.

Read v3 across the row: three sessions at a 10-minute timeout, one at 30, one
at 60. Its clicks are 30 minutes apart, so a shorter timeout splits them and
anything from 30 minutes up does not.

v1 goes 3, 2, 2. Its gaps are 4, 2, 23 and 121 minutes, so the 23-minute one
splits the first session at a 10-minute timeout and not at 30. Only the
two-hour gap survives all three.

The honest conclusion is that the timeout is not a detail. v3 is one visit or
three depending on a number somebody chose, and no amount of SQL resolves it.
That is the argument for storing the value alongside any session table you
build.

</details>

:::keypoints
- Three steps: `LAG` for the gap, `CASE` for the boundary, running `SUM` for the key.
- The running sum is the essential part — a flag alone cannot be grouped by.
- `LAG` must be computed in an inner query before the `SUM` can read it.
- Compare integer seconds from `strftime('%s', …)`, not `julianday` floats.
- `>` against `>=` changes the answer only on the boundary, which real data lands on.
- To count sessions, sum the markers; the running sum is only for grouping.
:::
