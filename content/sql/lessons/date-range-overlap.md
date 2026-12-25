---
title: Date-range overlap
description: The two-comparison overlap test, why the four-case version is wrong, and how half-open intervals remove the off-by-one at the boundary.
kind: lesson
track: sql
block: J · Interview queries
order: 75
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Two ranges overlap when a.start < b.end AND b.start < a.end. That single condition covers every case, and using strict inequalities on half-open intervals makes back-to-back bookings not count as overlapping.
faq:
  - question: Why is the overlap test only two comparisons?
    answer: Because it is easier to state when ranges do NOT overlap — one ends before the other starts — and overlap is the negation of that. Enumerating the overlapping cases needs four conditions and usually misses one.
  - question: Should I use < or <= at the boundary?
    answer: Depends on whether the end is inclusive. With half-open ranges, where the end is the first excluded instant, strict < is correct and back-to-back ranges do not overlap.
  - question: How do I find overlaps within one table?
    answer: Self-join with the overlap test plus a.id < b.id, so each overlapping pair is reported once rather than twice.
  - question: Does this work for timestamps as well as dates?
    answer: Yes, unchanged. Half-open intervals are more obviously right for timestamps, where "ends at 10:00" and "starts at 10:00" clearly should not clash.
---

Booking clashes, overlapping subscriptions, double-booked rooms. The test is
two comparisons, and almost everybody first writes four.

```sql setup
CREATE TABLE bookings (
    id       INTEGER PRIMARY KEY,
    room     TEXT    NOT NULL,
    guest    TEXT    NOT NULL,
    -- Half-open: [starts_on, ends_on). ends_on is the first day NOT booked.
    starts_on TEXT   NOT NULL,
    ends_on   TEXT   NOT NULL,
    CHECK (ends_on > starts_on)
) STRICT;

INSERT INTO bookings (id, room, guest, starts_on, ends_on) VALUES
    (1, 'Oak',   'Ada',    '2026-03-01', '2026-03-05'),
    (2, 'Oak',   'Bruno',  '2026-03-04', '2026-03-08'),  -- overlaps 1
    (3, 'Oak',   'Chen',   '2026-03-08', '2026-03-10'),  -- touches 2, no overlap
    (4, 'Oak',   'Dalia',  '2026-03-02', '2026-03-03'),  -- inside 1
    (5, 'Elm',   'Emeka',  '2026-03-01', '2026-03-20'),
    (6, 'Elm',   'Fatima', '2026-03-05', '2026-03-06');  -- inside 5
```

```sql
SELECT id, room, guest, starts_on, ends_on FROM bookings ORDER BY room, starts_on;
```

```output
id | room | guest  | starts_on  | ends_on
---+------+--------+------------+-----------
5  | Elm  | Emeka  | 2026-03-01 | 2026-03-20
6  | Elm  | Fatima | 2026-03-05 | 2026-03-06
1  | Oak  | Ada    | 2026-03-01 | 2026-03-05
4  | Oak  | Dalia  | 2026-03-02 | 2026-03-03
2  | Oak  | Bruno  | 2026-03-04 | 2026-03-08
3  | Oak  | Chen   | 2026-03-08 | 2026-03-10
(6 rows)
```

Four shapes on purpose: a partial overlap, a touching pair, one range wholly
inside another, and a second room that must not interfere.

:::syntax
```sql
a.start < b.end AND b.start < a.end
```

One condition covers **every** overlap case, containment included.
:::

:::tip
Do not enumerate four cases. The two-inequality form is easier to write and
impossible to get half-right.
:::

| Convention | Boundary | Operator |
| --- | --- | --- |
| Half-open `[start, end)` | Touching ranges do **not** overlap | `<` |
| Closed `[start, end]` | Touching ranges **do** overlap | `<=` |

Pick one convention and keep it everywhere. `BETWEEN` is the closed one, whether
you wanted that or not.

## The answer

```sql
SELECT a.room,
       a.guest AS guest_a, a.starts_on AS a_from, a.ends_on AS a_to,
       b.guest AS guest_b, b.starts_on AS b_from, b.ends_on AS b_to
FROM bookings AS a
JOIN bookings AS b
  ON b.room = a.room
 AND b.id > a.id
 AND a.starts_on < b.ends_on
 AND b.starts_on < a.ends_on
ORDER BY a.room, a.starts_on, b.starts_on;
```

```output
room | guest_a | a_from     | a_to       | guest_b | b_from     | b_to
-----+---------+------------+------------+---------+------------+-----------
Elm  | Emeka   | 2026-03-01 | 2026-03-20 | Fatima  | 2026-03-05 | 2026-03-06
Oak  | Ada     | 2026-03-01 | 2026-03-05 | Dalia   | 2026-03-02 | 2026-03-03
Oak  | Ada     | 2026-03-01 | 2026-03-05 | Bruno   | 2026-03-04 | 2026-03-08
(3 rows)
```

Three clashes, and Chen is correctly absent — her booking starts the day
Bruno's ends, which on a half-open interval is not an overlap.

The whole test is these two lines:

```text
a.starts_on < b.ends_on
b.starts_on < a.ends_on
```

`b.id > a.id` is the pairing condition from
[self-join pairs](/sql/self-join-pairs/), so each clash is reported once
rather than in both directions.

## Why two comparisons and not four

The instinct is to enumerate the ways two ranges can overlap:

```text
1. B starts inside A
2. B ends inside A
3. B contains A
4. A contains B
```

That is four conditions, they overlap each other, and people routinely forget
the third or fourth. Here is the version that forgets containment:

```sql
SELECT a.guest AS guest_a, b.guest AS guest_b, a.room
FROM bookings AS a
JOIN bookings AS b
  ON b.room = a.room
 AND b.id > a.id
 AND ( (b.starts_on >= a.starts_on AND b.starts_on < a.ends_on)
    OR (b.ends_on   >  a.starts_on AND b.ends_on  <= a.ends_on) )
ORDER BY a.room, a.guest;
```

```output
guest_a | guest_b | room
--------+---------+-----
Emeka   | Fatima  | Elm
Ada     | Bruno   | Oak
Ada     | Dalia   | Oak
(3 rows)
```

It happens to find all three here, because every containment case in this data
also has a start or end inside the other range. Make one range strictly
enclose another at both ends and the four-case version needs its third
condition — which is exactly the case people leave out.

The two-comparison form avoids the enumeration entirely by **negating the
simple case**:

```text
Two ranges do NOT overlap when one ends before the other starts:

    a.ends_on <= b.starts_on  OR  b.ends_on <= a.starts_on

Negate it, and De Morgan gives:

    a.ends_on > b.starts_on  AND  b.ends_on > a.starts_on

which is the same two comparisons, written the other way round.
```

**Non-overlap has two cases; overlap has four.** Always write the test as the
negation of the easy one.

## The boundary: half-open versus closed

```sql
SELECT a.guest AS guest_a, b.guest AS guest_b,
       a.ends_on AS a_ends, b.starts_on AS b_starts,
       (a.starts_on <  b.ends_on AND b.starts_on <  a.ends_on) AS half_open_overlap,
       (a.starts_on <= b.ends_on AND b.starts_on <= a.ends_on) AS closed_overlap
FROM bookings AS a
JOIN bookings AS b
  ON b.room = a.room AND b.id > a.id
WHERE a.room = 'Oak'
ORDER BY a.id, b.id;
```

```output
guest_a | guest_b | a_ends     | b_starts   | half_open_overlap | closed_overlap
--------+---------+------------+------------+-------------------+---------------
Ada     | Bruno   | 2026-03-05 | 2026-03-04 | 1                 | 1
Ada     | Chen    | 2026-03-05 | 2026-03-08 | 0                 | 0
Ada     | Dalia   | 2026-03-05 | 2026-03-02 | 1                 | 1
Bruno   | Chen    | 2026-03-08 | 2026-03-08 | 0                 | 1
Bruno   | Dalia   | 2026-03-08 | 2026-03-02 | 0                 | 0
Chen    | Dalia   | 2026-03-10 | 2026-03-02 | 0                 | 0
(6 rows)
```

Look at the Bruno–Chen row: `half_open_overlap` is 0 and `closed_overlap` is
1. Bruno leaves on the 8th and Chen arrives on the 8th.

```text
half-open  [start, end)   end is the first instant NOT included
                          back-to-back ranges do NOT clash — use <
closed     [start, end]   end is the last instant included
                          back-to-back ranges DO clash — use <=
```

For hotel rooms, meeting slots and subscriptions, **half-open is almost always
what you want**: a booking that ends at 10:00 and one that starts at 10:00 are
not a conflict. Store the end as the first excluded instant and the
arithmetic stays clean — `ends_on - starts_on` is the duration, with no `+ 1`
anywhere.

The `CHECK (ends_on > starts_on)` in the schema is part of the same decision:
with half-open intervals a zero-length range is meaningless, so the constraint
forbids it.

## Finding how much they overlap

```sql
SELECT a.room, a.guest AS guest_a, b.guest AS guest_b,
       MAX(a.starts_on, b.starts_on) AS overlap_from,
       MIN(a.ends_on,   b.ends_on)   AS overlap_to,
       CAST(julianday(MIN(a.ends_on, b.ends_on))
          - julianday(MAX(a.starts_on, b.starts_on)) AS INTEGER) AS overlap_days
FROM bookings AS a
JOIN bookings AS b
  ON b.room = a.room AND b.id > a.id
 AND a.starts_on < b.ends_on AND b.starts_on < a.ends_on
ORDER BY overlap_days DESC, a.room;
```

```output
room | guest_a | guest_b | overlap_from | overlap_to | overlap_days
-----+---------+---------+--------------+------------+-------------
Elm  | Emeka   | Fatima  | 2026-03-05   | 2026-03-06 | 1
Oak  | Ada     | Bruno   | 2026-03-04   | 2026-03-05 | 1
Oak  | Ada     | Dalia   | 2026-03-02   | 2026-03-03 | 1
(3 rows)
```

The overlapping interval is `[MAX(starts), MIN(ends))` — the later start and
the earlier end. That is worth memorising alongside the test itself, because
"do they clash" is almost always followed by "by how much".

Note these are SQLite's **scalar** `MIN`/`MAX` with two arguments, not the
aggregates. PostgreSQL spells them `GREATEST` and `LEAST`.

## Preventing overlaps rather than finding them

```sql
SELECT a.room, COUNT(*) AS clashes
FROM bookings AS a
JOIN bookings AS b
  ON b.room = a.room AND b.id > a.id
 AND a.starts_on < b.ends_on AND b.starts_on < a.ends_on
GROUP BY a.room
ORDER BY a.room;
```

```output
room | clashes
-----+--------
Elm  | 1
Oak  | 2
(2 rows)
```

Two clashes in Oak, one in Elm. Finding them is a report; preventing them is a
constraint — and SQL has no portable way to express "no two rows in this group
may overlap".

```text
PostgreSQL   EXCLUDE USING gist (room WITH =, daterange(starts_on, ends_on) WITH &&)
             — a real constraint, enforced by the database
Others       a trigger, or a serialisable transaction that re-checks on write

The two-comparison test is what goes inside whichever you use.
```

PostgreSQL's exclusion constraint is the only mainstream declarative answer,
and it is worth knowing about: `&&` is the overlap operator on range types,
and it implements exactly the test above.

## Why it works

An interval is a pair of bounds, and "overlap" is a statement about four
numbers. Enumerating the arrangements of four numbers gives many cases;
stating when they *fail* to overlap gives two, because non-overlap has a
simple shape — the two ranges are disjoint, which means one is entirely before
the other.

That asymmetry is the whole reason the short form exists. `A` ends before `B`
starts, or `B` ends before `A` starts: two mutually exclusive, exhaustive
cases. Negating a two-case disjunction gives a two-case conjunction, and
there is nothing left to forget.

The boundary question is separate and is about what an interval *means*. A
half-open interval `[s, e)` contains every point `p` with `s <= p < e`, so two
of them share a point exactly when `a.s < b.e AND b.s < a.e` — strict on both
sides. A closed interval `[s, e]` includes `e`, so the test becomes `<=` and
touching ranges clash. Neither convention is more correct; what is incorrect
is mixing them, which is how you get a system where a room is bookable from
10:00 and also occupied until 10:00.

Half-open wins in practice because it composes. Adjacent intervals tile
without gaps or overlaps, durations subtract cleanly, and no expression ever
needs `+ 1 day` — which is the kind of arithmetic that silently breaks across
a daylight-saving boundary or a leap second.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Enumerating four overlap cases | Easy to write, easy to miss containment | The two-inequality form |
| Mixing closed and half-open conventions | The boundary behaves inconsistently between queries | Choose one and document it |
| `BETWEEN` for ranges | Inclusive on both ends — the closed convention by default | Explicit comparisons |
| Omitting the pairing condition | Every clash reported twice, plus every booking against itself | `a.id < b.id` |
| Forgetting to partition by room | Bookings in different rooms "clash" | Add the equality to the join |
| Reporting clashes instead of preventing them | A report finds yesterday's double-booking | An exclusion constraint |

## Practice

<details><summary>Find every room-day that is double-booked, and the guests responsible.</summary>

```sql
WITH RECURSIVE days(day) AS (
    SELECT MIN(starts_on) FROM bookings
    UNION ALL
    SELECT date(day, '+1 day') FROM days
    WHERE day < (SELECT MAX(ends_on) FROM bookings)
),
occupancy AS (
    SELECT d.day, b.room, b.guest
    FROM days AS d
    JOIN bookings AS b
      ON d.day >= b.starts_on AND d.day < b.ends_on
)
SELECT room, day,
       COUNT(*)                   AS guests,
       GROUP_CONCAT(guest, ', ')  AS who
FROM occupancy
GROUP BY room, day
HAVING COUNT(*) > 1
ORDER BY room, day;
```

```output
room | day        | guests | who
-----+------------+--------+--------------
Elm  | 2026-03-05 | 2      | Emeka, Fatima
Oak  | 2026-03-02 | 2      | Ada, Dalia
Oak  | 2026-03-04 | 2      | Ada, Bruno
(3 rows)
```

Three double-booked room-days, named individually rather than as pairs — which
is usually more useful operationally than a list of clashing bookings, because
it says exactly which nights need fixing.

This is the **interval-expansion** approach: generate every day, join each
booking to the days it covers, then count. It answers questions the pairwise
test cannot, such as "which day has the most guests" or "how many room-nights
are oversold".

```text
d.day >= b.starts_on AND d.day < b.ends_on
```

That membership test is the half-open convention again, and it is why a
booking ending on the 5th does not occupy the 5th. Change the `<` to `<=` and
every booking gains a phantom final night — which would make Bruno and Chen
appear to clash on the 8th.

The trade against the pairwise self join:

```text
pairwise      O(n²) within a group, one row per clashing PAIR
expansion     O(n × days) rows, one row per clashing DAY
```

Expansion is the better shape when the ranges are short and the question is
about occupancy; the pairwise test is better when ranges are long or you only
need to know *whether* a clash exists. Elm's 19-day booking is the case that
makes expansion expensive — it alone generates 19 rows.

</details>

:::keypoints
- `a.start < b.end AND b.start < a.end` is the whole test.
- Half-open intervals with `<` make touching ranges not overlap — usually what you want.
- `BETWEEN` imposes the closed convention silently.
- Add `a.id < b.id` or every clash appears twice.
- A constraint prevents overlaps; a query only finds them after the fact.
:::
