---
title: Customers with no orders
description: Building a win-back list of customers who never ordered, the four ways to write it, and the one that silently returns nothing when a null appears.
kind: lesson
track: sql
block: J · Interview queries
order: 71
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Use NOT EXISTS with a correlated subquery, or a LEFT JOIN filtered to IS NULL on the right-hand key. Avoid NOT IN against a subquery that can return a null, because one null makes the whole condition unknown and the result empty.
faq:
  - question: Which is fastest, NOT EXISTS or LEFT JOIN?
    answer: On a modern planner they usually compile to the same anti-join. NOT EXISTS stops at the first match per row, which helps when a customer has thousands of orders.
  - question: Why does NOT IN return no rows at all?
    answer: Because one null in the subquery makes every comparison unknown. "id NOT IN (1, 2, NULL)" is never true, so every row is filtered out and you get an empty result.
  - question: Why must I check the right-hand key for IS NULL?
    answer: Because an unmatched LEFT JOIN row fills every right-hand column with nulls. Testing the join key is the test for "no match", and the key is the column guaranteed to be non-null when there is one.
  - question: Does EXCEPT work for this?
    answer: Yes, and it handles nulls correctly, but it can only return the columns being compared. A win-back list needs the email and the signup date, so it needs a second join.
---

**Difficulty: Easy** · Tables: `customers`, `orders` · Needs: an anti-join

Marketing wants a win-back campaign: everybody who signed up and never
ordered anything. It is one query, and one way of writing it returns nothing
at all.

## The problem

| Rule | Why it is there |
| --- | --- |
| Customers with zero orders | Not customers with small orders |
| Return the customer details | A campaign needs a name, not an id |
| Must not silently return nothing | An empty win-back list reads as "no opportunity" |

Rule 3 is not paranoia. One of the four solutions below returns an empty result
when the data grows a null, and nothing about it looks wrong.

## The data

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT c.id, c.name, c.country, COUNT(o.id) AS orders
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
GROUP BY c.id, c.name, c.country
ORDER BY orders, c.id;
```

```output
id | name          | country   | orders
---+---------------+-----------+-------
6  | Tom Becker    | NULL      | 0
8  | Omar Haddad   | Egypt     | 0
4  | Sam Okafor    | Nigeria   | 1
5  | Mia Johansson | Sweden    | 1
2  | Ravi Kumar    | India     | 2
7  | Yuki Tanaka   | Japan     | 2
1  | Ana Silva     | Portugal  | 3
3  | Lin Wei       | Singapore | 3
(8 rows)
```

Two customers have never ordered: Tom Becker and Omar Haddad. Tom also has no
country, which will matter later.

:::syntax
```sql
SELECT c.name
FROM customers AS c
WHERE NOT EXISTS (
    SELECT 1 FROM orders AS o WHERE o.customer_id = c.id
);
```

"Keep the customer when no matching order can be found."
:::

| Approach | Null-safe | Returns extra columns | Jump to |
| --- | --- | --- | --- |
| `NOT EXISTS` | Yes | Yes | [Solution 1](#solution-1-not-exists) |
| `LEFT JOIN … IS NULL` | Yes | Yes | [Solution 2](#solution-2-left-join-with-is-null) |
| `EXCEPT` | Yes | Compared columns only | [Solution 3](#solution-3-except) |
| `NOT IN` | **No** | Yes | [Solution 4](#solution-4-not-in-and-the-trap) |

## Solution 1: NOT EXISTS

```sql
SELECT c.id, c.name, c.country, c.signed_up
FROM customers AS c
WHERE NOT EXISTS (
    SELECT 1 FROM orders AS o WHERE o.customer_id = c.id
)
ORDER BY c.id;
```

```output
id | name        | country | signed_up
---+-------------+---------+-----------
6  | Tom Becker  | NULL    | 2024-06-19
8  | Omar Haddad | Egypt   | 2024-11-23
(2 rows)
```

The two customers, with every column the campaign needs. `SELECT 1` inside
the subquery is a convention: `EXISTS` only asks whether a row came back, so
the column list is never read.

This is the version to reach for. It says what it means, it is null-safe, and
it can stop scanning a customer's orders at the first one it finds.

## Solution 2: LEFT JOIN with IS NULL

```sql
SELECT c.id, c.name, c.country, c.signed_up
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE o.id IS NULL
ORDER BY c.id;
```

```output
id | name        | country | signed_up
---+-------------+---------+-----------
6  | Tom Becker  | NULL    | 2024-06-19
8  | Omar Haddad | Egypt   | 2024-11-23
(2 rows)
```

Same two rows, by a different route. The `LEFT JOIN` keeps every customer and
fills the order columns with nulls where there was no match, so testing an
order column for `NULL` is testing for "no match".

Seeing it before the filter makes it obvious:

```sql
SELECT c.id, c.name, o.id AS order_id, o.status
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE c.id IN (5, 6, 7, 8)
ORDER BY c.id, o.id;
```

```output
id | name          | order_id | status
---+---------------+----------+----------
5  | Mia Johansson | 108      | pending
6  | Tom Becker    | NULL     | NULL
7  | Yuki Tanaka   | 110      | shipped
7  | Yuki Tanaka   | 111      | cancelled
8  | Omar Haddad   | NULL     | NULL
(5 rows)
```

Mia and Yuki have orders. Tom and Omar have one row each with every order
column null — the shape a `LEFT JOIN` invents for an unmatched row.

:::warning
Test the **join key**, not any convenient column. `WHERE o.status IS NULL`
happens to work here only because no real order has a null status. The moment
one does, that customer is reported as having never ordered.
:::

```sql
SELECT c.id, c.name
FROM customers AS c
LEFT JOIN orders AS o ON o.customer_id = c.id
WHERE o.customer_id IS NULL
ORDER BY c.id;
```

```output
id | name
---+------------
6  | Tom Becker
8  | Omar Haddad
(2 rows)
```

`o.customer_id` works too, and reads better: it is the column the join was
made on. Either the key or the primary key is safe, because both are
guaranteed non-null in a real order row.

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

Set subtraction, and it treats nulls the way you would want — `EXCEPT`
compares with `IS NOT DISTINCT FROM` semantics rather than `=`, so a null on
either side does not poison the result.

The limitation is in the shape. `EXCEPT` compares whole rows, so it can only
return the columns being compared. The campaign needs names:

```sql
SELECT c.id, c.name, c.country, c.signed_up
FROM customers AS c
WHERE c.id IN (
    SELECT id FROM customers
    EXCEPT
    SELECT customer_id FROM orders
)
ORDER BY c.id;
```

```output
id | name        | country | signed_up
---+-------------+---------+-----------
6  | Tom Becker  | NULL    | 2024-06-19
8  | Omar Haddad | Egypt   | 2024-11-23
(2 rows)
```

A second lookup to get back the rows the set operation discarded. Correct, and
two steps where `NOT EXISTS` took one.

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

Right answer today. `orders.customer_id` is declared `NOT NULL`, so the
subquery cannot produce a null and `NOT IN` behaves.

Now suppose the schema changes. A new feature lets an order be created before
it is attached to an account — a guest checkout, say:

```sql setup
CREATE TABLE orders_v2 (
    id          INTEGER PRIMARY KEY,
    customer_id INTEGER,
    ordered_on  TEXT NOT NULL,
    status      TEXT NOT NULL
);

INSERT INTO orders_v2 (id, customer_id, ordered_on, status)
SELECT id, customer_id, ordered_on, status FROM orders;

INSERT INTO orders_v2 (id, customer_id, ordered_on, status) VALUES
    (113, NULL, '2024-12-20', 'shipped');
```

One guest order. Every other row is identical to `orders`.

```sql
SELECT c.id, c.name
FROM customers AS c
WHERE c.id NOT IN (SELECT customer_id FROM orders_v2)
ORDER BY c.id;
```

```output
id | name
---+-----
(0 rows)
```

**Zero rows.** Not "fewer rows" — none. The win-back campaign ships to an
empty list and the report says there is nobody to win back.

Here is why, in one query:

```sql
SELECT 6 NOT IN (1, 2, 3)          AS no_null,
       6 NOT IN (1, 2, NULL)       AS with_null,
       6 IN     (1, 2, NULL)       AS in_with_null;
```

```output
no_null | with_null | in_with_null
--------+-----------+-------------
1       | NULL      | NULL
(1 row)
```

`6 NOT IN (1, 2, NULL)` is `NULL`, not `1`. `NOT IN` is shorthand for
"not equal to this one AND not equal to that one", and `6 <> NULL` is
unknown. An `AND` chain with an unknown in it can never be true, so `WHERE`
rejects every row.

`NOT EXISTS` on the same table is unaffected:

```sql
SELECT c.id, c.name
FROM customers AS c
WHERE NOT EXISTS (
    SELECT 1 FROM orders_v2 AS o WHERE o.customer_id = c.id
)
ORDER BY c.id;
```

```output
id | name
---+------------
6  | Tom Becker
8  | Omar Haddad
(2 rows)
```

Both customers, correctly. `NOT EXISTS` asks whether a matching row exists,
and the guest order does not match anybody, so it changes nothing.

:::tip
If you must use `NOT IN`, add `WHERE customer_id IS NOT NULL` to the
subquery. It is a guard you have to remember on every such query, which is
the argument for not using `NOT IN` here at all.
:::

```sql
SELECT c.id, c.name
FROM customers AS c
WHERE c.id NOT IN (
    SELECT customer_id FROM orders_v2 WHERE customer_id IS NOT NULL
)
ORDER BY c.id;
```

```output
id | name
---+------------
6  | Tom Becker
8  | Omar Haddad
(2 rows)
```

## Why it works

All four are the same operation: an **anti-join**. Keep the rows on the left
for which no row on the right matches.

```text
customers          orders
  1 Ana      ──▶   101, 102, 109     matched   → dropped
  6 Tom      ──▶   (nothing)         unmatched → kept
  8 Omar     ──▶   (nothing)         unmatched → kept
```

They differ only in how they express "no row matches", and that is where the
nulls get in.

| Form | Asks | A null on the right |
| --- | --- | --- |
| `NOT EXISTS` | Does a matching row exist? | No match, so no effect |
| `LEFT JOIN … IS NULL` | Did the join fill this in? | Is a non-matching row |
| `EXCEPT` | Is this row in that set? | Compared as a value |
| `NOT IN` | Is this unequal to all of them? | Makes the answer unknown |

The first three ask a question about **rows**. `NOT IN` asks a question about
**values**, through a chain of inequalities, and SQL's three-valued logic
means a single unknown in that chain poisons it. `NOT EXISTS` has no chain to
poison — a null `customer_id` simply fails to equal `c.id`, which is exactly
what "this order is not theirs" should mean.

The `LEFT JOIN` form rests on a different fact: an unmatched row gets nulls
in every right-hand column. That is why the test must be on the join key or
the primary key. Testing a nullable column conflates "there was no row" with
"there was a row and that field was empty", and those are different findings.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `NOT IN` against a nullable column | Zero rows, silently | `NOT EXISTS`, or filter the nulls |
| `LEFT JOIN` with the filter in `ON` | Every customer comes back; the filter never excludes anyone | Put "no match" tests in `WHERE` |
| `WHERE o.status IS NULL` | Breaks the day a real order has a null status | Test the join key |
| `JOIN` instead of `LEFT JOIN` | Returns nothing — the rows you want are the unmatched ones | `LEFT JOIN` |
| `COUNT(*) = 0` in `HAVING` after a `LEFT JOIN` | Unmatched rows count as one, so nothing has a count of zero | `COUNT(o.id) = 0` |
| `EXCEPT` expected to return other columns | Only the compared columns come back | Join the ids back |

## Practice

<details><summary><strong>Medium.</strong> Marketing wants it segmented: never ordered, ordered but everything was cancelled, and ordered successfully. One row per customer.</summary>

Three states, so the query cannot be a filter — it has to classify. Count the
orders by kind and read the counts.

The sample data has nobody in the middle state, so there would be nothing to
see. Omar Haddad ordering twice in January and cancelling both gives the
report something to find:

```sql setup
CREATE TABLE orders_jan AS
SELECT id, customer_id, ordered_on, status FROM orders;

INSERT INTO orders_jan (id, customer_id, ordered_on, status) VALUES
    (114, 8, '2025-01-12', 'cancelled'),
    (115, 8, '2025-01-20', 'cancelled');
```

```sql
SELECT c.id, c.name,
       COUNT(o.id) AS orders,
       COUNT(o.id) FILTER (WHERE o.status <> 'cancelled') AS live_orders,
       CASE
           WHEN COUNT(o.id) = 0 THEN 'never ordered'
           WHEN COUNT(o.id) FILTER (WHERE o.status <> 'cancelled') = 0
               THEN 'all cancelled'
           ELSE 'active'
       END AS segment
FROM customers AS c
LEFT JOIN orders_jan AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
ORDER BY segment, c.id;
```

```output
id | name          | orders | live_orders | segment
---+---------------+--------+-------------+--------------
1  | Ana Silva     | 3      | 3           | active
2  | Ravi Kumar    | 2      | 1           | active
3  | Lin Wei       | 3      | 3           | active
4  | Sam Okafor    | 1      | 1           | active
5  | Mia Johansson | 1      | 1           | active
7  | Yuki Tanaka   | 2      | 1           | active
8  | Omar Haddad   | 2      | 0           | all cancelled
6  | Tom Becker    | 0      | 0           | never ordered
(8 rows)
```

Three segments. The middle one is the find: Omar has two orders and nothing
to show for them. A naive report counts him as somebody who ordered. He is a
lost customer with a story attached, and needs a different campaign from the
one Tom needs.

`COUNT(o.id)` rather than `COUNT(*)` matters here. After the `LEFT JOIN`, Tom
has one row with nulls in it, so `COUNT(*)` would say he ordered once and the
first `WHEN` would never fire for anybody.

`FILTER (WHERE …)` restricts one aggregate without restricting the query.
Putting `o.status <> 'cancelled'` in the `WHERE` instead would discard the
cancelled rows entirely, and the `all cancelled` segment would be
indistinguishable from `never ordered`. MySQL has no `FILTER`; write
`COUNT(CASE WHEN o.status <> 'cancelled' THEN o.id END)` there.

</details>

<details><summary><strong>Hard.</strong> Extend the campaign to dormancy: customers whose last order is older than the median gap between orders across the whole company. Keep the never-ordered.</summary>

Two different scopes on one row — each customer's own last order, and a
statistic computed over everybody. The statistic has to be built first.

```sql
WITH gaps AS (
    SELECT customer_id,
           julianday(ordered_on)
             - julianday(LAG(ordered_on) OVER (
                   PARTITION BY customer_id ORDER BY ordered_on, id
               )) AS days_since_previous
    FROM orders
),
median_gap AS (
    SELECT AVG(days_since_previous) AS days
    FROM (
        SELECT days_since_previous,
               ROW_NUMBER() OVER (ORDER BY days_since_previous) AS pos,
               COUNT(*)     OVER ()                             AS n
        FROM gaps
        WHERE days_since_previous IS NOT NULL
    )
    WHERE pos IN ((n + 1) / 2, (n + 2) / 2)
),
last_order AS (
    SELECT c.id, c.name, MAX(o.ordered_on) AS last_ordered
    FROM customers AS c
    LEFT JOIN orders AS o ON o.customer_id = c.id
    GROUP BY c.id, c.name
)
SELECT l.name,
       COALESCE(l.last_ordered, 'never') AS last_ordered,
       CAST(ROUND((SELECT days FROM median_gap)) AS INTEGER) AS median_gap_days,
       CASE
           WHEN l.last_ordered IS NULL THEN 'never ordered'
           WHEN julianday('2025-01-31') - julianday(l.last_ordered)
                > (SELECT days FROM median_gap) THEN 'dormant'
           ELSE 'recent'
       END AS status
FROM last_order AS l
ORDER BY status, l.id;
```

```output
name          | last_ordered | median_gap_days | status
--------------+--------------+-----------------+--------------
Ana Silva     | 2024-09-28   | 60              | dormant
Lin Wei       | 2024-07-14   | 60              | dormant
Sam Okafor    | 2024-07-30   | 60              | dormant
Mia Johansson | 2024-09-02   | 60              | dormant
Yuki Tanaka   | 2024-12-01   | 60              | dormant
Tom Becker    | never        | 60              | never ordered
Omar Haddad   | never        | 60              | never ordered
Ravi Kumar    | 2024-12-15   | 60              | recent
(8 rows)
```

The never-ordered customers survive because the `CASE` tests for them first.
A date comparison against `NULL` is unknown, so without that branch they would
fall to `ELSE 'recent'` and be reported as healthy.

`julianday()` converts a date to a number so it can be subtracted. SQLite has
no date type, so date arithmetic goes through either `julianday` or
`strftime`; PostgreSQL would subtract the dates directly and MySQL would use
`DATEDIFF`.

The reference date is written into the query rather than taken from
`date('now')`. A report whose output changes every time it runs cannot be
checked against yesterday's, and a published example that moves is worse
still. In production this is a parameter, not a literal.

`MAX(o.ordered_on)` on a text column works because the dates are stored in
`YYYY-MM-DD`, where lexical order and chronological order agree. That is the
whole reason for that format, and it stops being true the moment somebody
stores a date as a day and month first.

</details>

:::keypoints
- All four forms are the same anti-join; they differ in how nulls reach the logic.
- `NOT IN` with a nullable subquery returns **zero rows**, not fewer rows.
- `NOT EXISTS` asks about rows, so a null cannot poison it.
- In the `LEFT JOIN` form, test the join key or primary key, never a nullable column.
- `COUNT(child.id)` after a `LEFT JOIN`; `COUNT(*)` counts the invented row.
- `EXCEPT` is null-safe and can only return the columns it compared.
:::
