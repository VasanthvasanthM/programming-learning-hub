---
title: Comparison operators
description: Equality, inequality and ranges, how text and numbers compare differently, and the type coercion that makes a wrong answer look like a right one.
kind: lesson
track: sql
block: B · Filtering
order: 8
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: SQL compares with = <> < <= > and >=, and the result is true, false or unknown. What a comparison means depends on the types involved, and a number compared with text is where silently wrong answers come from.
faq:
  - question: Is it <> or !=?
    answer: Both work in every popular database and mean the same thing. <> is the standard spelling; != is more familiar to programmers. Pick one per codebase.
  - question: Why is '10' < '9' true?
    answer: Because they are text, and text compares character by character. '1' comes before '9', so the comparison stops there. Store numbers as numbers.
  - question: Can I compare dates with < and >?
    answer: Yes, if they are a real date type or text in YYYY-MM-DD. That format sorts correctly as text, which is exactly why it is worth using.
  - question: What does a comparison with NULL return?
    answer: Unknown, which WHERE treats as a failure. That is true for = and for <>, so a null row fails both.
---

```sql
SELECT name, salary FROM employees WHERE salary > 120000 ORDER BY salary DESC;
```

```output
name           | salary
---------------+-------
Dana Reed      | 185000
Mei Chen       | 140000
Sara Lindqvist | 128000
(3 rows)
```

Six operators, one rule: each produces true, false or **unknown**, and
`WHERE` keeps only true.

| Operator | Means |
| --- | --- |
| `=` | Equal |
| `<>` (or `!=`) | Not equal — **excludes nulls** |
| `<` `<=` `>` `>=` | Ordering |

:::warning
Comparison follows the **column's type**. Numbers stored as text compare as
text, so `'100' < '20'` is true. No careful querying works around a wrong
column type.
:::

:::note
Chained comparisons do not work. `a < b < c` parses as `(a < b) < c` and means
something else entirely.
:::

## The six

```sql
SELECT
    name,
    salary,
    salary =  92000 AS eq,
    salary <> 92000 AS ne,
    salary >  92000 AS gt,
    salary >= 92000 AS ge
FROM employees
WHERE department = 'Sales'
ORDER BY id;
```

```output
name        | salary | eq | ne | gt | ge
------------+--------+----+----+----+---
Paul Mensah | 120000 | 0  | 1  | 1  | 1
Ines Costa  | 92000  | 1  | 0  | 0  | 1
Jon Alvarez | 92000  | 1  | 0  | 0  | 1
(3 rows)
```

SQLite shows booleans as `1` and `0`. PostgreSQL shows `t` and `f`; MySQL
shows `1` and `0`. The underlying three-valued logic is the same.

## Text compares character by character

```sql
SELECT
    'apple' < 'banana'  AS a_before_b,
    'Zebra' < 'apple'   AS capital_first,
    '10'    < '9'       AS ten_before_nine,
    10      < 9         AS numeric_ten_before_nine;
```

```output
a_before_b | capital_first | ten_before_nine | numeric_ten_before_nine
-----------+---------------+-----------------+------------------------
1          | 1             | 1               | 0
(1 row)
```

The third and fourth rows are the point. As **text**, `'10' < '9'` is true,
because comparison stops at the first differing character and `'1'` sorts
before `'9'`. As **numbers**, it is false.

That difference is invisible in a query. It shows up as a report with the
wrong rows in it.

```sql
SELECT value, typeof(value) AS kind
FROM (SELECT '100' AS value UNION ALL SELECT '9' UNION ALL SELECT '25')
WHERE value > '20'
ORDER BY value;
```

```output
value | kind
------+-----
25    | text
9     | text
(2 rows)
```

`'100'` is missing, because as text it is less than `'20'`. Store numbers in
a numeric column and this cannot happen.

## SQLite's type affinity is unusually forgiving

```sql
SELECT
    '10' + 0        AS text_plus_zero,
    '10' = 10       AS text_equals_number,
    CAST('10' AS INTEGER) = 10 AS cast_equals,
    typeof('10')    AS text_type,
    typeof('10' + 0) AS after_arithmetic;
```

```output
text_plus_zero | text_equals_number | cast_equals | text_type | after_arithmetic
---------------+--------------------+-------------+-----------+-----------------
10             | 0                  | 1           | text      | integer
(1 row)
```

Read the second row carefully. `'10' = 10` is **false** in SQLite: comparison
does not convert, even though arithmetic does. PostgreSQL raises an error for
that comparison. MySQL returns true, because it converts.

Three databases, three behaviours, for the same expression. Cast explicitly
and all three agree.

## Dates

```sql
SELECT name, hired_on
FROM employees
WHERE hired_on >= '2022-01-01' AND hired_on < '2023-01-01'
ORDER BY hired_on;
```

```output
name           | hired_on
---------------+-----------
Jon Alvarez    | 2022-02-14
Sara Lindqvist | 2022-04-25
(2 rows)
```

`YYYY-MM-DD` sorts correctly as text, which is why ISO 8601 is the format
worth storing dates in even when the column is text.

Write the same day slash-separated and day-first, as much of the world does,
and two things break at once: it no longer sorts (the day leads, so every
fifth of the month groups together regardless of year) and it is ambiguous
with the month-first convention the rest of the world uses. ISO 8601 has
neither problem, which is why it is worth insisting on at the point data
enters the system.

Note the **half-open range**: `>= start AND < next_start`. Writing
`<= '2022-12-31'` looks equivalent and silently drops anything timestamped
later that day.

## Comparing columns to each other

```sql
SELECT
    oi.order_id,
    p.name,
    oi.unit_price,
    p.price AS current_price
FROM order_items AS oi
JOIN products AS p ON p.id = oi.product_id
WHERE oi.unit_price <> p.price
ORDER BY oi.order_id;
```

```output
order_id | name | unit_price | current_price
---------+------+------------+--------------
(0 rows)
```

No rows, which is itself the answer: nothing in this dataset was ever sold at
a price different from the catalogue. A result of zero rows is a finding, not
a failure — and the query would catch a repricing the day one happened.

## Chained comparisons do not work

```sql
SELECT 1 < 2 AS first, (1 < 2) < 3 AS chained;
```

```output
first | chained
------+--------
1     | 1
(1 row)
```

`1 < 2 < 3` does not mean what it means in mathematics or in Python. SQL
evaluates left to right: `1 < 2` gives `1`, then `1 < 3` gives `1`. It
happens to be true here and is true for the wrong reason.

Write it as two conditions, or use `BETWEEN`:

```sql
SELECT name, salary FROM employees WHERE salary > 90000 AND salary < 120000 ORDER BY salary;
```

```output
name        | salary
------------+-------
Ines Costa  | 92000
Jon Alvarez | 92000
Tariq Aziz  | 98000
Arjun Nair  | 115000
(4 rows)
```

## Why it works

Every comparison in SQL returns one of **three** values, not two: true, false
or unknown. That is the single idea the rest of this block depends on.

Unknown exists because null means "no value recorded", and no honest
comparison can be made against a value nobody knows. Asking whether an
unknown salary is greater than 90,000 has no answer, so SQL refuses to invent
one. `WHERE` then keeps only rows where the condition is definitely true,
which is why a null row fails `=` and `<>` alike.

The type rules exist for a different reason: a comparison has to decide which
*kind* of comparison it is performing. Two numbers compare numerically, two
strings compare by collation, and a number against a string has no obvious
right answer — so the standard says it is an error, PostgreSQL agrees, MySQL
converts, and SQLite declines to convert. Nothing makes those three agree
except writing the cast yourself.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Numbers stored as text | `'100' < '20'` is true | Fix the column type |
| Chaining comparisons | `a < b < c` parses and means something else | `a < b AND b < c` |
| Closing a date range with `<=` | Misses part of the last day | `>= start AND < next_start` |
| Assuming cross-type comparison is portable | It is not | `CAST` both sides |
| Expecting `<>` to include nulls | It does not | `OR col IS NULL` |

## Practice

<details><summary>Which order lines are worth more than 200 in total, and what is the line total?</summary>

```sql
SELECT
    order_id,
    product_id,
    quantity,
    unit_price,
    quantity * unit_price AS line_total
FROM order_items
WHERE quantity * unit_price > 200
ORDER BY line_total DESC;
```

```output
order_id | product_id | quantity | unit_price | line_total
---------+------------+----------+------------+-----------
103      | 5          | 2        | 240.0      | 480.0
101      | 1          | 1        | 320.0      | 320.0
106      | 1          | 1        | 320.0      | 320.0
111      | 1          | 1        | 320.0      | 320.0
105      | 5          | 1        | 240.0      | 240.0
109      | 5          | 1        | 240.0      | 240.0
112      | 3          | 2        | 110.0      | 220.0
(7 rows)
```

The expression is repeated in `WHERE` rather than using the alias, because
that is the portable form — `WHERE line_total > 200` happens to work in
SQLite and fails on PostgreSQL, MySQL and SQL Server.

</details>

:::keypoints
- Comparison semantics come from the column's declared type, not from the literal.
- Numbers kept as text sort and compare as text — the fix is the schema.
- SQL has no chained comparison; write `a < b AND b < c`.
- Half-open ranges (`>= start AND < next_start`) are the safe way to bound dates.
- `<>` silently drops rows where the column is null.
:::
