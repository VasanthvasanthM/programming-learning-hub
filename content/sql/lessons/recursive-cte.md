---
title: Recursive CTEs
description: Walking a hierarchy of unknown depth, generating sequences, the anchor-and-step shape, and the guard that stops an infinite loop.
kind: lesson
track: sql
block: E · Subqueries and CTEs
order: 32
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-21
answer: A recursive CTE has two parts joined by UNION ALL — a starting row set, and a step that refers to the CTE itself. It repeats the step until it produces nothing, which is how SQL walks a tree of unknown depth.
faq:
  - question: Why does it need UNION ALL?
    answer: The two branches are the anchor and the step, combined. UNION ALL keeps every row; plain UNION de-duplicates, which is occasionally useful as a cycle guard but costs a sort each round.
  - question: What stops it looping forever?
    answer: The step producing no rows. If the data contains a cycle it never stops, so add a depth limit or track the path and exclude what you have already visited.
  - question: Is the RECURSIVE keyword required?
    answer: In PostgreSQL and SQLite yes, as WITH RECURSIVE. SQL Server and Oracle infer it. MySQL 8 requires it.
  - question: Can the step reference the CTE twice?
    answer: No. The standard allows exactly one reference to the recursive name in the step, and most databases enforce it.
---

```sql
WITH RECURSIVE countdown(n) AS (
    SELECT 5
    UNION ALL
    SELECT n - 1 FROM countdown WHERE n > 1
)
SELECT n FROM countdown;
```

```output
n
-
5
4
3
2
1
(5 rows)
```

Two parts, and every recursive CTE has exactly these two:

```text
SELECT 5                                    the ANCHOR  - where it starts
UNION ALL
SELECT n - 1 FROM countdown WHERE n > 1     the STEP    - refers to itself
```

The step runs against **what the previous round produced**, not against
everything so far. It repeats until a round produces no rows.

:::syntax
```sql
WITH RECURSIVE walk AS (
    SELECT ... FROM t WHERE parent_id IS NULL   -- the anchor
    UNION ALL
    SELECT ... FROM t JOIN walk ON t.parent_id = walk.id   -- the step
)
SELECT * FROM walk;
```
:::

| Part | Job |
| --- | --- |
| Anchor | The starting rows, with no recursion |
| `UNION ALL` | Keeps every row — `UNION` would silently drop duplicates **and** sort |
| Step | References the CTE, seeing only the **previous round** |

:::warning
With untrusted data, add a depth column and a limit. One cycle and the query
never returns.
:::

## Walking a hierarchy

This is what they exist for.

```sql
WITH RECURSIVE chain AS (
    SELECT id, name, manager_id, 1 AS level
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    SELECT e.id, e.name, e.manager_id, c.level + 1
    FROM employees AS e
    JOIN chain     AS c ON c.id = e.manager_id
)
SELECT level, name FROM chain ORDER BY level, name;
```

```output
level | name
------+---------------
1     | Dana Reed
2     | Mei Chen
2     | Nia Mwangi
2     | Paul Mensah
3     | Arjun Nair
3     | Ines Costa
3     | Jon Alvarez
3     | Leo Fischer
3     | Sara Lindqvist
3     | Tariq Aziz
(10 rows)
```

The anchor finds the root — the one person with no manager. Each step finds
everybody whose manager was found in the previous round. Three levels, and
the query never had to know that.

A self join would need one `JOIN` per level and would have to be rewritten
the day the organisation grows a fourth.

## Carrying a path down

```sql
WITH RECURSIVE chain AS (
    SELECT id, name, manager_id, name AS path, 1 AS level
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    SELECT e.id, e.name, e.manager_id, c.path || ' > ' || e.name, c.level + 1
    FROM employees AS e
    JOIN chain     AS c ON c.id = e.manager_id
)
SELECT level, path FROM chain ORDER BY path;
```

```output
level | path
------+--------------------------------------
1     | Dana Reed
2     | Dana Reed > Mei Chen
3     | Dana Reed > Mei Chen > Arjun Nair
3     | Dana Reed > Mei Chen > Sara Lindqvist
3     | Dana Reed > Mei Chen > Tariq Aziz
2     | Dana Reed > Nia Mwangi
3     | Dana Reed > Nia Mwangi > Leo Fischer
2     | Dana Reed > Paul Mensah
3     | Dana Reed > Paul Mensah > Ines Costa
3     | Dana Reed > Paul Mensah > Jon Alvarez
(10 rows)
```

Each row inherits its parent's accumulated value and adds to it. That is the
general trick: anything you want to carry down the tree becomes a column of
the CTE.

## Everyone under one person

```sql
WITH RECURSIVE reports AS (
    SELECT id, name, manager_id
    FROM employees
    WHERE id = 5

    UNION ALL

    SELECT e.id, e.name, e.manager_id
    FROM employees AS e
    JOIN reports   AS r ON r.id = e.manager_id
)
SELECT name FROM reports WHERE id <> 5 ORDER BY name;
```

```output
name
--------------
Arjun Nair
Sara Lindqvist
Tariq Aziz
(3 rows)
```

Change the anchor and you change the question. Starting at Mei Chen gives her
whole sub-tree — here one level deep, and the same query would return four
levels without modification.

## Walking upwards

```sql
WITH RECURSIVE up AS (
    SELECT id, name, manager_id, 0 AS steps
    FROM employees
    WHERE id = 10

    UNION ALL

    SELECT m.id, m.name, m.manager_id, u.steps + 1
    FROM employees AS m
    JOIN up        AS u ON m.id = u.manager_id
)
SELECT steps, name FROM up ORDER BY steps;
```

```output
steps | name
------+------------
0     | Leo Fischer
1     | Nia Mwangi
2     | Dana Reed
(3 rows)
```

The same shape with the join reversed: from an employee to their manager,
then to theirs. Leo Fischer is three levels from the top.

## Generating a series

```sql
WITH RECURSIVE months(month) AS (
    SELECT '2024-01'
    UNION ALL
    SELECT CASE
        WHEN SUBSTR(month, 6, 2) = '12'
        THEN CAST(CAST(SUBSTR(month, 1, 4) AS INTEGER) + 1 AS TEXT) || '-01'
        ELSE SUBSTR(month, 1, 5) || SUBSTR('0' || (CAST(SUBSTR(month, 6, 2) AS INTEGER) + 1), -2)
    END
    FROM months
    WHERE month < '2024-12'
)
SELECT
    m.month,
    COUNT(o.id) AS orders
FROM months AS m
LEFT JOIN orders AS o ON SUBSTR(o.ordered_on, 1, 7) = m.month
GROUP BY m.month
ORDER BY m.month;
```

```output
month   | orders
--------+-------
2024-01 | 0
2024-02 | 0
2024-03 | 1
2024-04 | 2
2024-05 | 2
2024-06 | 0
2024-07 | 2
2024-08 | 0
2024-09 | 2
2024-10 | 1
2024-11 | 0
2024-12 | 2
(12 rows)
```

Twelve rows including the months with **no orders**. Five of them are empty
— January, February, June, August and November — and a `GROUP BY` over
`orders` alone could never produce those rows, because a group needs at
least one row to exist.

Generating the calendar and left-joining the data onto it is the standard
answer to "my chart is missing months", and it is the same grid idea as the
cross-join page with the grid generated rather than stored.

## Infinite loops

The step must eventually produce nothing. If the data has a cycle, it will
not.

```sql setup
CREATE TABLE loops (id INTEGER PRIMARY KEY, next_id INTEGER);
INSERT INTO loops (id, next_id) VALUES (1, 2), (2, 3), (3, 1);
```

```sql
WITH RECURSIVE walk AS (
    SELECT id, next_id, 1 AS depth
    FROM loops WHERE id = 1

    UNION ALL

    SELECT l.id, l.next_id, w.depth + 1
    FROM loops AS l
    JOIN walk  AS w ON l.id = w.next_id
    WHERE w.depth < 8
)
SELECT depth, id FROM walk ORDER BY depth;
```

```output
depth | id
------+---
1     | 1
2     | 2
3     | 3
4     | 1
5     | 2
6     | 3
7     | 1
8     | 2
(8 rows)
```

`1 → 2 → 3 → 1 → …` forever. Only `WHERE w.depth < 8` stopped it, and
without that guard the query runs until the database runs out of memory.

**Every recursive CTE over data you do not control needs a depth limit.** Two
ways to be safe:

```sql
WITH RECURSIVE walk AS (
    SELECT id, next_id, ',' || id || ',' AS seen
    FROM loops WHERE id = 1

    UNION ALL

    SELECT l.id, l.next_id, w.seen || l.id || ','
    FROM loops AS l
    JOIN walk  AS w ON l.id = w.next_id
    WHERE w.seen NOT LIKE '%,' || l.id || ',%'
)
SELECT id, seen FROM walk;
```

```output
id | seen
---+--------
1  | ,1,
2  | ,1,2,
3  | ,1,2,3,
(3 rows)
```

Tracking the visited path stops exactly at the cycle rather than at an
arbitrary depth. It is more work per row and it is the correct answer when a
cycle is possible but a legitimate deep chain is too.

## Why it works

A recursive CTE is a **fixed-point computation**. The database maintains a
working set and repeats one rule until nothing new appears:

```text
1. evaluate the anchor      -> working set, and the first output rows
2. evaluate the step, with the CTE name bound to the WORKING SET only
3. the step's rows become the new working set, and are added to the output
4. repeat from 2 until the step returns no rows
```

Step 2 is the part that surprises people. The recursive reference does **not**
see every row produced so far — only the rows from the immediately preceding
round. That is what makes the hierarchy walk level by level, and why `level`
can be computed as `parent.level + 1` rather than having to be derived.

Termination is therefore a property of your data and your condition, not
something the database guarantees. The computation stops when a round adds
nothing; a cycle means every round adds something, forever. `UNION` instead
of `UNION ALL` de-duplicates and so terminates on a simple cycle — at the
cost of sorting the accumulated rows every round, which is why an explicit
guard is usually better.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No depth limit on untrusted data | One cycle and the query never returns | A depth column plus `WHERE depth < n` |
| `UNION` where `UNION ALL` was meant | Drops legitimate duplicates, and sorts every round | `UNION ALL` |
| Expecting the step to see all rows so far | It sees only the previous round | Carry what you need down the chain |
| Referencing the CTE twice in the step | Not allowed | Restructure |
| Forgetting `RECURSIVE` | Required by SQLite, PostgreSQL and MySQL | Write it |

## Practice

<details><summary>Show every employee with their full management chain and how deep they sit.</summary>

```sql
WITH RECURSIVE tree AS (
    SELECT id, name, manager_id, name AS chain, 1 AS depth
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    SELECT e.id, e.name, e.manager_id, t.chain || ' > ' || e.name, t.depth + 1
    FROM employees AS e
    JOIN tree      AS t ON t.id = e.manager_id
)
SELECT depth, name, chain
FROM tree
ORDER BY chain;
```

```output
depth | name           | chain
------+----------------+--------------------------------------
1     | Dana Reed      | Dana Reed
2     | Mei Chen       | Dana Reed > Mei Chen
3     | Arjun Nair     | Dana Reed > Mei Chen > Arjun Nair
3     | Sara Lindqvist | Dana Reed > Mei Chen > Sara Lindqvist
3     | Tariq Aziz     | Dana Reed > Mei Chen > Tariq Aziz
2     | Nia Mwangi     | Dana Reed > Nia Mwangi
3     | Leo Fischer    | Dana Reed > Nia Mwangi > Leo Fischer
2     | Paul Mensah    | Dana Reed > Paul Mensah
3     | Ines Costa     | Dana Reed > Paul Mensah > Ines Costa
3     | Jon Alvarez    | Dana Reed > Paul Mensah > Jon Alvarez
(10 rows)
```

Ordering by `chain` rather than by name produces the tree in reading order —
each manager immediately followed by their reports — because the accumulated
path sorts lexicographically into exactly that shape. It is a neat trick and
it depends on the separator sorting before any name character, which `>`
does not always do; a tab or a low control character is the robust choice in
production.

</details>

:::keypoints
- An anchor query plus a step that references the CTE: that is the whole shape.
- The step sees only the **previous** round, not everything accumulated.
- Use `UNION ALL`; `UNION` costs a sort and silently removes real duplicates.
- Carry a depth and a path down the chain — both for limits and for readability.
- Always bound the depth when the data could contain a cycle.
:::
