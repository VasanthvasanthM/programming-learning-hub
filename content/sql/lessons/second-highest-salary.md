---
title: Second-highest salary
description: A compensation report that may not print the top salary needs the highest figure below it. Three ways to write that, and the tie that breaks most answers.
kind: lesson
track: sql
block: J · Interview queries
order: 58
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Take MAX(salary) of everything strictly below the overall MAX, or DENSE_RANK over salaries and filter to rank 2. The MAX form is preferred because it returns one NULL row rather than no rows when the company has only one distinct salary.
faq:
  - question: Why not just use LIMIT 1 OFFSET 1?
    answer: On raw rows it returns the second-highest row, not the second-highest salary. Two people tied at the top make it report the top figure twice. Add DISTINCT.
  - question: What should the query return when there is no second salary?
    answer: One row containing NULL, not zero rows. An aggregate gives that for free. LIMIT with OFFSET gives an empty result and needs wrapping in a scalar subquery.
  - question: RANK or DENSE_RANK?
    answer: DENSE_RANK. RANK skips numbers after a tie, so two people sharing the top salary leave no rank 2 at all and the query quietly returns nothing.
  - question: Is the window function version slower?
    answer: It numbers every row, where the aggregate form can stop at two index probes. The window version wins back the cost the moment the question becomes per-department.
---

**Difficulty: Easy** · Tables: `employees` · Window functions optional

Finance publishes a compensation report every quarter. Legal has one rule
about it, and that rule is this query.

## The problem

The report may never print the company's highest salary. Exactly one person
earns it, so the figure names them.

So the report opens at the **second pay step**: the highest salary strictly
below the company maximum. Write the query that returns it.

| Rule | Why it is there |
| --- | --- |
| Report a salary *level*, not a person | Three people on the top figure still leave the next step one distinct figure down |
| Always return exactly one row | The report template reads one value; a missing row renders a broken page |
| Blank when there is no second step | A company on a single pay rate has no second step, and must not disappear |

Rule 2 is the one candidates drop. A query that is correct on ordinary data
and returns nothing on flat data has failed.

## The data

This page uses the [sample database](/sql/the-sample-database/), whose
`employees` table carries ties on purpose.

```sql
SELECT department, name, salary FROM employees ORDER BY salary DESC;
```

```output
department  | name           | salary
------------+----------------+-------
Executive   | Dana Reed      | 185000
Engineering | Mei Chen       | 140000
Engineering | Sara Lindqvist | 128000
Sales       | Paul Mensah    | 120000
Engineering | Arjun Nair     | 115000
Engineering | Tariq Aziz     | 98000
Sales       | Ines Costa     | 92000
Sales       | Jon Alvarez    | 92000
Support     | Nia Mwangi     | 67000
Support     | Leo Fischer    | 67000
(10 rows)
```

The answer is **140000**. Note what that is: the second-highest *salary*, not
the salary of the second-highest paid person. Those two differ as soon as any
two people share a figure, and this table has two such pairs.

:::syntax
```sql
SELECT MAX(salary) FROM employees
WHERE salary < (SELECT MAX(salary) FROM employees);
```

"The largest value below the largest value."
:::

| Approach | Ties handled | Flat-pay company | Jump to |
| --- | --- | --- | --- |
| `DISTINCT … LIMIT 1 OFFSET 1` | Yes | **No rows** | [Solution 1](#solution-1-distinct-with-offset) |
| `MAX` below the `MAX` | Yes | One `NULL` row | [Solution 2](#solution-2-max-below-the-max) |
| `DENSE_RANK() = 2` | Yes | **No rows** | [Solution 3](#solution-3-dense-rank) |

:::tip
Lead with the `MAX` form. It satisfies all three rules without a guard, and
the other two need one.
:::

## The trap: counting rows instead of values

```sql
SELECT salary AS second_pay_step
FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
second_pay_step
---------------
140000
(1 row)
```

Right answer, wrong reason. Row 2 happens to hold a distinct salary this
quarter. Promote a second person onto the top figure and the same query
prints the one number Legal forbade:

```sql
WITH next_quarter(name, salary) AS (
    VALUES ('Dana Reed', 185000), ('Mei Chen', 185000), ('Sara Lindqvist', 128000)
)
SELECT salary AS second_pay_step
FROM next_quarter ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
second_pay_step
---------------
185000
(1 row)
```

185000 published as the second pay step, because it is the second row.
`DISTINCT` collapses rows to values and fixes it:

```sql
WITH next_quarter(name, salary) AS (
    VALUES ('Dana Reed', 185000), ('Mei Chen', 185000), ('Sara Lindqvist', 128000)
)
SELECT DISTINCT salary AS second_pay_step
FROM next_quarter ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
second_pay_step
---------------
128000
(1 row)
```

## Solution 1: DISTINCT with OFFSET

```sql
SELECT DISTINCT salary AS second_pay_step
FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
second_pay_step
---------------
140000
(1 row)
```

Short and clear. Its weakness is rule 3 — the case with no answer:

```sql
WITH flat_rate(name, salary) AS (
    VALUES ('Ada Bell', 100000), ('Bruno Ortiz', 100000)
)
SELECT DISTINCT salary AS second_pay_step
FROM flat_rate ORDER BY salary DESC LIMIT 1 OFFSET 1;
```

```output
second_pay_step
---------------
(0 rows)
```

**Zero rows.** The report template asked for one value and got none.

A scalar subquery converts the empty result into a `NULL`:

```sql
WITH flat_rate(name, salary) AS (
    VALUES ('Ada Bell', 100000), ('Bruno Ortiz', 100000)
)
SELECT (
    SELECT DISTINCT salary FROM flat_rate ORDER BY salary DESC LIMIT 1 OFFSET 1
) AS second_pay_step;
```

```output
second_pay_step
---------------
NULL
(1 row)
```

One row, `NULL`. A scalar subquery returning no rows evaluates to `NULL`, so
the **shape** of the result stops depending on the data. That conversion is
the part worth remembering.

## Solution 2: MAX below the MAX

```sql
SELECT MAX(salary) AS second_pay_step
FROM employees
WHERE salary < (SELECT MAX(salary) FROM employees);
```

```output
second_pay_step
---------------
140000
(1 row)
```

No `DISTINCT` needed, because `MAX` is about values rather than rows. And no
wrapping needed either:

```sql
WITH flat_rate(name, salary) AS (
    VALUES ('Ada Bell', 100000), ('Bruno Ortiz', 100000)
)
SELECT MAX(salary) AS second_pay_step
FROM flat_rate
WHERE salary < (SELECT MAX(salary) FROM flat_rate);
```

```output
second_pay_step
---------------
NULL
(1 row)
```

One row containing `NULL`, with no special handling at all. An aggregate over
zero rows still returns one row. That is exactly why this form degrades
gracefully where `LIMIT`/`OFFSET` does not.

**Give this answer first.** It is the shortest, it meets all three rules, and
it uses nothing beyond basic SQL.

## Solution 3: DENSE_RANK

```sql
SELECT DISTINCT salary AS second_pay_step
FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS step
    FROM employees
)
WHERE step = 2;
```

```output
second_pay_step
---------------
140000
(1 row)
```

`DENSE_RANK` is the right function here and `RANK` is not. On this quarter's
data both happen to agree:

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

Now give the top figure a tie, as next quarter's promotion does:

```sql
WITH next_quarter(name, salary) AS (
    VALUES ('Dana Reed', 185000), ('Mei Chen', 185000), ('Sara Lindqvist', 128000)
)
SELECT salary,
       RANK()       OVER (ORDER BY salary DESC) AS rank_skips,
       DENSE_RANK() OVER (ORDER BY salary DESC) AS dense_no_skip
FROM next_quarter ORDER BY salary DESC;
```

```output
salary | rank_skips | dense_no_skip
-------+------------+--------------
185000 | 1          | 1
185000 | 1          | 1
128000 | 3          | 2
(3 rows)
```

`RANK` jumps from 1 straight to 3. `WHERE step = 2` then matches nothing and
the report goes blank, while `DENSE_RANK = 2` finds 128000. **Two tied firsts
do not create a second place in `RANK`.**

The window version earns its keep when the question grows. "Second pay step
per department" is one `PARTITION BY` away, where the aggregate form needs a
correlated rewrite.

## Comparing the three

```text
                        ties-safe  one-row-always  per-group   cost
DISTINCT + OFFSET          yes          no          awkward    sort distinct values
MAX below MAX              yes          yes         correlated two index probes
DENSE_RANK = 2             yes        wrap it       PARTITION  numbers every row
```

With an index on `salary`, the `MAX` form is two index probes while
`DENSE_RANK` reads and numbers every row. For one global figure that gap is
real. For a per-department figure the window function wins back more than it
costs.

## Why it works

The question looks like it is about ordering. It is really about the
difference between a **row** and a **value**.

"Second pay step" names a value in a set. A table is a bag of rows, and one
value can appear in many of them. Every wrong answer here answers the row
question instead. `OFFSET 1` skips a row; `RANK` counts rows. Both diverge
from the value question the moment two rows share a salary.

`DISTINCT`, `MAX` and `DENSE_RANK` are three ways of collapsing rows to
values. That is what they have in common, and why all three are right where
the plain `OFFSET` is not.

Rule 2 is a second, separate idea: the difference between an operator that
returns *no rows* and one that returns *one row containing nothing*.

| Operator | Empty input gives |
| --- | --- |
| `MAX(x)` | one row, `NULL` |
| `LIMIT 1 OFFSET 1` | no rows |
| `(SELECT … LIMIT 1 OFFSET 1)` as a scalar | one row, `NULL` |

Aggregates do the second thing; `LIMIT` does the first. A scalar subquery
converts between them. Knowing that conversion exists is what lets you give
any of these forms a stable result shape.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `LIMIT 1 OFFSET 1` without `DISTINCT` | Returns the second **row** — the top figure again when it is tied | Add `DISTINCT` |
| `RANK` instead of `DENSE_RANK` | Two tied firsts leave no rank 2, so the report blanks | `DENSE_RANK` |
| Returning zero rows on a flat pay rate | The template needs one value and gets none | The `MAX`-below-`MAX` form |
| `WHERE salary != (SELECT MAX(…))` | Excludes every row tied at the top — right here by luck, wrong as a method | `<` |
| `ORDER BY … LIMIT 2` and taking the last row in application code | The same tie bug, and the rule leaves the database | Keep it in SQL |

## Practice

<details><summary><strong>Medium.</strong> Finance now wants the second pay step per department, with single-step departments shown blank rather than dropped.</summary>

```sql
SELECT department,
       MAX(CASE WHEN step = 2 THEN salary END) AS second_pay_step
FROM (
    SELECT department, salary,
           DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS step
    FROM employees
)
GROUP BY department
ORDER BY department;
```

```output
department  | second_pay_step
------------+----------------
Engineering | 128000
Executive   | NULL
Sales       | 92000
Support     | NULL
(4 rows)
```

Executive has one employee and correctly shows `NULL` rather than dropping
out of the report. The `MAX(CASE …)` is not computing a maximum — it
collapses the one matching row per department into the group, giving `NULL`
when no row matched.

Support shows `NULL` for a different reason worth noticing. Nia and Leo both
earn 67000, so the department has two employees and only **one distinct
salary**. `DENSE_RANK` never issues a 2 there. That is the right answer to
"the second pay step" and a surprising one if you expected "the second
person's pay".

The correlated alternative, for comparison:

```sql
SELECT DISTINCT e.department,
       (SELECT MAX(s.salary) FROM employees AS s
        WHERE s.department = e.department
          AND s.salary < (SELECT MAX(s2.salary) FROM employees AS s2
                          WHERE s2.department = e.department)
       ) AS second_pay_step
FROM employees AS e
ORDER BY e.department;
```

```output
department  | second_pay_step
------------+----------------
Engineering | 128000
Executive   | NULL
Sales       | 92000
Support     | NULL
(4 rows)
```

Same answer from two nested correlated subqueries, each re-evaluated per row.
This is where the window function stops being the clever option and becomes
the readable one.

</details>

<details><summary><strong>Hard.</strong> Legal extends the rule: no figure may be printed unless at least two employees earn it. Return the highest salary the report may still show.</summary>

The second pay step does not survive this. 140000 is earned by one person, so
naming it names them. The rule now asks for the highest salary **level shared
by two or more people**, which no amount of ranking will find — it is a
question about group size.

Start by looking at the group sizes:

```sql
SELECT salary, COUNT(*) AS employees
FROM employees
GROUP BY salary
ORDER BY salary DESC;
```

```output
salary | employees
-------+----------
185000 | 1
140000 | 1
128000 | 1
120000 | 1
115000 | 1
98000  | 1
92000  | 2
67000  | 2
(8 rows)
```

`GROUP BY salary` turns each distinct figure into one row, and `COUNT(*)`
says how many people sit on it. `HAVING` then filters those groups, and the
outer `MAX` takes the highest survivor:

```sql
SELECT MAX(salary) AS highest_publishable
FROM (
    SELECT salary FROM employees
    GROUP BY salary
    HAVING COUNT(*) >= 2
);
```

```output
highest_publishable
-------------------
92000
(1 row)
```

92000 — the fourth distinct figure down, not the second. Six of the eight pay
levels in this company identify exactly one person.

Why `HAVING` and not `WHERE`: `WHERE` filters rows before grouping, and
`COUNT(*)` does not exist until the groups do. The aggregate still returns one
`NULL` row if no level qualifies, so rule 2 holds without a guard.

</details>

:::keypoints
- "Second-highest" is about **distinct values**, not row positions. Ties are the whole difficulty.
- `MAX` below the `MAX` reads clearly and returns `NULL` rather than nothing.
- `DENSE_RANK` generalises to any N; `RANK` leaves gaps and can skip rank 2 entirely.
- `LIMIT`/`OFFSET` needs `DISTINCT`, and still returns nothing when there is no second value.
- Decide deliberately what "no second salary" should return before you write the query.
:::
