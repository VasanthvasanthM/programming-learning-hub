---
title: NULL and IS NULL
description: Why = NULL never matches, how three-valued logic changes AND and OR, which aggregates skip nulls, and the four operators that handle them properly.
kind: lesson
track: sql
block: B · Filtering
order: 12
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: Null means "no value recorded", so any comparison with it is unknown rather than true or false. WHERE keeps only true, which is why a null row fails = and <> alike and why IS NULL is the only test that works.
faq:
  - question: Why does = NULL return nothing?
    answer: Because comparing with an unknown value gives unknown, and WHERE discards unknown. Use IS NULL, which tests for the absence itself rather than comparing.
  - question: Is null the same as zero or an empty string?
    answer: No. Zero is a known quantity and an empty string is a known string. Null is the absence of any value, and all three behave differently.
  - question: Do aggregates ignore nulls?
    answer: Yes, all of them except COUNT(*). SUM, AVG, MIN and MAX skip nulls entirely, which means AVG divides by the count of non-null values.
  - question: Should columns be nullable?
    answer: Only when "unknown" or "not applicable" is a real state for that fact. Defaulting everything to NOT NULL removes a whole class of bug.
---

```sql
SELECT name, country FROM customers WHERE country = NULL;
```

```output
name | country
-----+--------
(0 rows)
```

Zero rows, and there is definitely a customer with no country. `= NULL` can
never match anything — not even a null.

```sql
SELECT name, country FROM customers WHERE country IS NULL;
```

```output
name       | country
-----------+--------
Tom Becker | NULL
(1 row)
```

`NULL` is not a value. It is the **absence** of one, and it makes SQL's logic
three-valued: `TRUE`, `FALSE`, `UNKNOWN`.

| Expression | Result |
| --- | --- |
| `NULL = NULL` | `UNKNOWN` — never true |
| `NULL <> 'a'` | `UNKNOWN` — so the row is dropped |
| `1 + NULL` | `NULL` |
| `'a' \|\| NULL` | `NULL` |
| `COUNT(col)` | Skips nulls |
| `AVG(col)` | Divides by the **non-null** count |

**The four tools**

| Need | Use |
| --- | --- |
| Is it null? | `IS NULL` / `IS NOT NULL` |
| A substitute value | `COALESCE(col, fallback)` |
| Null when two values match | `NULLIF(a, b)` |
| Null-safe equality | `IS DISTINCT FROM` |

## Null is not a value, it is the absence of one

```sql
SELECT
    NULL = NULL      AS null_equals_null,
    NULL <> NULL     AS null_differs,
    NULL IS NULL     AS is_null,
    NULL = 0         AS equals_zero,
    NULL = ''        AS equals_empty;
```

```output
null_equals_null | null_differs | is_null | equals_zero | equals_empty
-----------------+--------------+---------+-------------+-------------
NULL             | NULL         | 1       | NULL        | NULL
(1 row)
```

Every comparison returned **nothing at all** — not `0`, not `1`, but null,
which the runner prints as `NULL`. Only `IS NULL` produced a real answer.

That is the whole rule. A comparison asks "are these two values the same",
and when one of them is not a value, there is no honest answer.

## Three-valued logic

```sql
SELECT
    1 AND NULL      AS true_and_null,
    0 AND NULL      AS false_and_null,
    1 OR  NULL      AS true_or_null,
    0 OR  NULL      AS false_or_null,
    NOT NULL        AS not_null;
```

```output
true_and_null | false_and_null | true_or_null | false_or_null | not_null
--------------+----------------+--------------+---------------+---------
NULL          | 0              | 1            | NULL          | NULL
(1 row)
```

Two of those five resolved. `0 AND NULL` is **false**, because a false in an
`AND` settles it no matter what the other side is. `1 OR NULL` is **true**,
for the mirror reason. The rest stay unknown.

This is why `NOT IN` empties a result and `IN` does not — one is an `AND`
chain, the other an `OR` chain.

## Nulls in arithmetic and text

```sql
SELECT
    5 + NULL              AS addition,
    5 * NULL              AS multiplication,
    'abc' || NULL         AS concatenation,
    LENGTH(NULL)          AS length,
    UPPER(NULL)           AS upper;
```

```output
addition | multiplication | concatenation | length | upper
---------+----------------+---------------+--------+------
NULL     | NULL           | NULL          | NULL   | NULL
(1 row)
```

Null propagates. Any arithmetic or string operation involving a null produces
a null — which means one missing value can turn an entire computed column
into nulls.

```sql
SELECT
    name,
    country,
    'from ' || country                        AS unguarded,
    'from ' || COALESCE(country, 'somewhere')  AS guarded
FROM customers
WHERE id IN (5, 6)
ORDER BY id;
```

```output
name          | country | unguarded   | guarded
--------------+---------+-------------+---------------
Mia Johansson | Sweden  | from Sweden | from Sweden
Tom Becker    | NULL    | NULL        | from somewhere
(2 rows)
```

## Aggregates skip nulls

```sql
SELECT
    COUNT(*)        AS all_rows,
    COUNT(country)  AS with_country,
    COUNT(DISTINCT country) AS distinct_countries
FROM customers;
```

```output
all_rows | with_country | distinct_countries
---------+--------------+-------------------
8        | 7            | 7
(1 row)
```

`COUNT(*)` counts rows. `COUNT(column)` counts **non-null values**. The gap
between them is the number of nulls, which makes that pair a quick data-
quality check.

It matters most for averages:

```sql setup
CREATE TABLE scores (
    id    INTEGER PRIMARY KEY,
    pupil TEXT    NOT NULL,
    mark  INTEGER
);
INSERT INTO scores (id, pupil, mark) VALUES
    (1, 'Ana',  80),
    (2, 'Ravi', 60),
    (3, 'Lin',  NULL),
    (4, 'Sam',  40);
```

```sql
SELECT
    COUNT(*)                        AS pupils,
    COUNT(mark)                     AS sat_the_test,
    SUM(mark)                       AS total,
    AVG(mark)                       AS average_of_marks,
    SUM(mark) * 1.0 / COUNT(*)      AS average_per_pupil,
    AVG(COALESCE(mark, 0))          AS average_counting_absent_as_zero
FROM scores;
```

```output
pupils | sat_the_test | total | average_of_marks | average_per_pupil | average_counting_absent_as_zero
-------+--------------+-------+------------------+-------------------+--------------------------------
4      | 3            | 180   | 60.0             | 45.0              | 45.0
(1 row)
```

Three different "averages" from one table, and they mean three different
things. `AVG(mark)` divides by 3 because it ignored Lin; the other two divide
by 4. Which is correct depends on whether a missing mark means *did not sit
the test* or *scored nothing* — and the database cannot know, which is why it
refuses to guess.

## The four tools

```sql
SELECT
    name,
    country,
    COALESCE(country, 'unknown')       AS coalesced,
    IFNULL(country, 'unknown')         AS ifnull_sqlite,
    NULLIF(country, 'Sweden')          AS nullif_sweden,
    CASE WHEN country IS NULL THEN 'missing' ELSE country END AS case_form
FROM customers
WHERE id IN (5, 6)
ORDER BY id;
```

```output
name          | country | coalesced | ifnull_sqlite | nullif_sweden | case_form
--------------+---------+-----------+---------------+---------------+----------
Mia Johansson | Sweden  | Sweden    | Sweden        | NULL          | Sweden
Tom Becker    | NULL    | unknown   | unknown       | NULL          | missing
(2 rows)
```

- **`COALESCE(a, b, c)`** returns the first non-null argument. Standard,
  works everywhere, takes any number of arguments.
- **`IFNULL(a, b)`** is the two-argument SQLite and MySQL spelling. Oracle
  calls it `NVL`, SQL Server `ISNULL`. Prefer `COALESCE` for portability.
- **`NULLIF(a, b)`** returns null when the two are equal — useful for turning
  a sentinel such as `''` or `-1` back into a real null.
- **`CASE WHEN … IS NULL`** when the replacement needs logic.

## IS DISTINCT FROM

```sql
SELECT
    name,
    country,
    country IS NOT 'Japan' AS sqlite_is_not
FROM customers
WHERE id IN (6, 7)
ORDER BY id;
```

```output
name        | country | sqlite_is_not
------------+---------+--------------
Tom Becker  | NULL    | 1
Yuki Tanaka | Japan   | 0
(2 rows)
```

A null-safe inequality: it treats null as a comparable value and returns a
real true or false. The spellings differ and this is one place they differ a
lot:

```text
standard, PostgreSQL   a IS DISTINCT FROM b
SQLite                 a IS NOT b
MySQL                  NOT (a <=> b)
SQL Server             no equivalent; use EXCEPT or an explicit OR
```

## Nulls in keys and constraints

```sql
SELECT
    COUNT(*) AS employees,
    COUNT(manager_id) AS have_a_manager
FROM employees;
```

```output
employees | have_a_manager
----------+---------------
10        | 9
(1 row)
```

A `UNIQUE` constraint allows **many** nulls in most databases, because two
unknowns are not provably equal. A `PRIMARY KEY` forbids them. A nullable
foreign key means "this relationship is optional" — exactly what Dana Reed's
null `manager_id` says.

## Why it works

SQL's logic has three values because its data model admits a third state.

A column holds either a value or the fact that no value was recorded. Once
that second state exists, a comparison has three possible outcomes rather
than two, and every operator has to say what it does with the third. `WHERE`
keeps only true. `AND` and `OR` follow the table above. Aggregates skip it.
`DISTINCT` and `GROUP BY` treat nulls as equal to each other, because they
are grouping rather than comparing.

Those rules are consistent, and they are not intuitive, which is why nulls
cause more wrong SQL answers than anything else. The deepest fix is not
remembering the rules — it is **having fewer nullable columns**. Every
nullable column is a question the schema is refusing to answer, and the cost
of that refusal is paid in every query that touches it.

Use `NOT NULL` by default. Allow null only where "unknown" or "not
applicable" is a genuine, meaningful state for that fact — a customer who has
not told you their country, an employee at the top of the tree.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `= NULL` or `<> NULL` | Never match anything | `IS NULL` / `IS NOT NULL` |
| `NOT IN` against a nullable subquery | Silently returns **nothing** | `NOT EXISTS`, or exclude nulls |
| Expecting `<>` to include nulls | It does not | `OR col IS NULL` |
| Assuming `AVG` divides by the row count | It divides by the non-null count | Decide which you want |
| `''` or `-1` instead of null | Every query must now know the sentinel, and `AVG` includes it | Use null |
| Columns nullable by default | Nulls spread through every later query | Constrain at the schema |

## Practice

<details><summary>List every customer with a usable country label, and flag which ones were missing.</summary>

```sql
SELECT
    name,
    COALESCE(country, 'not supplied') AS country,
    country IS NULL                   AS was_missing
FROM customers
ORDER BY was_missing DESC, name;
```

```output
name          | country      | was_missing
--------------+--------------+------------
Tom Becker    | not supplied | 1
Ana Silva     | Portugal     | 0
Lin Wei       | Singapore    | 0
Mia Johansson | Sweden       | 0
Omar Haddad   | Egypt        | 0
Ravi Kumar    | India        | 0
Sam Okafor    | Nigeria      | 0
Yuki Tanaka   | Japan        | 0
(8 rows)
```

`country IS NULL` is a real boolean, so it can be selected and sorted on —
which is also the portable trick for controlling where nulls land in an
`ORDER BY`.

</details>

:::keypoints
- `NULL` is the absence of a value, so no comparison with it is ever true.
- SQL logic is three-valued, and only `TRUE` rows survive a `WHERE`.
- Any arithmetic or concatenation involving null produces null.
- Aggregates skip nulls, which is why `AVG` and `COUNT(col)` can surprise you.
- `NOT IN` with a nullable subquery is the classic silent-empty-result bug.
:::
