---
title: LIKE and wildcards
description: Pattern matching with percent and underscore, why case sensitivity differs by database, escaping a literal percent, and why a leading wildcard is slow.
kind: lesson
track: sql
block: B · Filtering
order: 11
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-20
answer: LIKE matches a pattern where % stands for any run of characters and _ for exactly one. A pattern that starts with % cannot use an index, which is why search boxes built on LIKE stop working as the table grows.
faq:
  - question: Is LIKE case sensitive?
    answer: It depends. SQLite ignores case for ASCII letters only; PostgreSQL is case sensitive and offers ILIKE; MySQL follows the column collation and is usually insensitive.
  - question: How do I match a literal percent sign?
    answer: Escape it. LIKE '100\%' ESCAPE '\' matches the text 100% rather than anything starting with 100.
  - question: Why is my LIKE query slow?
    answer: Almost always a leading wildcard. '%term%' forces a full scan because an index is sorted by prefix and there is no prefix to look up.
  - question: What should I use for real text search?
    answer: A full-text index — FTS5 in SQLite, tsvector in PostgreSQL, FULLTEXT in MySQL. LIKE is a pattern matcher, not a search engine.
---

```sql
SELECT name FROM products WHERE name LIKE 'Mo%' ORDER BY name;
```

```output
name
------------
Monitor 27in
Monitor arm
Mouse
(3 rows)
```

Two wildcards, and that is the whole syntax:

```text
%   any sequence of characters, including none
_   exactly one character
```

| Pattern | Matches |
| --- | --- |
| `'S%'` | Starts with S |
| `'%s'` | Ends with s |
| `'%mouse%'` | Contains mouse |
| `'_at'` | Exactly three characters ending in "at" |

| Wildcard | Means |
| --- | --- |
| `%` | Any number of characters, including none |
| `_` | Exactly one character |

:::warning
A **leading** wildcard (`'%term%'`) cannot use an index, so it scans the whole
table every time. That is fine on a small table and a real problem on a large
one — use full-text search there.
:::

## The four shapes

```sql
SELECT name FROM customers WHERE name LIKE 'A%'    ORDER BY name;
```

```output
name
---------
Ana Silva
(1 row)
```

```sql
SELECT name FROM customers WHERE name LIKE '%a'    ORDER BY name;
```

```output
name
-----------
Ana Silva
Yuki Tanaka
(2 rows)
```

```sql
SELECT name FROM products  WHERE name LIKE '%desk%' ORDER BY name;
```

```output
name
-------------
Desk lamp
Standing desk
(2 rows)
```

```sql
SELECT name FROM products  WHERE name LIKE 'Mo___' ORDER BY name;
```

```output
name
-----
Mouse
(1 row)
```

Starts with, ends with, contains, and exact length.

Count the underscores in the last one: `Mo` plus exactly **three** more
characters, which is `Mouse` and nothing else. `Monitor 27in` and
`Monitor arm` both have more, so `_` excluded them where `%` would have
matched. Each `_` is one character, no more and no fewer.

## Case sensitivity is not portable

```sql
SELECT name FROM products WHERE name LIKE 'mo%' ORDER BY name;
```

```output
name
------------
Monitor 27in
Monitor arm
Mouse
(3 rows)
```

Lowercase `mo%` matched capital `M` rows. **SQLite's `LIKE` ignores case for
ASCII letters by default.** That is not standard and not what other databases
do:

| Database | Default |
| --- | --- |
| SQLite | case **insensitive** for ASCII; case sensitive for accented letters |
| PostgreSQL | case **sensitive**; `ILIKE` for insensitive |
| MySQL | follows the column collation, usually insensitive |
| SQL Server | follows the collation, usually insensitive |

The portable way to mean it is to say it:

```sql
SELECT name FROM products WHERE LOWER(name) LIKE 'mo%' ORDER BY name;
```

```output
name
------------
Monitor 27in
Monitor arm
Mouse
(3 rows)
```

That works everywhere — and it also defeats any index on `name`, which is
the trade discussed below.

SQLite's rule has a sharp edge worth seeing:

```sql
SELECT
    'Mouse'  LIKE 'mouse'  AS ascii_match,
    'Éclair' LIKE 'éclair' AS accented_match;
```

```output
ascii_match | accented_match
------------+---------------
1           | 0
(1 row)
```

Case-insensitive for `M`/`m`, case-**sensitive** for `É`/`é`. The built-in
`LIKE` only folds the 26 ASCII letters.

## Matching a literal % or _

```sql setup
CREATE TABLE discounts (
    id    INTEGER PRIMARY KEY,
    label TEXT NOT NULL
);
INSERT INTO discounts (id, label) VALUES
    (1, '10% off'),
    (2, '100 units'),
    (3, 'student_rate'),
    (4, 'studentXrate');
```

```sql
SELECT label FROM discounts WHERE label LIKE '10%' ORDER BY id;
```

```output
label
---------
10% off
100 units
(2 rows)
```

Both rows matched, because `%` is a wildcard. To match the character itself,
declare an escape:

```sql
SELECT label FROM discounts WHERE label LIKE '10\%%' ESCAPE '\' ORDER BY id;
```

```output
label
-------
10% off
(1 row)
```

The same applies to `_`, which is easy to forget because it looks harmless:

```sql
SELECT label FROM discounts WHERE label LIKE 'student_rate' ORDER BY id;
```

```output
label
------------
student_rate
studentXrate
(2 rows)
```

```sql
SELECT label FROM discounts WHERE label LIKE 'student\_rate' ESCAPE '\' ORDER BY id;
```

```output
label
------------
student_rate
(1 row)
```

An unescaped `_` in a pattern built from user input silently matches more
than intended. If the pattern comes from outside your program, escape `%`,
`_` and the escape character itself before using it.

## The leading wildcard problem

```sql
SELECT name FROM products WHERE name LIKE 'Mo%'   ORDER BY name;
```

```output
name
------------
Monitor 27in
Monitor arm
Mouse
(3 rows)
```

```sql
SELECT name FROM products WHERE name LIKE '%onitor%' ORDER BY name;
```

```output
name
------------
Monitor 27in
Monitor arm
(2 rows)
```

Both work, and only one of them can ever be fast.

An index on `name` is a sorted structure. `'Mo%'` is a **prefix**, so the
database can jump to where `Mo` begins and read forward until it passes. That
is a range scan over a handful of rows.

`'%onitor%'` has no prefix. Every row has to be fetched and tested, because
nothing about the sort order helps. On six products that is free; on six
million it is the difference between a page that loads and one that does not.

This is why a "search anything" box backed by `LIKE '%term%'` works
beautifully in development and falls over in production.

## NOT LIKE, and nulls

```sql
SELECT name, country FROM customers WHERE country NOT LIKE 'S%' ORDER BY name;
```

```output
name        | country
------------+---------
Ana Silva   | Portugal
Omar Haddad | Egypt
Ravi Kumar  | India
Sam Okafor  | Nigeria
Yuki Tanaka | Japan
(5 rows)
```

Tom Becker is missing again. `NULL NOT LIKE 'S%'` is unknown, not true — the
same rule as every other comparison. Add `OR country IS NULL` if you want
him.

## Alternatives

```sql
SELECT name FROM products WHERE name GLOB 'Mo*' ORDER BY name;
```

```output
name
------------
Monitor 27in
Monitor arm
Mouse
(3 rows)
```

`GLOB` is SQLite's case-**sensitive** matcher with shell-style wildcards
(`*` and `?`). Useful when you specifically want case to matter.

For anything resembling real search — ranking, stemming, multiple words,
typos — use a full-text index instead: FTS5 in SQLite, `tsvector` and
`to_tsquery` in PostgreSQL, `MATCH … AGAINST` in MySQL. They are built for
the job and they use an index.

## Why it works

`LIKE` is a character-by-character matcher with two metacharacters, and every
property of it follows from how an index is built rather than from the
operator itself.

An index is sorted. A sorted structure answers one kind of question
efficiently: *where does this prefix start, and where does it stop*. A
pattern anchored at the left is exactly such a question. A pattern with a
leading `%` is not a question about prefixes at all, so the index has nothing
to offer and the planner falls back to reading everything.

The same reasoning explains why `LOWER(name) LIKE 'mo%'` is slow. The index
stores `name`, not `LOWER(name)`, so wrapping the column in a function makes
the stored order useless. The fix is to index the expression —
`CREATE INDEX … ON products (LOWER(name))` in SQLite and PostgreSQL — so the
sorted thing and the queried thing are the same thing again.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Assuming case sensitivity | It differs by database **and** by collation | Be explicit, or know your platform |
| Forgetting to escape user input | A `%` typed into a search box becomes a wildcard | Escape it, with `ESCAPE` |
| `LIKE '%term%'` on a large table | A full scan every time | Full-text search |
| `LOWER(col) LIKE ...` with no expression index | Correct, and slow | Index the expression |
| Expecting `NOT LIKE` to include nulls | It does not | `OR col IS NULL` |

## Practice

<details><summary>Find every customer whose name contains a space followed by a letter after the fifth character — in other words, list the ones whose surname starts late.</summary>

```sql
SELECT name
FROM customers
WHERE name LIKE '_____% %'
ORDER BY name;
```

```output
name
----
(0 rows)
```

Five underscores force at least five characters, `%` allows more, then a
literal space and at least one more character. Patterns like this are
expressive and unreadable — which is a fair summary of `LIKE` in general.
Anything more complex than a prefix is usually clearer as a regular
expression (`REGEXP` in MySQL, `~` in PostgreSQL) or as application code.

</details>

:::keypoints
- `%` matches any run of characters, `_` matches exactly one.
- A pattern anchored at the start (`'S%'`) can use an index; a leading `%` cannot.
- Case sensitivity is a property of the database and collation, not of `LIKE`.
- User input must be escaped, or a typed `%` silently becomes a wildcard.
- `NOT LIKE` drops null rows, like every other negated comparison.
:::
