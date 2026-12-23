---
title: Second-highest salary
description: The classic interview query, the three ways to write it, and the edge case that fails most answers — what happens when there is no second-highest value.
kind: lesson
track: sql
block: J · Interview queries
order: 58
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Take MAX(salary) of everything below the overall MAX, or DENSE_RANK over distinct salaries and filter to rank 2. The MAX form is preferred because it returns one NULL row rather than no rows when there is no second salary.
faq:
  - question: Why not just use LIMIT 1 OFFSET 1?
    answer: On raw rows it returns the second-highest row rather than the second-highest salary, so a tie at the top gives you the same salary twice. Apply DISTINCT first.
  - question: What should the query return when there is no second salary?
    answer: Interviewers want one row containing NULL, not zero rows. An aggregate gives that naturally; LIMIT with OFFSET gives an empty result and needs wrapping in a scalar subquery.
  - question: RANK or DENSE_RANK?
    answer: DENSE_RANK. RANK skips numbers after a tie, so if two people share the top salary there is no rank 2 at all and the query returns nothing.
  - question: Is the window function version slower?
    answer: It ranks every row, where the aggregate form can stop at two index probes. The window version wins as soon as the question becomes per-department.
---

The most-asked SQL interview question, and most answers get the edge case
wrong.

This page uses the [sample database](/sql/the-sample-database/), whose
`employees` table was built with ties in it on purpose.

```sql
SELECT id, name, department, salary FROM employees ORDER BY salary DESC;
```

```output
id | name           | department  | salary
---+----------------+-------------+-------
1  | Dana Reed      | Executive   | 185000
5  | Mei Chen       | Engineering | 140000
7  | Sara Lindqvist | Engineering | 128000
2  | Paul Mensah    | Sales       | 120000
6  | Arjun Nair     | Engineering | 115000
8  | Tariq Aziz     | Engineering | 98000
3  | Ines Costa     | Sales       | 92000
4  | Jon Alvarez    | Sales       | 92000
9  | Nia Mwangi     | Support     | 67000
10 | Leo Fischer    | Support     | 67000
(10 rows)
```

The expected answer is **140000** — the second-highest *salary*, not the
salary of the second-highest paid person. Those differ the moment two people
share a figure, and this table has two such pairs.

## The trap: LIMIT/OFFSET on raw rows

```sql
SELECT salary FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
salary
------
140000
(1 row)
```

Right answer, wrong reason — row 2 happens to hold a distinct salary. Give the
top salary a tie and the same query breaks:

```sql
WITH tied(name, salary) AS (
    VALUES ('Ada', 140000), ('Bruno', 140000), ('Chen', 90000)
)
SELECT salary AS looks_like_second FROM tied ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
looks_like_second
-----------------
140000
(1 row)
```

140000 reported as the second-highest salary, because it is the second row.
`DISTINCT` fixes it:

```sql
WITH tied(name, salary) AS (
    VALUES ('Ada', 140000), ('Bruno', 140000), ('Chen', 90000)
)
SELECT DISTINCT salary AS second_highest FROM tied ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
second_highest
--------------
90000
(1 row)
```

## Solution 1: DISTINCT with OFFSET

```sql
SELECT DISTINCT salary FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
salary
------
140000
(1 row)
```

Short and clear. Its weakness is the case where there is no answer:

```sql
WITH everyone_equal(name, salary) AS (
    VALUES ('Ada', 100000), ('Bruno', 100000)
)
SELECT DISTINCT salary FROM everyone_equal ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
salary
------
(0 rows)
```

**Zero rows.** An interviewer asking "what if everyone earns the same?" is
asking about exactly this, and application code expecting one row gets none.

Wrapping it in a scalar subquery converts the empty result into a `NULL`:

```sql
WITH everyone_equal(name, salary) AS (
    VALUES ('Ada', 100000), ('Bruno', 100000)
)
SELECT (
    SELECT DISTINCT salary FROM everyone_equal ORDER BY salary DESC LIMIT 1 OFFSET 1
) AS second_highest;
```

```output
second_highest
--------------
NULL
(1 row)
```

One row, `NULL`. A scalar subquery returning no rows evaluates to `NULL`, so
the result's **shape** no longer depends on the data — and that conversion is
the real thing the question tests.

## Solution 2: MAX below the MAX

```sql
SELECT MAX(salary) AS second_highest
FROM employees
WHERE salary < (SELECT MAX(salary) FROM employees);
```

```output
second_highest
--------------
140000
(1 row)
```

No `DISTINCT` needed, because `MAX` is about values rather than rows. And no
wrapping needed either:

```sql
WITH everyone_equal(name, salary) AS (
    VALUES ('Ada', 100000), ('Bruno', 100000)
)
SELECT MAX(salary) AS second_highest
FROM everyone_equal
WHERE salary < (SELECT MAX(salary) FROM everyone_equal);
```

```output
second_highest
--------------
NULL
(1 row)
```

One row containing `NULL`, with no special handling at all. An aggregate over
zero rows still returns one row — which is exactly why this form degrades
gracefully where `LIMIT`/`OFFSET` does not.

**This is the answer to give first.** Shortest, handles the edge case, and
uses nothing beyond basic SQL.

## Solution 3: DENSE_RANK

```sql
SELECT DISTINCT salary
FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS rnk
    FROM employees
)
WHERE rnk = 2;
```

```output
salary
------
140000
(1 row)
```

`DENSE_RANK` is the right function and `RANK` is not. On this table both
happen to work:

```sql
SELECT salary,
       RANK()       OVER (ORDER BY salary DESC) AS rank_skips,
       DENSE_RANK() OVER (ORDER BY salary DESC) AS dense_no_skip
FROM employees
ORDER BY salary DESC;
```

```output
salary | rank_skips | dense_no_skip
-------+------------+--------------
185000 | 1          | 1
140000 | 2          | 2
128000 | 3          | 3
120000 | 4          | 4
115000 | 5          | 5
98000  | 6          | 6
92000  | 7          | 7
92000  | 7          | 7
67000  | 9          | 8
67000  | 9          | 8
(10 rows)
```

But with a tie at the **top**:

```sql
WITH tied(name, salary) AS (
    VALUES ('Ada', 140000), ('Bruno', 140000), ('Chen', 90000)
)
SELECT salary,
       RANK()       OVER (ORDER BY salary DESC) AS rank_skips,
       DENSE_RANK() OVER (ORDER BY salary DESC) AS dense_no_skip
FROM tied ORDER BY salary DESC;
```

```output
salary | rank_skips | dense_no_skip
-------+------------+--------------
140000 | 1          | 1
140000 | 1          | 1
90000  | 3          | 2
(3 rows)
```

`RANK` jumps from 1 straight to 3, so `WHERE rnk = 2` returns nothing, while
`DENSE_RANK = 2` correctly finds 90000. **Two tied firsts do not create a
second place in `RANK`.**

The window version earns its keep when the question grows: "second-highest
per department" is one `PARTITION BY` away, where the aggregate form needs a
correlated rewrite.

## Comparing the three

```text
                        ties-safe  empty-safe  per-group   cost
DISTINCT + OFFSET          yes         no       awkward    sort distinct values
MAX below MAX              yes        yes       correlated two index probes
DENSE_RANK = 2             yes      wrap it     PARTITION  ranks every row
```

With an index on `salary`, the `MAX` form is two index probes while
`DENSE_RANK` reads and numbers every row. For one global answer that
difference is real; for a per-group answer the window function wins back more
than it costs.

## Why it works

The question looks like it is about ordering and is really about the
difference between a **row** and a **value**. "Second-highest salary" names a
value in a set, and a table is a bag of rows in which a value may appear many
times. Every wrong answer here answers the row question instead: `OFFSET 1`
skips a row and `RANK` counts rows, and both diverge from the value question
the moment two rows share a salary.

`DISTINCT`, `MAX` and `DENSE_RANK` are three ways of collapsing rows to
values. That is what they have in common, and why all three are correct where
the naive `OFFSET` is not.

The empty case is a second and separate idea: the difference between an
operator that returns *no rows* and one that returns *one row containing
nothing*. Aggregates do the second — `MAX` of an empty set is one `NULL` row,
needing no guard. `LIMIT` does the first. A scalar subquery converts between
them, and knowing that conversion exists is what lets you give any of these
forms a stable result shape.

## Common mistakes

**`LIMIT 1 OFFSET 1` without `DISTINCT`.** Returns the second row, which is
the same salary again when the top is tied.

**`RANK` instead of `DENSE_RANK`.** Two tied firsts leave no rank 2.

**Returning zero rows when everyone earns the same.** The expected answer is
one `NULL`.

**`WHERE salary != (SELECT MAX(salary) ...)`.** Excludes every row tied at the
top, which is right here by luck and wrong as a method — use `<`.

**`ORDER BY salary DESC LIMIT 2` and taking the last in application code.**
Same tie bug, and it moves the logic out of SQL.

## Practice

<details><summary>Return the second-highest salary in each department, with single-salary departments shown as NULL.</summary>

```sql
SELECT department,
       MAX(CASE WHEN rnk = 2 THEN salary END) AS second_highest
FROM (
    SELECT department, salary,
           DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk
    FROM employees
)
GROUP BY department
ORDER BY department;
```

```output
department  | second_highest
------------+---------------
Engineering | 128000
Executive   | NULL
Sales       | 92000
Support     | NULL
(4 rows)
```

Executive has one employee and correctly shows `NULL` rather than
disappearing from the result. The `MAX(CASE …)` is not computing a maximum —
it collapses the one matching row per department into the group, yielding
`NULL` when no row matched.

Support returns `NULL` too, and for a different reason worth noticing: Nia and
Leo both earn 67000, so the department has two employees but only **one
distinct salary**. `DENSE_RANK` never issues a 2. That is the correct answer
to "the second-highest salary" and a surprising one to anybody expecting
"the salary of the second person".

The correlated alternative, for comparison:

```sql
SELECT DISTINCT e.department,
       (SELECT MAX(s.salary) FROM employees AS s
        WHERE s.department = e.department
          AND s.salary < (SELECT MAX(s2.salary) FROM employees AS s2
                          WHERE s2.department = e.department)
       ) AS second_highest
FROM employees AS e
ORDER BY e.department;
```

```output
department  | second_highest
------------+---------------
Engineering | 128000
Executive   | NULL
Sales       | 92000
Support     | NULL
(4 rows)
```

Same answer from two nested correlated subqueries, each re-evaluated per row.
This is the point where the window function stops being the clever option and
becomes the readable one.

</details>
