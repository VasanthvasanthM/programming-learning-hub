---
title: Walking a manager chain
description: Recursive CTEs for hierarchies, building the path from root to leaf, computing depth, and the cycle that makes a recursive query run forever.
kind: lesson
track: sql
block: J · Interview queries
order: 80
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Use WITH RECURSIVE — an anchor query selecting the roots, then a recursive query joining the table to the previous iteration. Carry a depth counter and a path string, and guard against cycles or the query never terminates.
faq:
  - question: Why does my recursive query never finish?
    answer: Almost certainly a cycle in the data — A reports to B who reports to A. Carry the path and add a condition that stops when a node reappears in it.
  - question: Why does the anchor need WHERE manager_id IS NULL?
    answer: It selects the roots. Without it the anchor returns every row and the recursion builds a chain from each one, producing duplicates rather than a tree.
  - question: How deep can a recursive CTE go?
    answer: Unbounded by default. PostgreSQL and SQL Server have recursion limits you can set; SQLite has none, so an explicit depth guard is worth adding.
  - question: Can I find all reports of one manager rather than the whole tree?
    answer: Yes — make that manager the anchor instead of the roots, and the recursion walks downward from there.
---

The standard hierarchy question, and the one that separates people who have
used `WITH RECURSIVE` from people who have read about it.

This page uses the [sample database](/sql/the-sample-database/), whose
`employees` table has a `manager_id` pointing back at itself.

```sql
SELECT id, name, department, manager_id FROM employees ORDER BY id;
```

```output
id | name           | department  | manager_id
---+----------------+-------------+-----------
1  | Dana Reed      | Executive   | NULL
2  | Paul Mensah    | Sales       | 1
3  | Ines Costa     | Sales       | 2
4  | Jon Alvarez    | Sales       | 2
5  | Mei Chen       | Engineering | 1
6  | Arjun Nair     | Engineering | 5
7  | Sara Lindqvist | Engineering | 5
8  | Tariq Aziz     | Engineering | 5
9  | Nia Mwangi     | Support     | 1
10 | Leo Fischer    | Support     | 9
(10 rows)
```

Dana Reed has no manager — she is the root. Everybody else hangs below her,
directly or through somebody.

:::syntax
```sql
WITH RECURSIVE chain AS (
    SELECT id, name, 1 AS depth, '/' || id || '/' AS path
    FROM employees WHERE manager_id IS NULL          -- the anchor: the roots

    UNION ALL

    SELECT e.id, e.name, c.depth + 1, c.path || e.id || '/'
    FROM employees e
    JOIN chain c ON e.manager_id = c.id              -- the step
    WHERE c.depth < 20                               -- the cycle guard
      AND c.path NOT LIKE '%/' || e.id || '/%'
)
SELECT * FROM chain;
```
:::

| Part | Gets wrong when |
| --- | --- |
| Anchor | No `WHERE manager_id IS NULL` — every row becomes a root |
| `UNION ALL` | `UNION` deduplicates each round and can hide a cycle |
| Join direction | Reversed gives an empty result, or an endless walk upward |
| Path matching | `'%1%'` matches 11, 21, 100 — **delimit** it |
| Depth | Unbounded on user-supplied data runs forever |

## The shape of a recursive CTE

```text
WITH RECURSIVE tree AS (
    SELECT ... FROM employees WHERE manager_id IS NULL     -- anchor: the roots
    UNION ALL
    SELECT ... FROM employees JOIN tree ON ...             -- recursive step
)
SELECT * FROM tree;
```

The anchor runs once. The recursive step then runs repeatedly, each time
seeing only the rows the **previous** iteration produced, until an iteration
produces nothing.

## Walking down from the root

```sql
WITH RECURSIVE chain AS (
    SELECT id, name, manager_id, 1 AS depth
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    SELECT e.id, e.name, e.manager_id, c.depth + 1
    FROM employees AS e
    JOIN chain     AS c ON c.id = e.manager_id
)
SELECT depth, id, name, manager_id FROM chain ORDER BY depth, id;
```

```output
depth | id | name           | manager_id
------+----+----------------+-----------
1     | 1  | Dana Reed      | NULL
2     | 2  | Paul Mensah    | 1
2     | 5  | Mei Chen       | 1
2     | 9  | Nia Mwangi     | 1
3     | 3  | Ines Costa     | 2
3     | 4  | Jon Alvarez    | 2
3     | 6  | Arjun Nair     | 5
3     | 7  | Sara Lindqvist | 5
3     | 8  | Tariq Aziz     | 5
3     | 10 | Leo Fischer    | 9
(10 rows)
```

Three levels. Depth 1 is Dana; depth 2 is everybody reporting to her; depth 3
is their reports.

`depth` is carried rather than computed — each iteration adds one to whatever
the parent had. That is the general pattern for anything a recursive CTE needs
to accumulate.

## The path from the root

```sql
WITH RECURSIVE chain AS (
    SELECT id, name, manager_id, 1 AS depth, name AS path
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    SELECT e.id, e.name, e.manager_id, c.depth + 1,
           c.path || ' > ' || e.name
    FROM employees AS e
    JOIN chain     AS c ON c.id = e.manager_id
)
SELECT depth, name, path FROM chain ORDER BY path;
```

```output
depth | name           | path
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

Ordering by the path string gives the tree in reading order — each manager
immediately followed by their reports. That is worth knowing: **a path column
is also a sort key**, and it is how you render an indented org chart without
any client-side work.

```sql
WITH RECURSIVE chain AS (
    SELECT id, name, manager_id, 1 AS depth, name AS path
    FROM employees WHERE manager_id IS NULL
    UNION ALL
    SELECT e.id, e.name, e.manager_id, c.depth + 1, c.path || ' > ' || e.name
    FROM employees AS e JOIN chain AS c ON c.id = e.manager_id
)
SELECT substr('                    ', 1, (depth - 1) * 3) || name AS org_chart,
       depth
FROM chain
ORDER BY path;
```

```output
org_chart            | depth
---------------------+------
Dana Reed            | 1
   Mei Chen          | 2
      Arjun Nair     | 3
      Sara Lindqvist | 3
      Tariq Aziz     | 3
   Nia Mwangi        | 2
      Leo Fischer    | 3
   Paul Mensah       | 2
      Ines Costa     | 3
      Jon Alvarez    | 3
(10 rows)
```

The same data with indentation derived from `depth`. One query, no application
code.

## Upward: one person's chain of command

Reverse the join and the anchor, and the recursion walks the other way:

```sql
WITH RECURSIVE up AS (
    SELECT id, name, manager_id, 1 AS level
    FROM employees
    WHERE name = 'Tariq Aziz'

    UNION ALL

    SELECT m.id, m.name, m.manager_id, u.level + 1
    FROM employees AS m
    JOIN up        AS u ON m.id = u.manager_id
)
SELECT level, name FROM up ORDER BY level;
```

```output
level | name
------+-----------
1     | Tariq Aziz
2     | Mei Chen
3     | Dana Reed
(3 rows)
```

Tariq, then his manager, then hers. The only differences from the downward
version are the anchor — one specific person rather than the roots — and the
direction of the join condition.

```text
downward   JOIN tree ON tree.id = employees.manager_id   (children of known)
upward     JOIN tree ON employees.id = tree.manager_id   (parent of known)
```

Getting those backwards gives an empty result or an infinite loop, and it is
the most common mistake after cycles.

## All reports of one manager

```sql
WITH RECURSIVE reports AS (
    SELECT id, name, manager_id, 0 AS levels_below
    FROM employees WHERE name = 'Mei Chen'

    UNION ALL

    SELECT e.id, e.name, e.manager_id, r.levels_below + 1
    FROM employees AS e JOIN reports AS r ON r.id = e.manager_id
)
SELECT levels_below, name FROM reports WHERE levels_below > 0 ORDER BY name;
```

```output
levels_below | name
-------------+---------------
1            | Arjun Nair
1            | Sara Lindqvist
1            | Tariq Aziz
(3 rows)
```

Mei Chen's three direct reports. `levels_below > 0` excludes the anchor row —
she is not her own report — and keeping her in the CTE is what lets the
recursion start.

## Aggregating over the tree

```sql
WITH RECURSIVE chain AS (
    SELECT id, name, manager_id, salary, 1 AS depth
    FROM employees WHERE manager_id IS NULL
    UNION ALL
    SELECT e.id, e.name, e.manager_id, e.salary, c.depth + 1
    FROM employees AS e JOIN chain AS c ON c.id = e.manager_id
)
SELECT depth,
       COUNT(*)              AS people,
       SUM(salary)           AS payroll,
       ROUND(AVG(salary))    AS average_salary,
       GROUP_CONCAT(name, ', ') AS who
FROM chain
GROUP BY depth
ORDER BY depth;
```

```output
depth | people | payroll | average_salary | who
------+--------+---------+----------------+-----------------------------------------------------------------------------
1     | 1      | 185000  | 185000.0       | Dana Reed
2     | 3      | 327000  | 109000.0       | Mei Chen, Nia Mwangi, Paul Mensah
3     | 6      | 592000  | 98667.0        | Arjun Nair, Sara Lindqvist, Tariq Aziz, Leo Fischer, Ines Costa, Jon Alvarez
(3 rows)
```

A recursive CTE is an ordinary table expression once built, so everything —
`GROUP BY`, joins, window functions — applies to it normally. That is the
point of the construct: it turns a hierarchy into rows, and rows are what SQL
is good at.

## The cycle

```sql
WITH RECURSIVE cyclic(id, name, manager_id) AS (
    VALUES (1, 'Ada', 2), (2, 'Bruno', 1)
),
walk AS (
    SELECT id, name, manager_id, 1 AS depth, ',' || id || ',' AS seen
    FROM cyclic WHERE id = 1

    UNION ALL

    SELECT c.id, c.name, c.manager_id, w.depth + 1, w.seen || c.id || ','
    FROM cyclic AS c
    JOIN walk   AS w ON c.id = w.manager_id
    WHERE w.seen NOT LIKE '%,' || c.id || ',%'
      AND w.depth < 10
)
SELECT depth, name, seen FROM walk ORDER BY depth;
```

```output
depth | name  | seen
------+-------+------
1     | Ada   | ,1,
2     | Bruno | ,1,2,
(2 rows)
```

Ada reports to Bruno and Bruno reports to Ada. **Without the guard this query
never terminates** — each iteration produces a row, forever.

Two guards, and both are worth having:

```text
seen NOT LIKE '%,id,%'   the real fix: stop when a node repeats
depth < 10               a belt-and-braces bound, in case the path
                         logic has a hole
```

The `seen` column is a path of visited ids, and the `LIKE` checks membership
in it. The commas matter: without them `,1,` would match inside `,11,` and
nodes would be wrongly skipped.

PostgreSQL has `CYCLE … SET … USING` as of version 14, which does this
declaratively. Everywhere else, the path column is the technique.

**A hierarchy from user input should be assumed cyclic** until a constraint
prevents it, and no simple constraint does — "this foreign key must not form
a cycle" is not expressible in standard SQL, which is why the guard lives in
the query.

## Why it works

A recursive CTE is a fixed-point computation. The anchor produces a starting
set; the recursive step is applied to whatever is new, producing more rows;
that repeats until a step produces nothing. The result is the union of
everything produced.

```text
iteration 0   anchor                      -> {Dana}
iteration 1   children of iteration 0      -> {Paul, Mei, Nia}
iteration 2   children of iteration 1      -> {Ines, Jon, Arjun, Sara, Tariq, Leo}
iteration 3   children of iteration 2      -> {} -> stop
```

The crucial detail is that each step sees only the **previous iteration's**
rows, not the whole accumulated set. That is what makes the recursion
terminate on a tree: a finite tree has finite depth, so eventually a level has
no children and the step returns nothing.

A cycle breaks exactly that property. In a cycle the step always finds a
child, so the "previous iteration" is never empty and no fixed point is
reached. The query is not slow; it has no answer, and the engine keeps
producing rows until something external stops it.

Carrying `depth` and `path` works because the recursive step can reference the
previous row's columns. Anything you can compute from parent plus child can be
accumulated — depth by adding one, path by concatenating, a running total by
summing. The hierarchy itself is only the join condition; what you carry
through it is where the useful information comes from.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No cycle guard on user-supplied hierarchies | The query runs forever | A depth limit and a path check |
| Anchor without `WHERE manager_id IS NULL` | Every row is a root, and the output is full of partial chains | Select only the roots |
| Join direction reversed | An empty result, or an endless walk upward | Join `e.manager_id = c.id` to go down |
| `UNION` instead of `UNION ALL` | Deduplicates each round, hiding a cycle and costing a sort | `UNION ALL` |
| Matching the path without delimiters | `'%1%'` matches 11, 21, 100 | Wrap each id in `/` |
| Expecting the step to see all accumulated rows | It sees only the previous iteration | Carry what you need in the row |

## Practice

<details><summary>Produce a full org chart with depth, path, headcount beneath each person, and total payroll under them.</summary>

```sql
WITH RECURSIVE chain AS (
    SELECT id, name, manager_id, salary, 1 AS depth,
           printf('%03d', id) AS sort_path,
           name AS path
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    SELECT e.id, e.name, e.manager_id, e.salary, c.depth + 1,
           c.sort_path || '.' || printf('%03d', e.id),
           c.path || ' > ' || e.name
    FROM employees AS e
    JOIN chain     AS c ON c.id = e.manager_id
),
subtree AS (
    SELECT a.id,
           COUNT(b.id) - 1          AS reports_beneath,
           SUM(b.salary)            AS payroll_including_self
    FROM chain AS a
    JOIN chain AS b ON b.sort_path LIKE a.sort_path || '%'
    GROUP BY a.id
)
SELECT substr('                 ', 1, (c.depth - 1) * 3) || c.name AS org_chart,
       c.depth,
       c.salary,
       s.reports_beneath,
       s.payroll_including_self
FROM chain        AS c
JOIN subtree      AS s ON s.id = c.id
ORDER BY c.sort_path;
```

```output
org_chart            | depth | salary | reports_beneath | payroll_including_self
---------------------+-------+--------+-----------------+-----------------------
Dana Reed            | 1     | 185000 | 9               | 1104000
   Paul Mensah       | 2     | 120000 | 2               | 304000
      Ines Costa     | 3     | 92000  | 0               | 92000
      Jon Alvarez    | 3     | 92000  | 0               | 92000
   Mei Chen          | 2     | 140000 | 3               | 481000
      Arjun Nair     | 3     | 115000 | 0               | 115000
      Sara Lindqvist | 3     | 128000 | 0               | 128000
      Tariq Aziz     | 3     | 98000  | 0               | 98000
   Nia Mwangi        | 2     | 67000  | 1               | 134000
      Leo Fischer    | 3     | 67000  | 0               | 67000
(10 rows)
```

A complete org chart: indented names, headcount beneath each person, and the
payroll of each subtree.

The `sort_path` column is doing two jobs, and the `printf('%03d', id)` is the
reason it works for both. As a **sort key** it orders the tree correctly —
zero-padding means `010` sorts after `009` rather than between `001` and
`002`, which plain string concatenation of ids would get wrong. As a **subtree
test**, `b.sort_path LIKE a.sort_path || '%'` finds every descendant, because
a descendant's path always begins with its ancestor's.

```text
sort_path for Tariq   001.005.008
                      ^^^ Dana  ^^^ Tariq
                          ^^^ Mei

Anything under Mei starts '001.005', so the LIKE finds exactly her subtree.
```

`COUNT(b.id) - 1` subtracts the person themselves, since the self-join
includes each node in its own subtree. Dana shows 9 reports beneath her and
the whole company's payroll; the leaves show 0 and their own salary.

That subtree aggregation is the pay-off of carrying a path: without it,
"total payroll under this person" needs a separate recursive query per person.
With it, one `LIKE` join answers it for everybody at once.

</details>

:::keypoints
- An anchor selecting the roots, plus a step joining back to the CTE.
- `UNION ALL`, always — `UNION` sorts every round and can mask a cycle.
- Carry a depth and a delimited path down: both are the cycle guard and the output.
- A path match needs delimiters, or `1` matches `11` and `100`.
- The recursive step sees only the previous round, never the whole accumulation.
:::
