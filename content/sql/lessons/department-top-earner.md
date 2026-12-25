---
title: Department top earner
description: Routing an approval to each department's highest earner, why a tie stalls the queue, and the difference between keeping every tied row and picking exactly one.
kind: lesson
track: sql
block: J · Interview queries
order: 63
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Rank inside each department with a window function and take the top. Use RANK when every tied top earner should be returned, and ROW_NUMBER with a deterministic tie-break when the caller needs exactly one row per department.
faq:
  - question: Why does GROUP BY department with MAX(salary) and name not work?
    answer: The name is not functionally dependent on the group, so the database either rejects the query or picks an arbitrary row. SQLite picks one silently, which is worse.
  - question: RANK or ROW_NUMBER here?
    answer: It depends on the caller. RANK returns every person tied at the top; ROW_NUMBER returns exactly one. Neither is more correct — but a routing table needs one row.
  - question: How do I make ROW_NUMBER deterministic?
    answer: Add a unique column to the ORDER BY, such as hired_on then id. Without one, two runs of the same query can hand the approval to different people.
  - question: Why does my query drop a department?
    answer: Because an inner join or a WHERE against the aggregate removes departments with no employees. Start from the department list and LEFT JOIN the ranking onto it.
---

**Difficulty: Medium** · Tables: `employees` · Needs: `PARTITION BY`

Purchases above a limit route to the highest-paid person in the requester's
department. That routing table is a query, and it runs every night.

## The problem

| Rule | Why it is there |
| --- | --- |
| One row per department | The router reads one approver per department |
| Name the person, not the figure | A salary cannot approve anything |
| Never ambiguous | Two people tied at the top stalls the request |
| Never short | A department missing from the table silently routes nowhere |

Rule 3 is the live one. The sample payroll already contains a tie at the top
of a department, so this is not a hypothetical.

## The data

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT department, name, salary, hired_on
FROM employees ORDER BY department, salary DESC;
```

```output
department  | name           | salary | hired_on
------------+----------------+--------+-----------
Engineering | Mei Chen       | 140000 | 2020-08-24
Engineering | Sara Lindqvist | 128000 | 2022-04-25
Engineering | Arjun Nair     | 115000 | 2021-11-08
Engineering | Tariq Aziz     | 98000  | 2023-09-18
Executive   | Dana Reed      | 185000 | 2019-01-07
Sales       | Paul Mensah    | 120000 | 2020-03-16
Sales       | Ines Costa     | 92000  | 2021-06-01
Sales       | Jon Alvarez    | 92000  | 2022-02-14
Support     | Nia Mwangi     | 67000  | 2023-01-30
Support     | Leo Fischer    | 67000  | 2024-05-13
(10 rows)
```

Support has **two** top earners on 67000. Any query returning "the top
earner" per department has to decide what to do about that.

:::syntax
```sql
SELECT department, name, salary FROM (
    SELECT department, name, salary,
           RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS place
    FROM employees
) WHERE place = 1;
```

"Rank inside each department, then keep first place."
:::

| Approach | Rows for Support | One row always | Jump to |
| --- | --- | --- | --- |
| `RANK() = 1` | 2 | No | [Solution 1](#solution-1-rank-keeping-every-tie) |
| `ROW_NUMBER() = 1` | 1 | Yes | [Solution 2](#solution-2-row-number-exactly-one) |
| Join to the aggregate | 2 | No | [Solution 3](#solution-3-join-to-the-aggregate) |

## The wrong answer most people try first

```sql
SELECT department, name, MAX(salary) AS top_salary
FROM employees
GROUP BY department;
```

```output
department  | name        | top_salary
------------+-------------+-----------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Sales       | Paul Mensah | 120000
Support     | Nia Mwangi  | 67000
(4 rows)
```

Those names are all correct, and the query is still wrong. `MAX(salary)` is
computed per group; `name` is not. Engineering's group holds four names and
the engine hands back one of them.

It picks the right one here because of a narrow SQLite rule. With **exactly
one** `MIN` or `MAX` in the select list, bare columns are read from that
extreme row. The rule is documented SQLite behaviour rather than standard
SQL, and the word "one" is load-bearing.

Finance asks for a second column — when the department last hired — and the
rule stops applying:

```sql
SELECT department, name,
       MAX(salary)   AS top_salary,
       MAX(hired_on) AS last_hire
FROM employees
GROUP BY department
ORDER BY department;
```

```output
department  | name        | top_salary | last_hire
------------+-------------+------------+-----------
Engineering | Tariq Aziz  | 140000     | 2023-09-18
Executive   | Dana Reed   | 185000     | 2019-01-07
Sales       | Jon Alvarez | 120000     | 2022-02-14
Support     | Leo Fischer | 67000      | 2024-05-13
(4 rows)
```

Engineering now routes to **Tariq Aziz**, who earns 98000, printed beside a
top salary of 140000. Sales routes to Jon Alvarez on 92000, beside 120000.
Two aggregates, and the name belongs to neither of them.

Nothing warned you. No error, no null, no duplicate row — just a different
person holding the approval, in a column that still looks plausible.

PostgreSQL rejects both of these queries outright, and so does MySQL under
`ONLY_FULL_GROUP_BY`. SQLite answers them. That is the real hazard: a routing
table that passes review and breaks when somebody adds a column.

:::warning
A bare column alongside an aggregate is not "the matching row". It is one row
out of the group, chosen by the engine. Never build a routing rule on it.
:::

## Solution 1: RANK, keeping every tie

```sql
SELECT department, name, salary FROM (
    SELECT department, name, salary,
           RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS place
    FROM employees
)
WHERE place = 1
ORDER BY department;
```

```output
department  | name        | salary
------------+-------------+-------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Sales       | Paul Mensah | 120000
Support     | Nia Mwangi  | 67000
Support     | Leo Fischer | 67000
(5 rows)
```

Five rows for four departments. Support returns both people, which is the
honest answer to "who is the top earner" and the wrong shape for the router.

This is the version to give when the caller is a person. Two names and a note
that they are tied is useful; one name silently chosen is not.

## Solution 2: ROW_NUMBER, exactly one

```sql
SELECT department, name, salary FROM (
    SELECT department, name, salary,
           ROW_NUMBER() OVER (
               PARTITION BY department ORDER BY salary DESC, hired_on, id
           ) AS place
    FROM employees
)
WHERE place = 1
ORDER BY department;
```

```output
department  | name        | salary
------------+-------------+-------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Sales       | Paul Mensah | 120000
Support     | Nia Mwangi  | 67000
(4 rows)
```

Four rows for four departments. Support resolves to Nia Mwangi, and it
resolves to her *every time*, because `hired_on` then `id` breaks the tie.

The tie-break is the part that matters. Without it:

```sql
SELECT department, name, salary FROM (
    SELECT department, name, salary,
           ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC) AS place
    FROM employees
)
WHERE place = 1 AND department = 'Support';
```

```output
department | name       | salary
-----------+------------+-------
Support    | Nia Mwangi | 67000
(1 row)
```

One row, which is the right shape and an unsafe answer. `ROW_NUMBER` must
assign 1 and 2 to the two tied rows, and nothing says which gets 1. A
different query plan, an index change or a `VACUUM` can swap them.

:::tip
`ORDER BY salary DESC, hired_on, id` ends in a unique column. That makes the
ordering total, so the result cannot change between runs. Longest-serving
wins the tie, which is also a rule you can defend to the person who lost it.
:::

## Solution 3: join to the aggregate

The pre-window-function answer, still worth knowing because it reads well:

```sql
SELECT e.department, e.name, e.salary
FROM employees AS e
JOIN (
    SELECT department, MAX(salary) AS top_salary
    FROM employees GROUP BY department
) AS tops
  ON tops.department = e.department AND tops.top_salary = e.salary
ORDER BY e.department;
```

```output
department  | name        | salary
------------+-------------+-------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Sales       | Paul Mensah | 120000
Support     | Nia Mwangi  | 67000
Support     | Leo Fischer | 67000
(5 rows)
```

Two passes over the table, and the same tie behaviour as `RANK` — Support
returns twice. Both halves of the join condition are required; drop the
department half and every employee matches every department's maximum.

## Never short: departments with nobody in them

Every form above starts from `employees`, so a department with no staff
cannot appear. Here is what that looks like when the department list is
real:

```sql setup
CREATE TABLE departments (
    name       TEXT PRIMARY KEY,
    cost_centre TEXT NOT NULL
);

INSERT INTO departments (name, cost_centre) VALUES
    ('Engineering', 'CC-100'),
    ('Executive',   'CC-001'),
    ('Sales',       'CC-200'),
    ('Support',     'CC-300'),
    ('Legal',       'CC-400');
```

Legal is funded and unstaffed — a department the router still has to have a
row for.

```sql
SELECT d.name AS department, top.name AS approver, top.salary
FROM departments AS d
LEFT JOIN (
    SELECT department, name, salary,
           ROW_NUMBER() OVER (
               PARTITION BY department ORDER BY salary DESC, hired_on, id
           ) AS place
    FROM employees
) AS top
  ON top.department = d.name AND top.place = 1
ORDER BY d.name;
```

```output
department  | approver    | salary
------------+-------------+-------
Engineering | Mei Chen    | 140000
Executive   | Dana Reed   | 185000
Legal       | NULL        | NULL
Sales       | Paul Mensah | 120000
Support     | Nia Mwangi  | 67000
(5 rows)
```

Five rows for five departments. Legal shows a blank approver, which the
router can escalate; a missing row it would simply not see.

Note where `top.place = 1` sits. In the `ON` clause it filters the right-hand
side before the join. Moved to `WHERE`, it would test Legal's `NULL` place
against 1, that test would be unknown, and Legal would vanish — turning the
outer join back into an inner one.

## Why it works

`PARTITION BY department` is the whole idea. It restarts the window at every
department boundary, so the ranking is computed inside each group instead of
across the table.

The rest is a choice the SQL cannot make for you:

| Question | Function |
| --- | --- |
| Who is tied at the top? | `RANK` — every tied row, so the count varies |
| Who gets the approval? | `ROW_NUMBER` with a total order — exactly one row |

Both are correct answers to different questions. The bug is answering the
second question with a query that cannot promise one row, or the first with a
query that silently drops a name.

The `GROUP BY` version fails for a different reason. An aggregate collapses
a group to one row, and `name` has no single value in that group. SQL that
rejects the query is doing you a favour. SQLite's answer is a guess, and a
guess that is stable in a ten-row test table.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `GROUP BY department` with a bare `name` | An arbitrary name per group, stable in testing | Rank, then filter |
| `ROW_NUMBER` with no unique tie-break | One row, but possibly a different person each run | End `ORDER BY` with `id` |
| `RANK` where the caller needs one row | Extra rows on a tie, so the router sees two approvers | `ROW_NUMBER` |
| `WHERE place = 1` in the outer query of a `LEFT JOIN` | Unstaffed departments vanish | Put it in the `ON` clause |
| Joining to the aggregate on salary only | Every employee matches every department's maximum | Join on both columns |
| `MAX(salary)` as the answer | A number cannot approve a purchase | Return the person |

## Practice

<details><summary><strong>Medium.</strong> The router also wants a fallback. For each department return the approver and the deputy — the next distinct salary level down — with blanks where there is no deputy.</summary>

Two different rankings over the same window. `ROW_NUMBER` picks the single
approver; `DENSE_RANK` identifies the next pay level, which is not the same
as the next row.

```sql
WITH ranked AS (
    SELECT department, name, salary,
           ROW_NUMBER() OVER (
               PARTITION BY department ORDER BY salary DESC, hired_on, id
           ) AS seat,
           DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS level
    FROM employees
)
SELECT department,
       MAX(CASE WHEN seat = 1 THEN name END) AS approver,
       MIN(CASE WHEN level = 2 THEN name END) AS deputy
FROM ranked
GROUP BY department
ORDER BY department;
```

```output
department  | approver    | deputy
------------+-------------+---------------
Engineering | Mei Chen    | Sara Lindqvist
Executive   | Dana Reed   | NULL
Sales       | Paul Mensah | Ines Costa
Support     | Nia Mwangi  | NULL
(4 rows)
```

Support has no deputy. Nia and Leo are on the same figure, so the department
has two people and one pay level — `DENSE_RANK` never issues a 2. Executive
has no deputy because it has one employee. Same blank, two different reasons.

`MIN(CASE …)` rather than `MAX` for the deputy is deliberate: Engineering's
level 2 holds one person, but a level holding two would otherwise return a
name chosen by sort order. `MIN` at least makes that choice explicit and
repeatable.

</details>

<details><summary><strong>Hard.</strong> Finance wants the routing table annotated: each approver, the gap to the next pay level below them, and what share of the department's payroll they take.</summary>

Three different scopes in one row — the approver's own salary, a value from
another row, and a total over the whole partition. Window functions can
produce all three in a single pass, with no self join.

```sql
WITH ranked AS (
    SELECT department, name, salary,
           ROW_NUMBER() OVER (
               PARTITION BY department ORDER BY salary DESC, hired_on, id
           ) AS seat,
           salary - LEAD(salary) OVER (
               PARTITION BY department ORDER BY salary DESC
           ) AS gap_below,
           ROUND(100.0 * salary / SUM(salary) OVER (PARTITION BY department), 1) AS pct_of_payroll
    FROM employees
)
SELECT department, name, salary, gap_below, pct_of_payroll
FROM ranked
WHERE seat = 1
ORDER BY department;
```

```output
department  | name        | salary | gap_below | pct_of_payroll
------------+-------------+--------+-----------+---------------
Engineering | Mei Chen    | 140000 | 12000     | 29.1
Executive   | Dana Reed   | 185000 | NULL      | 100.0
Sales       | Paul Mensah | 120000 | 28000     | 39.5
Support     | Nia Mwangi  | 67000  | 0         | 50.0
(4 rows)
```

Read Support's row. `gap_below` is 0, not `NULL`, because Leo earns the same
as Nia — there is a row below and no gap. Executive's is `NULL`: no row
below at all. Those two cases look alike in a report and mean opposite
things.

`SUM(salary) OVER (PARTITION BY department)` has no `ORDER BY`, so its frame
is the whole partition rather than a running total. That is the one-word
difference between "share of department payroll" and "share of payroll so
far", and it is the most common mistake in this shape.

The `WHERE seat = 1` runs after the windows are computed, which is why the
percentage is still of the full department. Filter to the top earner first
and every share becomes 100%.

</details>

:::keypoints
- `PARTITION BY` restarts the ranking at each group, which is the whole mechanism.
- `RANK` keeps every tied row; `ROW_NUMBER` guarantees one. Pick by what the caller needs.
- A `ROW_NUMBER` tie-break must end in a unique column or the winner can change between runs.
- A bare column beside an aggregate is an arbitrary row, and SQLite will not tell you.
- To keep empty groups, start from the group list and put the rank filter in `ON`.
:::
