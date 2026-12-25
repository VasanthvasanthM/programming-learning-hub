---
title: What a window function is
description: Adding a value computed over other rows without collapsing anything, the OVER clause, and why it answers questions GROUP BY cannot.
kind: lesson
track: sql
block: F · Window functions
order: 33
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A window function computes a value across a set of related rows and attaches it to each row, without reducing the row count. GROUP BY collapses rows; a window keeps them and adds a column.
faq:
  - question: What does OVER () mean?
    answer: It marks the function as a window function and defines the window. Empty parentheses mean the whole result set; PARTITION BY splits it, ORDER BY orders it.
  - question: Can I use one in WHERE?
    answer: No. Window functions run after WHERE, GROUP BY and HAVING, so a window value does not exist yet. Wrap the query in a subquery or CTE and filter outside.
  - question: Do they change the number of rows?
    answer: Never. That is the defining difference from an aggregate with GROUP BY.
  - question: Which databases have them?
    answer: All current ones. SQLite since 3.25, MySQL since 8.0, PostgreSQL and SQL Server for much longer.
---

```sql
SELECT
    name,
    department,
    salary,
    AVG(salary) OVER () AS company_average
FROM employees
ORDER BY salary DESC
LIMIT 4;
```

```output
name           | department  | salary | company_average
---------------+-------------+--------+----------------
Dana Reed      | Executive   | 185000 | 110400.0
Mei Chen       | Engineering | 140000 | 110400.0
Sara Lindqvist | Engineering | 128000 | 110400.0
Paul Mensah    | Sales       | 120000 | 110400.0
(4 rows)
```

Ten rows in, ten rows out, with a column computed from **all** of them.

`AVG(salary)` without `OVER` would have collapsed the table to one row. The
`OVER ()` turns it into a window function: compute across a set of rows, and
attach the answer to each row rather than replacing them.

:::syntax
```sql
function() OVER (
    PARTITION BY group_column     -- optional: restart per group
    ORDER BY sort_column          -- optional: changes the FRAME
)
```
:::

| | `GROUP BY` | A window function |
| --- | --- | --- |
| Rows out | **One per group** | **One per input row** |
| Detail rows | Lost | Kept |
| Can filter in `WHERE` | Yes (before grouping) | **No** — wrap the query |

:::warning
Adding `ORDER BY` inside `OVER` makes the frame **cumulative** (running total),
not a grand total. That one surprises everyone.
:::

Requires SQLite 3.25+ or MySQL 8+.

## The difference from GROUP BY, side by side

```sql
SELECT department, ROUND(AVG(salary)) AS average
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | average
------------+---------
Engineering | 120250.0
Executive   | 185000.0
Sales       | 101333.0
Support     | 67000.0
(4 rows)
```

```sql
SELECT
    name,
    department,
    salary,
    ROUND(AVG(salary) OVER (PARTITION BY department)) AS department_average
FROM employees
ORDER BY department, salary DESC;
```

```output
name           | department  | salary | department_average
---------------+-------------+--------+-------------------
Mei Chen       | Engineering | 140000 | 120250.0
Sara Lindqvist | Engineering | 128000 | 120250.0
Arjun Nair     | Engineering | 115000 | 120250.0
Tariq Aziz     | Engineering | 98000  | 120250.0
Dana Reed      | Executive   | 185000 | 185000.0
Paul Mensah    | Sales       | 120000 | 101333.0
Ines Costa     | Sales       | 92000  | 101333.0
Jon Alvarez    | Sales       | 92000  | 101333.0
Nia Mwangi     | Support     | 67000  | 67000.0
Leo Fischer    | Support     | 67000  | 67000.0
(10 rows)
```

Four rows against ten. `GROUP BY` answers *what is the average per
department*; the window answers *what is each person's salary next to their
department's average*.

The second question cannot be asked with `GROUP BY` at all — the moment you
group, the individual rows are gone.

## Anatomy of OVER

```text
function(args) OVER (
    PARTITION BY ...    split the rows into groups; the function restarts per group
    ORDER BY ...        order the rows within each partition
    ROWS/RANGE ...      limit which rows of the partition are visible
)
```

All three parts are optional, and each changes the meaning:

```sql
SELECT
    name,
    salary,
    SUM(salary) OVER ()                       AS whole_table,
    SUM(salary) OVER (PARTITION BY department) AS per_department,
    SUM(salary) OVER (ORDER BY salary)        AS running_total
FROM employees
ORDER BY salary;
```

```output
name           | salary | whole_table | per_department | running_total
---------------+--------+-------------+----------------+--------------
Nia Mwangi     | 67000  | 1104000     | 134000         | 134000
Leo Fischer    | 67000  | 1104000     | 134000         | 134000
Ines Costa     | 92000  | 1104000     | 304000         | 318000
Jon Alvarez    | 92000  | 1104000     | 304000         | 318000
Tariq Aziz     | 98000  | 1104000     | 481000         | 416000
Arjun Nair     | 115000 | 1104000     | 481000         | 531000
Paul Mensah    | 120000 | 1104000     | 304000         | 651000
Sara Lindqvist | 128000 | 1104000     | 481000         | 779000
Mei Chen       | 140000 | 1104000     | 481000         | 919000
Dana Reed      | 185000 | 1104000     | 185000         | 1104000
(10 rows)
```

Three windows on one table. The first sees every row, the second sees only
the rows sharing a department, and the third sees every row **up to and
including the current one** — which is what adding `ORDER BY` to a window
does, and the single most surprising thing about them.

## ORDER BY inside OVER changes the frame

```sql
SELECT
    name,
    salary,
    COUNT(*) OVER ()                  AS no_order,
    COUNT(*) OVER (ORDER BY salary)   AS with_order
FROM employees
ORDER BY salary;
```

```output
name           | salary | no_order | with_order
---------------+--------+----------+-----------
Nia Mwangi     | 67000  | 10       | 2
Leo Fischer    | 67000  | 10       | 2
Ines Costa     | 92000  | 10       | 4
Jon Alvarez    | 92000  | 10       | 4
Tariq Aziz     | 98000  | 10       | 5
Arjun Nair     | 115000 | 10       | 6
Paul Mensah    | 120000 | 10       | 7
Sara Lindqvist | 128000 | 10       | 8
Mei Chen       | 140000 | 10       | 9
Dana Reed      | 185000 | 10       | 10
(10 rows)
```

Without `ORDER BY`, the window is the whole partition and every row sees all
ten. With `ORDER BY`, the default frame becomes *everything from the start of
the partition to the current row*, so the count climbs.

That default is why `SUM(...) OVER (ORDER BY ...)` is a running total and not
a grand total. It catches everyone once.

## The one you cannot do any other way

```sql
SELECT
    name,
    department,
    salary,
    ROUND(salary - AVG(salary) OVER (PARTITION BY department)) AS vs_department,
    ROUND(100.0 * salary / SUM(salary) OVER (PARTITION BY department), 1) AS pct_of_department
FROM employees
ORDER BY department, salary DESC;
```

```output
name           | department  | salary | vs_department | pct_of_department
---------------+-------------+--------+---------------+------------------
Mei Chen       | Engineering | 140000 | 19750.0       | 29.1
Sara Lindqvist | Engineering | 128000 | 7750.0        | 26.6
Arjun Nair     | Engineering | 115000 | -5250.0       | 23.9
Tariq Aziz     | Engineering | 98000  | -22250.0      | 20.4
Dana Reed      | Executive   | 185000 | 0.0           | 100.0
Paul Mensah    | Sales       | 120000 | 18667.0       | 39.5
Ines Costa     | Sales       | 92000  | -9333.0       | 30.3
Jon Alvarez    | Sales       | 92000  | -9333.0       | 30.3
Nia Mwangi     | Support     | 67000  | 0.0           | 50.0
Leo Fischer    | Support     | 67000  | 0.0           | 50.0
(10 rows)
```

Each row compared with its own group, and its share of that group's total.
Without windows this needs a correlated subquery per column, or a join back
to a grouped derived table — both of which this does in one pass.

## Where they run in the query

```text
FROM -> WHERE -> GROUP BY -> HAVING -> WINDOW FUNCTIONS -> SELECT -> ORDER BY -> LIMIT
```

Window functions run **after** `WHERE` and `HAVING`. Two consequences:

```sql
SELECT name, salary, AVG(salary) OVER () AS average
FROM employees
WHERE salary > AVG(salary) OVER ();
```

```output
Error: misuse of window function AVG()
```

The error is the rule. A window value does not exist when `WHERE` runs, so
filtering on one needs a wrapper:

```sql
SELECT name, salary, ROUND(average) AS average
FROM (
    SELECT name, salary, AVG(salary) OVER () AS average
    FROM employees
)
WHERE salary > average
ORDER BY salary DESC;
```

```output
name           | salary | average
---------------+--------+---------
Dana Reed      | 185000 | 110400.0
Mei Chen       | 140000 | 110400.0
Sara Lindqvist | 128000 | 110400.0
Paul Mensah    | 120000 | 110400.0
Arjun Nair     | 115000 | 110400.0
(5 rows)
```

And because they run after `WHERE`, the window sees only the rows that
survived it:

```sql
SELECT
    name,
    department,
    salary,
    ROUND(AVG(salary) OVER ()) AS average_of_what_survived
FROM employees
WHERE department = 'Engineering'
ORDER BY salary DESC;
```

```output
name           | department  | salary | average_of_what_survived
---------------+-------------+--------+-------------------------
Mei Chen       | Engineering | 140000 | 120250.0
Sara Lindqvist | Engineering | 128000 | 120250.0
Arjun Nair     | Engineering | 115000 | 120250.0
Tariq Aziz     | Engineering | 98000  | 120250.0
(4 rows)
```

That average is Engineering's, not the company's — the `WHERE` had already
removed everyone else before the window was computed.

## Aggregates and window-only functions

Any aggregate works as a window function:

```sql
SELECT
    name,
    salary,
    MIN(salary) OVER (PARTITION BY department) AS dept_min,
    MAX(salary) OVER (PARTITION BY department) AS dept_max,
    COUNT(*)    OVER (PARTITION BY department) AS dept_size
FROM employees
WHERE department IN ('Sales', 'Support')
ORDER BY department, salary DESC;
```

```output
name        | salary | dept_min | dept_max | dept_size
------------+--------+----------+----------+----------
Paul Mensah | 120000 | 92000    | 120000   | 3
Ines Costa  | 92000  | 92000    | 120000   | 3
Jon Alvarez | 92000  | 92000    | 120000   | 3
Nia Mwangi  | 67000  | 67000    | 67000    | 2
Leo Fischer | 67000  | 67000    | 67000    | 2
(5 rows)
```

And there are functions that **only** exist as window functions —
`ROW_NUMBER`, `RANK`, `LAG`, `LEAD` — because they have no meaning without an
ordering. Those are the next four pages.

## Why it works

An aggregate and a window function compute the same thing and differ in what
they do with the rows afterwards.

`GROUP BY` **partitions and collapses**: the rows of each group are replaced
by one summary row, which is why the individual values become unavailable.
A window function **partitions and keeps**: each row stays, and gains a
column computed over its partition. Nothing is lost, so the row can show both
its own value and its group's.

That is also why they sit so late in the pipeline. A window needs to know
which rows exist in order to compute across them, so every row-eliminating
clause must already have run — `FROM`, `WHERE`, `GROUP BY`, `HAVING`. By the
time a window function evaluates, the set of rows is final, and only
`SELECT`, `ORDER BY` and `LIMIT` remain.

Which in turn explains the two rules that trip people up. You cannot filter
on a window value in `WHERE`, because `WHERE` has already finished. And the
window sees the post-`WHERE` rows, so a filter silently changes every window
computation in the query — usually correctly, and always worth noticing.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Filtering a window value in `WHERE` | It does not exist yet | Wrap the query and filter outside |
| Expecting `OVER (ORDER BY ...)` to give a grand total | `ORDER BY` makes the frame cumulative | Omit it, or set the frame explicitly |
| Forgetting the window sees post-`WHERE` rows | The "company average" is of whatever survived | Decide what the denominator should be |
| A window where `GROUP BY` was wanted | n rows, then `DISTINCT` to fix it | Group |
| Assuming old versions have them | SQLite needs 3.25, MySQL 8 | Check the version |

## Practice

<details><summary>Show every product with its price, its category's average, and whether it is above that average.</summary>

```sql
SELECT
    name,
    category,
    price,
    ROUND(AVG(price) OVER (PARTITION BY category), 2) AS category_average,
    price > AVG(price) OVER (PARTITION BY category)   AS above_average
FROM products
ORDER BY category, price DESC;
```

```output
name            | category    | price | category_average | above_average
----------------+-------------+-------+------------------+--------------
Monitor 27in    | Displays    | 240.0 | 157.63           | 1
Monitor arm     | Displays    | 75.25 | 157.63           | 0
Standing desk   | Furniture   | 320.0 | 182.75           | 1
Desk lamp       | Furniture   | 45.5  | 182.75           | 0
Mechanical keys | Peripherals | 110.0 | 69.0             | 1
Mouse           | Peripherals | 28.0  | 69.0             | 0
(6 rows)
```

Six rows — every product kept — each carrying a fact about its category.
Note the comparison column: a window function can appear inside a larger
expression, because by the time it is evaluated it is simply a value.

</details>

:::keypoints
- A window function adds a value to **every row** instead of collapsing rows.
- `PARTITION BY` restarts the calculation per group; `ORDER BY` defines the frame.
- `ORDER BY` inside `OVER` makes it cumulative — that is how running totals work.
- Windows run after `WHERE` and `GROUP BY`, so they cannot be filtered in either.
- To filter on a window value, wrap the query in a CTE and filter outside.
:::
