---
title: Consecutive-day streaks
description: Awarding a seven-day streak badge from a login table, why counting rows gives the wrong streak, and the duplicate-day trap that makes a broken query look right.
kind: lesson
track: sql
block: J · Interview queries
order: 67
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-26
answer: Reduce the logins to one row per user per day, convert the date to a day number, then subtract a row number from it. The difference is constant along a run of consecutive days, so grouping by it gives each streak and COUNT(*) gives its length.
faq:
  - question: Why must I de-duplicate the logins first?
    answer: Because two logins on the same day advance the row number twice while the day number advances once. The difference changes mid-run and one real streak is reported as several.
  - question: Can I count rows instead of days?
    answer: No. A row count is a count of logins, not of days. A user who logged in five times on Monday has a one-day streak and a count of five.
  - question: How do I find only the current streak?
    answer: Take the streak whose last day is today, or yesterday if today's logins have not arrived yet. The query has to say which, because "current" is a decision about the cut-off.
  - question: Does this work across a month or year boundary?
    answer: Yes, provided the dates are converted to day numbers first. Day numbers run continuously, so the 31st of January and the 1st of February are adjacent.
---

**Difficulty: Hard** · Needs: `ROW_NUMBER`, `DISTINCT`, date arithmetic

The product awards a badge for seven consecutive days of use. Growth wants to
know who has earned one, and how close everybody else is.

## The problem

| Rule | Why it is there |
| --- | --- |
| Count days, not logins | Opening the app twice on Monday is one day of use |
| Consecutive means no missed day | A gap ends the streak |
| A single day is a streak of one | It is a real, short streak — not nothing |
| Report the longest streak per user | The badge is awarded once, on the best run |

Rule 1 is the one that quietly breaks the standard answer.

## The data

```sql setup
CREATE TABLE login (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL,
    logged_in  TEXT    NOT NULL
) STRICT;

INSERT INTO login (id, user_id, logged_in) VALUES
    -- user 1: eight consecutive days, badge earned
    (1,  1, '2026-06-01T08:12'), (2,  1, '2026-06-02T09:41'),
    (3,  1, '2026-06-03T07:55'), (4,  1, '2026-06-04T21:03'),
    (5,  1, '2026-06-05T08:30'), (6,  1, '2026-06-06T10:17'),
    (7,  1, '2026-06-07T19:48'), (8,  1, '2026-06-08T08:05'),
    -- user 2: four days, a missed day, then three. Logs in twice most days.
    (9,  2, '2026-06-01T09:00'), (10, 2, '2026-06-01T17:22'),
    (11, 2, '2026-06-02T08:44'), (12, 2, '2026-06-02T18:10'),
    (13, 2, '2026-06-03T09:15'), (14, 2, '2026-06-04T08:58'),
    (15, 2, '2026-06-04T12:30'), (16, 2, '2026-06-04T20:01'),
    (17, 2, '2026-06-06T09:33'), (18, 2, '2026-06-07T08:21'),
    (19, 2, '2026-06-08T09:09'),
    -- user 3: one day only
    (20, 3, '2026-06-05T11:00'),
    -- user 4: a streak across the month boundary
    (21, 4, '2026-05-30T08:00'), (22, 4, '2026-05-31T08:00'),
    (23, 4, '2026-06-01T08:00'), (24, 4, '2026-06-02T08:00');
```

```sql
SELECT user_id,
       COUNT(*)                        AS logins,
       COUNT(DISTINCT date(logged_in)) AS active_days,
       MIN(date(logged_in))            AS first_day,
       MAX(date(logged_in))            AS last_day
FROM login
GROUP BY user_id
ORDER BY user_id;
```

```output
user_id | logins | active_days | first_day  | last_day
--------+--------+-------------+------------+-----------
1       | 8      | 8           | 2026-06-01 | 2026-06-08
2       | 11     | 7           | 2026-06-01 | 2026-06-08
3       | 1      | 1           | 2026-06-05 | 2026-06-05
4       | 4      | 4           | 2026-05-30 | 2026-06-02
(4 rows)
```

User 2 has eleven logins across seven distinct days. That gap between the two
numbers is the whole difficulty.

:::syntax
```sql
SELECT user_id, COUNT(*) AS streak_days
FROM (
    SELECT DISTINCT user_id, date(logged_in) AS day FROM login
)
GROUP BY user_id,
         julianday(day) - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day);
```

"One row per day, then group by day number minus row number."
:::

## The trap: numbering raw logins

```sql
SELECT user_id, COUNT(*) AS looks_like_streak
FROM (
    SELECT user_id, logged_in,
           CAST(julianday(date(logged_in)) AS INTEGER)
             - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY logged_in) AS island
    FROM login
)
GROUP BY user_id, island
ORDER BY user_id, looks_like_streak DESC;
```

```output
user_id | looks_like_streak
--------+------------------
1       | 8
2       | 4
2       | 3
2       | 2
2       | 1
2       | 1
3       | 1
4       | 4
(8 rows)
```

User 1 is right, because user 1 logged in once a day. User 2 should have two
streaks and has five: 4, 3, 2, 1 and 1. The numbers are wrong and the table
is not — it reads as a user with several short streaks.

The reason is in the two counters. For a day with one login they both advance
by one. For a day with two logins the row number advances twice and the day
number once, so the difference moves and the run is cut.

```text
user 2   logged_in       day_num   row_num  difference
         06-01 09:00     2461193      1      2461192
         06-01 17:22     2461193      2      2461191   ← new island
         06-02 08:44     2461194      3      2461191
         06-02 18:10     2461194      4      2461190   ← new island
```

Every repeat visit starts a new island. The query is not slightly wrong — it
is answering a different question, and the result still looks plausible.

:::warning
The trick needs a sequence that advances by exactly one per row. Duplicates
in the sequence break that, and nothing in the output says so.
:::

## The answer

```sql
WITH active_day AS (
    SELECT DISTINCT user_id, date(logged_in) AS day FROM login
),
islanded AS (
    SELECT user_id, day,
           CAST(julianday(day) AS INTEGER)
             - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) AS streak_id
    FROM active_day
)
SELECT user_id,
       MIN(day) AS streak_from,
       MAX(day) AS streak_to,
       COUNT(*) AS streak_days
FROM islanded
GROUP BY user_id, streak_id
ORDER BY user_id, streak_from;
```

```output
user_id | streak_from | streak_to  | streak_days
--------+-------------+------------+------------
1       | 2026-06-01  | 2026-06-08 | 8
2       | 2026-06-01  | 2026-06-04 | 4
2       | 2026-06-06  | 2026-06-08 | 3
3       | 2026-06-05  | 2026-06-05 | 1
4       | 2026-05-30  | 2026-06-02 | 4
(5 rows)
```

User 2's eleven logins resolve into two streaks, of four days and three.
User 4's run crosses from May into June without interruption.

`SELECT DISTINCT user_id, date(logged_in)` is the fix, and it is the first
line rather than an afterthought. `date()` strips the time, and `DISTINCT`
collapses the repeat visits.

## The badge

```sql
WITH active_day AS (
    SELECT DISTINCT user_id, date(logged_in) AS day FROM login
),
islanded AS (
    SELECT user_id, day,
           CAST(julianday(day) AS INTEGER)
             - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) AS streak_id
    FROM active_day
),
streaks AS (
    SELECT user_id, COUNT(*) AS days, MAX(day) AS ended
    FROM islanded GROUP BY user_id, streak_id
)
SELECT user_id,
       MAX(days) AS longest_streak,
       CASE WHEN MAX(days) >= 7 THEN 'earned' ELSE 'not yet' END AS badge,
       MAX(CASE WHEN days >= 7 THEN ended END) AS earned_on
FROM streaks
GROUP BY user_id
ORDER BY longest_streak DESC, user_id;
```

```output
user_id | longest_streak | badge   | earned_on
--------+----------------+---------+-----------
1       | 8              | earned  | 2026-06-08
2       | 4              | not yet | NULL
4       | 4              | not yet | NULL
3       | 1              | not yet | NULL
(4 rows)
```

`MAX(CASE WHEN days >= 7 THEN ended END)` returns `NULL` for a user with no
qualifying streak, which is what "has not earned it" should look like in a
column of dates.

## DISTINCT, or DENSE_RANK

`DENSE_RANK` is the other way to stop duplicates breaking the count, and it
needs no subquery:

```sql
SELECT user_id, MIN(day) AS streak_from, MAX(day) AS streak_to,
       COUNT(DISTINCT day) AS streak_days
FROM (
    SELECT user_id, date(logged_in) AS day,
           CAST(julianday(date(logged_in)) AS INTEGER)
             - DENSE_RANK() OVER (PARTITION BY user_id ORDER BY date(logged_in))
             AS streak_id
    FROM login
)
GROUP BY user_id, streak_id
ORDER BY user_id, streak_from;
```

```output
user_id | streak_from | streak_to  | streak_days
--------+-------------+------------+------------
1       | 2026-06-01  | 2026-06-08 | 8
2       | 2026-06-01  | 2026-06-04 | 4
2       | 2026-06-06  | 2026-06-08 | 3
3       | 2026-06-05  | 2026-06-05 | 1
4       | 2026-05-30  | 2026-06-02 | 4
(5 rows)
```

The same streaks. `DENSE_RANK` gives tied values the same rank, so two logins
on one day share a rank and the difference holds.

| | Duplicates | Reads as |
| --- | --- | --- |
| `DISTINCT` then `ROW_NUMBER` | Removed before numbering | "One row per day, then the trick" |
| `DENSE_RANK` over raw rows | Tolerated while numbering | "The trick, adjusted for ties" |

Both are correct. The `DISTINCT` version is the one to write, because the
de-duplication is stated rather than implied. It also leaves `COUNT(*)`
meaning days, where the `DENSE_RANK` version needs `COUNT(DISTINCT day)` and
breaks silently if somebody simplifies that back.

## The current streak

"Longest" and "current" are different questions, and the second needs a
cut-off date:

```sql
WITH active_day AS (
    SELECT DISTINCT user_id, date(logged_in) AS day FROM login
),
islanded AS (
    SELECT user_id, day,
           CAST(julianday(day) AS INTEGER)
             - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) AS streak_id
    FROM active_day
),
streaks AS (
    SELECT user_id, COUNT(*) AS days, MAX(day) AS ended
    FROM islanded GROUP BY user_id, streak_id
)
SELECT user_id, days AS current_streak, ended AS last_active
FROM streaks
WHERE ended >= date('2026-06-08', '-1 day')
ORDER BY current_streak DESC, user_id;
```

```output
user_id | current_streak | last_active
--------+----------------+------------
1       | 8              | 2026-06-08
2       | 3              | 2026-06-08
(2 rows)
```

The cut-off allows yesterday as well as today, because a user who has not
opened the app yet this morning has not broken anything.

That allowance is a product decision written into a `WHERE` clause. Measuring
to today alone resets every streak at midnight, in whichever time zone the
server happens to run in.

:::note
The reference date is a literal. `date('now')` would make the result change
daily, so a published example could not be checked and a report could not be
compared with yesterday's run.
:::

## Why it works

Three ideas are stacked here, and each is a place the query can go wrong.

**One row per day.** The input is an event log and the question is about
days, so the first step converts one into the other. Everything downstream
assumes it has happened.

**Days as numbers.** `julianday` turns a date into a count of days, so
adjacency becomes arithmetic and month boundaries stop being special:

```text
2026-05-31  →  2461192
2026-06-01  →  2461193     adjacent, with no special case
```

**The island label.** A run of consecutive days advances the day number and
the row number in step, so their difference is constant. The number itself
means nothing. It is a stable label, which is all `GROUP BY` requires.

```text
day         day_num   row_num   difference
2026-06-01  2461193      1       2461192  ┐
2026-06-02  2461194      2       2461192  ├ streak
2026-06-03  2461195      3       2461192  ┘
2026-06-06  2461198      4       2461194  ┐
2026-06-07  2461199      5       2461194  ├ streak
```

The deeper point is that the first step is the one people skip. `ROW_NUMBER`
minus a day number is the memorable part, so it gets copied. `SELECT DISTINCT`
looks like tidying, so it gets dropped. What is left runs, returns a
sensible-looking table, and answers a different question.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Numbering raw logins | Every repeat visit starts a new streak | `DISTINCT` the days first |
| `COUNT(*)` over undeduplicated rows | Counts logins, not days | De-duplicate, or `COUNT(DISTINCT day)` |
| Subtracting a row number from a text date | No error in SQLite; nonsense results | `julianday` first |
| Comparing dates as text across months | Works for ISO dates, fails for any other format | Day numbers |
| `date('now')` in a report | The answer changes daily and cannot be checked | Pass the date in |
| Treating "current" as "ends today" | Streaks reset at midnight, before the user wakes up | Allow yesterday |
| Dropping single days as not a streak | A one-day streak is a streak of one | Keep it |

## Practice

<details><summary><strong>Medium.</strong> Growth wants the gap too: for each user, the longest streak and the longest break between streaks.</summary>

The streaks come from the islands. The breaks are the spaces between them,
which is `LEAD` over the streak list.

```sql
WITH active_day AS (
    SELECT DISTINCT user_id, date(logged_in) AS day FROM login
),
islanded AS (
    SELECT user_id, day,
           CAST(julianday(day) AS INTEGER)
             - ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day) AS streak_id
    FROM active_day
),
streaks AS (
    SELECT user_id, streak_id,
           MIN(day) AS started, MAX(day) AS ended, COUNT(*) AS days
    FROM islanded GROUP BY user_id, streak_id
),
with_gap AS (
    SELECT user_id, days, ended,
           CAST(julianday(LEAD(started) OVER (PARTITION BY user_id ORDER BY started))
                - julianday(ended) AS INTEGER) - 1 AS break_days
    FROM streaks
)
SELECT user_id,
       MAX(days)       AS longest_streak,
       COUNT(*)        AS streaks,
       MAX(break_days) AS longest_break
FROM with_gap
GROUP BY user_id
ORDER BY user_id;
```

```output
user_id | longest_streak | streaks | longest_break
--------+----------------+---------+--------------
1       | 8              | 1       | NULL
2       | 4              | 2       | 1
3       | 1              | 1       | NULL
4       | 4              | 1       | NULL
(4 rows)
```

Only user 2 has a break, because only user 2 has more than one streak. The
others report `NULL`, which is correct: there is no gap between streaks
without two streaks.

The `- 1` converts elapsed days into missed days. User 2's first streak ends
on the fourth and the next begins on the sixth — two days apart, one day
missed.

`MAX(break_days)` over a group whose only row is `NULL` returns `NULL` rather
than zero. That is the behaviour you want here, and it is the same reason
`COUNT(column)` and `COUNT(*)` differ: aggregates skip nulls instead of
treating them as values.

</details>

<details><summary><strong>Hard.</strong> Relax the rule: a streak survives one missed day, but not two. Recompute the badge under that definition.</summary>

This breaks the arithmetic trick. "Consecutive" was an adjacency rule the day
numbers encoded for free. "At most one day apart" is a threshold, and a
threshold has to be tested explicitly.

The step-counter form handles it, because its boundary is a `CASE` rather
than an assumption:

```sql
WITH active_day AS (
    SELECT DISTINCT user_id, date(logged_in) AS day FROM login
),
stepped AS (
    SELECT user_id, day,
           CASE
               WHEN LAG(day) OVER (PARTITION BY user_id ORDER BY day) IS NULL THEN 1
               WHEN julianday(day)
                    - julianday(LAG(day) OVER (PARTITION BY user_id ORDER BY day)) <= 2
               THEN 0 ELSE 1
           END AS starts_streak
    FROM active_day
),
grouped AS (
    SELECT user_id, day,
           SUM(starts_streak) OVER (PARTITION BY user_id ORDER BY day) AS streak_id
    FROM stepped
)
SELECT user_id,
       MIN(day) AS streak_from,
       MAX(day) AS streak_to,
       COUNT(*) AS days_active,
       CAST(julianday(MAX(day)) - julianday(MIN(day)) AS INTEGER) + 1 AS days_elapsed
FROM grouped
GROUP BY user_id, streak_id
ORDER BY user_id, streak_from;
```

```output
user_id | streak_from | streak_to  | days_active | days_elapsed
--------+-------------+------------+-------------+-------------
1       | 2026-06-01  | 2026-06-08 | 8           | 8
2       | 2026-06-01  | 2026-06-08 | 7           | 8
3       | 2026-06-05  | 2026-06-05 | 1           | 1
4       | 2026-05-30  | 2026-06-02 | 4           | 4
(4 rows)
```

User 2's two streaks have merged into one. Seven active days across eight
elapsed, so the missed day is forgiven and the badge is earned.

Two columns rather than one, and the difference between them is the point.
`days_active` counts days the user showed up. `days_elapsed` counts the
calendar span. Under the strict rule they are always equal, which is why the
original query needed only one. Under the relaxed rule they diverge, and
which the badge should count is a question for whoever wrote the rule.

`<= 2` is the threshold for "at most one missed day", and the off-by-one is
worth stating. Consecutive days are one apart, so one missed day makes them
two apart. Writing `<= 1` reproduces the strict rule while looking like it
relaxed something.

The explicit `WHEN LAG(...) IS NULL THEN 1` is not redundant. Without it,
each user's first day compares against `NULL`, the comparison is unknown, and
the `CASE` reaches `ELSE 1` — the right answer by accident. Saying it outright
costs one line and removes the accident.

</details>

:::keypoints
- Reduce to one row per user per day **before** numbering; this is the step people skip.
- A duplicate day advances the row number twice and splits a real streak.
- `julianday` makes adjacency arithmetic, so month and year boundaries need no special case.
- The island label means nothing alone — it only has to be stable along a run.
- "Longest" and "current" are different questions, and "current" needs a stated cut-off.
- A threshold rule such as "one missed day allowed" needs the step-counter form.
:::
