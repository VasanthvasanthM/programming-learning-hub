---
title: Nth-highest salary
description: Pay band N is the Nth distinct salary from the top. DENSE_RANK over values, why ROW_NUMBER puts one figure in two bands, and how empty bands keep a row.
kind: lesson
track: sql
block: J · Interview queries
order: 59
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Use DENSE_RANK over salary descending and filter to band N. It numbers values rather than rows, so two people on one figure share a band; ROW_NUMBER would put the same figure in two bands and RANK would skip a band number entirely.
faq:
  - question: Can I just use LIMIT 1 OFFSET N-1?
    answer: Only over DISTINCT salaries, and it still returns zero rows when N is past the last band. It also cannot produce the whole ladder in one query, which is the real deliverable.
  - question: Why DENSE_RANK rather than ROW_NUMBER?
    answer: ROW_NUMBER numbers rows, so two people on one salary get different band numbers and the same figure appears twice in the band table. DENSE_RANK numbers values.
  - question: What if N is larger than the number of bands?
    answer: The honest answer is a blank band, not a missing row. Wrap the lookup in a scalar subquery, or LEFT JOIN a generated list of band numbers so every slot keeps its row.
  - question: How do I build the bands per department?
    answer: Add PARTITION BY department to the DENSE_RANK window. Doing that with OFFSET needs one query per department, which is the main reason to prefer the window form.
---

**Difficulty: Medium** · Tables: `employees` · Needs: `DENSE_RANK`, a recursive CTE

Compensation is rebuilding the pay-band table. The band numbers have to come
out of payroll, not out of a spreadsheet.

## The problem

A **band** is a distinct salary level, numbered from the top. Band 1 is the
highest figure the company pays, band 2 the next figure down. Two people on
the same figure sit in the same band — a band is a rate, not a seat.

| Deliverable | Shape |
| --- | --- |
| Look up one band | Given N, return that band's salary |
| The whole ladder | Every band with its number, in one query |
| Fixed slots | The published table has five band rows; a department with three levels shows two empty bands, not three rows |

The third rule is what makes this harder than it looks. A report that drops
rows cannot be lined up against last quarter's.

## The ladder

This page uses the [sample database](/sql/the-sample-database/).

```sql
SELECT DISTINCT salary FROM employees ORDER BY salary DESC;
```

```output
salary
------
185000
140000
128000
120000
115000
98000
92000
67000
(8 rows)
```

Eight bands for ten employees. Two pairs share a figure, so two bands hold
two people each.

:::syntax
```sql
SELECT salary FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS band
    FROM employees
) WHERE band = 3;
```

"Number the values from the top, then take number N."
:::

## Band N, as one value

```sql
SELECT DISTINCT salary AS band_3
FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS band
    FROM employees
)
WHERE band = 3;
```

```output
band_3
------
128000
(1 row)
```

The `DISTINCT` is doing real work. `DENSE_RANK` gives every row a band
number, so a band holding two people comes back as two identical rows:

```sql
SELECT salary AS band_7
FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS band
    FROM employees
)
WHERE band = 7;
```

```output
band_7
------
92000
92000
(2 rows)
```

Two rows, one value. Band 7 is a rate paid to two people, so collapsing to
`DISTINCT` is the correct reading of "what is band 7".

Ask for a band past the end and the row vanishes:

```sql
SELECT DISTINCT salary AS band_9
FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS band
    FROM employees
)
WHERE band = 9;
```

```output
band_9
------
(0 rows)
```

A scalar subquery turns that into one blank, the same conversion the
[second pay step](/sql/second-highest-salary/) needed:

```sql
SELECT (
    SELECT DISTINCT salary FROM (
        SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS band
        FROM employees
    ) WHERE band = 9
) AS band_9;
```

```output
band_9
------
NULL
(1 row)
```

## Why not ROW_NUMBER, and why not RANK

All three functions number things. They disagree about *what* they number,
and on this data the disagreement is visible:

```sql
SELECT salary,
       ROW_NUMBER() OVER (ORDER BY salary DESC) AS row_number,
       RANK()       OVER (ORDER BY salary DESC) AS rank,
       DENSE_RANK() OVER (ORDER BY salary DESC) AS band
FROM employees
ORDER BY salary DESC;
```

```output
salary | row_number | rank | band
-------+------------+------+-----
185000 | 1          | 1    | 1
140000 | 2          | 2    | 2
128000 | 3          | 3    | 3
120000 | 4          | 4    | 4
115000 | 5          | 5    | 5
98000  | 6          | 6    | 6
92000  | 7          | 7    | 7
92000  | 8          | 7    | 7
67000  | 9          | 9    | 8
67000  | 10         | 9    | 8
(10 rows)
```

Read the last four rows. `ROW_NUMBER` calls 67000 both 9 and 10, and
`DENSE_RANK` calls it band 8 twice.

| Function | Numbers | Band 7 of this table |
| --- | --- | --- |
| `ROW_NUMBER` | rows, arbitrarily broken ties | 92000 — and band 8 is **also** 92000 |
| `RANK` | rows, with gaps after ties | 92000, but band 8 does not exist |
| `DENSE_RANK` | distinct values | 92000, once |

Here is `ROW_NUMBER` shipping the same figure as two bands:

```sql
SELECT band, salary FROM (
    SELECT salary, ROW_NUMBER() OVER (ORDER BY salary DESC) AS band
    FROM employees
)
WHERE band IN (7, 8);
```

```output
band | salary
-----+-------
7    | 92000
8    | 92000
(2 rows)
```

92000 published as two different pay bands. Slot a new hire into band 8 and
they are told they are a level below a colleague on the same money.

And `RANK`, which leaves a hole where band 8 should be:

```sql
SELECT band, COUNT(*) AS rows_in_band FROM (
    SELECT salary, RANK() OVER (ORDER BY salary DESC) AS band
    FROM employees
)
GROUP BY band ORDER BY band;
```

```output
band | rows_in_band
-----+-------------
1    | 1
2    | 1
3    | 1
4    | 1
5    | 1
6    | 1
7    | 2
9    | 2
(8 rows)
```

Bands 8 and 10 are missing. `RANK` counts rows consumed, so a two-person band
swallows the next number.

## The OFFSET version, and what it cannot do

```sql
SELECT DISTINCT salary AS band_3
FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 2;
```

```output
band_3
------
128000
(1 row)
```

Correct, and fine for a single lookup. Two things stop it being the answer
here.

`OFFSET` is **N minus one**, which is a bug waiting in any code that passes
the band number straight through:

```sql
SELECT DISTINCT salary AS asked_for_band_3
FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 3;
```

```output
asked_for_band_3
----------------
120000
(1 row)
```

That is band 4. And `OFFSET` returns one band per query, so the whole ladder
costs eight round trips.

## The whole ladder in one query

```sql
SELECT band, salary
FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS band
    FROM employees
)
GROUP BY band, salary
ORDER BY band;
```

```output
band | salary
-----+-------
1    | 185000
2    | 140000
3    | 128000
4    | 120000
5    | 115000
6    | 98000
7    | 92000
8    | 67000
(8 rows)
```

One pass, eight bands, each once. `GROUP BY band, salary` is the collapse
again — `DISTINCT` on both columns would read the same.

## Every slot keeps its row

Rule 3 wants five rows whatever the data holds. Sales is where that bites:
two bands, five slots. Filtering a ranked result gives two rows, not five:

```sql
SELECT band, salary FROM (
    SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS band
    FROM employees WHERE department = 'Sales'
)
WHERE band <= 5
GROUP BY band, salary ORDER BY band;
```

```output
band | salary
-----+-------
1    | 120000
2    | 92000
(2 rows)
```

Generate the slot numbers first, then `LEFT JOIN` the bands onto them:

```sql
WITH RECURSIVE slots(n) AS (
    SELECT 1 UNION ALL SELECT n + 1 FROM slots WHERE n < 5
),
ladder AS (
    SELECT DISTINCT DENSE_RANK() OVER (ORDER BY salary DESC) AS band, salary
    FROM employees WHERE department = 'Sales'
)
SELECT slots.n AS band, ladder.salary
FROM slots LEFT JOIN ladder ON ladder.band = slots.n
ORDER BY slots.n;
```

```output
band | salary
-----+-------
1    | 120000
2    | 92000
3    | NULL
4    | NULL
5    | NULL
(5 rows)
```

Five rows, every time. The direction of that join is the whole trick. The
list of slots is the left table, so slots 3 to 5 survive unmatched and carry
`NULL`.

Swap it to `ladder LEFT JOIN slots` and the three blank rows vanish again.
The outer side must be the side whose row count you are promising.

:::note
A query cannot invent a row for an N it never saw. The N values have to come
from somewhere: a generated series, a parameter list, a bands table. Without
one, the result is as short as the data.
:::

## Per department

```sql
SELECT department, band, salary
FROM (
    SELECT department, salary,
           DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS band
    FROM employees
)
GROUP BY department, band, salary
ORDER BY department, band;
```

```output
department  | band | salary
------------+------+-------
Engineering | 1    | 140000
Engineering | 2    | 128000
Engineering | 3    | 115000
Engineering | 4    | 98000
Executive   | 1    | 185000
Sales       | 1    | 120000
Sales       | 2    | 92000
Support     | 1    | 67000
(8 rows)
```

One clause added. Engineering has four bands, Sales two, Executive and
Support one each. `PARTITION BY` restarts the numbering at each department
boundary instead of continuing down the company.

## Why it works

Three ideas are stacked here, and they are worth separating.

**Numbering values, not rows.** `DENSE_RANK` assigns one number per distinct
value of the `ORDER BY` expression. That is the definition of a band, which
is why the band table and `DENSE_RANK` agree without any extra handling.
`ROW_NUMBER` guarantees distinct numbers and `RANK` guarantees position —
neither is what "pay level" means.

**N is an argument, not a position.** `WHERE band = N` says what you mean.
`OFFSET N - 1` says the same thing from a coordinate system starting at zero.
Every off-by-one here comes from that translation.

**Rows that do not exist.** `WHERE band = 9` filters a result set, and a
filter cannot produce a row. To guarantee five rows you must start from five
rows — generated, joined, and left-outer so the misses survive. This is the
same shape as a [calendar table](/sql/left-join/) filling in days with no
sales.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `ROW_NUMBER` instead of `DENSE_RANK` | Tied salaries get separate bands, so one figure appears as two levels | `DENSE_RANK` |
| `RANK` instead of `DENSE_RANK` | Band numbers are skipped after every tie, so band N may not exist | `DENSE_RANK` |
| Passing N straight to `OFFSET` | Returns band N+1 | `OFFSET N - 1`, or stop using `OFFSET` |
| Expecting a row for an N beyond the last band | Zero rows, and a report that silently shortens | `LEFT JOIN` from generated slots |
| Forgetting `DISTINCT`/`GROUP BY` on the band lookup | A two-person band returns two identical rows | Collapse to values |
| `PARTITION BY` left off the per-department version | Numbering runs down the whole company, so most departments have no band 1 | Add it |

## Practice

<details><summary><strong>Medium.</strong> Publish the five-slot band table for every department in one query, with empty slots preserved.</summary>

Two generated lists this time: the slots, and the departments. Cross join
them to get the full grid, then left join the ladder onto it.

```sql
WITH RECURSIVE slots(n) AS (
    SELECT 1 UNION ALL SELECT n + 1 FROM slots WHERE n < 5
),
departments AS (SELECT DISTINCT department FROM employees),
ladder AS (
    SELECT DISTINCT department, salary,
           DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS band
    FROM employees
)
SELECT d.department, s.n AS band, l.salary
FROM departments AS d
CROSS JOIN slots AS s
LEFT JOIN ladder AS l ON l.department = d.department AND l.band = s.n
ORDER BY d.department, s.n;
```

```output
department  | band | salary
------------+------+-------
Engineering | 1    | 140000
Engineering | 2    | 128000
Engineering | 3    | 115000
Engineering | 4    | 98000
Engineering | 5    | NULL
Executive   | 1    | 185000
Executive   | 2    | NULL
Executive   | 3    | NULL
Executive   | 4    | NULL
Executive   | 5    | NULL
Sales       | 1    | 120000
Sales       | 2    | 92000
Sales       | 3    | NULL
Sales       | 4    | NULL
Sales       | 5    | NULL
Support     | 1    | 67000
Support     | 2    | NULL
Support     | 3    | NULL
Support     | 4    | NULL
Support     | 5    | NULL
(20 rows)
```

Twenty rows: four departments times five slots, whatever payroll contains.
The `CROSS JOIN` builds the shape and the `LEFT JOIN` fills it. That is the
recipe for any report whose row count must not depend on the data.

Both join conditions live in the `ON` clause. Move
`l.department = d.department` into a `WHERE` and the unmatched rows are
discarded, undoing the outer join.

</details>

<details><summary><strong>Hard.</strong> Compensation wants to know how far apart the bands are. For each band, return its salary, the gap to the band above, and how many people sit on it.</summary>

The gap needs the previous row's value, which is what `LAG` is for. Build the
ladder first, then window over it.

```sql
WITH ladder AS (
    SELECT salary, COUNT(*) AS people
    FROM employees
    GROUP BY salary
)
SELECT DENSE_RANK() OVER (ORDER BY salary DESC) AS band,
       salary,
       LAG(salary) OVER (ORDER BY salary DESC) - salary AS gap_to_band_above,
       people
FROM ladder
ORDER BY band;
```

```output
band | salary | gap_to_band_above | people
-----+--------+-------------------+-------
1    | 185000 | NULL              | 1
2    | 140000 | 45000             | 1
3    | 128000 | 12000             | 1
4    | 120000 | 8000              | 1
5    | 115000 | 5000              | 1
6    | 98000  | 17000             | 1
7    | 92000  | 6000              | 2
8    | 67000  | 25000             | 2
(8 rows)
```

Band 1 has no band above it, so its gap is `NULL` rather than zero. That is
the correct answer and a distinction worth keeping: zero would claim the
bands are level.

`GROUP BY salary` has already collapsed the table to one row per band. So
`DENSE_RANK` and `ROW_NUMBER` would now agree — because the ties are gone,
not because the choice stopped mattering. Run the same window directly over
`employees` and `LAG` reports a gap of 0 inside every two-person band.

</details>

:::keypoints
- A pay band is a **distinct value**, so `DENSE_RANK` is the function that matches the question.
- `ROW_NUMBER` splits a tied band in two; `RANK` skips a band number after one.
- `OFFSET` is `N - 1`, returns one band per query, and cannot build a ladder.
- A filter cannot create a missing row — generate the slots and `LEFT JOIN` onto them.
- `PARTITION BY` turns any of this into a per-department answer for free.
:::
