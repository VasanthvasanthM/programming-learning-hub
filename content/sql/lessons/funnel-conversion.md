---
title: Funnel conversion
description: Counting users through ordered steps, why a simple GROUP BY overstates every stage, and how to require that each step happened after the one before.
kind: lesson
track: sql
block: J · Interview queries
order: 79
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Find each user's first timestamp per step, then count users whose step N time exists and is after their step N-1 time. Counting each step independently overstates the funnel, because it includes users who did the steps out of order.
faq:
  - question: Why is counting each step separately wrong?
    answer: It counts anybody who ever did a step, including users who reached step 3 without step 2, or did them in the wrong order. A funnel is about sequence, not membership.
  - question: Should a funnel use the first or last occurrence of each step?
    answer: The first, almost always. A funnel measures progression, and a user's first visit to a step is when they progressed to it.
  - question: How do I add a time limit between steps?
    answer: Compare the timestamps rather than merely requiring existence — step N within 7 days of step N-1, say. The structure does not change, only the condition.
  - question: Can I do this with window functions instead?
    answer: Yes, with conditional MIN per user. The pivot-to-columns shape is usually clearer because a funnel has a fixed, known list of steps.
---

Every product analytics question is this query, and the naive version flatters
the numbers.

```sql setup
CREATE TABLE events (
    id      INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    step    TEXT    NOT NULL,
    at      TEXT    NOT NULL
) STRICT;

INSERT INTO events (id, user_id, step, at) VALUES
    -- 1: the full funnel, in order
    (1, 1, 'visit',    '2026-04-01T09:00:00Z'),
    (2, 1, 'signup',   '2026-04-01T09:05:00Z'),
    (3, 1, 'checkout', '2026-04-02T11:00:00Z'),
    (4, 1, 'purchase', '2026-04-02T11:10:00Z'),
    -- 2: stops at signup
    (5, 2, 'visit',    '2026-04-01T10:00:00Z'),
    (6, 2, 'signup',   '2026-04-01T10:30:00Z'),
    -- 3: visit only
    (7, 3, 'visit',    '2026-04-03T08:00:00Z'),
    -- 4: purchased, but signed up AFTER checking out — out of order
    (8,  4, 'visit',    '2026-04-04T12:00:00Z'),
    (9,  4, 'checkout', '2026-04-04T12:05:00Z'),
    (10, 4, 'signup',   '2026-04-04T12:20:00Z'),
    (11, 4, 'purchase', '2026-04-04T12:25:00Z'),
    -- 5: a purchase with no visit recorded at all
    (12, 5, 'signup',   '2026-04-05T14:00:00Z'),
    (13, 5, 'purchase', '2026-04-05T14:30:00Z');
```

```sql
SELECT user_id, step, at FROM events ORDER BY user_id, at;
```

```output
user_id | step     | at
--------+----------+---------------------
1       | visit    | 2026-04-01T09:00:00Z
1       | signup   | 2026-04-01T09:05:00Z
1       | checkout | 2026-04-02T11:00:00Z
1       | purchase | 2026-04-02T11:10:00Z
2       | visit    | 2026-04-01T10:00:00Z
2       | signup   | 2026-04-01T10:30:00Z
3       | visit    | 2026-04-03T08:00:00Z
4       | visit    | 2026-04-04T12:00:00Z
4       | checkout | 2026-04-04T12:05:00Z
4       | signup   | 2026-04-04T12:20:00Z
4       | purchase | 2026-04-04T12:25:00Z
5       | signup   | 2026-04-05T14:00:00Z
5       | purchase | 2026-04-05T14:30:00Z
(13 rows)
```

Users 4 and 5 are the interesting ones: **one did the steps out of order, the
other skipped a step entirely.** A funnel that counts them as converted is
reporting a sequence that never happened.

A funnel is about **sequence**, not membership. Counting each step independently
can report more purchases than checkouts.

| Step | Why |
| --- | --- |
| 1. Each user's **first** timestamp per step | `MIN`, not `MAX` — a returning user's later event breaks their own ordering |
| 2. Step N exists **and is after** step N−1 | That is what makes it a funnel |
| 3. Check every earlier step, not just the adjacent one | Otherwise out-of-order users rejoin and the funnel widens |
| 4. `NULLIF` on the divisor | A step nobody reached is a division by zero |

:::warning
`NULL > NULL` is unknown, so a missing earlier step must be checked explicitly —
it does not count as "passed".
:::

## The naive answer

```sql
SELECT step, COUNT(DISTINCT user_id) AS users
FROM events
GROUP BY step
ORDER BY CASE step WHEN 'visit' THEN 1 WHEN 'signup' THEN 2
                   WHEN 'checkout' THEN 3 ELSE 4 END;
```

```output
step     | users
---------+------
visit    | 4
signup   | 4
checkout | 2
purchase | 3
(4 rows)
```

Read it as a funnel and it says 4 visited, 4 signed up, 2 checked out, 3
purchased — **more purchases than checkouts**, which is impossible in a funnel
and is the tell that the query is not measuring one.

The problem is that `GROUP BY step` asks "who ever did this step", not "who
reached this step". Those differ whenever a user skips or reorders.

## First occurrence per step

```sql
SELECT user_id,
       MIN(CASE WHEN step = 'visit'    THEN at END) AS visited_at,
       MIN(CASE WHEN step = 'signup'   THEN at END) AS signed_up_at,
       MIN(CASE WHEN step = 'checkout' THEN at END) AS checkout_at,
       MIN(CASE WHEN step = 'purchase' THEN at END) AS purchased_at
FROM events
GROUP BY user_id
ORDER BY user_id;
```

```output
user_id | visited_at           | signed_up_at         | checkout_at          | purchased_at
--------+----------------------+----------------------+----------------------+---------------------
1       | 2026-04-01T09:00:00Z | 2026-04-01T09:05:00Z | 2026-04-02T11:00:00Z | 2026-04-02T11:10:00Z
2       | 2026-04-01T10:00:00Z | 2026-04-01T10:30:00Z | NULL                 | NULL
3       | 2026-04-03T08:00:00Z | NULL                 | NULL                 | NULL
4       | 2026-04-04T12:00:00Z | 2026-04-04T12:20:00Z | 2026-04-04T12:05:00Z | 2026-04-04T12:25:00Z
5       | NULL                 | 2026-04-05T14:00:00Z | NULL                 | 2026-04-05T14:30:00Z
(5 rows)
```

One row per user, with the first time they hit each step. This is the pivot
from the [rows into columns](/sql/pivot-rows-to-columns/) page, and it is the
right intermediate shape for a funnel because every subsequent condition is a
comparison between two of these columns.

Note `MIN` rather than `MAX`: a funnel measures progression, so the moment a
user *first* reached a step is what matters.

## The answer

```sql
WITH firsts AS (
    SELECT user_id,
           MIN(CASE WHEN step = 'visit'    THEN at END) AS t_visit,
           MIN(CASE WHEN step = 'signup'   THEN at END) AS t_signup,
           MIN(CASE WHEN step = 'checkout' THEN at END) AS t_checkout,
           MIN(CASE WHEN step = 'purchase' THEN at END) AS t_purchase
    FROM events
    GROUP BY user_id
),
reached AS (
    SELECT
        1 AS visited,
        CASE WHEN t_signup   > t_visit    THEN 1 ELSE 0 END AS signed_up,
        CASE WHEN t_signup   > t_visit
              AND t_checkout > t_signup   THEN 1 ELSE 0 END AS checked_out,
        CASE WHEN t_signup   > t_visit
              AND t_checkout > t_signup
              AND t_purchase > t_checkout THEN 1 ELSE 0 END AS purchased
    FROM firsts
    WHERE t_visit IS NOT NULL
)
SELECT SUM(visited)     AS visited,
       SUM(signed_up)   AS signed_up,
       SUM(checked_out) AS checked_out,
       SUM(purchased)   AS purchased
FROM reached;
```

```output
visited | signed_up | checked_out | purchased
--------+-----------+-------------+----------
4       | 3         | 1           | 1
(1 row)
```

A funnel that only ever narrows: 4, 3, 1, 1.

The three users the naive query over-counted are now handled correctly:

```text
user 4   signed up AFTER checkout, so checked_out is 0 — the sequence
         visit -> signup -> checkout never happened
user 5   no visit at all, so excluded by the WHERE
user 2   reached signup and stopped, which is the honest answer
```

Each condition carries **all** the earlier conditions, which is what makes the
counts monotonic. Testing only `t_checkout > t_signup` would let user 4 back
in at the checkout stage while excluding them at signup — a funnel that widens
in the middle.

## A long form that is easier to read

Repeating the conditions gets unwieldy past four steps. Carrying a "furthest
step reached" value scales better:

```sql
WITH firsts AS (
    SELECT user_id,
           MIN(CASE WHEN step = 'visit'    THEN at END) AS t_visit,
           MIN(CASE WHEN step = 'signup'   THEN at END) AS t_signup,
           MIN(CASE WHEN step = 'checkout' THEN at END) AS t_checkout,
           MIN(CASE WHEN step = 'purchase' THEN at END) AS t_purchase
    FROM events
    GROUP BY user_id
),
depth AS (
    SELECT user_id,
           CASE
               WHEN t_visit IS NULL                   THEN 0
               WHEN t_signup   IS NULL OR t_signup   <= t_visit    THEN 1
               WHEN t_checkout IS NULL OR t_checkout <= t_signup   THEN 2
               WHEN t_purchase IS NULL OR t_purchase <= t_checkout THEN 3
               ELSE 4
           END AS furthest_step
    FROM firsts
),
steps(n, label) AS (
    VALUES (1, 'visit'), (2, 'signup'), (3, 'checkout'), (4, 'purchase')
)
SELECT s.n, s.label,
       COUNT(d.user_id) AS users_reached,
       ROUND(100.0 * COUNT(d.user_id)
             / (SELECT COUNT(*) FROM depth WHERE furthest_step >= 1), 1) AS pct_of_top
FROM steps AS s
LEFT JOIN depth AS d ON d.furthest_step >= s.n
GROUP BY s.n, s.label
ORDER BY s.n;
```

```output
n | label    | users_reached | pct_of_top
--+----------+---------------+-----------
1 | visit    | 4             | 100.0
2 | signup   | 3             | 75.0
3 | checkout | 1             | 25.0
4 | purchase | 1             | 25.0
(4 rows)
```

Same numbers, with the drop-off percentages. The `CASE` evaluates top to
bottom and stops at the first failure, so `furthest_step` is exactly how deep
each user got — and "reached step N" becomes the single comparison
`furthest_step >= n`.

That shape is the one to use for a real funnel: adding a fifth step means one
more `WHEN` and one more row in `steps`, rather than a fifth nested condition
repeating the first four.

## Step-to-step conversion

```sql
WITH firsts AS (
    SELECT user_id,
           MIN(CASE WHEN step = 'visit'    THEN at END) AS t_visit,
           MIN(CASE WHEN step = 'signup'   THEN at END) AS t_signup,
           MIN(CASE WHEN step = 'checkout' THEN at END) AS t_checkout,
           MIN(CASE WHEN step = 'purchase' THEN at END) AS t_purchase
    FROM events GROUP BY user_id
),
depth AS (
    SELECT CASE
               WHEN t_visit IS NULL                                THEN 0
               WHEN t_signup   IS NULL OR t_signup   <= t_visit    THEN 1
               WHEN t_checkout IS NULL OR t_checkout <= t_signup   THEN 2
               WHEN t_purchase IS NULL OR t_purchase <= t_checkout THEN 3
               ELSE 4
           END AS furthest_step
    FROM firsts
),
steps(n, label) AS (
    VALUES (1, 'visit'), (2, 'signup'), (3, 'checkout'), (4, 'purchase')
),
counts AS (
    SELECT s.n, s.label, COUNT(d.furthest_step) AS users
    FROM steps AS s LEFT JOIN depth AS d ON d.furthest_step >= s.n
    GROUP BY s.n, s.label
)
SELECT label, users,
       LAG(users) OVER (ORDER BY n) AS previous_step,
       users - LAG(users) OVER (ORDER BY n) AS lost,
       ROUND(100.0 * users / NULLIF(LAG(users) OVER (ORDER BY n), 0), 1) AS step_conversion
FROM counts
ORDER BY n;
```

```output
label    | users | previous_step | lost | step_conversion
---------+-------+---------------+------+----------------
visit    | 4     | NULL          | NULL | NULL
signup   | 3     | 4             | -1   | 75.0
checkout | 1     | 3             | -2   | 33.3
purchase | 1     | 1             | 0    | 100.0
(4 rows)
```

The step-to-step conversion rates, which is what the funnel is for. The
biggest drop is signup → checkout, losing two of three users.

`NULLIF(…, 0)` guards the division for a step nobody reached, and the first
row correctly shows `NULL` rather than 100% — there is no previous step to
convert from.

## Adding a time window

```sql
WITH firsts AS (
    SELECT user_id,
           MIN(CASE WHEN step = 'visit'    THEN at END) AS t_visit,
           MIN(CASE WHEN step = 'signup'   THEN at END) AS t_signup
    FROM events GROUP BY user_id
)
SELECT user_id, t_visit, t_signup,
       ROUND((julianday(t_signup) - julianday(t_visit)) * 24 * 60, 1) AS minutes_to_signup,
       CASE WHEN t_signup > t_visit
             AND julianday(t_signup) - julianday(t_visit) <= 1
            THEN 'converted within 24h' END AS note
FROM firsts
WHERE t_visit IS NOT NULL
ORDER BY user_id;
```

```output
user_id | t_visit              | t_signup             | minutes_to_signup | note
--------+----------------------+----------------------+-------------------+---------------------
1       | 2026-04-01T09:00:00Z | 2026-04-01T09:05:00Z | 5.0               | converted within 24h
2       | 2026-04-01T10:00:00Z | 2026-04-01T10:30:00Z | 30.0              | converted within 24h
3       | 2026-04-03T08:00:00Z | NULL                 | NULL              | NULL
4       | 2026-04-04T12:00:00Z | 2026-04-04T12:20:00Z | 20.0              | converted within 24h
(4 rows)
```

The same structure with an extra condition. A funnel almost always has an
implicit time limit — "signed up eventually" and "signed up in the same
session" are different metrics — and making it explicit is usually the first
question a product manager asks.

## Why it works

A funnel is a statement about **order**, and `GROUP BY step` throws order away.
Counting distinct users per step answers "who has ever been here", which is a
membership question; a funnel asks "who got here *through* the previous
steps", which is a path question.

The pivot to one row per user is what makes the path expressible. Once each
user's first timestamp per step sits in its own column, "step N came after
step N−1" is an ordinary comparison between two columns of one row — and SQL
compares columns of a row very easily. Before the pivot the same question
needs a self join per step.

The requirement that each condition repeat all the earlier ones is worth
dwelling on, because it is the part people get wrong. "Reached checkout" does
not mean `t_checkout` exists; it means the whole prefix of the funnel
happened in order. Dropping an earlier clause produces a funnel that can widen
— and a widening funnel is the signature of exactly this bug, which is why
checking that the counts decrease monotonically is the test worth running.

`MIN` rather than `MAX` encodes progression rather than recency. A user who
visited, bought, and visited again has their funnel defined by the first
visit; using `MAX` would make the second visit come *after* the purchase and
break the ordering for a user who did everything right.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `GROUP BY step` with a distinct count | Measures membership, not sequence — can report more purchases than checkouts | Compare timestamps per user |
| Testing only the adjacent step | Out-of-order users rejoin and the funnel widens | Test every earlier step |
| `MAX` for the step timestamp | A returning user's later event breaks their own ordering | `MIN` |
| Treating a missing earlier step as "passed" | `NULL > NULL` is unknown | Check explicitly |
| Ignoring time limits | "Converted eventually" is a different metric | State the window |
| Dividing without `NULLIF` | A step nobody reached divides by zero | `NULLIF(prev, 0)` |

## Practice

<details><summary>Report the funnel with per-step conversion, overall conversion, and name the users lost at each stage.</summary>

```sql
WITH firsts AS (
    SELECT user_id,
           MIN(CASE WHEN step = 'visit'    THEN at END) AS t_visit,
           MIN(CASE WHEN step = 'signup'   THEN at END) AS t_signup,
           MIN(CASE WHEN step = 'checkout' THEN at END) AS t_checkout,
           MIN(CASE WHEN step = 'purchase' THEN at END) AS t_purchase
    FROM events
    GROUP BY user_id
),
depth AS (
    SELECT user_id,
           CASE
               WHEN t_visit IS NULL                                THEN 0
               WHEN t_signup   IS NULL OR t_signup   <= t_visit    THEN 1
               WHEN t_checkout IS NULL OR t_checkout <= t_signup   THEN 2
               WHEN t_purchase IS NULL OR t_purchase <= t_checkout THEN 3
               ELSE 4
           END AS furthest_step
    FROM firsts
),
steps(n, label) AS (
    VALUES (1, 'visit'), (2, 'signup'), (3, 'checkout'), (4, 'purchase')
),
counts AS (
    SELECT s.n, s.label,
           COUNT(reached.user_id) AS users,
           (SELECT GROUP_CONCAT(user_id)
            FROM depth WHERE furthest_step = s.n) AS stopped_here
    FROM steps AS s
    LEFT JOIN depth AS reached ON reached.furthest_step >= s.n
    GROUP BY s.n, s.label
)
SELECT label,
       users,
       ROUND(100.0 * users / NULLIF(LAG(users) OVER (ORDER BY n), 0), 1) AS from_previous,
       ROUND(100.0 * users / NULLIF(MAX(users) OVER (), 0), 1)           AS from_top,
       COALESCE(stopped_here, '—') AS users_who_stopped_here
FROM counts
ORDER BY n;
```

```output
label    | users | from_previous | from_top | users_who_stopped_here
---------+-------+---------------+----------+-----------------------
visit    | 4     | NULL          | 100.0    | 3
signup   | 3     | 75.0          | 75.0     | 2,4
checkout | 1     | 33.3          | 25.0     | —
purchase | 1     | 100.0         | 25.0     | 1
(4 rows)
```

A complete funnel report: counts, two conversion measures, and the specific
users who dropped at each stage.

The `stopped_here` column uses `furthest_step = s.n` where the count uses
`>= s.n`. That distinction is the whole difference between "reached this step"
and "got no further than this step", and having both in one table is what
makes a funnel actionable — the percentages say where the problem is, the user
list says who to go and ask.

```text
furthest_step >= n   reached step n (cumulative, monotonic)
furthest_step  = n   stopped at step n (the drop-off at that stage)
```

User 5 does not appear anywhere, because they never visited and so have
`furthest_step = 0`. That is correct for a funnel measured from the visit, and
it is also a data-quality finding worth surfacing separately — a purchase with
no recorded visit usually means an event is being dropped, not that the funnel
was skipped.

`MAX(users) OVER ()` gives the top-of-funnel count for the `from_top` column
without a second query, since the counts are monotonically decreasing and the
maximum is therefore step 1.

</details>

:::keypoints
- A funnel measures ordered progression, so per-step counts are not a funnel.
- Use each user's **first** timestamp per step.
- Require every earlier step, not just the previous one, or the funnel can widen.
- A missing step is `NULL`, and `NULL` comparisons are unknown — test for it.
- "Converted eventually" and "converted within a session" are different metrics.
:::
