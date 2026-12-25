---
title: Employees earning more than their manager
description: The pay-inversion audit that runs before every raise cycle, the self join that finds it, and the greater-than sign that decides whether equal pay counts.
kind: lesson
track: sql
block: J · Interview queries
order: 62
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Join employees to itself on manager_id = id, then compare the two salary columns. Use an inner join so people with no manager are excluded, and decide deliberately whether equal pay counts as an inversion — greater-than and greater-or-equal give different audits.
faq:
  - question: Why a self join rather than two tables?
    answer: Because a manager is an employee. The relationship lives inside one table, so the query needs two names for the same table and compares a row against the row it points at.
  - question: Should I use LEFT JOIN or INNER JOIN?
    answer: Inner. Somebody with no manager has nothing to be paid more than, so dropping them is correct. A LEFT JOIN keeps them and the comparison against NULL filters them out anyway.
  - question: Does equal pay count as an inversion?
    answer: That is a policy question, not a SQL one. Greater-than reports only strict inversions; greater-or-equal also reports compression, where a manager and report are on the same figure.
  - question: Why does the audit return no rows?
    answer: Because a clean payroll has no inversions. An audit that finds nothing is working. Run it against proposed raises rather than current pay and it starts earning its keep.
---

**Difficulty: Easy** · Tables: `employees` · Needs: a self join

Every raise cycle, one report runs before anything is approved: has anyone
been proposed more than the person they report to?

## The problem

Pay inversion is a real governance problem. A manager who earns less than
their own report cannot be given a raise budget to allocate, and the
conversation that follows is expensive.

| Rule | Why it is there |
| --- | --- |
| Compare each person to *their own* manager | Not to the department head, and not to the average |
| Skip people with no manager | Dana reports to nobody and so cannot be inverted |
| Say whether equal pay counts | A manager and report on the same figure is compression, not inversion — and may still need flagging |

## The data

This page uses the [sample database](/sql/the-sample-database/). Every
employee carries a `manager_id` pointing back into the same table.

```sql
SELECT id, name, manager_id, salary FROM employees ORDER BY id;
```

```output
id | name           | manager_id | salary
---+----------------+------------+-------
1  | Dana Reed      | NULL       | 185000
2  | Paul Mensah    | 1          | 120000
3  | Ines Costa     | 2          | 92000
4  | Jon Alvarez    | 2          | 92000
5  | Mei Chen       | 1          | 140000
6  | Arjun Nair     | 5          | 115000
7  | Sara Lindqvist | 5          | 128000
8  | Tariq Aziz     | 5          | 98000
9  | Nia Mwangi     | 1          | 67000
10 | Leo Fischer    | 9          | 67000
(10 rows)
```

Two rows matter before any query is written. Dana Reed has `manager_id`
`NULL`, and Leo Fischer earns exactly what his manager Nia earns.

:::syntax
```sql
SELECT e.name
FROM employees AS e
JOIN employees AS m ON m.id = e.manager_id
WHERE e.salary > m.salary;
```

"Two names for one table: `e` is the employee, `m` is the row `e` points at."
:::

## The audit on current pay

```sql
SELECT e.name AS employee, e.salary AS pay,
       m.name AS manager,  m.salary AS manager_pay
FROM employees AS e
JOIN employees AS m ON m.id = e.manager_id
WHERE e.salary > m.salary
ORDER BY e.name;
```

```output
employee | pay | manager | manager_pay
---------+-----+---------+------------
(0 rows)
```

**Zero rows, and that is the correct answer.** Current payroll has no
inversions. An audit that finds nothing is doing its job; the trap is
concluding your query works because it returned what you expected.

## Proving the query can find something

Never ship an audit you have not seen fire. Here are the raises Compensation
has proposed for the next cycle:

```sql setup
CREATE TABLE proposed_salary (
    employee_id INTEGER PRIMARY KEY REFERENCES employees(id),
    salary      INTEGER NOT NULL
);

INSERT INTO proposed_salary (employee_id, salary) VALUES
    (1,  185000),  -- Dana Reed, no change
    (2,  126000),  -- Paul Mensah
    (3,   99000),  -- Ines Costa
    (4,  128000),  -- Jon Alvarez, a large counter-offer
    (5,  144000),  -- Mei Chen
    (6,  119000),  -- Arjun Nair
    (7,  150000),  -- Sara Lindqvist, promoted
    (8,  101000),  -- Tariq Aziz
    (9,   69000),  -- Nia Mwangi
    (10,  69000);  -- Leo Fischer, matched to Nia
```

Same people, same reporting lines, proposed figures. Now run the audit
against those instead:

```sql
SELECT e.name AS employee, pe.salary AS proposed,
       m.name AS manager,  pm.salary AS manager_proposed,
       pe.salary - pm.salary AS over_by
FROM employees AS e
JOIN employees AS m        ON m.id = e.manager_id
JOIN proposed_salary AS pe ON pe.employee_id = e.id
JOIN proposed_salary AS pm ON pm.employee_id = m.id
WHERE pe.salary > pm.salary
ORDER BY over_by DESC;
```

```output
employee       | proposed | manager     | manager_proposed | over_by
---------------+----------+-------------+------------------+--------
Sara Lindqvist | 150000   | Mei Chen    | 144000           | 6000
Jon Alvarez    | 128000   | Paul Mensah | 126000           | 2000
(2 rows)
```

Two inversions, caught before approval. Jon Alvarez's counter-offer puts him
above Paul, who manages him. Sara's promotion puts her above Mei.

Four table references, one table. `e` and `m` name the people; `pe` and `pm`
name their proposed figures. Each alias is a separate row the query is
looking at.

## The sign that decides the policy

Leo Fischer is proposed 69000. So is Nia Mwangi, who manages him. `>` does
not report that:

```sql
SELECT e.name AS employee, pe.salary AS proposed,
       m.name AS manager, pm.salary AS manager_proposed
FROM employees AS e
JOIN employees AS m        ON m.id = e.manager_id
JOIN proposed_salary AS pe ON pe.employee_id = e.id
JOIN proposed_salary AS pm ON pm.employee_id = m.id
WHERE pe.salary >= pm.salary
ORDER BY e.name;
```

```output
employee       | proposed | manager     | manager_proposed
---------------+----------+-------------+-----------------
Jon Alvarez    | 128000   | Paul Mensah | 126000
Leo Fischer    | 69000    | Nia Mwangi  | 69000
Sara Lindqvist | 150000   | Mei Chen    | 144000
(3 rows)
```

Three rows instead of two. Leo appears, flagged at exactly equal pay.

| Sign | Reports | Use when |
| --- | --- | --- |
| `>` | Strict inversion | The policy forbids a report out-earning a manager |
| `>=` | Inversion and compression | The policy also requires a visible gap |

Neither is right in general. Pick one, name it in the column header, and the
report stops being ambiguous.

## Why the inner join is the right join

A `LEFT JOIN` keeps Dana, who has no manager:

```sql
SELECT e.name AS employee, m.name AS manager,
       e.salary > COALESCE(m.salary, 0) AS flagged
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
WHERE e.manager_id IS NULL;
```

```output
employee  | manager | flagged
----------+---------+--------
Dana Reed | NULL    | 1
(1 row)
```

`COALESCE(m.salary, 0)` was needed to get an answer at all, and the answer it
gives — Dana out-earns a manager who does not exist — is nonsense. Without
the `COALESCE`:

```sql
SELECT e.name AS employee,
       e.salary > m.salary AS flagged
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
WHERE e.manager_id IS NULL;
```

```output
employee  | flagged
----------+--------
Dana Reed | NULL
(1 row)
```

`NULL`, not true and not false. Any comparison against `NULL` is unknown, so
`WHERE e.salary > m.salary` would discard Dana regardless.

That is the useful fact: the `LEFT JOIN` version and the `JOIN` version
return the same rows. The inner join just says so in the query instead of
leaving it to three-valued logic.

:::note
Writing `JOIN` here is a statement of intent. It tells the next reader that
excluding the unmanaged is deliberate, not an accident of null handling.
:::

## Without a join at all

A correlated subquery says the same thing:

```sql
SELECT e.name AS employee, pe.salary AS proposed
FROM employees AS e
JOIN proposed_salary AS pe ON pe.employee_id = e.id
WHERE pe.salary > (
    SELECT pm.salary
    FROM proposed_salary AS pm
    WHERE pm.employee_id = e.manager_id
)
ORDER BY e.name;
```

```output
employee       | proposed
---------------+---------
Jon Alvarez    | 128000
Sara Lindqvist | 150000
(2 rows)
```

Same two rows. Dana drops out without a word, because the subquery returns no
row for a `NULL` manager and a comparison to that is unknown.

This form reads well for one comparison and badly for several. Each extra
column about the manager is another subquery over the same row, where the
join fetched the whole manager row once.

## Why it works

A self join is one table with two names. Nothing about `employees AS m` makes
it a manager table — the `ON` clause does that, by saying which row to line
up beside which.

```text
e.id  e.name       e.manager_id        m.id  m.name
  7   Sara Lindqvist     5      ───▶     5   Mei Chen
  4   Jon Alvarez        2      ───▶     2   Paul Mensah
  1   Dana Reed        NULL     ───▶   (no match)
```

Once those pairs exist, the comparison is ordinary: two columns on one row.
The difficulty was never the comparison. It was getting the manager's salary
onto the same row as the employee's, and a join is how a row reaches another
row.

The null then takes care of itself. `NULL` matches nothing in a join
condition, so Dana has no partner and no row. Beginners reach for
`WHERE manager_id IS NOT NULL`, which is harmless and redundant — the join
has already done it.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Comparing to the department maximum | Finds people below the top earner, not people above their own manager | Join on `m.id = e.manager_id` |
| `ON m.manager_id = e.id` | The direction is reversed — you get managers paid more than their reports | `m.id = e.manager_id` |
| `LEFT JOIN` plus `COALESCE(m.salary, 0)` | Everyone with no manager is flagged | Inner join |
| `>` where the policy meant `>=` | Equal pay passes the audit silently | Decide, then label the column |
| Shipping an audit that returned zero rows | No evidence it can ever return one | Run it against data that should fire |
| Forgetting the alias on one side | `Error: ambiguous column name` or a self-comparison | Alias both references |

## Practice

<details><summary><strong>Medium.</strong> Reviewers want the whole cycle, not just the failures: every employee, their verdict, and the skip-level manager for context. Nobody may be dropped.</summary>

Two hops up the same table, so three aliases: the employee, the manager, and
the manager's manager.

```sql
SELECT e.name AS employee, pe.salary AS proposed,
       m.name AS manager, pm.salary AS manager_proposed,
       s.name AS skip_level,
       CASE
           WHEN m.id IS NULL          THEN 'no manager'
           WHEN pe.salary > pm.salary THEN 'inverted'
           ELSE 'ok'
       END AS verdict
FROM employees AS e
JOIN proposed_salary AS pe       ON pe.employee_id = e.id
LEFT JOIN employees AS m         ON m.id = e.manager_id
LEFT JOIN proposed_salary AS pm  ON pm.employee_id = m.id
LEFT JOIN employees AS s         ON s.id = m.manager_id
ORDER BY e.id;
```

```output
employee       | proposed | manager     | manager_proposed | skip_level | verdict
---------------+----------+-------------+------------------+------------+-----------
Dana Reed      | 185000   | NULL        | NULL             | NULL       | no manager
Paul Mensah    | 126000   | Dana Reed   | 185000           | NULL       | ok
Ines Costa     | 99000    | Paul Mensah | 126000           | Dana Reed  | ok
Jon Alvarez    | 128000   | Paul Mensah | 126000           | Dana Reed  | inverted
Mei Chen       | 144000   | Dana Reed   | 185000           | NULL       | ok
Arjun Nair     | 119000   | Mei Chen    | 144000           | Dana Reed  | ok
Sara Lindqvist | 150000   | Mei Chen    | 144000           | Dana Reed  | inverted
Tariq Aziz     | 101000   | Mei Chen    | 144000           | Dana Reed  | ok
Nia Mwangi     | 69000    | Dana Reed   | 185000           | NULL       | ok
Leo Fischer    | 69000    | Nia Mwangi  | 69000            | Dana Reed  | ok
(10 rows)
```

Ten rows for ten employees, two of them `inverted`. The same two the strict
audit found, now in context.

The joins are `LEFT` this time because nobody may be dropped. Dana has no
manager and so no verdict to give. Paul, Mei and Nia report straight to Dana,
so they have a manager and a blank skip level — a different blank, from a
different missing row.

The `CASE` is doing work a `WHERE` cannot. A filter would hide the unmatched
rows, and the question asked to keep them, so the verdict has to be a column
rather than a predicate.

Note that `WHEN m.id IS NULL` comes first. Reorder it after the comparison and
Dana's row falls through to `ELSE 'ok'`, because `185000 > NULL` is unknown
rather than true. The audit would then report a pass on a check it never
performed, which is the worst of the three possible answers.

</details>

<details><summary><strong>Hard.</strong> Rank the proposed raise cycle by risk: for each manager, how many of their direct reports end up within 5% of their own proposed pay.</summary>

"Within 5%" is a band, not an equality, so the comparison is arithmetic. And
the count is per manager, which means grouping by the manager side of the
self join.

```sql
SELECT m.name AS manager, pm.salary AS manager_proposed,
       COUNT(*) AS reports,
       SUM(CASE WHEN pe.salary >= pm.salary * 0.95 THEN 1 ELSE 0 END) AS within_5pct,
       MAX(pe.salary) AS highest_report
FROM employees AS m
JOIN proposed_salary AS pm ON pm.employee_id = m.id
JOIN employees AS e        ON e.manager_id = m.id
JOIN proposed_salary AS pe ON pe.employee_id = e.id
GROUP BY m.id, m.name, pm.salary
ORDER BY within_5pct DESC, manager;
```

```output
manager     | manager_proposed | reports | within_5pct | highest_report
------------+------------------+---------+-------------+---------------
Mei Chen    | 144000           | 3       | 1           | 150000
Nia Mwangi  | 69000            | 1       | 1           | 69000
Paul Mensah | 126000           | 2       | 1           | 128000
Dana Reed   | 185000           | 3       | 0           | 144000
(4 rows)
```

Nia's single report is at 100% of her pay. Mei has one of three reports
inside the band, and Paul one of two.

The join is written from the manager outwards this time — `m` is the driving
table and `e` the reports — because the result is one row per manager. The
same join written the other way round would need the `GROUP BY` on the far
side and reads backwards.

Tariq, Ines, Arjun, Sara, Jon and Leo manage nobody, so they are absent
rather than present with a zero. Returning them would need the ranking
`LEFT JOIN`ed onto the employee list, the same shape the
[top-earner routing table](/sql/department-top-earner/) needed for an
unstaffed department.

`SUM(CASE WHEN … THEN 1 ELSE 0 END)` is a conditional count. `COUNT(CASE WHEN
… THEN 1 END)` is the same thing shorter, because `COUNT` ignores nulls —
the longer form is here only to make the zero explicit.

</details>

:::keypoints
- A self join gives one table two names; the `ON` clause decides which row sits beside which.
- `m.id = e.manager_id` is the direction. Reversed, the audit answers the opposite question.
- An inner join excludes people with no manager, which is what the question wants.
- `NULL` matches nothing, so the null handling is already done — no `IS NOT NULL` needed.
- `>` against `>=` is a policy decision about whether equal pay counts. Label it.
- An audit that has never returned a row is untested, not clean.
:::
