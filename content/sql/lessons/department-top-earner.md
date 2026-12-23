---
title: Department-wise top earner
description: Top-per-group with window functions and with a correlated subquery, why ties mean the answer can have more rows than groups, and how to pick just one.
kind: lesson
track: sql
block: J · Interview queries
order: 63
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Rank within each group using RANK() OVER (PARTITION BY department ORDER BY salary DESC) and keep rank 1. Use RANK to return every tied top earner, or ROW_NUMBER to force exactly one per department.
faq:
  - question: Should I use RANK or ROW_NUMBER?
    answer: RANK returns every tied top earner, which is usually what "the top earner" means. ROW_NUMBER returns exactly one, chosen by your tie-break, which is what you want for a one-row-per-group report.
  - question: Why does GROUP BY not work here?
    answer: GROUP BY gives you MAX(salary) per department but not the name attached to it, because the name is not functionally dependent on the group. You need to get back to the row.
  - question: Can the result have more rows than there are departments?
    answer: Yes, with RANK, when two people share the top salary in one department. That is correct and surprises people expecting one row per group.
  - question: What about a department with nobody in it?
    answer: A department table joined with LEFT JOIN keeps it, showing NULL. Ranking the employees table alone can only report departments that have employees.
---

Top-per-group is the single most useful pattern in this block. Once you can
write it, ten other interview questions are the same query with a different
`ORDER BY`.

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT department, name, salary FROM employees ORDER BY department, salary DESC;
```

```output
department  | name           | salary
------------+----------------+-------
Engineering | Mei Chen       | 140000
Engineering | Sara Lindqvist | 128000
Engineering | Arjun Nair     | 115000
Engineering | Tariq Aziz     | 98000
Executive   | Dana Reed      | 185000
Sales       | Paul Mensah    | 120000
Sales       | Ines Costa     | 92000
Sales       | Jon Alvarez    | 92000
Support     | Nia Mwangi     | 67000
Support     | Leo Fischer    | 67000
(10 rows)
```

Note Support: Nia and Leo both earn 67000. **That tie decides which answer is
correct**, and it is why the question is asked.

## The wrong answer everybody tries first

```sql
SELECT department, name, MAX(salary) AS top_salary
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | name        | top_salary
------------+-------------+-----------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Sales       | Paul Mensah | 120000
Support     | Nia Mwangi  | 67000
(4 rows)
```

Look at Sales: the top salary is 120000 and the name is Paul Mensah, which
happens to be right. Now look at Engineering: 140000 and Mei Chen, also right.
SQLite is being helpful here — it has a documented extension where `MAX` and
`MIN` make the other bare columns come from the matching row.

**That behaviour is not standard.** PostgreSQL and SQL Server reject the query
outright; MySQL with `ONLY_FULL_GROUP_BY` off returns an arbitrary name.
Relying on it is relying on one engine's kindness:

```sql
SELECT department, name, AVG(salary) AS average_salary
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | name        | average_salary
------------+-------------+-------------------
Engineering | Mei Chen    | 120250.0
Executive   | Dana Reed   | 185000.0
Sales       | Paul Mensah | 101333.33333333333
Support     | Nia Mwangi  | 67000.0
(4 rows)
```

With `AVG` the extension does not apply, so the `name` is now just *some* row
from the group — and SQLite happens to pick the same rows, which is precisely
the danger. Nothing in the output announces that Mei Chen has no particular
relationship to 120250, and nothing guarantees the next release, or the next
index, picks her again.

Same query shape as the `MAX` version, and confidently wrong.

The real problem is conceptual: `GROUP BY` collapses rows, so the name is
gone. Getting a name back means getting back to a **row**.

## Solution 1: RANK, keeping ties

```sql
SELECT department, name, salary
FROM (
    SELECT department, name, salary,
           RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk
    FROM employees
)
WHERE rnk = 1
ORDER BY department, name;
```

```output
department  | name        | salary
------------+-------------+-------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Sales       | Paul Mensah | 120000
Support     | Leo Fischer | 67000
Support     | Nia Mwangi  | 67000
(5 rows)
```

**Five rows for four departments.** Support returns both Nia and Leo, because
both earn the department's highest salary and neither is more "the top earner"
than the other.

That is the correct answer to the question as usually worded, and the thing to
point out before the interviewer does.

## Solution 2: ROW_NUMBER, exactly one per group

```sql
SELECT department, name, salary
FROM (
    SELECT department, name, salary,
           ROW_NUMBER() OVER (
               PARTITION BY department
               ORDER BY salary DESC, hired_on, id
           ) AS rn
    FROM employees
)
WHERE rn = 1
ORDER BY department;
```

```output
department  | name        | salary
------------+-------------+-------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Sales       | Paul Mensah | 120000
Support     | Nia Mwangi  | 67000
(4 rows)
```

Four rows for four departments. Support resolves to Nia Mwangi because she
was hired first — and that is a decision the query states rather than
stumbles into.

```text
ORDER BY salary DESC   the ranking the question asked for
         hired_on      the tie-break the question did not specify
         id            a total order, so the result is reproducible
```

Without the last two terms the winner between Nia and Leo is unspecified, and
a report built on it can change between runs. **If you use `ROW_NUMBER`, you
owe the query a tie-break.**

## Solution 3: correlated subquery

```sql
SELECT e.department, e.name, e.salary
FROM employees AS e
WHERE e.salary = (
    SELECT MAX(s.salary) FROM employees AS s WHERE s.department = e.department
)
ORDER BY e.department, e.name;
```

```output
department  | name        | salary
------------+-------------+-------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Sales       | Paul Mensah | 120000
Support     | Leo Fischer | 67000
Support     | Nia Mwangi  | 67000
(5 rows)
```

Same five rows as `RANK`, and for the same reason — "equal to the group's
maximum" is true of both tied rows. This is the answer to give when the
interviewer says "without window functions", and it reads well.

Its cost is the correlated subquery: one `MAX` per row of `employees`, where
the window version computes each partition once. On a large table that gap is
the whole difference.

## Solution 4: join to the aggregate

```sql
SELECT e.department, e.name, e.salary
FROM employees AS e
JOIN (
    SELECT department, MAX(salary) AS top_salary
    FROM employees GROUP BY department
) AS t ON t.department = e.department AND e.salary = t.top_salary
ORDER BY e.department, e.name;
```

```output
department  | name        | salary
------------+-------------+-------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Sales       | Paul Mensah | 120000
Support     | Leo Fischer | 67000
Support     | Nia Mwangi  | 67000
(5 rows)
```

The portable, pre-window answer. One pass to find each department's maximum,
one join to recover the rows that have it — which is exactly what the window
function does internally, written out by hand.

## Including empty departments

Every form so far can only report departments that have employees. If the
organisation has a department with nobody in it, you need the department list
as the driving table:

```sql
WITH all_departments(name) AS (
    VALUES ('Engineering'), ('Sales'), ('Support'), ('Executive'), ('Research')
),
ranked AS (
    SELECT department, name, salary,
           RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk
    FROM employees
)
SELECT d.name AS department,
       COALESCE(GROUP_CONCAT(r.name, ', '), '(nobody)') AS top_earners,
       MAX(r.salary) AS salary
FROM all_departments AS d
LEFT JOIN ranked AS r ON r.department = d.name AND r.rnk = 1
GROUP BY d.name
ORDER BY d.name;
```

```output
department  | top_earners             | salary
------------+-------------------------+-------
Engineering | Mei Chen                | 140000
Executive   | Dana Reed               | 185000
Research    | (nobody)                | NULL
Sales       | Paul Mensah             | 120000
Support     | Leo Fischer, Nia Mwangi | 67000
(5 rows)
```

Research appears with `(nobody)`, and Support's two tied earners are collected
into one row. The pattern — generate the full list of groups, `LEFT JOIN` the
ranked rows, aggregate — is the same one the
[Nth-highest](/sql/nth-highest-salary/) page uses, and it is how you make a
report's shape independent of the data.

## Why it works

`GROUP BY` and window ranking answer two different questions, and the top-per-
group problem needs both halves at once:

```text
GROUP BY     gives you a value per group, and destroys the rows
RANK OVER    gives you a position per row, and keeps the rows
```

The question asks "which **row** holds the maximum", so any approach has to
end up at a row. The window function keeps rows throughout and labels them.
The correlated subquery and the join-to-aggregate both compute the value
first and then find rows matching it — a two-step recovery of what `GROUP BY`
threw away.

That is also why the tie behaviour differs between solutions in the way it
does. `RANK` and the two value-matching forms all say "every row whose salary
equals the group maximum", so they return the same five rows. `ROW_NUMBER`
says "the first row in this order", which is a different question that
happens to have one answer per group by construction.

So the choice is not stylistic. **Ask whether the answer should have one row
per group or one row per winner** — those are different reports, and the
function you reach for is the one that encodes the answer.

## Common mistakes

**`GROUP BY department` with a bare `name`.** Rejected by PostgreSQL, silently
arbitrary on MySQL, and only accidentally right on SQLite with `MAX`.

**Assuming one row per department.** `RANK` returns every tied winner.

**`ROW_NUMBER` with no tie-break.** The winner is unspecified and can change.

**Filtering with `WHERE rnk = 1` inside the same `SELECT`.** Window functions
are not available in `WHERE`; wrap the query first.

**Reporting only departments with employees** when the question implies all of
them.

**A correlated subquery on a large table** where a window function does one
pass.

## Practice

<details><summary>For each department, show the top earner, the gap to the second-highest salary, and the department's share of total payroll.</summary>

```sql
WITH ranked AS (
    SELECT department, name, salary, hired_on, id,
           ROW_NUMBER() OVER (PARTITION BY department
                              ORDER BY salary DESC, hired_on, id) AS rn,
           DENSE_RANK() OVER (PARTITION BY department
                              ORDER BY salary DESC)                AS dr
    FROM employees
),
totals AS (
    SELECT department,
           SUM(salary) AS dept_payroll,
           (SELECT SUM(salary) FROM employees) AS company_payroll
    FROM employees GROUP BY department
)
SELECT r.department,
       r.name                                      AS top_earner,
       r.salary                                    AS top_salary,
       MIN(CASE WHEN r2.dr = 2 THEN r2.salary END) AS second_salary,
       r.salary - MIN(CASE WHEN r2.dr = 2 THEN r2.salary END) AS gap,
       t.dept_payroll,
       ROUND(100.0 * t.dept_payroll / t.company_payroll, 1) AS pct_of_payroll
FROM ranked AS r
JOIN totals  AS t  ON t.department = r.department
LEFT JOIN ranked AS r2 ON r2.department = r.department AND r2.dr = 2
WHERE r.rn = 1
GROUP BY r.department, r.name, r.salary, t.dept_payroll, t.company_payroll
ORDER BY pct_of_payroll DESC;
```

```output
department  | top_earner  | top_salary | second_salary | gap   | dept_payroll | pct_of_payroll
------------+-------------+------------+---------------+-------+--------------+---------------
Engineering | Mei Chen    | 140000     | 128000        | 12000 | 481000       | 43.6
Sales       | Paul Mensah | 120000     | 92000         | 28000 | 304000       | 27.5
Executive   | Dana Reed   | 185000     | NULL          | NULL  | 185000       | 16.8
Support     | Nia Mwangi  | 67000      | NULL          | NULL  | 134000       | 12.1
(4 rows)
```

Four departments, one row each. Three things worth reading closely:

```text
rn = 1        exactly one top earner per department, tie-break included
dr = 2        the second DISTINCT salary, via a LEFT JOIN back to ranked
gap = NULL    Executive and Support have no second distinct salary
```

Executive has one employee, and Support has two who earn the same — so both
correctly show `NULL` for the gap rather than `0`. Those are different facts,
and a `COALESCE(gap, 0)` here would merge "there is no second salary" with
"the second salary is identical", which are not the same situation.

Note that `pct_of_payroll` sums to exactly 100 across the four rows. That is
the check worth running on any percentage-of-total column, and the
[percentage of total](/sql/percentage-of-total/) page covers why it is easier
to get wrong than it looks.

Two `ranked` references in one query is also worth noticing: a CTE can be
joined to itself, which is what lets the second-highest salary be looked up
without computing the ranking twice.

</details>
