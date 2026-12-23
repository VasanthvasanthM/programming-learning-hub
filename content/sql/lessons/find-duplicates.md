---
title: Find duplicate rows
description: Finding duplicates by one column or several, listing the offending rows rather than just the keys, and why GROUP BY and UNIQUE disagree about NULL.
kind: lesson
track: sql
block: J · Interview queries
order: 60
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: GROUP BY the columns that define a duplicate and filter with HAVING COUNT(*) > 1. To see the rows themselves rather than just the keys, use COUNT(*) OVER (PARTITION BY those columns) and filter outside.
faq:
  - question: Why does HAVING COUNT(*) > 1 only give me the keys?
    answer: Because GROUP BY collapses the rows. If you need the ids, use a window function instead, or join the grouped result back to the table.
  - question: Do NULLs count as duplicates?
    answer: Not with GROUP BY in most engines — they group together, so two NULLs do look like a duplicate. But a UNIQUE constraint treats them as distinct. The two disagree, which is the trap.
  - question: How do I find duplicates on a combination of columns?
    answer: List all of them in the GROUP BY. The duplicate is the tuple, so a row is only a duplicate when every one of those columns matches.
  - question: Is COUNT(*) or COUNT(column) correct here?
    answer: COUNT(*) counts rows. COUNT(column) ignores NULLs in that column, so a group of three rows where two have NULL would report 1 and be missed.
---

"Find the duplicates" is really the question "what makes two rows the same?",
and every wrong answer is a wrong answer to that.

```sql setup
CREATE TABLE contacts (
    id      INTEGER PRIMARY KEY,
    email   TEXT,
    name    TEXT    NOT NULL,
    company TEXT    NOT NULL,
    added   TEXT    NOT NULL
) STRICT;

INSERT INTO contacts (id, email, name, company, added) VALUES
    (1, 'ada@example.com',   'Ada Okoye',    'Northwind', '2026-01-05'),
    (2, 'ada@example.com',   'Ada Okoye',    'Northwind', '2026-03-11'),
    (3, 'ada@example.com',   'A. Okoye',     'Contoso',   '2026-04-02'),
    (4, 'bruno@example.com', 'Bruno Sato',   'Contoso',   '2026-02-20'),
    (5, 'chen@example.com',  'Chen Yu',      'Northwind', '2026-05-14'),
    (6, 'chen@example.com',  'Chen Yu',      'Northwind', '2026-06-01'),
    (7, 'chen@example.com',  'Chen Yu',      'Northwind', '2026-06-09'),
    (8, NULL,                'Dalia Haddad', 'Fabrikam',  '2026-07-07'),
    (9, NULL,                'Emeka Nwosu',  'Fabrikam',  '2026-08-21');
```

```sql
SELECT id, email, name, company, added FROM contacts ORDER BY id;
```

```output
id | email             | name         | company   | added
---+-------------------+--------------+-----------+-----------
1  | ada@example.com   | Ada Okoye    | Northwind | 2026-01-05
2  | ada@example.com   | Ada Okoye    | Northwind | 2026-03-11
3  | ada@example.com   | A. Okoye     | Contoso   | 2026-04-02
4  | bruno@example.com | Bruno Sato   | Contoso   | 2026-02-20
5  | chen@example.com  | Chen Yu      | Northwind | 2026-05-14
6  | chen@example.com  | Chen Yu      | Northwind | 2026-06-01
7  | chen@example.com  | Chen Yu      | Northwind | 2026-06-09
8  | NULL              | Dalia Haddad | Fabrikam  | 2026-07-07
9  | NULL              | Emeka Nwosu  | Fabrikam  | 2026-08-21
(9 rows)
```

Three different notions of "duplicate" live in that data, which is the point:

```text
by email alone          ada x3 (one with a different name), chen x3
by (email, name)        ada x2, chen x3
by (email, name, company) ada x2, chen x3
NULL emails             two rows, and whether they are duplicates is the trap
```

## The standard answer

```sql
SELECT email, COUNT(*) AS copies
FROM contacts
GROUP BY email
HAVING COUNT(*) > 1
ORDER BY copies DESC, email;
```

```output
email            | copies
-----------------+-------
ada@example.com  | 3
chen@example.com | 3
NULL             | 2
(3 rows)
```

`GROUP BY` the columns that define sameness, `HAVING` to keep only the groups
with more than one member. That is the answer, and it is worth being able to
write without thinking.

Note what came back: `NULL` is reported as a duplicate group of two.
**`GROUP BY` treats all `NULL`s as one group**, even though `NULL = NULL` is
unknown everywhere else in SQL. That inconsistency is deliberate in the
standard and catches people constantly.

If `NULL` means "no email" rather than "the same unknown email", exclude it:

```sql
SELECT email, COUNT(*) AS copies
FROM contacts
WHERE email IS NOT NULL
GROUP BY email
HAVING COUNT(*) > 1
ORDER BY copies DESC, email;
```

```output
email            | copies
-----------------+-------
ada@example.com  | 3
chen@example.com | 3
(2 rows)
```

Which is right depends on the data, and an interviewer asking "what about
nulls?" wants to hear you say that rather than pick one.

## The follow-up: show me the rows

`GROUP BY` collapsed the rows, so the ids are gone. The usual next question
is "which rows exactly?" — and a window function answers it without a second
pass.

```sql
SELECT id, email, name, added
FROM (
    SELECT id, email, name, added,
           COUNT(*) OVER (PARTITION BY email) AS copies
    FROM contacts
    WHERE email IS NOT NULL
)
WHERE copies > 1
ORDER BY email, added;
```

```output
id | email            | name      | added
---+------------------+-----------+-----------
1  | ada@example.com  | Ada Okoye | 2026-01-05
2  | ada@example.com  | Ada Okoye | 2026-03-11
3  | ada@example.com  | A. Okoye  | 2026-04-02
5  | chen@example.com | Chen Yu   | 2026-05-14
6  | chen@example.com | Chen Yu   | 2026-06-01
7  | chen@example.com | Chen Yu   | 2026-06-09
(6 rows)
```

Every offending row, with its id, in one query. `COUNT(*) OVER (PARTITION
BY …)` computes the group size **without collapsing** — the whole reason
window functions exist, applied to the most common reporting need there is.

The pre-window way, for comparison:

```sql
SELECT c.id, c.email, c.name, c.added
FROM contacts AS c
JOIN (
    SELECT email FROM contacts
    WHERE email IS NOT NULL
    GROUP BY email HAVING COUNT(*) > 1
) AS d ON d.email = c.email
ORDER BY c.email, c.added;
```

```output
id | email            | name      | added
---+------------------+-----------+-----------
1  | ada@example.com  | Ada Okoye | 2026-01-05
2  | ada@example.com  | Ada Okoye | 2026-03-11
3  | ada@example.com  | A. Okoye  | 2026-04-02
5  | chen@example.com | Chen Yu   | 2026-05-14
6  | chen@example.com | Chen Yu   | 2026-06-01
7  | chen@example.com | Chen Yu   | 2026-06-09
(6 rows)
```

Same answer, two passes over the table. Both are acceptable; the window form
is one scan and reads better.

## Duplicates on several columns

```sql
SELECT email, name, company, COUNT(*) AS copies
FROM contacts
GROUP BY email, name, company
HAVING COUNT(*) > 1
ORDER BY copies DESC, email;
```

```output
email            | name      | company   | copies
-----------------+-----------+-----------+-------
chen@example.com | Chen Yu   | Northwind | 3
ada@example.com  | Ada Okoye | Northwind | 2
(2 rows)
```

Ada now shows 2 rather than 3, because row 3 has a different name and
company. A duplicate is a **tuple**, so widening the key narrows the result —
and choosing the key is the design decision the query is expressing.

```text
email only              3 Adas — same mailbox, so arguably one person
email + name            2 Adas — "A. Okoye" is treated as someone else
email + name + company  2 Adas — same again, company adds nothing here
```

None of these is the correct answer in the abstract. The interview answer is
to ask which columns define identity before writing the `GROUP BY`.

## COUNT(*) versus COUNT(column)

```sql
SELECT company,
       COUNT(*)     AS rows_in_group,
       COUNT(email) AS rows_with_an_email
FROM contacts
GROUP BY company
ORDER BY company;
```

```output
company   | rows_in_group | rows_with_an_email
----------+---------------+-------------------
Contoso   | 2             | 2
Fabrikam  | 2             | 0
Northwind | 5             | 5
(3 rows)
```

Fabrikam has two rows and zero emails. A duplicate check written as
`HAVING COUNT(email) > 1` would skip it entirely, because `COUNT(column)`
ignores `NULL`s.

**Use `COUNT(*)` to count rows.** `COUNT(column)` answers a different
question — how many rows have a value — and it is only ever what you want
deliberately.

## A total, for the summary line

```sql
SELECT COUNT(*)                         AS total_rows,
       COUNT(DISTINCT email)            AS distinct_emails,
       COUNT(*) - COUNT(DISTINCT email) AS surplus_rows
FROM contacts
WHERE email IS NOT NULL;
```

```output
total_rows | distinct_emails | surplus_rows
-----------+-----------------+-------------
7          | 3               | 4
(1 row)
```

Seven rows holding three distinct emails, so four rows are surplus. That
subtraction is the number to quote when somebody asks "how bad is it?" — and
it is the number of rows the [delete-duplicates](/sql/delete-duplicates/) page
removes.

## Why it works

`GROUP BY` partitions rows by a value and `HAVING` filters those partitions,
so "find duplicates" is a direct translation: partition by whatever means
*the same*, keep the partitions with more than one member. There is no trick
in it, which is why the interesting part of the question is never the SQL.

The interesting part is that **"the same" is not a property of rows, it is a
choice**. A table has no opinion about whether `ada@example.com / Ada Okoye /
Northwind` and `ada@example.com / A. Okoye / Contoso` are one person. The
`GROUP BY` list is where you state the opinion, and every different list
produces a different, internally consistent answer.

The `NULL` behaviour is the one genuine inconsistency to carry around.
`GROUP BY` and `DISTINCT` treat nulls as equal to each other; `=`, `UNIQUE`
and `JOIN` do not. So a duplicate check can report a pair that a `UNIQUE`
constraint would happily accept — the two mechanisms disagree about the same
data, and knowing which one your question means is the difference between a
correct answer and a plausible one.

## Common mistakes

**`HAVING COUNT(column) > 1`.** Misses groups where the column is `NULL`.

**Assuming `GROUP BY` ignores nulls.** It groups them together, unlike
`UNIQUE`.

**Expecting `GROUP BY` to return the ids.** It collapses the rows; use a
window function.

**`SELECT DISTINCT` to "find" duplicates.** It hides them rather than
reporting them.

**Grouping by too few columns.** Reports rows as duplicates that differ in a
column you forgot.

**Grouping by too many.** Including a timestamp guarantees nothing is ever a
duplicate.

## Practice

<details><summary>Report every duplicate group with its id list, keep-row and the ids that would be deleted.</summary>

```sql
WITH marked AS (
    SELECT id, email, name, added,
           COUNT(*)     OVER (PARTITION BY email, name) AS copies,
           ROW_NUMBER() OVER (PARTITION BY email, name ORDER BY added, id) AS rn
    FROM contacts
    WHERE email IS NOT NULL
)
SELECT email,
       name,
       copies,
       MIN(CASE WHEN rn = 1 THEN id END)        AS keep_id,
       GROUP_CONCAT(CASE WHEN rn > 1 THEN id END, ', ') AS delete_ids
FROM marked
WHERE copies > 1
GROUP BY email, name, copies
ORDER BY copies DESC, email;
```

```output
email            | name      | copies | keep_id | delete_ids
-----------------+-----------+--------+---------+-----------
chen@example.com | Chen Yu   | 3      | 5       | 6, 7
ada@example.com  | Ada Okoye | 2      | 1       | 2
(2 rows)
```

Two groups, and for each one the row to keep and the rows to remove. Three
pieces combine to produce it:

```text
COUNT(*) OVER    how big the group is, without collapsing it
ROW_NUMBER OVER  a deterministic order within the group
ORDER BY added, id   the tie-break that makes "first" mean something
```

That `ORDER BY added, id` matters more than it looks. `added` alone is not
unique in general, so without `id` as a tie-break two rows could both be
numbered 1 on different runs — and a delete built on it would remove a
different row each time. **Any "keep the first" rule needs a total order, not
just a sensible one.**

The `keep_id` column uses `MIN(CASE …)` rather than `MIN(id)` on purpose: the
row to keep is the one `ROW_NUMBER` chose, which is not necessarily the lowest
id. Here Chen's earliest row happens to be id 5, but change the `added` dates
and it would not be.

This result is exactly the input the next page acts on.

</details>
