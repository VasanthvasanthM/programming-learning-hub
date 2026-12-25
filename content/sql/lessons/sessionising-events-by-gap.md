---
title: Sessionising events by gap
description: Splitting a stream of events into sessions when the gap exceeds a threshold, with LAG to measure the gap and a running sum to turn breaks into session ids.
kind: lesson
track: sql
block: J · Interview queries
order: 82
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Use LAG to get each event's gap from the previous one, mark a 1 where the gap exceeds the timeout, then take a running SUM of those markers — the cumulative total is the session number.
faq:
  - question: Why does a running SUM produce session ids?
    answer: Because each marker increments the total exactly once, at a session boundary. Every event between two boundaries therefore shares the same cumulative value, which is the session it belongs to.
  - question: What timeout should I use?
    answer: Thirty minutes is the web-analytics convention, inherited from Google Analytics. It is a convention rather than a fact, and the right value depends on what a "visit" means for your product.
  - question: Is this the same as gaps and islands?
    answer: The same mechanism with a different boundary rule. Gaps and islands splits where a sequence skips; sessionising splits where a time gap exceeds a threshold.
  - question: How do I make session ids globally unique rather than per user?
    answer: Concatenate the user id with the session number, or use DENSE_RANK over the pair. A bare running sum restarts at 1 for every user.
---

Turning a stream of events into visits. The same pattern underlies web
analytics, call grouping, trip detection and anything else where "a thing"
is defined by a pause.

```sql setup
CREATE TABLE page_views (
    id      INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    at      TEXT    NOT NULL,
    path    TEXT    NOT NULL
) STRICT;

INSERT INTO page_views (id, user_id, at, path) VALUES
    -- User 1: three pages, then a 2-hour gap, then two more
    (1, 1, '2026-05-01T09:00:00Z', '/'),
    (2, 1, '2026-05-01T09:04:00Z', '/pricing'),
    (3, 1, '2026-05-01T09:12:00Z', '/signup'),
    (4, 1, '2026-05-01T11:30:00Z', '/'),
    (5, 1, '2026-05-01T11:33:00Z', '/docs'),
    -- User 2: one long session with a 29-minute gap (under the threshold)
    (6, 2, '2026-05-01T14:00:00Z', '/'),
    (7, 2, '2026-05-01T14:29:00Z', '/blog'),
    (8, 2, '2026-05-01T14:40:00Z', '/blog/sql'),
    -- User 3: a single event
    (9, 3, '2026-05-02T08:00:00Z', '/');
```

```sql
SELECT user_id, at, path FROM page_views ORDER BY user_id, at;
```

```output
user_id | at                   | path
--------+----------------------+----------
1       | 2026-05-01T09:00:00Z | /
1       | 2026-05-01T09:04:00Z | /pricing
1       | 2026-05-01T09:12:00Z | /signup
1       | 2026-05-01T11:30:00Z | /
1       | 2026-05-01T11:33:00Z | /docs
2       | 2026-05-01T14:00:00Z | /
2       | 2026-05-01T14:29:00Z | /blog
2       | 2026-05-01T14:40:00Z | /blog/sql
3       | 2026-05-02T08:00:00Z | /
(9 rows)
```

With a 30-minute timeout the expected answer is: user 1 has two sessions, user
2 has one — the 29-minute gap is under the threshold — and user 3 has one.

Three steps, in one pass:

| Step | Expression |
| --- | --- |
| 1. The gap from the previous event | `LAG(at) OVER (PARTITION BY user_id ORDER BY at, id)` |
| 2. Mark a new session | `CASE WHEN prev IS NULL OR at - prev > timeout THEN 1 ELSE 0 END` |
| 3. Number the sessions | `SUM(marker) OVER (PARTITION BY user_id ORDER BY at, id ROWS UNBOUNDED PRECEDING)` |

:::warning
The `IS NULL` branch is required. Without it the **first** event of each user is
not marked, and session numbering starts at 0.
:::

:::note
A 30-minute timeout is a convention, not a measurement. Look at your own gap
distribution before accepting it.
:::

## Step 1: the gap from the previous event

```sql
SELECT user_id, at, path,
       LAG(at) OVER (PARTITION BY user_id ORDER BY at, id) AS previous_at,
       ROUND((julianday(at)
            - julianday(LAG(at) OVER (PARTITION BY user_id ORDER BY at, id)))
            * 24 * 60, 1) AS gap_minutes
FROM page_views
ORDER BY user_id, at;
```

```output
user_id | at                   | path      | previous_at          | gap_minutes
--------+----------------------+-----------+----------------------+------------
1       | 2026-05-01T09:00:00Z | /         | NULL                 | NULL
1       | 2026-05-01T09:04:00Z | /pricing  | 2026-05-01T09:00:00Z | 4.0
1       | 2026-05-01T09:12:00Z | /signup   | 2026-05-01T09:04:00Z | 8.0
1       | 2026-05-01T11:30:00Z | /         | 2026-05-01T09:12:00Z | 138.0
1       | 2026-05-01T11:33:00Z | /docs     | 2026-05-01T11:30:00Z | 3.0
2       | 2026-05-01T14:00:00Z | /         | NULL                 | NULL
2       | 2026-05-01T14:29:00Z | /blog     | 2026-05-01T14:00:00Z | 29.0
2       | 2026-05-01T14:40:00Z | /blog/sql | 2026-05-01T14:29:00Z | 11.0
3       | 2026-05-02T08:00:00Z | /         | NULL                 | NULL
(9 rows)
```

`LAG` gives the previous event's timestamp within the same user, and the
difference is the gap. The first event of each user has `NULL` — there is no
previous event, which is itself the start of a session.

Multiplying the Julian-day difference by `24 * 60` converts to minutes;
PostgreSQL would subtract timestamps directly and get an interval.

## Step 2: mark the boundaries

```sql
WITH gaps AS (
    SELECT user_id, at, path,
           (julianday(at)
          - julianday(LAG(at) OVER (PARTITION BY user_id ORDER BY at, id)))
          * 24 * 60 AS gap_minutes
    FROM page_views
)
SELECT user_id, at, path,
       ROUND(gap_minutes, 1) AS gap_minutes,
       CASE WHEN gap_minutes IS NULL OR gap_minutes > 30 THEN 1 ELSE 0 END AS is_new_session
FROM gaps
ORDER BY user_id, at;
```

```output
user_id | at                   | path      | gap_minutes | is_new_session
--------+----------------------+-----------+-------------+---------------
1       | 2026-05-01T09:00:00Z | /         | NULL        | 1
1       | 2026-05-01T09:04:00Z | /pricing  | 4.0         | 0
1       | 2026-05-01T09:12:00Z | /signup   | 8.0         | 0
1       | 2026-05-01T11:30:00Z | /         | 138.0       | 1
1       | 2026-05-01T11:33:00Z | /docs     | 3.0         | 0
2       | 2026-05-01T14:00:00Z | /         | NULL        | 1
2       | 2026-05-01T14:29:00Z | /blog     | 29.0        | 0
2       | 2026-05-01T14:40:00Z | /blog/sql | 11.0        | 0
3       | 2026-05-02T08:00:00Z | /         | NULL        | 1
(9 rows)
```

`is_new_session` is 1 on the first event of each user — `gap_minutes IS NULL`
— and on any event following a gap of more than 30 minutes.

**That `IS NULL` branch is not optional.** Without it the first event of each
user gets 0, and the running sum starts at 0 rather than 1.

## Step 3: a running sum makes session ids

```sql
WITH gaps AS (
    SELECT user_id, at, path, id,
           (julianday(at)
          - julianday(LAG(at) OVER (PARTITION BY user_id ORDER BY at, id)))
          * 24 * 60 AS gap_minutes
    FROM page_views
),
marked AS (
    SELECT user_id, at, path, id,
           CASE WHEN gap_minutes IS NULL OR gap_minutes > 30 THEN 1 ELSE 0 END AS is_new
    FROM gaps
)
SELECT user_id, at, path,
       SUM(is_new) OVER (PARTITION BY user_id ORDER BY at, id
                         ROWS UNBOUNDED PRECEDING) AS session_number
FROM marked
ORDER BY user_id, at;
```

```output
user_id | at                   | path      | session_number
--------+----------------------+-----------+---------------
1       | 2026-05-01T09:00:00Z | /         | 1
1       | 2026-05-01T09:04:00Z | /pricing  | 1
1       | 2026-05-01T09:12:00Z | /signup   | 1
1       | 2026-05-01T11:30:00Z | /         | 2
1       | 2026-05-01T11:33:00Z | /docs     | 2
2       | 2026-05-01T14:00:00Z | /         | 1
2       | 2026-05-01T14:29:00Z | /blog     | 1
2       | 2026-05-01T14:40:00Z | /blog/sql | 1
3       | 2026-05-02T08:00:00Z | /         | 1
(9 rows)
```

User 1 gets sessions 1 and 2; users 2 and 3 get session 1 only. That is the
expected answer.

The mechanism is worth stating plainly:

```text
is_new    1  0  0  1  0
running   1  1  1  2  2
          ^------^  ^--^
          session 1  session 2
```

Each marker increments the total exactly once, at a boundary. Every event
between two boundaries therefore shares a cumulative value — **a running sum
of boundaries is a session id**, with no self join and no procedural loop.

`ROWS UNBOUNDED PRECEDING` rather than the default frame, for the usual
reason: with two events at the same timestamp the default `RANGE` frame would
include both and give them the same, wrong, total.

## Session summaries

```sql
WITH gaps AS (
    SELECT user_id, at, path, id,
           (julianday(at)
          - julianday(LAG(at) OVER (PARTITION BY user_id ORDER BY at, id)))
          * 24 * 60 AS gap_minutes
    FROM page_views
),
sessions AS (
    SELECT user_id, at, path,
           SUM(CASE WHEN gap_minutes IS NULL OR gap_minutes > 30 THEN 1 ELSE 0 END)
               OVER (PARTITION BY user_id ORDER BY at, id ROWS UNBOUNDED PRECEDING)
               AS session_number
    FROM gaps
)
SELECT user_id, session_number,
       MIN(at)   AS started_at,
       MAX(at)   AS ended_at,
       COUNT(*)  AS page_views,
       ROUND((julianday(MAX(at)) - julianday(MIN(at))) * 24 * 60, 1) AS duration_minutes,
       GROUP_CONCAT(path, ' > ') AS journey
FROM sessions
GROUP BY user_id, session_number
ORDER BY user_id, session_number;
```

```output
user_id | session_number | started_at           | ended_at             | page_views | duration_minutes | journey
--------+----------------+----------------------+----------------------+------------+------------------+-----------------------
1       | 1              | 2026-05-01T09:00:00Z | 2026-05-01T09:12:00Z | 3          | 12.0             | / > /pricing > /signup
1       | 2              | 2026-05-01T11:30:00Z | 2026-05-01T11:33:00Z | 2          | 3.0              | / > /docs
2       | 1              | 2026-05-01T14:00:00Z | 2026-05-01T14:40:00Z | 3          | 40.0             | / > /blog > /blog/sql
3       | 1              | 2026-05-02T08:00:00Z | 2026-05-02T08:00:00Z | 1          | 0.0              | /
(4 rows)
```

Four sessions with their bounds, length, page count and path. Once the session
id exists this is an ordinary `GROUP BY` — which is the whole point of
computing the id rather than detecting sessions some other way.

User 3's session has a duration of 0 minutes, because it contains one event.
That is correct and worth distinguishing from a session that genuinely lasted
less than a minute; the `page_views` column is what tells them apart.

## Globally unique session ids

```sql
WITH gaps AS (
    SELECT user_id, at, id,
           (julianday(at)
          - julianday(LAG(at) OVER (PARTITION BY user_id ORDER BY at, id)))
          * 24 * 60 AS gap_minutes
    FROM page_views
),
sessions AS (
    SELECT user_id, at,
           SUM(CASE WHEN gap_minutes IS NULL OR gap_minutes > 30 THEN 1 ELSE 0 END)
               OVER (PARTITION BY user_id ORDER BY at, id ROWS UNBOUNDED PRECEDING)
               AS session_number
    FROM gaps
)
SELECT user_id, session_number,
       user_id || '-' || session_number AS session_key,
       DENSE_RANK() OVER (ORDER BY user_id, session_number) AS global_session_id,
       COUNT(*) AS views
FROM sessions
GROUP BY user_id, session_number
ORDER BY global_session_id;
```

```output
user_id | session_number | session_key | global_session_id | views
--------+----------------+-------------+-------------------+------
1       | 1              | 1-1         | 1                 | 3
1       | 2              | 1-2         | 2                 | 2
2       | 1              | 2-1         | 3                 | 3
3       | 1              | 3-1         | 4                 | 1
(4 rows)
```

The running sum restarts at 1 for each user, so `session_number` alone is not
unique. Either concatenate it with the user id — cheap, readable, and what
most pipelines do — or `DENSE_RANK` the pair into a single integer.

## The threshold is a decision

```sql
WITH gaps AS (
    SELECT user_id, at, id,
           (julianday(at)
          - julianday(LAG(at) OVER (PARTITION BY user_id ORDER BY at, id)))
          * 24 * 60 AS gap_minutes
    FROM page_views
),
thresholds(minutes) AS (VALUES (5), (15), (30), (60), (180))
SELECT t.minutes AS timeout_minutes,
       SUM(CASE WHEN g.gap_minutes IS NULL OR g.gap_minutes > t.minutes
                THEN 1 ELSE 0 END) AS sessions
FROM thresholds AS t
CROSS JOIN gaps AS g
GROUP BY t.minutes
ORDER BY t.minutes;
```

```output
timeout_minutes | sessions
----------------+---------
5               | 7
15              | 5
30              | 4
60              | 4
180             | 3
(5 rows)
```

The same data yields anywhere from six sessions to three depending on the
timeout. **There is no correct value** — 30 minutes is the Google Analytics
convention and nothing more — so the number should be chosen from what a
"visit" means for the product and then written down.

This table is the useful artefact: it shows how sensitive the metric is to a
parameter that often gets picked by default.

## Why it works

Sessionising is [gaps and islands](/sql/gaps-and-islands/) with a different
boundary rule, and recognising that is most of the insight.

Both problems have the same shape: a stream of ordered rows, a rule for when
one group ends and the next begins, and a need to label each row with its
group. Gaps and islands splits where a sequence skips a value; sessionising
splits where a time difference exceeds a threshold. The labelling mechanism is
identical.

The running sum is what does the labelling, and the reason it works is that
**addition is monotonic and increments only on the marked rows**. A cumulative
sum over a column of 0s and 1s is constant between the 1s and increases by
exactly one at each — which is precisely the behaviour a group id needs. No
other arithmetic produces that for free.

The three steps are also independent in a useful way. `LAG` computes a
property of each row relative to its predecessor; the `CASE` converts that
property into a boolean boundary; the running sum converts boundaries into
labels. Changing the rule for what starts a new session means changing only
the middle step — a gap in time, a change in device, a new day, a visit to a
particular page — and the rest of the query is unaffected.

That separation is why the pattern is worth learning as three steps rather
than as one query. The middle step is the only part that encodes your
definition of a session, and everything else is mechanism.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Forgetting the `IS NULL` branch | The first event of each user is unmarked, so numbering starts at 0 | `prev IS NULL OR ...` |
| No `PARTITION BY user_id` | One user's last event and another's first look like a continuation | Partition everywhere |
| Leaving the default window frame | Simultaneous events share a running total and land in the same session | `ROWS UNBOUNDED PRECEDING` |
| Comparing timestamps as text across formats | The ordering must be right before `LAG` means anything | Store comparable timestamps |
| Treating `session_number` as globally unique | It restarts per user | Key it as (user, session) |
| Picking 30 minutes without asking | It is a convention, not a measurement | Look at the gap distribution |

## Practice

<details><summary>Produce a session report with entry and exit pages, duration, and a flag for single-page sessions.</summary>

```sql
WITH gaps AS (
    SELECT user_id, at, path, id,
           (julianday(at)
          - julianday(LAG(at) OVER (PARTITION BY user_id ORDER BY at, id)))
          * 24 * 60 AS gap_minutes
    FROM page_views
),
sessions AS (
    SELECT user_id, at, path, id,
           SUM(CASE WHEN gap_minutes IS NULL OR gap_minutes > 30 THEN 1 ELSE 0 END)
               OVER (PARTITION BY user_id ORDER BY at, id ROWS UNBOUNDED PRECEDING)
               AS session_number
    FROM gaps
),
ordered AS (
    SELECT user_id, session_number, at, path,
           ROW_NUMBER() OVER (PARTITION BY user_id, session_number ORDER BY at ASC,  id ASC)  AS rn_first,
           ROW_NUMBER() OVER (PARTITION BY user_id, session_number ORDER BY at DESC, id DESC) AS rn_last
    FROM sessions
)
SELECT user_id || '-' || session_number AS session_key,
       MIN(at) AS started_at,
       ROUND((julianday(MAX(at)) - julianday(MIN(at))) * 24 * 60, 1) AS minutes,
       COUNT(*) AS views,
       MAX(CASE WHEN rn_first = 1 THEN path END) AS entry_page,
       MAX(CASE WHEN rn_last  = 1 THEN path END) AS exit_page,
       CASE WHEN COUNT(*) = 1 THEN 'bounce' END  AS note
FROM ordered
GROUP BY user_id, session_number
ORDER BY user_id, session_number;
```

```output
session_key | started_at           | minutes | views | entry_page | exit_page | note
------------+----------------------+---------+-------+------------+-----------+-------
1-1         | 2026-05-01T09:00:00Z | 12.0    | 3     | /          | /signup   | NULL
1-2         | 2026-05-01T11:30:00Z | 3.0     | 2     | /          | /docs     | NULL
2-1         | 2026-05-01T14:00:00Z | 40.0    | 3     | /          | /blog/sql | NULL
3-1         | 2026-05-02T08:00:00Z | 0.0     | 1     | /          | /         | bounce
(4 rows)
```

Four sessions, each with where the visitor arrived, where they left, and
whether they bounced.

The entry and exit pages use the two-row-numbers pivot from the
[first and last event](/sql/first-and-last-event/) page, now partitioned by
`(user_id, session_number)` rather than by user — which is the composite key
the sessionising step created. That composability is the payoff: once a
session id exists, every per-session question is the same query you would
write per user.

```text
PARTITION BY user_id, session_number   the session is now a first-class group
rn_first / rn_last                     both ends, with reversed tie-breaks
COUNT(*) = 1                           a bounce, by the usual definition
```

User 3's single view is flagged as a bounce, and user 1's two sessions are
reported separately — `/` → `/signup` and then `/` → `/docs`. Treating those
as one visit, which is what a query without sessionising would do, would
report a single four-page journey that never happened.

</details>

:::keypoints
- `LAG` for the gap, a `CASE` to mark a new session, a running `SUM` to number them.
- The first event of each user must be marked, which is what the `IS NULL` branch does.
- `PARTITION BY user_id` belongs on **every** window in the query.
- Use an explicit `ROWS` frame, or simultaneous events merge.
- The session number restarts per user — it is not a global id.
:::
