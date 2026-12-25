---
title: PARTITION BY
description: Splitting a window into independent groups, how it differs from GROUP BY, partitioning on several columns, and what happens to nulls.
kind: lesson
track: sql
block: F · Window functions
order: 36
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: PARTITION BY divides the rows into groups and restarts the window function in each one. It is GROUP BY's partitioning without GROUP BY's collapsing — the rows all survive, each carrying a value computed over its own group.
faq:
  - question: Is PARTITION BY the same as GROUP BY?
    answer: They partition the same way. GROUP BY then collapses each partition to one row; PARTITION BY keeps every row and adds a column.
  - question: Can I partition by more than one column?
    answer: Yes, comma-separated, exactly like GROUP BY. One partition exists per distinct combination.
  - question: How are nulls treated?
    answer: All nulls form one partition together, the same as GROUP BY and the opposite of how = treats them.
  - question: Can different windows in one query partition differently?
    answer: Yes. Each OVER clause is independent, which is how one row can carry both a department total and a company total.
---

```sql
SELECT
    name,
    department,
    salary,
    COUNT(*)    OVER (PARTITION BY department) AS people_in_dept,
    SUM(salary) OVER (PARTITION BY department) AS dept_payroll
FROM employees
ORDER BY department, salary DESC;
```

```output
name           | department  | salary | people_in_dept | dept_payroll
---------------+-------------+--------+----------------+-------------
Mei Chen       | Engineering | 140000 | 4              | 481000
Sara Lindqvist | Engineering | 128000 | 4              | 481000
Arjun Nair     | Engineering | 115000 | 4              | 481000
Tariq Aziz     | Engineering | 98000  | 4              | 481000
Dana Reed      | Executive   | 185000 | 1              | 185000
Paul Mensah    | Sales       | 120000 | 3              | 304000
Ines Costa     | Sales       | 92000  | 3              | 304000
Jon Alvarez    | Sales       | 92000  | 3              | 304000
Nia Mwangi     | Support     | 67000  | 2              | 134000
Leo Fischer    | Support     | 67000  | 2              | 134000
(10 rows)
```

Ten rows, each carrying two facts about its own department. The window
function restarted for each distinct `department` value.

`PARTITION BY` restarts a window calculation for each group — and **never**
reduces the row count.

| | `GROUP BY country` | `PARTITION BY country` |
| --- | --- | --- |
| Rows out | One per country | One per **original row** |
| Detail kept | No | Yes |

| Detail | Behaviour |
| --- | --- |
| Nulls | Share **one** partition |
| No `PARTITION BY` | The whole result is one partition |
| Adding `ORDER BY` | Makes the frame **cumulative**, not a group total |

## Partitioning and grouping are the same split

```sql
SELECT department, COUNT(*) AS people, SUM(salary) AS payroll
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | people | payroll
------------+--------+--------
Engineering | 4      | 481000
Executive   | 1      | 185000
Sales       | 3      | 304000
Support     | 2      | 134000
(4 rows)
```

The numbers are identical to the previous query's — the same four groups,
computed the same way. The only difference is that `GROUP BY` returned four
rows and the window returned ten.

That is the whole relationship: **same partitioning, different survivors.**

## Several windows, several partitions

```sql
SELECT
    name,
    department,
    salary,
    ROUND(AVG(salary) OVER (PARTITION BY department)) AS dept_avg,
    ROUND(AVG(salary) OVER ())                        AS company_avg,
    ROUND(salary - AVG(salary) OVER (PARTITION BY department)) AS vs_dept,
    ROUND(salary - AVG(salary) OVER ())                        AS vs_company
FROM employees
ORDER BY department, salary DESC;
```

```output
name           | department  | salary | dept_avg | company_avg | vs_dept  | vs_company
---------------+-------------+--------+----------+-------------+----------+-----------
Mei Chen       | Engineering | 140000 | 120250.0 | 110400.0    | 19750.0  | 29600.0
Sara Lindqvist | Engineering | 128000 | 120250.0 | 110400.0    | 7750.0   | 17600.0
Arjun Nair     | Engineering | 115000 | 120250.0 | 110400.0    | -5250.0  | 4600.0
Tariq Aziz     | Engineering | 98000  | 120250.0 | 110400.0    | -22250.0 | -12400.0
Dana Reed      | Executive   | 185000 | 185000.0 | 110400.0    | 0.0      | 74600.0
Paul Mensah    | Sales       | 120000 | 101333.0 | 110400.0    | 18667.0  | 9600.0
Ines Costa     | Sales       | 92000  | 101333.0 | 110400.0    | -9333.0  | -18400.0
Jon Alvarez    | Sales       | 92000  | 101333.0 | 110400.0    | -9333.0  | -18400.0
Nia Mwangi     | Support     | 67000  | 67000.0  | 110400.0    | 0.0      | -43400.0
Leo Fischer    | Support     | 67000  | 67000.0  | 110400.0    | 0.0      | -43400.0
(10 rows)
```

Four windows in one query, two of them partitioned and two not. Each `OVER`
clause is independent, so a single row can be compared against its department
**and** against everyone at once.

`GROUP BY` cannot do this at all — it has one grouping per query.

## Partitioning on several columns

```sql
SELECT
    o.status,
    p.category,
    oi.quantity,
    SUM(oi.quantity) OVER (PARTITION BY o.status)             AS per_status,
    SUM(oi.quantity) OVER (PARTITION BY p.category)           AS per_category,
    SUM(oi.quantity) OVER (PARTITION BY o.status, p.category) AS per_combination
FROM order_items AS oi
JOIN orders      AS o ON o.id = oi.order_id
JOIN products    AS p ON p.id = oi.product_id
WHERE o.status <> 'shipped'
ORDER BY o.status, p.category, oi.quantity;
```

```output
status    | category    | quantity | per_status | per_category | per_combination
----------+-------------+----------+------------+--------------+----------------
cancelled | Displays    | 2        | 3          | 3            | 2
cancelled | Furniture   | 1        | 3          | 1            | 1
pending   | Displays    | 1        | 2          | 3            | 1
pending   | Peripherals | 1        | 2          | 1            | 1
(4 rows)
```

Three different partitionings of the same rows, side by side. The third
creates one partition per **combination** that occurs, exactly as a two-column
`GROUP BY` would.

## Nulls form one partition

```sql
SELECT
    name,
    COALESCE(country, '(none)') AS country,
    COUNT(*) OVER (PARTITION BY country) AS customers_in_country
FROM customers
ORDER BY (country IS NULL), country, name;
```

```output
name          | country   | customers_in_country
--------------+-----------+---------------------
Omar Haddad   | Egypt     | 1
Ravi Kumar    | India     | 1
Yuki Tanaka   | Japan     | 1
Sam Okafor    | Nigeria   | 1
Ana Silva     | Portugal  | 1
Lin Wei       | Singapore | 1
Mia Johansson | Sweden    | 1
Tom Becker    | (none)    | 1
(8 rows)
```

Tom Becker's null country is its own partition of one. With two null rows
they would share a partition — `PARTITION BY` groups nulls together, the same
as `GROUP BY` and `DISTINCT`, and unlike `=`.

## Partition plus order

```sql
SELECT
    department,
    name,
    salary,
    ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rank_in_dept,
    SUM(salary)  OVER (PARTITION BY department ORDER BY salary DESC, id) AS running_in_dept,
    SUM(salary)  OVER (PARTITION BY department)                          AS dept_total
FROM employees
ORDER BY department, rank_in_dept;
```

```output
department  | name           | salary | rank_in_dept | running_in_dept | dept_total
------------+----------------+--------+--------------+-----------------+-----------
Engineering | Mei Chen       | 140000 | 1            | 140000          | 481000
Engineering | Sara Lindqvist | 128000 | 2            | 268000          | 481000
Engineering | Arjun Nair     | 115000 | 3            | 383000          | 481000
Engineering | Tariq Aziz     | 98000  | 4            | 481000          | 481000
Executive   | Dana Reed      | 185000 | 1            | 185000          | 185000
Sales       | Paul Mensah    | 120000 | 1            | 120000          | 304000
Sales       | Ines Costa     | 92000  | 2            | 212000          | 304000
Sales       | Jon Alvarez    | 92000  | 3            | 304000          | 304000
Support     | Nia Mwangi     | 67000  | 1            | 67000           | 134000
Support     | Leo Fischer    | 67000  | 2            | 134000          | 134000
(10 rows)
```

Both clauses together. `PARTITION BY` decides **which** rows are in the
window; `ORDER BY` decides their order and, by default, makes the frame
cumulative.

Look at Engineering: `running_in_dept` climbs 140000, 268000, 383000, 481000
and the last value equals `dept_total`. The running total restarts at the
next department — the partition boundary resets everything.

## A practical use: share of group

```sql
SELECT
    p.category,
    p.name,
    SUM(oi.quantity) AS units,
    ROUND(
        100.0 * SUM(oi.quantity)
        / SUM(SUM(oi.quantity)) OVER (PARTITION BY p.category),
        1
    ) AS pct_of_category
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
GROUP BY p.id, p.category, p.name
ORDER BY p.category, units DESC;
```

```output
category    | name            | units | pct_of_category
------------+-----------------+-------+----------------
Displays    | Monitor 27in    | 4     | 57.1
Displays    | Monitor arm     | 3     | 42.9
Furniture   | Desk lamp       | 5     | 62.5
Furniture   | Standing desk   | 3     | 37.5
Peripherals | Mouse           | 8     | 66.7
Peripherals | Mechanical keys | 4     | 33.3
(6 rows)
```

`SUM(SUM(...)) OVER (...)` looks wrong and is correct. The inner `SUM` is the
aggregate that `GROUP BY` computes per product; the outer `SUM` is a window
over those **already-aggregated** rows, partitioned by category.

Window functions run after `GROUP BY`, so a window can take an aggregate as
its argument. Each category's percentages add to 100.

## Why it works

`PARTITION BY` and `GROUP BY` use the same mechanism — split the rows into
disjoint sets by the value of some expressions — and differ in what happens
next.

`GROUP BY` is part of the row-producing pipeline: it replaces each partition
with a single row, and everything downstream sees only those rows. That is
irreversible within the query, which is why an ungrouped column becomes
unavailable.

`PARTITION BY` is part of a **function's definition**, not the pipeline. It
tells one window function which rows to look at, and has no effect on how
many rows the query returns. Because it belongs to the function rather than
the query, each window gets its own, and they can disagree freely.

That also explains why a window can contain an aggregate. By the time window
functions evaluate, `GROUP BY` has already produced its rows; the window then
partitions **those** rows. `SUM(SUM(x)) OVER (PARTITION BY c)` is not nested
aggregation — it is an aggregate computed by `GROUP BY`, then summed again
across a window of the grouped output.

The null rule comes from the same place as `GROUP BY`'s: partitioning asks
"same bucket?", not "equal?", so all the unknowns go together.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Expecting `PARTITION BY` to reduce rows | It never does | `GROUP BY` if you want one row per group |
| `GROUP BY` when every row was needed | The detail is gone | Partition instead |
| Forgetting `ORDER BY` makes the frame cumulative | A partitioned `SUM` with an ordering is a **running** total | Omit `ORDER BY` for a group total |
| Assuming nulls split into separate partitions | They share one | Expected — but worth knowing |
| Partitioning by a column already filtered to one value | Harmless, and a sign the window is not doing what you think | Re-read the query |

## Practice

<details><summary>For each order line, show its share of its own order's total value.</summary>

```sql
SELECT
    oi.order_id,
    p.name                                             AS product,
    ROUND(oi.quantity * oi.unit_price, 2)              AS line_total,
    ROUND(SUM(oi.quantity * oi.unit_price) OVER (PARTITION BY oi.order_id), 2) AS order_total,
    ROUND(
        100.0 * (oi.quantity * oi.unit_price)
        / SUM(oi.quantity * oi.unit_price) OVER (PARTITION BY oi.order_id),
        1
    )                                                  AS pct_of_order
FROM order_items AS oi
JOIN products    AS p ON p.id = oi.product_id
WHERE oi.order_id IN (101, 104, 109)
ORDER BY oi.order_id, pct_of_order DESC;
```

```output
order_id | product         | line_total | order_total | pct_of_order
---------+-----------------+------------+-------------+-------------
101      | Standing desk   | 320.0      | 411.0       | 77.9
101      | Desk lamp       | 91.0       | 411.0       | 22.1
104      | Mechanical keys | 110.0      | 166.0       | 66.3
104      | Mouse           | 56.0       | 166.0       | 33.7
109      | Monitor 27in    | 240.0      | 315.25      | 76.1
109      | Monitor arm     | 75.25      | 315.25      | 23.9
(6 rows)
```

Every line keeps its own row and gains its order's total. Doing this with
`GROUP BY` would need a second query for the totals and a join back —
which is exactly the correlated-subquery shape window functions replaced.

</details>

:::keypoints
- `PARTITION BY` groups the **calculation** while keeping every row.
- It is the window equivalent of `GROUP BY`, without the collapse.
- All nulls form a single partition.
- With no `PARTITION BY`, the whole result set is one partition.
- Adding `ORDER BY` turns a partition total into a running total.
:::
