---
title: Gaps and islands
description: The row-number difference trick that finds consecutive runs, how to find the gaps between them, and why it is the same query for dates, ids and status changes.
kind: lesson
track: sql
block: J · Interview queries
order: 66
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Subtract ROW_NUMBER() from the sequence value. Consecutive rows produce a constant difference, so grouping by that difference groups each run — then MIN and MAX of each group give the run's bounds.
faq:
  - question: Why does subtracting the row number work?
    answer: Both the value and the row number increase by one per consecutive row, so their difference stays constant inside a run and changes at every gap. The difference is a group key you did not have to compute.
  - question: Does it work for dates?
    answer: Yes. Convert the date to a day number, or subtract row-number days from the date, so that consecutive days give an identical result.
  - question: How do I find the gaps rather than the runs?
    answer: Use LEAD to look at the next row's value. Where the next value is more than one step away, the space between them is a gap.
  - question: What if there are duplicate values?
    answer: Deduplicate first, or use DENSE_RANK instead of ROW_NUMBER. Duplicates break the one-to-one relationship the trick depends on.
---

The most elegant pattern in SQL, and the one that looks like magic until you
see why it works. Every "consecutive" question is this query.

```sql setup
CREATE TABLE logins (
    id       INTEGER PRIMARY KEY,
    user_id  INTEGER NOT NULL,
    day      TEXT    NOT NULL
) STRICT;

INSERT INTO logins (id, user_id, day) VALUES
    (1,  1, '2026-03-01'), (2,  1, '2026-03-02'), (3,  1, '2026-03-03'),
    (4,  1, '2026-03-07'), (5,  1, '2026-03-08'),
    (6,  1, '2026-03-15'),
    (7,  2, '2026-03-01'),
    (8,  2, '2026-03-04'), (9,  2, '2026-03-05'), (10, 2, '2026-03-06'),
    (11, 2, '2026-03-07'), (12, 2, '2026-03-08');
```

```sql
SELECT user_id, day FROM logins ORDER BY user_id, day;
```

```output
user_id | day
--------+-----------
1       | 2026-03-01
1       | 2026-03-02
1       | 2026-03-03
1       | 2026-03-07
1       | 2026-03-08
1       | 2026-03-15
2       | 2026-03-01
2       | 2026-03-04
2       | 2026-03-05
2       | 2026-03-06
2       | 2026-03-07
2       | 2026-03-08
(12 rows)
```

User 1 logged in on three consecutive days, then two, then one. User 2 on one
day, then five. The question is to report those **runs** — the islands — and
the holes between them.

:::syntax
```sql
day - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day)
```

Consecutive rows give a **constant** difference, so grouping by it groups each
run. `MIN` and `MAX` of the group give the run's bounds.
:::

| Question | Tool |
| --- | --- |
| The **islands** (runs) | The row-number difference trick |
| The longest streak | `MAX(COUNT(*))` over those groups |
| The **gaps** (what is missing) | `LEAD` — a between-rows question |

:::warning
The trick needs one row per value. Duplicates split islands — deduplicate first,
or use `DENSE_RANK`.
:::

## The trick

```sql
SELECT user_id, day,
       ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) AS rn,
       date(day, '-' || ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) || ' days')
           AS island_key
FROM logins
ORDER BY user_id, day;
```

```output
user_id | day        | rn | island_key
--------+------------+----+-----------
1       | 2026-03-01 | 1  | 2026-02-28
1       | 2026-03-02 | 2  | 2026-02-28
1       | 2026-03-03 | 3  | 2026-02-28
1       | 2026-03-07 | 4  | 2026-03-03
1       | 2026-03-08 | 5  | 2026-03-03
1       | 2026-03-15 | 6  | 2026-03-09
2       | 2026-03-01 | 1  | 2026-02-28
2       | 2026-03-04 | 2  | 2026-03-02
2       | 2026-03-05 | 3  | 2026-03-02
2       | 2026-03-06 | 4  | 2026-03-02
2       | 2026-03-07 | 5  | 2026-03-02
2       | 2026-03-08 | 6  | 2026-03-02
(12 rows)
```

Read the `island_key` column. **Every row in a consecutive run has the same
value**, and the value changes exactly where a gap starts.

The reason is arithmetic rather than magic:

```text
day         rn   day - rn
2026-03-01   1   2026-02-28   \
2026-03-02   2   2026-02-28    | same key: consecutive
2026-03-03   3   2026-02-28   /
2026-03-07   4   2026-03-03   \  key jumped: a gap happened
2026-03-08   5   2026-03-03   /
2026-03-15   6   2026-03-09      jumped again
```

Both columns increase by exactly one per row *while the days are
consecutive*, so their difference is constant. A gap advances `day` by more
than one while `rn` still advances by one, and the difference moves. **The
difference is a group key you never had to compute.**

## The islands

```sql
WITH keyed AS (
    SELECT user_id, day,
           date(day, '-' || ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) || ' days')
               AS island_key
    FROM logins
)
SELECT user_id,
       MIN(day)  AS run_start,
       MAX(day)  AS run_end,
       COUNT(*)  AS consecutive_days
FROM keyed
GROUP BY user_id, island_key
ORDER BY user_id, run_start;
```

```output
user_id | run_start  | run_end    | consecutive_days
--------+------------+------------+-----------------
1       | 2026-03-01 | 2026-03-03 | 3
1       | 2026-03-07 | 2026-03-08 | 2
1       | 2026-03-15 | 2026-03-15 | 1
2       | 2026-03-01 | 2026-03-01 | 1
2       | 2026-03-04 | 2026-03-08 | 5
(5 rows)
```

Five runs, with their bounds and lengths. Once the key exists the rest is an
ordinary `GROUP BY` — which is the whole point of the technique: it turns
"consecutive" into "equal", and SQL is very good at equal.

## The longest streak

```sql
WITH keyed AS (
    SELECT user_id, day,
           date(day, '-' || ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) || ' days')
               AS island_key
    FROM logins
),
runs AS (
    SELECT user_id, MIN(day) AS run_start, MAX(day) AS run_end, COUNT(*) AS len
    FROM keyed GROUP BY user_id, island_key
)
SELECT user_id, run_start, run_end, len AS longest_streak
FROM (SELECT *, RANK() OVER (PARTITION BY user_id ORDER BY len DESC) AS r FROM runs)
WHERE r = 1
ORDER BY user_id;
```

```output
user_id | run_start  | run_end    | longest_streak
--------+------------+------------+---------------
1       | 2026-03-01 | 2026-03-03 | 3
2       | 2026-03-04 | 2026-03-08 | 5
(2 rows)
```

"Longest consecutive login streak" is the usual interview wording, and it is
this query — islands, then rank by length, then take the top. Three steps,
each of which is a pattern from elsewhere in this block.

## The gaps

```sql
WITH ordered AS (
    SELECT user_id, day,
           LEAD(day) OVER (PARTITION BY user_id ORDER BY day) AS next_day
    FROM logins
)
SELECT user_id,
       date(day, '+1 day')       AS gap_start,
       date(next_day, '-1 day')  AS gap_end,
       CAST(julianday(next_day) - julianday(day) - 1 AS INTEGER) AS missing_days
FROM ordered
WHERE next_day IS NOT NULL
  AND julianday(next_day) - julianday(day) > 1
ORDER BY user_id, gap_start;
```

```output
user_id | gap_start  | gap_end    | missing_days
--------+------------+------------+-------------
1       | 2026-03-04 | 2026-03-06 | 3
1       | 2026-03-09 | 2026-03-14 | 6
2       | 2026-03-02 | 2026-03-03 | 2
(3 rows)
```

Gaps need `LEAD` rather than the row-number trick, because a gap is a
relationship *between* two rows rather than a property of a run. The
condition `next - current > 1` is the definition of "not consecutive",
written directly.

Note the bounds: the gap starts the day **after** the last login and ends the
day **before** the next one, which is why both dates are offset by one.

## It is not only dates

The same trick with integers, which is where it is easiest to see:

```sql
WITH seats(seat) AS (
    VALUES (1), (2), (3), (7), (8), (12), (13), (14), (15)
)
SELECT MIN(seat) AS block_start, MAX(seat) AS block_end, COUNT(*) AS seats
FROM (
    SELECT seat, seat - ROW_NUMBER() OVER (ORDER BY seat) AS island_key
    FROM seats
)
GROUP BY island_key
ORDER BY block_start;
```

```output
block_start | block_end | seats
------------+-----------+------
1           | 3         | 3
7           | 8         | 2
12          | 15        | 4
(3 rows)
```

"Find blocks of adjacent free seats" is gaps and islands. So is "find periods
when a server was continuously down", "find consecutive winning games", and
"find unbroken ranges of invoice numbers".

And with a status column, where the runs are defined by a *value* changing
rather than a sequence skipping:

```sql
WITH readings(at, state) AS (
    VALUES ('09:00', 'up'), ('09:01', 'up'), ('09:02', 'down'),
           ('09:03', 'down'), ('09:04', 'down'), ('09:05', 'up'),
           ('09:06', 'down'), ('09:07', 'up')
),
keyed AS (
    SELECT at, state,
           ROW_NUMBER() OVER (ORDER BY at)
         - ROW_NUMBER() OVER (PARTITION BY state ORDER BY at) AS island_key
    FROM readings
)
SELECT state, MIN(at) AS from_time, MAX(at) AS to_time, COUNT(*) AS samples
FROM keyed
GROUP BY state, island_key
ORDER BY from_time;
```

```output
state | from_time | to_time | samples
------+-----------+---------+--------
up    | 09:00     | 09:01   | 2
down  | 09:02     | 09:04   | 3
up    | 09:05     | 09:05   | 1
down  | 09:06     | 09:06   | 1
up    | 09:07     | 09:07   | 1
(5 rows)
```

This is the **two row numbers** variant, and it is worth learning as a
separate shape. One `ROW_NUMBER` over everything, one partitioned by the
value; their difference is constant exactly while the value does not change.
The three `down` samples from 09:02 collapse into one outage, which is the
answer an incident report wants.

## Duplicates break it

```sql
WITH days(day) AS (
    VALUES ('2026-03-01'), ('2026-03-01'), ('2026-03-02'), ('2026-03-05')
)
SELECT day,
       ROW_NUMBER() OVER (ORDER BY day) AS rn,
       date(day, '-' || ROW_NUMBER() OVER (ORDER BY day) || ' days') AS broken_key,
       DENSE_RANK() OVER (ORDER BY day) AS dr,
       date(day, '-' || DENSE_RANK() OVER (ORDER BY day) || ' days') AS fixed_key
FROM days
ORDER BY day;
```

```output
day        | rn | broken_key | dr | fixed_key
-----------+----+------------+----+-----------
2026-03-01 | 1  | 2026-02-28 | 1  | 2026-02-28
2026-03-01 | 2  | 2026-02-27 | 1  | 2026-02-28
2026-03-02 | 3  | 2026-02-27 | 2  | 2026-02-28
2026-03-05 | 4  | 2026-03-01 | 3  | 2026-03-02
(4 rows)
```

The duplicate `2026-03-01` gets row numbers 1 and 2, so `broken_key` differs
between two rows that are the same day — splitting one island into two.
`DENSE_RANK` numbers *values* rather than rows, so the duplicates share a
number and the key stays correct.

**Deduplicate first, or use `DENSE_RANK`.** The trick depends on a one-to-one
relationship between positions and values, and a duplicate destroys it.

## Why it works

The whole technique rests on one observation: **two sequences that advance in
lockstep have a constant difference.**

`ROW_NUMBER` always advances by exactly one per row. So if the value you are
examining also advances by exactly one, the two cancel out and the difference
is invariant — and it can only change where the value advances by more than
one, which is precisely the definition of a gap.

That makes the difference a *synthetic group key*: a column whose equality
means "belongs to the same run", computed from nothing but the ordering. Once
it exists, every question about runs becomes a question about groups, and
`GROUP BY` answers all of them — start, end, length, count, any aggregate you
like.

The status-change variant works the same way from the other direction. Row
numbers within a value's own partition advance by one per occurrence of that
value, while the global row numbers advance by one per row; the two stay in
step exactly while the value is unchanging, and diverge the moment another
value interrupts.

And this is why the pattern survives the shift from dates to integers to
statuses without modification. It never looks at what the values *mean* — only
at whether they advance in step with the counting. Anything with a total order
and a notion of "next" can be gaps-and-islands'd.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `ROW_NUMBER` on data with duplicates | Islands split | `DENSE_RANK`, or deduplicate first |
| Forgetting `PARTITION BY` when runs are per-entity | Users' streaks merge into one | Partition |
| Comparing dates as text in a non-ISO format | The ordering is wrong before the trick starts | ISO `YYYY-MM-DD` |
| The row-number trick to find **gaps** | Gaps are a between-rows question | `LEAD` |
| Off-by-one on gap bounds | The gap starts the day after and ends the day before | Add and subtract one |

## Practice

<details><summary>Report every login streak of two days or more, the gap that followed it, and each user's longest streak.</summary>

```sql
WITH keyed AS (
    SELECT user_id, day,
           date(day, '-' || ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) || ' days')
               AS island_key
    FROM logins
),
runs AS (
    SELECT user_id,
           MIN(day) AS run_start,
           MAX(day) AS run_end,
           COUNT(*) AS len
    FROM keyed
    GROUP BY user_id, island_key
),
with_next AS (
    SELECT user_id, run_start, run_end, len,
           LEAD(run_start) OVER (PARTITION BY user_id ORDER BY run_start) AS next_start,
           MAX(len)        OVER (PARTITION BY user_id) AS longest_for_user
    FROM runs
)
SELECT user_id, run_start, run_end, len AS streak_days,
       CASE WHEN next_start IS NULL THEN NULL
            ELSE CAST(julianday(next_start) - julianday(run_end) - 1 AS INTEGER)
       END AS gap_days_after,
       CASE WHEN len = longest_for_user THEN 'longest' END AS note
FROM with_next
WHERE len >= 2
ORDER BY user_id, run_start;
```

```output
user_id | run_start  | run_end    | streak_days | gap_days_after | note
--------+------------+------------+-------------+----------------+--------
1       | 2026-03-01 | 2026-03-03 | 3           | 3              | longest
1       | 2026-03-07 | 2026-03-08 | 2           | 6              | NULL
2       | 2026-03-04 | 2026-03-08 | 5           | NULL           | longest
(3 rows)
```

Three streaks of two days or more, each with the gap that followed and a flag
on the user's best.

Two details worth noting. The `gap_days_after` for user 1's `2026-03-07` to
`2026-03-08` run is 6 — from the 9th to the 14th inclusive — and the
single-day login on the 15th is excluded from the output by `len >= 2` while
still being counted as the *next* run for the gap calculation. That is
deliberate: filtering after computing `LEAD` means the gap is measured
against reality rather than against the filtered view.

Reverse those two steps — filter first, then `LEAD` — and user 1's last gap
would be measured to the end of data instead of to the 15th, silently. It is
the same ordering question as the calendar on the
[month-over-month](/sql/month-over-month-growth/) page: **compute the
relationship on the full set, then filter.**

`MAX(len) OVER (PARTITION BY user_id)` is also doing something a `GROUP BY`
could not: it compares each run to the best run of the same user while keeping
every run's own row. One window, no self join.

</details>

:::keypoints
- Subtract `ROW_NUMBER()` from the sequence value: consecutive rows share a constant.
- Group by that constant and each run becomes one group.
- Duplicates break the trick — deduplicate, or use `DENSE_RANK`.
- `PARTITION BY` the entity, or separate streaks merge.
- Gaps are found with `LEAD`, not with the difference trick.
:::
