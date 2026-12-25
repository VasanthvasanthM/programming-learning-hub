---
title: Delete duplicates, keeping one
description: Removing duplicate rows while keeping exactly one, why MIN(id) is not always the row you want, and how to make the delete safe to re-run.
kind: lesson
track: sql
block: J · Interview queries
order: 61
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Delete rows whose id is not the one chosen per group — either MIN(id) from a GROUP BY, or rowid where ROW_NUMBER over the duplicate key is greater than 1. Always preview with the matching SELECT first.
faq:
  - question: Is deleting by MIN(id) correct?
    answer: It is correct and arbitrary. It keeps the lowest id, which is usually the oldest row but not necessarily the one with the best data. Say which row you mean to keep.
  - question: Why does my DELETE with a subquery on the same table fail?
    answer: MySQL refuses to read the table being deleted from in a subquery. Wrap the subquery in another SELECT to force materialisation, or use a join.
  - question: How do I keep the most recent row instead of the first?
    answer: Order the ROW_NUMBER window by the timestamp descending, with the id as a tie-break, then delete everything with a row number above 1.
  - question: Should I just add a UNIQUE constraint afterwards?
    answer: Yes. Deduplicating without adding the constraint means doing it again in six months. The delete is the repair; the constraint is the fix.
---

The follow-up to [find duplicates](/sql/find-duplicates/). The query is short;
the decision it encodes is not.

```sql setup
CREATE TABLE contacts (
    id      INTEGER PRIMARY KEY,
    email   TEXT    NOT NULL,
    name    TEXT    NOT NULL,
    phone   TEXT,
    added   TEXT    NOT NULL
) STRICT;

INSERT INTO contacts (id, email, name, phone, added) VALUES
    (1, 'ada@example.com',   'Ada Okoye',  NULL,         '2026-01-05'),
    (2, 'ada@example.com',   'Ada Okoye',  '+44 7700',   '2026-03-11'),
    (3, 'bruno@example.com', 'Bruno Sato', '+81 90',     '2026-02-20'),
    (4, 'chen@example.com',  'Chen Yu',    NULL,         '2026-05-14'),
    (5, 'chen@example.com',  'Chen Yu',    '+86 138',    '2026-06-01'),
    (6, 'chen@example.com',  'Chen Yu',    NULL,         '2026-06-09');
```

```sql
SELECT id, email, name, phone, added FROM contacts ORDER BY id;
```

```output
id | email             | name       | phone    | added
---+-------------------+------------+----------+-----------
1  | ada@example.com   | Ada Okoye  | NULL     | 2026-01-05
2  | ada@example.com   | Ada Okoye  | +44 7700 | 2026-03-11
3  | bruno@example.com | Bruno Sato | +81 90   | 2026-02-20
4  | chen@example.com  | Chen Yu    | NULL     | 2026-05-14
5  | chen@example.com  | Chen Yu    | +86 138  | 2026-06-01
6  | chen@example.com  | Chen Yu    | NULL     | 2026-06-09
(6 rows)
```

Six rows, three distinct emails, so three rows must go. **Which three is the
interesting question** — note that the row with the phone number is not the
lowest id in either duplicate group.

:::syntax
```sql
DELETE FROM users
WHERE id NOT IN (
    SELECT MIN(id) FROM users GROUP BY email
);
```
:::

:::warning
**Preview before you delete.** Run it as a `SELECT` first, and wrap the delete in
a transaction — there is no undo outside one.
:::

| Step | Why |
| --- | --- |
| 1. `SELECT` the rows you would delete | There is no undo |
| 2. Choose the keeper deliberately | `MIN(id)` is the oldest — often not the one you want |
| 3. Delete inside a transaction | So a surprise can be rolled back |
| 4. Add a `UNIQUE` constraint | Or the duplicates come straight back |

## Always preview first

```sql
SELECT id, email, added
FROM (
    SELECT id, email, added,
           ROW_NUMBER() OVER (PARTITION BY email ORDER BY added, id) AS rn
    FROM contacts
)
WHERE rn > 1
ORDER BY email, id;
```

```output
id | email            | added
---+------------------+-----------
2  | ada@example.com  | 2026-03-11
5  | chen@example.com | 2026-06-01
6  | chen@example.com | 2026-06-09
(3 rows)
```

Three rows named before anything is deleted. Turning that into the delete is
mechanical, and the `WHERE` must stay identical — that is the habit the
[UPDATE](/sql/update/) and [DELETE](/sql/delete/) pages both argue for, and it
matters most here because the mistake is unrecoverable.

## Solution 1: keep the lowest id

```sql
DELETE FROM contacts
WHERE id NOT IN (SELECT MIN(id) FROM contacts GROUP BY email);

SELECT id, email, name, phone, added FROM contacts ORDER BY id;
```

```output
id | email             | name       | phone  | added
---+-------------------+------------+--------+-----------
1  | ada@example.com   | Ada Okoye  | NULL   | 2026-01-05
3  | bruno@example.com | Bruno Sato | +81 90 | 2026-02-20
4  | chen@example.com  | Chen Yu    | NULL   | 2026-05-14
(3 rows)
```

Three rows left, one per email. The shortest correct answer, and the one to
give first.

Two things to say about it unprompted:

**It keeps the lowest id, which is a choice.** Ada's surviving row has no
phone number, and the row that did have one was deleted. If "keep the most
complete record" was the requirement, this query is wrong while being
perfectly valid SQL.

**`NOT IN` is dangerous with nulls.** `MIN(id)` on a primary key can never be
null, so it is safe here. Group by a nullable column and a single `NULL` in
the subquery makes `NOT IN` return no rows at all — see
[EXISTS vs IN](/sql/exists-vs-in/).

## Solution 2: keep the row you actually want

```sql
DELETE FROM contacts
WHERE id IN (
    SELECT id FROM (
        SELECT id,
               ROW_NUMBER() OVER (
                   PARTITION BY email
                   ORDER BY (phone IS NULL), added DESC, id DESC
               ) AS rn
        FROM contacts
    )
    WHERE rn > 1
);

SELECT id, email, name, phone, added FROM contacts ORDER BY id;
```

```output
id | email             | name       | phone    | added
---+-------------------+------------+----------+-----------
2  | ada@example.com   | Ada Okoye  | +44 7700 | 2026-03-11
3  | bruno@example.com | Bruno Sato | +81 90   | 2026-02-20
5  | chen@example.com  | Chen Yu    | +86 138  | 2026-06-01
(3 rows)
```

Now both survivors have phone numbers. The window's `ORDER BY` **is** the
keep-rule, written out:

```text
(phone IS NULL)   false sorts before true, so rows WITH a phone come first
added DESC        among those, the most recent
id DESC           a total order, so the result is deterministic
```

That first line is the trick worth remembering. `ORDER BY (phone IS NULL)`
sorts `0` before `1`, which puts non-null rows first — a portable way to say
"nulls last" without `NULLS LAST`, which SQLite supports but MySQL does not.

**This is the answer that shows you understood the question.** `MIN(id)` keeps
*a* row; this keeps *the* row.

## The tie-break is not optional

```sql
SELECT id, email, added,
       ROW_NUMBER() OVER (PARTITION BY email ORDER BY added) AS unstable,
       ROW_NUMBER() OVER (PARTITION BY email ORDER BY added, id) AS stable
FROM contacts
ORDER BY email, id;
```

```output
id | email             | added      | unstable | stable
---+-------------------+------------+----------+-------
1  | ada@example.com   | 2026-01-05 | 1        | 1
2  | ada@example.com   | 2026-03-11 | 2        | 2
3  | bruno@example.com | 2026-02-20 | 1        | 1
4  | chen@example.com  | 2026-05-14 | 1        | 1
5  | chen@example.com  | 2026-06-01 | 2        | 2
6  | chen@example.com  | 2026-06-09 | 3        | 3
(6 rows)
```

Both columns agree here because `added` happens to be unique within each
group. Where it is not — two rows imported in the same batch with the same
timestamp — `unstable` can number them either way on different runs, and a
delete built on it removes a different row each time.

**Any "keep the first" rule needs a total order.** Adding the primary key as
the last `ORDER BY` term costs nothing and guarantees it.

## Making it re-runnable

```sql
DELETE FROM contacts
WHERE id NOT IN (SELECT MIN(id) FROM contacts GROUP BY email);

SELECT changes() AS deleted_first_run;

DELETE FROM contacts
WHERE id NOT IN (SELECT MIN(id) FROM contacts GROUP BY email);

SELECT changes() AS deleted_second_run,
       (SELECT COUNT(*) FROM contacts) AS rows_left;
```

```output
deleted_first_run
-----------------
3
(1 row)

deleted_second_run | rows_left
-------------------+----------
0                  | 3
(1 row)
```

The second run deletes nothing. The statement is **idempotent** — it describes
a target state rather than an action — which is what makes it safe in a
migration that might be retried.

## Then add the constraint

Deduplicating without preventing recurrence means doing it again later.

```sql
DELETE FROM contacts
WHERE id NOT IN (SELECT MIN(id) FROM contacts GROUP BY email);

CREATE UNIQUE INDEX idx_contacts_email ON contacts(email);

INSERT INTO contacts (id, email, name, added)
VALUES (99, 'ada@example.com', 'Ada Again', '2026-09-01');

SELECT COUNT(*) AS rows_after_attempt FROM contacts;
```

```output
Error: UNIQUE constraint failed: contacts.email

rows_after_attempt
------------------
3
(1 row)
```

The duplicate cannot come back. Note the order: the index creation would have
**failed** if run before the delete, which is a useful property — it means the
migration cannot half-succeed.

## Dialect notes

```text
SQLite, PostgreSQL   DELETE ... WHERE id IN (SELECT ... FROM the_table ...)
                     works directly.

MySQL                refuses to read the table it is deleting from in a
                     subquery: "You can't specify target table ... for update".
                     Wrap one level deeper to force a temp table:
                       DELETE FROM t WHERE id IN (SELECT id FROM (SELECT ...) AS x)

PostgreSQL           also has ctid for tables with no primary key:
                       DELETE FROM t WHERE ctid NOT IN (SELECT MIN(ctid) ...)

SQLite               has rowid for the same purpose.
```

A table with no unique column at all is the hard case, and `rowid`/`ctid` is
the answer — every row has one even when the data gives you nothing to
distinguish them by.

## Why it works

A duplicate-delete is a **keep rule** plus a complement. You choose one row
per group to survive, and delete everything that is not it — so the only real
content of the query is how "one row per group" gets decided.

`MIN(id)` decides it by picking the smallest value of an arbitrary column,
which works because a primary key is unique and non-null, and is arbitrary
because id order has no necessary relationship to data quality.
`ROW_NUMBER` decides it by sorting each group and taking the first, which is
strictly more expressive: any rule you can write as an `ORDER BY` becomes the
keep rule, including "prefer rows with a phone number".

The requirement for a **total order** falls out of what `ROW_NUMBER` is. It
assigns distinct positions, so when two rows compare equal on every `ORDER BY`
term, which gets position 1 is unspecified — not random, but not promised
either, and free to differ between runs, engines and plans. A delete whose
outcome is unspecified is not a delete you want in a migration.

And idempotency comes from writing the condition against the *current* state
rather than a remembered one. `id NOT IN (SELECT MIN(id) …)` is true of no row
once the duplicates are gone, so running it twice is harmless. That is a
general property worth noticing: a statement that describes the state you want
can be re-run; one that describes a change cannot.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Deleting without a preview | No undo outside a transaction | `SELECT` first, then `BEGIN` |
| `MIN(id)` when the newest or most complete row was wanted | Valid SQL, wrong row | Choose the keeper with `ROW_NUMBER` |
| `ROW_NUMBER` with a non-unique `ORDER BY` | Non-deterministic, so the delete is too | Add a unique tie-break |
| `NOT IN` over a nullable column | One null and nothing matches | `NOT EXISTS`, or exclude nulls |
| Deduplicating without adding a `UNIQUE` constraint | The duplicates come back | Add it in the same migration |
| A direct subquery on MySQL | It refuses to read the table it is deleting from | The extra wrapping level |

## Practice

<details><summary>Deduplicate on a composite key, keeping the most recent row, and prove the result is both correct and re-runnable.</summary>

```sql setup
CREATE TABLE readings (
    id          INTEGER PRIMARY KEY,
    sensor_id   INTEGER NOT NULL,
    taken_on    TEXT    NOT NULL,
    celsius     REAL    NOT NULL,
    recorded_at TEXT    NOT NULL
) STRICT;

-- One reading per sensor per day is intended. The importer ran three times.
INSERT INTO readings (id, sensor_id, taken_on, celsius, recorded_at) VALUES
    (1, 1, '2026-03-01', 14.2, '2026-03-01T06:00:00Z'),
    (2, 1, '2026-03-01', 14.5, '2026-03-01T18:00:00Z'),
    (3, 1, '2026-03-02', 15.1, '2026-03-02T06:00:00Z'),
    (4, 2, '2026-03-01', 21.0, '2026-03-01T06:00:00Z'),
    (5, 2, '2026-03-01', 21.3, '2026-03-01T12:00:00Z'),
    (6, 2, '2026-03-01', 21.4, '2026-03-01T18:00:00Z'),
    (7, 2, '2026-03-02', 22.0, '2026-03-02T06:00:00Z');
```

The preview, which is also the specification:

```sql
SELECT id, sensor_id, taken_on, celsius, recorded_at,
       ROW_NUMBER() OVER (
           PARTITION BY sensor_id, taken_on
           ORDER BY recorded_at DESC, id DESC
       ) AS rn
FROM readings
ORDER BY sensor_id, taken_on, rn;
```

```output
id | sensor_id | taken_on   | celsius | recorded_at          | rn
---+-----------+------------+---------+----------------------+---
2  | 1         | 2026-03-01 | 14.5    | 2026-03-01T18:00:00Z | 1
1  | 1         | 2026-03-01 | 14.2    | 2026-03-01T06:00:00Z | 2
3  | 1         | 2026-03-02 | 15.1    | 2026-03-02T06:00:00Z | 1
6  | 2         | 2026-03-01 | 21.4    | 2026-03-01T18:00:00Z | 1
5  | 2         | 2026-03-01 | 21.3    | 2026-03-01T12:00:00Z | 2
4  | 2         | 2026-03-01 | 21.0    | 2026-03-01T06:00:00Z | 3
7  | 2         | 2026-03-02 | 22.0    | 2026-03-02T06:00:00Z | 1
(7 rows)
```

Rows with `rn > 1` are the ones to remove — three of them, and note they are
the *earlier* recordings, not the lowest ids within each group.

```sql
DELETE FROM readings
WHERE id IN (
    SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER (
                   PARTITION BY sensor_id, taken_on
                   ORDER BY recorded_at DESC, id DESC
               ) AS rn
        FROM readings
    )
    WHERE rn > 1
);

SELECT changes() AS deleted;
SELECT id, sensor_id, taken_on, celsius FROM readings ORDER BY sensor_id, taken_on;

CREATE UNIQUE INDEX idx_readings_sensor_day ON readings(sensor_id, taken_on);

-- Re-running changes nothing, and the constraint now prevents recurrence.
DELETE FROM readings
WHERE id IN (
    SELECT id FROM (
        SELECT id, ROW_NUMBER() OVER (
                   PARTITION BY sensor_id, taken_on
                   ORDER BY recorded_at DESC, id DESC
               ) AS rn
        FROM readings
    )
    WHERE rn > 1
);

SELECT changes() AS deleted_on_rerun;
```

```output
deleted
-------
3
(1 row)

id | sensor_id | taken_on   | celsius
---+-----------+------------+--------
2  | 1         | 2026-03-01 | 14.5
3  | 1         | 2026-03-02 | 15.1
6  | 2         | 2026-03-01 | 21.4
7  | 2         | 2026-03-02 | 22.0
(4 rows)

deleted_on_rerun
----------------
0
(1 row)
```

Three deleted, four kept, zero on the re-run. The survivors are 14.5, 15.1,
21.4 and 22.0 — the last recording for each sensor-day, which is what "keep
the most recent" means.

Three things make this production-safe rather than merely correct:

```text
PARTITION BY sensor_id, taken_on   the composite key that defines a duplicate
ORDER BY recorded_at DESC, id DESC a total order, so the survivor is determined
UNIQUE INDEX afterwards            the repair becomes a fix
```

The extra `SELECT id FROM (…)` wrapper is not needed in SQLite and is there
anyway, because it is required in MySQL and costs nothing. Writing the
portable form by default is cheaper than discovering the restriction during a
migration window.

</details>

:::keypoints
- Preview as a `SELECT`, delete inside a transaction. Always both.
- `MIN(id)` keeps the oldest row — decide whether that is the row you want.
- `ROW_NUMBER` lets you choose the keeper by any rule, with a unique tie-break.
- Finish the job with a `UNIQUE` constraint, or you will do this again.
- MySQL needs the subquery wrapped a level deeper.
:::
