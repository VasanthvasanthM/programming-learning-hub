---
title: Walking a manager chain
description: Building the reporting line for every employee with a recursive CTE, the cycle that runs forever, and the depth guard that turns a hang into a result.
kind: lesson
track: sql
block: J · Interview queries
order: 80
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Use a recursive CTE anchored on the people with no manager, joining each level to the one above and carrying the depth and the path. A cycle in the data makes it run forever, so guard with a depth limit or check the path before following an edge.
faq:
  - question: Why does my recursive query never finish?
    answer: Almost always a cycle — two people managing each other, directly or through a chain. The recursion follows the loop forever because each pass produces new rows.
  - question: Should the anchor be the top or the employee?
    answer: Either. Anchoring at the top and walking down gives everybody's depth in one pass. Anchoring at one employee and walking up gives just that person's chain.
  - question: How do I stop a cycle without a depth limit?
    answer: Carry the path of visited ids and refuse to follow an edge whose target is already in it. That terminates on the real shape of the data rather than on a guessed number.
  - question: Does this work in MySQL?
    answer: Yes from 8.0, with the same WITH RECURSIVE syntax. Older MySQL has no recursive CTE at all and needs a stored procedure or a loop in application code.
---

**Difficulty: Hard** · Tables: `employees` · Needs: `WITH RECURSIVE`

HR wants the full reporting line for everybody: who they report to, how far
they sit from the top, and the whole chain written out.

## The problem

| Rule | Why it is there |
| --- | --- |
| Every employee, with their depth | An org chart needs levels |
| The whole chain, not just the manager | "Reports to Dana via Mei" is the useful answer |
| The person at the top has depth 0 | They report to nobody |
| Bad data must not hang the query | A cycle is a data error, not a reason to stop |

## The data

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT e.id, e.name, e.department, e.manager_id, m.name AS manager
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
ORDER BY e.id;
```

```output
id | name           | department  | manager_id | manager
---+----------------+-------------+------------+------------
1  | Dana Reed      | Executive   | NULL       | NULL
2  | Paul Mensah    | Sales       | 1          | Dana Reed
3  | Ines Costa     | Sales       | 2          | Paul Mensah
4  | Jon Alvarez    | Sales       | 2          | Paul Mensah
5  | Mei Chen       | Engineering | 1          | Dana Reed
6  | Arjun Nair     | Engineering | 5          | Mei Chen
7  | Sara Lindqvist | Engineering | 5          | Mei Chen
8  | Tariq Aziz     | Engineering | 5          | Mei Chen
9  | Nia Mwangi     | Support     | 1          | Dana Reed
10 | Leo Fischer    | Support     | 9          | Nia Mwangi
(10 rows)
```

Dana Reed has no manager — a null foreign key, which is what makes the
`LEFT JOIN` necessary. One join gets one level. The question asks for all of
them.

:::syntax
```sql
WITH RECURSIVE chain AS (
    SELECT id, name, 0 AS depth FROM employees WHERE manager_id IS NULL
    UNION ALL
    SELECT e.id, e.name, c.depth + 1
    FROM employees AS e JOIN chain AS c ON c.id = e.manager_id
)
SELECT * FROM chain;
```

"Start at the top, then join each level to the one above."
:::

## The answer

```sql
WITH RECURSIVE chain AS (
    SELECT id, name, department, 0 AS depth, name AS path
    FROM employees
    WHERE manager_id IS NULL

    UNION ALL

    SELECT e.id, e.name, e.department, c.depth + 1, c.path || ' > ' || e.name
    FROM employees AS e
    JOIN chain AS c ON c.id = e.manager_id
)
SELECT depth, id, name, department, path
FROM chain
ORDER BY path;
```

```output
depth | id | name           | department  | path
------+----+----------------+-------------+--------------------------------------
0     | 1  | Dana Reed      | Executive   | Dana Reed
1     | 5  | Mei Chen       | Engineering | Dana Reed > Mei Chen
2     | 6  | Arjun Nair     | Engineering | Dana Reed > Mei Chen > Arjun Nair
2     | 7  | Sara Lindqvist | Engineering | Dana Reed > Mei Chen > Sara Lindqvist
2     | 8  | Tariq Aziz     | Engineering | Dana Reed > Mei Chen > Tariq Aziz
1     | 9  | Nia Mwangi     | Support     | Dana Reed > Nia Mwangi
2     | 10 | Leo Fischer    | Support     | Dana Reed > Nia Mwangi > Leo Fischer
1     | 2  | Paul Mensah    | Sales       | Dana Reed > Paul Mensah
2     | 3  | Ines Costa     | Sales       | Dana Reed > Paul Mensah > Ines Costa
2     | 4  | Jon Alvarez    | Sales       | Dana Reed > Paul Mensah > Jon Alvarez
(10 rows)
```

Every employee, with their depth and their line to the top. Leo Fischer is at
depth 2 through Nia Mwangi, and the four engineers sit under Mei Chen.

Three pieces make it work:

- **The anchor** selects the people with no manager. It runs once.
- **`UNION ALL`** adds each new level to the result.
- **The recursive join** matches an employee to a row already in `chain`,
  which is how the next level is found.

`c.depth + 1` and `c.path || ' > ' || e.name` are accumulators. Each level
reads the previous level's value and extends it, which is the only way a
recursive CTE can carry state.

:::note
`UNION ALL` rather than `UNION`. `UNION` de-duplicates on every pass, which is
slower and — worse — can mask a cycle by silently discarding the repeat it
would otherwise produce forever.
:::

## Walking up from one person

The same shape, anchored differently:

```sql
WITH RECURSIVE up AS (
    SELECT id, name, manager_id, 0 AS steps
    FROM employees
    WHERE name = 'Leo Fischer'

    UNION ALL

    SELECT m.id, m.name, m.manager_id, u.steps + 1
    FROM employees AS m
    JOIN up AS u ON u.manager_id = m.id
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

Three rows, because Leo is two levels down. The join condition is reversed —
`u.manager_id = m.id` rather than `c.id = e.manager_id` — and that reversal is
the whole difference between walking up and walking down.

| Direction | Anchor | Join |
| --- | --- | --- |
| Down, everybody | `manager_id IS NULL` | `chain.id = e.manager_id` |
| Up, one person | `WHERE name = …` | `up.manager_id = m.id` |

Walking up one chain reads a handful of rows. Walking down reads the whole
tree. For "who does this person report to" the upward form is the one to
write.

## The cycle

Real org data contains cycles. A reorganisation leaves two directors managing
each other, or an import sets a manager to the wrong id:

```sql setup
CREATE TABLE staff (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    manager_id INTEGER
) STRICT;

INSERT INTO staff (id, name, manager_id) VALUES
    (1, 'Dana Reed',  NULL),
    (2, 'Paul Mensah',   1),
    (3, 'Ines Costa',    2),
    -- a cycle: 4 and 5 manage each other
    (4, 'Ada Fenn',      5),
    (5, 'Bo Ikeda',      4);
```

Five people, and two of them are in a loop that reaches nobody at the top.

```sql
WITH RECURSIVE chain AS (
    SELECT id, name, 0 AS depth FROM staff WHERE manager_id IS NULL
    UNION ALL
    SELECT s.id, s.name, c.depth + 1
    FROM staff AS s JOIN chain AS c ON c.id = s.manager_id
)
SELECT depth, id, name FROM chain ORDER BY depth, id;
```

```output
depth | id | name
------+----+------------
0     | 1  | Dana Reed
1     | 2  | Paul Mensah
2     | 3  | Ines Costa
(3 rows)
```

Three rows, and Ada and Bo are missing. The anchor only finds people
reachable from the top, and nobody in the cycle is — so this particular query
terminates and quietly loses two employees.

That is the gentler failure. Anchoring inside the cycle is the other one:

```sql
WITH RECURSIVE up AS (
    SELECT id, name, manager_id, 0 AS steps
    FROM staff WHERE name = 'Ada Fenn'
    UNION ALL
    SELECT m.id, m.name, m.manager_id, u.steps + 1
    FROM staff AS m JOIN up AS u ON u.manager_id = m.id
    WHERE u.steps < 10
)
SELECT steps, name FROM up ORDER BY steps;
```

```output
steps | name
------+---------
0     | Ada Fenn
1     | Bo Ikeda
2     | Ada Fenn
3     | Bo Ikeda
4     | Ada Fenn
5     | Bo Ikeda
6     | Ada Fenn
7     | Bo Ikeda
8     | Ada Fenn
9     | Bo Ikeda
10    | Ada Fenn
(11 rows)
```

Eleven rows, alternating between Ada and Bo forever. The `steps < 10` guard is
the only reason it stopped — without it the query runs until it exhausts
memory or the client gives up.

:::warning
A recursive CTE has no built-in termination. It stops when a pass produces no
new rows, and a cycle guarantees every pass produces one. The guard is not
optional on data you do not control.
:::

## Guarding properly

A depth limit works and is a guess. Checking the path is exact:

```sql
WITH RECURSIVE up AS (
    SELECT id, name, manager_id, 0 AS steps, ',' || id || ',' AS seen
    FROM staff WHERE name = 'Ada Fenn'

    UNION ALL

    SELECT m.id, m.name, m.manager_id, u.steps + 1, u.seen || m.id || ','
    FROM staff AS m
    JOIN up AS u ON u.manager_id = m.id
    WHERE u.seen NOT LIKE '%,' || m.id || ',%'
)
SELECT steps, name, seen FROM up ORDER BY steps;
```

```output
steps | name     | seen
------+----------+------
0     | Ada Fenn | ,4,
1     | Bo Ikeda | ,4,5,
(2 rows)
```

Two rows and a clean stop. The recursion followed Ada to Bo, then found Bo's
manager already in the path and refused the edge.

The commas matter. `seen` is built as `,4,5,` so that `,5,` matches 5 and not
15 — a bare `LIKE '%5%'` would match any id containing the digit.

This is the honest fix, and it is worth comparing with the depth guard:

| | Stops on a cycle | Stops on a deep tree | Tells you there was a cycle |
| --- | --- | --- | --- |
| `WHERE depth < n` | Yes, after n | **Yes, wrongly** | No |
| Path check | Yes, exactly | No | Yes, if you report it |

A depth limit cannot tell a cycle from a genuinely deep hierarchy, and a
company with twelve management layers would be silently truncated at ten.

Finding the cycles themselves:

```sql
WITH RECURSIVE walk AS (
    SELECT id AS start_id, id, manager_id, ',' || id || ',' AS seen, 0 AS cycle
    FROM staff

    UNION ALL

    SELECT w.start_id, m.id, m.manager_id,
           w.seen || m.id || ',',
           CASE WHEN w.seen LIKE '%,' || m.id || ',%' THEN 1 ELSE 0 END
    FROM staff AS m
    JOIN walk AS w ON w.manager_id = m.id
    WHERE w.cycle = 0
)
SELECT DISTINCT s.id, s.name, 'in a cycle' AS problem
FROM walk AS w
JOIN staff AS s ON s.id = w.start_id
WHERE w.cycle = 1
ORDER BY s.id;
```

```output
id | name     | problem
---+----------+-----------
4  | Ada Fenn | in a cycle
5  | Bo Ikeda | in a cycle
(2 rows)
```

Both members of the loop, named. `WHERE w.cycle = 0` stops the recursion one
step **after** the repeat is detected, which is what lets the flag be reported
rather than merely acted on.

That query belongs in a data-quality check rather than in a report. A cycle in
a reporting line is a broken record, and the fix is to correct the row, not to
make every query tolerate it.

## Why it works

A recursive CTE is a loop written as a query. It has three parts and the
middle one is where people get confused:

```text
WITH RECURSIVE chain AS (
    <anchor>          -- runs once, seeds the result
    UNION ALL
    <recursive term>  -- runs repeatedly, each pass reading the PREVIOUS pass
)
```

The recursive term does not see the whole accumulated result. It sees only the
rows the last pass produced, which is why `chain` inside it behaves like a
queue rather than like a table:

```text
pass 0 (anchor):  Dana                          depth 0
pass 1:           Paul, Mei, Nia                depth 1   ← joined against pass 0
pass 2:           Ines, Jon, Arjun, Sara, …     depth 2   ← joined against pass 1
pass 3:           Leo                           depth 3?
pass 4:           (nothing new) → stop
```

Termination is a consequence, not an instruction. The loop stops when a pass
returns zero rows, which happens naturally in a tree because each level is
closer to the leaves. A cycle breaks that guarantee: following the loop always
produces a row, so the pass is never empty and the loop never ends.

That is the one idea worth carrying away. **A recursive CTE terminates because
the data is acyclic, not because the query says to stop.** Every guard —
depth limits, path checks, visited sets — exists to restore a property the
data was supposed to have.

The accumulators are the other half. Each pass can only read the previous
pass's columns, so anything that needs to survive the whole walk must be
carried forward explicitly. `depth + 1` and `path || name` are the two
standard ones, and `seen` is the same trick used for correctness rather than
for display.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No guard on untrusted data | The query never returns | A path check, or a depth limit |
| `UNION` instead of `UNION ALL` | Slower, and can hide a cycle by de-duplicating it | `UNION ALL` |
| Anchoring on `manager_id IS NULL` only | Anyone in a cycle is silently absent | Compare the count with the table |
| Depth limit as the only guard | A deep hierarchy is truncated and looks complete | Check the path |
| `LIKE '%5%'` for the visited check | Matches 15, 25, 50 | Delimit with commas |
| Expecting the recursive term to see all rows | It sees only the previous pass | Carry what you need forward |
| Walking the whole tree for one person's chain | Reads every row to answer a question about three | Anchor on the person, walk up |

## Practice

<details><summary><strong>Medium.</strong> HR wants team sizes: for each manager, how many people sit anywhere beneath them, not just their direct reports.</summary>

"Anywhere beneath" is the transitive closure. Walk down from every employee
and count what the walk reaches.

```sql
WITH RECURSIVE below AS (
    SELECT id AS root, id AS descendant, 0 AS depth
    FROM employees

    UNION ALL

    SELECT b.root, e.id, b.depth + 1
    FROM employees AS e
    JOIN below AS b ON b.descendant = e.manager_id
)
SELECT e.id, e.name, e.department,
       COUNT(*) FILTER (WHERE b.depth = 1) AS direct_reports,
       COUNT(*) FILTER (WHERE b.depth > 0) AS total_beneath,
       MAX(b.depth) AS levels_beneath
FROM employees AS e
JOIN below AS b ON b.root = e.id
GROUP BY e.id, e.name, e.department
ORDER BY total_beneath DESC, e.id;
```

```output
id | name           | department  | direct_reports | total_beneath | levels_beneath
---+----------------+-------------+----------------+---------------+---------------
1  | Dana Reed      | Executive   | 3              | 9             | 2
5  | Mei Chen       | Engineering | 3              | 3             | 1
2  | Paul Mensah    | Sales       | 2              | 2             | 1
9  | Nia Mwangi     | Support     | 1              | 1             | 1
3  | Ines Costa     | Sales       | 0              | 0             | 0
4  | Jon Alvarez    | Sales       | 0              | 0             | 0
6  | Arjun Nair     | Engineering | 0              | 0             | 0
7  | Sara Lindqvist | Engineering | 0              | 0             | 0
8  | Tariq Aziz     | Engineering | 0              | 0             | 0
10 | Leo Fischer    | Support     | 0              | 0             | 0
(10 rows)
```

Dana has three direct reports and nine people beneath her, which is everybody
else. Mei has three direct and three total, because her reports have none of
their own.

The anchor is every employee rather than just the top, which is what makes the
result one row per manager instead of one walk. `depth = 0` is each person
paired with themselves, excluded from both counts by the `FILTER` conditions
and used by the `JOIN` to keep managers with no reports in the result.

`MAX(b.depth)` gives the height of each subtree. Dana's is 2, so the company
has three levels counting her own.

This is the expensive query on the page. It walks the tree once per employee,
so the work is roughly the number of employees multiplied by the average
depth. A single walk from the root with a path column answers most of the same
questions for a fraction of the cost.

</details>

<details><summary><strong>Hard.</strong> Find the lowest common manager of any two employees — the person both report to, as far down the tree as possible.</summary>

Both chains to the top, then the deepest shared member. The chains come from
the same upward walk run for each person.

```sql
WITH RECURSIVE ancestry AS (
    SELECT id AS person, id AS ancestor, manager_id, 0 AS steps
    FROM employees

    UNION ALL

    SELECT a.person, m.id, m.manager_id, a.steps + 1
    FROM employees AS m
    JOIN ancestry AS a ON a.manager_id = m.id
),
pair AS (
    SELECT 8 AS a_id, 4 AS b_id   -- Tariq Aziz and Jon Alvarez
)
SELECT (SELECT name FROM employees WHERE id = p.a_id) AS employee_a,
       (SELECT name FROM employees WHERE id = p.b_id) AS employee_b,
       m.name AS lowest_common_manager,
       aa.steps AS steps_from_a,
       ab.steps AS steps_from_b
FROM pair AS p
JOIN ancestry AS aa ON aa.person = p.a_id
JOIN ancestry AS ab ON ab.person = p.b_id AND ab.ancestor = aa.ancestor
JOIN employees AS m ON m.id = aa.ancestor
ORDER BY aa.steps + ab.steps
LIMIT 1;
```

```output
employee_a | employee_b  | lowest_common_manager | steps_from_a | steps_from_b
-----------+-------------+-----------------------+--------------+-------------
Tariq Aziz | Jon Alvarez | Dana Reed             | 2            | 2
(1 row)
```

Dana Reed, two steps from each of them. They are in different departments, so
the only person above both is the one at the top.

The `ancestry` CTE includes each person as their own ancestor at step 0. That
matters: if one employee manages the other, the answer should be the manager
themselves, and without the zero-step row the query would skip past them to
their own manager.

```sql
WITH RECURSIVE ancestry AS (
    SELECT id AS person, id AS ancestor, manager_id, 0 AS steps FROM employees
    UNION ALL
    SELECT a.person, m.id, m.manager_id, a.steps + 1
    FROM employees AS m JOIN ancestry AS a ON a.manager_id = m.id
),
pair AS (SELECT 10 AS a_id, 9 AS b_id)   -- Leo Fischer and his manager Nia
SELECT m.name AS lowest_common_manager, aa.steps AS from_a, ab.steps AS from_b
FROM pair AS p
JOIN ancestry AS aa ON aa.person = p.a_id
JOIN ancestry AS ab ON ab.person = p.b_id AND ab.ancestor = aa.ancestor
JOIN employees AS m ON m.id = aa.ancestor
ORDER BY aa.steps + ab.steps
LIMIT 1;
```

```output
lowest_common_manager | from_a | from_b
----------------------+--------+-------
Nia Mwangi            | 1      | 0
(1 row)
```

Nia Mwangi, one step from Leo and zero from herself. That is the case the
step-0 row exists for.

`ORDER BY aa.steps + ab.steps LIMIT 1` picks the deepest shared ancestor,
because the sum of the two distances is smallest for the closest common
manager. Sorting on either distance alone would be wrong — the ancestor
nearest to A is not necessarily the one nearest to both.

The pair is written as a CTE rather than as two literals in the `WHERE`
clause, so swapping which two people are compared touches one line. In an
application that CTE becomes two bind parameters.

</details>

:::keypoints
- A recursive CTE is an anchor, a `UNION ALL`, and a term that reads only the previous pass.
- Carry `depth` and `path` forward explicitly; nothing else survives a pass.
- Termination depends on the data being acyclic, not on anything in the query.
- A cycle either hides rows (anchored at the top) or loops forever (anchored inside it).
- A depth limit cannot distinguish a cycle from a deep tree; a path check can.
- Delimit the visited list with commas, or `LIKE` matches ids by substring.
:::
