---
title: Window functions vs GROUP BY
description: Which to reach for, the four questions that decide it, how to combine both in one query, and the cost difference worth knowing.
kind: lesson
track: sql
block: F · Window functions
order: 39
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: Ask how many rows you want back. One per group is GROUP BY; one per input row is a window function. They partition identically and differ only in whether the original rows survive.
faq:
  - question: Can I use both in one query?
    answer: Yes, and it is common. GROUP BY runs first, then window functions operate on the grouped rows — which is how you get each group's share of the total.
  - question: Which is faster?
    answer: GROUP BY, when both would answer the question, because it produces fewer rows. A window function keeps every row and still has to sort or hash.
  - question: Can a window function replace GROUP BY entirely?
    answer: No. If you want one row per group, you still need GROUP BY, or SELECT DISTINCT over the window result, which is more work for the same answer.
  - question: Why can I not filter a window result in HAVING?
    answer: HAVING runs before window functions. Wrap the query in a CTE and filter outside, the same as with WHERE.
---

```text
How many rows do you want back?

    one per GROUP        ->  GROUP BY
    one per INPUT ROW    ->  window function
```

That question settles it almost every time. The rest of this page is the
cases where it does not.

**Choosing, in four questions**

| Question | Answer → |
| --- | --- |
| Do you want one row per group? | `GROUP BY` |
| Do you need the detail rows kept? | A window |
| Do you need a rank, a running total, or the previous row? | A window — **only** a window |
| Do you need to filter on the result? | `GROUP BY` + `HAVING`, or a window wrapped in a CTE |

:::note
They compose: `GROUP BY` first to reduce, then a window **over the groups**. But
`COUNT(*) OVER ()` after a `GROUP BY` counts **groups**, not rows.
:::

## The same split, two outcomes

```sql
SELECT department, COUNT(*) AS people, ROUND(AVG(salary)) AS average
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | people | average
------------+--------+---------
Engineering | 4      | 120250.0
Executive   | 1      | 185000.0
Sales       | 3      | 101333.0
Support     | 2      | 67000.0
(4 rows)
```

```sql
SELECT
    department,
    name,
    COUNT(*)           OVER (PARTITION BY department) AS people,
    ROUND(AVG(salary)  OVER (PARTITION BY department)) AS average
FROM employees
ORDER BY department, name;
```

```output
department  | name           | people | average
------------+----------------+--------+---------
Engineering | Arjun Nair     | 4      | 120250.0
Engineering | Mei Chen       | 4      | 120250.0
Engineering | Sara Lindqvist | 4      | 120250.0
Engineering | Tariq Aziz     | 4      | 120250.0
Executive   | Dana Reed      | 1      | 185000.0
Sales       | Ines Costa     | 3      | 101333.0
Sales       | Jon Alvarez    | 3      | 101333.0
Sales       | Paul Mensah    | 3      | 101333.0
Support     | Leo Fischer    | 2      | 67000.0
Support     | Nia Mwangi     | 2      | 67000.0
(10 rows)
```

Four rows against ten, and every number matches. The partitioning is
identical; only the survivors differ.

## What only a window can do

```sql
SELECT
    department,
    name,
    salary,
    ROUND(AVG(salary) OVER (PARTITION BY department))          AS dept_avg,
    ROUND(salary - AVG(salary) OVER (PARTITION BY department)) AS vs_dept,
    RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rank_in_dept
FROM employees
ORDER BY department, rank_in_dept;
```

```output
department  | name           | salary | dept_avg | vs_dept  | rank_in_dept
------------+----------------+--------+----------+----------+-------------
Engineering | Mei Chen       | 140000 | 120250.0 | 19750.0  | 1
Engineering | Sara Lindqvist | 128000 | 120250.0 | 7750.0   | 2
Engineering | Arjun Nair     | 115000 | 120250.0 | -5250.0  | 3
Engineering | Tariq Aziz     | 98000  | 120250.0 | -22250.0 | 4
Executive   | Dana Reed      | 185000 | 185000.0 | 0.0      | 1
Sales       | Paul Mensah    | 120000 | 101333.0 | 18667.0  | 1
Sales       | Ines Costa     | 92000  | 101333.0 | -9333.0  | 2
Sales       | Jon Alvarez    | 92000  | 101333.0 | -9333.0  | 2
Support     | Nia Mwangi     | 67000  | 67000.0  | 0.0      | 1
Support     | Leo Fischer    | 67000  | 67000.0  | 0.0      | 1
(10 rows)
```

Each row compared with its own group. `GROUP BY` cannot express this,
because after grouping the individual salaries no longer exist.

## What only GROUP BY can do

```sql
SELECT department, COUNT(*) AS people
FROM employees
GROUP BY department
HAVING COUNT(*) >= 3
ORDER BY people DESC;
```

```output
department  | people
------------+-------
Engineering | 4
Sales       | 3
(2 rows)
```

One row per group, filtered on the aggregate. The window version needs a
wrapper and then a `DISTINCT`:

```sql
SELECT DISTINCT department, people
FROM (
    SELECT department, COUNT(*) OVER (PARTITION BY department) AS people
    FROM employees
)
WHERE people >= 3
ORDER BY people DESC;
```

```output
department  | people
------------+-------
Engineering | 4
Sales       | 3
(2 rows)
```

Same answer, more machinery, and it computes the count for all ten rows
before throwing eight away. **If you want one row per group, group.**

## Using both together

This is where they stop being alternatives.

```sql
SELECT
    department,
    COUNT(*)                                   AS people,
    SUM(salary)                                AS payroll,
    SUM(SUM(salary)) OVER ()                   AS company_payroll,
    ROUND(100.0 * SUM(salary) / SUM(SUM(salary)) OVER (), 1) AS pct_of_payroll
FROM employees
GROUP BY department
ORDER BY payroll DESC;
```

```output
department  | people | payroll | company_payroll | pct_of_payroll
------------+--------+---------+-----------------+---------------
Engineering | 4      | 481000  | 1104000         | 43.6
Sales       | 3      | 304000  | 1104000         | 27.5
Executive   | 1      | 185000  | 1104000         | 16.8
Support     | 2      | 134000  | 1104000         | 12.1
(4 rows)
```

`SUM(SUM(salary)) OVER ()` reads oddly and is exactly right. The inner `SUM`
is the aggregate `GROUP BY` computes per department; the outer one is a
window over those four grouped rows.

Window functions run **after** `GROUP BY`, so their input is the grouped
output. That ordering is what makes "each group's share of the whole"
possible in a single query — without it you would need the total from a
separate subquery.

```sql
SELECT
    department,
    COUNT(*)                                                       AS people,
    SUM(salary)                                                    AS payroll,
    RANK() OVER (ORDER BY SUM(salary) DESC)                        AS payroll_rank,
    ROUND(AVG(SUM(salary)) OVER (), 0)                             AS average_dept_payroll
FROM employees
GROUP BY department
ORDER BY payroll_rank;
```

```output
department  | people | payroll | payroll_rank | average_dept_payroll
------------+--------+---------+--------------+---------------------
Engineering | 4      | 481000  | 1            | 276000.0
Sales       | 3      | 304000  | 2            | 276000.0
Executive   | 1      | 185000  | 3            | 276000.0
Support     | 2      | 134000  | 4            | 276000.0
(4 rows)
```

Ranking groups against each other, and comparing each group to the average
group. All of it operates on the four rows `GROUP BY` produced.

## The pipeline, with both

```text
FROM
WHERE          filters ROWS
GROUP BY       collapses rows into groups
HAVING         filters GROUPS
WINDOW         runs over whatever rows now exist
SELECT
ORDER BY
LIMIT
```

Three consequences worth holding on to:

```sql
SELECT department, COUNT(*) AS people
FROM employees
GROUP BY department
HAVING COUNT(*) OVER () > 1;
```

```output
Error: misuse of window function COUNT()
```

`HAVING` runs **before** window functions, so a window value is not available
there either — the same rule as `WHERE`, one clause later.

```sql
SELECT department, people
FROM (
    SELECT department, COUNT(*) AS people, COUNT(*) OVER () AS group_count
    FROM employees
    GROUP BY department
)
WHERE group_count > 1
ORDER BY department;
```

```output
department  | people
------------+-------
Engineering | 4
Executive   | 1
Sales       | 3
Support     | 2
(4 rows)
```

`COUNT(*) OVER ()` counted the **groups**, not the employees — four, because
by then four rows existed. That is the clearest demonstration that a window
sees post-grouping rows.

## Cost

```sql
EXPLAIN QUERY PLAN
SELECT department, COUNT(*) FROM employees GROUP BY department;
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------
6  | 0      | 0       | SCAN employees
8  | 0      | 0       | USE TEMP B-TREE FOR GROUP BY
(2 rows)
```

```sql
EXPLAIN QUERY PLAN
SELECT department, COUNT(*) OVER (PARTITION BY department) FROM employees;
```

```output
id | parent | notused | detail
---+--------+---------+-----------------------------
3  | 0      | 0       | CO-ROUTINE (subquery-2)
6  | 3      | 0       | SCAN employees
13 | 3      | 0       | USE TEMP B-TREE FOR ORDER BY
28 | 0      | 0       | SCAN (subquery-2)
(4 rows)
```

Both sort by `department`. The window version then carries all ten rows
through, where `GROUP BY` reduces to four as it goes.

On a million rows reduced to a hundred groups, that difference is large. On a
million rows where you need all million back, there is no alternative and the
cost is the price of the question.

## Choosing, in four questions

```text
1. Do I need every input row in the output?
       yes -> window
       no  -> GROUP BY

2. Am I comparing a row to its group?
       yes -> window (there is no other way)

3. Do I need to filter on the aggregate and return one row per group?
       yes -> GROUP BY + HAVING

4. Do I need both a per-group number AND its share of the whole?
       yes -> GROUP BY, then a window over the grouped rows
```

## Why it works

Both operations partition the rows the same way and compute the same
aggregates over each partition. The entire difference is **what the operator
returns**.

`GROUP BY` is a row-producing operator in the pipeline: it consumes n rows
and emits one per partition. Everything after it — `HAVING`, window
functions, `SELECT`, `ORDER BY` — sees only those emitted rows. That is
irreversible within the statement, which is why an ungrouped column becomes
unavailable and why a count after grouping counts groups.

A window function is not a pipeline stage at all. It is an **expression**
evaluated per row, like `+` or `COALESCE`, that happens to be allowed to look
at other rows. It changes no row counts because expressions never do.

That difference in kind, rather than degree, explains the whole decision
table. You cannot filter on a window in `WHERE` or `HAVING` because those
clauses run before the expression is evaluated. You can nest a window around
an aggregate because by then the aggregate's rows exist. And you cannot
replace `GROUP BY` with a window, because no expression can remove a row.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A window where `GROUP BY` was wanted | n rows, and you reach for `DISTINCT` | Group |
| `GROUP BY` where a window was wanted | The detail rows are gone, and you self-join to get them back | A window |
| Filtering a window value in `HAVING` | Not available yet | Wrap in a CTE and filter outside |
| Forgetting a window after `GROUP BY` sees groups | `COUNT(*) OVER ()` counts groups | Count before grouping |
| Assuming they cost the same | `GROUP BY` reduces the rows; a window does not | Expect a window to be heavier |

## Practice

<details><summary>For each product category, show the units sold, the category's share of all units, and its rank by volume.</summary>

```sql
SELECT
    p.category,
    SUM(oi.quantity)                                          AS units,
    SUM(SUM(oi.quantity)) OVER ()                             AS all_units,
    ROUND(100.0 * SUM(oi.quantity) / SUM(SUM(oi.quantity)) OVER (), 1) AS pct_of_all,
    RANK() OVER (ORDER BY SUM(oi.quantity) DESC)              AS volume_rank
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.category
ORDER BY volume_rank;
```

```output
category    | units | all_units | pct_of_all | volume_rank
------------+-------+-----------+------------+------------
Peripherals | 12    | 27        | 44.4       | 1
Furniture   | 8     | 27        | 29.6       | 2
Displays    | 7     | 27        | 25.9       | 3
(3 rows)
```

One `GROUP BY` and three windows over its output. The percentages sum to 100
and `all_units` matches `SELECT SUM(quantity) FROM order_items` — both worth
checking, because a window placed before the grouping rather than after would
give plausible numbers that do neither.

</details>

:::keypoints
- `GROUP BY` reduces rows; a window keeps them and adds a column.
- Ranks, running totals and "the previous row" are window-only.
- One row per group, and filtering on the aggregate, is `GROUP BY` territory.
- They compose — but after grouping, a window sees groups, not original rows.
- A window does not reduce the row count, so it is usually the costlier of the two.
:::
