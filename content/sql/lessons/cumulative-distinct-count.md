---
title: Cumulative distinct count
description: Running counts of distinct values, why COUNT(DISTINCT x) OVER is not allowed, and the first-appearance trick that replaces it.
kind: lesson
track: sql
block: J · Interview queries
order: 76
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: COUNT(DISTINCT x) is not permitted as a window function in most engines. Mark each value's first appearance with ROW_NUMBER, then take a running SUM of those markers — a cumulative distinct count without any DISTINCT at all.
faq:
  - question: Why can I not write COUNT(DISTINCT x) OVER (ORDER BY day)?
    answer: The standard does not define DISTINCT for window aggregates, and PostgreSQL, SQLite and SQL Server all reject it. Oracle allows a limited form. The first-appearance rewrite works everywhere.
  - question: How does the first-appearance trick work?
    answer: Number each value's occurrences with ROW_NUMBER partitioned by that value. The row numbered 1 is the first time it ever appeared, so summing those 1s cumulatively counts distinct values seen so far.
  - question: Does this handle values that reappear later?
    answer: Yes — that is the point. Only the first occurrence contributes, so a returning user is counted once no matter how many times they come back.
  - question: What about counting distinct values in a sliding window?
    answer: Much harder, because a value can leave the window. The first-appearance trick only works for cumulative windows that never shrink.
---

"How many distinct users had we seen by each day" is a standard growth metric
and the obvious query does not compile.

```sql setup
CREATE TABLE visits (
    id      INTEGER PRIMARY KEY,
    day     TEXT    NOT NULL,
    user_id INTEGER NOT NULL
) STRICT;

INSERT INTO visits (id, day, user_id) VALUES
    (1,  '2026-03-01', 1),
    (2,  '2026-03-01', 2),
    (3,  '2026-03-02', 1),   -- returning
    (4,  '2026-03-02', 3),
    (5,  '2026-03-03', 2),   -- returning
    (6,  '2026-03-03', 4),
    (7,  '2026-03-03', 5),
    (8,  '2026-03-04', 1),   -- returning
    (9,  '2026-03-05', 6),
    (10, '2026-03-05', 3);   -- returning
```

```sql
SELECT day, COUNT(*) AS visits, COUNT(DISTINCT user_id) AS distinct_users
FROM visits GROUP BY day ORDER BY day;
```

```output
day        | visits | distinct_users
-----------+--------+---------------
2026-03-01 | 2      | 2
2026-03-02 | 2      | 2
2026-03-03 | 3      | 3
2026-03-04 | 1      | 1
2026-03-05 | 2      | 2
(5 rows)
```

Per-day counts are easy. The cumulative version is the question: 2, 3, 5, 5,
6 distinct users seen so far.

:::warning
`COUNT(DISTINCT x) OVER (...)` is **not valid** as a window function in most
engines. The pattern below is the portable answer.
:::

| Step | Expression |
| --- | --- |
| 1. Mark each value's **first** appearance | `ROW_NUMBER() OVER (PARTITION BY value ORDER BY day, id) = 1` |
| 2. Running total of those markers | `SUM(is_first) OVER (ORDER BY day ROWS UNBOUNDED PRECEDING)` |

:::note
This works because a cumulative frame only ever **grows**. It does not extend to
sliding windows, where values can leave again.
:::

## The query that does not work

```sql
SELECT day, COUNT(DISTINCT user_id) OVER (ORDER BY day) AS running_distinct
FROM visits
ORDER BY day;
```

```output
Error: DISTINCT is not supported for window functions
```

Rejected. `DISTINCT` is not defined for window aggregates in the SQL standard,
and PostgreSQL, SQLite and SQL Server all refuse it. Oracle permits a limited
form; MySQL does not.

This is worth knowing cold, because it is the first thing everybody writes.

## The first-appearance trick

```sql
SELECT day, user_id,
       ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day, id) AS nth_visit,
       CASE WHEN ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day, id) = 1
            THEN 1 ELSE 0 END AS is_new
FROM visits
ORDER BY day, id;
```

```output
day        | user_id | nth_visit | is_new
-----------+---------+-----------+-------
2026-03-01 | 1       | 1         | 1
2026-03-01 | 2       | 1         | 1
2026-03-02 | 1       | 2         | 0
2026-03-02 | 3       | 1         | 1
2026-03-03 | 2       | 2         | 0
2026-03-03 | 4       | 1         | 1
2026-03-03 | 5       | 1         | 1
2026-03-04 | 1       | 3         | 0
2026-03-05 | 6       | 1         | 1
2026-03-05 | 3       | 2         | 0
(10 rows)
```

`is_new` is 1 exactly once per user — on their **first** visit. Everything
else follows: a cumulative distinct count is a running sum of first
appearances.

```sql
WITH marked AS (
    SELECT day, user_id,
           CASE WHEN ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day, id) = 1
                THEN 1 ELSE 0 END AS is_new
    FROM visits
)
SELECT day,
       SUM(is_new)                                      AS new_users,
       SUM(SUM(is_new)) OVER (ORDER BY day
                              ROWS UNBOUNDED PRECEDING) AS distinct_so_far,
       COUNT(*)                                         AS visits
FROM marked
GROUP BY day
ORDER BY day;
```

```output
day        | new_users | distinct_so_far | visits
-----------+-----------+-----------------+-------
2026-03-01 | 2         | 2               | 2
2026-03-02 | 1         | 3               | 2
2026-03-03 | 2         | 5               | 3
2026-03-04 | 0         | 5               | 1
2026-03-05 | 1         | 6               | 2
(5 rows)
```

2, 3, 5, 5, 6 — exactly the expected sequence. Note 2026-03-04 adds no new
users, because user 1 had already been seen, and the cumulative column
correctly stays flat rather than double-counting.

```text
ROW_NUMBER per user     turns "distinct" into "first occurrence"
= 1 THEN 1 ELSE 0       a marker column, one per distinct value
running SUM of markers  the cumulative distinct count
```

**The trick converts a set problem into an arithmetic one**, which is why it
works where `COUNT(DISTINCT)` cannot: summing is incremental, and counting
distinct values is not.

## The MIN(day) variant

Equivalent, and sometimes clearer:

```sql
WITH first_seen AS (
    SELECT user_id, MIN(day) AS first_day FROM visits GROUP BY user_id
),
days AS (SELECT DISTINCT day FROM visits)
SELECT d.day,
       COUNT(f.user_id) AS new_users,
       SUM(COUNT(f.user_id)) OVER (ORDER BY d.day
                                   ROWS UNBOUNDED PRECEDING) AS distinct_so_far
FROM days AS d
LEFT JOIN first_seen AS f ON f.first_day = d.day
GROUP BY d.day
ORDER BY d.day;
```

```output
day        | new_users | distinct_so_far
-----------+-----------+----------------
2026-03-01 | 2         | 2
2026-03-02 | 1         | 3
2026-03-03 | 2         | 5
2026-03-04 | 0         | 5
2026-03-05 | 1         | 6
(5 rows)
```

Same answer by a different route: compute each user's first day, then count
how many users had their first day on each date. For a one-off report this
reads more obviously, and it needs a `LEFT JOIN` so that a day on which nobody
was new still appears.

## The correlated-subquery version

```sql
SELECT d.day,
       (SELECT COUNT(DISTINCT v.user_id) FROM visits AS v WHERE v.day <= d.day)
           AS distinct_so_far
FROM (SELECT DISTINCT day FROM visits) AS d
ORDER BY d.day;
```

```output
day        | distinct_so_far
-----------+----------------
2026-03-01 | 2
2026-03-02 | 3
2026-03-03 | 5
2026-03-04 | 5
2026-03-05 | 6
(5 rows)
```

Correct, and this is the one to avoid. `COUNT(DISTINCT)` is legal here because
it is an ordinary aggregate in a scalar subquery rather than a window
function — but the subquery re-scans all earlier rows for every day, so the
cost is quadratic in the number of days.

```text
first-appearance   one pass, O(n log n) for the sort
correlated         O(days x rows) — fine for 5 days, fatal for 5 years
```

It is worth being able to write, because it is the version that proves your
answer: a cheap query and an obviously-correct query agreeing is a good check.

## Per group

```sql
WITH marked AS (
    SELECT day, user_id, user_id % 2 AS cohort,
           CASE WHEN ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day, id) = 1
                THEN 1 ELSE 0 END AS is_new
    FROM visits
)
SELECT cohort, day,
       SUM(is_new) AS new_users,
       SUM(SUM(is_new)) OVER (PARTITION BY cohort ORDER BY day
                              ROWS UNBOUNDED PRECEDING) AS distinct_so_far
FROM marked
GROUP BY cohort, day
ORDER BY cohort, day;
```

```output
cohort | day        | new_users | distinct_so_far
-------+------------+-----------+----------------
0      | 2026-03-01 | 1         | 1
0      | 2026-03-03 | 1         | 2
0      | 2026-03-05 | 1         | 3
1      | 2026-03-01 | 1         | 1
1      | 2026-03-02 | 1         | 2
1      | 2026-03-03 | 1         | 3
1      | 2026-03-04 | 0         | 3
1      | 2026-03-05 | 0         | 3
(8 rows)
```

A `PARTITION BY` on the running sum restarts the count per cohort. Note the
inner `ROW_NUMBER` is still partitioned by `user_id` alone — a user's first
visit is their first visit regardless of which cohort you are reporting, and
partitioning that by cohort too would be wrong if users could change cohort.

## Why it works

`COUNT(DISTINCT x)` is not incremental. To extend a distinct count by one row
you have to know whether that row's value has been seen before — which means
remembering the whole set, not just the count. Window functions are defined as
aggregates over a frame, and an aggregate that cannot be computed
incrementally does not fit the model, which is why the standard omits
`DISTINCT` from window aggregates rather than merely leaving it unimplemented.

The first-appearance rewrite sidesteps the problem by moving the deduplication
**before** the aggregation. Once each user contributes exactly one marked row,
counting distinct users becomes counting marked rows — and counting is
perfectly incremental, so `SUM` over a window works.

That is a general technique worth naming: **when an aggregate cannot be made
incremental, change the rows so that a simpler aggregate answers the same
question.** The same move turns "distinct values per group" into a two-stage
`GROUP BY`, and "count of things matching a condition" into
`SUM(CASE WHEN … THEN 1 ELSE 0 END)`.

The limitation is equally instructive. The trick depends on the window never
shrinking: a cumulative frame only ever adds rows, so a value marked as first-
seen stays seen. In a *sliding* window — distinct users in the last 7 days —
values leave the frame, and a value's first appearance may fall outside it
while later appearances remain. No marker column can express that, which is
why rolling distinct counts are genuinely hard and usually computed outside
SQL or with an approximate structure such as HyperLogLog.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `COUNT(DISTINCT x) OVER (...)` | Rejected by most engines | The mark-and-sum pattern |
| Forgetting the frame clause on the running sum | The default `RANGE` frame makes tied days share a total | `ROWS UNBOUNDED PRECEDING` |
| Partitioning the inner `ROW_NUMBER` by the reporting group | A user's first visit is not relative to the group | Partition by the **value** |
| The correlated subquery at scale | Quadratic — and correct, which is the worst combination | The window pattern |
| Counting first appearances without a tie-break | Which visit is "first" becomes arbitrary | Add `, id` |
| Assuming it extends to sliding windows | Values can leave a sliding frame | It is cumulative only |

## Practice

<details><summary>Report daily new users, returning users, cumulative distinct users, and what share of each day's visits were from first-timers.</summary>

```sql
WITH marked AS (
    SELECT day, user_id,
           CASE WHEN ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day, id) = 1
                THEN 1 ELSE 0 END AS is_new
    FROM visits
),
daily AS (
    SELECT day,
           COUNT(*)                   AS visits,
           SUM(is_new)                AS new_users,
           COUNT(*) - SUM(is_new)     AS returning_visits,
           COUNT(DISTINCT user_id)    AS distinct_users_today
    FROM marked
    GROUP BY day
)
SELECT day,
       visits,
       distinct_users_today,
       new_users,
       returning_visits,
       SUM(new_users) OVER (ORDER BY day ROWS UNBOUNDED PRECEDING) AS distinct_so_far,
       ROUND(100.0 * new_users / visits, 1) AS pct_first_time
FROM daily
ORDER BY day;
```

```output
day        | visits | distinct_users_today | new_users | returning_visits | distinct_so_far | pct_first_time
-----------+--------+----------------------+-----------+------------------+-----------------+---------------
2026-03-01 | 2      | 2                    | 2         | 0                | 2               | 100.0
2026-03-02 | 2      | 2                    | 1         | 1                | 3               | 50.0
2026-03-03 | 3      | 3                    | 2         | 1                | 5               | 66.7
2026-03-04 | 1      | 1                    | 0         | 1                | 5               | 0.0
2026-03-05 | 2      | 2                    | 1         | 1                | 6               | 50.0
(5 rows)
```

Five days of growth, with the cumulative column rising to 6 and standing still
on the day that brought no new users.

Two things worth reading closely.

`COUNT(DISTINCT user_id)` appears in the `daily` CTE and is perfectly legal
there — it is a plain aggregate under a `GROUP BY`, not a window function. The
restriction is specifically about `OVER`, and conflating the two is what makes
people think the whole rewrite is necessary when only the cumulative part is.

`pct_first_time` falls from 100% on day one to 0% on day four and back to 50%
on day five. That ratio is the metric the whole query exists for — a product
whose daily visits are mostly first-timers is acquiring, and one whose visits
are mostly returning is retaining, and the cumulative count alone cannot
distinguish them.

```text
new_users           first appearances on that day
returning_visits    visits - new_users, not distinct returning USERS
distinct_so_far     the running sum, flat on day four
```

That middle definition is a deliberate narrowing worth noting: it counts
*visits* from returning users rather than returning *users*, which differ the
moment somebody visits twice in a day. The sample data has no such case, so
both readings agree here — and they would silently diverge on real traffic,
which is why the column is named for what it actually measures.

</details>

:::keypoints
- There is no `COUNT(DISTINCT ...)` window function — mark first appearances instead.
- `ROW_NUMBER() OVER (PARTITION BY value ORDER BY day) = 1` is the marker.
- A running `SUM` of those markers is the cumulative distinct count.
- Partition the marker by the **value**, not by the reporting group.
- The trick depends on the frame only growing, so it does not work for sliding windows.
:::
