---
title: Self join — joining a table to itself
description: Pairing rows within one table, why aliases become mandatory, finding duplicates and pairs, and the hierarchy that needs a recursive query instead.
kind: lesson
track: sql
block: D · Joins
order: 24
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A self join lists the same table twice under different aliases and joins one copy to the other. It is how you walk a parent-child relationship, compare rows to each other, or find pairs — and it needs a LEFT JOIN wherever the parent can be absent.
faq:
  - question: Why are aliases required?
    answer: Because both copies are the same table name, so every column reference would be ambiguous. The aliases are what make them two distinct things.
  - question: Why does my top-level row disappear?
    answer: Because its parent column is null, so an inner join finds no match. Use a LEFT JOIN to keep it.
  - question: How do I avoid each pair appearing twice?
    answer: Add a condition like a.id < b.id. Without it you get both (x, y) and (y, x), plus every row paired with itself.
  - question: Can a self join walk a whole hierarchy?
    answer: Only to a fixed depth — one join per level. For an arbitrary depth you need a recursive CTE, which is in the next block.
---

```sql
SELECT
    e.name AS employee,
    m.name AS manager
FROM employees AS e
JOIN employees AS m ON m.id = e.manager_id
ORDER BY e.id;
```

```output
employee       | manager
---------------+------------
Paul Mensah    | Dana Reed
Ines Costa     | Paul Mensah
Jon Alvarez    | Paul Mensah
Mei Chen       | Dana Reed
Arjun Nair     | Mei Chen
Sara Lindqvist | Mei Chen
Tariq Aziz     | Mei Chen
Nia Mwangi     | Dana Reed
Leo Fischer    | Nia Mwangi
(9 rows)
```

One table, listed twice, under two aliases. `e` is the employee and `m` is
the manager, and the join condition says *the manager's id equals this
employee's manager_id*.

Nine rows from ten employees. Dana Reed is missing — her `manager_id` is
null, so the inner join found nothing to pair her with.

A self-join joins a table to **itself**, so the two aliases are mandatory —
they are what tell the two copies apart.

:::syntax
```sql
FROM employees AS e
LEFT JOIN employees AS m ON e.manager_id = m.id
```
:::

| Want | Condition |
| --- | --- |
| Keep rows with no parent (the root) | `LEFT JOIN` |
| Exclude a row matching itself | `a.id <> b.id` |
| Each pair **once**, not twice | `a.id < b.id` |
| An unknown depth | A recursive CTE, not repeated joins |

## The aliases are mandatory

```sql
SELECT employees.name, employees.name
FROM employees
JOIN employees ON employees.id = employees.manager_id
LIMIT 1;
```

```output
Error: ambiguous column name: employees.name
```

Without aliases, `employees.id` could mean either copy and the query cannot
be parsed. The aliases are not a convenience here — they are what makes the
two copies distinguishable.

## LEFT JOIN keeps the root

```sql
SELECT
    e.name                        AS employee,
    COALESCE(m.name, '(nobody)')  AS manager
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
ORDER BY e.id;
```

```output
employee       | manager
---------------+------------
Dana Reed      | (nobody)
Paul Mensah    | Dana Reed
Ines Costa     | Paul Mensah
Jon Alvarez    | Paul Mensah
Mei Chen       | Dana Reed
Arjun Nair     | Mei Chen
Sara Lindqvist | Mei Chen
Tariq Aziz     | Mei Chen
Nia Mwangi     | Dana Reed
Leo Fischer    | Nia Mwangi
(10 rows)
```

All ten. Any hierarchy has a root with no parent, so **a self join over a
hierarchy almost always wants `LEFT JOIN`** — the inner version silently
loses the top of the tree, which is usually the row you most wanted.

## Two levels

```sql
SELECT
    e.name                           AS employee,
    COALESCE(m.name, '-')            AS manager,
    COALESCE(g.name, '-')            AS managers_manager
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
LEFT JOIN employees AS g ON g.id = m.manager_id
ORDER BY e.id;
```

```output
employee       | manager     | managers_manager
---------------+-------------+-----------------
Dana Reed      | -           | -
Paul Mensah    | Dana Reed   | -
Ines Costa     | Paul Mensah | Dana Reed
Jon Alvarez    | Paul Mensah | Dana Reed
Mei Chen       | Dana Reed   | -
Arjun Nair     | Mei Chen    | Dana Reed
Sara Lindqvist | Mei Chen    | Dana Reed
Tariq Aziz     | Mei Chen    | Dana Reed
Nia Mwangi     | Dana Reed   | -
Leo Fischer    | Nia Mwangi  | Dana Reed
(10 rows)
```

Each level of the hierarchy costs one more join. Three levels, three aliases.

This is also the limit of the technique: you must know the depth when you
write the query. An organisation chart of unknown depth needs a **recursive
CTE**, which block E covers.

## Counting direct reports

```sql
SELECT
    m.name                 AS manager,
    COUNT(e.id)            AS direct_reports
FROM employees AS m
LEFT JOIN employees AS e ON e.manager_id = m.id
GROUP BY m.id, m.name
ORDER BY direct_reports DESC, m.name;
```

```output
manager        | direct_reports
---------------+---------------
Dana Reed      | 3
Mei Chen       | 3
Paul Mensah    | 2
Nia Mwangi     | 1
Arjun Nair     | 0
Ines Costa     | 0
Jon Alvarez    | 0
Leo Fischer    | 0
Sara Lindqvist | 0
Tariq Aziz     | 0
(10 rows)
```

The aliases have swapped roles: `m` is now the one being counted and `e` the
reports. `COUNT(e.id)` rather than `COUNT(*)`, so the people who manage
nobody show `0` rather than `1` — the same left-join counting rule as
before.

## Comparing rows to each other

A self join is not only for hierarchies. It pairs rows for any reason.

```sql
SELECT
    a.name AS person,
    b.name AS same_salary_as,
    a.salary
FROM employees AS a
JOIN employees AS b
  ON b.salary = a.salary
 AND b.id <> a.id
ORDER BY a.salary DESC, a.name;
```

```output
person      | same_salary_as | salary
------------+----------------+-------
Ines Costa  | Jon Alvarez    | 92000
Jon Alvarez | Ines Costa     | 92000
Leo Fischer | Nia Mwangi     | 67000
Nia Mwangi  | Leo Fischer    | 67000
(4 rows)
```

Four rows, because each pair appears twice — once from each side. The
`b.id <> a.id` stops a row matching itself, which would otherwise return all
ten.

To get each pair **once**, use `<` instead of `<>`:

```sql
SELECT
    a.name AS person_a,
    b.name AS person_b,
    a.salary
FROM employees AS a
JOIN employees AS b
  ON b.salary = a.salary
 AND b.id > a.id
ORDER BY a.salary DESC;
```

```output
person_a   | person_b    | salary
-----------+-------------+-------
Ines Costa | Jon Alvarez | 92000
Nia Mwangi | Leo Fischer | 67000
(2 rows)
```

Two pairs. `b.id > a.id` admits only one ordering of each pair, which is the
standard trick for "every combination, counted once" — and it also excludes
self-matches for free, since no id is greater than itself.

## Finding gaps and neighbours

```sql
SELECT
    a.id         AS order_id,
    a.ordered_on,
    b.id         AS next_order_id,
    b.ordered_on AS next_ordered_on
FROM orders AS a
LEFT JOIN orders AS b
  ON b.customer_id = a.customer_id
 AND b.ordered_on = (
       SELECT MIN(c.ordered_on)
       FROM orders AS c
       WHERE c.customer_id = a.customer_id
         AND c.ordered_on > a.ordered_on
     )
WHERE a.customer_id = 3
ORDER BY a.ordered_on;
```

```output
order_id | ordered_on | next_order_id | next_ordered_on
---------+------------+---------------+----------------
104      | 2024-05-05 | 105           | 2024-05-06
105      | 2024-05-06 | 106           | 2024-07-14
106      | 2024-07-14 | NULL          | NULL
(3 rows)
```

Each order paired with that customer's next order. It works, and it is
noticeably awkward — a correlated subquery inside the join condition.

Window functions do this far better:

```sql
SELECT
    id        AS order_id,
    ordered_on,
    LEAD(ordered_on) OVER (PARTITION BY customer_id ORDER BY ordered_on) AS next_ordered_on
FROM orders
WHERE customer_id = 3
ORDER BY ordered_on;
```

```output
order_id | ordered_on | next_ordered_on
---------+------------+----------------
104      | 2024-05-05 | 2024-05-06
105      | 2024-05-06 | 2024-07-14
106      | 2024-07-14 | NULL
(3 rows)
```

Same answer, one line. **Before window functions existed, self joins were
how you compared a row to its neighbours.** A great deal of older SQL looks
like the first version for that reason, and recognising the pattern is worth
as much as writing it.

## Why it works

Nothing about a join requires the two sides to be different tables. A join
is a product of two row sources filtered by a condition, and a table listed
twice is simply two row sources that happen to read the same data.

The aliases are what make that work. In the relational model each occurrence
of a table in `FROM` is a separate *range variable* — a name bound to rows —
and a join condition is a statement about two of them. `employees AS e` and
`employees AS m` are two range variables over one table, so `m.id = e.manager_id`
compares a row to a different row, which is otherwise impossible: plain SQL
has no way to say "the previous row" or "another row like this one".

That limitation is why self joins exist at all, and why window functions
largely replaced them. A window function gives a row access to its
neighbours directly, without manufacturing a second copy of the table to
compare against.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `JOIN` on a hierarchy | The root has a null parent and disappears | `LEFT JOIN` |
| Forgetting `a.id <> b.id` | Every row matches itself | Add it |
| `<>` where `<` was meant | Each pair appears twice | `a.id < b.id` |
| `COUNT(*)` after the left join | Managers with no reports count as one | `COUNT(reports.id)` |
| Repeated joins for an unknown depth | Only works to a fixed depth | A recursive CTE |

## Practice

<details><summary>List every employee with their manager and their manager's department, keeping employees who have no manager.</summary>

```sql
SELECT
    e.name                        AS employee,
    e.department                  AS their_department,
    COALESCE(m.name, '(none)')    AS manager,
    COALESCE(m.department, '-')   AS managers_department
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
ORDER BY e.id;
```

```output
employee       | their_department | manager     | managers_department
---------------+------------------+-------------+--------------------
Dana Reed      | Executive        | (none)      | -
Paul Mensah    | Sales            | Dana Reed   | Executive
Ines Costa     | Sales            | Paul Mensah | Sales
Jon Alvarez    | Sales            | Paul Mensah | Sales
Mei Chen       | Engineering      | Dana Reed   | Executive
Arjun Nair     | Engineering      | Mei Chen    | Engineering
Sara Lindqvist | Engineering      | Mei Chen    | Engineering
Tariq Aziz     | Engineering      | Mei Chen    | Engineering
Nia Mwangi     | Support          | Dana Reed   | Executive
Leo Fischer    | Support          | Nia Mwangi  | Support
(10 rows)
```

Note the rows where the two departments differ: every department head reports
to Dana Reed in Executive. That is a real organisational fact the query
surfaces, and it is only visible because both copies of the table bring their
own `department` column — which is exactly what the aliases buy you.

</details>

:::keypoints
- Both copies of the table need an alias; that is what makes the join expressible.
- Hierarchies need `LEFT JOIN`, or the root row vanishes.
- `a.id < b.id` gives each pair once; `<>` gives each pair twice.
- Comparing a row to its neighbours is a self-join — or a window function.
- Unknown depth means a recursive CTE.
:::
