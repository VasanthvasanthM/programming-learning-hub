---
title: Customers with no orders
description: The anti-join, four ways to write it, and the NOT IN trap that returns zero rows the moment a NULL appears in the subquery.
kind: lesson
track: sql
block: J · Interview queries
order: 71
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Use NOT EXISTS, or a LEFT JOIN with IS NULL on the right side. Avoid NOT IN unless the subquery column is NOT NULL — a single NULL there makes the whole condition unknown and returns nothing.
faq:
  - question: Why does NOT IN return no rows at all?
    answer: Because comparing against NULL is unknown rather than false. If the subquery yields a NULL, every row's NOT IN evaluates to unknown and nothing is kept.
  - question: Is NOT EXISTS or LEFT JOIN faster?
    answer: Usually identical — most planners compile both to the same anti-join. Write whichever reads better and check the plan if it matters.
  - question: Does EXCEPT work for this?
    answer: Yes when you only need the key column, and it deduplicates. It cannot bring along the customer's other columns without a join back.
  - question: What about customers whose only orders are cancelled?
    answer: A different question. Put the status test inside the NOT EXISTS so it means "no non-cancelled order", not "no order, and separately not cancelled".
---

The anti-join question. It is asked because three of the four natural answers
are correct and the fourth fails silently.

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT c.id, c.name,
       (SELECT COUNT(*) FROM orders AS o WHERE o.customer_id = c.id) AS orders
FROM customers AS c
ORDER BY c.id;
```

```output
id | name          | orders
---+---------------+-------
1  | Ana Silva     | 3
2  | Ravi Kumar    | 2
3  | Lin Wei       | 3
4  | Sam Okafor    | 1
5  | Mia Johansson | 1
6  | Tom Becker    | 0
7  | Yuki Tanaka   | 2
8  | Omar Haddad   | 0
(8 rows)
```

Two customers have never ordered. That is the answer every version below
should produce.

:::syntax
```sql
SELECT * FROM customers c
WHERE NOT EXISTS (
    SELECT 1 FROM orders o WHERE o.customer_id = c.id
);
```
:::

| Approach | Safe with nulls | Note |
| --- | --- | --- |
| `NOT EXISTS` | **Yes** | The default choice |
| `LEFT JOIN ... WHERE o.id IS NULL` | Yes, if you test the **primary key** | Needs `DISTINCT` if the right side can match many times |
| `NOT IN (SELECT ...)` | **No** | One null and it returns nothing, always |

:::warning
With a `LEFT JOIN`, the filter goes in `WHERE`. Put it in `ON` and the outer
join keeps everything, so the filter does nothing.
:::

## Solution 1: NOT EXISTS

```sql
SELECT c.id, c.name
FROM customers AS c
WHERE NOT EXISTS (SELECT 1 FROM orders AS o WHERE o.customer_id = c.id)
ORDER BY c.id;
```

```output
id | name
---+------------
6  | Tom Becker
8  | Omar Haddad
(2 rows)
```

The clearest statement of the requirement: keep the customer when no matching
order exists. **This is the answer to give first** — it is null-safe, it reads
as the English sentence, and every engine optimises it well.

`SELECT 1` inside `EXISTS` is conventional; `SELECT *` compiles identically,
because `EXISTS` never reads a column.

## Solution 2: LEFT JOIN with IS NULL

```sql
SELECT c.id, c.name
FROM customers  AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE o.id IS NULL
ORDER BY c.id;
```

```output
id | name
---+------------
6  | Tom Becker
8  | Omar Haddad
(2 rows)
```

The `LEFT JOIN` keeps every customer and fills the order columns with `NULL`
where there is no match; `WHERE o.id IS NULL` then keeps exactly those rows.

Two details that matter:

```text
test a NOT NULL column of the right table — o.id, the primary key.
Testing a nullable column cannot distinguish "no match" from "matched a
row whose value is NULL".

the condition must be in WHERE, not in ON. In ON it becomes part of the
join and every customer comes back.
```

```sql
SELECT COUNT(*) AS rows_when_condition_is_in_on
FROM customers  AS c
LEFT JOIN orders AS o ON o.customer_id = c.id AND o.id IS NULL;
```

```output
rows_when_condition_is_in_on
----------------------------
8
(1 row)
```

Eight rows — every customer — because a `LEFT JOIN` preserves the left side
regardless of what the `ON` clause says. Moving a filter from `WHERE` to `ON`
turns it from "keep these rows" into "match on this", and on an outer join
those are very different.

## Solution 3: EXCEPT

```sql
SELECT id FROM customers
EXCEPT
SELECT customer_id FROM orders;
```

```output
id
--
6
8
(2 rows)
```

Set difference, and the most direct expression of the idea. It is null-safe
and deduplicates automatically.

Its limit is that it returns only the columns being compared — to get the
name you have to join back:

```sql
SELECT c.id, c.name
FROM customers AS c
WHERE c.id IN (SELECT id FROM customers EXCEPT SELECT customer_id FROM orders)
ORDER BY c.id;
```

```output
id | name
---+------------
6  | Tom Becker
8  | Omar Haddad
(2 rows)
```

Correct, and more machinery than `NOT EXISTS` for the same answer. `EXCEPT` is
the right tool when the question really is about sets of keys — comparing two
tables for differences, for instance.

## Solution 4: NOT IN, and the trap

```sql
SELECT c.id, c.name
FROM customers AS c
WHERE c.id NOT IN (SELECT customer_id FROM orders)
ORDER BY c.id;
```

```output
id | name
---+------------
6  | Tom Becker
8  | Omar Haddad
(2 rows)
```

Correct — because `orders.customer_id` is `NOT NULL`. Remove that guarantee
and the query collapses:

```sql
WITH orders_with_a_null(customer_id) AS (
    VALUES (1), (2), (3), (NULL)
)
SELECT c.id, c.name
FROM customers AS c
WHERE c.id NOT IN (SELECT customer_id FROM orders_with_a_null)
ORDER BY c.id;
```

```output
id | name
---+-----
(0 rows)
```

**Zero rows.** Not "the wrong rows" — none at all, with no error and no
warning.

The reason is three-valued logic. `x NOT IN (1, 2, 3, NULL)` expands to:

```text
x <> 1 AND x <> 2 AND x <> 3 AND x <> NULL

That last term is UNKNOWN for every x — even x = 7, because SQL cannot
say whether 7 differs from an unknown value. And:

    TRUE AND UNKNOWN  =  UNKNOWN

so the whole condition is never TRUE, and WHERE keeps only TRUE.
```

`NOT EXISTS` is immune because it asks whether a row exists, which is a
question with a yes-or-no answer regardless of what the row contains:

```sql
WITH orders_with_a_null(customer_id) AS (
    VALUES (1), (2), (3), (NULL)
)
SELECT c.id, c.name
FROM customers AS c
WHERE NOT EXISTS (
    SELECT 1 FROM orders_with_a_null AS o WHERE o.customer_id = c.id
)
ORDER BY c.id;
```

```output
id | name
---+--------------
4  | Sam Okafor
5  | Mia Johansson
6  | Tom Becker
7  | Yuki Tanaka
8  | Omar Haddad
(5 rows)
```

Five customers, correctly. Same data, same intent, and only one of the two
forms survives a nullable column.

```text
             null-safe   brings other columns   deduplicates
NOT EXISTS      yes            yes                  n/a
LEFT JOIN       yes            yes                  no (needs DISTINCT)
EXCEPT          yes            no                   yes
NOT IN          NO             yes                  n/a
```

## The variant that is actually asked

"Customers with no *completed* orders" is the follow-up, and it is where
people put the condition in the wrong place.

```sql
SELECT c.id, c.name
FROM customers AS c
WHERE NOT EXISTS (
    SELECT 1 FROM orders AS o
    WHERE o.customer_id = c.id AND o.status = 'shipped'
)
ORDER BY c.id;
```

```output
id | name
---+--------------
5  | Mia Johansson
6  | Tom Becker
8  | Omar Haddad
(3 rows)
```

Three customers have no shipped order: the two with no orders at all, plus
Mia Johansson, whose single order is still pending. The status test belongs
**inside** the `NOT EXISTS`, where it narrows what counts as a match.

Put it outside and the meaning changes completely:

```sql
SELECT DISTINCT c.id, c.name
FROM customers   AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE o.id IS NULL OR o.status <> 'shipped'
ORDER BY c.id;
```

```output
id | name
---+--------------
2  | Ravi Kumar
3  | Lin Wei
5  | Mia Johansson
6  | Tom Becker
7  | Yuki Tanaka
8  | Omar Haddad
(6 rows)
```

Six customers, which answers a different question: "customers who have at
least one non-shipped order, or none at all". Ravi Kumar appears despite having a
shipped order, because he also has one that is not — and Ana Silva, whose
orders are all shipped, is correctly absent.

**"No matching row" and "some non-matching row" are different predicates**,
and the `LEFT JOIN` form makes it easy to write the second while meaning the
first.

## Why it works

An anti-join asks for rows on the left with **no** partner on the right, and
SQL has no `ANTI JOIN` keyword — so every solution encodes it in some other
construct.

`NOT EXISTS` encodes it as a per-row existence test, which is exactly what an
anti-join is. That is why it is both the clearest to read and the easiest for
a planner to recognise: there is nothing to infer.

`LEFT JOIN … IS NULL` encodes it as "do the join, then find the rows the join
failed on". It works because an outer join leaves a trace of its failures —
all-`NULL` columns — and that trace is testable. The requirement to test a
`NOT NULL` column follows immediately: on a nullable column the trace is
indistinguishable from real data.

`NOT IN` is the one that differs in kind, and its failure is not a quirk. It
is a value comparison, and SQL's comparison logic has three outcomes rather
than two. Against an unknown value, "is it different?" is honestly
unanswerable — and `AND` propagates that unanswerability through the whole
condition. `WHERE` keeps only rows that are definitely true, so unanswerable
means excluded.

That is worth holding on to beyond this question: **`NOT IN` over a nullable
column is one of the few SQL constructs that is silently, totally wrong rather
than noisily broken.** It returns a well-formed empty result, which looks
exactly like a correct answer to "find the exceptions" when there happen to be
none.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `NOT IN` over a nullable column | Zero rows, always, with no error | `NOT EXISTS` |
| Testing a nullable column for `IS NULL` after a `LEFT JOIN` | Cannot tell "no match" from "matched a NULL" | Test the **primary key** |
| The filter in `ON` instead of `WHERE` | The outer join keeps everything and the filter does nothing | `WHERE` |
| Forgetting `DISTINCT` on the `LEFT JOIN` form | Duplicates when the right table matches several times | `DISTINCT`, or `NOT EXISTS` |
| A status test outside the `NOT EXISTS` | Turns "no shipped order" into "some unshipped order" | Put it **inside** the subquery |
| `COUNT(*) = 0` in `HAVING` after an inner join | The inner join already removed those customers | A `LEFT JOIN`, or `NOT EXISTS` |

## Practice

<details><summary>List every customer with no shipped order, showing what they do have, and prove the NOT IN version agrees only because of a NOT NULL column.</summary>

```sql
SELECT c.id, c.name,
       COUNT(o.id)                                          AS total_orders,
       COALESCE(SUM(o.status = 'shipped'), 0)               AS shipped,
       COALESCE(GROUP_CONCAT(DISTINCT o.status), '(none)')  AS statuses
FROM customers   AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
HAVING COUNT(CASE WHEN o.status = 'shipped' THEN 1 END) = 0
ORDER BY c.id;
```

```output
id | name          | total_orders | shipped | statuses
---+---------------+--------------+---------+---------
5  | Mia Johansson | 1            | 0       | pending
6  | Tom Becker    | 0            | 0       | (none)
8  | Omar Haddad   | 0            | 0       | (none)
(3 rows)
```

Three customers, each shown with what they actually have. This is the
`GROUP BY` form of an anti-join: keep every customer with the `LEFT JOIN`,
then use `HAVING` to require that the count of matching rows is zero.

Note `COUNT(CASE WHEN … END) = 0` rather than `SUM(…) = 0` in the `HAVING`.
Both work here, and the `COUNT` form is immune to the all-`NULL` group that
`SUM` would return `NULL` for — a customer with no orders at all. `NULL = 0`
is unknown, so a `SUM`-based `HAVING` would silently drop exactly the
customers the question is about.

The advantage of this shape over `NOT EXISTS` is the `statuses` column: it
answers "why" as well as "who", which is usually the next question.

Now the comparison the page is really about:

```sql
SELECT 'NOT EXISTS' AS method, COUNT(*) AS customers
FROM customers AS c
WHERE NOT EXISTS (SELECT 1 FROM orders AS o
                  WHERE o.customer_id = c.id AND o.status = 'shipped')
UNION ALL
SELECT 'NOT IN', COUNT(*)
FROM customers AS c
WHERE c.id NOT IN (SELECT customer_id FROM orders WHERE status = 'shipped')
UNION ALL
SELECT 'NOT IN, nullable source', COUNT(*)
FROM customers AS c
WHERE c.id NOT IN (
    SELECT CASE WHEN status = 'shipped' THEN customer_id END FROM orders
);
```

```output
method                  | customers
------------------------+----------
NOT EXISTS              | 3
NOT IN                  | 3
NOT IN, nullable source | 0
(3 rows)
```

The first two agree at three. The third asks the same question with a
`CASE` that yields `NULL` for non-shipped orders — a shape that appears
constantly in real queries — and returns **zero**.

Nothing about that third query looks dangerous. There is no outer join, no
obvious null handling, and the `CASE` is doing something entirely reasonable.
It is wrong because `NOT IN` met one `NULL`, and that is the entire failure
mode worth carrying away from this page.

</details>

:::keypoints
- `NOT EXISTS` is the anti-join that is always null-safe.
- The `LEFT JOIN ... IS NULL` form works, but only when you test the right table's key.
- `NOT IN` over anything nullable returns nothing at all — never use it here.
- A condition about the related rows belongs **inside** the `NOT EXISTS`.
- A group with no rows cannot be returned by `HAVING`; that is why this needs an outer join.
:::
