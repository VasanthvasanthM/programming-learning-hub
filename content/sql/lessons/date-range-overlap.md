---
title: Finding overlapping date ranges
description: Catching double-booked meeting rooms, the two-comparison overlap test, and why BETWEEN both misses real clashes and invents ones that are not there.
kind: lesson
track: sql
block: J · Interview queries
order: 75
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Two ranges overlap when each starts before the other ends — a.start < b.end AND b.start < a.end. Strict inequalities mean back-to-back bookings do not count as a clash, and the two comparisons together cover containment, which BETWEEN does not.
faq:
  - question: Why two comparisons rather than four?
    answer: Because the four cases (b starts inside a, b ends inside a, b contains a, a contains b) all reduce to the same pair of inequalities. Enumerating the cases is where the bugs come from.
  - question: Should the comparison be < or <=?
    answer: It depends on whether the end is exclusive. With exclusive ends, a 10:00 finish and a 10:00 start do not clash and you want strict <. With inclusive ends, use <=.
  - question: Why does BETWEEN miss overlaps?
    answer: BETWEEN only tests whether one endpoint falls inside the other range. A booking that completely contains another has neither endpoint inside it, so BETWEEN sees nothing.
  - question: How do I avoid reporting each clash twice?
    answer: Add a strict inequality on the key, such as a.id < b.id. Without it the self join returns both orderings of every clashing pair.
---

**Difficulty: Medium** · Needs: a self join, two comparisons

The room-booking system has no constraint on it. Facilities want the list of
clashes before somebody walks into an occupied room.

## The problem

| Rule | Why it is there |
| --- | --- |
| Same room only | Two meetings at the same time in different rooms are fine |
| Back-to-back is not a clash | A booking that ends at 10:00 and one that starts at 10:00 are consecutive |
| A booking inside another still clashes | The short one is in an occupied room |
| Each clash reported once | A list of pairs, not of directions |

Rules 2 and 3 are the two most answers get wrong. They fail in opposite
directions.

## The data

```sql setup
CREATE TABLE booking (
    id        INTEGER PRIMARY KEY,
    room      TEXT NOT NULL,
    booked_by TEXT NOT NULL,
    starts_at TEXT NOT NULL,
    ends_at   TEXT NOT NULL
) STRICT;

INSERT INTO booking (id, room, booked_by, starts_at, ends_at) VALUES
    (1, 'Oak',   'Ada',    '2026-04-06T09:00', '2026-04-06T10:00'),
    (2, 'Oak',   'Bruno',  '2026-04-06T10:00', '2026-04-06T11:00'),
    (3, 'Oak',   'Chen',   '2026-04-06T10:30', '2026-04-06T11:30'),
    (4, 'Oak',   'Dalia',  '2026-04-06T13:00', '2026-04-06T15:00'),
    (5, 'Oak',   'Emeka',  '2026-04-06T14:00', '2026-04-06T14:30'),
    (6, 'Birch', 'Ada',    '2026-04-06T09:30', '2026-04-06T10:30'),
    (7, 'Birch', 'Fatima', '2026-04-06T09:00', '2026-04-06T12:00'),
    (8, 'Oak',   'Ada',    '2026-04-07T09:00', '2026-04-07T10:00');
```

```sql
SELECT id, room, booked_by,
       substr(starts_at, 1, 10) AS day,
       substr(starts_at, 12)    AS starts,
       substr(ends_at, 12)      AS ends
FROM booking
ORDER BY room, starts_at;
```

```output
id | room  | booked_by | day        | starts | ends
---+-------+-----------+------------+--------+------
7  | Birch | Fatima    | 2026-04-06 | 09:00  | 12:00
6  | Birch | Ada       | 2026-04-06 | 09:30  | 10:30
1  | Oak   | Ada       | 2026-04-06 | 09:00  | 10:00
2  | Oak   | Bruno     | 2026-04-06 | 10:00  | 11:00
3  | Oak   | Chen      | 2026-04-06 | 10:30  | 11:30
4  | Oak   | Dalia     | 2026-04-06 | 13:00  | 15:00
5  | Oak   | Emeka     | 2026-04-06 | 14:00  | 14:30
8  | Oak   | Ada       | 2026-04-07 | 09:00  | 10:00
(8 rows)
```

Four shapes are in there on purpose. Bookings 1 and 2 are back-to-back.
2 and 3 genuinely clash. 5 sits entirely inside 4. And 6 clashes with 7 in a
different room, which is a separate clash rather than the same one.

:::syntax
```sql
SELECT a.id, b.id
FROM booking AS a
JOIN booking AS b
  ON b.room = a.room
 AND b.id > a.id
 AND a.starts_at < b.ends_at
 AND b.starts_at < a.ends_at;
```

"Each starts before the other ends."
:::

## The answer

```sql
SELECT a.room,
       a.id AS booking_a, a.booked_by AS by_a,
       substr(a.starts_at, 12) || '-' || substr(a.ends_at, 12) AS slot_a,
       b.id AS booking_b, b.booked_by AS by_b,
       substr(b.starts_at, 12) || '-' || substr(b.ends_at, 12) AS slot_b
FROM booking AS a
JOIN booking AS b
  ON b.room = a.room
 AND b.id   > a.id
 AND a.starts_at < b.ends_at
 AND b.starts_at < a.ends_at
ORDER BY a.room, a.starts_at;
```

```output
room  | booking_a | by_a  | slot_a      | booking_b | by_b   | slot_b
------+-----------+-------+-------------+-----------+--------+------------
Birch | 6         | Ada   | 09:30-10:30 | 7         | Fatima | 09:00-12:00
Oak   | 2         | Bruno | 10:00-11:00 | 3         | Chen   | 10:30-11:30
Oak   | 4         | Dalia | 13:00-15:00 | 5         | Emeka  | 14:00-14:30
(3 rows)
```

Three clashes. Bookings 2 and 3 overlap by half an hour, 5 is swallowed by 4,
and 6 and 7 collide in Birch. Bookings 1 and 2 are not in the list, and
booking 8 is on another day and clashes with nothing.

Two comparisons, four cases covered. That is the part worth holding on to.

## Why two comparisons are enough

Most wrong answers start by enumerating how two ranges can overlap:

```text
a:        |--------|
b:            |--------|      b starts inside a
b:    |--------|              b ends inside a
b:      |------------|        b contains a
b:          |---|             a contains b
b:                  |-----|   no overlap, b starts at a's end
b: |---|                      no overlap, b ends at a's start
```

Four overlapping shapes, and they all satisfy the same pair of conditions.
The two non-overlapping shapes are exactly the two that fail one of them:

| | `a.starts_at < b.ends_at` | `b.starts_at < a.ends_at` |
| --- | --- | --- |
| b starts inside a | yes | yes |
| b ends inside a | yes | yes |
| b contains a | yes | yes |
| a contains b | yes | yes |
| b after a | yes | **no** |
| b before a | **no** | yes |

So "they overlap" is the negation of "one finishes before the other starts".
That negation is two comparisons rather than four cases. Enumerating the cases
is where the bugs live, because a missed case looks like a passing query.

## The BETWEEN attempt

```sql
SELECT a.room, a.id AS booking_a, b.id AS booking_b,
       substr(a.starts_at, 12) || '-' || substr(a.ends_at, 12) AS slot_a,
       substr(b.starts_at, 12) || '-' || substr(b.ends_at, 12) AS slot_b
FROM booking AS a
JOIN booking AS b
  ON b.room = a.room
 AND b.id   > a.id
 AND b.starts_at BETWEEN a.starts_at AND a.ends_at
ORDER BY a.room, a.starts_at;
```

```output
room | booking_a | booking_b | slot_a      | slot_b
-----+-----------+-----------+-------------+------------
Oak  | 1         | 2         | 09:00-10:00 | 10:00-11:00
Oak  | 2         | 3         | 10:00-11:00 | 10:30-11:30
Oak  | 4         | 5         | 13:00-15:00 | 14:00-14:30
(3 rows)
```

Three rows again, and they are not the right three. `BETWEEN` is inclusive,
so bookings 1 and 2 are reported as a clash because 2 starts at exactly the
moment 1 ends.

Worse, it misses a real one. Compare the two result sets:

```sql
WITH correct AS (
    SELECT a.id AS a_id, b.id AS b_id
    FROM booking AS a JOIN booking AS b
      ON b.room = a.room AND b.id > a.id
     AND a.starts_at < b.ends_at AND b.starts_at < a.ends_at
),
with_between AS (
    SELECT a.id AS a_id, b.id AS b_id
    FROM booking AS a JOIN booking AS b
      ON b.room = a.room AND b.id > a.id
     AND b.starts_at BETWEEN a.starts_at AND a.ends_at
)
SELECT 'missed by BETWEEN' AS problem, a_id, b_id FROM correct
EXCEPT SELECT 'missed by BETWEEN', a_id, b_id FROM with_between
UNION ALL
SELECT 'invented by BETWEEN', a_id, b_id FROM with_between
EXCEPT SELECT 'invented by BETWEEN', a_id, b_id FROM correct;
```

```output
problem             | a_id | b_id
--------------------+------+-----
invented by BETWEEN | 1    | 2
missed by BETWEEN   | 6    | 7
(2 rows)
```

One real clash missed, one false clash invented. The missed one is bookings 6
and 7. Booking 7 runs 09:00 to 12:00 and booking 6 runs 09:30 to 10:30, so 6
is wholly inside 7. With `b.id > a.id` the test asks whether 7 starts inside
6, and it does not.

:::warning
`BETWEEN` tests one endpoint against one range. Overlap is a relationship
between two ranges, and no single endpoint test can express it. The
containment case has no endpoint of the later booking inside the earlier one.
:::

## The sign, and what the end time means

```sql
SELECT a.id AS booking_a, b.id AS booking_b,
       substr(a.ends_at, 12)   AS a_ends,
       substr(b.starts_at, 12) AS b_starts
FROM booking AS a
JOIN booking AS b
  ON b.room = a.room AND b.id > a.id
 AND a.starts_at <= b.ends_at
 AND b.starts_at <= a.ends_at
ORDER BY a.id, b.id;
```

```output
booking_a | booking_b | a_ends | b_starts
----------+-----------+--------+---------
1         | 2         | 10:00  | 10:00
2         | 3         | 11:00  | 10:30
4         | 5         | 15:00  | 14:00
6         | 7         | 10:30  | 09:00
(4 rows)
```

Four rows instead of three. Swapping `<` for `<=` adds the back-to-back pair,
because it now treats a booking's end instant as occupied.

| End convention | The 10:00 boundary | Comparison |
| --- | --- | --- |
| Exclusive — the room is free at 10:00 | Not a clash | `<` |
| Inclusive — the room is busy at 10:00 | A clash | `<=` |

Neither is wrong. What is wrong is not knowing which the column means. A
booking stored as 09:00 to 10:00 is almost always exclusive at the end, which
is why `<` is the default answer. A table of **date** ranges is often the
other way: a lease runs to and including its end date, and needs `<=`.

:::tip
Write the convention into the column name when you can. `ends_at` reads as
exclusive and `valid_until` reads as inclusive, and the next person writing
this query will get it right without asking.
:::

## Checking one proposed booking

The report above finds existing clashes. The booking form needs the other
question: would *this* booking clash?

```sql
SELECT EXISTS (
    SELECT 1 FROM booking
    WHERE room = 'Oak'
      AND '2026-04-06T10:45' < ends_at
      AND starts_at < '2026-04-06T11:15'
) AS would_clash;
```

```output
would_clash
-----------
1
(1 row)
```

The same two comparisons, with the proposed range as literals rather than as
a second table. `EXISTS` stops at the first clash, which is all the form
needs to know.

```sql
SELECT EXISTS (
    SELECT 1 FROM booking
    WHERE room = 'Oak'
      AND '2026-04-06T11:30' < ends_at
      AND starts_at < '2026-04-06T12:30'
) AS would_clash;
```

```output
would_clash
-----------
0
(1 row)
```

11:30 to 12:30 is free: booking 3 ends at exactly 11:30, and with exclusive
ends that is not a clash.

## Why it works

An overlap is defined by what it is **not**. Two ranges fail to overlap in
exactly two ways — one is entirely before the other, or entirely after — and
anything else is an overlap.

```text
no overlap  ⇔  a.ends_at <= b.starts_at   OR   b.ends_at <= a.starts_at
overlap     ⇔  a.starts_at < b.ends_at   AND   b.starts_at < a.ends_at
```

The second line is the first negated, by De Morgan's law: the negation of an
`OR` is the `AND` of the negations. That is the whole derivation, and it is
why two comparisons are complete rather than merely sufficient.

The two formulations are not equally easy to get right. "Not overlapping" has
two cases and both are obvious. "Overlapping" has four, and containment is the
one people forget. It is the only case where neither range's start falls
inside the other.

The self join is the other half. Overlap is a relationship between two rows,
so the query needs both at once. `b.id > a.id` does the same job it does for
any [unordered pair](/sql/self-join-pairs/): it rejects a booking clashing
with itself, and reports each clash once instead of twice.

Both conditions reference both sides, so neither can use an index on its own.
A clash report over a large bookings table is a range join. The usual fix is
to narrow it first, by room and by day, so the quadratic part runs over a
handful of rows.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `BETWEEN` on one endpoint | Misses containment, invents back-to-back clashes | Two comparisons |
| Enumerating the four overlap cases | One case gets forgotten and the query looks fine | Negate the two non-overlap cases |
| `<=` where the end is exclusive | Back-to-back bookings reported as clashes | `<` |
| `<` where the end is inclusive | Real clashes on the boundary go unreported | `<=` |
| No `b.id > a.id` | Every booking clashes with itself, and every pair twice | Add it |
| Forgetting the room | Clashes reported across different rooms | Join on the group |
| Comparing times stored in a format that does not sort | Lexical and chronological order disagree | ISO 8601 |

## Practice

<details><summary><strong>Medium.</strong> Facilities also want the damage: how long each clash is, and which booking should give way.</summary>

The overlapping interval is the later of the two starts to the earlier of the
two ends. That is `MAX` and `MIN` over two values on one row, which SQLite
spells with the same names and two arguments.

```sql
SELECT a.room,
       a.id AS booking_a, b.id AS booking_b,
       substr(MAX(a.starts_at, b.starts_at), 12) AS clash_from,
       substr(MIN(a.ends_at,   b.ends_at),   12) AS clash_to,
       CAST(ROUND(
           (julianday(MIN(a.ends_at, b.ends_at))
          - julianday(MAX(a.starts_at, b.starts_at))) * 1440
       ) AS INTEGER) AS clash_minutes,
       CASE WHEN a.starts_at <= b.starts_at THEN b.id ELSE a.id END AS booked_later
FROM booking AS a
JOIN booking AS b
  ON b.room = a.room AND b.id > a.id
 AND a.starts_at < b.ends_at AND b.starts_at < a.ends_at
ORDER BY clash_minutes DESC;
```

```output
room  | booking_a | booking_b | clash_from | clash_to | clash_minutes | booked_later
------+-----------+-----------+------------+----------+---------------+-------------
Birch | 6         | 7         | 09:30      | 10:30    | 60            | 6
Oak   | 2         | 3         | 10:30      | 11:00    | 30            | 3
Oak   | 4         | 5         | 14:00      | 14:30    | 30            | 5
(3 rows)
```

Booking 6 loses a full hour to booking 7, because it is entirely inside it.
Bookings 2 and 3 lose half an hour.

`MAX(x, y)` with two arguments is the scalar maximum, not the aggregate. One
name does both jobs in SQLite and MySQL. PostgreSQL calls the scalar versions
`GREATEST` and `LEAST`, which is clearer and worth knowing when porting.

"Which should give way" is a policy dressed as a column. Later start loses is
one rule. Booked most recently loses is another, and needs a `created_at` this
table does not have. The `CASE` puts whichever rule you chose on the row.

</details>

<details><summary><strong>Hard.</strong> A person cannot be in two rooms at once. Find people double-booked across any rooms, and report the free gaps in the Oak room on the sixth.</summary>

The person clash is the same two comparisons with the grouping column
changed — `booked_by` instead of `room`, and no room condition at all:

```sql
SELECT a.booked_by,
       a.id AS booking_a, a.room AS room_a,
       b.id AS booking_b, b.room AS room_b,
       substr(a.starts_at, 12) || '-' || substr(a.ends_at, 12) AS slot_a,
       substr(b.starts_at, 12) || '-' || substr(b.ends_at, 12) AS slot_b
FROM booking AS a
JOIN booking AS b
  ON b.booked_by = a.booked_by
 AND b.id > a.id
 AND a.starts_at < b.ends_at
 AND b.starts_at < a.ends_at
ORDER BY a.booked_by, a.starts_at;
```

```output
booked_by | booking_a | room_a | booking_b | room_b | slot_a      | slot_b
----------+-----------+--------+-----------+--------+-------------+------------
Ada       | 1         | Oak    | 6         | Birch  | 09:00-10:00 | 09:30-10:30
(1 row)
```

Ada is in Oak and Birch at the same time. Her third booking is on the
following day and clashes with neither. The comparisons handle that without
help, because the timestamps carry the date.

That is the point worth taking. Changing `room` to `booked_by` turned a
room-conflict query into a person-conflict query, with no change to the
overlap logic. The overlap test is about the two ranges. The join condition is
about what makes two rows comparable.

The free gaps are the complement: the space between one booking's end and the
next one's start.

```sql
WITH oak AS (
    SELECT starts_at, ends_at
    FROM booking
    WHERE room = 'Oak' AND starts_at LIKE '2026-04-06%'
),
ordered AS (
    SELECT ends_at AS gap_from,
           LEAD(starts_at) OVER (ORDER BY starts_at, ends_at) AS gap_to
    FROM oak
)
SELECT substr(gap_from, 12) AS free_from,
       substr(gap_to, 12)   AS free_to,
       CAST(ROUND((julianday(gap_to) - julianday(gap_from)) * 1440) AS INTEGER) AS free_minutes
FROM ordered
WHERE gap_to IS NOT NULL AND gap_to > gap_from
ORDER BY gap_from;
```

```output
free_from | free_to | free_minutes
----------+---------+-------------
11:30     | 13:00   | 90
(1 row)
```

**One gap**, and the room is free for more than that. `LEAD` compares each
booking to the next one by start time. That is right when the bookings do not
overlap and wrong when they do.

Three of the five steps were discarded by `gap_to > gap_from`. Booking 2 ends
at 11:00 and booking 3 starts at 10:30, so that step is negative. So is the
step from 4 to 5, because 5 sits inside 4. The filter hides them rather than
resolving them.

Doing it properly means merging the overlapping bookings into solid blocks
first, then taking the gaps between the blocks. That is the
[gaps and islands](/sql/gaps-and-islands/) pattern. It is the honest answer to
"when is this room free" on a table that allows double-booking.

The approximation is worth showing rather than hiding. A query that silently
drops rows it could not interpret is the kind that gets trusted for a year.

</details>

:::keypoints
- Overlap is `a.start < b.end AND b.start < a.end` — two comparisons, not four cases.
- It is the negation of "one ends before the other starts", which is why it is complete.
- `BETWEEN` tests one endpoint and cannot see containment at all.
- `<` against `<=` is the question of whether the end instant is occupied. Decide it.
- `b.id > a.id` stops self-clashes and reports each pair once.
- Swapping the join column turns a room clash into a person clash, unchanged otherwise.
:::
