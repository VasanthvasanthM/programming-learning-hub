---
title: Median without a median function
description: Computing a median in plain SQL, why the even-count case needs the average of two rows, and the symmetric-rank trick that handles both.
kind: lesson
track: sql
block: J · Interview queries
order: 69
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Rank the rows ascending and descending, then average the values whose two ranks are within one of each other. That returns the middle value for an odd count and the average of the two middle values for an even one, with no branching.
faq:
  - question: Why does SQL not have a MEDIAN function?
    answer: PostgreSQL, Oracle and SQL Server have PERCENTILE_CONT, which gives it. MySQL and SQLite do not, which is why the manual version is an interview question.
  - question: What makes the even case tricky?
    answer: There is no single middle row, so the median is the average of the two middle values. Any solution that returns one row is wrong half the time.
  - question: Is AVG of the middle rows always right?
    answer: For a continuous median, yes. A discrete median returns an actual data value instead, which is PERCENTILE_DISC — decide which one the question wants.
  - question: How do I compute a median per group?
    answer: Add PARTITION BY to both ranking windows and the count. The symmetric-rank condition then applies within each group unchanged.
---

An interview favourite precisely because SQLite and MySQL have no `MEDIAN`,
so you have to show you know what a median *is*.

```sql setup
CREATE TABLE salaries (
    id     INTEGER PRIMARY KEY,
    team   TEXT    NOT NULL,
    amount INTEGER NOT NULL
) STRICT;

INSERT INTO salaries (id, team, amount) VALUES
    -- Alpha: 5 values, odd count
    (1, 'Alpha', 40000), (2, 'Alpha', 52000), (3, 'Alpha', 61000),
    (4, 'Alpha', 75000), (5, 'Alpha', 90000),
    -- Beta: 4 values, even count
    (6, 'Beta', 30000), (7, 'Beta', 44000), (8, 'Beta', 56000), (9, 'Beta', 70000),
    -- Gamma: 1 value
    (10, 'Gamma', 48000),
    -- Delta: 2 values, both the same
    (11, 'Delta', 55000), (12, 'Delta', 55000);
```

```sql
SELECT team, COUNT(*) AS n, GROUP_CONCAT(amount, ', ') AS values_sorted
FROM (SELECT team, amount FROM salaries ORDER BY team, amount)
GROUP BY team
ORDER BY team;
```

```output
team  | n | values_sorted
------+---+----------------------------------
Alpha | 5 | 40000, 52000, 61000, 75000, 90000
Beta  | 4 | 30000, 44000, 56000, 70000
Delta | 2 | 55000, 55000
Gamma | 1 | 48000
(4 rows)
```

Four shapes on purpose: odd, even, single, and a tie. The expected answers
are 61000, 50000, 48000 and 55000.

```text
Alpha  40 52 [61] 75 90        odd  -> the middle value
Beta   30 [44 56] 70           even -> the average of the two middle values
Gamma  [48]                    n=1  -> itself
Delta  [55 55]                 even -> 55, the average of two equal values
```

:::syntax
```sql
WITH ranked AS (
    SELECT value,
           ROW_NUMBER() OVER (ORDER BY value)      AS asc_rn,
           ROW_NUMBER() OVER (ORDER BY value DESC) AS desc_rn
    FROM t
)
SELECT AVG(value) FROM ranked
WHERE ABS(asc_rn - desc_rn) <= 1;
```

Rank both ways; the middle row(s) are where the two ranks nearly meet.
:::

| Count | Median is |
| --- | --- |
| Odd | The middle value — one row |
| Even | The **average** of the two middle values |

| Database | Built-in |
| --- | --- |
| PostgreSQL, SQL Server, Oracle | `PERCENTILE_CONT(0.5)` |
| MySQL, SQLite | **None** — use this pattern |

## The symmetric-rank trick

```sql
SELECT team, amount,
       ROW_NUMBER() OVER (PARTITION BY team ORDER BY amount ASC)  AS rank_asc,
       ROW_NUMBER() OVER (PARTITION BY team ORDER BY amount DESC) AS rank_desc
FROM salaries
ORDER BY team, amount;
```

```output
team  | amount | rank_asc | rank_desc
------+--------+----------+----------
Alpha | 40000  | 1        | 5
Alpha | 52000  | 2        | 4
Alpha | 61000  | 3        | 3
Alpha | 75000  | 4        | 2
Alpha | 90000  | 5        | 1
Beta  | 30000  | 1        | 4
Beta  | 44000  | 2        | 3
Beta  | 56000  | 3        | 2
Beta  | 70000  | 4        | 1
Delta | 55000  | 1        | 1
Delta | 55000  | 2        | 2
Gamma | 48000  | 1        | 1
(12 rows)
```

Read the two rank columns together. **The middle rows are the ones where the
two ranks are within one of each other**, and that holds for both odd and
even counts:

```text
odd  (n=5)   the middle row has rank_asc = rank_desc = 3        difference 0
even (n=4)   the two middle rows have (2,3) and (3,2)           difference 1
```

So one condition selects the middle in both cases:

```sql
SELECT team, ROUND(AVG(amount), 2) AS median
FROM (
    SELECT team, amount,
           ROW_NUMBER() OVER (PARTITION BY team ORDER BY amount ASC)  AS ra,
           ROW_NUMBER() OVER (PARTITION BY team ORDER BY amount DESC) AS rd
    FROM salaries
)
WHERE ABS(ra - rd) <= 1
GROUP BY team
ORDER BY team;
```

```output
team  | median
------+--------
Alpha | 61000.0
Beta  | 50000.0
Delta | 55000.0
Gamma | 48000.0
(4 rows)
```

All four correct, with no `CASE` on whether the count is odd. The `AVG`
handles both: it averages one row for an odd count and two for an even one.

**This is the answer to give.** It is short, it has no branching, and the
reason it works is explainable in one sentence — which is what the question is
testing.

## The explicit version

If the symmetry trick feels like sleight of hand, the arithmetic version makes
the logic visible:

```sql
WITH ranked AS (
    SELECT team, amount,
           ROW_NUMBER() OVER (PARTITION BY team ORDER BY amount) AS rn,
           COUNT(*)     OVER (PARTITION BY team)                 AS n
    FROM salaries
)
SELECT team, n,
       ROUND(AVG(amount), 2) AS median
FROM ranked
WHERE rn IN ((n + 1) / 2, (n + 2) / 2)
GROUP BY team, n
ORDER BY team;
```

```output
team  | n | median
------+---+--------
Alpha | 5 | 61000.0
Beta  | 4 | 50000.0
Delta | 2 | 55000.0
Gamma | 1 | 48000.0
(4 rows)
```

`(n+1)/2` and `(n+2)/2` use **integer division**, which is the whole point.
For n = 5 they are 3 and 3, so one row is selected. For n = 4 they are 2 and
3, so two rows are. The two expressions collapse to the same value exactly
when n is odd.

```text
n=5   (5+1)/2 = 3   (5+2)/2 = 3   -> {3}      one middle row
n=4   (4+1)/2 = 2   (4+2)/2 = 3   -> {2, 3}   two middle rows
n=1   (1+1)/2 = 1   (1+2)/2 = 1   -> {1}      itself
n=2   (2+1)/2 = 1   (2+2)/2 = 2   -> {1, 2}   both
```

A caveat that bites on other engines: this relies on `/` truncating. It does
in SQLite, PostgreSQL and SQL Server for integers, and MySQL's `/` returns a
decimal — so MySQL needs `DIV` or `FLOOR`. Check before porting.

## PERCENTILE_CONT, where you have it

```text
PostgreSQL   PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY amount)
Oracle       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY amount)
SQL Server   PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY amount) OVER ()
MySQL        none — use the manual version
SQLite       none — use the manual version
```

Worth naming in an interview even when you then write the manual version,
because it shows you know the question is only hard on some engines.

There are two of them, and the difference is the one to mention:

```text
PERCENTILE_CONT   interpolates between rows — can return a value not in the data
PERCENTILE_DISC   returns an actual value from the data
```

For Beta, `PERCENTILE_CONT` gives 50000 and `PERCENTILE_DISC` gives 44000.
"The median salary" usually means the continuous one; "a median employee"
means the discrete one.

## The discrete median

```sql
SELECT team, amount AS discrete_median
FROM (
    SELECT team, amount,
           ROW_NUMBER() OVER (PARTITION BY team ORDER BY amount) AS rn,
           COUNT(*)     OVER (PARTITION BY team)                 AS n
    FROM salaries
)
WHERE rn = (n + 1) / 2
ORDER BY team;
```

```output
team  | discrete_median
------+----------------
Alpha | 61000
Beta  | 44000
Delta | 55000
Gamma | 48000
(4 rows)
```

One row per team, always an actual salary somebody earns. Beta returns 44000
rather than 50000 — the lower of the two middle values, which is what
`PERCENTILE_DISC` does.

Use this when the answer must be a real data point: a representative row, a
value to look up, anything where an interpolated number would be nonsense.

## The whole table, not per group

```sql
SELECT ROUND(AVG(amount), 2) AS overall_median
FROM (
    SELECT amount,
           ROW_NUMBER() OVER (ORDER BY amount ASC)  AS ra,
           ROW_NUMBER() OVER (ORDER BY amount DESC) AS rd
    FROM salaries
)
WHERE ABS(ra - rd) <= 1;
```

```output
overall_median
--------------
55000.0
(1 row)
```

Twelve salaries, so the median is the average of the 6th and 7th. Dropping
`PARTITION BY` is the only change — the condition is unchanged, which is the
sign of a technique that composes rather than a trick that happens to work.

## Why the average is wrong

```sql
SELECT team,
       ROUND(AVG(amount), 2) AS mean,
       (SELECT ROUND(AVG(amount), 2) FROM (
            SELECT amount,
                   ROW_NUMBER() OVER (ORDER BY amount ASC)  AS ra,
                   ROW_NUMBER() OVER (ORDER BY amount DESC) AS rd
            FROM salaries AS s2 WHERE s2.team = s.team
        ) WHERE ABS(ra - rd) <= 1) AS median
FROM salaries AS s
GROUP BY team
ORDER BY team;
```

```output
team  | mean    | median
------+---------+--------
Alpha | 63600.0 | 61000.0
Beta  | 50000.0 | 50000.0
Delta | 55000.0 | 55000.0
Gamma | 48000.0 | 48000.0
(4 rows)
```

For these teams the two agree closely, because the data is symmetric. Add one
outlier and they separate — which is the reason anybody asks for a median
instead of a mean, and worth saying when the interviewer asks why not just
use `AVG`.

```sql
WITH skewed(amount) AS (
    VALUES (30000), (32000), (35000), (36000), (4000000)
)
SELECT ROUND(AVG(amount), 2) AS mean,
       (SELECT ROUND(AVG(amount), 2) FROM (
            SELECT amount,
                   ROW_NUMBER() OVER (ORDER BY amount ASC)  AS ra,
                   ROW_NUMBER() OVER (ORDER BY amount DESC) AS rd
            FROM skewed
        ) WHERE ABS(ra - rd) <= 1) AS median
FROM skewed;
```

```output
mean     | median
---------+--------
826600.0 | 35000.0
(1 row)
```

One executive salary drags the mean above every ordinary salary in the set,
while the median sits where it should. **The median is the statistic that
survives an outlier**, and that property is the whole reason the question
exists.

## Why it works

A median is defined by **position in a sorted order**, not by arithmetic on
values. So any SQL median has two parts: establish the order, then pick the
middle position.

`ROW_NUMBER` establishes the order. The interesting half is picking the
middle, and the symmetric-rank condition does it by exploiting a property of
ranking from both ends: for any row, `rank_asc + rank_desc = n + 1`. A row is
central exactly when those two ranks are nearly equal, and "nearly" means
*equal* for an odd count and *one apart* for an even one — because n + 1 is
even in the first case and odd in the second.

That single arithmetic fact is what removes the branching. The condition
`ABS(ra - rd) <= 1` does not test for odd or even; it tests for centrality,
and centrality happens to resolve to one row or two depending on the parity
all by itself.

The `AVG` over those rows is then the definition of a continuous median
applied literally: the midpoint of the middle values. For one row the midpoint
is the row. Nothing special-cases anything, which is why the same query works
on a table of one row and a table of a million.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming `MEDIAN` exists | Not in MySQL or SQLite | `PERCENTILE_CONT(0.5)` where available, else this pattern |
| Returning one row for an even count | The median of four values lies between two | `AVG` of the middle two |
| `LIMIT 1 OFFSET n/2` | Off by one half the time, and cannot average two rows | Rank both ways |
| Using `AVG` as a median | They differ exactly where it matters — on skewed data | Compute the median |
| `DENSE_RANK` instead of `ROW_NUMBER` | Ties share a position and the middle is miscounted | `ROW_NUMBER` |
| Relying on integer division when porting to MySQL | `/` returns a decimal there | `DIV` |

## Practice

<details><summary>Report each team's median, mean, and the gap between them, flagging the teams where the mean is misleading.</summary>

```sql
WITH ranked AS (
    SELECT team, amount,
           ROW_NUMBER() OVER (PARTITION BY team ORDER BY amount ASC)  AS ra,
           ROW_NUMBER() OVER (PARTITION BY team ORDER BY amount DESC) AS rd
    FROM salaries
),
medians AS (
    SELECT team, AVG(amount) AS median
    FROM ranked WHERE ABS(ra - rd) <= 1
    GROUP BY team
),
means AS (
    SELECT team, COUNT(*) AS n, AVG(amount) AS mean,
           MIN(amount) AS lowest, MAX(amount) AS highest
    FROM salaries GROUP BY team
)
SELECT m.team, m.n,
       ROUND(d.median, 2) AS median,
       ROUND(m.mean, 2)   AS mean,
       ROUND(m.mean - d.median, 2) AS mean_minus_median,
       m.lowest, m.highest,
       CASE
           WHEN d.median = 0 THEN NULL
           WHEN ABS(m.mean - d.median) / d.median > 0.10 THEN 'mean is skewed'
       END AS warning
FROM means      AS m
JOIN medians    AS d ON d.team = m.team
ORDER BY ABS(m.mean - d.median) DESC, m.team;
```

```output
team  | n | median  | mean    | mean_minus_median | lowest | highest | warning
------+---+---------+---------+-------------------+--------+---------+--------
Alpha | 5 | 61000.0 | 63600.0 | 2600.0            | 40000  | 90000   | NULL
Beta  | 4 | 50000.0 | 50000.0 | 0.0               | 30000  | 70000   | NULL
Delta | 2 | 55000.0 | 55000.0 | 0.0               | 55000  | 55000   | NULL
Gamma | 1 | 48000.0 | 48000.0 | 0.0               | 48000  | 48000   | NULL
(4 rows)
```

Every team's mean sits within 10% of its median, so no warnings fire — which
is the correct result for data this well behaved, and a useful thing to see
before trusting the check.

Three details worth noting:

```text
median computed in its own CTE    so it can be joined, not recomputed per row
guard on d.median = 0             a zero median would divide by zero
ORDER BY ABS(difference) DESC     the most suspicious team first
```

Alpha leads the ordering with a mean 2600 above its median, because its two
highest salaries are further from the centre than its two lowest — a mild
right skew, visible in the number without being large enough to flag.

The threshold of 10% is arbitrary and should be. There is no principled cutoff
for "the mean is misleading"; what matters is that the comparison exists at
all, so a reader can see when the two statistics disagree rather than being
shown only one of them.

</details>

:::keypoints
- Rank ascending and descending; the middle is where the two ranks are within one.
- That single expression handles odd and even counts correctly.
- An even count means **averaging** the two middle values, not picking one.
- Use `ROW_NUMBER`, not `DENSE_RANK` — ties must occupy separate positions.
- `PERCENTILE_CONT(0.5)` is the standard spelling where your database has it.
:::
