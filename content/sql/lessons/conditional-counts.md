---
title: Counting with a condition
description: Building a one-row order status summary, the ELSE 0 that turns every count into the row count, and why COUNT and SUM need different handling of one CASE.
kind: lesson
track: sql
block: J · Interview queries
order: 69
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Put a CASE inside the aggregate and leave off the ELSE, so non-matching rows become null and the aggregate skips them. COUNT needs no ELSE at all; SUM needs ELSE 0 only if you want a zero rather than a null from an empty group.
faq:
  - question: Why does adding ELSE 0 break my COUNT?
    answer: Because COUNT counts non-null values, and 0 is not null. Every row then matches every count, so each column returns the total row count.
  - question: COUNT(CASE ...) or SUM(CASE ... THEN 1 ELSE 0 END)?
    answer: Either works. COUNT with no ELSE is shorter; SUM with ELSE 0 is the form that returns 0 rather than null when nothing in the group matched.
  - question: What is FILTER (WHERE ...)?
    answer: Standard SQL for restricting one aggregate. SQLite and PostgreSQL support it; MySQL does not, so a CASE is the portable form.
  - question: Why not run one query per status?
    answer: Because that is one scan per status, and the counts can drift apart if a filter changes in only one of them. One pass over the table answers all of them.
---

**Difficulty: Easy** · Tables: `orders` · Needs: `CASE` inside an aggregate

Support wants a single line at the top of the dashboard: how many orders are
shipped, pending and cancelled, and what share of them have gone wrong.

## The problem

| Rule | Why it is there |
| --- | --- |
| One row, several counts | It is a summary line, not a table |
| One pass over the data | A scan per status is a scan too many |
| Counts must sum to the total | Or one of them is counting the wrong thing |
| A status with no orders reads as 0 | Not as a missing column |

## The data

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT status, COUNT(*) AS orders
FROM orders
GROUP BY status
ORDER BY orders DESC;
```

```output
status    | orders
----------+-------
shipped   | 8
pending   | 2
cancelled | 2
(3 rows)
```

Three statuses down the page. The dashboard wants them across one row.

:::syntax
```sql
SELECT COUNT(*) AS total,
       COUNT(CASE WHEN status = 'shipped' THEN 1 END) AS shipped
FROM orders;
```

"A `CASE` with no `ELSE`, inside the aggregate."
:::

## The answer

```sql
SELECT COUNT(*) AS total,
       COUNT(CASE WHEN status = 'shipped'   THEN 1 END) AS shipped,
       COUNT(CASE WHEN status = 'pending'   THEN 1 END) AS pending,
       COUNT(CASE WHEN status = 'cancelled' THEN 1 END) AS cancelled,
       ROUND(100.0 * COUNT(CASE WHEN status = 'cancelled' THEN 1 END)
             / COUNT(*), 1) AS cancelled_pct
FROM orders;
```

```output
total | shipped | pending | cancelled | cancelled_pct
------+---------+---------+-----------+--------------
12    | 8       | 2       | 2         | 16.7
(1 row)
```

One row, four counts, one scan. The three status counts add to the total,
which is the check that nothing was missed or double-counted.

## The trap: ELSE 0

```sql
SELECT COUNT(*) AS total,
       COUNT(CASE WHEN status = 'shipped'   THEN 1 ELSE 0 END) AS shipped,
       COUNT(CASE WHEN status = 'pending'   THEN 1 ELSE 0 END) AS pending,
       COUNT(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
FROM orders;
```

```output
total | shipped | pending | cancelled
------+---------+---------+----------
12    | 12      | 12      | 12
(1 row)
```

Every column is the total. `COUNT` counts values that are not null, and
`ELSE 0` supplies a value for every non-matching row — so every row is counted
in every column.

This is the most common conditional-count bug, and the output looks like a
table rather than an error. Identical numbers next to a total that matches
them is the signature.

:::warning
`ELSE 0` is correct inside `SUM` and wrong inside `COUNT`. The two aggregates
treat 0 differently: `SUM` adds it and nothing changes, `COUNT` counts it and
everything does.
:::

## The two forms side by side

```sql
SELECT COUNT(CASE WHEN status = 'cancelled' THEN 1 END)        AS count_no_else,
       COUNT(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS count_with_else,
       SUM(CASE WHEN status = 'cancelled' THEN 1 END)          AS sum_no_else,
       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END)   AS sum_with_else
FROM orders;
```

```output
count_no_else | count_with_else | sum_no_else | sum_with_else
--------------+-----------------+-------------+--------------
2             | 12              | 2           | 2
(1 row)
```

Three of the four agree. `COUNT` with `ELSE 0` is the odd one out, because it
is the only combination where the `ELSE` value is itself countable.

| | No `ELSE` | `ELSE 0` |
| --- | --- | --- |
| `COUNT` | Correct | **Wrong** — counts every row |
| `SUM` | Correct | Correct |

The two `SUM` forms differ only when nothing matches:

```sql
SELECT SUM(CASE WHEN status = 'refunded' THEN 1 END)        AS sum_no_else,
       SUM(CASE WHEN status = 'refunded' THEN 1 ELSE 0 END) AS sum_with_else,
       COUNT(CASE WHEN status = 'refunded' THEN 1 END)      AS count_no_else
FROM orders;
```

```output
sum_no_else | sum_with_else | count_no_else
------------+---------------+--------------
NULL        | 0             | 0
(1 row)
```

No order has that status. `SUM` over no values is `NULL`, `SUM` over twelve
zeros is 0, and `COUNT` of nothing is 0.

That is the argument for `SUM(CASE … THEN 1 ELSE 0 END)` despite its length:
it returns a number whether or not anything matched. A dashboard showing a
blank where it should show 0 is a bug report waiting to happen.

## FILTER, where it exists

```sql
SELECT COUNT(*) AS total,
       COUNT(*) FILTER (WHERE status = 'shipped')   AS shipped,
       COUNT(*) FILTER (WHERE status = 'pending')   AS pending,
       COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled,
       COUNT(*) FILTER (WHERE status = 'refunded')  AS refunded
FROM orders;
```

```output
total | shipped | pending | cancelled | refunded
------+---------+---------+-----------+---------
12    | 8       | 2       | 2         | 0
(1 row)
```

Same numbers, and it reads as what it is. `FILTER (WHERE …)` is standard SQL,
supported by SQLite 3.30 and later and by PostgreSQL, and absent from MySQL.

| | Portable | Reads as |
| --- | --- | --- |
| `COUNT(CASE WHEN c THEN 1 END)` | Everywhere | "Count a value I only sometimes produce" |
| `COUNT(*) FILTER (WHERE c)` | SQLite, PostgreSQL | "Count the rows where c" |

The `CASE` form is what to write when the query has to run anywhere. `FILTER`
is what to write when it does not, because no `ELSE` can break it.

## Counting distinct things conditionally

```sql
SELECT COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN status = 'shipped' THEN customer_id END)
         AS with_a_shipment,
       COUNT(DISTINCT CASE WHEN status = 'cancelled' THEN customer_id END)
         AS with_a_cancellation
FROM orders;
```

```output
customers | with_a_shipment | with_a_cancellation
----------+-----------------+--------------------
6         | 5               | 2
(1 row)
```

The `CASE` returns the `customer_id` rather than a 1, because the distinctness
has to apply to the customer. Returning 1 would count one distinct value and
report 1 everywhere.

```sql
SELECT COUNT(DISTINCT CASE WHEN status = 'shipped' THEN 1 END) AS returning_one
FROM orders;
```

```output
returning_one
-------------
1
(1 row)
```

One, from six customers. The query is counting how many distinct values of the
literal 1 exist, which is never more than one.

Note that the distinct columns do **not** add to the customer total. A
customer can appear in both, and the question has changed from "how many
orders" to "how many customers" — counts of people do not partition the way
counts of rows do.

## Conditional counts per group

```sql
SELECT c.country,
       COUNT(o.id) AS orders,
       COUNT(CASE WHEN o.status = 'shipped'   THEN 1 END) AS shipped,
       COUNT(CASE WHEN o.status = 'cancelled' THEN 1 END) AS cancelled,
       ROUND(100.0 * COUNT(CASE WHEN o.status = 'cancelled' THEN 1 END)
             / NULLIF(COUNT(o.id), 0), 1) AS cancelled_pct
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.country
ORDER BY orders DESC, c.country;
```

```output
country   | orders | shipped | cancelled | cancelled_pct
----------+--------+---------+-----------+--------------
Portugal  | 3      | 3       | 0         | 0.0
Singapore | 3      | 2       | 0         | 0.0
India     | 2      | 1       | 1         | 50.0
Japan     | 2      | 1       | 1         | 50.0
Nigeria   | 1      | 1       | 0         | 0.0
Sweden    | 1      | 0       | 0         | 0.0
NULL      | 0      | 0       | 0         | NULL
Egypt     | 0      | 0       | 0         | NULL
(8 rows)
```

The same expressions with a `GROUP BY` under them. `COUNT(o.id)` rather than
`COUNT(*)`, because the `LEFT JOIN` gives a customer with no orders a row that
`COUNT(*)` would count as an order.

`NULLIF(COUNT(o.id), 0)` guards the percentage for exactly those customers.
Without it the denominator is zero, and a country with no orders would report
a cancellation rate instead of a blank.

Grouping by a nullable column collects every null into one group. That is
useful here and worth knowing before it surprises you.

## Why it works

An aggregate is a loop over the rows of a group that ignores nulls. That
single fact is the whole mechanism:

```text
COUNT(CASE WHEN status='cancelled' THEN 1 END)

  row  status      CASE yields   COUNT sees
   1   shipped     NULL          skipped
   2   shipped     NULL          skipped
   3   cancelled   1             counted
   …
```

The `CASE` is a filter disguised as an expression. It converts "this row does
not interest me" into `NULL`, and the aggregate's null-skipping does the rest.
That is why `ELSE` is the dangerous part. Supplying a non-null value for the
uninteresting rows removes the only signal the aggregate was using.

Why this beats one query per status is the second half:

```text
three queries:   scan, scan, scan — and three places to forget a filter
one query:       scan — and the counts are arithmetically consistent
```

The consistency matters more than the speed. Three separate queries can each
be correct and still disagree, because a `WHERE` added to one and not the
others produces numbers that no longer sum to the total. One query has one
`FROM` and one `WHERE`, so the columns cannot drift apart.

The last idea is the one the distinct example shows. Conditional counts
partition **rows** and do not partition **entities**. Order counts by status
add to the order total, because every order has exactly one status. Customer
counts by status do not, because a customer can be in several. Checking that
the parts sum to the whole is a good habit, and a valid check only when the
conditions are mutually exclusive.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `COUNT(CASE … THEN 1 ELSE 0 END)` | Every column equals the row count | Drop the `ELSE` |
| `SUM(CASE … THEN 1 END)` with no match | `NULL` where a dashboard wants 0 | `ELSE 0`, or `COUNT` |
| `COUNT(DISTINCT CASE … THEN 1 END)` | Counts one distinct value, reports 1 | Return the key, not a 1 |
| `COUNT(*)` after a `LEFT JOIN` | Unmatched rows counted as one child | `COUNT(child.id)` |
| Unguarded percentage | Division by zero for a group with no rows | `NULLIF(denominator, 0)` |
| One query per condition | Several scans, and the numbers can drift | One pass |
| Expecting entity counts to sum to the total | They overlap; only row counts partition | Check exclusivity first |

## Practice

<details><summary><strong>Medium.</strong> Support wants it per month: orders, cancellations and the rate, with all three count forms side by side so the difference is visible.</summary>

Grouping by month makes most cells empty, which is where the `COUNT` and `SUM`
difference starts to show.

```sql
SELECT strftime('%Y-%m', ordered_on) AS month,
       COUNT(*) AS orders,
       COUNT(CASE WHEN status = 'cancelled' THEN 1 END)      AS cancelled_count,
       SUM(CASE WHEN status = 'cancelled' THEN 1 END)        AS cancelled_sum,
       SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_sum_else,
       ROUND(100.0 * COUNT(CASE WHEN status = 'cancelled' THEN 1 END) / COUNT(*), 1)
         AS cancelled_pct
FROM orders
GROUP BY strftime('%Y-%m', ordered_on)
ORDER BY month;
```

```output
month   | orders | cancelled_count | cancelled_sum | cancelled_sum_else | cancelled_pct
--------+--------+-----------------+---------------+--------------------+--------------
2024-03 | 1      | 0               | NULL          | 0                  | 0.0
2024-04 | 2      | 1               | 1             | 1                  | 50.0
2024-05 | 2      | 0               | NULL          | 0                  | 0.0
2024-07 | 2      | 0               | NULL          | 0                  | 0.0
2024-09 | 2      | 0               | NULL          | 0                  | 0.0
2024-10 | 1      | 0               | NULL          | 0                  | 0.0
2024-12 | 2      | 1               | 1             | 1                  | 50.0
(7 rows)
```

Three columns counting the same thing, and one of them is blank in most
months. `SUM` with no `ELSE` returns `NULL` wherever no order was cancelled,
because there were no values to add.

The percentage column is 0.0 rather than `NULL` in those months, because it is
built on the `COUNT`. Mixing the two forms in one query is how a report ends
up with a blank count beside a 0.0% rate, which reads as a contradiction.

The `GROUP BY` only produces months that have orders. A month with none is
absent entirely, which is the separate problem
[the growth page](/sql/month-over-month-growth/) solves with a spine.

</details>

<details><summary><strong>Hard.</strong> Report one row per customer with a column per status, and a verdict for customers whose orders all went wrong.</summary>

Per-customer counts plus a judgement about the customer as a whole. The
judgement reads the counts, so it has to come after them.

```sql
WITH per_customer AS (
    SELECT c.id, c.name,
           COUNT(o.id) AS orders,
           COUNT(CASE WHEN o.status = 'shipped'   THEN 1 END) AS shipped,
           COUNT(CASE WHEN o.status = 'pending'   THEN 1 END) AS pending,
           COUNT(CASE WHEN o.status = 'cancelled' THEN 1 END) AS cancelled
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
)
SELECT name, orders, shipped, pending, cancelled,
       CASE
           WHEN orders = 0         THEN 'never ordered'
           WHEN cancelled = orders THEN 'all cancelled'
           WHEN cancelled > 0      THEN 'mixed'
           ELSE 'clean'
       END AS verdict
FROM per_customer
ORDER BY cancelled DESC, orders DESC, name;
```

```output
name          | orders | shipped | pending | cancelled | verdict
--------------+--------+---------+---------+-----------+--------------
Ravi Kumar    | 2      | 1       | 0       | 1         | mixed
Yuki Tanaka   | 2      | 1       | 0       | 1         | mixed
Ana Silva     | 3      | 3       | 0       | 0         | clean
Lin Wei       | 3      | 2       | 1       | 0         | clean
Mia Johansson | 1      | 0       | 1       | 0         | clean
Sam Okafor    | 1      | 1       | 0       | 0         | clean
Omar Haddad   | 0      | 0       | 0       | 0         | never ordered
Tom Becker    | 0      | 0       | 0       | 0         | never ordered
(8 rows)
```

The ordering of the `CASE` branches is what makes the verdicts exclusive.
`cancelled = orders` is also true for a customer with no orders at all — zero
equals zero — so the `orders = 0` branch has to come first.

Omar and Tom are the proof. Both have `orders = 0` and `cancelled = 0`, so
swapping the first two branches would relabel them `all cancelled` — a
customer who never ordered, reported as one whose orders were all cancelled.

That is the general hazard with a `CASE` ladder. Branches are evaluated in
order and the first match wins, so overlapping branches are resolved by
position rather than by meaning.

Checking that the grid adds up:

```sql
WITH per_customer AS (
    SELECT c.id,
           COUNT(o.id) AS orders,
           COUNT(CASE WHEN o.status = 'shipped'   THEN 1 END) AS shipped,
           COUNT(CASE WHEN o.status = 'pending'   THEN 1 END) AS pending,
           COUNT(CASE WHEN o.status = 'cancelled' THEN 1 END) AS cancelled
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id
)
SELECT SUM(orders)                                  AS total_orders,
       SUM(shipped) + SUM(pending) + SUM(cancelled) AS sum_of_columns,
       SUM(orders) - (SUM(shipped) + SUM(pending) + SUM(cancelled))
         AS unaccounted
FROM per_customer;
```

```output
total_orders | sum_of_columns | unaccounted
-------------+----------------+------------
12           | 12             | 0
(1 row)
```

Zero unaccounted, which means the three status columns cover every order. Run
that check whenever the conditions are meant to be exhaustive. A fourth status
added to the table later shows up here as a non-zero, and nowhere else.

</details>

:::keypoints
- A `CASE` with no `ELSE` yields `NULL`, and aggregates skip nulls. That is the mechanism.
- `ELSE 0` is fine in `SUM` and breaks `COUNT`, because 0 is countable.
- `SUM(… ELSE 0)` returns 0 where `SUM(… no ELSE)` returns `NULL` and nothing matched.
- `COUNT(DISTINCT CASE … THEN key END)` — return the key, never a 1.
- One pass keeps the columns arithmetically consistent; separate queries can drift.
- Row counts by exclusive conditions sum to the total; entity counts do not.
:::
