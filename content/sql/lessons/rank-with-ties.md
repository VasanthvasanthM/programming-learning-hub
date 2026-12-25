---
title: Ranking with ties
description: Choosing between ROW_NUMBER, RANK and DENSE_RANK, what each does to tied values, and the competition-ranking conventions they correspond to.
kind: lesson
track: sql
block: J · Interview queries
order: 74
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: ROW_NUMBER numbers every row uniquely and breaks ties arbitrarily. RANK gives tied rows the same number and skips the next ones. DENSE_RANK gives tied rows the same number and skips nothing. Pick the one whose tie behaviour matches the question.
faq:
  - question: Which one is the "normal" ranking?
    answer: RANK. It is standard competition ranking — two joint firsts are followed by third place, not second. DENSE_RANK is the "modified" convention used for things like distinct price tiers.
  - question: When is ROW_NUMBER wrong?
    answer: Whenever tied rows should share a position. It also makes the result non-deterministic unless the ORDER BY is a total order, because tied rows get arbitrary numbers.
  - question: How do I show a leaderboard position and a medal count?
    answer: RANK for the position, and DENSE_RANK or a count of distinct scores when you need "how many values are above this one".
  - question: Can I rank by more than one column?
    answer: Yes, and it is usually the fix. A second ORDER BY term turns a tie into an ordering, which removes the question rather than answering it.
---

Three functions, one difference: what happens when two rows are equal. Getting
it wrong gives plausible output, which is why it is asked.

```sql setup
CREATE TABLE scores (
    id      INTEGER PRIMARY KEY,
    player  TEXT    NOT NULL,
    points  INTEGER NOT NULL,
    played  TEXT    NOT NULL
) STRICT;

INSERT INTO scores (id, player, points, played) VALUES
    (1, 'Ada',    95, '2026-05-01'),
    (2, 'Bruno',  88, '2026-05-02'),
    (3, 'Chen',   88, '2026-05-01'),
    (4, 'Dalia',  88, '2026-05-03'),
    (5, 'Emeka',  72, '2026-05-01'),
    (6, 'Fatima', 72, '2026-05-02'),
    (7, 'Gabriel',60, '2026-05-01');
```

```sql
SELECT player, points FROM scores ORDER BY points DESC, player;
```

```output
player  | points
--------+-------
Ada     | 95
Bruno   | 88
Chen    | 88
Dalia   | 88
Emeka   | 72
Fatima  | 72
Gabriel | 60
(7 rows)
```

A three-way tie on 88 and a two-way tie on 72. That shape is what makes the
three functions visibly differ.

Scores 90, 90, 80 — three functions, three answers:

| | First 90 | Second 90 | The 80 |
| --- | --- | --- | --- |
| `ROW_NUMBER()` | 1 | **2** | 3 |
| `RANK()` | 1 | 1 | **3** |
| `DENSE_RANK()` | 1 | 1 | **2** |

| You want | Use |
| --- | --- |
| Exactly one row per group | `ROW_NUMBER` + a unique tie-break |
| Competition positions (joint 1st, then 3rd) | `RANK` |
| Distinct levels, no vacancies | `DENSE_RANK` |

:::warning
`RANK() <= 3` can return five rows. That is correct, and it is usually not what a
"top 3" caller expects.
:::

## All three, side by side

```sql
SELECT player, points,
       ROW_NUMBER() OVER (ORDER BY points DESC) AS row_number,
       RANK()       OVER (ORDER BY points DESC) AS rank,
       DENSE_RANK() OVER (ORDER BY points DESC) AS dense_rank,
       COUNT(*)     OVER (PARTITION BY points)  AS tied_with
FROM scores
ORDER BY points DESC, player;
```

```output
player  | points | row_number | rank | dense_rank | tied_with
--------+--------+------------+------+------------+----------
Ada     | 95     | 1          | 1    | 1          | 1
Bruno   | 88     | 2          | 2    | 2          | 3
Chen    | 88     | 3          | 2    | 2          | 3
Dalia   | 88     | 4          | 2    | 2          | 3
Emeka   | 72     | 5          | 5    | 3          | 2
Fatima  | 72     | 6          | 5    | 3          | 2
Gabriel | 60     | 7          | 7    | 4          | 1
(7 rows)
```

Read the three middle columns across the tied rows:

```text
points   ROW_NUMBER   RANK   DENSE_RANK
   95        1          1         1
   88        2          2         2
   88        3          2         2
   88        4          2         2
   72        5          5         3
   72        6          5         3
   60        7          7         4
```

```text
ROW_NUMBER   always 1..n, no repeats, no gaps — ties broken arbitrarily
RANK         repeats for ties, then SKIPS: 2,2,2 then 5
DENSE_RANK   repeats for ties, no skips: 2,2,2 then 3
```

`RANK` skips because it reports **how many rows are strictly above this one,
plus one**. Three players tie for 2nd, so the next player is 5th — there is no
3rd or 4th. That is standard competition ranking, the convention used in
athletics and the one most people mean by "rank".

`DENSE_RANK` reports **how many distinct values are above this one, plus
one**. It answers "which tier" rather than "which position".

## Which to use

```text
"What position did they finish?"        RANK
"Which price tier is this?"             DENSE_RANK
"Give me exactly one row per group"     ROW_NUMBER (with a tie-break)
"Top 3 including ties"                  RANK <= 3
"Exactly 3 rows"                        ROW_NUMBER <= 3
```

The last two are the pair that matters, because they read identically in
English and differ in the result:

```sql
SELECT player, points, RANK() OVER (ORDER BY points DESC) AS rnk
FROM scores
ORDER BY rnk, player;
```

```output
player  | points | rnk
--------+--------+----
Ada     | 95     | 1
Bruno   | 88     | 2
Chen    | 88     | 2
Dalia   | 88     | 2
Emeka   | 72     | 5
Fatima  | 72     | 5
Gabriel | 60     | 7
(7 rows)
```

```sql
SELECT player, points FROM (
    SELECT player, points, RANK() OVER (ORDER BY points DESC) AS rnk FROM scores
) WHERE rnk <= 2
ORDER BY points DESC, player;
```

```output
player | points
-------+-------
Ada    | 95
Bruno  | 88
Chen   | 88
Dalia  | 88
(4 rows)
```

```sql
SELECT player, points FROM (
    SELECT player, points,
           ROW_NUMBER() OVER (ORDER BY points DESC, player) AS rn FROM scores
) WHERE rn <= 2
ORDER BY points DESC, player;
```

```output
player | points
-------+-------
Ada    | 95
Bruno  | 88
(2 rows)
```

"Top 2" gives four players with `RANK` and two with `ROW_NUMBER`. Neither is
wrong — **"the top 2" is ambiguous in English and the query has to resolve
it.** Asking which one the business means is the right move before writing
either.

## ROW_NUMBER is non-deterministic without a total order

```sql
SELECT player, points,
       ROW_NUMBER() OVER (ORDER BY points DESC)         AS unstable,
       ROW_NUMBER() OVER (ORDER BY points DESC, player) AS stable
FROM scores
ORDER BY points DESC, player;
```

```output
player  | points | unstable | stable
--------+--------+----------+-------
Ada     | 95     | 1        | 1
Bruno   | 88     | 2        | 2
Chen    | 88     | 3        | 3
Dalia   | 88     | 4        | 4
Emeka   | 72     | 5        | 5
Fatima  | 72     | 6        | 6
Gabriel | 60     | 7        | 7
(7 rows)
```

Both columns look reasonable, and only one of them is reproducible. The three
players on 88 could be numbered 2, 3, 4 in any order — the engine is free to
choose, and may choose differently after an index is added or the data grows.

**Any query whose answer depends on `ROW_NUMBER` needs a tie-break that makes
the order total.** `player` works here; a primary key always works.

`RANK` and `DENSE_RANK` do not have this problem, because they assign the same
number to tied rows by definition — there is nothing arbitrary left to decide.

## Ranking within groups

```sql
SELECT played, player, points,
       RANK()       OVER (PARTITION BY played ORDER BY points DESC) AS rank_in_day,
       DENSE_RANK() OVER (ORDER BY points DESC)                     AS overall_tier
FROM scores
ORDER BY played, points DESC, player;
```

```output
played     | player  | points | rank_in_day | overall_tier
-----------+---------+--------+-------------+-------------
2026-05-01 | Ada     | 95     | 1           | 1
2026-05-01 | Chen    | 88     | 2           | 2
2026-05-01 | Emeka   | 72     | 3           | 3
2026-05-01 | Gabriel | 60     | 4           | 4
2026-05-02 | Bruno   | 88     | 1           | 2
2026-05-02 | Fatima  | 72     | 2           | 3
2026-05-03 | Dalia   | 88     | 1           | 2
(7 rows)
```

Two windows with different partitioning in one query: a position within the
day and a tier across the whole table. Each `OVER` clause is independent,
which is what makes "rank within group and overall" a single query rather
than a join.

## Counting the ties

```sql
SELECT points,
       COUNT(*)                                 AS players,
       GROUP_CONCAT(player, ', ')               AS who,
       MIN(RANK() OVER (ORDER BY points DESC))  AS position
FROM scores
GROUP BY points
ORDER BY points DESC;
```

```output
Error: misuse of window function RANK()
```

That fails, and the error is the useful part: **a window function cannot be
nested inside an aggregate.** Window functions are evaluated after
`GROUP BY`, so by the time `RANK` runs the individual rows are gone.

The fix is to rank first and aggregate second:

```sql
SELECT points, rnk AS position, COUNT(*) AS players,
       GROUP_CONCAT(player, ', ') AS who
FROM (
    SELECT player, points, RANK() OVER (ORDER BY points DESC) AS rnk
    FROM scores
)
GROUP BY points, rnk
ORDER BY points DESC;
```

```output
points | position | players | who
-------+----------+---------+-------------------
95     | 1        | 1       | Ada
88     | 2        | 3       | Bruno, Chen, Dalia
72     | 5        | 2       | Emeka, Fatima
60     | 7        | 1       | Gabriel
(4 rows)
```

A leaderboard with joint positions collapsed into one row each — positions 1,
2, 5 and 7, with the gaps that `RANK` creates showing exactly why they exist.

## Why it works

All three functions answer "where does this row sit in an ordering", and they
differ only in how they treat rows the ordering cannot separate.

The ordering is a **partial** order whenever the `ORDER BY` has duplicates:
it says 95 comes before 88, and says nothing about how the three 88s relate to
each other. Each function resolves that silence differently:

```text
ROW_NUMBER   invents a total order, arbitrarily
RANK         respects the partial order, numbering by position
DENSE_RANK   respects the partial order, numbering by distinct value
```

`ROW_NUMBER`'s arbitrariness is the source of both its usefulness and its
danger. It guarantees exactly one row per number, which is why it is the right
tool for "pick one row per group" — and it does so by making a choice the
query did not specify, which is why the result can change between runs unless
you specify it.

The skipping in `RANK` is not an oddity either; it falls out of the
definition. If rank means "one more than the number of rows strictly ahead of
you", then after three joint 2nds there are four rows ahead of the next
player, so that player is 5th. `DENSE_RANK` counts distinct values ahead
instead, so it counts one, and the next tier is 3rd. Both are internally
consistent; they are answers to different questions.

That is the whole lesson: **the function is not a style choice, it is the
definition of what you mean by rank.** Decide whether ties share a position,
and whether sharing one consumes the positions behind it, and the function
follows.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `ROW_NUMBER` where ties should share a rank | Two equal scores get different positions | `RANK` |
| `ROW_NUMBER` without a total `ORDER BY` | Non-reproducible results | Add a unique tie-break |
| `RANK` when you need exactly N rows | `RANK <= 3` can return five | `ROW_NUMBER` |
| `DENSE_RANK` for a competition position | It does not skip, so joint firsts are followed by 2nd | `RANK` |
| Nesting a window function inside an aggregate | Not allowed | Rank in a subquery first |
| Filtering on a window function in `WHERE` | Not available there | Wrap the query |

## Practice

<details><summary>Build a leaderboard showing position, tier, how many share the position, and the gap to the leader.</summary>

```sql
WITH ranked AS (
    SELECT player, points, played,
           RANK()       OVER (ORDER BY points DESC) AS position,
           DENSE_RANK() OVER (ORDER BY points DESC) AS tier,
           COUNT(*)     OVER (PARTITION BY points)  AS joint_with,
           MAX(points)  OVER ()                     AS leader_points,
           COUNT(*)     OVER ()                     AS field_size
    FROM scores
)
SELECT position,
       tier,
       player,
       points,
       leader_points - points AS behind_leader,
       CASE WHEN joint_with > 1 THEN 'joint (' || joint_with || ')' END AS shared,
       ROUND(100.0 * (field_size - position + 1) / field_size, 1) AS percentile
FROM ranked
ORDER BY position, player;
```

```output
position | tier | player  | points | behind_leader | shared    | percentile
---------+------+---------+--------+---------------+-----------+-----------
1        | 1    | Ada     | 95     | 0             | NULL      | 100.0
2        | 2    | Bruno   | 88     | 7             | joint (3) | 85.7
2        | 2    | Chen    | 88     | 7             | joint (3) | 85.7
2        | 2    | Dalia   | 88     | 7             | joint (3) | 85.7
5        | 3    | Emeka   | 72     | 23            | joint (2) | 42.9
5        | 3    | Fatima  | 72     | 23            | joint (2) | 42.9
7        | 4    | Gabriel | 60     | 35            | NULL      | 14.3
(7 rows)
```

Seven players, four distinct positions, and every column answering a
different question about the same ordering.

The `percentile` column is the one worth checking carefully. It uses
`position` rather than `row_number`, so the three joint-second players all
share a percentile — which is correct, since they genuinely performed
identically. Using `ROW_NUMBER` there would have given them three different
percentiles for the same score.

```text
position       RANK — competition position, with gaps
tier           DENSE_RANK — which distinct score band
joint_with     COUNT(*) OVER (PARTITION BY points) — ties, without a self join
behind_leader  MAX(points) OVER () — the whole-table maximum beside each row
```

`MAX(points) OVER ()` is the detail that makes this one query rather than two.
A `GROUP BY` cannot produce a per-row gap to the overall leader, and a scalar
subquery would re-scan the table; the empty `OVER ()` gives the grand maximum
attached to every row, the same mechanism as the
[percentage of total](/sql/percentage-of-total/) page.

Note that `position` 3, 4 and 6 do not appear at all. That is `RANK` working
as specified, and a leaderboard that showed 1, 2, 3, 4 here would be
misreporting a three-way tie as four separate placings.

</details>

:::keypoints
- `ROW_NUMBER` never ties, `RANK` ties and skips, `DENSE_RANK` ties without skipping.
- Choose by the question, not by habit — each gives a different, defensible answer.
- A `ROW_NUMBER` without a unique `ORDER BY` is not reproducible.
- `RANK() <= N` can return more than N rows.
- Window functions cannot be nested in aggregates, or filtered in `WHERE`.
:::
