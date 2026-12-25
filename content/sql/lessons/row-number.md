---
title: ROW_NUMBER
description: Numbering rows within a window, the top-N-per-group pattern it exists for, de-duplication, and why it needs a tie-breaker to be repeatable.
kind: lesson
track: sql
block: F · Window functions
order: 34
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: ROW_NUMBER gives each row a position within its window, starting at 1 and never repeating. It is how you take the top N per group and how you de-duplicate — and like any ordering, it needs a tie-breaker to be deterministic.
faq:
  - question: How is it different from RANK?
    answer: ROW_NUMBER never repeats a number, even for tied rows; RANK gives tied rows the same number. If ties matter, you want RANK or DENSE_RANK.
  - question: Why do I need a subquery to filter on it?
    answer: Because window functions run after WHERE. Compute the number in a subquery or CTE, then filter in the outer query.
  - question: Does it start at 0 or 1?
    answer: 1, always, in every database.
  - question: Is the order stable for tied rows?
    answer: No. Rows that tie on the ORDER BY can be numbered either way, so add a unique column as the last sort key if the result must be repeatable.
---

```sql
SELECT
    ROW_NUMBER() OVER (ORDER BY salary DESC, id) AS position,
    name,
    salary
FROM employees
ORDER BY position
LIMIT 5;
```

```output
position | name           | salary
---------+----------------+-------
1        | Dana Reed      | 185000
2        | Mei Chen       | 140000
3        | Sara Lindqvist | 128000
4        | Paul Mensah    | 120000
5        | Arjun Nair     | 115000
(5 rows)
```

A position per row, starting at 1, within the order the window specifies.

Note that the `ORDER BY` **inside** `OVER` decides the numbering, and the
`ORDER BY` outside decides how the result is displayed. They are usually the
same and they do not have to be.

:::syntax
```sql
ROW_NUMBER() OVER (PARTITION BY group ORDER BY sort, unique_tiebreak)
```
:::

| Function | Ties get | Gaps after a tie |
| --- | --- | --- |
| `ROW_NUMBER()` | **Different** numbers, arbitrarily | — |
| `RANK()` | The same number | **Yes** |
| `DENSE_RANK()` | The same number | No |

:::warning
Use `ROW_NUMBER` to pick exactly one row per group. Use `RANK` for a
leaderboard — with `ROW_NUMBER`, "the top 2" silently excludes someone with an
equal score.
:::

## Numbering within groups

```sql
SELECT
    department,
    ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rank_in_dept,
    name,
    salary
FROM employees
ORDER BY department, rank_in_dept;
```

```output
department  | rank_in_dept | name           | salary
------------+--------------+----------------+-------
Engineering | 1            | Mei Chen       | 140000
Engineering | 2            | Sara Lindqvist | 128000
Engineering | 3            | Arjun Nair     | 115000
Engineering | 4            | Tariq Aziz     | 98000
Executive   | 1            | Dana Reed      | 185000
Sales       | 1            | Paul Mensah    | 120000
Sales       | 2            | Ines Costa     | 92000
Sales       | 3            | Jon Alvarez    | 92000
Support     | 1            | Nia Mwangi     | 67000
Support     | 2            | Leo Fischer    | 67000
(10 rows)
```

`PARTITION BY` restarts the numbering for each department. Every department's
highest earner is `1`.

## The pattern it exists for: top N per group

This is the single most common interview question in SQL, and window
functions are the answer.

```sql
WITH ranked AS (
    SELECT
        department,
        name,
        salary,
        ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rn
    FROM employees
)
SELECT department, name, salary
FROM ranked
WHERE rn <= 2
ORDER BY department, rn;
```

```output
department  | name           | salary
------------+----------------+-------
Engineering | Mei Chen       | 140000
Engineering | Sara Lindqvist | 128000
Executive   | Dana Reed      | 185000
Sales       | Paul Mensah    | 120000
Sales       | Ines Costa     | 92000
Support     | Nia Mwangi     | 67000
Support     | Leo Fischer    | 67000
(7 rows)
```

The two highest-paid people in each department, in one pass.

The `WHERE rn <= 2` has to be in the **outer** query. Window functions run
after `WHERE`, so this does not work:

```sql
SELECT department, name, salary
FROM employees
WHERE ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC) <= 2;
```

```output
Error: misuse of window function ROW_NUMBER()
```

Before window functions existed, this question needed a correlated subquery
counting how many people earned more — quadratic, and hard to get right with
ties.

## De-duplication

```sql setup
CREATE TABLE signups (
    id    INTEGER PRIMARY KEY,
    email TEXT    NOT NULL,
    name  TEXT    NOT NULL,
    at    TEXT    NOT NULL
);
INSERT INTO signups (id, email, name, at) VALUES
    (1, 'ana@example.com',  'Ana',        '2024-01-05'),
    (2, 'ravi@example.com', 'Ravi',       '2024-01-06'),
    (3, 'ana@example.com',  'Ana Silva',  '2024-03-02'),
    (4, 'lin@example.com',  'Lin',        '2024-04-01'),
    (5, 'ana@example.com',  'A. Silva',   '2024-05-20');
```

```sql
WITH numbered AS (
    SELECT
        id, email, name, at,
        ROW_NUMBER() OVER (PARTITION BY email ORDER BY at DESC, id DESC) AS rn
    FROM signups
)
SELECT id, email, name, at
FROM numbered
WHERE rn = 1
ORDER BY email;
```

```output
id | email            | name     | at
---+------------------+----------+-----------
5  | ana@example.com  | A. Silva | 2024-05-20
4  | lin@example.com  | Lin      | 2024-04-01
2  | ravi@example.com | Ravi     | 2024-01-06
(3 rows)
```

One row per email, keeping the **most recent**. Change `at DESC` to `at ASC`
and it keeps the earliest instead — the choice is explicit, which it is not
with `GROUP BY` plus `MAX`.

Seeing what would be removed is the same query with the test inverted:

```sql
WITH numbered AS (
    SELECT
        id, email, name, at,
        ROW_NUMBER() OVER (PARTITION BY email ORDER BY at DESC, id DESC) AS rn
    FROM signups
)
SELECT id, email, name, at
FROM numbered
WHERE rn > 1
ORDER BY email, rn;
```

```output
id | email           | name      | at
---+-----------------+-----------+-----------
3  | ana@example.com | Ana Silva | 2024-03-02
1  | ana@example.com | Ana       | 2024-01-05
(2 rows)
```

**Always run that version first.** Deleting `WHERE rn > 1` without looking at
it is how a de-duplication script removes the wrong rows.

## Ties need a tie-breaker

```sql
SELECT
    ROW_NUMBER() OVER (ORDER BY salary DESC) AS rn,
    name,
    salary
FROM employees
WHERE salary IN (92000, 67000)
ORDER BY rn;
```

```output
rn | name        | salary
---+-------------+-------
1  | Ines Costa  | 92000
2  | Jon Alvarez | 92000
3  | Nia Mwangi  | 67000
4  | Leo Fischer | 67000
(4 rows)
```

Four rows, two pairs of equal salaries, and `ROW_NUMBER` assigned 1 2 3 4
anyway — it never repeats. Which of the two 92,000 earners got `1` is
**undefined**, and can change between runs or after an index is added.

```sql
SELECT
    ROW_NUMBER() OVER (ORDER BY salary DESC, id) AS rn,
    name,
    salary
FROM employees
WHERE salary IN (92000, 67000)
ORDER BY rn;
```

```output
rn | name        | salary
---+-------------+-------
1  | Ines Costa  | 92000
2  | Jon Alvarez | 92000
3  | Nia Mwangi  | 67000
4  | Leo Fischer | 67000
(4 rows)
```

Adding `id` makes the ordering **total**, so the numbering is the same every
time. Any `ROW_NUMBER` whose result you store, paginate or compare across
runs needs this.

## Pagination

```sql
WITH numbered AS (
    SELECT ROW_NUMBER() OVER (ORDER BY id) AS rn, id, status
    FROM orders
)
SELECT rn, id, status FROM numbered WHERE rn BETWEEN 5 AND 8 ORDER BY rn;
```

```output
rn | id  | status
---+-----+--------
5  | 105 | pending
6  | 106 | shipped
7  | 107 | shipped
8  | 108 | pending
(4 rows)
```

Equivalent to `LIMIT 4 OFFSET 4`, and more flexible: the number is a column,
so it can be returned to the caller, used in a join, or compared against
another row's.

It is not faster — the rows still have to be produced and numbered — so for
plain paging, `LIMIT`/`OFFSET` or keyset pagination remain the right tools.

## Why it works

`ROW_NUMBER` is defined as *the position of this row in the window's
ordering*, which is why it has no meaning without an `ORDER BY` inside
`OVER` and why it is a window-only function — there is no sensible
"row number" of a collapsed group.

The guarantee is precise and narrow: the numbers within a partition are
`1..n` with no gaps and no repeats. The **assignment** of those numbers to
rows is determined by the window's `ORDER BY`, and only as far as that
ordering determines anything. Two rows that compare equal are
interchangeable, so the database may number them either way — exactly the
same reasoning as `ORDER BY` with no tie-breaker, now with consequences that
persist into a stored result.

The top-N pattern works because the filter is applied to a value that already
exists. Compute the numbering first, in a CTE or subquery, and the outer
query is filtering an ordinary column. The planner can often push the limit
down into the window computation, which is why this is usually fast despite
looking like it numbers everything first.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Filtering `ROW_NUMBER()` in `WHERE` | It does not exist yet | Wrap in a CTE |
| No tie-breaker in the window's `ORDER BY` | Non-deterministic numbering | Add a unique column |
| Using it where `RANK` was meant | Tied rows get different numbers | `RANK` for leaderboards |
| Deleting `rn > 1` without looking first | You delete the wrong rows | `SELECT` it before you `DELETE` |
| Expecting it to beat `LIMIT` | It is not faster, just more flexible | Use `LIMIT` for a single top-n |

## Practice

<details><summary>Find each customer's most recent order, with its status.</summary>

```sql
WITH ranked AS (
    SELECT
        o.customer_id,
        o.id          AS order_id,
        o.ordered_on,
        o.status,
        ROW_NUMBER() OVER (PARTITION BY o.customer_id ORDER BY o.ordered_on DESC, o.id DESC) AS rn
    FROM orders AS o
)
SELECT c.name, r.order_id, r.ordered_on, r.status
FROM ranked    AS r
JOIN customers AS c ON c.id = r.customer_id
WHERE r.rn = 1
ORDER BY r.ordered_on DESC;
```

```output
name          | order_id | ordered_on | status
--------------+----------+------------+----------
Ravi Kumar    | 112      | 2024-12-15 | shipped
Yuki Tanaka   | 111      | 2024-12-01 | cancelled
Ana Silva     | 109      | 2024-09-28 | shipped
Mia Johansson | 108      | 2024-09-02 | pending
Sam Okafor    | 107      | 2024-07-30 | shipped
Lin Wei       | 106      | 2024-07-14 | shipped
(6 rows)
```

Six rows — only customers who have ordered, because this starts from
`orders`. Starting from `customers` with a `LEFT JOIN` would include the two
who have not, with nulls, and which you want depends on the question. The
correlated-subquery version of this same query needed two subqueries doing
the same sort twice; here the ordering happens once.

</details>

:::keypoints
- `ROW_NUMBER()` numbers rows 1, 2, 3 within each partition, with no ties.
- The window's `ORDER BY` needs a unique final column, or the numbering varies between runs.
- It cannot be filtered in `WHERE` — wrap the query in a CTE.
- "One row per group" is its job: deduplication, latest-per-key, top-1.
- For a leaderboard where ties should share a position, use `RANK`.
:::
