---
title: Data types — picking the right column
description: Integers, decimals and why money is never a float, text versus varchar, how dates are really stored, booleans, JSON columns, and SQLite's unusual type system.
kind: lesson
track: sql
block: H · Schema and keys
order: 47
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Pick the narrowest type that can represent every value you need. Use integers for counts, DECIMAL or integer minor units for money, a real date type for dates, and never a float for anything you add up.
faq:
  - question: Why should money not be a float?
    answer: Binary floating point cannot represent 0.1 exactly, so sums drift. Use DECIMAL/NUMERIC, or store an integer number of cents.
  - question: VARCHAR(255) or TEXT?
    answer: On PostgreSQL and SQLite there is no performance difference, so use TEXT and a CHECK if you need a limit. On MySQL the length affects index size, so it matters more.
  - question: How should I store dates?
    answer: In a real date or timestamp type where your database has one. SQLite has none, so use ISO-8601 text, which sorts and compares correctly.
  - question: Is SQLite really typeless?
    answer: Almost. Column types are affinities rather than constraints, so a TEXT value can land in an INTEGER column. STRICT tables, added in 3.37, enforce types properly.
---

The type is a promise about what can be stored and how it compares, sorts and
arithmetics. Getting it wrong is cheap on day one and expensive at every
point after.

| Storing | Use | Never |
| --- | --- | --- |
| Money | `INTEGER` of the smallest unit, or `DECIMAL` | A float |
| A date | `DATE`, or ISO `YYYY-MM-DD` text | Local-format text |
| A timestamp | `TIMESTAMP WITH TIME ZONE` | A zone-less timestamp |
| Text | `TEXT`, or `VARCHAR(n)` with a chosen `n` | `VARCHAR(255)` by habit |
| A flag | `BOOLEAN`, else `INTEGER` + `CHECK (c IN (0,1))` | A bare integer |
| Structured, queryable data | Real columns | JSON |

:::warning
SQLite's type affinity accepts almost anything in any column. Declare new tables
`STRICT` so it enforces the types you wrote.
:::

## Money is the one that bites

```sql standalone
CREATE TABLE line_items (
    id    INTEGER PRIMARY KEY,
    qty   INTEGER NOT NULL,
    price REAL    NOT NULL
);

INSERT INTO line_items (id, qty, price) VALUES
    (1, 3, 1.15),
    (2, 7, 0.10),
    (3, 1, 19.99);

SELECT id, qty, price,
       qty * price                          AS line_total,
       qty * price = ROUND(qty * price, 2)  AS is_exact
FROM line_items ORDER BY id;
```

```output
id | qty | price | line_total         | is_exact
---+-----+-------+--------------------+---------
1  | 3   | 1.15  | 3.4499999999999997 | 0
2  | 7   | 0.1   | 0.7000000000000001 | 0
3  | 1   | 19.99 | 19.99              | 1
(3 rows)
```

Three ordinary line items. Two of the three totals are wrong — not displayed
oddly, **wrong**: three items at £1.15 is 3.4499999999999997, and seven at
10p is 0.7000000000000001.

`0.1` and `1.15` have no exact binary representation, the same way `1/3` has
no exact decimal one. The stored value is very close and not equal, and
multiplication makes the gap visible.

### Why a total can still look right

You might expect to catch this in a report total. Sometimes you will not:

```sql standalone
CREATE TABLE stored (amount REAL NOT NULL);
INSERT INTO stored (amount) VALUES (0.1), (0.2), (0.3), (0.1), (0.2), (0.1);

SELECT SUM(amount) AS total, SUM(amount) = 1.0 AS looks_right FROM stored;
```

```output
total | looks_right
------+------------
1.0   | 1
(1 row)
```

Exactly 1.0, from six values none of which is exactly representable. SQLite's
`SUM` uses compensated (Kahan-Babuška) summation, which tracks the rounding
error it is accruing and folds it back in — so the **addition** of inexact
values comes out clean.

That compensation only repairs the addition, though. It cannot repair
summands that arrived already wrong:

```sql standalone
CREATE TABLE line_items (id INTEGER PRIMARY KEY, qty INTEGER, price REAL);
INSERT INTO line_items (id, qty, price) VALUES (1, 3, 1.15), (2, 7, 0.10);

SELECT SUM(qty * price)        AS computed_total,
       SUM(qty * price) = 4.15 AS looks_right
FROM line_items;
```

```output
computed_total     | looks_right
-------------------+------------
4.1499999999999995 | 0
(1 row)
```

The same £4.15, now wrong, because each `qty * price` was wrong before `SUM`
ever saw it.

So the behaviour you get depends on where the arithmetic happened, which is
the worst possible property for a bug to have. A column of stored amounts
totals cleanly; the moment a quantity multiplies a price, the error is in the
data and no amount of careful summing removes it.

### Converting too late

The usual rescue is to convert to cents at the end. It has its own failure:

```sql standalone
SELECT 1.15 * 100                        AS cents_as_float,
       CAST(1.15 * 100 AS INTEGER)       AS by_cast,
       CAST(ROUND(1.15 * 100) AS INTEGER) AS by_round;
```

```output
cents_as_float     | by_cast | by_round
-------------------+---------+---------
114.99999999999999 | 114     | 115
(1 row)
```

`1.15 * 100` is 114.99999999999999, and `CAST` **truncates** rather than
rounds — so £1.15 becomes 114 cents. A penny vanishes, silently, on a value
that was never ambiguous.

`ROUND` first and you get 115. But needing that fix is the signal: the type
was wrong further upstream, and you are patching a representation problem at
the point of display.

### Store minor units

```sql standalone
CREATE TABLE line_items (
    id          INTEGER PRIMARY KEY,
    qty         INTEGER NOT NULL,
    price_cents INTEGER NOT NULL
);

INSERT INTO line_items (id, qty, price_cents) VALUES
    (1, 3, 115),
    (2, 7,  10),
    (3, 1, 1999);

SELECT id, qty, price_cents,
       qty * price_cents                  AS total_cents,
       qty * price_cents / 100.0          AS displayed,
       SUM(qty * price_cents) OVER ()     AS order_total_cents
FROM line_items ORDER BY id;
```

```output
id | qty | price_cents | total_cents | displayed | order_total_cents
---+-----+-------------+-------------+-----------+------------------
1  | 3   | 115         | 345         | 3.45      | 2414
2  | 7   | 10          | 70          | 0.7       | 2414
3  | 1   | 1999        | 1999        | 19.99     | 2414
(3 rows)
```

Every value exact, every comparison reliable, and no rounding decision
anywhere except the final division for display.

The other fix is a true decimal type — `DECIMAL(12, 2)` or `NUMERIC(12, 2)` —
which PostgreSQL, MySQL, SQL Server and Oracle all have and store as decimal
digits rather than binary fractions. SQLite has none, which is why this page
demonstrates the integer approach.

```text
money in              because
--------------------  ---------------------------------------------
DECIMAL(12, 2)        exact decimal arithmetic; the default choice
INTEGER (minor units) exact, fast, and portable to SQLite
REAL / FLOAT / DOUBLE never. Row arithmetic drifts and equality fails.
```

The rule generalises: **floats are for measurements, not for amounts**. A
sensor reading, a ratio or a coordinate is fine; anything you add up, compare
for equality, group by, or owe somebody is not.

## Integers

```sql standalone
CREATE TABLE sizes (id INTEGER PRIMARY KEY, n INTEGER NOT NULL);

INSERT INTO sizes (id, n) VALUES
    (1, 9223372036854775807),
    (2, -9223372036854775808);

SELECT id, n FROM sizes ORDER BY id;
```

```output
id | n
---+---------------------
1  | 9223372036854775807
2  | -9223372036854775808
(2 rows)
```

Those are the limits of a 64-bit signed integer, which is what SQLite always
uses. Elsewhere you choose:

```text
type        bytes   signed range                     use for
SMALLINT      2     ±32 thousand                     small enums, counts
INTEGER       4     ±2.1 billion                     the default
BIGINT        8     ±9.2 quintillion                 ids on large tables
```

The one that matters in practice is `INTEGER` for a primary key on a table
that grows. 2.1 billion sounds enormous until a high-volume table of events
reaches it, and changing the type later means rewriting the table and every
foreign key pointing at it. Use `BIGINT` for ids you expect to generate in
volume.

## Text

```sql standalone
CREATE TABLE names (
    id    INTEGER PRIMARY KEY,
    short TEXT NOT NULL CHECK (length(short) <= 10),
    long  TEXT NOT NULL
);

INSERT INTO names (id, short, long) VALUES (1, 'fits', 'any length at all');

INSERT INTO names (id, short, long) VALUES (2, 'far too long to fit', 'x');

SELECT id, short, long FROM names;
```

```output
Error: CHECK constraint failed: length(short) <= 10

id | short | long
---+-------+------------------
1  | fits  | any length at all
(1 row)
```

`TEXT` with a `CHECK` is the portable way to express a length limit, and it
fails loudly. `VARCHAR(n)` does the same thing where you have it — the
question is only whether the limit buys you anything.

```text
PostgreSQL   TEXT and VARCHAR(n) are the same type internally. Use TEXT.
SQLite       Length in a type name is ignored entirely.
MySQL        VARCHAR length affects index size and row format. It matters.
SQL Server   NVARCHAR(MAX) vs NVARCHAR(n) changes storage and indexability.
```

The familiar `VARCHAR(255)` is a historical artefact — 255 was the largest
length storable in one byte in old MySQL. It is not a meaningful limit for
anything, and a limit you did not choose deliberately is a bug waiting for an
unusually long email address.

## Dates and times

```sql standalone
CREATE TABLE events (
    id       INTEGER PRIMARY KEY,
    happened TEXT NOT NULL
);

INSERT INTO events (id, happened) VALUES
    (1, '2026-03-09'),
    (2, '2026-11-21'),
    (3, '2026-01-05');

SELECT id, happened FROM events ORDER BY happened;
```

```output
id | happened
---+-----------
3  | 2026-01-05
1  | 2026-03-09
2  | 2026-11-21
(3 rows)
```

ISO-8601 text sorts chronologically because the fields run from most
significant to least, so a lexicographic sort is a chronological sort. That
property is the entire reason the format is usable as a storage type.

```sql standalone
CREATE TABLE events (id INTEGER PRIMARY KEY, happened TEXT NOT NULL);

INSERT INTO events (id, happened) VALUES
    (1, '09/03/2026'),
    (2, '21/11/2026'),
    (3, '05/01/2026');

SELECT id, happened FROM events ORDER BY happened;
```

```output
id | happened
---+-----------
3  | 05/01/2026
1  | 09/03/2026
2  | 21/11/2026
(3 rows)
```

The same three dates in a local format sort by day-of-month. They are also
ambiguous: the row sorted first above is either the 5th of January or the 1st
of May, and nothing in the data says which. That is why a display format
should never be a storage format.

Where your database has real date types, use them:

```text
DATE                     a calendar day, no time, no zone
TIME                     a clock time
TIMESTAMP                date and time, no zone — ambiguous, avoid
TIMESTAMPTZ              date and time, stored as UTC   <- use this
INTERVAL                 a duration (PostgreSQL)
```

`TIMESTAMPTZ` over `TIMESTAMP` is the important one. A timestamp without a
zone is a number whose meaning depends on who reads it, and the bug surfaces
when a server moves region or the clocks change.

SQLite has none of these, so the convention is ISO-8601 text with an explicit
offset — `2026-03-09T14:30:00Z` — and the built-in date functions understand
it:

```sql standalone
SELECT date('2026-03-09T14:30:00Z')                   AS day,
       strftime('%Y-%W', '2026-03-09T14:30:00Z')      AS year_week,
       julianday('2026-03-09') - julianday('2026-01-01') AS days_into_year;
```

```output
day        | year_week | days_into_year
-----------+-----------+---------------
2026-03-09 | 2026-10   | 67.0
(1 row)
```

## Booleans

```sql standalone
CREATE TABLE flags (
    id        INTEGER PRIMARY KEY,
    is_active INTEGER NOT NULL CHECK (is_active IN (0, 1))
);

INSERT INTO flags (id, is_active) VALUES (1, 1), (2, 0);

INSERT INTO flags (id, is_active) VALUES (3, 7);

SELECT id, is_active, CASE is_active WHEN 1 THEN 'yes' ELSE 'no' END AS readable
FROM flags ORDER BY id;
```

```output
Error: CHECK constraint failed: is_active IN (0, 1)

id | is_active | readable
---+-----------+---------
1  | 1         | yes
2  | 0         | no
(2 rows)
```

PostgreSQL has a real `BOOLEAN`. MySQL's `BOOLEAN` is an alias for
`TINYINT(1)`. SQLite has none, so `INTEGER` with a `CHECK` is the honest
version — without the `CHECK`, `is_active = 7` is storable and every
`WHERE is_active = 1` query silently excludes it.

## JSON

```sql standalone
CREATE TABLE documents (
    id      INTEGER PRIMARY KEY,
    payload TEXT NOT NULL CHECK (json_valid(payload))
);

INSERT INTO documents (id, payload) VALUES
    (1, '{"name": "Ada", "tags": ["sql", "indexes"], "score": 91}'),
    (2, '{"name": "Bruno", "tags": ["css"], "score": 74}');

SELECT id,
       json_extract(payload, '$.name')     AS name,
       json_extract(payload, '$.score')    AS score,
       json_array_length(json_extract(payload, '$.tags')) AS tag_count
FROM documents
ORDER BY score DESC;
```

```output
id | name  | score | tag_count
---+-------+-------+----------
1  | Ada   | 91    | 2
2  | Bruno | 74    | 1
(2 rows)
```

```sql standalone
CREATE TABLE documents (
    id      INTEGER PRIMARY KEY,
    payload TEXT NOT NULL CHECK (json_valid(payload))
);

INSERT INTO documents (id, payload) VALUES (1, '{not json at all');
```

```output
Error: CHECK constraint failed: json_valid(payload)
```

A JSON column is the right answer for genuinely variable structure —
third-party webhook payloads, user-defined fields, event metadata. It is the
wrong answer for data you query by, because a value inside a document cannot
use an ordinary index and cannot have a foreign key.

The test is simple: if you ever want to `WHERE` or `JOIN` on it, it wants to
be a column.

## SQLite's type system is unusual

```sql standalone
CREATE TABLE loose (
    id     INTEGER PRIMARY KEY,
    number INTEGER NOT NULL,
    label  TEXT    NOT NULL
);

INSERT INTO loose (id, number, label) VALUES (1, 'not a number', 42);

SELECT id, number, label, typeof(number) AS number_type, typeof(label) AS label_type
FROM loose;
```

```output
id | number       | label | number_type | label_type
---+--------------+-------+-------------+-----------
1  | not a number | 42    | text        | text
(1 row)
```

A string in the `INTEGER` column and a number in the `TEXT` column, both
accepted. SQLite column types are **affinities**: a preference for how to
store a value, not a constraint on what may be stored.

```sql standalone
CREATE TABLE firm (
    id     INTEGER PRIMARY KEY,
    number INTEGER NOT NULL,
    label  TEXT    NOT NULL
) STRICT;

INSERT INTO firm (id, number, label) VALUES (1, 'not a number', 'fine');
```

```output
Error: cannot store TEXT value in INTEGER column firm.number
```

`STRICT`, added in SQLite 3.37, makes types mean what they say. If you are
starting a new SQLite database, turn it on — the affinity rules are a
compatibility feature, not a design goal.

## Why it works

A type is really three decisions bundled together: how many bytes a value
occupies, which values are representable, and how two values compare.

The money problem is entirely about the second. `REAL` stores a binary
fraction, and 0.1 is a repeating fraction in binary just as 1/3 is in
decimal. The stored value is close to 0.1 but not equal to it, so an exact
comparison fails and a sum of inexact values accumulates inexactness. Nothing
is broken: you asked for binary fractions and received them.

The date problem is about the third. A type defines an ordering, and `TEXT`
orders lexicographically. ISO-8601 works as a date type only because its
field order happens to make lexicographic and chronological order the same —
which is a property of the format, not of the column.

And this is why a narrow type is worth choosing. The `CHECK (is_active IN (0,
1))` and the `CHECK (json_valid(payload))` are both doing the job a richer
type system would do for free: shrinking the set of representable values down
to the set of meaningful ones. Every value a column can hold but should never
hold is a branch somebody has to write, or a bug nobody catches.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Floats for money | Sums drift and equality fails | Whole units, or `DECIMAL` |
| Dates as local-format text | Sorts wrongly, and is ambiguous worldwide | ISO `YYYY-MM-DD` |
| `TIMESTAMP` without a zone | The meaning depends on who reads it | Store the zone, or store UTC |
| `VARCHAR(255)` by habit | A limit nobody chose, on data that may exceed it | Choose the limit, or use `TEXT` |
| A boolean with no `CHECK` where there is no boolean type | `is_active = 7` becomes storable | `CHECK (is_active IN (0, 1))` |
| JSON for queryable data | No index, no foreign key, no constraint | Real columns |
| Relying on SQLite affinity | Any type goes anywhere | `STRICT` tables |

## Practice

<details><summary>Build an invoice table where every amount is exact and every total is checkable.</summary>

```sql standalone
CREATE TABLE invoices (
    id            INTEGER PRIMARY KEY,
    reference     TEXT    NOT NULL UNIQUE,
    issued_on     TEXT    NOT NULL CHECK (issued_on LIKE '____-__-__'),
    due_on        TEXT    NOT NULL CHECK (due_on LIKE '____-__-__'),
    currency      TEXT    NOT NULL CHECK (length(currency) = 3),
    net_cents     INTEGER NOT NULL CHECK (net_cents >= 0),
    tax_cents     INTEGER NOT NULL CHECK (tax_cents >= 0),
    total_cents   INTEGER NOT NULL CHECK (total_cents = net_cents + tax_cents),
    is_paid       INTEGER NOT NULL DEFAULT 0 CHECK (is_paid IN (0, 1)),
    CHECK (due_on >= issued_on)
) STRICT;

INSERT INTO invoices
    (id, reference, issued_on, due_on, currency, net_cents, tax_cents, total_cents)
VALUES
    (1, 'INV-2026-001', '2026-11-01', '2026-12-01', 'GBP', 125000, 25000, 150000),
    (2, 'INV-2026-002', '2026-11-14', '2026-12-14', 'EUR',  48000,  9600,  57600);

SELECT reference,
       currency,
       net_cents   / 100.0 AS net,
       tax_cents   / 100.0 AS tax,
       total_cents / 100.0 AS total,
       is_paid
FROM invoices
ORDER BY reference;
```

```output
reference    | currency | net    | tax   | total  | is_paid
-------------+----------+--------+-------+--------+--------
INV-2026-001 | GBP      | 1250.0 | 250.0 | 1500.0 | 0
INV-2026-002 | EUR      | 480.0  | 96.0  | 576.0  | 0
(2 rows)
```

Now every way it refuses to hold a wrong invoice:

```sql standalone
CREATE TABLE invoices (
    id          INTEGER PRIMARY KEY,
    reference   TEXT    NOT NULL UNIQUE,
    issued_on   TEXT    NOT NULL CHECK (issued_on LIKE '____-__-__'),
    due_on      TEXT    NOT NULL CHECK (due_on LIKE '____-__-__'),
    currency    TEXT    NOT NULL CHECK (length(currency) = 3),
    net_cents   INTEGER NOT NULL CHECK (net_cents >= 0),
    tax_cents   INTEGER NOT NULL CHECK (tax_cents >= 0),
    total_cents INTEGER NOT NULL CHECK (total_cents = net_cents + tax_cents),
    is_paid     INTEGER NOT NULL DEFAULT 0 CHECK (is_paid IN (0, 1)),
    CHECK (due_on >= issued_on)
) STRICT;

INSERT INTO invoices (id, reference, issued_on, due_on, currency, net_cents, tax_cents, total_cents)
VALUES (1, 'INV-1', '2026-11-01', '2026-12-01', 'GBP', 100, 20, 130);

INSERT INTO invoices (id, reference, issued_on, due_on, currency, net_cents, tax_cents, total_cents)
VALUES (2, 'INV-2', '2026-12-01', '2026-11-01', 'GBP', 100, 20, 120);

INSERT INTO invoices (id, reference, issued_on, due_on, currency, net_cents, tax_cents, total_cents)
VALUES (3, 'INV-3', '01/11/2026', '2026-12-01', 'GBP', 100, 20, 120);

INSERT INTO invoices (id, reference, issued_on, due_on, currency, net_cents, tax_cents, total_cents)
VALUES (4, 'INV-4', '2026-11-01', '2026-12-01', 'Pounds', 100, 20, 120);

INSERT INTO invoices (id, reference, issued_on, due_on, currency, net_cents, tax_cents, total_cents)
VALUES (5, 'INV-5', '2026-11-01', '2026-12-01', 'GBP', 'free', 20, 120);

INSERT INTO invoices (id, reference, issued_on, due_on, currency, net_cents, tax_cents, total_cents)
VALUES (6, 'INV-6', '2026-11-01', '2026-12-01', 'GBP', 100, 20, 120);

INSERT INTO invoices (id, reference, issued_on, due_on, currency, net_cents, tax_cents, total_cents)
VALUES (7, 'INV-6', '2026-11-01', '2026-12-01', 'GBP', 100, 20, 120);

SELECT COUNT(*) AS invoices_stored FROM invoices;
```

```output
Error: CHECK constraint failed: total_cents = net_cents + tax_cents

Error: CHECK constraint failed: due_on >= issued_on

Error: CHECK constraint failed: issued_on LIKE '____-__-__'

Error: CHECK constraint failed: length(currency) = 3

Error: cannot store TEXT value in INTEGER column invoices.net_cents

Error: UNIQUE constraint failed: invoices.reference

invoices_stored
---------------
1
(1 row)
```

Six rejections and one row. A total that does not add up, a due date before
the issue date, a local-format date, a currency that is not a three-letter
code, a string where an integer belongs, and a duplicate reference — none of
them can be stored, and none of that enforcement lives in application code.

The `total_cents = net_cents + tax_cents` check is the one worth copying. A
redundant column that can disagree with its inputs is the most common source
of "the report does not match the invoice", and one line of schema makes the
disagreement impossible.

</details>

:::keypoints
- The type is the first constraint: it decides what sorting and ranges even mean.
- Never store money in a float; use whole units of the smallest denomination.
- ISO 8601 (`YYYY-MM-DD`) is the only text date format that sorts correctly.
- A timestamp without a time zone is ambiguous the moment it leaves your machine.
- Data you filter, join or constrain on belongs in columns, not in JSON.
:::
