---
title: Subqueries in WHERE
description: Filtering against the result of another query, the four operators that take a set, and why ALL and ANY are worth knowing even if you never write them.
kind: lesson
track: sql
block: E · Subqueries and CTEs
order: 28
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A subquery in WHERE lets one query's result decide which rows another returns. IN and EXISTS cover almost every case; ALL and ANY cover comparisons against a whole set, and both have null behaviour worth seeing once.
faq:
  - question: When does the subquery run?
    answer: If it references nothing from the outer query it runs once. If it is correlated it conceptually runs per row, though planners often rewrite it into a join.
  - question: Does SQLite support ALL and ANY?
    answer: No. The grammar has no ALL/ANY subquery quantifier and the parser fails at the keyword. PostgreSQL, MySQL, SQL Server and Oracle all support them; write the aggregate equivalent for portability.
  - question: Why does ALL against an empty set match everything?
    answer: Because "every member satisfies this" is vacuously true when there are no members. The MAX-subquery equivalent returns null instead and matches nothing, which is usually what you wanted.
  - question: Should I use a subquery or a join here?
    answer: A subquery when you are filtering and want no columns from the other table. A join when you need its columns. See the join vs subquery page.
---

```sql
SELECT name, salary
FROM employees
WHERE salary > (SELECT AVG(salary) FROM employees)
ORDER BY salary DESC;
```

```output
name           | salary
---------------+-------
Dana Reed      | 185000
Mei Chen       | 140000
Sara Lindqvist | 128000
Paul Mensah    | 120000
Arjun Nair     | 115000
(5 rows)
```

The subquery produces a value; the outer query filters against it. Nothing
from `employees` is duplicated and no join is needed.

| Form | Takes | Use for |
| --- | --- | --- |
| `col IN (SELECT ...)` | One column | Membership in a set |
| `NOT IN (SELECT ...)` | One column | **Unsafe with nulls** — prefer `NOT EXISTS` |
| `EXISTS (SELECT 1 ...)` | A correlated query | "Is there at least one?" |
| `col > ALL (...)` | One column | Greater than every value |
| `col > ANY (...)` | One column | Greater than at least one |

:::note
SQLite does not support `ALL` and `ANY`. The portable equivalents are
`> (SELECT MAX(...))` and `> (SELECT MIN(...))` — and they behave **better** on
an empty subquery.
:::

## Against a set

```sql
SELECT name, department
FROM employees
WHERE department IN (
    SELECT department
    FROM employees
    GROUP BY department
    HAVING COUNT(*) >= 3
)
ORDER BY department, name;
```

```output
name           | department
---------------+------------
Arjun Nair     | Engineering
Mei Chen       | Engineering
Sara Lindqvist | Engineering
Tariq Aziz     | Engineering
Ines Costa     | Sales
Jon Alvarez    | Sales
Paul Mensah    | Sales
(7 rows)
```

*Everyone in a department with three or more people.* The inner query answers
"which departments", the outer uses that answer as a filter.

This is the shape that justifies subqueries: the inner question is a
different question, with its own grouping, and forcing it into a join would
mean a derived table anyway.

## EXISTS, with correlation

```sql
SELECT c.name
FROM customers AS c
WHERE EXISTS (
    SELECT 1 FROM orders AS o
    WHERE o.customer_id = c.id
      AND o.status = 'cancelled'
)
ORDER BY c.name;
```

```output
name
-----------
Ravi Kumar
Yuki Tanaka
(2 rows)
```

`EXISTS` tests whether the subquery returns **any** row. What it returns is
irrelevant, which is why `SELECT 1` is conventional — writing `SELECT *` is
equally valid and no slower, since nothing is read.

The subquery references `c.id`, so it is correlated: a different question per
outer row.

## ALL and ANY — and what SQLite does with them

Standard SQL has two quantifiers for comparing a value against a whole set.
`> ALL (…)` means greater than every member; `> ANY (…)` means greater than
at least one.

```sql
SELECT name, salary
FROM employees
WHERE salary > ALL (SELECT salary FROM employees WHERE department = 'Support')
ORDER BY salary;
```

```output
Error: near "ALL": syntax error
```

**SQLite does not implement them.** Not a restriction on this dataset, not a
version issue — the grammar has no `ALL`/`ANY` subquery quantifier, and the
parser fails at the keyword.

| Database | `> ALL` / `> ANY` |
| --- | --- |
| PostgreSQL | yes |
| MySQL | yes |
| SQL Server | yes |
| Oracle | yes |
| SQLite | **no** |

That matters more than it looks, because SQLite is what a great many people
reach for to try SQL out. A query copied from a tutorial into SQLite fails
here with a syntax error that says nothing about the real reason.

## The portable equivalents

Every `ALL`/`ANY` comparison can be written with an aggregate, and the
aggregate form works everywhere:

```text
x >  ALL (SELECT c FROM t)    ->    x >  (SELECT MAX(c) FROM t)
x <  ALL (SELECT c FROM t)    ->    x <  (SELECT MIN(c) FROM t)
x >  ANY (SELECT c FROM t)    ->    x >  (SELECT MIN(c) FROM t)
x <  ANY (SELECT c FROM t)    ->    x <  (SELECT MAX(c) FROM t)
x =  ANY (SELECT c FROM t)    ->    x IN (SELECT c FROM t)
x <> ALL (SELECT c FROM t)    ->    x NOT IN (SELECT c FROM t)
```

```sql
SELECT name, department, salary
FROM employees
WHERE salary > (SELECT MAX(salary) FROM employees WHERE department = 'Support')
ORDER BY salary;
```

```output
name           | department  | salary
---------------+-------------+-------
Ines Costa     | Sales       | 92000
Jon Alvarez    | Sales       | 92000
Tariq Aziz     | Engineering | 98000
Arjun Nair     | Engineering | 115000
Paul Mensah    | Sales       | 120000
Sara Lindqvist | Engineering | 128000
Mei Chen       | Engineering | 140000
Dana Reed      | Executive   | 185000
(8 rows)
```

Everyone who earns more than **everybody** in Support — the `> ALL` question,
answered portably.

```sql
SELECT name, department, salary
FROM employees
WHERE salary > (SELECT MIN(salary) FROM employees WHERE department = 'Engineering')
ORDER BY salary;
```

```output
name           | department  | salary
---------------+-------------+-------
Arjun Nair     | Engineering | 115000
Paul Mensah    | Sales       | 120000
Sara Lindqvist | Engineering | 128000
Mei Chen       | Engineering | 140000
Dana Reed      | Executive   | 185000
(5 rows)
```

More than **at least one** Engineering salary, which is the `> ANY` question.

The last two rows of the table are the ones everybody already writes: `= ANY`
is exactly `IN`, and `<> ALL` is exactly `NOT IN`. Those two spellings
survive in SQLite precisely because they have their own keywords.

## The empty set, and why the workaround is safer

```sql
SELECT
    (SELECT COUNT(*) FROM employees
     WHERE salary > (SELECT MAX(salary) FROM employees WHERE department = 'Marketing')) AS vs_empty_max,
    (SELECT COUNT(*) FROM employees) AS everyone;
```

```output
vs_empty_max | everyone
-------------+---------
0            | 10
(1 row)
```

There is no Marketing department, so `MAX` over an empty set returns null,
every comparison against it is unknown, and **no rows match**.

Now consider what the standard operator would have done. `> ALL` over an
empty set is **vacuously true** — the claim "greater than every member" has
no counterexample when there are no members — so it would have matched
**everyone**, all ten.

That is a genuine trap in the databases that support it: a filter that
silently stops filtering when its subquery comes back empty. The aggregate
workaround fails closed instead of open, which for a filter is almost always
the safer direction.

Nulls bite the same way:

```sql
SELECT
    (SELECT COUNT(*) FROM employees
     WHERE id > (SELECT MAX(manager_id) FROM employees)) AS with_nulls_present,
    (SELECT COUNT(*) FROM employees
     WHERE id > (SELECT MAX(manager_id) FROM employees WHERE manager_id IS NOT NULL)) AS nulls_excluded;
```

```output
with_nulls_present | nulls_excluded
-------------------+---------------
1                  | 1
(1 row)
```

`MAX` ignores nulls, so both agree here — which is itself the point.
`> ALL (SELECT manager_id …)` would have been defeated by the single null, in
exactly the way `NOT IN` is, because `ALL` needs **every** comparison to be
true and a comparison against null is never true.

**This is why `EXISTS` is the recommended default for set membership and an
aggregate subquery for set comparison.** Both are two-valued tests with no
empty-set surprise.

## Subquery on the other side

```sql
SELECT name, price
FROM products
WHERE (SELECT AVG(price) FROM products) < price
ORDER BY price;
```

```output
name          | price
--------------+------
Monitor 27in  | 240.0
Standing desk | 320.0
(2 rows)
```

Legal, and harder to read. Put the column on the left; every SQL reader
expects it there.

## Why it works

`WHERE` evaluates a predicate per row, and a subquery is just another way to
produce a value or a set for that predicate to use.

The division into **uncorrelated** and **correlated** is the one that
matters. An uncorrelated subquery mentions nothing from the outer query, so
its result is a constant for the whole statement: the planner runs it once,
usually before anything else, and substitutes the value or builds a lookup
structure from the set.

A correlated subquery references the outer row, so it is logically a new
question per row. Planners work hard to **decorrelate** those into joins or
semijoins, because a per-row execution is linear in the outer table. Whether
they succeed depends on the shape — `EXISTS` with a simple equality
correlates cleanly and is nearly always rewritten; a correlated subquery
containing `LIMIT` or a window function often cannot be.

`ALL` and `ANY` are defined by expansion, exactly like `NOT IN` and `IN`:
`x > ALL (s)` is a conjunction over every member and `x > ANY (s)` a
disjunction. Both the empty-set results and the null results fall straight
out of that, with no special case needed — an empty `AND` chain is true, an
empty `OR` chain is false, and one unknown poisons a conjunction while
leaving a disjunction alone.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `NOT IN` against a nullable subquery | Empty result, no error | `NOT EXISTS` |
| `ALL` against a possibly-empty subquery | Matches **everything** | The `MAX`/`MIN` form matches nothing instead |
| A correlated subquery over a large outer table with no index | One scan per row | Index the correlated column |
| Returning several columns to `IN` | It takes one | Row values, or `EXISTS` |
| `= ANY` instead of `IN` | Identical where supported, unfamiliar, and a syntax error on SQLite | `IN` |

## Practice

<details><summary>Which products cost more than every product in the Peripherals category?</summary>

```sql
SELECT name, category, price
FROM products
WHERE price > (SELECT MAX(price) FROM products WHERE category = 'Peripherals')
ORDER BY price;
```

```output
name          | category  | price
--------------+-----------+------
Monitor 27in  | Displays  | 240.0
Standing desk | Furniture | 320.0
(2 rows)
```

Written with `MAX` rather than `> ALL`, which is both portable and safer.

Consider what each form does if `Peripherals` is renamed tomorrow. The `MAX`
version compares against null, matches nothing, and the report is visibly
empty. The `> ALL` version — on a database that supports it — is vacuously
true and returns **every** product, as a filter that silently stopped
filtering. An empty report gets investigated; a complete one does not.

</details>

:::keypoints
- `IN` tests membership; `EXISTS` tests whether a correlated query finds anything.
- `NOT IN` with any null in the subquery returns nothing at all.
- `ALL` and `ANY` are not portable, and behave oddly on an empty subquery.
- `> (SELECT MAX(...))` is the portable, better-behaved replacement for `> ALL`.
- A correlated subquery runs per outer row, so the correlated column wants an index.
:::
