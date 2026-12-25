---
title: Retention cohorts
description: Grouping users by when they joined and measuring how many come back in each later period, with the triangle shape that shows which cells are not yet knowable.
kind: lesson
track: sql
block: J · Interview queries
order: 81
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Assign each user a cohort from their first activity month, then count distinct users per cohort per month offset. The result is a triangle — recent cohorts have no data for later offsets, and those cells must be NULL rather than zero.
faq:
  - question: Why is a retention table triangular?
    answer: Because a cohort that joined last month cannot have month-3 data yet. Those cells are unknown, not zero, and filling them with zero makes retention look worse than it is.
  - question: Should month 0 always be 100%?
    answer: Yes, by construction — every user is active in the month they first became active. A month-0 figure below 100% means the cohort size and the activity count disagree.
  - question: Do I count distinct users or events?
    answer: Distinct users. Counting events lets one heavy user look like retention, which is the opposite of what the metric is for.
  - question: How do I handle users active before their cohort month?
    answer: You cannot have any — the cohort is defined as their first month, so no activity can precede it. If some appears, the cohort assignment is wrong.
---

The standard growth-analytics question. The SQL is a `GROUP BY` with a derived
column; the difficulty is what the empty cells mean.

```sql setup
CREATE TABLE activity (
    id      INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    day     TEXT    NOT NULL
) STRICT;

INSERT INTO activity (id, user_id, day) VALUES
    -- January cohort: users 1, 2, 3
    (1,  1, '2026-01-05'), (2,  1, '2026-02-11'), (3,  1, '2026-03-20'), (4, 1, '2026-04-02'),
    (5,  2, '2026-01-12'), (6,  2, '2026-02-03'),
    (7,  3, '2026-01-28'),
    -- February cohort: users 4, 5
    (8,  4, '2026-02-07'), (9,  4, '2026-03-15'), (10, 4, '2026-04-19'),
    (11, 5, '2026-02-22'),
    -- March cohort: user 6
    (12, 6, '2026-03-09'), (13, 6, '2026-04-01'),
    -- April cohort: user 7
    (14, 7, '2026-04-14');
```

```sql
SELECT user_id,
       MIN(day)                        AS first_seen,
       strftime('%Y-%m', MIN(day))     AS cohort,
       COUNT(*)                        AS active_days
FROM activity
GROUP BY user_id
ORDER BY user_id;
```

```output
user_id | first_seen | cohort  | active_days
--------+------------+---------+------------
1       | 2026-01-05 | 2026-01 | 4
2       | 2026-01-12 | 2026-01 | 2
3       | 2026-01-28 | 2026-01 | 1
4       | 2026-02-07 | 2026-02 | 3
5       | 2026-02-22 | 2026-02 | 1
6       | 2026-03-09 | 2026-03 | 2
7       | 2026-04-14 | 2026-04 | 1
(7 rows)
```

Seven users across four monthly cohorts. A user's cohort is **the month of
their first activity**, and it never changes afterwards — that permanence is
what makes cohort comparison meaningful.

A cohort table is a **triangle**: recent cohorts have not existed long enough to
fill the later columns.

| Rule | Why |
| --- | --- |
| Cohort = the user's **first** activity month | It must never change, or nothing is comparable |
| `COUNT(DISTINCT user_id)` | `COUNT(*)` measures activity, not retention |
| Month offset by calendar months | Months are not a fixed number of days |
| Unobservable cells stay **empty** | A zero there reads as a failure |
| Month 0 is always 100% | Anything else means a join dropped rows |

:::warning
A cohort table with no empty bottom-right corner is hiding something.
:::

## Assigning the cohort and the offset

```sql
WITH cohorts AS (
    SELECT user_id, strftime('%Y-%m', MIN(day)) AS cohort
    FROM activity GROUP BY user_id
)
SELECT a.user_id, c.cohort,
       strftime('%Y-%m', a.day) AS active_month,
       (CAST(strftime('%Y', a.day) AS INTEGER) * 12 + CAST(strftime('%m', a.day) AS INTEGER))
     - (CAST(substr(c.cohort, 1, 4) AS INTEGER) * 12 + CAST(substr(c.cohort, 6, 2) AS INTEGER))
           AS month_offset
FROM activity AS a
JOIN cohorts  AS c ON c.user_id = a.user_id
ORDER BY c.cohort, a.user_id, a.day;
```

```output
user_id | cohort  | active_month | month_offset
--------+---------+--------------+-------------
1       | 2026-01 | 2026-01      | 0
1       | 2026-01 | 2026-02      | 1
1       | 2026-01 | 2026-03      | 2
1       | 2026-01 | 2026-04      | 3
2       | 2026-01 | 2026-01      | 0
2       | 2026-01 | 2026-02      | 1
3       | 2026-01 | 2026-01      | 0
4       | 2026-02 | 2026-02      | 0
4       | 2026-02 | 2026-03      | 1
4       | 2026-02 | 2026-04      | 2
5       | 2026-02 | 2026-02      | 0
6       | 2026-03 | 2026-03      | 0
6       | 2026-03 | 2026-04      | 1
7       | 2026-04 | 2026-04      | 0
(14 rows)
```

`month_offset` is months since the cohort month: 0 for the joining month, 1
for the next, and so on. Computing it as `year * 12 + month` on both sides
avoids date arithmetic entirely — **the difference of two month numbers is the
number of months between them**, with no calendar edge cases.

Every user has offset 0 somewhere, by construction. A user cannot be active
before their own first activity.

## The retention table

```sql
WITH cohorts AS (
    SELECT user_id, strftime('%Y-%m', MIN(day)) AS cohort
    FROM activity GROUP BY user_id
),
offsets AS (
    SELECT c.cohort, a.user_id,
           (CAST(strftime('%Y', a.day) AS INTEGER) * 12 + CAST(strftime('%m', a.day) AS INTEGER))
         - (CAST(substr(c.cohort, 1, 4) AS INTEGER) * 12 + CAST(substr(c.cohort, 6, 2) AS INTEGER))
               AS month_offset
    FROM activity AS a JOIN cohorts AS c ON c.user_id = a.user_id
),
sizes AS (
    SELECT cohort, COUNT(DISTINCT user_id) AS cohort_size FROM cohorts GROUP BY cohort
)
SELECT s.cohort, s.cohort_size,
       COUNT(DISTINCT CASE WHEN o.month_offset = 0 THEN o.user_id END) AS m0,
       COUNT(DISTINCT CASE WHEN o.month_offset = 1 THEN o.user_id END) AS m1,
       COUNT(DISTINCT CASE WHEN o.month_offset = 2 THEN o.user_id END) AS m2,
       COUNT(DISTINCT CASE WHEN o.month_offset = 3 THEN o.user_id END) AS m3
FROM sizes     AS s
JOIN offsets   AS o ON o.cohort = s.cohort
GROUP BY s.cohort, s.cohort_size
ORDER BY s.cohort;
```

```output
cohort  | cohort_size | m0 | m1 | m2 | m3
--------+-------------+----+----+----+---
2026-01 | 3           | 3  | 2  | 1  | 1
2026-02 | 2           | 2  | 1  | 1  | 0
2026-03 | 1           | 1  | 1  | 0  | 0
2026-04 | 1           | 1  | 0  | 0  | 0
(4 rows)
```

A cohort table, and **every zero in it is a lie**. The April cohort shows 0
for months 1, 2 and 3 — but April is the last month in the data, so those
months have not happened yet. Zero means "nobody came back"; the truth is "we
cannot know".

## The triangle

```sql
WITH cohorts AS (
    SELECT user_id, strftime('%Y-%m', MIN(day)) AS cohort FROM activity GROUP BY user_id
),
bounds AS (
    SELECT CAST(strftime('%Y', MAX(day)) AS INTEGER) * 12
         + CAST(strftime('%m', MAX(day)) AS INTEGER) AS last_month FROM activity
),
offsets AS (
    SELECT c.cohort,
           CAST(substr(c.cohort, 1, 4) AS INTEGER) * 12
         + CAST(substr(c.cohort, 6, 2) AS INTEGER) AS cohort_month,
           a.user_id,
           (CAST(strftime('%Y', a.day) AS INTEGER) * 12 + CAST(strftime('%m', a.day) AS INTEGER))
         - (CAST(substr(c.cohort, 1, 4) AS INTEGER) * 12 + CAST(substr(c.cohort, 6, 2) AS INTEGER))
               AS month_offset
    FROM activity AS a JOIN cohorts AS c ON c.user_id = a.user_id
),
sizes AS (
    SELECT o.cohort, o.cohort_month, COUNT(DISTINCT o.user_id) AS cohort_size
    FROM offsets AS o WHERE o.month_offset = 0 GROUP BY o.cohort, o.cohort_month
)
SELECT s.cohort, s.cohort_size,
       CASE WHEN s.cohort_month + 0 <= b.last_month
            THEN COUNT(DISTINCT CASE WHEN o.month_offset = 0 THEN o.user_id END) END AS m0,
       CASE WHEN s.cohort_month + 1 <= b.last_month
            THEN COUNT(DISTINCT CASE WHEN o.month_offset = 1 THEN o.user_id END) END AS m1,
       CASE WHEN s.cohort_month + 2 <= b.last_month
            THEN COUNT(DISTINCT CASE WHEN o.month_offset = 2 THEN o.user_id END) END AS m2,
       CASE WHEN s.cohort_month + 3 <= b.last_month
            THEN COUNT(DISTINCT CASE WHEN o.month_offset = 3 THEN o.user_id END) END AS m3
FROM sizes   AS s
JOIN offsets AS o ON o.cohort = s.cohort
CROSS JOIN bounds AS b
GROUP BY s.cohort, s.cohort_size, s.cohort_month, b.last_month
ORDER BY s.cohort;
```

```output
cohort  | cohort_size | m0 | m1   | m2   | m3
--------+-------------+----+------+------+-----
2026-01 | 3           | 3  | 2    | 1    | 1
2026-02 | 2           | 2  | 1    | 1    | NULL
2026-03 | 1           | 1  | 1    | NULL | NULL
2026-04 | 1           | 1  | NULL | NULL | NULL
(4 rows)
```

Now it is a triangle. The February cohort has no month-3 figure because month
3 for February is May, which has not happened; April has only month 0.

**The guard is the whole difference between a retention table and a
misleading one.** A dashboard that shows 0% for an unobservable cell makes
every recent cohort look like a disaster.

## As percentages

```sql
WITH cohorts AS (
    SELECT user_id, strftime('%Y-%m', MIN(day)) AS cohort FROM activity GROUP BY user_id
),
bounds AS (
    SELECT CAST(strftime('%Y', MAX(day)) AS INTEGER) * 12
         + CAST(strftime('%m', MAX(day)) AS INTEGER) AS last_month FROM activity
),
offsets AS (
    SELECT c.cohort,
           CAST(substr(c.cohort, 1, 4) AS INTEGER) * 12
         + CAST(substr(c.cohort, 6, 2) AS INTEGER) AS cohort_month,
           a.user_id,
           (CAST(strftime('%Y', a.day) AS INTEGER) * 12 + CAST(strftime('%m', a.day) AS INTEGER))
         - (CAST(substr(c.cohort, 1, 4) AS INTEGER) * 12 + CAST(substr(c.cohort, 6, 2) AS INTEGER))
               AS month_offset
    FROM activity AS a JOIN cohorts AS c ON c.user_id = a.user_id
),
grid AS (
    SELECT o.cohort, o.cohort_month,
           COUNT(DISTINCT CASE WHEN o.month_offset = 0 THEN o.user_id END) AS n0,
           COUNT(DISTINCT CASE WHEN o.month_offset = 1 THEN o.user_id END) AS n1,
           COUNT(DISTINCT CASE WHEN o.month_offset = 2 THEN o.user_id END) AS n2,
           COUNT(DISTINCT CASE WHEN o.month_offset = 3 THEN o.user_id END) AS n3
    FROM offsets AS o GROUP BY o.cohort, o.cohort_month
)
SELECT g.cohort, g.n0 AS users,
       ROUND(100.0 * g.n0 / g.n0, 0) AS m0_pct,
       CASE WHEN g.cohort_month + 1 <= b.last_month
            THEN ROUND(100.0 * g.n1 / g.n0, 0) END AS m1_pct,
       CASE WHEN g.cohort_month + 2 <= b.last_month
            THEN ROUND(100.0 * g.n2 / g.n0, 0) END AS m2_pct,
       CASE WHEN g.cohort_month + 3 <= b.last_month
            THEN ROUND(100.0 * g.n3 / g.n0, 0) END AS m3_pct
FROM grid AS g CROSS JOIN bounds AS b
ORDER BY g.cohort;
```

```output
cohort  | users | m0_pct | m1_pct | m2_pct | m3_pct
--------+-------+--------+--------+--------+-------
2026-01 | 3     | 100.0  | 67.0   | 33.0   | 33.0
2026-02 | 2     | 100.0  | 50.0   | 50.0   | NULL
2026-03 | 1     | 100.0  | 100.0  | NULL   | NULL
2026-04 | 1     | 100.0  | NULL   | NULL   | NULL
(4 rows)
```

Month 0 is 100% for every cohort, which is the check worth running — it is
true by construction, so anything else means the cohort size and the
activity count were computed from different sets.

## Counting users, not events

```sql
WITH cohorts AS (
    SELECT user_id, strftime('%Y-%m', MIN(day)) AS cohort FROM activity GROUP BY user_id
)
SELECT c.cohort,
       COUNT(DISTINCT a.user_id) AS distinct_users,
       COUNT(*)                  AS activity_rows
FROM activity AS a JOIN cohorts AS c ON c.user_id = a.user_id
GROUP BY c.cohort
ORDER BY c.cohort;
```

```output
cohort  | distinct_users | activity_rows
--------+----------------+--------------
2026-01 | 3              | 7
2026-02 | 2              | 4
2026-03 | 1              | 2
2026-04 | 1              | 1
(4 rows)
```

The January cohort has 3 users and 7 activity rows. Counting rows instead of
users would make one enthusiastic user look like retention — which is exactly
the thing a retention metric exists to avoid measuring.

**`COUNT(DISTINCT user_id)`, always.** It is the difference between "how many
people came back" and "how much did the people who came back do".

## Why it works

A cohort analysis is a two-dimensional `GROUP BY`: one axis is *when the user
started*, the other is *how long after starting*. Everything else is
bookkeeping.

The first axis has to be computed, because the raw data has no cohort column
— it is derived from each user's `MIN(day)`, and the derivation is what makes
the cohort stable. A user's first month never changes, so a cohort is a fixed
population you can track, which is the entire premise of the technique. Define
the cohort from anything mutable — their current plan, say — and users move
between cohorts and the comparison becomes meaningless.

The second axis is a difference of month numbers rather than a date
subtraction, and the `year * 12 + month` trick is why. Months have different
lengths, so "three months later" is not a fixed number of days; converting
both dates to an integer count of months makes the offset exact arithmetic
with no calendar logic at all.

The triangle is the part that separates a correct analysis from a plausible
one, and it comes from a simple observation: **a cell is observable only if
its month has already happened.** The January cohort can have a month-3
figure because April exists in the data; the February cohort cannot, because
May does not. Reporting zero for those cells confuses "no users returned"
with "we have not looked yet" — and since recent cohorts are the ones a
business most wants to judge, that confusion lands exactly where it does the
most damage.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Zeros in unobservable cells | Recent cohorts look like failures | Leave them empty |
| `COUNT(*)` instead of `COUNT(DISTINCT user_id)` | Measures activity, not retention | Count users |
| A cohort derived from something mutable | Users migrate between cohorts and nothing is comparable | Use first activity |
| Date subtraction for the month offset | Months are not a fixed number of days | Calendar-month arithmetic |
| Month 0 below 100% | The cohort size and the activity set disagree | Find the join that dropped rows |
| Reading the table without the triangle | The bottom-right is always empty | Expect it |

## Practice

<details><summary>Produce the retention triangle with both counts and percentages, and flag cohorts whose month-1 retention beat the average.</summary>

```sql
WITH cohorts AS (
    SELECT user_id, strftime('%Y-%m', MIN(day)) AS cohort FROM activity GROUP BY user_id
),
bounds AS (
    SELECT CAST(strftime('%Y', MAX(day)) AS INTEGER) * 12
         + CAST(strftime('%m', MAX(day)) AS INTEGER) AS last_month FROM activity
),
offsets AS (
    SELECT c.cohort,
           CAST(substr(c.cohort, 1, 4) AS INTEGER) * 12
         + CAST(substr(c.cohort, 6, 2) AS INTEGER) AS cohort_month,
           a.user_id,
           (CAST(strftime('%Y', a.day) AS INTEGER) * 12 + CAST(strftime('%m', a.day) AS INTEGER))
         - (CAST(substr(c.cohort, 1, 4) AS INTEGER) * 12 + CAST(substr(c.cohort, 6, 2) AS INTEGER))
               AS month_offset
    FROM activity AS a JOIN cohorts AS c ON c.user_id = a.user_id
),
grid AS (
    SELECT cohort, cohort_month,
           COUNT(DISTINCT CASE WHEN month_offset = 0 THEN user_id END) AS n0,
           COUNT(DISTINCT CASE WHEN month_offset = 1 THEN user_id END) AS n1,
           COUNT(DISTINCT CASE WHEN month_offset = 2 THEN user_id END) AS n2
    FROM offsets GROUP BY cohort, cohort_month
),
observable AS (
    SELECT g.cohort, g.n0,
           CASE WHEN g.cohort_month + 1 <= b.last_month THEN g.n1 END AS n1,
           CASE WHEN g.cohort_month + 2 <= b.last_month THEN g.n2 END AS n2
    FROM grid AS g CROSS JOIN bounds AS b
)
SELECT cohort,
       n0 AS cohort_size,
       n1 AS returned_m1,
       n2 AS returned_m2,
       ROUND(100.0 * n1 / n0) AS m1_pct,
       ROUND(100.0 * n2 / n0) AS m2_pct,
       ROUND(AVG(100.0 * n1 / n0) OVER ()) AS avg_m1_pct,
       CASE WHEN 100.0 * n1 / n0 > AVG(100.0 * n1 / n0) OVER ()
            THEN 'above average' END AS note
FROM observable
ORDER BY cohort;
```

```output
cohort  | cohort_size | returned_m1 | returned_m2 | m1_pct | m2_pct | avg_m1_pct | note
--------+-------------+-------------+-------------+--------+--------+------------+--------------
2026-01 | 3           | 2           | 1           | 67.0   | 33.0   | 72.0       | NULL
2026-02 | 2           | 1           | 1           | 50.0   | 50.0   | 72.0       | NULL
2026-03 | 1           | 1           | NULL        | 100.0  | NULL   | 72.0       | above average
2026-04 | 1           | NULL        | NULL        | NULL   | NULL   | 72.0       | NULL
(4 rows)
```

Four cohorts, with the triangle intact and a comparison against the average.

The `AVG(...) OVER ()` is computed over the **observable** cells only, because
the unobservable ones are `NULL` and `AVG` skips `NULL`s. That is the right
behaviour and it is worth noticing it happens automatically: April contributes
nothing to the month-1 average, which is correct, since April has no month-1
figure to contribute.

Had those cells been zeros, April would have dragged the average down and the
`above average` flags would be wrong — the same error as before, now
propagating into a derived statistic rather than just a displayed cell.

```text
n1 = NULL for April      month 1 has not happened
AVG OVER () skips NULL   so the benchmark uses only real data
ROUND(100.0 * n1 / n0)   NULL propagates, so m1_pct is NULL too
```

That last line is the useful property: because `NULL` propagates through
arithmetic, guarding the count once at the `observable` step is enough — every
percentage and comparison derived from it stays honest without a second guard.

</details>

:::keypoints
- The cohort is the user's first activity month, and it must never change.
- Retention counts **distinct users**, never events.
- The month offset is calendar months, not a day count divided by 30.
- Leave unobservable cells empty — a zero there is a lie about the data.
- Month 0 is 100% by construction; if it is not, a join lost rows.
:::
