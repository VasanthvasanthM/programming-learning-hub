---
title: Find duplicates
description: Finding the duplicate contacts in an imported mailing list, why an exact GROUP BY misses most of them, and how to canonicalise before you count.
kind: lesson
track: sql
block: J · Interview queries
order: 60
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: GROUP BY the columns that define sameness and keep groups with HAVING COUNT(*) > 1. The hard part is choosing those columns — an exact match on a raw email column misses duplicates that differ only in case, whitespace or a plus-tag.
faq:
  - question: Why HAVING rather than WHERE?
    answer: WHERE filters rows before grouping, and the count does not exist until the groups do. HAVING filters the groups that the GROUP BY produced.
  - question: Why does my duplicate count look too low?
    answer: Almost always because the grouping key is raw text. Lower-case it and trim it first; two rows that look identical on screen can differ by a trailing space.
  - question: Do two NULLs count as duplicates?
    answer: GROUP BY puts all nulls in one group, so they will be reported together. Whether that is right is a judgement call — two unknown addresses are not evidence of one person.
  - question: How do I see the duplicate rows, not just the keys?
    answer: Use a window COUNT over the same partition instead of GROUP BY. It keeps every column on every row while still telling you how large the group is.
---

**Difficulty: Easy** · Needs: `GROUP BY`, `HAVING`, string functions

A welcome sequence goes out tomorrow to an imported mailing list. One rule
from Legal: one message per person. Find the duplicates first.

## The problem

| Rule | Why it is there |
| --- | --- |
| Group by whatever means "the same person" | The import has no unique constraint, so sameness is a decision |
| Report the group, not just a flag | Somebody has to read the rows before anything is merged |
| Count rows, not values | A group of three needs two deletions, not one |
| Unknown is not the same as equal | Two blank addresses are not evidence of one person |

## The data

Three sources were merged into one staging table: a web form, a webinar
export, and a spreadsheet somebody mailed in.

```sql setup
CREATE TABLE signup_import (
    id        INTEGER PRIMARY KEY,
    email     TEXT,
    name      TEXT NOT NULL,
    source    TEXT NOT NULL,
    signed_up TEXT NOT NULL
) STRICT;

INSERT INTO signup_import (id, email, name, source, signed_up) VALUES
    (1,  'ada.okoye@example.com',      'Ada Okoye',    'web',      '2026-01-05'),
    (2,  'Ada.Okoye@Example.com',      'Ada Okoye',    'webinar',  '2026-03-11'),
    (3,  'ada.okoye+news@example.com', 'A. Okoye',     'referral', '2026-04-02'),
    (4,  'bruno@example.com',          'Bruno Sato',   'web',      '2026-02-20'),
    (5,  'chen@example.com',           'Chen Yu',      'web',      '2026-05-14'),
    (6,  'chen@example.com',           'Chen Yu',      'web',      '2026-06-01'),
    (7,  '  chen@example.com  ',       'Chen Yu',      'sheet',    '2026-06-09'),
    (8,  NULL,                         'Dalia Haddad', 'event',    '2026-07-07'),
    (9,  NULL,                         'Emeka Nwosu',  'event',    '2026-08-21'),
    (10, 'dalia@example.com',          'Dalia Haddad', 'web',      '2026-09-02');
```

```sql
SELECT id, '[' || email || ']' AS email_shown, name, source
FROM signup_import ORDER BY id;
```

```output
id | email_shown                  | name         | source
---+------------------------------+--------------+---------
1  | [ada.okoye@example.com]      | Ada Okoye    | web
2  | [Ada.Okoye@Example.com]      | Ada Okoye    | webinar
3  | [ada.okoye+news@example.com] | A. Okoye     | referral
4  | [bruno@example.com]          | Bruno Sato   | web
5  | [chen@example.com]           | Chen Yu      | web
6  | [chen@example.com]           | Chen Yu      | web
7  | [  chen@example.com  ]       | Chen Yu      | sheet
8  | NULL                         | Dalia Haddad | event
9  | NULL                         | Emeka Nwosu  | event
10 | [dalia@example.com]          | Dalia Haddad | web
(10 rows)
```

The brackets are there because the duplicates are invisible otherwise. Row 7
carries two leading and two trailing spaces, and a report without delimiters
shows it as identical to rows 5 and 6.

:::syntax
```sql
SELECT email, COUNT(*) AS copies
FROM signup_import
GROUP BY email
HAVING COUNT(*) > 1;
```

"Group by what makes two rows the same, then keep the groups bigger than one."
:::

## The answer everybody gives, and what it misses

```sql
SELECT email, COUNT(*) AS copies
FROM signup_import
GROUP BY email
HAVING COUNT(*) > 1
ORDER BY copies DESC, email;
```

```output
email            | copies
-----------------+-------
NULL             | 2
chen@example.com | 2
(2 rows)
```

Two groups. One is real: `chen@example.com` appears twice. The other is the
pair of `NULL` rows, which are Dalia and Emeka — two different people.

Both answers are wrong in the same direction. The campaign would go out with
duplicate messages still in it.

`HAVING` rather than `WHERE` is the part most answers do get right:

```sql
SELECT email, COUNT(*) AS copies
FROM signup_import
WHERE COUNT(*) > 1
GROUP BY email;
```

```output
Error: misuse of aggregate: COUNT()
```

The count does not exist until the groups do, so `WHERE` cannot see it.

## Canonicalise, then count

The grouping key has to be the thing that means "the same person", not the
bytes that happen to sit in the column.

| Difference | Rows affected | Fix |
| --- | --- | --- |
| Capital letters | 1 and 2 | `lower()` |
| Surrounding whitespace | 7 | `trim()` |
| A plus-tag before the `@` | 3 | Cut from `+` to `@` |

```sql
WITH tidied AS (
    SELECT id, name, email, lower(trim(email)) AS folded
    FROM signup_import
),
canonical AS (
    SELECT id, name, email,
           CASE
               WHEN folded IS NULL THEN NULL
               WHEN instr(folded, '+') > 0 AND instr(folded, '+') < instr(folded, '@')
                   THEN substr(folded, 1, instr(folded, '+') - 1)
                        || substr(folded, instr(folded, '@'))
               ELSE folded
           END AS key
    FROM tidied
)
SELECT id, email, key FROM canonical ORDER BY id;
```

```output
id | email                      | key
---+----------------------------+----------------------
1  | ada.okoye@example.com      | ada.okoye@example.com
2  | Ada.Okoye@Example.com      | ada.okoye@example.com
3  | ada.okoye+news@example.com | ada.okoye@example.com
4  | bruno@example.com          | bruno@example.com
5  | chen@example.com           | chen@example.com
6  | chen@example.com           | chen@example.com
7  |   chen@example.com         | chen@example.com
8  | NULL                       | NULL
9  | NULL                       | NULL
10 | dalia@example.com          | dalia@example.com
(10 rows)
```

Six rows now share two keys. Rather than repeat that `CASE` in every query,
give the rule a name:

```sql setup
CREATE VIEW signup_canonical AS
SELECT id, name, source, signed_up, email,
       CASE
           WHEN lower(trim(email)) IS NULL THEN NULL
           WHEN instr(lower(trim(email)), '+') > 0
            AND instr(lower(trim(email)), '+') < instr(lower(trim(email)), '@')
               THEN substr(lower(trim(email)), 1, instr(lower(trim(email)), '+') - 1)
                    || substr(lower(trim(email)), instr(lower(trim(email)), '@'))
           ELSE lower(trim(email))
       END AS key
FROM signup_import;
```

A view is the right home for a canonical rule. Every query downstream now
groups on the same definition of sameness, and changing the rule changes them
all at once.

```sql
SELECT key, COUNT(*) AS copies
FROM signup_canonical
WHERE key IS NOT NULL
GROUP BY key
HAVING COUNT(*) > 1
ORDER BY copies DESC, key;
```

```output
key                   | copies
----------------------+-------
ada.okoye@example.com | 3
chen@example.com      | 3
(2 rows)
```

Two real groups holding six rows, so four messages to suppress rather than
one. `WHERE key IS NOT NULL` drops the false null group before counting
starts.

:::warning
The canonical rule is a product decision, not a technical one. Treating
`ada.okoye+news@` as Ada's address is right for a mailing list and wrong for
a billing system, where she may have given that address deliberately.
:::

## Showing the rows, not just the keys

`GROUP BY` collapses the rows it counted, so the output above cannot say
which records to look at. A window `COUNT` counts without collapsing:

```sql
SELECT id, key, name, source, signed_up,
       COUNT(*) OVER (PARTITION BY key) AS in_group
FROM signup_canonical
WHERE key IS NOT NULL
ORDER BY key, signed_up;
```

```output
id | key                   | name         | source   | signed_up  | in_group
---+-----------------------+--------------+----------+------------+---------
1  | ada.okoye@example.com | Ada Okoye    | web      | 2026-01-05 | 3
2  | ada.okoye@example.com | Ada Okoye    | webinar  | 2026-03-11 | 3
3  | ada.okoye@example.com | A. Okoye     | referral | 2026-04-02 | 3
4  | bruno@example.com     | Bruno Sato   | web      | 2026-02-20 | 1
5  | chen@example.com      | Chen Yu      | web      | 2026-05-14 | 3
6  | chen@example.com      | Chen Yu      | web      | 2026-06-01 | 3
7  | chen@example.com      | Chen Yu      | sheet    | 2026-06-09 | 3
10 | dalia@example.com     | Dalia Haddad | web      | 2026-09-02 | 1
(8 rows)
```

Every column survives, and each row knows how big its group is. Filtering to
`in_group > 1` needs an outer query, for the usual reason: a window function
is not available to `WHERE` in the same query.

This is the form to hand to whoever does the merge. The `GROUP BY` form
answers "how many duplicates". This one answers "which rows".

## Counting rows against counting values

```sql
SELECT COUNT(*)              AS rows_total,
       COUNT(email)          AS with_email,
       COUNT(DISTINCT email) AS distinct_emails
FROM signup_import;
```

```output
rows_total | with_email | distinct_emails
-----------+------------+----------------
10         | 8          | 7
(1 row)
```

Three different numbers from one table.

| Expression | Counts | Nulls |
| --- | --- | --- |
| `COUNT(*)` | Rows | Included |
| `COUNT(email)` | Non-null values | Skipped |
| `COUNT(DISTINCT email)` | Distinct non-null values | Skipped |

`HAVING COUNT(*) > 1` is the right one for duplicate detection, because a
duplicate is a repeated row. `HAVING COUNT(email) > 1` would quietly drop a
group whose members all have a blank address.

## A summary line

The number a migration report leads with is not the count of groups. It is
the count of records that have to go:

```sql
WITH groups AS (
    SELECT key, COUNT(*) AS copies
    FROM signup_canonical
    WHERE key IS NOT NULL
    GROUP BY key HAVING COUNT(*) > 1
)
SELECT COUNT(*)               AS duplicate_groups,
       SUM(copies)            AS rows_involved,
       SUM(copies) - COUNT(*) AS rows_to_remove
FROM groups;
```

```output
duplicate_groups | rows_involved | rows_to_remove
-----------------+---------------+---------------
2                | 6             | 4
(1 row)
```

`SUM(copies) - COUNT(*)` is the deletion count. Every group keeps one row, so
a group of three contributes two removals. Reporting `COUNT(*)` alone
understates the work by exactly the number of groups.

## Why it works

`GROUP BY` does two things at once, and separating them explains the page.

```text
signup_import              GROUP BY key              HAVING COUNT(*) > 1
---------------            -----------------         -------------------
id 5  chen@…        ┐
id 6  chen@…        ├──▶   chen@…   count 3   ──▶     kept
id 7  '  chen@…  '  ┘
id 4  bruno@…       ───▶   bruno@…  count 1   ──▶     dropped
```

First it partitions the rows by the key. Then the aggregate describes each
partition. `HAVING` filters those descriptions, which is why it can see
`COUNT(*)` and `WHERE` cannot — `WHERE` ran before the partitions existed.

The real difficulty was never the mechanism. It is that **the key is an
assumption**. `GROUP BY email` quietly asserts that two rows are the same
person exactly when their email bytes match. That assertion is false for four
of these ten rows. Writing the canonical form as its own column makes the
assumption visible and reviewable.

Nulls come from the same place. `GROUP BY` gathers every null into one group,
which is a reasonable default and a poor answer to "is this the same person".
Unknown equals unknown is not a fact about people.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `WHERE COUNT(*) > 1` | Error: the count does not exist yet | `HAVING` |
| Grouping on the raw column | Under-reports — case, spaces and tags each split a group | Canonicalise first |
| `HAVING COUNT(email) > 1` | A group of blank addresses is dropped | `COUNT(*)` |
| Treating the `NULL` group as a duplicate | Two different people merged into one | `WHERE key IS NOT NULL` |
| Reporting the group count as the deletion count | Understated by one per group | `SUM(copies) - COUNT(*)` |
| `SELECT *` alongside `GROUP BY email` | An arbitrary row per group, chosen by the engine | A window `COUNT` |

## Practice

<details><summary><strong>Medium.</strong> Produce the merge worklist: one row per duplicate group, the id to keep, the ids to delete, and which sources are involved.</summary>

The keeper is a policy choice. Earliest signup is the usual one, because it
holds the original consent date — the thing a mailing list cannot afford to
lose.

```sql
WITH ranked AS (
    SELECT key, id, name, source, signed_up,
           ROW_NUMBER() OVER (PARTITION BY key ORDER BY signed_up, id) AS seat
    FROM signup_canonical
    WHERE key IS NOT NULL
)
SELECT key,
       COUNT(*) AS copies,
       MIN(CASE WHEN seat = 1 THEN id END) AS keep_id,
       group_concat(CASE WHEN seat > 1 THEN id END, ', ') AS delete_ids,
       group_concat(DISTINCT source) AS sources
FROM ranked
GROUP BY key
HAVING COUNT(*) > 1
ORDER BY key;
```

```output
key                   | copies | keep_id | delete_ids | sources
----------------------+--------+---------+------------+---------------------
ada.okoye@example.com | 3      | 1       | 2, 3       | web,webinar,referral
chen@example.com      | 3      | 5       | 6, 7       | web,sheet
(2 rows)
```

`ROW_NUMBER` picks the survivor and the `CASE` expressions sort the rest into
two columns. The `ORDER BY signed_up, id` ends in a unique column, so the
keeper cannot change between runs.

`group_concat` is SQLite's name for this. PostgreSQL spells it
`string_agg(x, ', ')` and MySQL `GROUP_CONCAT(x SEPARATOR ', ')`. None of the
three promises an order unless you ask for one.

Both groups are three rows wide, because the worklist reads the same
`signup_canonical` view as the detection query. That is the point of putting
the rule in a view: a worklist built on a different definition of sameness
than the suppression list is how a person ends up both merged and mailed.

</details>

<details><summary><strong>Hard.</strong> Some duplicates share no email at all. Find people who appear more than once by name, and report whether an email-based pass could have caught them.</summary>

Dalia Haddad is in the list twice: once from the event with no address, once
from the web form with one. No query over the email column can connect those
two rows.

```sql
SELECT lower(trim(name)) AS name_key,
       COUNT(*)     AS name_copies,
       COUNT(email) AS with_email,
       CASE
           WHEN COUNT(email) = COUNT(*) THEN 'an email pass would catch it'
           WHEN COUNT(email) = 0        THEN 'invisible to any email query'
           ELSE 'partly invisible'
       END AS verdict
FROM signup_import
GROUP BY lower(trim(name))
HAVING COUNT(*) > 1
ORDER BY name_key;
```

```output
name_key     | name_copies | with_email | verdict
-------------+-------------+------------+-----------------------------
ada okoye    | 2           | 2          | an email pass would catch it
chen yu      | 3           | 3          | an email pass would catch it
dalia haddad | 2           | 1          | partly invisible
(3 rows)
```

Three groups, and the third is the hard kind. Ada and Chen were already
caught by the email pass. Dalia has two rows and one address, so an
email-based dedupe sees one of her and never learns the other exists.

`COUNT(email)` beside `COUNT(*)` over the same group measures **coverage** —
how much of a group a column can speak about at all. A verdict of `partly
invisible` is the signal that a second pass is needed.

Name matching is a much weaker key than email, in both directions. `A. Okoye`
and `Ada Okoye` are almost certainly one person and this query says nothing
about them. Two unrelated people sharing a common name would be merged.

A real deduplication pipeline runs several passes with different keys and
unions the results, treating each pass as evidence rather than proof. That is
why the merge worklist above ends on a person and not on a `DELETE`.

</details>

:::keypoints
- `GROUP BY` the key, then `HAVING COUNT(*) > 1` keeps groups with more than one row.
- `WHERE` runs before the groups exist, so it can never filter on a count.
- The grouping key is an assumption about sameness — make it a visible column.
- `lower()` and `trim()` before comparing; invisible whitespace splits a group silently.
- Deletions are `SUM(copies) - COUNT(*)`, not the number of groups.
- A window `COUNT` reports group size without collapsing the rows you need to review.
:::
