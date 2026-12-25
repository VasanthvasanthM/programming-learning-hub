---
title: COUNT, SUM, AVG, MIN and MAX
description: The five aggregates, how each one treats nulls, why COUNT(*) and COUNT(column) differ, and the integer division that silently rounds an average.
kind: lesson
track: sql
block: C · Aggregation
order: 14
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: An aggregate collapses many rows into one value. All five ignore nulls except COUNT(*), which counts rows — so AVG divides by the number of non-null values, not by the number of rows.
faq:
  - question: What is the difference between COUNT(*) and COUNT(column)?
    answer: COUNT(*) counts rows. COUNT(column) counts rows where that column is not null. The gap between them is the number of nulls.
  - question: Why is my average an integer?
    answer: Because you divided two integers. Multiply by 1.0 or cast one side to a real before dividing.
  - question: What does SUM return for no rows?
    answer: Null, not zero. COUNT returns 0, every other aggregate returns null. Wrap SUM in COALESCE if you need a number.
  - question: Can I use an aggregate in WHERE?
    answer: No. WHERE runs before the rows are grouped, so there is nothing to aggregate yet. That is what HAVING is for.
---

```sql
SELECT
    COUNT(*)    AS employees,
    SUM(salary) AS payroll,
    AVG(salary) AS average,
    MIN(salary) AS lowest,
    MAX(salary) AS highest
FROM employees;
```

```output
employees | payroll | average  | lowest | highest
----------+---------+----------+--------+--------
10        | 1104000 | 110400.0 | 67000  | 185000
(1 row)
```

Ten rows in, one row out. That is what an aggregate does: it collapses a set
of values into a single value.

| Function | Returns | Nulls |
| --- | --- | --- |
| `COUNT(*)` | Rows, including all-null ones | Counts them |
| `COUNT(col)` | Rows where `col` is not null | **Skips** them |
| `COUNT(DISTINCT col)` | Different non-null values | Skips them |
| `SUM`, `AVG`, `MIN`, `MAX` | The obvious thing | **Skip** them |

| On an empty result | Returns |
| --- | --- |
| `COUNT(...)` | `0` |
| `SUM`, `AVG`, `MIN`, `MAX` | `NULL`, not `0` |

:::warning
`SUM(a) / COUNT(*)` on integer columns does **integer** division. Multiply by
`1.0` first.
:::

## COUNT has three forms

```sql
SELECT
    COUNT(*)                 AS rows,
    COUNT(country)           AS non_null_countries,
    COUNT(DISTINCT country)  AS distinct_countries
FROM customers;
```

```output
rows | non_null_countries | distinct_countries
-----+--------------------+-------------------
8    | 7                  | 7
(1 row)
```

- **`COUNT(*)`** counts rows. It never looks at a value, so nulls are
  irrelevant.
- **`COUNT(column)`** counts rows where that column **is not null**.
- **`COUNT(DISTINCT column)`** counts distinct non-null values.

The difference between the first two is a free null check:

```sql
SELECT
    COUNT(*) - COUNT(manager_id) AS employees_without_a_manager
FROM employees;
```

```output
employees_without_a_manager
---------------------------
1
(1 row)
```

`COUNT(1)` and `COUNT('x')` are identical to `COUNT(*)` — the argument is a
constant, never null, so every row counts. There is no performance difference
in any modern database; `COUNT(*)` is the idiomatic spelling.

## Every other aggregate skips nulls

```sql setup
CREATE TABLE readings (
    id    INTEGER PRIMARY KEY,
    probe TEXT    NOT NULL,
    value INTEGER
);
INSERT INTO readings (id, probe, value) VALUES
    (1, 'a',  10),
    (2, 'b',  20),
    (3, 'c',  NULL),
    (4, 'd',  30);
```

```sql
SELECT
    COUNT(*)     AS rows,
    COUNT(value) AS readings,
    SUM(value)   AS total,
    AVG(value)   AS average,
    MIN(value)   AS lowest,
    MAX(value)   AS highest
FROM readings;
```

```output
rows | readings | total | average | lowest | highest
-----+----------+-------+---------+--------+--------
4    | 3        | 60    | 20.0    | 10     | 30
(1 row)
```

Four rows, three readings. `SUM` added three numbers, and `AVG` divided by
**three**, not four.

That is almost always what you want — a missing reading is not a reading of
zero. But it means `AVG` and `SUM / COUNT(*)` are different questions:

```sql
SELECT
    AVG(value)                      AS avg_of_readings,
    SUM(value) * 1.0 / COUNT(*)     AS avg_per_row,
    AVG(COALESCE(value, 0))         AS avg_treating_missing_as_zero
FROM readings;
```

```output
avg_of_readings | avg_per_row | avg_treating_missing_as_zero
----------------+-------------+-----------------------------
20.0            | 15.0        | 15.0
(1 row)
```

Three numbers, three meanings. Decide which question you are asking before
you write the aggregate.

## The integer division trap

```sql
SELECT
    SUM(quantity)                      AS units,
    COUNT(*)                           AS lines,
    SUM(quantity) / COUNT(*)           AS integer_division,
    SUM(quantity) * 1.0 / COUNT(*)     AS real_division,
    ROUND(SUM(quantity) * 1.0 / COUNT(*), 2) AS rounded
FROM order_items;
```

```output
units | lines | integer_division | real_division     | rounded
------+-------+------------------+-------------------+--------
27    | 17    | 1                | 1.588235294117647 | 1.59
(1 row)
```

`SUM(quantity) / COUNT(*)` divided two integers and threw away the
remainder. The `* 1.0` forces real arithmetic.

This bites hardest in percentages, where integer division gives `0` for
everything below 100%:

```sql
SELECT
    SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END)       AS shipped,
    COUNT(*)                                                  AS total,
    SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) * 100 / COUNT(*)       AS int_pct,
    ROUND(SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS real_pct
FROM orders;
```

```output
shipped | total | int_pct | real_pct
--------+-------+---------+---------
8       | 12    | 66      | 66.7
(1 row)
```

SQLite, PostgreSQL, SQL Server and Oracle all do integer division on two
integers. MySQL is the exception and returns a decimal. Write the `.0` and
all five agree.

## Empty results

```sql
SELECT
    COUNT(*)   AS count_result,
    SUM(salary) AS sum_result,
    AVG(salary) AS avg_result,
    MAX(salary) AS max_result
FROM employees
WHERE department = 'Marketing';
```

```output
count_result | sum_result | avg_result | max_result
-------------+------------+------------+-----------
0            | NULL       | NULL       | NULL
(1 row)
```

One row came back, not zero — an aggregate with no `GROUP BY` always
produces exactly one row. But `COUNT` returned `0` while everything else
returned **null**.

That asymmetry causes real bugs:

```sql
SELECT
    SUM(salary)                  AS payroll,
    COALESCE(SUM(salary), 0)     AS payroll_safe,
    SUM(salary) + 1000           AS unguarded_arithmetic
FROM employees
WHERE department = 'Marketing';
```

```output
payroll | payroll_safe | unguarded_arithmetic
--------+--------------+---------------------
NULL    | 0            | NULL
(1 row)
```

`NULL + 1000` is null. A total that feeds into any further arithmetic should
be wrapped in `COALESCE(..., 0)`.

## MIN and MAX work on text and dates

```sql
SELECT
    MIN(name)       AS first_alphabetically,
    MAX(name)       AS last_alphabetically,
    MIN(hired_on)   AS earliest_hire,
    MAX(hired_on)   AS latest_hire
FROM employees;
```

```output
first_alphabetically | last_alphabetically | earliest_hire | latest_hire
---------------------+---------------------+---------------+------------
Arjun Nair           | Tariq Aziz          | 2019-01-07    | 2024-05-13
(1 row)
```

`MIN` and `MAX` use the same comparison rules as `ORDER BY`, so they work on
anything comparable. On ISO-formatted dates stored as text, `MAX(hired_on)`
is the most recent hire — another reason that format is worth insisting on.

## Aggregating an expression

```sql
SELECT
    COUNT(*)                            AS lines,
    SUM(quantity * unit_price)          AS revenue,
    ROUND(AVG(quantity * unit_price), 2) AS average_line,
    MAX(quantity * unit_price)          AS biggest_line
FROM order_items;
```

```output
lines | revenue | average_line | biggest_line
------+---------+--------------+-------------
17    | 3037.25 | 178.66       | 480.0
(1 row)
```

The argument to an aggregate is an expression, not just a column. That is
what makes conditional aggregates work, and it is why
`SUM(quantity * unit_price)` is correct while `SUM(quantity) * SUM(unit_price)`
is a different and meaningless number.

## An aggregate cannot go in WHERE

```sql
SELECT department, AVG(salary) AS average
FROM employees
WHERE AVG(salary) > 100000
GROUP BY department;
```

```output
Error: misuse of aggregate: AVG()
```

The error is the lesson: `WHERE` runs **before** rows are grouped, so there
is no group to average yet. The clause for conditions on an aggregate is
`HAVING`, two pages from here.

## Why it works

An aggregate is a fold: it starts with an accumulator, visits each row, and
produces one value at the end. That shape explains every behaviour on this
page.

Nulls are skipped because the fold simply does not visit them — `SUM` adds
the values it is given and a null is not a value. `COUNT(*)` is the one
exception because it never looks at a value at all; it increments once per
row, so there is nothing for a null to be absent from.

The empty-set results follow from what each fold starts with. `COUNT` starts
at zero and zero is the honest answer for no rows. `SUM` has no sensible
starting value: zero would claim a total of nothing is nothing, which is a
statement about data that does not exist. So the standard says null, meaning
"there is nothing here to total".

And an aggregate cannot appear in `WHERE` because the fold has not run yet.
`WHERE` decides which rows go **into** the aggregate; asking it to test the
aggregate's result is asking for the answer before the question.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Dividing two integers | The decimal part is discarded | Multiply by `1.0` first |
| Assuming `AVG` divides by the row count | It divides by the **non-null** count | Decide which you want |
| `SUM` without `COALESCE` feeding arithmetic | A null total propagates | `COALESCE(SUM(x), 0)` |
| An aggregate in `WHERE` | Not available there | `HAVING` |
| `SUM(a) * SUM(b)` where you meant `SUM(a * b)` | Both are valid SQL; only one answers your question | Read it twice |

## Practice

<details><summary>What is the total revenue, the number of distinct products sold, and the average line value?</summary>

```sql
SELECT
    ROUND(SUM(quantity * unit_price), 2)  AS revenue,
    COUNT(DISTINCT product_id)            AS products_sold,
    COUNT(*)                              AS lines,
    ROUND(AVG(quantity * unit_price), 2)  AS average_line
FROM order_items;
```

```output
revenue | products_sold | lines | average_line
--------+---------------+-------+-------------
3037.25 | 6             | 17    | 178.66
(1 row)
```

Note that this counts cancelled orders too. Restricting to shipped ones needs
a join to `orders`, which is the next block — and the fact that the total is
wrong for most business questions until you do is worth noticing now.

</details>

:::keypoints
- `COUNT(*)` counts rows; `COUNT(col)` counts non-null values — rarely the same number.
- Every aggregate except `COUNT(*)` skips nulls.
- On no rows, `COUNT` gives `0` but `SUM` and `AVG` give `NULL`.
- Integer columns divide as integers; multiply by `1.0` to get a decimal.
- An aggregate cannot appear in `WHERE`, because `WHERE` runs before grouping.
:::
