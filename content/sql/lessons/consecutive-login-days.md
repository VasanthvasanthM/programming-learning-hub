---
title: Users active N days in a row
description: Finding users with a run of at least N consecutive days, the self-join answer that does not scale, and the window answer that does.
kind: lesson
track: sql
block: J · Interview queries
order: 67
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Use LAG over N-1 rows, or the gaps-and-islands key, to test whether a run of N consecutive days exists. The self-join with N-1 copies of the table works for small fixed N and cannot be parameterised.
faq:
  - question: Why not just join the table to itself N times?
    answer: For N equal to 3 it is readable and correct. It needs a new join per extra day, so N becomes part of the query text rather than a parameter, and the cost multiplies.
  - question: What is the window-function version?
    answer: Either compare against LAG(day, N-1) to see whether N-1 steps back is exactly N-1 days ago, or build islands and filter on their length.
  - question: Do duplicate logins on one day break it?
    answer: Yes, badly. Deduplicate to one row per user per day first, or every method will miscount a busy day as a run.
  - question: Which approach should I give in an interview?
    answer: Name the self join, then write the islands version. Showing you know both and why the second generalises is the answer they are scoring.
---

A variant of [gaps and islands](/sql/gaps-and-islands/) that gets asked on its
own, because the obvious answer is a self join and the good answer is not.

```sql setup
CREATE TABLE logins (
    id      INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    day     TEXT    NOT NULL
) STRICT;

INSERT INTO logins (id, user_id, day) VALUES
    -- Ada: a 4-day run
    (1, 1, '2026-03-01'), (2, 1, '2026-03-02'), (3, 1, '2026-03-03'), (4, 1, '2026-03-04'),
    -- Bruno: two 2-day runs, never 3
    (5, 2, '2026-03-01'), (6, 2, '2026-03-02'),
    (7, 2, '2026-03-05'), (8, 2, '2026-03-06'),
    -- Chen: exactly 3, plus a duplicate login on one day
    (9, 3, '2026-03-10'), (10, 3, '2026-03-11'), (11, 3, '2026-03-11'), (12, 3, '2026-03-12'),
    -- Dalia: one day only
    (13, 4, '2026-03-01');
```

```sql
SELECT user_id, day, COUNT(*) AS logins_that_day
FROM logins
GROUP BY user_id, day
ORDER BY user_id, day;
```

```output
user_id | day        | logins_that_day
--------+------------+----------------
1       | 2026-03-01 | 1
1       | 2026-03-02 | 1
1       | 2026-03-03 | 1
1       | 2026-03-04 | 1
2       | 2026-03-01 | 1
2       | 2026-03-02 | 1
2       | 2026-03-05 | 1
2       | 2026-03-06 | 1
3       | 2026-03-10 | 1
3       | 2026-03-11 | 2
3       | 2026-03-12 | 1
4       | 2026-03-01 | 1
(12 rows)
```

**Chen logged in twice on 2026-03-11.** Note that before writing anything
else — it is the detail that breaks every approach on this page if it is not
handled.

:::syntax
```sql
day - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day)   -- the islands key
```

Consecutive days give a constant; group by it and count the run.
:::

:::warning
**Deduplicate first.** Every method here assumes one row per user per day.
Several logins on one day break that correspondence.
:::

| Test | Counts |
| --- | --- |
| `HAVING COUNT(*) >= 3` | **Logins** — three on one day qualify |
| `COUNT(DISTINCT day) >= 3` | Distinct days **anywhere**, not consecutive |
| The islands key | Consecutive days — the right answer |

## Deduplicate first

```sql
WITH days AS (SELECT DISTINCT user_id, day FROM logins)
SELECT user_id, COUNT(*) AS distinct_days
FROM days GROUP BY user_id ORDER BY user_id;
```

```output
user_id | distinct_days
--------+--------------
1       | 4
2       | 4
3       | 3
4       | 1
(4 rows)
```

Chen has three distinct days, not four. Every method below operates on
`days`, never on `logins` — **one row per user per day is a precondition, not
an optimisation.**

## The self join

```sql
WITH days AS (SELECT DISTINCT user_id, day FROM logins)
SELECT DISTINCT a.user_id
FROM days AS a
JOIN days AS b ON b.user_id = a.user_id AND b.day = date(a.day, '+1 day')
JOIN days AS c ON c.user_id = a.user_id AND c.day = date(a.day, '+2 days')
ORDER BY a.user_id;
```

```output
user_id
-------
1
3
(2 rows)
```

Ada and Chen have three consecutive days; Bruno and Dalia do not. The query
reads almost like the requirement — "a day, the next day, and the day after"
— which is why it is the answer most people reach first.

Its limits are structural:

```text
N = 3    two joins
N = 7    six joins
N = 30   twenty-nine joins, and a query nobody will review

N cannot be a parameter. It is part of the SQL text.
```

The cost compounds too: each join multiplies the rows considered, so a table
of a million logins does a lot of work to answer a question about three days.

## The window answer

```sql
WITH days AS (SELECT DISTINCT user_id, day FROM logins),
checked AS (
    SELECT user_id, day,
           LAG(day, 2) OVER (PARTITION BY user_id ORDER BY day) AS two_days_back
    FROM days
)
SELECT DISTINCT user_id
FROM checked
WHERE two_days_back IS NOT NULL
  AND julianday(day) - julianday(two_days_back) = 2
ORDER BY user_id;
```

```output
user_id
-------
1
3
(2 rows)
```

Same answer, one pass, and `N` is now the `2` in two places. The logic is a
direct statement of the requirement: **if the row two positions back is
exactly two days back, the three days in between must all be present.**

That inference is the whole trick, and it is worth saying why it holds. The
rows are distinct days in ascending order, so between position *i* and
position *i−2* there are exactly three days present. If those three days span
exactly two calendar days, no day was skipped.

## The islands answer

```sql
WITH days AS (SELECT DISTINCT user_id, day FROM logins),
keyed AS (
    SELECT user_id, day,
           date(day, '-' || ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) || ' days')
               AS island_key
    FROM days
),
runs AS (
    SELECT user_id, MIN(day) AS run_start, MAX(day) AS run_end, COUNT(*) AS len
    FROM keyed GROUP BY user_id, island_key
)
SELECT user_id, run_start, run_end, len
FROM runs
WHERE len >= 3
ORDER BY user_id;
```

```output
user_id | run_start  | run_end    | len
--------+------------+------------+----
1       | 2026-03-01 | 2026-03-04 | 4
3       | 2026-03-10 | 2026-03-12 | 3
(2 rows)
```

More code than the `LAG` version and strictly more useful: it reports *which*
run and *how long*, not merely that one exists. For "find users with a
3-day streak" either is fine; for "show me the streak" this is the only one
that answers the question.

```text
LAG(day, N-1)    does a run of N exist?        cheapest, N is a parameter
islands          where are the runs, how long?  one GROUP BY, answers more
self join        does a run of N exist?         N-1 joins, N is hard-coded
```

## Changing N

```sql
WITH days AS (SELECT DISTINCT user_id, day FROM logins),
keyed AS (
    SELECT user_id, day,
           date(day, '-' || ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) || ' days')
               AS island_key
    FROM days
),
runs AS (
    SELECT user_id, COUNT(*) AS len FROM keyed GROUP BY user_id, island_key
),
longest AS (
    SELECT user_id, MAX(len) AS best FROM runs GROUP BY user_id
),
thresholds(n) AS (VALUES (1), (2), (3), (4), (5))
SELECT t.n AS streak_of_at_least,
       COUNT(l.user_id) AS users
FROM thresholds AS t
LEFT JOIN longest AS l ON l.best >= t.n
GROUP BY t.n
ORDER BY t.n;
```

```output
streak_of_at_least | users
-------------------+------
1                  | 4
2                  | 3
3                  | 2
4                  | 1
5                  | 0
(5 rows)
```

One query answering every N at once, which no amount of self-joining can do.
Four users reach a 1-day streak, three reach 2, two reach 3, and only Ada
reaches 4.

This shape — compute the longest run per user, then compare it to a list of
thresholds — is what the question becomes in production, where somebody will
want the number for N = 7 and N = 30 next week.

## The trap: forgetting to deduplicate

```sql
SELECT DISTINCT a.user_id
FROM logins AS a
JOIN logins AS b ON b.user_id = a.user_id AND b.day = date(a.day, '+1 day')
JOIN logins AS c ON c.user_id = a.user_id AND c.day = date(a.day, '+2 days')
ORDER BY a.user_id;
```

```output
user_id
-------
1
3
(2 rows)
```

Identical answer on this data — the duplicate happens to sit inside a real
run, so it changes nothing. That is the dangerous kind of bug: correct by
luck.

```sql
WITH noisy(user_id, day) AS (
    VALUES (9, '2026-05-01'), (9, '2026-05-01'), (9, '2026-05-01')
)
SELECT 'without DISTINCT' AS method, COUNT(*) AS rows_in_three_way_join
FROM noisy AS a
JOIN noisy AS b ON b.user_id = a.user_id AND b.day = a.day
JOIN noisy AS c ON c.user_id = a.user_id AND c.day = a.day;
```

```output
method           | rows_in_three_way_join
-----------------+-----------------------
without DISTINCT | 27
(1 row)
```

Twenty-seven rows from three identical logins on one day. On the `+1 day` join
those duplicates cannot fabricate a streak, but they do multiply the work and
they will break any variant that counts rather than tests for existence —
including `HAVING COUNT(*) >= 3`, which is the next thing people try.

## Why it works

Every approach here is testing the same proposition — *these N days are all
present* — and they differ in what they use as evidence.

The self join states it literally: name each day you require and demand a row
for each. That is why it is so readable and why it cannot generalise. The
requirement is encoded in the query's **structure**, so changing N changes the
structure.

The `LAG` version replaces the structure with arithmetic. In a sorted set of
distinct days, "N rows back" and "N days back" coincide **only when nothing is
missing**, so testing whether they coincide tests for a complete run. The
requirement moves from the shape of the query into a number inside it, which
is what makes N a parameter.

The islands version goes further by computing the runs themselves rather than
testing for one. Once you have a length per run, every threshold question is a
comparison — and comparisons are cheap and parameterisable in a way that joins
are not.

The deduplication requirement is common to all three for the same reason: each
assumes a one-to-one correspondence between rows and days. A duplicate breaks
that correspondence, and the methods then disagree about what a "day" is while
continuing to produce confident output.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Not deduplicating | Several logins per day break the row-to-day correspondence | `SELECT DISTINCT user_id, day` first |
| `HAVING COUNT(*) >= 3` | Counts logins, so three on one day qualify | Deduplicate, then use the islands key |
| `COUNT(DISTINCT day) >= 3` | Counts distinct days anywhere in the data | The islands key |
| Hard-coding N as joins | Works at 3, unreviewable at 30, never a parameter | The islands key |
| Comparing dates as text in a non-ISO format | The ordering is wrong before the logic starts | ISO `YYYY-MM-DD` |
| Forgetting `PARTITION BY user_id` | One user's last day and another's first become a run | Partition |

## Practice

<details><summary>Report each user's longest streak, when it happened, and whether they currently hold an active streak as of 2026-03-12.</summary>

```sql
WITH days AS (SELECT DISTINCT user_id, day FROM logins),
keyed AS (
    SELECT user_id, day,
           date(day, '-' || ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) || ' days')
               AS island_key
    FROM days
),
runs AS (
    SELECT user_id,
           MIN(day) AS run_start,
           MAX(day) AS run_end,
           COUNT(*) AS len
    FROM keyed
    GROUP BY user_id, island_key
),
ranked AS (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY user_id
                                 ORDER BY len DESC, run_start DESC) AS rn
    FROM runs
)
SELECT user_id,
       len        AS longest_streak,
       run_start,
       run_end,
       CASE WHEN run_end >= date('2026-03-12', '-1 day') THEN 'active' ELSE 'lapsed' END
           AS status
FROM ranked
WHERE rn = 1
ORDER BY longest_streak DESC, user_id;
```

```output
user_id | longest_streak | run_start  | run_end    | status
--------+----------------+------------+------------+-------
1       | 4              | 2026-03-01 | 2026-03-04 | lapsed
3       | 3              | 2026-03-10 | 2026-03-12 | active
2       | 2              | 2026-03-05 | 2026-03-06 | lapsed
4       | 1              | 2026-03-01 | 2026-03-01 | lapsed
(4 rows)
```

Four rows, one per user, each showing their best run and when it ended.

Chen's streak is the one to check: three days from the 10th to the 12th,
reported as length 3 rather than 4, because the `days` CTE collapsed the
duplicate login on the 11th. Had the query read `logins` directly, Chen would
show a 4-day streak that never happened.

The `status` column uses `run_end >= date(…, '-1 day')` rather than
`run_end = '2026-03-12'`, which is deliberate: a streak is still live if the
user was seen yesterday, since today is not over. Chen is `active` and
everyone else `lapsed`.

```text
ORDER BY len DESC, run_start DESC   ties go to the more recent streak
run_end >= today - 1 day            yesterday still counts as live
DISTINCT user_id, day               the precondition, not an optimisation
```

That tie-break matters for a user with two runs of equal length: without
`run_start DESC` the query would pick one arbitrarily, and a leaderboard that
reorders itself between runs is the bug you get. Bruno has exactly that shape
— two 2-day runs — and correctly reports the later one.

</details>

:::keypoints
- Deduplicate to one row per user per day before anything else.
- "Consecutive" is a gaps-and-islands question, not a `COUNT` question.
- `COUNT(*)` counts logins and `COUNT(DISTINCT day)` counts scattered days — neither is a run.
- The islands key takes N as a parameter; a chain of self-joins hard-codes it.
- Always `PARTITION BY` the user, or runs merge across people.
:::
