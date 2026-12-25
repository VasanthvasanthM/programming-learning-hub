---
title: Self-join pairs without duplicates
description: Pairing rows from one table, why an equality join gives you every pair twice plus self-matches, and the one condition that fixes both.
kind: lesson
track: sql
block: J · Interview queries
order: 72
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Join the table to itself and require a.id < b.id. The inequality excludes a row pairing with itself and keeps only one of each mirrored pair, which is what turns a cross product into a set of combinations.
faq:
  - question: Why use < rather than <>?
    answer: <> removes only the self-matches and still gives you both (A,B) and (B,A). The strict inequality imposes an order on the pair, so each unordered pair appears exactly once.
  - question: How many pairs should I expect?
    answer: n(n-1)/2 for n rows in a group. That formula is the check worth running against your row count before trusting the result.
  - question: What if I want ordered pairs?
    answer: Then <> is correct, and you get n(n-1). Ask whether (A,B) and (B,A) are the same finding — for "pairs of colleagues" they are, for "A referred B" they are not.
  - question: Does this scale?
    answer: Quadratically within each join key. Partition as tightly as possible and expect trouble when a single group holds thousands of rows.
---

"Find pairs of X that share Y" — colleagues in the same department, products
bought together, duplicate accounts. The join is obvious and the
de-duplication is the question.

```sql setup
CREATE TABLE attendees (
    id      INTEGER PRIMARY KEY,
    name    TEXT    NOT NULL,
    city    TEXT    NOT NULL
) STRICT;

INSERT INTO attendees (id, name, city) VALUES
    (1, 'Ada',   'Lagos'),
    (2, 'Bruno', 'Lagos'),
    (3, 'Chen',  'Lagos'),
    (4, 'Dalia', 'Osaka'),
    (5, 'Emeka', 'Osaka'),
    (6, 'Fatima','Milan');
```

```sql
SELECT city, COUNT(*) AS people, GROUP_CONCAT(name, ', ') AS who
FROM attendees GROUP BY city ORDER BY city;
```

```output
city  | people | who
------+--------+-----------------
Lagos | 3      | Ada, Bruno, Chen
Milan | 1      | Fatima
Osaka | 2      | Dalia, Emeka
(3 rows)
```

Three in Lagos, two in Osaka, one in Milan. The expected pair counts follow
from n(n−1)/2:

```text
Lagos   3 people -> 3 pairs
Osaka   2 people -> 1 pair
Milan   1 person -> 0 pairs
                    4 pairs in total
```

**Compute that number before you run the query.** It is the only way to know
whether the answer is right.

:::syntax
```sql
FROM items AS a
JOIN items AS b ON a.group_id = b.group_id
                AND a.id < b.id          -- the inequality is the whole trick
```
:::

| Condition | Result |
| --- | --- |
| Equality alone | Every pair **twice**, plus every row matched to itself |
| `a.id <> b.id` | Self-matches gone, mirrored duplicates remain |
| `a.id < b.id` | **Each pair once** |

:::tip
Predict the count: n rows give n(n−1)/2 pairs. Without the expected number you
cannot tell a correct answer from a plausible one.
:::

## The naive join

```sql
SELECT a.name AS person_a, b.name AS person_b, a.city
FROM attendees AS a
JOIN attendees AS b ON b.city = a.city
ORDER BY a.city, a.id, b.id;
```

```output
person_a | person_b | city
---------+----------+------
Ada      | Ada      | Lagos
Ada      | Bruno    | Lagos
Ada      | Chen     | Lagos
Bruno    | Ada      | Lagos
Bruno    | Bruno    | Lagos
Bruno    | Chen     | Lagos
Chen     | Ada      | Lagos
Chen     | Bruno    | Lagos
Chen     | Chen     | Lagos
Fatima   | Fatima   | Milan
Dalia    | Dalia    | Osaka
Dalia    | Emeka    | Osaka
Emeka    | Dalia    | Osaka
Emeka    | Emeka    | Osaka
(14 rows)
```

Fourteen rows instead of four. Two separate problems:

```text
self-matches   Ada paired with Ada — the join condition is true of a row
               against itself, since a row trivially shares its own city

mirrored pairs (Ada, Bruno) and (Bruno, Ada) are both present, because
               the condition is symmetric and says nothing about order
```

Milan contributes one row — Fatima with herself — which is the clearest view
of the first problem: a city with one person should produce no pairs at all.

## The <> attempt

```sql
SELECT a.name AS person_a, b.name AS person_b, a.city
FROM attendees AS a
JOIN attendees AS b ON b.city = a.city AND b.id <> a.id
ORDER BY a.city, a.id, b.id;
```

```output
person_a | person_b | city
---------+----------+------
Ada      | Bruno    | Lagos
Ada      | Chen     | Lagos
Bruno    | Ada      | Lagos
Bruno    | Chen     | Lagos
Chen     | Ada      | Lagos
Chen     | Bruno    | Lagos
Dalia    | Emeka    | Osaka
Emeka    | Dalia    | Osaka
(8 rows)
```

Eight rows. The self-matches are gone and **every pair is still there
twice** — (Ada, Bruno) and (Bruno, Ada).

`<>` fixes half the problem, which is why it is the most common wrong answer:
it visibly improves the output without being correct.

## The answer

```sql
SELECT a.name AS person_a, b.name AS person_b, a.city
FROM attendees AS a
JOIN attendees AS b ON b.city = a.city AND b.id > a.id
ORDER BY a.city, a.id, b.id;
```

```output
person_a | person_b | city
---------+----------+------
Ada      | Bruno    | Lagos
Ada      | Chen     | Lagos
Bruno    | Chen     | Lagos
Dalia    | Emeka    | Osaka
(4 rows)
```

Four rows, matching the n(n−1)/2 calculation exactly.

The strict inequality does both jobs at once:

```text
b.id > a.id   excludes a.id = b.id      -> no self-matches
              admits only one direction -> no mirrored duplicates
```

It works by **imposing an order on the pair**. Of the two rows (Ada, Bruno)
and (Bruno, Ada), exactly one satisfies `b.id > a.id` — so the condition picks
a canonical representative of each unordered pair rather than filtering
duplicates after the fact.

Any column with a total order works. The primary key is the usual choice
because it is guaranteed unique; `b.name > a.name` would also work here and
would break the moment two people share a name.

## Ordered pairs, when you want them

```sql
WITH referrals(referrer, referred) AS (
    VALUES ('Ada', 'Bruno'), ('Bruno', 'Chen'), ('Chen', 'Ada')
)
SELECT r1.referrer, r1.referred, r2.referred AS referred_in_turn
FROM referrals AS r1
JOIN referrals AS r2 ON r2.referrer = r1.referred
ORDER BY r1.referrer;
```

```output
referrer | referred | referred_in_turn
---------+----------+-----------------
Ada      | Bruno    | Chen
Bruno    | Chen     | Ada
Chen     | Ada      | Bruno
(3 rows)
```

Here the direction is the data. "Ada referred Bruno" and "Bruno referred Ada"
are different facts, so no inequality belongs in the join — and the question
to ask before writing one is always the same:

```text
Is (A, B) the same finding as (B, A)?

  yes -> a.id < b.id, and expect n(n-1)/2
  no  -> a.id <> b.id, and expect n(n-1)
```

## The cost

```sql
SELECT a.city, COUNT(*) AS pairs,
       (SELECT COUNT(*) FROM attendees AS x WHERE x.city = a.city) AS people
FROM attendees AS a
JOIN attendees AS b ON b.city = a.city AND b.id > a.id
GROUP BY a.city
ORDER BY a.city;
```

```output
city  | pairs | people
------+-------+-------
Lagos | 3     | 3
Osaka | 1     | 2
(2 rows)
```

Three people give three pairs; two give one. The growth is quadratic, which
is fine at this size and is the thing that bites in production:

```text
people in a group    pairs
            10          45
           100       4,950
         1,000     499,500
        10,000  49,995,000
```

A single over-large group is what turns this query from instant to impossible.
**Partition as tightly as the question allows** — pairs within a city and a
year is far cheaper than pairs within a city — and be suspicious of any
grouping column with low cardinality.

```sql
EXPLAIN QUERY PLAN
SELECT a.name, b.name
FROM attendees AS a
JOIN attendees AS b ON b.city = a.city AND b.id > a.id;
```

```output
id | parent | notused | detail
---+--------+---------+-------------------------------------------------
3  | 0      | 0       | SCAN a
14 | 0      | 0       | SEARCH b USING AUTOMATIC COVERING INDEX (city=?)
(2 rows)
```

No index on `city`, so the inner side is scanned for every outer row. An index
on `(city, id)` is what makes this a search instead, and it is the first thing
to add when a pairing query is slow.

## A genuine use: finding duplicate records

```sql
WITH people(id, email, name) AS (
    VALUES (1, 'ada@example.com',   'Ada Okoye'),
           (2, 'ADA@example.com',   'A. Okoye'),
           (3, 'bruno@example.com', 'Bruno Sato'),
           (4, 'ada@Example.com',   'Ada O.')
)
SELECT a.id AS id_a, b.id AS id_b, a.email AS email_a, b.email AS email_b
FROM people AS a
JOIN people AS b
  ON lower(b.email) = lower(a.email)
 AND b.id > a.id
ORDER BY a.id, b.id;
```

```output
id_a | id_b | email_a         | email_b
-----+------+-----------------+----------------
1    | 2    | ada@example.com | ADA@example.com
1    | 4    | ada@example.com | ada@Example.com
2    | 4    | ADA@example.com | ada@Example.com
(3 rows)
```

Three pairs from three variants of one address — and this is where the
canonical-order trick earns its place. Reporting (1,2), (1,4) and (2,4) once
each is a review list; reporting all six directions is noise.

## Why it works

A self join is a cross product filtered by a condition, and the condition is
doing two things people usually think of as one.

The first is **matching**: `b.city = a.city` decides which rows belong
together. The second is **canonicalisation**: `b.id > a.id` decides which of
the several equivalent output rows to keep. Equality alone gives you the
matching and leaves the canonicalisation undone, which is why the naive query
returns n² rows per group rather than n(n−1)/2.

The reason an inequality is the right tool is that an unordered pair has no
natural representative — {Ada, Bruno} is one thing and the join produces two
rows for it. Imposing *any* total order on the rows picks one of those two
mechanically, with no comparison of the output to itself. That is why
`DISTINCT` is not the fix: the two rows are genuinely different rows,
differing in which name is in which column, so nothing about them is
duplicated as far as SQL is concerned.

And the quadratic cost is intrinsic rather than an implementation detail. The
number of pairs in a group of n *is* n(n−1)/2, so a query that returns them
must do that much work. The only lever is making the groups smaller, which is
why the practical advice is about the partitioning column and not about the
join.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Equality alone | Every pair twice, plus every row matched to itself | `a.id < b.id` |
| `<>` instead of `<` | Self-matches gone, mirrored duplicates remain | `<` |
| `DISTINCT` to remove the mirrors | They are different rows; `DISTINCT` cannot see them as duplicates | `<` |
| Comparing on a non-unique column | `b.name > a.name` loses pairs where two rows share a name | Compare the key |
| Not predicting n(n−1)/2 | You cannot tell correct from plausible | Work out the expected count |
| Pairing within a low-cardinality group | One huge group makes it quadratic in the whole table | Check the group sizes |

## Practice

<details><summary>Find every pair of products bought in the same order, with how many orders each pair appeared in.</summary>

```sql
SELECT pa.name AS product_a,
       pb.name AS product_b,
       COUNT(DISTINCT a.order_id) AS orders_together,
       GROUP_CONCAT(DISTINCT a.order_id) AS order_ids
FROM order_items AS a
JOIN order_items AS b
  ON b.order_id = a.order_id
 AND b.product_id > a.product_id
JOIN products AS pa ON pa.id = a.product_id
JOIN products AS pb ON pb.id = b.product_id
GROUP BY pa.name, pb.name
ORDER BY orders_together DESC, product_a, product_b;
```

```output
product_a       | product_b   | orders_together | order_ids
----------------+-------------+-----------------+----------
Mechanical keys | Mouse       | 2               | 104,112
Monitor 27in    | Monitor arm | 1               | 109
Standing desk   | Desk lamp   | 1               | 101
Standing desk   | Monitor arm | 1               | 106
(4 rows)
```

This is market-basket analysis in eleven lines, and the `b.product_id >
a.product_id` condition is the whole reason it is readable: each pair of
products appears once, named in a consistent order, so the counts are
countable.

Two things to notice.

`COUNT(DISTINCT a.order_id)` rather than `COUNT(*)`: an order containing the
same product twice on separate lines would otherwise inflate the pair count.
The sample data has one line per product per order, so both give the same
answer here — the `DISTINCT` is protecting against a schema change, not a
current bug.

And the join to `products` happens **after** the pairing, twice, once per
side. Joining first would work and would double the width of the quadratic
step; pairing on the narrow `order_items` table and decorating afterwards is
the cheaper order, which is the general shape for this kind of query.

To extend it into a recommendation query, the next step is a confidence
measure — pairs together divided by the orders containing `product_a` alone —
which is the same arithmetic as the
[percentage of total](/sql/percentage-of-total/) page.

</details>

:::keypoints
- `a.id < b.id` both excludes self-matches and removes the mirrored duplicate.
- `<>` only solves half of that, and `DISTINCT` solves neither.
- Compare a **unique** column, or pairs with equal values are lost.
- The expected pair count is n(n−1)/2 — check against it.
- Pair counts grow quadratically, so watch the size of each group.
:::
