---
title: BETWEEN — matching a range
description: Why BETWEEN includes both ends, the date bug that follows from that, and when two explicit comparisons are the better choice.
kind: lesson
track: sql
block: B · Filtering
order: 10
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: BETWEEN a AND b means >= a AND <= b — both ends included. That is fine for integers and a real hazard for dates and timestamps, where the last moment of the final day is outside the range.
faq:
  - question: Is BETWEEN inclusive?
    answer: Yes, at both ends. There is no exclusive form, which is why a half-open range has to be written with explicit comparisons.
  - question: Does the order of the bounds matter?
    answer: Yes. BETWEEN high AND low matches nothing, with no error. The lower bound must come first.
  - question: Can I use BETWEEN on text?
    answer: Yes, and it compares by the column's collation. It is rarely what you want, because the upper bound excludes anything with a longer prefix.
  - question: Is BETWEEN faster?
    answer: No. It is rewritten into two comparisons, so it plans identically. Choose it for readability only.
---

```sql
SELECT name, salary
FROM employees
WHERE salary BETWEEN 90000 AND 120000
ORDER BY salary;
```

```output
name        | salary
------------+-------
Ines Costa  | 92000
Jon Alvarez | 92000
Tariq Aziz  | 98000
Arjun Nair  | 115000
Paul Mensah | 120000
(5 rows)
```

`BETWEEN` is shorthand, and the expansion is worth memorising:

```text
x BETWEEN a AND b     means     x >= a AND x <= b
```

Both ends are **included**. There is no exclusive variant.

```sql
SELECT name, salary
FROM employees
WHERE salary >= 90000 AND salary <= 120000
ORDER BY salary;
```

```output
name        | salary
------------+-------
Ines Costa  | 92000
Jon Alvarez | 92000
Tariq Aziz  | 98000
Arjun Nair  | 115000
Paul Mensah | 120000
(5 rows)
```

Identical result, which is the point: `BETWEEN` adds readability and nothing
else.

:::syntax
```sql
WHERE column BETWEEN low AND high
```

**Inclusive at both ends**, and the bounds must be in that order.
:::

:::warning
`BETWEEN` on a **timestamp** column loses the final day: `BETWEEN '2024-01-01'
AND '2024-01-31'` stops at midnight, so everything later on the 31st is missed.
Use a half-open range instead.
:::

| Want | Write |
| --- | --- |
| A numeric range | `BETWEEN 10 AND 20` |
| A whole day | `>= '2024-01-31' AND < '2024-02-01'` |
| A whole month | `>= '2024-01-01' AND < '2024-02-01'` |
| A prefix | `LIKE 'S%'`, not `BETWEEN` |

## The bounds must be in order

```sql
SELECT name, salary FROM employees WHERE salary BETWEEN 120000 AND 90000;
```

```output
name | salary
-----+-------
(0 rows)
```

Zero rows and no error. `salary >= 120000 AND salary <= 90000` cannot be
satisfied by any number, so the query is valid and empty. When a `BETWEEN`
returns nothing unexpectedly, check the order of the bounds first.

## Dates: where BETWEEN goes wrong

With whole days stored as text, `BETWEEN` behaves:

```sql
SELECT name, hired_on
FROM employees
WHERE hired_on BETWEEN '2021-01-01' AND '2022-12-31'
ORDER BY hired_on;
```

```output
name           | hired_on
---------------+-----------
Ines Costa     | 2021-06-01
Arjun Nair     | 2021-11-08
Jon Alvarez    | 2022-02-14
Sara Lindqvist | 2022-04-25
(4 rows)
```

Three employees across two years. Correct — because `hired_on` holds dates
with no time.

Now the same pattern against values that carry a time:

```sql setup
CREATE TABLE events (
    id    INTEGER PRIMARY KEY,
    label TEXT    NOT NULL,
    at    TEXT    NOT NULL
);
INSERT INTO events (id, label, at) VALUES
    (1, 'morning',     '2024-06-30 09:15:00'),
    (2, 'last minute', '2024-06-30 23:59:59'),
    (3, 'next day',    '2024-07-01 00:00:01');
```

```sql
SELECT label, at
FROM events
WHERE at BETWEEN '2024-06-01' AND '2024-06-30'
ORDER BY at;
```

```output
label | at
------+---
(0 rows)
```

**Both June events are missing.** `'2024-06-30 09:15:00'` is greater than
`'2024-06-30'` as text, because the shorter string ends first and the longer
one keeps going. The upper bound excludes the entire final day.

A report built this way under-counts by one day every month, and nothing
signals it.

## The fix: a half-open range

```sql
SELECT label, at
FROM events
WHERE at >= '2024-06-01' AND at < '2024-07-01'
ORDER BY at;
```

```output
label       | at
------------+--------------------
morning     | 2024-06-30 09:15:00
last minute | 2024-06-30 23:59:59
(2 rows)
```

Both June events, and the July one correctly excluded.

`>= start AND < next_start` is the shape to use for **every** date or
timestamp range. It is correct whether or not a time component exists, it
needs no knowledge of how many days are in the month, and consecutive ranges
tile perfectly with no gaps and no overlaps.

The same applies to a single day:

```sql
SELECT label, at
FROM events
WHERE at >= '2024-06-30' AND at < '2024-07-01'
ORDER BY at;
```

```output
label       | at
------------+--------------------
morning     | 2024-06-30 09:15:00
last minute | 2024-06-30 23:59:59
(2 rows)
```

## NOT BETWEEN

```sql
SELECT name, salary
FROM employees
WHERE salary NOT BETWEEN 90000 AND 120000
ORDER BY salary;
```

```output
name           | salary
---------------+-------
Nia Mwangi     | 67000
Leo Fischer    | 67000
Sara Lindqvist | 128000
Mei Chen       | 140000
Dana Reed      | 185000
(5 rows)
```

`NOT BETWEEN` expands to `x < a OR x > b`. Unlike `NOT IN` it has no null
trap of its own — but a null `salary` would still fail it, as it fails every
comparison.

## BETWEEN on text

```sql
SELECT name FROM customers WHERE name BETWEEN 'L' AND 'S' ORDER BY name;
```

```output
name
-------------
Lin Wei
Mia Johansson
Omar Haddad
Ravi Kumar
(4 rows)
```

`Sam Okafor` is missing, because `'Sam Okafor' > 'S'` — any string starting
with `S` and continuing is greater than `'S'` alone. The same prefix problem
as the date case, for the same reason.

The half-open form fixes it again:

```sql
SELECT name FROM customers WHERE name >= 'L' AND name < 'T' ORDER BY name;
```

```output
name
-------------
Lin Wei
Mia Johansson
Omar Haddad
Ravi Kumar
Sam Okafor
(5 rows)
```

## Why it works

`BETWEEN` is pure syntax. The parser rewrites `x BETWEEN a AND b` into
`x >= a AND x <= b` before the planner sees it, which is why it is never
faster and why it inherits every property of those two comparisons —
including three-valued logic and the collation used for text.

The date problem is not really about `BETWEEN` at all. It is about comparing
a **timestamp** against a **date-shaped string**, where `'2024-06-30'` means
midnight at the start of that day. `BETWEEN` simply makes the mistake easy to
write and hard to see, because the inclusive upper bound reads like "up to
and including the 30th" while meaning "up to and including the first instant
of the 30th".

Half-open ranges avoid the whole class of problem. `[start, next_start)` is
the same shape that `range()` uses in Python and that slicing uses nearly
everywhere, for the same reason: adjacent ranges join up exactly, and you
never have to name the last representable value.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `BETWEEN` on a timestamp column | Loses the final day after midnight | `>= start AND < next_start` |
| Bounds the wrong way round | Silently returns nothing | Low bound first |
| Expecting an exclusive option | There is none | Write the comparisons out |
| `BETWEEN` on text as a prefix filter | Surprising boundaries | `LIKE 'S%'`, or a half-open range |
| Assuming it is faster than two comparisons | It is exactly the same thing | Use whichever reads better |

## Practice

<details><summary>Which orders were placed in the second half of 2024?</summary>

```sql
SELECT id, ordered_on, status
FROM orders
WHERE ordered_on >= '2024-07-01' AND ordered_on < '2025-01-01'
ORDER BY ordered_on;
```

```output
id  | ordered_on | status
----+------------+----------
106 | 2024-07-14 | shipped
107 | 2024-07-30 | shipped
108 | 2024-09-02 | pending
109 | 2024-09-28 | shipped
110 | 2024-10-11 | shipped
111 | 2024-12-01 | cancelled
112 | 2024-12-15 | shipped
(7 rows)
```

Written half-open even though `ordered_on` holds plain dates and `BETWEEN
'2024-07-01' AND '2024-12-31'` would give the same six rows today. The day
somebody changes that column to a timestamp, this query is still right and
the `BETWEEN` version silently loses the 31st of December.

</details>

:::keypoints
- `BETWEEN` is inclusive at both ends, and has no exclusive form.
- Reversed bounds match nothing, with no error.
- On timestamps it silently drops the last day — use `>= start AND < next_start`.
- The half-open range is correct whatever the column's time precision.
- It compiles to the same two comparisons, so it costs nothing either way.
:::
