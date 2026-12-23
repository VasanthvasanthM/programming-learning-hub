---
title: Employees earning more than their manager
description: The self-join interview question, why an inner join silently drops the employee with no manager, and the three ways to write the same comparison.
kind: lesson
track: sql
block: J · Interview queries
order: 62
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Self-join the table on manager_id = manager.id and compare the two salary columns. Use an inner join when people without a manager should be excluded, and say out loud that it excludes them.
faq:
  - question: Why does the query need the same table twice?
    answer: Because the comparison is between two rows of one table. Aliasing it twice gives each row its own name, which is what lets you put both salaries in the same expression.
  - question: Does an inner join lose anyone?
    answer: Yes — anyone with a NULL manager_id. That is usually correct here, since someone with no manager cannot out-earn one, but it should be a stated decision rather than an accident.
  - question: Can I do this without a join?
    answer: Yes, with a correlated subquery comparing against the manager's salary. It reads well and is usually slower, because the subquery runs once per row.
  - question: What about ties?
    answer: Strictly "more than" excludes equal salaries. If the question means "at least as much", use >= and expect the result to change.
---

The standard self-join question. The SQL is four lines; the thing being tested
is whether you notice who falls out of it.

This page uses the [sample database](/sql/the-sample-database/), whose
`employees` table points at itself through `manager_id`.

```sql
SELECT e.id, e.name, e.salary, e.manager_id,
       m.name AS manager, m.salary AS manager_salary
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
ORDER BY e.id;
```

```output
id | name           | salary | manager_id | manager     | manager_salary
---+----------------+--------+------------+-------------+---------------
1  | Dana Reed      | 185000 | NULL       | NULL        | NULL
2  | Paul Mensah    | 120000 | 1          | Dana Reed   | 185000
3  | Ines Costa     | 92000  | 2          | Paul Mensah | 120000
4  | Jon Alvarez    | 92000  | 2          | Paul Mensah | 120000
5  | Mei Chen       | 140000 | 1          | Dana Reed   | 185000
6  | Arjun Nair     | 115000 | 5          | Mei Chen    | 140000
7  | Sara Lindqvist | 128000 | 5          | Mei Chen    | 140000
8  | Tariq Aziz     | 98000  | 5          | Mei Chen    | 140000
9  | Nia Mwangi     | 67000  | 1          | Dana Reed   | 185000
10 | Leo Fischer    | 67000  | 9          | Nia Mwangi  | 67000
(10 rows)
```

Ten employees, nine with a manager. **Dana Reed has `NULL`** — the chief
executive reports to nobody, which is the row that decides whether your
answer is right.

## The answer

```sql
SELECT e.name AS employee, e.salary,
       m.name AS manager, m.salary AS manager_salary
FROM employees AS e
JOIN employees AS m ON m.id = e.manager_id
WHERE e.salary > m.salary
ORDER BY e.salary DESC;
```

```output
employee | salary | manager | manager_salary
---------+--------+---------+---------------
(0 rows)
```

**Nobody.** Zero rows — in this organisation every manager out-earns every
one of their reports.

An empty result is the uncomfortable case, because it looks identical to a
broken query. The next step is not to assume either way; it is to prove the
query works.

## Proving the query is right

```sql
WITH staff(id, name, manager_id, salary) AS (
    VALUES (1, 'Dana',  NULL, 185000),
           (2, 'Paul',  1,    120000),
           (3, 'Ines',  2,    150000),   -- out-earns Paul
           (4, 'Jon',   2,    120000),   -- equal to Paul
           (5, 'Mei',   1,    200000)    -- out-earns Dana
)
SELECT e.name AS employee, e.salary,
       m.name AS manager, m.salary AS manager_salary
FROM staff AS e
JOIN staff AS m ON m.id = e.manager_id
WHERE e.salary > m.salary
ORDER BY e.salary DESC;
```

```output
employee | salary | manager | manager_salary
---------+--------+---------+---------------
Mei      | 200000 | Dana    | 185000
Ines     | 150000 | Paul    | 120000
(2 rows)
```

Two rows, and Jon is correctly absent — equal is not "more than". Now the
query is demonstrated, and the empty result on the real table is a fact about
the data rather than a bug.

**Build the failing case when the answer is empty.** It is the single most
useful habit this question teaches.

## The inner join drops someone

```sql
SELECT
    (SELECT COUNT(*) FROM employees) AS all_employees,
    (SELECT COUNT(*) FROM employees AS e
     JOIN employees AS m ON m.id = e.manager_id) AS considered_by_inner_join;
```

```output
all_employees | considered_by_inner_join
--------------+-------------------------
10            | 9
(1 row)
```

Nine of ten. Dana Reed never reaches the `WHERE` clause at all, because an
inner join requires a matching manager row and `NULL` matches nothing.

Here that is **correct** — a person with no manager cannot out-earn one. But
it is correct by luck unless you say so, and the same inner join is a bug in
the neighbouring question:

```sql
SELECT e.name AS employee, COALESCE(m.name, '(no manager)') AS manager
FROM employees AS e
LEFT JOIN employees AS m ON m.id = e.manager_id
WHERE m.id IS NULL OR e.salary <= m.salary
ORDER BY e.name;
```

```output
employee       | manager
---------------+-------------
Arjun Nair     | Mei Chen
Dana Reed      | (no manager)
Ines Costa     | Paul Mensah
Jon Alvarez    | Paul Mensah
Leo Fischer    | Nia Mwangi
Mei Chen       | Dana Reed
Nia Mwangi     | Dana Reed
Paul Mensah    | Dana Reed
Sara Lindqvist | Mei Chen
Tariq Aziz     | Mei Chen
(10 rows)
```

"Everyone who does *not* out-earn their manager" has ten rows, not nine —
Dana belongs in it, and an inner join would have lost her. Same two tables,
same join condition, and the `LEFT JOIN` is now mandatory.

## Three ways to write it

```sql
SELECT e.name AS employee
FROM employees AS e
JOIN employees AS m ON m.id = e.manager_id
WHERE e.salary > m.salary
ORDER BY e.name;
```

```output
employee
--------
(0 rows)
```

```sql
SELECT e.name AS employee
FROM employees AS e
WHERE e.salary > (SELECT m.salary FROM employees AS m WHERE m.id = e.manager_id)
ORDER BY e.name;
```

```output
employee
--------
(0 rows)
```

```sql
SELECT e.name AS employee
FROM employees AS e
WHERE EXISTS (
    SELECT 1 FROM employees AS m
    WHERE m.id = e.manager_id AND m.salary < e.salary
)
ORDER BY e.name;
```

```output
employee
--------
(0 rows)
```

All three agree. They differ in how they treat the no-manager row, which is
the part worth understanding:

```text
JOIN                 Dana excluded — no matching row to join to
scalar subquery      Dana's subquery returns NULL;
                     salary > NULL is unknown, so the row is not kept
EXISTS               Dana's subquery finds nothing, so EXISTS is false
```

Three different mechanisms arriving at the same exclusion — by missing row,
by three-valued logic, and by emptiness. That they coincide here is why the
question is a good one: it looks like one answer and is actually three, and
only one of them survives a change to the requirement.

## Variations an interviewer adds

```sql
SELECT e.name AS employee, e.salary, m.salary AS manager_salary,
       e.salary - m.salary AS gap
FROM employees AS e
JOIN employees AS m ON m.id = e.manager_id
WHERE e.salary >= m.salary
ORDER BY gap DESC, e.name;
```

```output
employee    | salary | manager_salary | gap
------------+--------+----------------+----
Leo Fischer | 67000  | 67000          | 0
(1 row)
```

`>=` instead of `>` finds nobody here either. And the more interesting
version, "who earns more than their *department's* average":

```sql
SELECT name, department, salary,
       ROUND(AVG(salary) OVER (PARTITION BY department)) AS dept_average
FROM employees
WHERE salary > (
    SELECT AVG(s.salary) FROM employees AS s WHERE s.department = employees.department
)
ORDER BY department, salary DESC;
```

```output
name           | department  | salary | dept_average
---------------+-------------+--------+-------------
Mei Chen       | Engineering | 140000 | 134000.0
Sara Lindqvist | Engineering | 128000 | 134000.0
Paul Mensah    | Sales       | 120000 | 120000.0
(3 rows)
```

Four people. Note this cannot be written as a self join on a key — the
comparison is against an aggregate of a group, not against another row, which
is what makes it a window-function or correlated-subquery problem instead.

## Why it works

A self join exists because the comparison you want is **between two rows of
one table**, and SQL expressions can only see one row at a time. Aliasing the
table twice gives the optimiser two independent row sources that happen to
read the same storage, so `e.salary` and `m.salary` become two columns of one
result row and an ordinary `>` compares them.

That framing explains why `manager_id` matters more than the salaries do. The
join condition is what pairs an employee with the *right* manager; without it
you get every employee against every employee, and the `WHERE` clause would
then be comparing unrelated people. The salary comparison is the easy half.

The `NULL` behaviour follows from what a join is. An inner join emits a row
only when the condition is true, and `m.id = NULL` is unknown rather than
true — so a row with no manager produces no output row and never reaches the
filter. Nothing special-cases managers; it is the same rule that governs every
join in SQL.

Which leaves the real lesson, the one the question is actually set to find:
**an inner join is a filter you did not write.** It silently removes rows that
fail to match, and whether that is the behaviour you want is a question you
have to ask every time, because the query will not raise it.

## Common mistakes

**Forgetting the join condition.** A cross join of the table with itself, then
a salary comparison between unrelated people.

**Using an inner join without noticing it excludes the no-manager row.**
Correct here, wrong for the complementary question.

**`WHERE e.salary > m.salary AND e.id != m.id`.** The second condition is
redundant once the join is on `manager_id`, and it hides the fact that you
did not need it.

**Assuming an empty result means a broken query.** Build the failing case and
check.

**`>=` when the question said "more than".** Equal is not more.

**Comparing against an aggregate with a self join.** Department averages need
a window or a correlated subquery, not a key join.

## Practice

<details><summary>List every employee with their manager and their skip-level manager, keeping everyone including those who have neither.</summary>

```sql
SELECT e.name                        AS employee,
       COALESCE(m.name,  '—')        AS manager,
       COALESCE(mm.name, '—')        AS skip_level,
       e.salary,
       m.salary                      AS manager_salary,
       CASE
           WHEN m.id IS NULL              THEN 'no manager'
           WHEN e.salary > m.salary       THEN 'earns more'
           WHEN e.salary = m.salary       THEN 'equal'
           ELSE                                'earns less'
       END AS versus_manager
FROM employees AS e
LEFT JOIN employees AS m  ON m.id  = e.manager_id
LEFT JOIN employees AS mm ON mm.id = m.manager_id
ORDER BY e.id;
```

```output
employee       | manager     | skip_level | salary | manager_salary | versus_manager
---------------+-------------+------------+--------+----------------+---------------
Dana Reed      | —           | —          | 185000 | NULL           | no manager
Paul Mensah    | Dana Reed   | —          | 120000 | 185000         | earns less
Ines Costa     | Paul Mensah | Dana Reed  | 92000  | 120000         | earns less
Jon Alvarez    | Paul Mensah | Dana Reed  | 92000  | 120000         | earns less
Mei Chen       | Dana Reed   | —          | 140000 | 185000         | earns less
Arjun Nair     | Mei Chen    | Dana Reed  | 115000 | 140000         | earns less
Sara Lindqvist | Mei Chen    | Dana Reed  | 128000 | 140000         | earns less
Tariq Aziz     | Mei Chen    | Dana Reed  | 98000  | 140000         | earns less
Nia Mwangi     | Dana Reed   | —          | 67000  | 185000         | earns less
Leo Fischer    | Nia Mwangi  | Dana Reed  | 67000  | 67000          | equal
(10 rows)
```

Three aliases of one table, chained: `e` → `m` → `mm`. Each `LEFT JOIN` keeps
the rows that fail to match, which is what lets Dana appear with no manager
and the second-level reports appear with no skip-level.

Two details that make it correct rather than nearly correct:

```text
LEFT JOIN on mm.id = m.manager_id   joins from the MANAGER's manager_id,
                                    not the employee's — chaining, not fanning
CASE on m.id IS NULL first          distinguishes "no manager" from
                                    "earns less", which NULL comparison
                                    would otherwise collapse into neither
```

That `CASE` ordering is the part people get wrong. Without the `m.id IS NULL`
branch first, Dana's row evaluates `185000 > NULL` → unknown, `185000 = NULL`
→ unknown, and falls through to `'earns less'` — a confidently wrong label on
the one row the question is about.

Chain a third level and the `LEFT JOIN`s stop scaling; that is the point at
which a [recursive CTE](/sql/hierarchical-manager-chain/) is the right tool.

</details>
