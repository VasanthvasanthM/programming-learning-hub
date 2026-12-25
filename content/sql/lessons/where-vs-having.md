---
title: WHERE vs HAVING
description: One question decides which to use, the two cases where both are legal and give different answers, and why one of them is always slower.
kind: lesson
track: sql
block: C · Aggregation
order: 17
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: Ask whether the condition mentions an aggregate. If it does, it must be HAVING. If it does not, it belongs in WHERE — and putting it in HAVING gives the same answer while doing more work, or a different answer entirely.
faq:
  - question: Is there one rule?
    answer: Yes. Does the condition contain COUNT, SUM, AVG, MIN or MAX? HAVING. Otherwise WHERE.
  - question: Can both be in the same query?
    answer: Yes, and most real grouped queries have both. WHERE narrows the rows going in, HAVING narrows the groups coming out.
  - question: Do they ever give different answers for the same condition?
    answer: Yes, whenever the condition affects which rows are aggregated. Filtering status in WHERE excludes those rows from every total; filtering it in HAVING does not.
  - question: Which is faster?
    answer: WHERE, when both are legal, because it removes rows before the expensive grouping work rather than after.
---

```text
Does the condition mention COUNT, SUM, AVG, MIN or MAX?

    yes  ->  HAVING
    no   ->  WHERE
```

That is the whole rule. The rest of this page is why, and what goes wrong
when it is ignored.

**Which clause?**

| Your condition | Clause | Why |
| --- | --- | --- |
| On a plain column | `WHERE` | Filters rows before the work |
| On an aggregate | `HAVING` | Aggregates do not exist yet in `WHERE` |
| Both | **Both** | Each part where it belongs |
| On a column, written in `HAVING` | Legal | Same answer, more work — **or a different answer** if a join is involved |

:::warning
Case 4 is the one that bites: with a join, filtering in `HAVING` means the
unwanted rows were **already counted** into the totals.
:::

## Case 1 · only WHERE is legal

```sql
SELECT department, COUNT(*) AS people
FROM employees
WHERE salary > 90000
GROUP BY department
ORDER BY department;
```

```output
department  | people
------------+-------
Engineering | 4
Executive   | 1
Sales       | 3
(3 rows)
```

`salary` is a column of a row. The filter runs before grouping, and the
counts describe only the employees who survived it.

## Case 2 · only HAVING is legal

```sql
SELECT department, COUNT(*) AS people
FROM employees
GROUP BY department
HAVING COUNT(*) > 2
ORDER BY department;
```

```output
department  | people
------------+-------
Engineering | 4
Sales       | 3
(2 rows)
```

`COUNT(*)` does not exist until the group does. There is no way to write this
in `WHERE`.

## Case 3 · both are legal, same answer, different cost

```sql
SELECT department, COUNT(*) AS people
FROM employees
WHERE department <> 'Executive'
GROUP BY department
ORDER BY department;
```

```output
department  | people
------------+-------
Engineering | 4
Sales       | 3
Support     | 2
(3 rows)
```

```sql
SELECT department, COUNT(*) AS people
FROM employees
GROUP BY department
HAVING department <> 'Executive'
ORDER BY department;
```

```output
department  | people
------------+-------
Engineering | 4
Sales       | 3
Support     | 2
(3 rows)
```

Identical results. The first discards the Executive row before grouping; the
second builds a group for it, counts it, and throws the group away.

On ten rows that is nothing. On a hundred million rows it is a filter applied
to every row versus a filter applied after a full sort or hash — the
difference between a query that finishes and one that does not.

## Case 4 · both are legal and the answers differ

This is the one worth slowing down for.

```sql
SELECT
    c.name,
    COUNT(*) AS orders
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
WHERE o.status = 'shipped'
GROUP BY c.id, c.name
ORDER BY orders DESC, c.name;
```

```output
name        | orders
------------+-------
Ana Silva   | 3
Lin Wei     | 2
Ravi Kumar  | 1
Sam Okafor  | 1
Yuki Tanaka | 1
(5 rows)
```

```sql
SELECT
    c.name,
    COUNT(*) AS orders
FROM customers AS c
JOIN orders    AS o ON o.customer_id = c.id
GROUP BY c.id, c.name
HAVING MAX(o.status) = 'shipped'
ORDER BY orders DESC, c.name;
```

```output
name        | orders
------------+-------
Ana Silva   | 3
Lin Wei     | 3
Ravi Kumar  | 2
Yuki Tanaka | 2
Sam Okafor  | 1
(5 rows)
```

Different rows and different counts.

The first counts **shipped orders per customer**. The second counts **all
orders** for the customers whose alphabetically-last status happens to be
`shipped` — a question nobody asked, expressed by accident.

The lesson generalises: a condition in `WHERE` changes *what goes into* the
aggregate. The same condition expressed in `HAVING` can only accept or reject
a whole group, totals already computed. They are not two spellings of one
idea.

## Case 5 · the condition needs both

```sql
SELECT
    p.category,
    COUNT(*)                                   AS lines,
    ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue
FROM order_items AS oi
JOIN orders      AS o ON o.id = oi.order_id
JOIN products    AS p ON p.id = oi.product_id
WHERE o.status = 'shipped'
GROUP BY p.category
HAVING SUM(oi.quantity * oi.unit_price) > 500
ORDER BY revenue DESC;
```

```output
category    | lines | revenue
------------+-------+--------
Furniture   | 4     | 867.5
Peripherals | 6     | 554.0
(2 rows)
```

*Of the shipped order lines, which categories brought in more than 500.*
Two conditions, two clauses, and neither could do the other's job.

Reading it as a pipeline makes it obvious:

```text
join the three tables          -> every order line, with its order and product
WHERE  status = 'shipped'      -> keep only shipped lines
GROUP BY category              -> one group per category
HAVING SUM(...) > 500          -> keep only the big categories
ORDER BY revenue DESC          -> sort what is left
```

## The mistake in the other direction

```sql
SELECT
    status,
    COUNT(*) AS orders
FROM orders
WHERE id > 100
GROUP BY status
HAVING COUNT(*) >= 2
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

Both clauses, both correct. Now the same query with the conditions swapped
into the wrong places:

```sql
SELECT
    status,
    COUNT(*) AS orders
FROM orders
GROUP BY status
HAVING COUNT(*) >= 2 AND MIN(id) > 100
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

Still runs, still looks reasonable, answers a different question — *groups
whose smallest id is above 100* rather than *rows with id above 100*. Nothing
in the result says it is wrong.

## Why it works

The two clauses sit on opposite sides of the moment a row changes meaning.

Before `GROUP BY`, a row is a record and `WHERE` asks a question about that
record. After `GROUP BY`, a row is a summary and `HAVING` asks a question
about the summary. SQL could have used one keyword for both and inferred
which you meant, and some people wish it had — but then the two readings of
case 4 above would be indistinguishable in the text of the query, and one of
them is a bug.

The performance rule is a consequence, not a separate fact. Grouping is the
expensive step: it sorts or hashes every row that reaches it. A condition in
`WHERE` reduces the input to that step; the same condition in `HAVING`
reduces its output. Fewer rows in is always cheaper than fewer rows out, and
when both are legal the planner in most databases will **not** move it for
you.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| An aggregate in `WHERE` | The query errors | `HAVING` |
| A plain column condition in `HAVING` | Same answer and more work — or, with a join, a **different** answer | `WHERE` |
| Assuming the planner will optimise it | PostgreSQL pushes some conditions down; SQLite and MySQL generally do not | Write it in the right place |
| Filtering a joined table in `HAVING` | The rows are already in the totals | `WHERE`, or the join's `ON` clause |

## Practice

<details><summary>Which departments have an average salary above 100000, counting only people hired before 2023?</summary>

```sql
SELECT
    department,
    COUNT(*)           AS people,
    ROUND(AVG(salary)) AS average
FROM employees
WHERE hired_on < '2023-01-01'
GROUP BY department
HAVING AVG(salary) > 100000
ORDER BY average DESC;
```

```output
department  | people | average
------------+--------+---------
Executive   | 1      | 185000.0
Engineering | 3      | 127667.0
Sales       | 3      | 101333.0
(3 rows)
```

The hire-date test is about a person, so it goes in `WHERE` and the averages
are computed from the people who remain. Moving it to `HAVING` would average
everyone and then filter on something else entirely — and Support, whose two
members both earn 67000, would still be excluded for the right reason while
Engineering's average would quietly include a 2023 hire.

</details>

:::keypoints
- Put a condition in `WHERE` whenever it can go there — fewer rows reach the grouping.
- `HAVING` is only for conditions on aggregates.
- When both are needed, use both; they are not alternatives.
- With a join, a row filter in `HAVING` gives a genuinely different answer.
- Do not rely on the planner to move it for you.
:::
