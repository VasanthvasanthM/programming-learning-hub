---
title: Pairing rows with a self join
description: Building a review rota where everyone is paired once, why not-equals gives you each pair twice, and the comparison that halves the result correctly.
kind: lesson
track: sql
block: J · Interview queries
order: 72
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Join the table to itself and compare the keys with a strict inequality such as a.id < b.id. Using not-equals returns each pair twice in both orders, and omitting the comparison also pairs every row with itself.
faq:
  - question: Why does my self join return each pair twice?
    answer: Because <> admits both (A, B) and (B, A). A strict inequality such as a.id < b.id admits only one of the two, which is what an unordered pair means.
  - question: Why do I get rows where both sides are the same person?
    answer: A join with no comparison matches every row against every row in its group, including itself. Any of <, > or <> removes those.
  - question: Should I compare ids or names?
    answer: Ids. Names are not unique, so two people with the same name would be dropped by a name comparison and kept by an id comparison.
  - question: How expensive is this?
    answer: Quadratic in the size of each group. Ten people in a group is 45 pairs; a thousand is close to half a million, so pair-building needs a bound on group size.
---

**Difficulty: Medium** · Tables: `employees` · Needs: a self join

Engineering wants a code-review rota: every pair of engineers reviews each
other at least once a quarter. Build the pair list.

## The problem

| Rule | Why it is there |
| --- | --- |
| Pair people within a department | A reviewer needs context on the code |
| Each pair once, not twice | The rota is a list of sessions, not of directions |
| Nobody paired with themselves | Self-review is not review |
| Pairs stay stable between runs | A rota that reshuffles is not a rota |

Rule 2 is where the query goes wrong. "A reviews B" and "B reviews A" are
the same session, so a pair list that contains both is twice the work.

## The data

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT id, name, department FROM employees ORDER BY department, id;
```

```output
id | name           | department
---+----------------+------------
5  | Mei Chen       | Engineering
6  | Arjun Nair     | Engineering
7  | Sara Lindqvist | Engineering
8  | Tariq Aziz     | Engineering
1  | Dana Reed      | Executive
2  | Paul Mensah    | Sales
3  | Ines Costa     | Sales
4  | Jon Alvarez    | Sales
9  | Nia Mwangi     | Support
10 | Leo Fischer    | Support
(10 rows)
```

Four engineers, three in Sales, two in Support and one in Executive. That
last one matters: a correct query returns no rows for a department of one,
rather than erroring or inventing a partner.

:::syntax
```sql
SELECT a.name, b.name
FROM employees AS a
JOIN employees AS b
  ON b.department = a.department
 AND b.id > a.id;
```

"Two names for one table, joined on the group, with a strict inequality to
keep one of each pair."
:::

## The naive join

```sql
SELECT a.name AS reviewer, b.name AS author
FROM employees AS a
JOIN employees AS b ON b.department = a.department
WHERE a.department = 'Engineering'
ORDER BY a.id, b.id;
```

```output
reviewer       | author
---------------+---------------
Mei Chen       | Mei Chen
Mei Chen       | Arjun Nair
Mei Chen       | Sara Lindqvist
Mei Chen       | Tariq Aziz
Arjun Nair     | Mei Chen
Arjun Nair     | Arjun Nair
Arjun Nair     | Sara Lindqvist
Arjun Nair     | Tariq Aziz
Sara Lindqvist | Mei Chen
Sara Lindqvist | Arjun Nair
Sara Lindqvist | Sara Lindqvist
Sara Lindqvist | Tariq Aziz
Tariq Aziz     | Mei Chen
Tariq Aziz     | Arjun Nair
Tariq Aziz     | Sara Lindqvist
Tariq Aziz     | Tariq Aziz
(16 rows)
```

Sixteen rows for four people — four squared. Every engineer is paired with
every engineer including themselves, and every real pair appears twice.

```sql
SELECT COUNT(*) AS rows_returned,
       (SELECT COUNT(*) FROM employees WHERE department = 'Engineering') AS engineers
FROM employees AS a
JOIN employees AS b ON b.department = a.department
WHERE a.department = 'Engineering';
```

```output
rows_returned | engineers
--------------+----------
16            | 4
(1 row)
```

A join with no comparison between the two sides is a Cartesian product inside
each group. That is the default, and every version below is a way of cutting
it down.

## The not-equals attempt

```sql
SELECT a.name AS reviewer, b.name AS author
FROM employees AS a
JOIN employees AS b
  ON b.department = a.department
 AND b.id <> a.id
WHERE a.department = 'Engineering'
ORDER BY a.id, b.id;
```

```output
reviewer       | author
---------------+---------------
Mei Chen       | Arjun Nair
Mei Chen       | Sara Lindqvist
Mei Chen       | Tariq Aziz
Arjun Nair     | Mei Chen
Arjun Nair     | Sara Lindqvist
Arjun Nair     | Tariq Aziz
Sara Lindqvist | Mei Chen
Sara Lindqvist | Arjun Nair
Sara Lindqvist | Tariq Aziz
Tariq Aziz     | Mei Chen
Tariq Aziz     | Arjun Nair
Tariq Aziz     | Sara Lindqvist
(12 rows)
```

Twelve rows. The self-pairs are gone, and each real pair is still there
twice: Mei with Arjun, and Arjun with Mei.

For a rota that is six sessions reported as twelve. `<>` removes the
diagonal and keeps both triangles.

```text
         Mei  Arjun  Sara  Tariq
  Mei     ·     B      B     B      <>  keeps both triangles  (12)
  Arjun   A     ·      B     B      <   keeps only B          (6)
  Sara    A     A      ·     B      ·   is the diagonal, removed by both
  Tariq   A     A      A     ·
```

## The answer

```sql
SELECT a.department,
       a.name AS first_reviewer,
       b.name AS second_reviewer
FROM employees AS a
JOIN employees AS b
  ON b.department = a.department
 AND b.id > a.id
ORDER BY a.department, a.id, b.id;
```

```output
department  | first_reviewer | second_reviewer
------------+----------------+----------------
Engineering | Mei Chen       | Arjun Nair
Engineering | Mei Chen       | Sara Lindqvist
Engineering | Mei Chen       | Tariq Aziz
Engineering | Arjun Nair     | Sara Lindqvist
Engineering | Arjun Nair     | Tariq Aziz
Engineering | Sara Lindqvist | Tariq Aziz
Sales       | Paul Mensah    | Ines Costa
Sales       | Paul Mensah    | Jon Alvarez
Sales       | Ines Costa     | Jon Alvarez
Support     | Nia Mwangi     | Leo Fischer
(10 rows)
```

Ten sessions for the whole company: six in Engineering, three in Sales, one
in Support. Executive contributes nothing, because Dana has nobody to be
paired with. No error and no placeholder row — just absence.

`b.id > a.id` does two jobs with one operator. Rejecting `b.id = a.id` removes
the self-pairs. Rejecting one direction of every pair removes the
duplication. A single strict inequality is the whole fix.

| Condition | Self-pairs | Each pair | Rows for 4 people |
| --- | --- | --- | --- |
| none | kept | twice | 16 |
| `b.id <> a.id` | removed | twice | 12 |
| `b.id > a.id` | removed | once | 6 |

:::tip
`<` and `>` both work and give the same pairs in the opposite column order.
Pick one and use it consistently, so the first column always means the same
thing.
:::

## Compare the key, not the name

```sql
SELECT a.name AS first_reviewer, b.name AS second_reviewer
FROM employees AS a
JOIN employees AS b
  ON b.department = a.department
 AND b.name > a.name
WHERE a.department = 'Engineering'
ORDER BY a.name, b.name;
```

```output
first_reviewer | second_reviewer
---------------+----------------
Arjun Nair     | Mei Chen
Arjun Nair     | Sara Lindqvist
Arjun Nair     | Tariq Aziz
Mei Chen       | Sara Lindqvist
Mei Chen       | Tariq Aziz
Sara Lindqvist | Tariq Aziz
(6 rows)
```

Six rows, the right answer, and the wrong method. `name` is not unique. Two
engineers called Mei Chen would compare equal, so `b.name > a.name` would be
false both ways round and the pair would silently vanish.

```sql setup
CREATE TABLE reviewers (
    id         INTEGER PRIMARY KEY,
    name       TEXT NOT NULL,
    department TEXT NOT NULL
) STRICT;

INSERT INTO reviewers (id, name, department) VALUES
    (1, 'Mei Chen',   'Engineering'),
    (2, 'Mei Chen',   'Engineering'),
    (3, 'Arjun Nair', 'Engineering');
```

Two different people, same name — an everyday situation in any company past a
few hundred staff.

```sql
SELECT a.name AS first_reviewer, b.name AS second_reviewer
FROM reviewers AS a
JOIN reviewers AS b
  ON b.department = a.department AND b.name > a.name
ORDER BY a.name, b.name;
```

```output
first_reviewer | second_reviewer
---------------+----------------
Arjun Nair     | Mei Chen
Arjun Nair     | Mei Chen
(2 rows)
```

Two rows, and they are the same session printed twice: Arjun against each Mei
Chen, indistinguishable in the output. The pair that is missing is the two Mei
Chens with each other, because `'Mei Chen' > 'Mei Chen'` is false in both
directions.

```sql
SELECT a.id, a.name AS first_reviewer, b.id, b.name AS second_reviewer
FROM reviewers AS a
JOIN reviewers AS b
  ON b.department = a.department AND b.id > a.id
ORDER BY a.id, b.id;
```

```output
id | first_reviewer | id | second_reviewer
---+----------------+----+----------------
1  | Mei Chen       | 2  | Mei Chen
1  | Mei Chen       | 3  | Arjun Nair
2  | Mei Chen       | 3  | Arjun Nair
(3 rows)
```

Three sessions. The comparison has to be on something unique, and the
primary key is the thing that is guaranteed to be.

## When you do want both directions

Not every pairing question is symmetric. "Who could review whom" is. "Who
mentors whom" is not, and a rota with a designated lead has a first and a
second:

```sql
SELECT a.name AS lead, b.name AS partner
FROM employees AS a
JOIN employees AS b
  ON b.department = a.department AND b.id <> a.id
WHERE a.department = 'Support'
ORDER BY a.id, b.id;
```

```output
lead        | partner
------------+------------
Nia Mwangi  | Leo Fischer
Leo Fischer | Nia Mwangi
(2 rows)
```

Two rows for two people, which is correct when the roles differ. `<>` is not
a mistake — it is the right operator for ordered pairs and the wrong one for
unordered pairs.

| You want | Operator | Rows for n people in a group |
| --- | --- | --- |
| Unordered pairs | `b.id > a.id` | n(n−1)/2 |
| Ordered pairs | `b.id <> a.id` | n(n−1) |
| Every combination including self | no condition | n² |

## The cost

```sql
SELECT department,
       COUNT(*) AS people,
       COUNT(*) * (COUNT(*) - 1) / 2 AS pairs
FROM employees
GROUP BY department
ORDER BY pairs DESC;
```

```output
department  | people | pairs
------------+--------+------
Engineering | 4      | 6
Sales       | 3      | 3
Support     | 2      | 1
Executive   | 1      | 0
(4 rows)
```

Ten pairs across the company, matching the rota above. The arithmetic is the
part to remember: pairs grow with the square of the group.

| People in a group | Unordered pairs |
| --- | --- |
| 4 | 6 |
| 10 | 45 |
| 100 | 4,950 |
| 1,000 | 499,500 |

A self join that pairs rows is quadratic in each group, and the partitioning
column is the only thing keeping it small. Pair the whole company instead of
each department and the same query produces 45 rows here and 500,000 at a
thousand staff.

## Why it works

A table cannot see its own other rows. A join is how a row reaches another
row, and a self join is a join where both sides happen to be the same table.

```text
employees AS a            employees AS b
   id 5  Mei      ──┬──▶    id 6  Arjun      b.id > a.id  ✓
                    ├──▶    id 7  Sara       ✓
                    └──▶    id 8  Tariq      ✓
   id 6  Arjun     ─┬──▶    id 7  Sara       ✓
                    └──▶    id 8  Tariq      ✓
   id 7  Sara      ────▶    id 8  Tariq      ✓
   id 8  Tariq     ────▶    (nothing above it)
```

Nothing about the second reference makes it a different table. `AS a` and
`AS b` are two cursors over the same rows, and the `ON` clause decides which
pairings survive.

The deduplication is the part worth internalising, and it is not a SQL trick.
An unordered pair `{A, B}` has two ordered representations, `(A, B)` and
`(B, A)`. A relational result is a set of ordered rows, so it cannot hold an unordered
pair directly. It can only hold one *chosen* representative of each. A strict
inequality on a totally ordered key is a rule for choosing exactly one, which
is why it works for ids, dates, or anything else with a total order.

Put differently: `<>` says "different". `<` says "different, and I have
picked which one goes first". The second is strictly more information, and it
is the information the duplicate row was missing.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No condition between the two sides | Every row paired with itself and everything else, n² rows | Add a comparison |
| `b.id <> a.id` for unordered pairs | Every pair twice, in both orders | `b.id > a.id` |
| Comparing a non-unique column | Equal values are dropped from both directions, so pairs vanish | Compare the key |
| Forgetting the grouping condition | Pairs across every department, quadratic in the whole table | Join on the group too |
| `WHERE` instead of `ON` for the group filter | Works for inner joins, breaks the moment it becomes a `LEFT JOIN` | Keep join logic in `ON` |
| Expecting a row for a one-person group | Executive has nobody to pair with and returns nothing | That is correct |

## Practice

<details><summary><strong>Medium.</strong> The rota needs a schedule. Number the sessions within each department and show the salary gap in each pair, so Engineering can avoid pairing the two most senior people first.</summary>

The pairs come from the self join; the numbering is a window over that
result, which means the join has to finish first.

```sql
WITH pairs AS (
    SELECT a.department,
           a.id AS a_id, a.name AS first_reviewer, a.salary AS a_salary,
           b.id AS b_id, b.name AS second_reviewer, b.salary AS b_salary
    FROM employees AS a
    JOIN employees AS b
      ON b.department = a.department AND b.id > a.id
)
SELECT department,
       ROW_NUMBER() OVER (
           PARTITION BY department ORDER BY ABS(a_salary - b_salary), a_id, b_id
       ) AS session,
       first_reviewer, second_reviewer,
       ABS(a_salary - b_salary) AS salary_gap
FROM pairs
ORDER BY department, session;
```

```output
department  | session | first_reviewer | second_reviewer | salary_gap
------------+---------+----------------+-----------------+-----------
Engineering | 1       | Mei Chen       | Sara Lindqvist  | 12000
Engineering | 2       | Arjun Nair     | Sara Lindqvist  | 13000
Engineering | 3       | Arjun Nair     | Tariq Aziz      | 17000
Engineering | 4       | Mei Chen       | Arjun Nair      | 25000
Engineering | 5       | Sara Lindqvist | Tariq Aziz      | 30000
Engineering | 6       | Mei Chen       | Tariq Aziz      | 42000
Sales       | 1       | Ines Costa     | Jon Alvarez     | 0
Sales       | 2       | Paul Mensah    | Ines Costa      | 28000
Sales       | 3       | Paul Mensah    | Jon Alvarez     | 28000
Support     | 1       | Nia Mwangi     | Leo Fischer     | 0
(10 rows)
```

Engineering's first session pairs the two closest in salary and its last pairs
the widest gap. Sales has a zero-gap pair, because Ines and Jon are on the
same figure.

`ABS` is needed because `b.id > a.id` says nothing about which salary is
larger — the ordering is by id, so the difference can come out either sign.
Sorting on the raw difference would put the most senior-heavy pair first,
which is the opposite of what was asked.

The `ROW_NUMBER` tie-break ends in `a_id, b_id`, which is unique for a pair.
Without it, Sales' three pairs could be numbered differently between runs,
and a rota that renumbers is not a schedule.

</details>

<details><summary><strong>Hard.</strong> Pair across departments instead: every engineer with every salesperson, but only where the salary gap is under 10,000, and report who ends up with nobody.</summary>

Cross-department pairing drops the shared-group condition, so the inequality
no longer protects anything — the two sides are different populations and
there is no duplication to remove. What replaces it is a filter on each side.

```sql
WITH eng AS (SELECT id, name, salary FROM employees WHERE department = 'Engineering'),
     sal AS (SELECT id, name, salary FROM employees WHERE department = 'Sales')
SELECT eng.name AS engineer, sal.name AS salesperson,
       ABS(eng.salary - sal.salary) AS gap
FROM eng
JOIN sal ON ABS(eng.salary - sal.salary) < 10000
ORDER BY gap, eng.id, sal.id;
```

```output
engineer       | salesperson | gap
---------------+-------------+-----
Arjun Nair     | Paul Mensah | 5000
Tariq Aziz     | Ines Costa  | 6000
Tariq Aziz     | Jon Alvarez | 6000
Sara Lindqvist | Paul Mensah | 8000
(4 rows)
```

Four pairs out of the twelve combinations. Note that `b.id > a.id` would be
wrong here. Mei is id 5 and Paul is id 2, so it would drop a legitimate pair
for a reason unrelated to the question.

Finding who was left out needs the pairing `LEFT JOIN`ed back onto the people:

```sql
WITH eng AS (SELECT id, name, salary FROM employees WHERE department = 'Engineering'),
     sal AS (SELECT id, name, salary FROM employees WHERE department = 'Sales')
SELECT eng.name AS engineer,
       COUNT(sal.id) AS possible_partners,
       group_concat(sal.name, ', ') AS partners
FROM eng
LEFT JOIN sal ON ABS(eng.salary - sal.salary) < 10000
GROUP BY eng.id, eng.name
ORDER BY possible_partners, eng.id;
```

```output
engineer       | possible_partners | partners
---------------+-------------------+------------------------
Mei Chen       | 0                 | NULL
Arjun Nair     | 1                 | Paul Mensah
Sara Lindqvist | 1                 | Paul Mensah
Tariq Aziz     | 2                 | Ines Costa, Jon Alvarez
(4 rows)
```

Mei Chen has nobody. The nearest salesperson is Paul, 20,000 below her, which
is outside the limit. She appears in the result with a zero and a blank rather
than vanishing from it.

`COUNT(sal.id)` rather than `COUNT(*)` is what makes that zero a zero. After a
`LEFT JOIN`, Mei still produces one row, and `COUNT(*)` would count it and
report that she has one partner.

A join condition that is an expression rather than an equality cannot use an
index on either side. The database evaluates `ABS(...)` for every
combination, so this is a nested loop over the full product of the two
groups. For four engineers and three salespeople that is twelve evaluations.
For two populations of ten thousand it is a hundred million, and the fix is
to range-join on a bucketed column rather than on a function of both sides.

</details>

:::keypoints
- A self join is one table under two names; the `ON` clause decides the pairing.
- No comparison gives n² rows, including every row paired with itself.
- `<>` gives ordered pairs — each unordered pair twice.
- A strict inequality on a unique key gives each unordered pair exactly once.
- Compare the primary key, not a name: equal non-key values drop pairs silently.
- Pairing is quadratic per group, so the grouping column is a cost control.
:::
