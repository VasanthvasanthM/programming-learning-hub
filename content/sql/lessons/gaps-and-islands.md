---
title: Gaps and islands
description: Collapsing a monitor's minute-by-minute checks into outage windows, the row-number trick that groups consecutive rows, and why the gap size is a decision.
kind: lesson
track: sql
block: J · Interview queries
order: 66
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Subtract a row number from the sequence value. Consecutive rows give a constant difference, so grouping by that difference collapses each run into one island. The gaps are then the space between one island's end and the next island's start.
faq:
  - question: Why does subtracting a row number work?
    answer: Both the value and the row number increase by one along a run, so their difference stays constant. A break in the sequence moves the difference to a new constant, which starts a new group.
  - question: Does it work when the sequence has duplicates?
    answer: Not with ROW_NUMBER, which keeps counting through them. Use DENSE_RANK over the distinct value instead, or de-duplicate first.
  - question: How do I do this with dates rather than integers?
    answer: Convert the date to a day number first, with julianday or a date difference. The trick needs a value that increases by exactly one per step.
  - question: What counts as consecutive?
    answer: That is yours to define. One minute apart is consecutive for a per-minute monitor; five minutes apart is a different question with a different answer, and the query should name the threshold.
---

**Difficulty: Hard** · Needs: `ROW_NUMBER`, a grouping expression

The monitor writes one row per minute per service, with a status. The
incident review does not want 400 rows. It wants "the API was down from 09:03
to 09:05".

## The problem

| Rule | Why it is there |
| --- | --- |
| Collapse consecutive failures into one window | An outage is one event, not forty |
| One row per outage, with start, end and length | That is what goes in the review |
| A single isolated failure is still an outage | A one-minute window, not a dropped row |
| Two services fail independently | Runs must not join across services |

## The data

```sql setup
CREATE TABLE health_check (
    id         INTEGER PRIMARY KEY,
    service    TEXT NOT NULL,
    checked_at TEXT NOT NULL,
    status     TEXT NOT NULL
) STRICT;

INSERT INTO health_check (id, service, checked_at, status) VALUES
    (1,  'api', '2026-05-12T09:01', 'up'),
    (2,  'api', '2026-05-12T09:02', 'up'),
    (3,  'api', '2026-05-12T09:03', 'down'),
    (4,  'api', '2026-05-12T09:04', 'down'),
    (5,  'api', '2026-05-12T09:05', 'down'),
    (6,  'api', '2026-05-12T09:06', 'up'),
    (7,  'api', '2026-05-12T09:07', 'down'),
    (8,  'api', '2026-05-12T09:08', 'up'),
    (9,  'api', '2026-05-12T09:09', 'up'),
    (10, 'api', '2026-05-12T09:10', 'down'),
    (11, 'api', '2026-05-12T09:11', 'down'),
    (12, 'web', '2026-05-12T09:01', 'up'),
    (13, 'web', '2026-05-12T09:02', 'down'),
    (14, 'web', '2026-05-12T09:03', 'down'),
    (15, 'web', '2026-05-12T09:04', 'up'),
    (16, 'web', '2026-05-12T09:05', 'up');
```

```sql
SELECT service, substr(checked_at, 12) AS minute, status
FROM health_check
ORDER BY service, checked_at;
```

```output
service | minute | status
--------+--------+-------
api     | 09:01  | up
api     | 09:02  | up
api     | 09:03  | down
api     | 09:04  | down
api     | 09:05  | down
api     | 09:06  | up
api     | 09:07  | down
api     | 09:08  | up
api     | 09:09  | up
api     | 09:10  | down
api     | 09:11  | down
web     | 09:01  | up
web     | 09:02  | down
web     | 09:03  | down
web     | 09:04  | up
web     | 09:05  | up
(16 rows)
```

By eye, `api` had three outages — a three-minute one, a one-minute one, and a
two-minute one still open at the end of the data. `web` had one.

:::syntax
```sql
SELECT MIN(checked_at), MAX(checked_at), COUNT(*)
FROM (
    SELECT service, checked_at,
           ROW_NUMBER() OVER (ORDER BY checked_at)                        AS all_rows,
           ROW_NUMBER() OVER (PARTITION BY status ORDER BY checked_at)    AS same_status
    FROM health_check
)
WHERE status = 'down'
GROUP BY all_rows - same_status;
```

"Two row numbers whose difference is constant along a run."
:::

## The trick, one column at a time

```sql
SELECT substr(checked_at, 12) AS minute, status,
       ROW_NUMBER() OVER (ORDER BY checked_at) AS all_rows,
       ROW_NUMBER() OVER (PARTITION BY status ORDER BY checked_at) AS same_status,
       ROW_NUMBER() OVER (ORDER BY checked_at)
         - ROW_NUMBER() OVER (PARTITION BY status ORDER BY checked_at) AS island
FROM health_check
WHERE service = 'api'
ORDER BY checked_at;
```

```output
minute | status | all_rows | same_status | island
-------+--------+----------+-------------+-------
09:01  | up     | 1        | 1           | 0
09:02  | up     | 2        | 2           | 0
09:03  | down   | 3        | 1           | 2
09:04  | down   | 4        | 2           | 2
09:05  | down   | 5        | 3           | 2
09:06  | up     | 6        | 3           | 3
09:07  | down   | 7        | 4           | 3
09:08  | up     | 8        | 4           | 4
09:09  | up     | 9        | 5           | 4
09:10  | down   | 10       | 5           | 5
09:11  | down   | 11       | 6           | 5
(11 rows)
```

Read the `island` column down the `down` rows. Minutes 09:03 to 09:05 all
show 2, minute 09:07 shows 3, and minutes 09:10 and 09:11 both show 5.

Each run of consecutive same-status rows shares a number, and a different run
gets a different one. That is the whole technique.

Why it works, in one line: both counters advance by one for each row inside a
run, so their difference does not change. When a run is interrupted, the
all-rows counter keeps going while the same-status counter pauses, and the
difference jumps.

```text
minute  status  all_rows  same_status  difference
09:01   up        1          1            0   ┐ up island 0
09:02   up        2          2            0   ┘
09:03   down      3          1            2   ┐
09:04   down      4          2            2   ├ down island 2
09:05   down      5          3            2   ┘
09:06   up        6          3            3     up island 3
09:07   down      7          4            3     down island 3
```

Note that the `up` run and the `down` run both reach difference 3. The number
is only unique **within a status**, which is why the status has to stay in
the `GROUP BY` or be filtered to one value.

## The answer

```sql
SELECT service,
       substr(MIN(checked_at), 12) AS down_from,
       substr(MAX(checked_at), 12) AS down_to,
       COUNT(*) AS minutes_down
FROM (
    SELECT service, checked_at, status,
           ROW_NUMBER() OVER (PARTITION BY service ORDER BY checked_at)
             - ROW_NUMBER() OVER (PARTITION BY service, status ORDER BY checked_at)
             AS island
    FROM health_check
)
WHERE status = 'down'
GROUP BY service, island
ORDER BY service, down_from;
```

```output
service | down_from | down_to | minutes_down
--------+-----------+---------+-------------
api     | 09:03     | 09:05   | 3
api     | 09:07     | 09:07   | 1
api     | 09:10     | 09:11   | 2
web     | 09:02     | 09:03   | 2
(4 rows)
```

Four outages across two services, each one row. The single failure at 09:07
is its own one-minute window, and the open outage at the end of the data runs
09:10 to 09:11.

`PARTITION BY service` appears in both windows. Without it the two services'
rows interleave and a run can appear to continue across the boundary.

:::warning
The filter must come **after** the island number is computed. Filtering to
`status = 'down'` first removes the `up` rows, the all-rows counter stops
skipping them, and every outage merges into one.
:::

```sql
SELECT substr(MIN(checked_at), 12) AS down_from,
       substr(MAX(checked_at), 12) AS down_to,
       COUNT(*) AS minutes_down
FROM (
    SELECT checked_at,
           ROW_NUMBER() OVER (ORDER BY checked_at)
             - ROW_NUMBER() OVER (PARTITION BY status ORDER BY checked_at) AS island
    FROM health_check
    WHERE service = 'api' AND status = 'down'
)
GROUP BY island;
```

```output
down_from | down_to | minutes_down
----------+---------+-------------
09:03     | 09:11   | 6
(1 row)
```

One row: a six-minute outage from 09:03 to 09:11, which never happened. The
service was up for three of those minutes.

The query is unchanged apart from where the filter sits. With only `down`
rows left, `PARTITION BY status` has a single partition, so the two counters
become identical and every island number is zero. One group, one outage, and
nothing in the result says it is wrong.

## The other form: a step counter

A second way to find the boundaries is to ask each row whether it starts a
run, then take a running sum of those answers:

```sql
SELECT substr(checked_at, 12) AS minute, status, starts_run,
       SUM(starts_run) OVER (ORDER BY checked_at) AS run_id
FROM (
    SELECT checked_at, status,
           CASE WHEN status = LAG(status) OVER (ORDER BY checked_at)
                THEN 0 ELSE 1 END AS starts_run
    FROM health_check
    WHERE service = 'api'
)
ORDER BY checked_at;
```

```output
minute | status | starts_run | run_id
-------+--------+------------+-------
09:01  | up     | 1          | 1
09:02  | up     | 0          | 1
09:03  | down   | 1          | 2
09:04  | down   | 0          | 2
09:05  | down   | 0          | 2
09:06  | up     | 1          | 3
09:07  | down   | 1          | 4
09:08  | up     | 1          | 5
09:09  | up     | 0          | 5
09:10  | down   | 1          | 6
09:11  | down   | 0          | 6
(11 rows)
```

`LAG` compares each row to the one before. A change of status scores 1, and
the running `SUM` turns those into a group number that increments at each
boundary.

| | Needs | Handles |
| --- | --- | --- |
| Two row numbers | A value with no duplicates per group | Equal-spaced sequences |
| `LAG` plus running `SUM` | Nothing in particular | Any boundary rule you can express |

The step counter is the more general of the two. It does not care whether the
sequence is evenly spaced, and the boundary condition can be anything — a
status change, a gap wider than five minutes, a different user. That makes it
the form to reach for when "consecutive" means something other than "adjacent
integers".

```sql
SELECT substr(MIN(checked_at), 12) AS down_from,
       substr(MAX(checked_at), 12) AS down_to,
       COUNT(*) AS minutes_down
FROM (
    SELECT checked_at, status,
           SUM(starts_run) OVER (ORDER BY checked_at) AS run_id
    FROM (
        SELECT checked_at, status,
               CASE WHEN status = LAG(status) OVER (ORDER BY checked_at)
                    THEN 0 ELSE 1 END AS starts_run
        FROM health_check
        WHERE service = 'api'
    )
)
WHERE status = 'down'
GROUP BY run_id
ORDER BY down_from;
```

```output
down_from | down_to | minutes_down
----------+---------+-------------
09:03     | 09:05   | 3
09:07     | 09:07   | 1
09:10     | 09:11   | 2
(3 rows)
```

The same three `api` outages.

## The gaps

The islands are the outages. The gaps are the healthy stretches between them,
and they come from `LEAD` over the island list:

```sql
WITH outages AS (
    SELECT MIN(checked_at) AS down_from, MAX(checked_at) AS down_to
    FROM (
        SELECT checked_at, status,
               ROW_NUMBER() OVER (ORDER BY checked_at)
                 - ROW_NUMBER() OVER (PARTITION BY status ORDER BY checked_at) AS island
        FROM health_check WHERE service = 'api'
    )
    WHERE status = 'down'
    GROUP BY island
)
SELECT substr(down_to, 12) AS recovered_at,
       substr(LEAD(down_from) OVER (ORDER BY down_from), 12) AS next_failure,
       CAST((strftime('%s', LEAD(down_from) OVER (ORDER BY down_from))
             - strftime('%s', down_to)) / 60 AS INTEGER) - 1 AS minutes_healthy
FROM outages
ORDER BY down_from;
```

```output
recovered_at | next_failure | minutes_healthy
-------------+--------------+----------------
09:05        | 09:07        | 1
09:07        | 09:10        | 2
09:11        | NULL         | NULL
(3 rows)
```

Two gaps and a trailing `NULL`. The `NULL` is the last outage, which has no
next failure to measure against. That is correct, and different from a gap of
zero.

The `- 1` matters. The elapsed time from the end of one outage to the start of
the next counts both endpoint minutes, and those are failing minutes. The
service recovered at 09:06 and failed again at 09:07, so one healthy minute
sits between two outages whose checks are two minutes apart.

## Why it works

The problem is that SQL has no concept of "the row before this one being part
of the same thing". Grouping needs a key, and the key does not exist in the
data. Both techniques **manufacture** one.

The row-number difference manufactures it arithmetically:

```text
value    1  2  3     6     8  9  10
row_num  1  2  3     4     5  6  7
diff     0  0  0     2     3  3  3
         └─ island ─┘  └┘  └─ island ─┘
```

Any two values that are adjacent in the sequence advance both counters
equally, so they share a difference. A hole advances one counter and not the
other, which moves every subsequent row to a new constant. The difference is
not meaningful on its own — it is just a label that happens to be stable
along a run, which is all a `GROUP BY` key has to be.

The step counter manufactures it by explicit boundary detection. It is the
same idea with the condition written out instead of implied, and that is
exactly why it generalises: the arithmetic version hard-codes "consecutive
means the next integer", while the `CASE` can say anything.

The thing both share, and the thing to remember, is the order of operations:

```text
1. order the rows
2. label each row with its run
3. filter to the runs you care about
4. aggregate each run
```

Step 3 after step 2. Every broken version of this query does them the other
way round.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Filtering to `status = 'down'` before numbering | Every outage merges into one | Filter in the outer query |
| Omitting `PARTITION BY service` | Runs continue across service boundaries | Partition both windows |
| Dropping `status` from the `GROUP BY` | An `up` run and a `down` run can share an island number | Keep it, or filter to one status |
| `ROW_NUMBER` over a sequence with duplicates | The counter runs past the duplicates and the islands shift | `DENSE_RANK`, or de-duplicate first |
| Applying the integer trick to raw dates | Text dates do not advance by one | Convert with `julianday` first |
| Expecting the last gap to be zero | There is no next island; the answer is `NULL` | Handle it deliberately |

## Practice

<details><summary><strong>Medium.</strong> The review wants availability. Report each service's uptime percentage and its longest single outage.</summary>

Two numbers at two scopes: a count over all checks, and a maximum over the
islands. The islands have to be built first either way.

```sql
WITH islanded AS (
    SELECT service, checked_at, status,
           ROW_NUMBER() OVER (PARTITION BY service ORDER BY checked_at)
             - ROW_NUMBER() OVER (PARTITION BY service, status ORDER BY checked_at)
             AS island
    FROM health_check
),
outages AS (
    SELECT service, island, COUNT(*) AS minutes_down
    FROM islanded
    WHERE status = 'down'
    GROUP BY service, island
),
totals AS (
    SELECT service,
           COUNT(*) AS checks,
           COUNT(*) FILTER (WHERE status = 'down') AS failed
    FROM health_check
    GROUP BY service
)
SELECT t.service, t.checks, t.failed,
       ROUND(100.0 * (t.checks - t.failed) / t.checks, 1) AS uptime_pct,
       COUNT(o.island) AS outages,
       MAX(o.minutes_down) AS longest_outage
FROM totals AS t
LEFT JOIN outages AS o ON o.service = t.service
GROUP BY t.service, t.checks, t.failed
ORDER BY uptime_pct;
```

```output
service | checks | failed | uptime_pct | outages | longest_outage
--------+--------+--------+------------+---------+---------------
api     | 11     | 6      | 45.5       | 3       | 3
web     | 5      | 2      | 60.0       | 1       | 2
(2 rows)
```

`api` lost six of eleven minutes across three outages, the longest of them
three minutes. `web` lost two of five in one outage.

The `LEFT JOIN` is there for the service that never failed. There is no such
service in this data, which is the point of writing it as a `LEFT JOIN`
anyway — the day one appears, it reports 100% rather than vanishing.
`COUNT(o.island)` rather than `COUNT(*)` is the matching half: it gives that
service zero outages rather than one.

Uptime computed as failed checks over total checks assumes every check is
worth the same. A monitor that samples every minute makes that true. One with
variable intervals does not, and the honest measure there is time, not rows.

</details>

<details><summary><strong>Hard.</strong> The monitor dropped some checks. Find the missing minutes — the gaps in the check sequence itself, not in the status.</summary>

A missing row cannot be grouped, because it is not there. So this is the
mirror image: instead of collapsing runs of present rows, find the places
where consecutive rows are more than one minute apart.

```sql setup
CREATE TABLE sparse_check AS
SELECT id, service, checked_at, status FROM health_check
WHERE NOT (service = 'api' AND checked_at IN ('2026-05-12T09:05', '2026-05-12T09:06', '2026-05-12T09:09'));
```

Three `api` checks never arrived.

```sql
WITH stepped AS (
    SELECT service, checked_at,
           LEAD(checked_at) OVER (PARTITION BY service ORDER BY checked_at) AS next_check
    FROM sparse_check
)
SELECT service,
       substr(checked_at, 12) AS last_seen,
       substr(next_check, 12) AS next_seen,
       CAST(ROUND((julianday(next_check) - julianday(checked_at)) * 1440) AS INTEGER) - 1
           AS minutes_missing
FROM stepped
WHERE next_check IS NOT NULL
  AND julianday(next_check) - julianday(checked_at) > 1.0 / 1440 + 1e-9
ORDER BY service, checked_at;
```

```output
service | last_seen | next_seen | minutes_missing
--------+-----------+-----------+----------------
api     | 09:04     | 09:07     | 2
api     | 09:08     | 09:10     | 1
(2 rows)
```

Two gaps covering three minutes: a two-minute hole and a one-minute hole.

The `1e-9` is not decoration. `julianday` returns a float, and one minute is
`1/1440` of a day, which has no exact binary representation. Comparing
`> 1.0/1440` directly can admit a genuinely one-minute step whose computed
difference lands a fraction above the threshold. The tolerance is smaller than
any real gap and larger than the representation error.

A cleaner fix is to avoid floats entirely:

```sql
WITH stepped AS (
    SELECT service, checked_at,
           LEAD(checked_at) OVER (PARTITION BY service ORDER BY checked_at) AS next_check
    FROM sparse_check
)
SELECT service,
       substr(checked_at, 12) AS last_seen,
       substr(next_check, 12) AS next_seen,
       CAST((strftime('%s', next_check) - strftime('%s', checked_at)) / 60 AS INTEGER) - 1
           AS minutes_missing
FROM stepped
WHERE next_check IS NOT NULL
  AND strftime('%s', next_check) - strftime('%s', checked_at) > 60
ORDER BY service, checked_at;
```

```output
service | last_seen | next_seen | minutes_missing
--------+-----------+-----------+----------------
api     | 09:04     | 09:07     | 2
api     | 09:08     | 09:10     | 1
(2 rows)
```

Same answer, from integer seconds. `strftime('%s', …)` returns a Unix
timestamp as text that SQLite coerces to an integer in arithmetic, so the
comparison is exact.

That is worth generalising. Date arithmetic in SQLite goes through either
`julianday`, which is a float and needs tolerances, or `strftime('%s', …)`,
which is an integer and does not. For anything that compares a difference
against a threshold, prefer the integer.

Note what this query does **not** find: a missing check at the very start or
the very end of the window. `LEAD` can only see gaps between rows that exist,
and a monitor that was never running produces no rows to step between. That
needs a generated series of expected minutes and a `LEFT JOIN`, which is the
same shape as [filling empty slots](/sql/nth-highest-salary/).

</details>

:::keypoints
- Grouping consecutive rows needs a key the data does not have, so manufacture one.
- Row number subtracted from the sequence stays constant along a run.
- Label the runs first, then filter — filtering first merges everything into one.
- The `LAG` plus running `SUM` form generalises to any boundary rule.
- Partition both windows by the group, or runs continue across group boundaries.
- Prefer integer seconds over `julianday` floats whenever you compare against a threshold.
:::
