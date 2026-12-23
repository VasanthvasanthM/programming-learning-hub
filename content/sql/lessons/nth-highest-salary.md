---
title: Nth-highest salary
description: Generalising the second-highest query to any N, why OFFSET is the wrong parameter to expose, and how to return one row per N for a whole leaderboard.
kind: lesson
track: sql
block: J · Interview queries
order: 59
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Use DENSE_RANK over salary descending and filter to rank N. It handles ties correctly, returns NULL rather than no rows when wrapped in a scalar subquery, and generalises to per-group with PARTITION BY.
faq:
  - question: Can I just use LIMIT 1 OFFSET N-1?
    answer: Only over DISTINCT salaries, and it still returns zero rows when N exceeds the number of distinct salaries. It also cannot produce a whole leaderboard in one query.
  - question: Why DENSE_RANK rather than ROW_NUMBER?
    answer: ROW_NUMBER gives tied salaries different numbers, so "3rd highest" depends on which tied row got numbered first. DENSE_RANK numbers values, which is what the question asks about.
  - question: What if N is larger than the number of distinct salaries?
    answer: The honest answer is NULL. Wrap the query in a scalar subquery, or LEFT JOIN from a generated list of N values so every N gets a row.
  - question: How do I do this per department?
    answer: Add PARTITION BY department to the DENSE_RANK window. That is the main reason to prefer the window form over OFFSET.
---

The generalisation of the [second-highest salary](/sql/second-highest-salary/)
question. Interviewers ask it to see whether your previous answer was a
pattern or a memorised trick.

```sql
SELECT DISTINCT salary FROM employees ORDER BY salary DESC;
```

```output
salary
------
185000
140000
128000
120000
115000
98000
92000
67000
(8 rows)
```

Eight distinct salaries for ten employees — the two tied pairs collapse. Any
correct answer must count **these** eight, not the ten rows.

## The direct answer

```sql
SELECT DISTINCT salary AS nth_highest
FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk
    FROM employees
)
WHERE rnk = 3;
```

```output
nth_highest
-----------
128000
(1 row)
```

Change the `3` and you have any N. That is the whole answer, and the rest of
this page is the parts an interviewer probes afterwards.

## Why not ROW_NUMBER

```sql
SELECT salary,
       ROW_NUMBER() OVER (ORDER BY salary DESC) AS row_number,
       RANK()       OVER (ORDER BY salary DESC) AS rank_skips,
       DENSE_RANK() OVER (ORDER BY salary DESC) AS dense_rank
FROM employees
ORDER BY salary DESC;
```

```output
salary | row_number | rank_skips | dense_rank
-------+------------+------------+-----------
185000 | 1          | 1          | 1
140000 | 2          | 2          | 2
128000 | 3          | 3          | 3
120000 | 4          | 4          | 4
115000 | 5          | 5          | 5
98000  | 6          | 6          | 6
92000  | 7          | 7          | 7
92000  | 8          | 7          | 7
67000  | 9          | 9          | 8
67000  | 10         | 9          | 8
(10 rows)
```

Read the three columns at the 92000 pair. `ROW_NUMBER` gives them 7 and 8,
`RANK` gives both 7 and then jumps to 9, `DENSE_RANK` gives both 7 and
continues at 8.

```text
N = 8    ROW_NUMBER -> 92000   (the second of the tied pair, arbitrarily)
         RANK       -> no row  (8 was skipped)
         DENSE_RANK -> 67000   (the 8th distinct salary)
```

`ROW_NUMBER` answers "the 8th row", which depends on tie-break order the
query never specified. `RANK` answers "the 8th position", which can be
vacant. Only `DENSE_RANK` answers "the 8th distinct value" — the question as
asked.

## The OFFSET version, and its two problems

```sql
SELECT DISTINCT salary FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 2;
```

```output
salary
------
128000
(1 row)
```

Correct for N = 3, and note the off-by-one: `OFFSET` is N−1. That is the first
problem — exposing `OFFSET` as the parameter means every caller has to
remember to subtract one, and one of them will not.

The second problem is N beyond the end:

```sql
SELECT DISTINCT salary FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 99;
```

```output
salary
------
(0 rows)
```

Zero rows, where the expected answer is one `NULL`:

```sql
SELECT (
    SELECT DISTINCT salary FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 99
) AS nth_highest;
```

```output
nth_highest
-----------
NULL
(1 row)
```

## A whole leaderboard in one query

The window form does something `OFFSET` cannot: answer for every N at once.

```sql
SELECT rnk AS n, salary,
       GROUP_CONCAT(name, ', ') AS who
FROM (
    SELECT name, salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk
    FROM employees
)
GROUP BY rnk, salary
ORDER BY rnk;
```

```output
n | salary | who
--+--------+------------------------
1 | 185000 | Dana Reed
2 | 140000 | Mei Chen
3 | 128000 | Sara Lindqvist
4 | 120000 | Paul Mensah
5 | 115000 | Arjun Nair
6 | 98000  | Tariq Aziz
7 | 92000  | Ines Costa, Jon Alvarez
8 | 67000  | Nia Mwangi, Leo Fischer
(8 rows)
```

Eight rows for eight distinct salaries, with the tied names collected
together. Producing this with `OFFSET` means eight queries, and it is usually
what the question is really after — "Nth highest" is rarely wanted one N at a
time in production.

## Every N gets a row, even beyond the end

```sql
WITH wanted(n) AS (VALUES (1), (2), (3), (9), (12)),
ranked AS (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk
    FROM employees
)
SELECT w.n, MAX(r.salary) AS nth_highest
FROM wanted AS w
LEFT JOIN ranked AS r ON r.rnk = w.n
GROUP BY w.n
ORDER BY w.n;
```

```output
n  | nth_highest
---+------------
1  | 185000
2  | 140000
3  | 128000
9  | NULL
12 | NULL
(5 rows)
```

N = 9 and N = 12 exceed the eight distinct salaries and come back as `NULL`
rather than vanishing. The `LEFT JOIN` from the list of wanted N values is
what guarantees one row per request — the same "shape should not depend on
the data" idea as the scalar-subquery wrap, applied to many N at once.

## Per department

```sql
SELECT department, salary AS second_highest
FROM (
    SELECT department, salary,
           DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk
    FROM employees
)
WHERE rnk = 2
GROUP BY department, salary
ORDER BY department;
```

```output
department  | second_highest
------------+---------------
Engineering | 128000
Sales       | 92000
(2 rows)
```

One added clause. Support is absent because Nia and Leo share 67000, so that
department has one distinct salary and no rank 2 — correct, and the reason
the [second-highest](/sql/second-highest-salary/) page uses a `LEFT JOIN` when
every department must appear.

## Why it works

Ranking is the act of turning an **order** into a **position**, and the three
window functions differ only in how they assign positions to equal values:

```text
ROW_NUMBER   every row a distinct position   ties broken arbitrarily
RANK         equal values share a position   later positions skipped
DENSE_RANK   equal values share a position   no positions skipped
```

"Nth highest salary" asks about distinct values in order, so the function
that numbers distinct values without gaps is the one that matches the
question. Choosing between them is not a style preference — each answers a
different question, and only one of them is yours.

The `OFFSET` form is the same idea expressed by discarding rows instead of
labelling them. It works because `DISTINCT` has already collapsed values to
one row each, which makes row position and value position identical. Once
that is true, `OFFSET N-1` and `DENSE_RANK = N` select the same thing — and
the window form is preferable only because a label can be reused, filtered,
partitioned and joined to, while a discarded row is gone.

## Common mistakes

**`ROW_NUMBER` instead of `DENSE_RANK`.** The answer depends on arbitrary
tie-break order.

**`RANK` instead of `DENSE_RANK`.** Positions after a tie are vacant, so some
N return nothing.

**Exposing `OFFSET` as the parameter.** It is N−1 and somebody will forget.

**Returning no rows when N is too large.** One `NULL` is the expected shape.

**Running the query once per N.** The window form answers all N in one pass.

**Forgetting `DISTINCT` in the `OFFSET` form.** Then it counts rows, not
salaries.

## Practice

<details><summary>Write a single query that returns the 1st, 2nd and 3rd highest salary for every department, with NULL where a department has fewer distinct salaries.</summary>

```sql
WITH wanted(n) AS (VALUES (1), (2), (3)),
departments AS (SELECT DISTINCT department FROM employees),
ranked AS (
    SELECT department, salary,
           DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk
    FROM employees
)
SELECT d.department,
       MAX(CASE WHEN w.n = 1 THEN r.salary END) AS highest,
       MAX(CASE WHEN w.n = 2 THEN r.salary END) AS second,
       MAX(CASE WHEN w.n = 3 THEN r.salary END) AS third
FROM departments AS d
CROSS JOIN wanted AS w
LEFT JOIN ranked AS r ON r.department = d.department AND r.rnk = w.n
GROUP BY d.department
ORDER BY d.department;
```

```output
department  | highest | second | third
------------+---------+--------+-------
Engineering | 140000  | 128000 | 115000
Executive   | 185000  | NULL   | NULL
Sales       | 120000  | 92000  | NULL
Support     | 67000   | NULL   | NULL
(4 rows)
```

Four departments, three columns, no gaps. Three things are doing work here:

```text
CROSS JOIN wanted   every department asks for all three N
LEFT JOIN ranked    an N with no matching salary stays NULL
MAX(CASE ...)       pivots the three rows per department into three columns
```

Engineering has four distinct salaries so all three are present. Sales has
two — 120000 and 92000 — and `third` is `NULL`. Executive and Support each
have exactly one distinct salary, which is why both are `NULL` from the
second column onward.

The `CROSS JOIN` is the part worth keeping. Without it, a department missing
an N would simply have no row to pivot and the column would be `NULL` anyway
— but only by accident. Generating the full grid first and then filling it
makes the absence deliberate, and it is the shape that still works when you
want N up to 10.

That pivot is covered properly on the
[pivot rows into columns](/sql/pivot-rows-to-columns/) page.

</details>
