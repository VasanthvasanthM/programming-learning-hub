---
title: Retention cohorts
description: Building a monthly retention table from signups and activity, why an empty cell and a zero mean different things, and the denominator that makes rates comparable.
kind: lesson
track: sql
block: J · Interview queries
order: 81
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Assign each user a cohort from their first activity month, then count distinct active users per cohort per month offset. Divide by the cohort's own size, not by the previous month, and distinguish a true zero from a month that has not happened yet.
faq:
  - question: Should I divide by the cohort size or by the previous month?
    answer: By the cohort size. Dividing by the previous month gives month-on-month survival, which compounds and cannot be compared across cohorts at a glance.
  - question: Why do later cohorts have blank cells?
    answer: Because those months have not happened yet. A blank means no data and a zero means nobody came back, and a report that prints 0 for both is lying about the newest cohort.
  - question: Should the cohort come from the signup date or the first activity?
    answer: Whichever the question is about. They differ for anyone who signed up and did not use the product, and that difference is itself worth reporting.
  - question: Why is month 0 not always 100%?
    answer: It is 100% by construction when the cohort is defined by first activity. If the cohort comes from the signup date, month 0 is the share who ever used the product at all.
---

**Difficulty: Hard** · Needs: cohort assignment, month arithmetic, a pivot

Growth wants the triangle. Of the people who started in January, how many were
still here in February, March and April? Then the same for February's intake,
and so on.

## The problem

| Rule | Why it is there |
| --- | --- |
| Each user belongs to exactly one cohort | Their first month, fixed forever |
| Count users, not actions | Somebody active twice in March is one retained user |
| Divide by the cohort's own size | Rates are only comparable against a fixed base |
| A future month is blank, not zero | The newest cohort has not had its month 3 yet |

Rule 4 is the one that turns a correct query into a misleading report.

## The data

```sql setup
CREATE TABLE activity (
    id      INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    day     TEXT    NOT NULL
) STRICT;

INSERT INTO activity (id, user_id, day) VALUES
    -- January cohort: 4 users
    (1,  1, '2026-01-05'), (2,  1, '2026-01-19'), (3,  1, '2026-02-08'),
    (4,  1, '2026-03-14'), (5,  1, '2026-04-02'),
    (6,  2, '2026-01-11'), (7,  2, '2026-02-20'),
    (8,  3, '2026-01-22'),
    (9,  4, '2026-01-28'), (10, 4, '2026-03-03'),
    -- February cohort: 3 users
    (11, 5, '2026-02-02'), (12, 5, '2026-03-09'), (13, 5, '2026-04-17'),
    (14, 6, '2026-02-14'),
    (15, 7, '2026-02-26'), (16, 7, '2026-04-21'),
    -- March cohort: 2 users
    (17, 8, '2026-03-06'), (18, 8, '2026-04-11'),
    (19, 9, '2026-03-30'),
    -- April cohort: 1 user
    (20, 10, '2026-04-08');
```

```sql
SELECT user_id,
       MIN(day)                        AS first_day,
       strftime('%Y-%m', MIN(day))     AS cohort,
       COUNT(DISTINCT strftime('%Y-%m', day)) AS active_months
FROM activity
GROUP BY user_id
ORDER BY user_id;
```

```output
user_id | first_day  | cohort  | active_months
--------+------------+---------+--------------
1       | 2026-01-05 | 2026-01 | 4
2       | 2026-01-11 | 2026-01 | 2
3       | 2026-01-22 | 2026-01 | 1
4       | 2026-01-28 | 2026-01 | 2
5       | 2026-02-02 | 2026-02 | 3
6       | 2026-02-14 | 2026-02 | 1
7       | 2026-02-26 | 2026-02 | 2
8       | 2026-03-06 | 2026-03 | 2
9       | 2026-03-30 | 2026-03 | 1
10      | 2026-04-08 | 2026-04 | 1
(10 rows)
```

Ten users across four monthly cohorts. User 4 is the interesting one: active
in January and March, and not February — a gap in the middle of a retention
curve.

:::syntax
```sql
SELECT cohort, month_offset, COUNT(DISTINCT user_id) AS retained
FROM (
    SELECT a.user_id,
           strftime('%Y-%m', c.first_day) AS cohort,
           (strftime('%Y', a.day) - strftime('%Y', c.first_day)) * 12
             + (strftime('%m', a.day) - strftime('%m', c.first_day)) AS month_offset
    FROM activity AS a
    JOIN (SELECT user_id, MIN(day) AS first_day FROM activity GROUP BY user_id) AS c
      ON c.user_id = a.user_id
)
GROUP BY cohort, month_offset;
```

"Cohort from the first month, offset from the difference, count distinct users."
:::

## Step 1: assign the cohort

```sql
WITH cohort AS (
    SELECT user_id,
           MIN(day) AS first_day,
           strftime('%Y-%m', MIN(day)) AS cohort_month
    FROM activity GROUP BY user_id
)
SELECT cohort_month, COUNT(*) AS cohort_size,
       group_concat(user_id, ', ') AS users
FROM cohort
GROUP BY cohort_month
ORDER BY cohort_month;
```

```output
cohort_month | cohort_size | users
-------------+-------------+-----------
2026-01      | 4           | 1, 2, 3, 4
2026-02      | 3           | 5, 6, 7
2026-03      | 2           | 8, 9
2026-04      | 1           | 10
(4 rows)
```

Four cohorts of 4, 3, 2 and 1. That falling size is normal for a short
measurement window, and it is why the denominators have to be per cohort.

## Step 2: the month offset

```sql
WITH cohort AS (
    SELECT user_id, MIN(day) AS first_day FROM activity GROUP BY user_id
)
SELECT a.user_id,
       strftime('%Y-%m', c.first_day) AS cohort_month,
       strftime('%Y-%m', a.day)       AS active_month,
       (strftime('%Y', a.day) - strftime('%Y', c.first_day)) * 12
         + (strftime('%m', a.day) - strftime('%m', c.first_day)) AS month_offset
FROM activity AS a
JOIN cohort AS c ON c.user_id = a.user_id
ORDER BY a.user_id, a.day;
```

```output
user_id | cohort_month | active_month | month_offset
--------+--------------+--------------+-------------
1       | 2026-01      | 2026-01      | 0
1       | 2026-01      | 2026-01      | 0
1       | 2026-01      | 2026-02      | 1
1       | 2026-01      | 2026-03      | 2
1       | 2026-01      | 2026-04      | 3
2       | 2026-01      | 2026-01      | 0
2       | 2026-01      | 2026-02      | 1
3       | 2026-01      | 2026-01      | 0
4       | 2026-01      | 2026-01      | 0
4       | 2026-01      | 2026-03      | 2
5       | 2026-02      | 2026-02      | 0
5       | 2026-02      | 2026-03      | 1
5       | 2026-02      | 2026-04      | 2
6       | 2026-02      | 2026-02      | 0
7       | 2026-02      | 2026-02      | 0
7       | 2026-02      | 2026-04      | 2
8       | 2026-03      | 2026-03      | 0
8       | 2026-03      | 2026-04      | 1
9       | 2026-03      | 2026-03      | 0
10      | 2026-04      | 2026-04      | 0
(20 rows)
```

The offset is months elapsed, computed as `years * 12 + months`. That
arithmetic is the part worth copying. Subtracting the month numbers alone
gives −11 across a year boundary; the `* 12` term fixes it.

```sql
SELECT (strftime('%m', '2026-01-15') - strftime('%m', '2025-12-20')) AS months_only,
       (strftime('%Y', '2026-01-15') - strftime('%Y', '2025-12-20')) * 12
         + (strftime('%m', '2026-01-15') - strftime('%m', '2025-12-20')) AS correct;
```

```output
months_only | correct
------------+--------
-11         | 1
(1 row)
```

December to January is one month and the naive subtraction says minus eleven.

## The answer

```sql
WITH cohort AS (
    SELECT user_id, MIN(day) AS first_day FROM activity GROUP BY user_id
),
sized AS (
    SELECT strftime('%Y-%m', first_day) AS cohort_month, COUNT(*) AS cohort_size
    FROM cohort GROUP BY strftime('%Y-%m', first_day)
),
offsets AS (
    SELECT strftime('%Y-%m', c.first_day) AS cohort_month,
           (strftime('%Y', a.day) - strftime('%Y', c.first_day)) * 12
             + (strftime('%m', a.day) - strftime('%m', c.first_day)) AS month_offset,
           a.user_id
    FROM activity AS a
    JOIN cohort AS c ON c.user_id = a.user_id
)
SELECT o.cohort_month, s.cohort_size, o.month_offset,
       COUNT(DISTINCT o.user_id) AS retained,
       ROUND(100.0 * COUNT(DISTINCT o.user_id) / s.cohort_size, 1) AS pct
FROM offsets AS o
JOIN sized AS s ON s.cohort_month = o.cohort_month
GROUP BY o.cohort_month, s.cohort_size, o.month_offset
ORDER BY o.cohort_month, o.month_offset;
```

```output
cohort_month | cohort_size | month_offset | retained | pct
-------------+-------------+--------------+----------+------
2026-01      | 4           | 0            | 4        | 100.0
2026-01      | 4           | 1            | 2        | 50.0
2026-01      | 4           | 2            | 2        | 50.0
2026-01      | 4           | 3            | 1        | 25.0
2026-02      | 3           | 0            | 3        | 100.0
2026-02      | 3           | 1            | 1        | 33.3
2026-02      | 3           | 2            | 2        | 66.7
2026-03      | 2           | 0            | 2        | 100.0
2026-03      | 2           | 1            | 1        | 50.0
2026-04      | 1           | 0            | 1        | 100.0
(10 rows)
```

Month 0 is 100% for every cohort, and true by construction. The cohort is
defined by the user's first active month, so everybody is active in it.

User 4's gap shows as a missing row rather than a zero. January has no row at
offset 1 for it, and a row at offset 2.

## Reading it as a triangle

```sql
WITH cohort AS (
    SELECT user_id, MIN(day) AS first_day FROM activity GROUP BY user_id
),
sized AS (
    SELECT strftime('%Y-%m', first_day) AS cohort_month, COUNT(*) AS cohort_size
    FROM cohort GROUP BY strftime('%Y-%m', first_day)
),
offsets AS (
    SELECT strftime('%Y-%m', c.first_day) AS cohort_month,
           (strftime('%Y', a.day) - strftime('%Y', c.first_day)) * 12
             + (strftime('%m', a.day) - strftime('%m', c.first_day)) AS month_offset,
           a.user_id
    FROM activity AS a
    JOIN cohort AS c ON c.user_id = a.user_id
),
grid AS (
    SELECT cohort_month, month_offset, COUNT(DISTINCT user_id) AS retained
    FROM offsets GROUP BY cohort_month, month_offset
)
SELECT s.cohort_month, s.cohort_size AS size,
       MAX(CASE WHEN g.month_offset = 0 THEN g.retained END) AS m0,
       MAX(CASE WHEN g.month_offset = 1 THEN g.retained END) AS m1,
       MAX(CASE WHEN g.month_offset = 2 THEN g.retained END) AS m2,
       MAX(CASE WHEN g.month_offset = 3 THEN g.retained END) AS m3
FROM sized AS s
LEFT JOIN grid AS g ON g.cohort_month = s.cohort_month
GROUP BY s.cohort_month, s.cohort_size
ORDER BY s.cohort_month;
```

```output
cohort_month | size | m0 | m1   | m2   | m3
-------------+------+----+------+------+-----
2026-01      | 4    | 4  | 2    | 2    | 1
2026-02      | 3    | 3  | 1    | 2    | NULL
2026-03      | 2    | 2  | 1    | NULL | NULL
2026-04      | 1    | 1  | NULL | NULL | NULL
(4 rows)
```

The triangle shape is visible: the newest cohort has one cell and the oldest
has four. Every `NULL` below the diagonal is a month that has not happened.

| Cell | Meaning |
| --- | --- |
| A number | That many users were active |
| `NULL` above the diagonal | Nobody came back that month |
| `NULL` below the diagonal | The month has not happened yet |

Both blanks print identically, and they mean opposite things. January's
`m1 = 3` and April's `m1 = NULL` are a measurement and an absence of one.

:::warning
`COALESCE(retained, 0)` on a cohort table is the standard mistake. It turns
"we have not measured this yet" into "nobody retained", and the newest cohorts
are exactly the ones a growth report is looking at.
:::

## Separating the two blanks

```sql
WITH cohort AS (
    SELECT user_id, MIN(day) AS first_day FROM activity GROUP BY user_id
),
sized AS (
    SELECT strftime('%Y-%m', first_day) AS cohort_month, COUNT(*) AS cohort_size
    FROM cohort GROUP BY strftime('%Y-%m', first_day)
),
offsets AS (
    SELECT strftime('%Y-%m', c.first_day) AS cohort_month,
           (strftime('%Y', a.day) - strftime('%Y', c.first_day)) * 12
             + (strftime('%m', a.day) - strftime('%m', c.first_day)) AS month_offset,
           a.user_id
    FROM activity AS a
    JOIN cohort AS c ON c.user_id = a.user_id
),
grid AS (
    SELECT cohort_month, month_offset, COUNT(DISTINCT user_id) AS retained
    FROM offsets GROUP BY cohort_month, month_offset
),
spine(month_offset) AS (VALUES (0), (1), (2), (3)),
latest AS (SELECT strftime('%Y-%m', MAX(day)) AS last_month FROM activity)
SELECT s.cohort_month, p.month_offset,
       CASE
           WHEN (CAST(substr(s.cohort_month, 1, 4) AS INTEGER) * 12
                 + CAST(substr(s.cohort_month, 6, 2) AS INTEGER) + p.month_offset)
                >
                (CAST(substr(l.last_month, 1, 4) AS INTEGER) * 12
                 + CAST(substr(l.last_month, 6, 2) AS INTEGER))
           THEN 'not yet'
           ELSE CAST(COALESCE(g.retained, 0) AS TEXT)
       END AS cell
FROM sized AS s
CROSS JOIN spine AS p
CROSS JOIN latest AS l
LEFT JOIN grid AS g
  ON g.cohort_month = s.cohort_month AND g.month_offset = p.month_offset
ORDER BY s.cohort_month, p.month_offset;
```

```output
cohort_month | month_offset | cell
-------------+--------------+--------
2026-01      | 0            | 4
2026-01      | 1            | 2
2026-01      | 2            | 2
2026-01      | 3            | 1
2026-02      | 0            | 3
2026-02      | 1            | 1
2026-02      | 2            | 2
2026-02      | 3            | not yet
2026-03      | 0            | 2
2026-03      | 1            | 1
2026-03      | 2            | not yet
2026-03      | 3            | not yet
2026-04      | 0            | 1
2026-04      | 1            | not yet
2026-04      | 2            | not yet
2026-04      | 3            | not yet
(16 rows)
```

Now every cell says what it is. A `0` means measured and nobody returned; a
`not yet` means the month is in the future.

The `CROSS JOIN` against a spine of offsets is what creates the cells that
have no data. A `GROUP BY` can only produce rows for data that exists, so the
empty cells have to be generated and then filled.

Converting `'2026-01'` back into a comparable number is the clumsy part, and
it is clumsy because the month was stored as text. A schema with a real date
type, or an integer month number, makes this a subtraction.

## Why it works

A cohort table is a two-dimensional grouping where one dimension is derived
from the data and the other is a difference.

```text
cohort     ← the user's FIRST month           (one per user, fixed)
offset     ← this month minus the first month (many per user)
cell       ← distinct users at that (cohort, offset)
```

The cohort has to be computed before anything else can use it. That is why
every version above starts with the same `MIN(day) GROUP BY user_id`. The
value is then joined back onto every activity row, so each row knows when it
happened and when its user started.

Three things make the result correct rather than merely plausible.

**One cohort per user, forever.** The cohort comes from an aggregate over the
user's whole history, not from the row being counted. Taking it from the row
would put a user in a new cohort every month, collapsing the triangle into a
diagonal.

**Distinct users in the cell.** The unit is people. A user active ten times in
March is one retained user, and `COUNT(DISTINCT user_id)` is the only part of
the query enforcing that.

**The cohort's own size as the denominator.** Dividing by the previous month
gives survival between months, and survival compounds. Three consecutive 80%
months is 51% retention, and the eye reads three 80%s as healthy. Dividing by
the cohort size makes each column comparable across rows, which is the point
of drawing a triangle.

The missing cells are not a presentation detail. A `GROUP BY` emits rows only
for combinations that occur, and both kinds of absence occur as no row at all.
Only the query can tell them apart, because only the query knows where the
data ends.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Cohort taken from the activity row | Users move cohort every month; the triangle flattens | Cohort from `MIN(day)` per user |
| `COUNT(*)` in the cell | Counts actions; a heavy user inflates their cohort | `COUNT(DISTINCT user_id)` |
| Dividing by the previous month | Compounding survival, not comparable retention | Divide by cohort size |
| `COALESCE(retained, 0)` everywhere | Future months report as total churn | Compare against the data's last month |
| Subtracting month numbers only | Minus eleven across a year boundary | `years * 12 + months` |
| No spine of offsets | Empty cells vanish and the row shortens | `CROSS JOIN` a generated list |
| Mixing signup-date and first-activity cohorts | Month 0 is sometimes 100% and sometimes not | Pick one and say which |

## Practice

<details><summary><strong>Medium.</strong> Report the curve rather than the triangle: average retention at each offset across all cohorts that have reached it.</summary>

Averaging down a column is only honest over the cohorts old enough to have
that column. A cohort with no month 3 must not be averaged in as a zero.

```sql
WITH cohort AS (
    SELECT user_id, MIN(day) AS first_day FROM activity GROUP BY user_id
),
sized AS (
    SELECT strftime('%Y-%m', first_day) AS cohort_month, COUNT(*) AS cohort_size
    FROM cohort GROUP BY strftime('%Y-%m', first_day)
),
offsets AS (
    SELECT strftime('%Y-%m', c.first_day) AS cohort_month,
           (strftime('%Y', a.day) - strftime('%Y', c.first_day)) * 12
             + (strftime('%m', a.day) - strftime('%m', c.first_day)) AS month_offset,
           a.user_id
    FROM activity AS a
    JOIN cohort AS c ON c.user_id = a.user_id
),
grid AS (
    SELECT cohort_month, month_offset, COUNT(DISTINCT user_id) AS retained
    FROM offsets GROUP BY cohort_month, month_offset
),
spine(month_offset) AS (VALUES (0), (1), (2), (3)),
eligible AS (
    SELECT s.cohort_month, s.cohort_size, p.month_offset,
           COALESCE(g.retained, 0) AS retained
    FROM sized AS s
    CROSS JOIN spine AS p
    LEFT JOIN grid AS g
      ON g.cohort_month = s.cohort_month AND g.month_offset = p.month_offset
    WHERE (CAST(substr(s.cohort_month, 1, 4) AS INTEGER) * 12
           + CAST(substr(s.cohort_month, 6, 2) AS INTEGER) + p.month_offset) <= 2026 * 12 + 4
)
SELECT month_offset,
       COUNT(*)                                         AS cohorts_measured,
       SUM(cohort_size)                                 AS users_in_base,
       SUM(retained)                                    AS users_retained,
       ROUND(100.0 * SUM(retained) / SUM(cohort_size), 1) AS pct
FROM eligible
GROUP BY month_offset
ORDER BY month_offset;
```

```output
month_offset | cohorts_measured | users_in_base | users_retained | pct
-------------+------------------+---------------+----------------+------
0            | 4                | 10            | 10             | 100.0
1            | 3                | 9             | 4              | 44.4
2            | 2                | 7             | 4              | 57.1
3            | 1                | 4             | 1              | 25.0
(4 rows)
```

The curve does not fall smoothly: 100, 44.4, 57.1, 25.0. Month 2 is higher
than month 1.

That is not a data error, and it is the reason to print `cohorts_measured`.
Each row averages a different set of cohorts, so the curve is comparing
populations rather than tracking one. Month 1 includes the February cohort,
whose month 1 was poor; month 2 does not include it at all.

A retention curve built this way is only honest where the cohort set is
stable. Restricting it to cohorts old enough to have reached the deepest
offset fixes that, at the cost of discarding most of the data.

`SUM(retained) / SUM(cohort_size)` is a weighted average, not the average of
the percentages. The two differ whenever the cohorts are different sizes, and
they are always different sizes. Averaging percentages gives a four-user
cohort and a one-user cohort equal say, which is almost never what is wanted.

`cohorts_measured` is in the output for a reason. A 50% figure from four
cohorts and a 50% figure from one are different claims. A curve that does not
carry its base invites the reader to trust the thin end.

</details>

<details><summary><strong>Hard.</strong> Distinguish returning from continuous. Report, for each cohort, how many users were active every month since joining, against how many came back after a gap.</summary>

Two different shapes of loyalty hide behind the same retention number. A user
active in months 0, 1, 2 and 3 and one active in 0 and 3 both count as
retained at month 3.

```sql
WITH cohort AS (
    SELECT user_id, MIN(day) AS first_day FROM activity GROUP BY user_id
),
months AS (
    SELECT DISTINCT a.user_id,
           strftime('%Y-%m', c.first_day) AS cohort_month,
           (strftime('%Y', a.day) - strftime('%Y', c.first_day)) * 12
             + (strftime('%m', a.day) - strftime('%m', c.first_day)) AS month_offset
    FROM activity AS a
    JOIN cohort AS c ON c.user_id = a.user_id
),
shape AS (
    SELECT user_id, cohort_month,
           COUNT(*)        AS months_active,
           MAX(month_offset) AS last_offset
    FROM months
    GROUP BY user_id, cohort_month
)
SELECT cohort_month,
       COUNT(*) AS users,
       SUM(CASE WHEN months_active = last_offset + 1 THEN 1 ELSE 0 END) AS continuous,
       SUM(CASE WHEN months_active < last_offset + 1 THEN 1 ELSE 0 END) AS returned_after_gap,
       group_concat(
           CASE WHEN months_active < last_offset + 1 THEN user_id END, ', '
       ) AS gap_users
FROM shape
GROUP BY cohort_month
ORDER BY cohort_month;
```

```output
cohort_month | users | continuous | returned_after_gap | gap_users
-------------+-------+------------+--------------------+----------
2026-01      | 4     | 3          | 1                  | 4
2026-02      | 3     | 2          | 1                  | 7
2026-03      | 2     | 2          | 0                  | NULL
2026-04      | 1     | 1          | 0                  | NULL
(4 rows)
```

Two users came back after a gap. User 4 was active in January and March, and
user 7 in February and April — both skipped the month in between. Everybody
else who stayed, stayed continuously.

The test is `months_active = last_offset + 1`. A user whose last offset is 3
has spanned four months, so four active months means no gap and fewer means a
gap. The `+ 1` is the fencepost, and getting it wrong reports every continuous
user as having a gap.

`SELECT DISTINCT` in the `months` CTE does the work that `COUNT(DISTINCT …)`
did in the main query. Without it, user 1's two January rows would count as
two active months and the gap test would misfire. It is the same discipline,
applied a step earlier.

What this shows is that "retained at month 3" is not one population. A product
with many gap-returners has a different problem from one with few, and the
retention triangle on its own cannot tell them apart.

</details>

:::keypoints
- The cohort comes from an aggregate over the user's history, never from the row being counted.
- The cell counts **distinct users**; `COUNT(*)` counts actions.
- Divide by the cohort's own size, so columns are comparable across rows.
- `years * 12 + months`, or the offset goes negative across a year boundary.
- An empty cell is either "nobody returned" or "not yet measured" — print them differently.
- `CROSS JOIN` a spine of offsets to create the cells that have no data.
:::
