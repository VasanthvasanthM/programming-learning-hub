---
title: LIMIT and OFFSET — taking a few rows
description: Returning the first few rows, paging through results, why OFFSET gets slower the deeper you go, and the pagination bug that skips records.
kind: lesson
track: sql
block: A · Getting started
order: 5
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: LIMIT caps how many rows come back and OFFSET skips some first. Both are meaningless without a total ORDER BY, and OFFSET gets slower the further in you go because the database still has to produce and discard every skipped row.
faq:
  - question: Is LIMIT standard SQL?
    answer: Not originally. LIMIT works in SQLite, PostgreSQL and MySQL; SQL Server uses TOP or OFFSET FETCH; Oracle uses FETCH FIRST. The standard spelling is OFFSET n ROWS FETCH NEXT m ROWS ONLY.
  - question: Why does page 2 repeat a row from page 1?
    answer: Because the sort was not total. Rows that tie can swap between the two queries. Add a unique column as the final sort key.
  - question: Is OFFSET slow?
    answer: It gets slower the larger it is. OFFSET 100000 makes the database generate and throw away 100000 rows. Keyset pagination avoids that.
  - question: Can I use LIMIT in an UPDATE or DELETE?
    answer: In MySQL and SQLite yes, in PostgreSQL no. Where it is unsupported, filter on a subquery that selects the ids you want.
---

```sql
SELECT name, price FROM products ORDER BY price DESC LIMIT 3;
```

```output
name            | price
----------------+------
Standing desk   | 320.0
Monitor 27in    | 240.0
Mechanical keys | 110.0
(3 rows)
```

Three rows out of six. The database still had to decide the order of all six
before it could know which three come first — `LIMIT` caps the output, not
the work.

:::syntax
```sql
SELECT columns FROM table
ORDER BY unique_column
LIMIT 10 OFFSET 20;
```
:::

:::warning
`LIMIT` without `ORDER BY` returns **undefined** rows — and it usually looks
fine in testing. The sort key must also be unique, or paging duplicates and
skips rows.
:::

| Dialect | Syntax |
| --- | --- |
| SQLite, PostgreSQL, MySQL | `LIMIT n OFFSET m` |
| SQL Server | `OFFSET m ROWS FETCH NEXT n ROWS ONLY` |
| Oracle | `FETCH FIRST n ROWS ONLY` |

## LIMIT needs ORDER BY to mean anything

```sql
SELECT name FROM products LIMIT 2;
```

```output
name
-------------
Standing desk
Desk lamp
(2 rows)
```

Two rows came back, and *which* two is not defined. On this tiny table they
look like the first two inserted. Add an index, grow the table or change
database and they may not be.

**`LIMIT` without `ORDER BY` is a query whose answer the database is free to
change.** It is only acceptable when you genuinely do not care which rows you
get — sampling, or checking a table is not empty.

## OFFSET skips

```sql
SELECT name, salary FROM employees ORDER BY salary DESC, id LIMIT 3;
```

```output
name           | salary
---------------+-------
Dana Reed      | 185000
Mei Chen       | 140000
Sara Lindqvist | 128000
(3 rows)
```

```sql
SELECT name, salary FROM employees ORDER BY salary DESC, id LIMIT 3 OFFSET 3;
```

```output
name        | salary
------------+-------
Paul Mensah | 120000
Arjun Nair  | 115000
Tariq Aziz  | 98000
(3 rows)
```

```sql
SELECT name, salary FROM employees ORDER BY salary DESC, id LIMIT 3 OFFSET 6;
```

```output
name        | salary
------------+-------
Ines Costa  | 92000
Jon Alvarez | 92000
Nia Mwangi  | 67000
(3 rows)
```

Three pages, no overlaps and no gaps — because the sort is **total**. `id` is
unique, so there is exactly one correct ordering and every page is a clean
slice of it.

## The pagination bug

Drop the tie-breaker and the same three queries can go wrong:

```sql
SELECT name, salary FROM employees ORDER BY salary DESC LIMIT 4;
```

```output
name           | salary
---------------+-------
Dana Reed      | 185000
Mei Chen       | 140000
Sara Lindqvist | 128000
Paul Mensah    | 120000
(4 rows)
```

```sql
SELECT name, salary FROM employees ORDER BY salary DESC LIMIT 4 OFFSET 4;
```

```output
name        | salary
------------+-------
Arjun Nair  | 115000
Tariq Aziz  | 98000
Ines Costa  | 92000
Jon Alvarez | 92000
(4 rows)
```

Here the pages happen to be clean, because SQLite produced a consistent order
twice in a row. Nothing guarantees that. Four employees are involved in
salary ties, and if the two queries break a tie differently — which a
different plan, a new index or a concurrent insert can cause — a row appears
on both pages and another appears on neither.

The reader never sees an error. They see a list that is quietly missing
someone.

**Always end `ORDER BY` with a unique column** when you are paging.

## OFFSET gets slower

`OFFSET 100000` does not jump to row 100,001. The database produces the first
100,000 rows in order and throws them away.

```sql
SELECT name FROM employees ORDER BY id LIMIT 2 OFFSET 8;
```

```output
name
-----------
Nia Mwangi
Leo Fischer
(2 rows)
```

At this size it is free. At a million rows, page 5,000 of a list costs five
thousand pages of work to produce two rows, and every page gets slower than
the one before.

## Keyset pagination

The fix is to remember **where you were** rather than how many you skipped.

```sql
SELECT id, name, salary FROM employees ORDER BY id LIMIT 3;
```

```output
id | name        | salary
---+-------------+-------
1  | Dana Reed   | 185000
2  | Paul Mensah | 120000
3  | Ines Costa  | 92000
(3 rows)
```

```sql
SELECT id, name, salary FROM employees WHERE id > 3 ORDER BY id LIMIT 3;
```

```output
id | name        | salary
---+-------------+-------
4  | Jon Alvarez | 92000
5  | Mei Chen    | 140000
6  | Arjun Nair  | 115000
(3 rows)
```

The second query passes the last id from the first. It reads three rows
however deep you are, because an index on `id` can jump straight there.

With a non-unique sort key you need both columns in the comparison:

```sql
SELECT name, salary, id
FROM employees
WHERE (salary, id) < (92000, 3)
ORDER BY salary DESC, id
LIMIT 3;
```

```output
name        | salary | id
------------+--------+---
Nia Mwangi  | 67000  | 9
Leo Fischer | 67000  | 10
(2 rows)
```

That row-value comparison is supported by SQLite, PostgreSQL and MySQL 8. It
means *everything that sorts after (92000, 3)* in a single condition, which is
far easier to get right than writing the `OR` form by hand.

The trade is that keyset pagination gives you "next" and "previous" but not
"jump to page 400" — which is usually fine, because nobody goes to page 400.

## Dialect

```text
SQLite, PostgreSQL, MySQL   SELECT ... LIMIT 10 OFFSET 20
SQL Server                  SELECT TOP 10 ...
                            ORDER BY x OFFSET 20 ROWS FETCH NEXT 10 ROWS ONLY
Oracle 12c+                 ORDER BY x OFFSET 20 ROWS FETCH FIRST 10 ROWS ONLY
MySQL shorthand             LIMIT 20, 10      -- offset first, confusingly
```

The `OFFSET … FETCH` form is the one in the SQL standard and works in
PostgreSQL, SQL Server and Oracle.

## Why it works

`LIMIT` is the last step in the whole pipeline — after `FROM`, `WHERE`,
`GROUP BY`, `HAVING`, `SELECT` and `ORDER BY`. That position is what makes it
both useful and misunderstood.

Useful, because a good planner can push the limit down into the sort: if you
want ten rows, it can keep a ten-row heap while scanning instead of sorting
the whole table. That is why `LIMIT` with an index on the sort column is
genuinely cheap, and why it is not simply "run the query, then cut".

Misunderstood, because the cut happens **after** the order is decided. If two
orderings of the result are both valid — which is exactly what a non-total
sort means — then two different sets of ten rows are both correct answers,
and the database owes you nothing. Adding a unique final sort key removes the
ambiguity and makes the answer a function of the data rather than of the plan.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `LIMIT` without `ORDER BY` | Undefined rows, and it looks fine in testing | Always order first |
| `ORDER BY` with no unique tie-breaker when paging | Duplicated and skipped rows, silently | Add the primary key as the last sort key |
| Deep `OFFSET` on a large table | Linear cost per page | Keyset pagination |
| Expecting `LIMIT` to reduce the work | With no usable index it still sorts everything | Index the sort column |
| Assuming the syntax is portable | `LIMIT` is not in the standard | Check your dialect |

## Practice

<details><summary>The three highest-paid employees, repeatably, with the result identical on every run.</summary>

```sql
SELECT name, salary, id
FROM employees
ORDER BY salary DESC, id ASC
LIMIT 3;
```

```output
name           | salary | id
---------------+--------+---
Dana Reed      | 185000 | 1
Mei Chen       | 140000 | 5
Sara Lindqvist | 128000 | 7
(3 rows)
```

`salary DESC` answers the question; `id ASC` makes the answer unique. Without
the second key the third row is contestable the moment two people tie at that
salary — and in this table two pairs already do.

</details>

:::keypoints
- `LIMIT` only means something alongside `ORDER BY`.
- The sort must be **total** — add a unique column, or paging breaks silently.
- `OFFSET` makes the database walk and discard, so deep pages get slower.
- Keyset pagination ("where id > the last one I saw") stays fast at any depth.
- The syntax is dialect-specific; `LIMIT` is not standard SQL.
:::
