---
title: RANK vs DENSE_RANK
description: How each one handles ties, the gaps RANK leaves and DENSE_RANK does not, and which to use for "the top three" when three people tie for second.
kind: lesson
track: sql
block: F · Window functions
order: 35
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: RANK gives tied rows the same number and then skips, so 1 2 2 4. DENSE_RANK gives them the same number and does not skip, so 1 2 2 3. ROW_NUMBER never ties at all.
faq:
  - question: Which is right for "the top three"?
    answer: It depends on whether ties should count as one place. RANK <= 3 may return four rows; DENSE_RANK <= 3 returns everyone in the top three distinct values.
  - question: Do they need an ORDER BY?
    answer: Yes. Without one every row ties, so RANK and DENSE_RANK both return 1 for everything.
  - question: What is NTILE?
    answer: It splits the window into roughly equal buckets — NTILE(4) gives quartiles. Useful for percentile bands rather than exact positions.
  - question: What about PERCENT_RANK and CUME_DIST?
    answer: Both express position as a fraction between 0 and 1. PERCENT_RANK is (rank - 1) / (rows - 1); CUME_DIST is the share of rows at or before this one.
---

```sql
SELECT
    name,
    salary,
    ROW_NUMBER() OVER (ORDER BY salary DESC, id) AS row_number,
    RANK()       OVER (ORDER BY salary DESC)     AS rank,
    DENSE_RANK() OVER (ORDER BY salary DESC)     AS dense_rank
FROM employees
ORDER BY salary DESC, id;
```

```output
name           | salary | row_number | rank | dense_rank
---------------+--------+------------+------+-----------
Dana Reed      | 185000 | 1          | 1    | 1
Mei Chen       | 140000 | 2          | 2    | 2
Sara Lindqvist | 128000 | 3          | 3    | 3
Paul Mensah    | 120000 | 4          | 4    | 4
Arjun Nair     | 115000 | 5          | 5    | 5
Tariq Aziz     | 98000  | 6          | 6    | 6
Ines Costa     | 92000  | 7          | 7    | 7
Jon Alvarez    | 92000  | 8          | 7    | 7
Nia Mwangi     | 67000  | 9          | 9    | 8
Leo Fischer    | 67000  | 10         | 9    | 8
(10 rows)
```

Three functions, one ordering, three different answers — and the differences
appear exactly where salaries tie.

Read the two pairs. Ines Costa and Jon Alvarez both earn 92,000, so
`ROW_NUMBER` gives them **7 and 8** while `RANK` and `DENSE_RANK` both give
them **7**.

Now look at the row after. Nia Mwangi gets `RANK` **9** — the 8 was skipped,
because two rows occupied seventh place — and `DENSE_RANK` **8**, carrying
straight on.

From there the two never agree again. `RANK`'s numbers are positions among
rows; `DENSE_RANK`'s are positions among distinct values, and this table has
ten rows and nine distinct salaries.

Same data, three different answers for scores 90, 90, 80:

| | First 90 | Second 90 | The 80 |
| --- | --- | --- | --- |
| `ROW_NUMBER()` | 1 | **2** | 3 |
| `RANK()` | 1 | 1 | **3** — a gap |
| `DENSE_RANK()` | 1 | 1 | **2** — no gap |

| Want | Use |
| --- | --- |
| Exactly one row per group | `ROW_NUMBER` |
| A competition leaderboard | `RANK` |
| Distinct levels, no gaps | `DENSE_RANK` |
| Equal-sized buckets | `NTILE(n)` |

## The rule, in one line each

```text
ROW_NUMBER   1 2 3 4 5    never repeats, never skips
RANK         1 2 2 4 5    repeats on ties, then SKIPS
DENSE_RANK   1 2 2 3 4    repeats on ties, never skips
```

```sql setup
CREATE TABLE scores (player TEXT NOT NULL, points INTEGER NOT NULL);
INSERT INTO scores (player, points) VALUES
    ('Ana', 100), ('Ravi', 90), ('Lin', 90), ('Sam', 90), ('Mia', 80), ('Tom', 70);
```

```sql
SELECT
    player,
    points,
    ROW_NUMBER() OVER (ORDER BY points DESC, player) AS rn,
    RANK()       OVER (ORDER BY points DESC)         AS rnk,
    DENSE_RANK() OVER (ORDER BY points DESC)         AS dense
FROM scores
ORDER BY points DESC, player;
```

```output
player | points | rn | rnk | dense
-------+--------+----+-----+------
Ana    | 100    | 1  | 1   | 1
Lin    | 90     | 2  | 2   | 2
Ravi   | 90     | 3  | 2   | 2
Sam    | 90     | 4  | 2   | 2
Mia    | 80     | 5  | 5   | 3
Tom    | 70     | 6  | 6   | 4
(6 rows)
```

Three players tie on 90. `RANK` calls them all second and then jumps to
**5**, because four players are ahead of or level with the next one.
`DENSE_RANK` calls them second and the next player third.

`RANK` answers *how many are strictly ahead of me, plus one* — the sporting
sense of a position. `DENSE_RANK` answers *how many distinct scores are
ahead of mine, plus one*.

## "The top three" means two different things

```sql
WITH ranked AS (
    SELECT player, points, RANK() OVER (ORDER BY points DESC) AS rnk FROM scores
)
SELECT player, points, rnk FROM ranked WHERE rnk <= 3 ORDER BY rnk, player;
```

```output
player | points | rnk
-------+--------+----
Ana    | 100    | 1
Lin    | 90     | 2
Ravi   | 90     | 2
Sam    | 90     | 2
(4 rows)
```

```sql
WITH ranked AS (
    SELECT player, points, DENSE_RANK() OVER (ORDER BY points DESC) AS dense FROM scores
)
SELECT player, points, dense FROM ranked WHERE dense <= 3 ORDER BY dense, player;
```

```output
player | points | dense
-------+--------+------
Ana    | 100    | 1
Lin    | 90     | 2
Ravi   | 90     | 2
Sam    | 90     | 2
Mia    | 80     | 3
(5 rows)
```

`RANK <= 3` returned **four** players — the three tied at 90 all hold
position 2, and nobody holds 3 at all. `DENSE_RANK <= 3` returned five,
because it counts distinct scores and 80 is the third one.

Neither is wrong. *Medal positions* is `RANK`; *the top three score bands* is
`DENSE_RANK`; *exactly three rows* is `ROW_NUMBER`:

```sql
WITH ranked AS (
    SELECT player, points, ROW_NUMBER() OVER (ORDER BY points DESC, player) AS rn FROM scores
)
SELECT player, points, rn FROM ranked WHERE rn <= 3 ORDER BY rn;
```

```output
player | points | rn
-------+--------+---
Ana    | 100    | 1
Lin    | 90     | 2
Ravi   | 90     | 3
(3 rows)
```

Three rows, and the choice between Lin, Ravi and Sam for third place is made
by the tie-breaker rather than by the data. **Decide which of the three
questions you are asking before picking the function.**

## Ranking within groups

```sql
SELECT
    department,
    name,
    salary,
    RANK()       OVER (PARTITION BY department ORDER BY salary DESC) AS rnk,
    DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS dense
FROM employees
ORDER BY department, rnk, name;
```

```output
department  | name           | salary | rnk | dense
------------+----------------+--------+-----+------
Engineering | Mei Chen       | 140000 | 1   | 1
Engineering | Sara Lindqvist | 128000 | 2   | 2
Engineering | Arjun Nair     | 115000 | 3   | 3
Engineering | Tariq Aziz     | 98000  | 4   | 4
Executive   | Dana Reed      | 185000 | 1   | 1
Sales       | Paul Mensah    | 120000 | 1   | 1
Sales       | Ines Costa     | 92000  | 2   | 2
Sales       | Jon Alvarez    | 92000  | 2   | 2
Support     | Leo Fischer    | 67000  | 1   | 1
Support     | Nia Mwangi     | 67000  | 1   | 1
(10 rows)
```

`PARTITION BY` restarts both at 1 per department. Support's two employees
earn the same, so both are rank 1 — and there is no rank 2 under `RANK`.

## Without ORDER BY everything ties

```sql
SELECT
    name,
    salary,
    RANK()       OVER () AS rnk,
    DENSE_RANK() OVER () AS dense
FROM employees
LIMIT 3;
```

```output
name        | salary | rnk | dense
------------+--------+-----+------
Dana Reed   | 185000 | 1   | 1
Paul Mensah | 120000 | 1   | 1
Ines Costa  | 92000  | 1   | 1
(3 rows)
```

With no ordering there is nothing to be ahead of, so every row is first.
Harmless and useless — `RANK` and `DENSE_RANK` are meaningless without an
`ORDER BY` inside `OVER`.

## NTILE, PERCENT_RANK and CUME_DIST

```sql
SELECT
    name,
    salary,
    NTILE(4)          OVER (ORDER BY salary DESC) AS quartile,
    ROUND(PERCENT_RANK() OVER (ORDER BY salary DESC), 2) AS pct_rank,
    ROUND(CUME_DIST()    OVER (ORDER BY salary DESC), 2) AS cume_dist
FROM employees
ORDER BY salary DESC, id;
```

```output
name           | salary | quartile | pct_rank | cume_dist
---------------+--------+----------+----------+----------
Dana Reed      | 185000 | 1        | 0.0      | 0.1
Mei Chen       | 140000 | 1        | 0.11     | 0.2
Sara Lindqvist | 128000 | 1        | 0.22     | 0.3
Paul Mensah    | 120000 | 2        | 0.33     | 0.4
Arjun Nair     | 115000 | 2        | 0.44     | 0.5
Tariq Aziz     | 98000  | 2        | 0.56     | 0.6
Ines Costa     | 92000  | 3        | 0.67     | 0.8
Jon Alvarez    | 92000  | 3        | 0.67     | 0.8
Nia Mwangi     | 67000  | 4        | 0.89     | 1.0
Leo Fischer    | 67000  | 4        | 0.89     | 1.0
(10 rows)
```

- **`NTILE(n)`** splits the ordered rows into `n` buckets as evenly as it
  can. With ten rows and four buckets the first two take three rows each.
  Note that it does **not** respect ties — two equal salaries can land in
  different quartiles, which is a real hazard for "top quartile" reports.
- **`PERCENT_RANK`** is `(rank - 1) / (rows - 1)`, so it runs from 0 to 1 and
  the top row is always 0.
- **`CUME_DIST`** is the proportion of rows at or before this one, so it runs
  from above 0 to exactly 1.

## Why it works

All three are defined in terms of the window's ordering, and they differ only
in how they treat rows the ordering cannot separate.

A window `ORDER BY` creates **peer groups**: sets of rows that compare equal
on every ordering key. `ROW_NUMBER` ignores peer groups entirely and assigns
distinct positions arbitrarily within them — which is exactly why it is
non-deterministic without a tie-breaker.

`RANK` assigns every row in a peer group the position of the **first** row in
it. So after a peer group of size three starting at position 2, the next
group starts at 5 — the gap is not a quirk, it is the count of rows that
came before.

`DENSE_RANK` assigns every peer group the next **integer**, counting groups
rather than rows. That is why it never gaps and why its numbers are "how many
distinct values are ahead", not "how many rows".

Adding a unique column to the window's `ORDER BY` collapses every peer group
to size one, at which point all three functions return the same numbers.
That is a useful test: if `RANK` and `ROW_NUMBER` agree on your data, your
ordering has no ties — today.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `ROW_NUMBER` for a leaderboard | Tied scores get different positions, arbitrarily | `RANK` |
| `RANK <= N` expecting exactly N rows | Ties make it more | Accept it, or use `ROW_NUMBER` |
| Expecting `RANK` to be gapless | It skips after a tie | `DENSE_RANK` |
| `NTILE` on data with ties | Equal values can fall in different buckets | Rank first, then bucket |
| No `ORDER BY` inside `OVER` | Everything ranks 1 | Add one |

## Practice

<details><summary>Rank products by price within their category, showing which ones share a position.</summary>

```sql
SELECT
    category,
    name,
    price,
    RANK()       OVER (PARTITION BY category ORDER BY price DESC) AS rnk,
    DENSE_RANK() OVER (PARTITION BY category ORDER BY price DESC) AS dense,
    COUNT(*)     OVER (PARTITION BY category, price)              AS sharing_this_price
FROM products
ORDER BY category, rnk;
```

```output
category    | name            | price | rnk | dense | sharing_this_price
------------+-----------------+-------+-----+-------+-------------------
Displays    | Monitor 27in    | 240.0 | 1   | 1     | 1
Displays    | Monitor arm     | 75.25 | 2   | 2     | 1
Furniture   | Standing desk   | 320.0 | 1   | 1     | 1
Furniture   | Desk lamp       | 45.5  | 2   | 2     | 1
Peripherals | Mechanical keys | 110.0 | 1   | 1     | 1
Peripherals | Mouse           | 28.0  | 2   | 2     | 1
(6 rows)
```

Every price in this catalogue is distinct, so `RANK` and `DENSE_RANK` agree
everywhere and `sharing_this_price` is 1 throughout. That is worth seeing: on
data without ties the three functions are indistinguishable, which is exactly
why the difference is so often discovered in production rather than in
testing.

</details>

:::keypoints
- `ROW_NUMBER` never ties, `RANK` ties and gaps, `DENSE_RANK` ties without gaps.
- `RANK() <= 3` can return more than three rows — that is correct behaviour.
- Without `ORDER BY` inside `OVER`, every row is in the same position.
- `NTILE` splits into buckets but will separate equal values.
- Pick by the question: one row per group, a leaderboard, or distinct levels.
:::
