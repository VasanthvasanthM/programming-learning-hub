---
title: Ranking with ties
description: Handing out a capped number of loyalty places when customers tie, and why RANK, DENSE_RANK and ROW_NUMBER each give a different and defensible answer.
kind: lesson
track: sql
block: J · Interview queries
order: 74
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: RANK gives tied rows the same number and then skips, DENSE_RANK gives the same number and does not skip, and ROW_NUMBER forces a distinct number per row. Only ROW_NUMBER guarantees exactly N winners, and only by making an arbitrary choice you must justify.
faq:
  - question: What is the difference between RANK and DENSE_RANK?
    answer: Both give tied rows the same number. RANK then skips, so two firsts are followed by third. DENSE_RANK does not skip, so two firsts are followed by second.
  - question: Which one should I use for a top-N cut-off?
    answer: None of them alone. RANK and DENSE_RANK can return more than N rows, and ROW_NUMBER returns exactly N by breaking the tie arbitrarily. Decide the tie policy first.
  - question: Why does ROW_NUMBER give a different winner each run?
    answer: Because tied rows have no defined order between them. Add a unique column to the window's ORDER BY and the result becomes reproducible.
  - question: How do I split a prize between tied rows?
    answer: Count the tied group with COUNT(*) OVER (PARTITION BY the measure) and divide the remaining places by it. The ranking tells you where the group starts; the count tells you how wide it is.
---

**Difficulty: Medium** · Tables: `customers`, `orders` · Needs: `RANK`, `DENSE_RANK`, `ROW_NUMBER`

The loyalty programme has three Gold places and eight customers. Two of them
are tied for first.

## The problem

| Rule | Why it is there |
| --- | --- |
| Rank customers by how many orders they placed | The plan is written in orders, not revenue |
| Exactly three Gold places | The budget is three, agreed before the quarter |
| Ties must be treated alike | Two customers on the same number cannot be separated by the query |
| The ranking must be reproducible | A customer who was Gold last month and is not now needs an explanation |

Rules 2 and 3 are in direct conflict, and no SQL function resolves it. Which
one you give up is the decision the query encodes.

## The data

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT c.id, c.name, COUNT(o.id) AS orders
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY orders DESC, c.id;
```

```output
id | name          | orders
---+---------------+-------
1  | Ana Silva     | 3
3  | Lin Wei       | 3
2  | Ravi Kumar    | 2
7  | Yuki Tanaka   | 2
4  | Sam Okafor    | 1
5  | Mia Johansson | 1
6  | Tom Becker    | 0
8  | Omar Haddad   | 0
(8 rows)
```

Four tied pairs, cleanly stacked: two customers on three orders, two on two,
two on one, and two on none.

:::syntax
```sql
SELECT name,
       RANK()       OVER (ORDER BY orders DESC) AS rank,
       DENSE_RANK() OVER (ORDER BY orders DESC) AS dense_rank,
       ROW_NUMBER() OVER (ORDER BY orders DESC) AS row_number
FROM order_counts;
```

"Three ways to number the same ordering."
:::

## All three, side by side

```sql
WITH order_counts AS (
    SELECT c.id, c.name, COUNT(o.id) AS orders
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
)
SELECT name, orders,
       RANK()       OVER (ORDER BY orders DESC) AS rank,
       DENSE_RANK() OVER (ORDER BY orders DESC) AS dense_rank,
       ROW_NUMBER() OVER (ORDER BY orders DESC, id) AS row_number
FROM order_counts
ORDER BY orders DESC, id;
```

```output
name          | orders | rank | dense_rank | row_number
--------------+--------+------+------------+-----------
Ana Silva     | 3      | 1    | 1          | 1
Lin Wei       | 3      | 1    | 1          | 2
Ravi Kumar    | 2      | 3    | 2          | 3
Yuki Tanaka   | 2      | 3    | 2          | 4
Sam Okafor    | 1      | 5    | 3          | 5
Mia Johansson | 1      | 5    | 3          | 6
Tom Becker    | 0      | 7    | 4          | 7
Omar Haddad   | 0      | 7    | 4          | 8
(8 rows)
```

Read down the three numbered columns.

| | Tied rows get | After a tie of two | Rows per number |
| --- | --- | --- | --- |
| `RANK` | The same number | Jumps by two | Varies |
| `DENSE_RANK` | The same number | Jumps by one | Varies |
| `ROW_NUMBER` | Different numbers | Continues | Always one |

`RANK` counts rows consumed: two firsts means the next row is third.
`DENSE_RANK` counts distinct values: two firsts means the next row is second.
`ROW_NUMBER` counts rows, full stop.

## Which cut the plan can afford

Three Gold places. Each function gives a different answer to "who is in the
top three".

```sql
WITH order_counts AS (
    SELECT c.id, c.name, COUNT(o.id) AS orders
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
),
numbered AS (
    SELECT id, name, orders,
           RANK()       OVER (ORDER BY orders DESC) AS rank,
           DENSE_RANK() OVER (ORDER BY orders DESC) AS dense_rank,
           ROW_NUMBER() OVER (ORDER BY orders DESC, id) AS row_number
    FROM order_counts
)
SELECT COUNT(*) FILTER (WHERE rank <= 3)       AS gold_by_rank,
       COUNT(*) FILTER (WHERE dense_rank <= 3) AS gold_by_dense_rank,
       COUNT(*) FILTER (WHERE row_number <= 3) AS gold_by_row_number
FROM numbered;
```

```output
gold_by_rank | gold_by_dense_rank | gold_by_row_number
-------------+--------------------+-------------------
4            | 6                  | 3
(1 row)
```

Three places, and the three functions award four, six and three of them.

`RANK <= 3` awards four because the tie at rank 3 straddles the cut. The plan
is over budget by one and nobody did anything wrong.

`DENSE_RANK <= 3` awards six. Dense ranking compresses the ladder, so "the
top three ranks" becomes "the top three *levels*" — which here is every
customer who ordered at all:

```sql
WITH order_counts AS (
    SELECT c.id, c.name, COUNT(o.id) AS orders
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
)
SELECT name, orders,
       DENSE_RANK() OVER (ORDER BY orders DESC) AS dense_rank
FROM order_counts
WHERE orders > 0
ORDER BY dense_rank, name;
```

```output
name          | orders | dense_rank
--------------+--------+-----------
Ana Silva     | 3      | 1
Lin Wei       | 3      | 1
Ravi Kumar    | 2      | 2
Yuki Tanaka   | 2      | 2
Mia Johansson | 1      | 3
Sam Okafor    | 1      | 3
(6 rows)
```

That is not a bug. "Top three distinct order counts" is a perfectly good
rule — it is simply not the rule the budget was written against.

:::warning
`DENSE_RANK() <= N` reads like "top N" and means "top N levels". With a flat
distribution that can be most of the table.
:::

## ROW_NUMBER buys exactly three, and sells something

```sql
WITH order_counts AS (
    SELECT c.id, c.name, COUNT(o.id) AS orders
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
)
SELECT name, orders,
       ROW_NUMBER() OVER (ORDER BY orders DESC, id) AS place
FROM order_counts
ORDER BY place
LIMIT 3;
```

```output
name       | orders | place
-----------+--------+------
Ana Silva  | 3      | 1
Lin Wei    | 3      | 2
Ravi Kumar | 2      | 3
(3 rows)
```

Exactly three rows, on budget. The third place went to the lower customer id
of the two tied on two orders, and there is no reason in the data why it
should have.

Drop the tie-break and the query stops being reproducible:

```sql
WITH order_counts AS (
    SELECT c.id, c.name, COUNT(o.id) AS orders
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
)
SELECT name, orders,
       ROW_NUMBER() OVER (ORDER BY orders DESC) AS place
FROM order_counts
ORDER BY place
LIMIT 3;
```

```output
name       | orders | place
-----------+--------+------
Ana Silva  | 3      | 1
Lin Wei    | 3      | 2
Ravi Kumar | 2      | 3
(3 rows)
```

The same three names today. Nothing promises the same three tomorrow — a new
index, a different plan or a rewritten query may order the tied rows the other
way, and the customer who loses Gold gets no explanation.

:::tip
If the business will accept "earliest signup wins", say so in the `ORDER BY`
and the arbitrary choice becomes a stated policy. `ORDER BY orders DESC,
signed_up, id` is defensible. `ORDER BY orders DESC` is not.
:::

## Paying a tie properly

The honest resolution is not to pick. It is to work out how many places the
tied group has to share:

```sql
WITH order_counts AS (
    SELECT c.id, c.name, COUNT(o.id) AS orders
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
),
grouped AS (
    SELECT id, name, orders,
           RANK()   OVER (ORDER BY orders DESC)      AS rank,
           COUNT(*) OVER (PARTITION BY orders)       AS tied_with
    FROM order_counts
)
SELECT name, orders, rank, tied_with,
       MAX(0, MIN(3 - (rank - 1), tied_with)) AS places_for_group,
       ROUND(
           MAX(0, MIN(3 - (rank - 1), tied_with)) * 1.0 / tied_with, 2
       ) AS share_each
FROM grouped
ORDER BY rank, id;
```

```output
name          | orders | rank | tied_with | places_for_group | share_each
--------------+--------+------+-----------+------------------+-----------
Ana Silva     | 3      | 1    | 2         | 2                | 1.0
Lin Wei       | 3      | 1    | 2         | 2                | 1.0
Ravi Kumar    | 2      | 3    | 2         | 1                | 0.5
Yuki Tanaka   | 2      | 3    | 2         | 1                | 0.5
Sam Okafor    | 1      | 5    | 2         | 0                | 0.0
Mia Johansson | 1      | 5    | 2         | 0                | 0.0
Tom Becker    | 0      | 7    | 2         | 0                | 0.0
Omar Haddad   | 0      | 7    | 2         | 0                | 0.0
(8 rows)
```

Read the first two groups. The pair on three orders takes a full place each,
because three places were open and only two of them claimed. The pair on two
orders finds one place left between two people, so each is awarded half.

`3 - (rank - 1)` is how many places remain when the group starts, because
`RANK` already counts the rows above it. `COUNT(*) OVER (PARTITION BY orders)`
is the group's width. Those two numbers are all a tie policy ever needs.

Note that `tied_with` partitions by the **measure**, not by the rank. Both
work here; partitioning by the measure is what you actually mean, and it keeps
working if the ranking expression later gains a tie-break.

## Customers who ordered nothing rank too

The `LEFT JOIN` at the start of every query above is load-bearing:

```sql
SELECT c.id, c.name, COUNT(o.id) AS orders
FROM customers AS c
JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY orders DESC, c.id;
```

```output
id | name          | orders
---+---------------+-------
1  | Ana Silva     | 3
3  | Lin Wei       | 3
2  | Ravi Kumar    | 2
7  | Yuki Tanaka   | 2
4  | Sam Okafor    | 1
5  | Mia Johansson | 1
(6 rows)
```

Six customers, not eight. An inner join cannot produce a row for a customer
with no orders, so Tom Becker and Omar Haddad fall out of the ranking
entirely — not ranked last, just absent.

`COUNT(o.id)` rather than `COUNT(*)` is the other half. With a `LEFT JOIN`,
an unmatched customer still produces one row, and `COUNT(*)` would count that
row:

```sql
SELECT c.id, c.name,
       COUNT(*)      AS wrong_count,
       COUNT(o.id)   AS right_count
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE c.id IN (6, 8)
GROUP BY c.id, c.name;
```

```output
id | name        | wrong_count | right_count
---+-------------+-------------+------------
6  | Tom Becker  | 1           | 0
8  | Omar Haddad | 1           | 0
(2 rows)
```

One order each, according to `COUNT(*)`. They have none.

## Why it works

All three functions walk the same sorted rows and differ only in what they
increment.

```text
orders   RANK          DENSE_RANK     ROW_NUMBER
  3   ┐  1  ┐          1  ┐           1
  3   ┘  1  │ +2       1  │ +1        2
  2   ┐  3  ┘          2  ┘           3
  2   ┘  3             2              4
```

`RANK` adds the size of the group it just left. `DENSE_RANK` adds one.
`ROW_NUMBER` adds one per row and never ties.

That difference decides what `<= N` means:

| Expression | Reads as | Rows returned |
| --- | --- | --- |
| `RANK <= N` | The first N positions | N or more |
| `DENSE_RANK <= N` | The first N distinct values | N or more, often many more |
| `ROW_NUMBER <= N` | The first N rows | Exactly N |

So the question "which function" is really the question "what does a tie
mean here". A race with three medals and two gold winners awards no silver —
that is `RANK`. A pay-band table where two people on one figure share a band
— that is `DENSE_RANK`. A fixed grid of three tiles — that is `ROW_NUMBER`,
and the tie-break is the policy you had to invent to fill it.

`ROW_NUMBER` is the only one that can lie. The other two report what the data
says and leave the row count to it. `ROW_NUMBER` always returns exactly what
you asked for, which is why its `ORDER BY` has to be a total order — anything
less and the answer is a coin flip the query does not mention.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `RANK <= 3` for three fixed places | Returns four when a tie straddles the cut | Decide the tie policy, then `ROW_NUMBER` or a split |
| `DENSE_RANK <= 3` read as "top three" | Returns every row in the top three *levels* | `RANK`, or state that levels are meant |
| `ROW_NUMBER` with no unique tie-break | Unreproducible winners | End `ORDER BY` with a unique column |
| `JOIN` instead of `LEFT JOIN` | Customers with no orders vanish rather than ranking last | `LEFT JOIN` |
| `COUNT(*)` after a `LEFT JOIN` | Unmatched rows counted as one | `COUNT(child.id)` |
| `ORDER BY orders` without `DESC` | The ranking runs from the bottom | `DESC` |

## Practice

<details><summary><strong>Medium.</strong> Produce the loyalty table: every customer, their tier, and the reason. Gold is the top three places by RANK, Silver anyone else who ordered, Bronze the rest.</summary>

Three tiers from one ranking, so the tier is a `CASE` over the rank rather
than three separate queries.

```sql
WITH order_counts AS (
    SELECT c.id, c.name, COUNT(o.id) AS orders
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
),
ranked AS (
    SELECT id, name, orders,
           RANK() OVER (ORDER BY orders DESC) AS rank
    FROM order_counts
)
SELECT name, orders, rank,
       CASE
           WHEN orders = 0   THEN 'Bronze'
           WHEN rank  <= 3   THEN 'Gold'
           ELSE 'Silver'
       END AS tier
FROM ranked
ORDER BY rank, id;
```

```output
name          | orders | rank | tier
--------------+--------+------+-------
Ana Silva     | 3      | 1    | Gold
Lin Wei       | 3      | 1    | Gold
Ravi Kumar    | 2      | 3    | Gold
Yuki Tanaka   | 2      | 3    | Gold
Sam Okafor    | 1      | 5    | Silver
Mia Johansson | 1      | 5    | Silver
Tom Becker    | 0      | 7    | Bronze
Omar Haddad   | 0      | 7    | Bronze
(8 rows)
```

Four Gold, not three, and the table says why: the rank-3 tie. A plan that
cannot absorb the fourth has to pick a different rule, and this report is the
evidence for that conversation.

`WHEN orders = 0` comes first on purpose. The two customers with no orders
share rank 7, so a rank test alone would call them Silver. Ordering the `CASE`
by specificity rather than by rank is what keeps the tiers honest.

The two zero-order customers tie at rank 7, not 7 and 8. Ranking does not
care that the measure is zero — a tie is a tie whatever it is a tie on.

</details>

<details><summary><strong>Hard.</strong> Rank customers by spend instead of order count, and show how far each sits from the place above. Keep customers who spent nothing.</summary>

Spend has to be computed before it can be ranked, and it lives two joins away
in `order_items`. Cancelled orders should not count towards loyalty.

```sql
WITH spend AS (
    SELECT c.id, c.name,
           COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total
    FROM customers AS c
    LEFT JOIN orders AS o
           ON o.customer_id = c.id AND o.status <> 'cancelled'
    LEFT JOIN order_items AS oi ON oi.order_id = o.id
    GROUP BY c.id, c.name
)
SELECT name,
       ROUND(total, 2) AS total,
       RANK() OVER (ORDER BY total DESC) AS rank,
       ROUND(LAG(total) OVER (ORDER BY total DESC, name) - total, 2) AS behind_by,
       ROUND(
           100.0 * total / SUM(total) OVER (), 1
       ) AS pct_of_all_spend
FROM spend
ORDER BY rank, name;
```

```output
name          | total  | rank | behind_by | pct_of_all_spend
--------------+--------+------+-----------+-----------------
Lin Wei       | 876.5  | 1    | NULL      | 39.2
Ana Silva     | 754.25 | 2    | 122.25    | 33.7
Ravi Kumar    | 248.0  | 3    | 506.25    | 11.1
Sam Okafor    | 136.5  | 4    | 111.5     | 6.1
Yuki Tanaka   | 112.0  | 5    | 24.5      | 5.0
Mia Johansson | 110.0  | 6    | 2.0       | 4.9
Omar Haddad   | 0.0    | 7    | 110.0     | 0.0
Tom Becker    | 0.0    | 7    | 0.0       | 0.0
(8 rows)
```

The cancelled filter sits in the `ON` clause, not in `WHERE`. In `WHERE` it
would discard the unmatched rows for customers 6 and 8 and turn the outer
join back into an inner one — the single most common way this query loses
rows.

`COALESCE(SUM(…), 0)` turns the unmatched `NULL` into a real zero, so the
ranking and the percentage both work on a number. Without it those customers
rank below everyone on `NULL`, which sorts differently in different engines.

`behind_by` is `NULL` for first place: there is nothing above it. Tom Becker
shows zero, which means something different — he is level with the row above,
which is Omar on the same zero spend.

Note that `LAG` needed the same total order the ranking did. Written as
`LAG(total) OVER (ORDER BY total DESC)` it still returns an answer, but which
of the two tied zero-spend customers sees 110 and which sees 0 is then
arbitrary. A window function with a loose `ORDER BY` is unreproducible
wherever it reaches across rows, not only in `ROW_NUMBER`.

`SUM(total) OVER ()` with an empty `OVER` is the grand total: no partition, no
frame clause, every row. That is how you get a share-of-total next to a rank
without a second pass over the table.

</details>

:::keypoints
- `RANK` skips after a tie, `DENSE_RANK` does not, `ROW_NUMBER` never ties.
- `RANK <= N` and `DENSE_RANK <= N` can both return more than N rows.
- Only `ROW_NUMBER` guarantees N, and only by inventing a tie-break you must defend.
- `COUNT(*) OVER (PARTITION BY measure)` gives the tied group's width, which is what a split needs.
- Rank over a `LEFT JOIN` with `COUNT(child.id)`, or the empty groups disappear.
:::
