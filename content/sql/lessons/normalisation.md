---
title: Normalisation
description: First, second and third normal form explained with one table being fixed step by step, the anomalies each form removes, and where to stop.
kind: lesson
track: sql
block: H · Schema and keys
order: 52
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: Normalisation is removing duplicated facts so that each fact is stored in exactly one place. 1NF means one value per cell, 2NF means no partial dependency on a composite key, and 3NF means no column depends on another non-key column.
faq:
  - question: How far should I normalise?
    answer: Third normal form is the practical target and is where almost every transactional schema should sit. Higher forms exist and rarely change a real design.
  - question: What is the point, in one sentence?
    answer: Every fact stored twice can disagree with itself. Normalisation makes disagreement impossible rather than something a job has to repair.
  - question: Does normalisation make queries slower?
    answer: It adds joins, which are cheap on indexed keys. It also makes writes cheaper and smaller. Denormalise from measurements, not from the suspicion that joins are slow.
  - question: What is the difference between 3NF and BCNF?
    answer: BCNF is a stricter 3NF that also handles the rare case of overlapping candidate keys. If your table has one obvious key, 3NF and BCNF are the same thing.
---

One idea: **store each fact once.** A fact stored twice can disagree with
itself, and a schema that allows disagreement will eventually contain some.

Here is a table that breaks every rule at once — the kind that arrives as a
spreadsheet export.

```sql standalone
CREATE TABLE course_signups (
    student_id    INTEGER NOT NULL,
    student_name  TEXT    NOT NULL,
    student_email TEXT    NOT NULL,
    course_code   TEXT    NOT NULL,
    course_title  TEXT    NOT NULL,
    tutor_name    TEXT    NOT NULL,
    tutor_office  TEXT    NOT NULL,
    topics        TEXT    NOT NULL,
    grade         TEXT
) STRICT;

INSERT INTO course_signups VALUES
    (1, 'Ada Okoye',  'ada@example.com',   'SQL101', 'Intro to SQL',    'Dr Mensah', 'Room 12', 'joins,indexes,cte', 'A'),
    (1, 'Ada Okoye',  'ada@example.com',   'CSS201', 'Layout in CSS',   'Dr Rossi',  'Room 7',  'flexbox,grid',      'B'),
    (2, 'Bruno Sato', 'bruno@example.com', 'SQL101', 'Intro to SQL',    'Dr Mensah', 'Room 12', 'joins,indexes,cte', 'A'),
    (3, 'Chen Yu',    'chen@example.com',  'SQL101', 'Intro to SQL',    'Dr Mensah', 'Room 12', 'joins,indexes,cte', NULL);

SELECT student_name, course_code, tutor_name, tutor_office, topics FROM course_signups;
```

```output
student_name | course_code | tutor_name | tutor_office | topics
-------------+-------------+------------+--------------+------------------
Ada Okoye    | SQL101      | Dr Mensah  | Room 12      | joins,indexes,cte
Ada Okoye    | CSS201      | Dr Rossi   | Room 7       | flexbox,grid
Bruno Sato   | SQL101      | Dr Mensah  | Room 12      | joins,indexes,cte
Chen Yu      | SQL101      | Dr Mensah  | Room 12      | joins,indexes,cte
(4 rows)
```

Read the repetition: `Dr Mensah` and `Room 12` appear three times, `Intro to
SQL` three times, `Ada Okoye` twice. Each repetition is a chance to disagree.

```sql standalone
CREATE TABLE course_signups (
    student_id INTEGER NOT NULL, student_name TEXT NOT NULL,
    course_code TEXT NOT NULL, tutor_name TEXT NOT NULL, tutor_office TEXT NOT NULL
) STRICT;

INSERT INTO course_signups VALUES
    (1, 'Ada Okoye',  'SQL101', 'Dr Mensah', 'Room 12'),
    (2, 'Bruno Sato', 'SQL101', 'Dr Mensah', 'Room 12'),
    (3, 'Chen Yu',    'SQL101', 'Dr Mensah', 'Room 12');

-- Dr Mensah moves office. Somebody updates one row.
UPDATE course_signups SET tutor_office = 'Room 20' WHERE student_id = 1;

SELECT DISTINCT tutor_name, tutor_office FROM course_signups;
```

```output
tutor_name | tutor_office
-----------+-------------
Dr Mensah  | Room 20
Dr Mensah  | Room 12
(2 rows)
```

Dr Mensah is now in two offices. Nothing is corrupted, no constraint was
violated, and the database cannot tell you which row is right — because it
was never told that a tutor has one office.

That is the **update anomaly**, and it is the thing normalisation exists to
prevent. Two more come with it:

```text
update anomaly     change a fact in one place, miss the copies
insertion anomaly  cannot record a course until a student enrols on it
deletion anomaly   the last student leaves and the course disappears
```

```sql standalone
CREATE TABLE course_signups (
    student_id INTEGER NOT NULL, course_code TEXT NOT NULL,
    course_title TEXT NOT NULL, tutor_name TEXT NOT NULL
) STRICT;

INSERT INTO course_signups VALUES (3, 'SQL101', 'Intro to SQL', 'Dr Mensah');

-- Chen withdraws.
DELETE FROM course_signups WHERE student_id = 3;

SELECT COUNT(*) AS courses_we_still_know_about FROM course_signups;
```

```output
courses_we_still_know_about
---------------------------
0
(1 row)
```

The course is gone. Deleting an enrolment deleted the fact that the course
exists, because that fact had nowhere else to live.

Normalisation means **storing each fact once**, so it cannot disagree with
itself.

| Form | Rule | The bug it prevents |
| --- | --- | --- |
| **1NF** | One value per cell, no repeating groups | Comma-separated lists; `phone1`, `phone2`, `phone3` |
| **2NF** | Non-key columns depend on the **whole** key | A column that belongs to half a composite key |
| **3NF** | Non-key columns depend on **nothing but** the key | The transitive dependency — "two offices" for one city |

:::tip
3NF is the one worth getting to. The transitive dependency is the most common
violation in real schemas, and the one that causes contradictory data.
:::

## First normal form — one value per cell

```sql standalone
CREATE TABLE courses (code TEXT PRIMARY KEY, topics TEXT NOT NULL) STRICT;

INSERT INTO courses VALUES ('SQL101', 'joins,indexes,cte');

-- Find every course covering indexes.
SELECT code, topics FROM courses WHERE topics LIKE '%indexes%';
```

```output
code   | topics
-------+------------------
SQL101 | joins,indexes,cte
(1 row)
```

That works, and look at what it cost: a `LIKE '%...%'` which no index can
serve, and a correctness bug waiting — a search for `grid` would also match a
topic called `gridlock`, and a topic whose name contains a comma cannot be
stored at all.

1NF says each cell holds **one** value. The fix is a row per value:

```sql standalone
CREATE TABLE courses (code TEXT PRIMARY KEY, title TEXT NOT NULL) STRICT;
CREATE TABLE course_topics (
    course_code TEXT NOT NULL REFERENCES courses(code) ON DELETE CASCADE,
    topic       TEXT NOT NULL,
    PRIMARY KEY (course_code, topic)
) STRICT;

INSERT INTO courses VALUES ('SQL101', 'Intro to SQL'), ('CSS201', 'Layout in CSS');
INSERT INTO course_topics VALUES
    ('SQL101', 'joins'), ('SQL101', 'indexes'), ('SQL101', 'cte'),
    ('CSS201', 'flexbox'), ('CSS201', 'grid');

SELECT c.code, c.title
FROM courses AS c
JOIN course_topics AS t ON t.course_code = c.code
WHERE t.topic = 'indexes';
```

```output
code   | title
-------+-------------
SQL101 | Intro to SQL
(1 row)
```

Now it is an equality match on an indexed column, a topic can be counted,
renamed and constrained, and `PRIMARY KEY (course_code, topic)` makes a
duplicate topic impossible.

The test for 1NF: **if you ever write `LIKE '%,%'` or split a column in
application code, the column holds a list and wants to be a table.**

## Second normal form — no partial dependency

2NF only applies to tables with a **composite** primary key. The rule: every
non-key column must depend on the *whole* key, not part of it.

```text
enrolments (student_id, course_code, student_name, course_title, grade)
            ^^^^^^^^^^^^^^^^^^^^^^^  the key

grade         depends on both        correct
student_name  depends on student_id only       <- partial dependency
course_title  depends on course_code only      <- partial dependency
```

```sql standalone
CREATE TABLE enrolments (
    student_id   INTEGER NOT NULL,
    course_code  TEXT    NOT NULL,
    student_name TEXT    NOT NULL,
    course_title TEXT    NOT NULL,
    grade        TEXT,
    PRIMARY KEY (student_id, course_code)
) STRICT;

INSERT INTO enrolments VALUES
    (1, 'SQL101', 'Ada Okoye', 'Intro to SQL',  'A'),
    (1, 'CSS201', 'Ada Okoye', 'Layout in CSS', 'B');

-- Ada changes her name. Two rows to update, and only one gets done.
UPDATE enrolments SET student_name = 'Ada Mensah'
WHERE student_id = 1 AND course_code = 'SQL101';

SELECT DISTINCT student_id, student_name FROM enrolments;
```

```output
student_id | student_name
-----------+-------------
1          | Ada Okoye
1          | Ada Mensah
(2 rows)
```

One student, two names. Splitting the partial dependencies out fixes it:

```sql standalone
CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT NOT NULL) STRICT;
CREATE TABLE courses  (code TEXT PRIMARY KEY, title TEXT NOT NULL) STRICT;
CREATE TABLE enrolments (
    student_id  INTEGER NOT NULL REFERENCES students(id),
    course_code TEXT    NOT NULL REFERENCES courses(code),
    grade       TEXT,
    PRIMARY KEY (student_id, course_code)
) STRICT;

INSERT INTO students VALUES (1, 'Ada Okoye');
INSERT INTO courses  VALUES ('SQL101', 'Intro to SQL'), ('CSS201', 'Layout in CSS');
INSERT INTO enrolments VALUES (1, 'SQL101', 'A'), (1, 'CSS201', 'B');

UPDATE students SET name = 'Ada Mensah' WHERE id = 1;

SELECT s.name, c.title, e.grade
FROM enrolments AS e
JOIN students AS s ON s.id = e.student_id
JOIN courses  AS c ON c.code = e.course_code
ORDER BY c.code;
```

```output
name       | title         | grade
-----------+---------------+------
Ada Mensah | Layout in CSS | B
Ada Mensah | Intro to SQL  | A
(2 rows)
```

One row updated, both enrolments correct. The name is now stored once, so
there is no second copy to forget.

`enrolments` keeps only `grade`, which genuinely depends on both the student
and the course — that is what a join table should contain and all it should
contain.

## Third normal form — no transitive dependency

3NF: no non-key column may depend on another non-key column.

```text
courses (code, title, tutor_name, tutor_office)
         ^^^^  the key

title         depends on code                 correct
tutor_name    depends on code                 correct
tutor_office  depends on TUTOR_NAME           <- transitive, via a non-key column
```

```sql standalone
CREATE TABLE courses (
    code         TEXT PRIMARY KEY,
    title        TEXT NOT NULL,
    tutor_name   TEXT NOT NULL,
    tutor_office TEXT NOT NULL
) STRICT;

INSERT INTO courses VALUES
    ('SQL101', 'Intro to SQL',     'Dr Mensah', 'Room 12'),
    ('SQL202', 'Advanced SQL',     'Dr Mensah', 'Room 12'),
    ('CSS201', 'Layout in CSS',    'Dr Rossi',  'Room 7');

UPDATE courses SET tutor_office = 'Room 20' WHERE code = 'SQL101';

SELECT DISTINCT tutor_name, tutor_office FROM courses ORDER BY tutor_name;
```

```output
tutor_name | tutor_office
-----------+-------------
Dr Mensah  | Room 20
Dr Mensah  | Room 12
Dr Rossi   | Room 7
(3 rows)
```

The original anomaly, now named. `tutor_office` is a fact about the **tutor**
living in a table about **courses**, so it is repeated once per course and
can be updated inconsistently.

```sql standalone
CREATE TABLE tutors (
    id     INTEGER PRIMARY KEY,
    name   TEXT NOT NULL UNIQUE,
    office TEXT NOT NULL
) STRICT;

CREATE TABLE courses (
    code     TEXT PRIMARY KEY,
    title    TEXT NOT NULL,
    tutor_id INTEGER NOT NULL REFERENCES tutors(id)
) STRICT;

INSERT INTO tutors VALUES (1, 'Dr Mensah', 'Room 12'), (2, 'Dr Rossi', 'Room 7');
INSERT INTO courses VALUES
    ('SQL101', 'Intro to SQL',  1),
    ('SQL202', 'Advanced SQL',  1),
    ('CSS201', 'Layout in CSS', 2);

UPDATE tutors SET office = 'Room 20' WHERE id = 1;

SELECT c.code, c.title, t.name AS tutor, t.office
FROM courses AS c JOIN tutors AS t ON t.id = c.tutor_id
ORDER BY c.code;
```

```output
code   | title         | tutor     | office
-------+---------------+-----------+--------
CSS201 | Layout in CSS | Dr Rossi  | Room 7
SQL101 | Intro to SQL  | Dr Mensah | Room 20
SQL202 | Advanced SQL  | Dr Mensah | Room 20
(3 rows)
```

One row updated, both of Dr Mensah's courses show the new office, and there
is no arrangement of data in which they disagree.

Note the other anomalies closed at the same time: a tutor can now exist
before being assigned a course, and deleting the last course does not delete
the tutor.

## The finished schema

```sql standalone
CREATE TABLE students (
    id    INTEGER PRIMARY KEY,
    name  TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE tutors (
    id     INTEGER PRIMARY KEY,
    name   TEXT NOT NULL,
    office TEXT NOT NULL
) STRICT;

CREATE TABLE courses (
    code     TEXT PRIMARY KEY,
    title    TEXT NOT NULL,
    tutor_id INTEGER NOT NULL REFERENCES tutors(id)
) STRICT;

CREATE TABLE course_topics (
    course_code TEXT NOT NULL REFERENCES courses(code) ON DELETE CASCADE,
    topic       TEXT NOT NULL,
    PRIMARY KEY (course_code, topic)
) STRICT;

CREATE TABLE enrolments (
    student_id  INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    course_code TEXT    NOT NULL REFERENCES courses(code),
    grade       TEXT    CHECK (grade IS NULL OR grade IN ('A','B','C','D','F')),
    PRIMARY KEY (student_id, course_code)
) STRICT;

INSERT INTO students VALUES (1, 'Ada Okoye', 'ada@example.com'),
                            (2, 'Bruno Sato', 'bruno@example.com');
INSERT INTO tutors   VALUES (1, 'Dr Mensah', 'Room 12'), (2, 'Dr Rossi', 'Room 7');
INSERT INTO courses  VALUES ('SQL101', 'Intro to SQL', 1), ('CSS201', 'Layout in CSS', 2);
INSERT INTO course_topics VALUES
    ('SQL101','joins'), ('SQL101','indexes'), ('CSS201','flexbox');
INSERT INTO enrolments VALUES (1,'SQL101','A'), (1,'CSS201','B'), (2,'SQL101','A');

SELECT s.name AS student, c.title AS course, t.name AS tutor, t.office, e.grade
FROM enrolments AS e
JOIN students AS s ON s.id = e.student_id
JOIN courses  AS c ON c.code = e.course_code
JOIN tutors   AS t ON t.id = c.tutor_id
ORDER BY s.name, c.title;
```

```output
student    | course        | tutor     | office  | grade
-----------+---------------+-----------+---------+------
Ada Okoye  | Intro to SQL  | Dr Mensah | Room 12 | A
Ada Okoye  | Layout in CSS | Dr Rossi  | Room 7  | B
Bruno Sato | Intro to SQL  | Dr Mensah | Room 12 | A
(3 rows)
```

The original single table, reconstructed by joins, with every fact stored
once. Five tables and three joins to get back what one table showed — which
is the real trade, and why the denormalisation page exists.

```text
1NF   one value per cell                 no lists, no repeating groups
2NF   1NF + no partial dependency        only matters with a composite key
3NF   2NF + no transitive dependency     no non-key column depends on another
```

A memorable summary: **every non-key column depends on the key, the whole
key, and nothing but the key.**

## Where to stop

3NF is the practical target. Beyond it:

```text
BCNF  a stricter 3NF for overlapping candidate keys. If your table has one
      obvious key, you are already in BCNF.
4NF   removes independent multi-valued facts stored in the same table.
5NF   removes join dependencies. Almost never relevant.
```

These are worth knowing by name and rarely worth acting on. A schema in 3NF
with sensible keys is almost always in BCNF already, and the higher forms
address shapes that good key design does not produce.

## Why it works

Normalisation is one question asked repeatedly: **what does this column
depend on?**

A table is a statement that a set of facts belong to one key. When a column
depends on something other than that key, the table is storing two different
kinds of statement at once, and the one that does not belong gets repeated
once per row of the one that does. The repetition is not the disease — it is
the symptom. The disease is a column in a table about something else.

Each normal form names one way that can happen:

- **1NF** — the column depends on the key but holds several values, so no
  single value can be constrained, indexed or counted.
- **2NF** — the column depends on part of a composite key, so it repeats
  across every row sharing that part.
- **3NF** — the column depends on another non-key column, so it repeats
  across every row sharing that column's value.

And each is fixed the same way: move the column to a table whose key it
actually depends on, and leave a foreign key behind. The join that results is
not a cost imposed by normalisation — it is the relationship that was there
all along, now written down where the database can enforce it.

That is the deepest point. Normalising does not just remove duplication; it
converts an informal rule ("a tutor has one office") into a structural fact
the database guarantees. The original table could not be told that rule. The
normalised one cannot express its violation.

## Common mistakes

| Mistake | What it costs | The fix |
| --- | --- | --- |
| Comma-separated lists in a column | Unindexable, unconstrainable, broken by a value containing the separator | A child table |
| A repeated group — `phone1`, `phone2`, `phone3` | The same 1NF violation with extra steps | A child table |
| Denormalising before measuring | Joins on indexed keys are cheap | Find the slow query first |
| Normalising reference data that never changes | A country name on a historical invoice is a **snapshot**, not a duplicate | Leave the snapshot |
| Stopping at 2NF | The transitive dependency causes the "two offices" bug | Go to 3NF |

## Practice

<details><summary>Normalise an order-export table and show that the anomaly it allowed is now impossible.</summary>

The export, as it arrives:

```sql standalone
CREATE TABLE order_export (
    order_id       INTEGER NOT NULL,
    line_no        INTEGER NOT NULL,
    customer_email TEXT    NOT NULL,
    customer_name  TEXT    NOT NULL,
    customer_city  TEXT    NOT NULL,
    product_sku    TEXT    NOT NULL,
    product_name   TEXT    NOT NULL,
    unit_cents     INTEGER NOT NULL,
    quantity       INTEGER NOT NULL,
    PRIMARY KEY (order_id, line_no)
) STRICT;

INSERT INTO order_export VALUES
    (1, 1, 'ada@example.com', 'Ada Okoye', 'Lagos', 'LAMP', 'Desk lamp', 2450, 2),
    (1, 2, 'ada@example.com', 'Ada Okoye', 'Lagos', 'MOUSE','Mouse',     1800, 1),
    (2, 1, 'ada@example.com', 'Ada Okoye', 'Lagos', 'LAMP', 'Desk lamp', 2450, 1);

-- The product is renamed, in one row.
UPDATE order_export SET product_name = 'Desk lamp (black)'
WHERE order_id = 1 AND line_no = 1;

SELECT DISTINCT product_sku, product_name FROM order_export ORDER BY product_sku;
```

```output
product_sku | product_name
------------+------------------
LAMP        | Desk lamp (black)
LAMP        | Desk lamp
MOUSE       | Mouse
(3 rows)
```

One SKU, two names. Now the normalised version:

```sql standalone
CREATE TABLE customers (
    id    INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name  TEXT NOT NULL,
    city  TEXT NOT NULL
) STRICT;

CREATE TABLE products (
    sku        TEXT PRIMARY KEY,
    name       TEXT    NOT NULL,
    unit_cents INTEGER NOT NULL CHECK (unit_cents >= 0)
) STRICT;

CREATE TABLE orders (
    id          INTEGER PRIMARY KEY,
    customer_id INTEGER NOT NULL REFERENCES customers(id)
) STRICT;

CREATE TABLE order_lines (
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    sku      TEXT    NOT NULL REFERENCES products(sku),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (order_id, sku)
) STRICT;

INSERT INTO customers VALUES (1, 'ada@example.com', 'Ada Okoye', 'Lagos');
INSERT INTO products  VALUES ('LAMP', 'Desk lamp', 2450), ('MOUSE', 'Mouse', 1800);
INSERT INTO orders    VALUES (1, 1), (2, 1);
INSERT INTO order_lines VALUES (1, 'LAMP', 2), (1, 'MOUSE', 1), (2, 'LAMP', 1);

UPDATE products SET name = 'Desk lamp (black)' WHERE sku = 'LAMP';

SELECT o.id AS order_id, p.sku, p.name, l.quantity,
       l.quantity * p.unit_cents AS line_cents
FROM order_lines AS l
JOIN orders   AS o ON o.id = l.order_id
JOIN products AS p ON p.sku = l.sku
ORDER BY o.id, p.sku;
```

```output
order_id | sku   | name              | quantity | line_cents
---------+-------+-------------------+----------+-----------
1        | LAMP  | Desk lamp (black) | 2        | 4900
1        | MOUSE | Mouse             | 1        | 1800
2        | LAMP  | Desk lamp (black) | 1        | 2450
(3 rows)
```

One update, and every line everywhere shows the new name — because there was
only ever one name.

The dependencies that were resolved:

```text
customer_name, customer_city   depended on customer_email  -> customers
product_name, unit_cents       depended on product_sku     -> products
customer_*                     depended on order_id only   -> orders
quantity                       depends on (order, product) -> order_lines
```

And one thing deliberately **not** normalised away: `unit_cents` lives on
`products`, which means this schema cannot record what a customer actually
paid if the price later changes. That is a real flaw, and the fix is to copy
the price onto the order line at the time of sale — which is denormalisation,
done on purpose, for a reason the next page covers.

</details>

:::keypoints
- One fact, one place — then it cannot contradict itself.
- 1NF: one value per cell, and no numbered repeating columns.
- 2NF: every non-key column depends on the whole key, not part of it.
- 3NF: and on nothing but the key — this is the one that bites in real schemas.
- A deliberate historical snapshot is not a normalisation violation.
:::
