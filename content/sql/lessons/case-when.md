---
title: CASE WHEN — conditions inside a query
description: Branching per row, the two forms and why one cannot match nulls, and the conditional-aggregate trick that counts several things in one pass.
kind: lesson
track: sql
block: B · Filtering
order: 13
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: CASE is SQL's if-else. It is an expression, not a statement, so it can appear anywhere a value can — in SELECT, in ORDER BY, and inside an aggregate, which is how you count several conditions in a single pass.
faq:
  - question: What happens when nothing matches?
    answer: The result is null, unless you write an ELSE. A missing ELSE is the most common source of unexpected nulls from a CASE.
  - question: What is the difference between the two forms?
    answer: The simple form compares one expression against values with =, so it can never match a null. The searched form takes full conditions and can test IS NULL.
  - question: Can I use CASE in ORDER BY?
    answer: Yes, and it is the standard way to impose a custom order — putting 'pending' before 'shipped' before 'cancelled', for example.
  - question: Does CASE stop at the first match?
    answer: Yes. Conditions are evaluated in order and the first true one wins, so put the most specific condition first.
---

```sql
SELECT
    name,
    price,
    CASE
        WHEN price >= 200 THEN 'premium'
        WHEN price >= 100 THEN 'mid'
        ELSE 'budget'
    END AS tier
FROM products
ORDER BY price DESC;
```

```output
name            | price | tier
----------------+-------+--------
Standing desk   | 320.0 | premium
Monitor 27in    | 240.0 | premium
Mechanical keys | 110.0 | mid
Monitor arm     | 75.25 | budget
Desk lamp       | 45.5  | budget
Mouse           | 28.0  | budget
(6 rows)
```

`CASE` is an **expression**. It produces a value, so it belongs anywhere a
value belongs — not just in `SELECT`.

:::syntax
```sql
CASE WHEN condition THEN result      -- searched form: use this one
     ELSE fallback END

CASE column WHEN value THEN result   -- simple form: equality only
     ELSE fallback END
```
:::

| | Searched form | Simple form |
| --- | --- | --- |
| Compares with | Any condition | `=` only |
| Can match `NULL` | Yes, via `IS NULL` | **No** — `WHEN NULL` never matches |
| Use | Almost always | Short value maps |

:::warning
A missing `ELSE` means unmatched rows get `NULL`, and that null then spreads
through any arithmetic downstream.
:::

## Two forms

The **searched** form takes full conditions:

```sql
SELECT
    name,
    salary,
    CASE
        WHEN salary >= 140000 THEN 'band A'
        WHEN salary >= 100000 THEN 'band B'
        ELSE 'band C'
    END AS band
FROM employees
ORDER BY salary DESC
LIMIT 5;
```

```output
name           | salary | band
---------------+--------+-------
Dana Reed      | 185000 | band A
Mei Chen       | 140000 | band A
Sara Lindqvist | 128000 | band B
Paul Mensah    | 120000 | band B
Arjun Nair     | 115000 | band B
(5 rows)
```

The **simple** form compares one expression against values:

```sql
SELECT
    id,
    status,
    CASE status
        WHEN 'shipped'   THEN 'done'
        WHEN 'pending'   THEN 'waiting'
        WHEN 'cancelled' THEN 'void'
    END AS state
FROM orders
ORDER BY id
LIMIT 5;
```

```output
id  | status    | state
----+-----------+--------
101 | shipped   | done
102 | shipped   | done
103 | cancelled | void
104 | shipped   | done
105 | pending   | waiting
(5 rows)
```

The simple form is shorter and has one limitation that matters.

## The simple form cannot match nulls

```sql
SELECT
    name,
    country,
    CASE country
        WHEN NULL THEN 'missing'
        ELSE 'known'
    END AS simple_form,
    CASE
        WHEN country IS NULL THEN 'missing'
        ELSE 'known'
    END AS searched_form
FROM customers
WHERE id IN (5, 6)
ORDER BY id;
```

```output
name          | country | simple_form | searched_form
--------------+---------+-------------+--------------
Mia Johansson | Sweden  | known       | known
Tom Becker    | NULL    | known       | missing
(2 rows)
```

`CASE country WHEN NULL` expands to `country = NULL`, which is never true —
so Tom Becker is labelled `known`. The searched form uses `IS NULL` and gets
it right.

**Use the searched form whenever nulls are possible.** It is slightly longer
and it cannot be silently wrong.

## A missing ELSE produces nulls

```sql
SELECT
    id,
    status,
    CASE status WHEN 'shipped' THEN 'done' END AS no_else,
    CASE status WHEN 'shipped' THEN 'done' ELSE 'other' END AS with_else
FROM orders
ORDER BY id
LIMIT 4;
```

```output
id  | status    | no_else | with_else
----+-----------+---------+----------
101 | shipped   | done    | done
102 | shipped   | done    | done
103 | cancelled | NULL    | other
104 | shipped   | done    | done
(4 rows)
```

Without `ELSE`, anything that matches nothing becomes null — and that null
then propagates through any arithmetic or concatenation downstream. Write the
`ELSE` even when you believe every case is covered; the day a new status
appears, you get `'other'` instead of a silent null.

## Custom ordering

```sql
SELECT id, status
FROM orders
ORDER BY
    CASE status
        WHEN 'pending'   THEN 1
        WHEN 'shipped'   THEN 2
        WHEN 'cancelled' THEN 3
    END,
    id;
```

```output
id  | status
----+----------
105 | pending
108 | pending
101 | shipped
102 | shipped
104 | shipped
106 | shipped
107 | shipped
109 | shipped
110 | shipped
112 | shipped
103 | cancelled
111 | cancelled
(12 rows)
```

Alphabetically that would be cancelled, pending, shipped — which is not a
useful order for anyone looking at a list of orders. `CASE` in `ORDER BY` is
how you impose a business order on values that have no natural one.

## Conditional aggregates: the useful trick

This is the pattern worth taking away from the page.

```sql
SELECT
    COUNT(*)                                             AS total,
    SUM(CASE WHEN status = 'shipped'   THEN 1 ELSE 0 END) AS shipped,
    SUM(CASE WHEN status = 'pending'   THEN 1 ELSE 0 END) AS pending,
    SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
FROM orders;
```

```output
total | shipped | pending | cancelled
------+---------+---------+----------
12    | 8       | 2       | 2
(1 row)
```

One pass over the table, three counts. The alternative is three separate
queries, or a `GROUP BY` that returns the answers as rows rather than
columns.

It generalises to any aggregate:

```sql
SELECT
    c.name,
    COUNT(o.id)                                              AS orders,
    SUM(CASE WHEN o.status = 'shipped' THEN 1 ELSE 0 END)     AS shipped,
    SUM(CASE WHEN o.status = 'cancelled' THEN 1 ELSE 0 END)   AS cancelled
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY orders DESC, c.name;
```

```output
name          | orders | shipped | cancelled
--------------+--------+---------+----------
Ana Silva     | 3      | 3       | 0
Lin Wei       | 3      | 2       | 0
Ravi Kumar    | 2      | 1       | 1
Yuki Tanaka   | 2      | 1       | 1
Mia Johansson | 1      | 0       | 0
Sam Okafor    | 1      | 1       | 0
(6 rows)
```

`COUNT` with a `CASE` works too, and reads better once you know the rule that
`COUNT` ignores nulls:

```sql
SELECT
    COUNT(CASE WHEN status = 'shipped' THEN 1 END) AS shipped,
    COUNT(CASE WHEN status = 'pending' THEN 1 END) AS pending
FROM orders;
```

```output
shipped | pending
--------+--------
8       | 2
(1 row)
```

No `ELSE`, deliberately. Non-matching rows become null and `COUNT` skips
them — the one place where omitting `ELSE` is the point rather than a bug.

PostgreSQL and SQLite also accept the standard `FILTER` clause, which says
the same thing more clearly:

```sql
SELECT
    COUNT(*) FILTER (WHERE status = 'shipped') AS shipped,
    COUNT(*) FILTER (WHERE status = 'pending') AS pending
FROM orders;
```

```output
shipped | pending
--------+--------
8       | 2
(1 row)
```

## Pivoting rows into columns

```sql
SELECT
    p.category,
    SUM(CASE WHEN o.status = 'shipped'   THEN oi.quantity ELSE 0 END) AS shipped_units,
    SUM(CASE WHEN o.status = 'cancelled' THEN oi.quantity ELSE 0 END) AS cancelled_units
FROM order_items AS oi
JOIN orders   AS o ON o.id = oi.order_id
JOIN products AS p ON p.id = oi.product_id
GROUP BY p.category
ORDER BY p.category;
```

```output
category    | shipped_units | cancelled_units
------------+---------------+----------------
Displays    | 4             | 2
Furniture   | 7             | 1
Peripherals | 11            | 0
(3 rows)
```

Three categories as rows, two statuses as columns. This is a pivot, and
`CASE` inside an aggregate is how you write one in standard SQL — no special
syntax required.

## Why it works

`CASE` is an expression, and that single fact is why it turns up everywhere.

A statement does something; an expression *is* a value. Because `CASE`
evaluates to a value per row, it composes with everything that takes a value:
the select list, `ORDER BY`, `GROUP BY`, `WHERE`, and — most usefully — the
argument of an aggregate function.

That last one is what makes conditional aggregates work. `SUM` adds up
whatever expression you hand it. Hand it `CASE WHEN … THEN 1 ELSE 0 END` and
it is counting matches; hand it `CASE WHEN … THEN quantity ELSE 0 END` and it
is totalling a subset. The database makes one pass over the rows and
evaluates every such expression as it goes, which is why five conditional
aggregates cost roughly what one does, and five separate queries cost five
times as much.

Evaluation is short-circuit and ordered: the first `WHEN` whose condition is
true wins, and later ones are not evaluated. That is why overlapping
conditions are safe as long as the most specific comes first, and why
`WHEN price >= 100` placed before `WHEN price >= 200` would make the second
branch unreachable.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Omitting `ELSE` by accident | Unmatched rows become null, and the null spreads | Always write `ELSE` |
| The simple form with nulls | `CASE col WHEN NULL` never matches | The searched form plus `IS NULL` |
| Ordering the conditions wrong | The first true one wins, so a broad condition makes later ones dead code | Narrowest first |
| Mixing return types across branches | Some databases error; SQLite returns mixed types | One type per `CASE` |
| Repeating a long `CASE` in `SELECT` and `WHERE` | Two copies to keep in step | Compute it once in a CTE |

## Practice

<details><summary>Summarise each product category: how many products, how many cost 100 or more, and the share that are premium.</summary>

```sql
SELECT
    category,
    COUNT(*)                                           AS products,
    SUM(CASE WHEN price >= 100 THEN 1 ELSE 0 END)      AS premium,
    ROUND(
        100.0 * SUM(CASE WHEN price >= 100 THEN 1 ELSE 0 END) / COUNT(*),
        1
    )                                                  AS premium_pct
FROM products
GROUP BY category
ORDER BY category;
```

```output
category    | products | premium | premium_pct
------------+----------+---------+------------
Displays    | 2        | 1       | 50.0
Furniture   | 2        | 1       | 50.0
Peripherals | 2        | 1       | 50.0
(3 rows)
```

The `100.0` matters. Written as `100`, SQLite would do integer division on
some platforms and the percentage would come out as `0` or `100` with nothing
in between — a classic silently-wrong result.

</details>

:::keypoints
- The searched form (`CASE WHEN cond`) handles everything; the simple form is equality only.
- `CASE col WHEN NULL` never matches — nulls need `IS NULL` in the searched form.
- The first true branch wins, so order narrowest to broadest.
- Without `ELSE`, unmatched rows become null.
- `SUM(CASE WHEN ... THEN 1 ELSE 0 END)` is the conditional-count idiom worth memorising.
:::
