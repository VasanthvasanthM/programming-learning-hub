---
title: The N+1 query problem
description: Why a loop that looks innocent sends a thousand queries, how to spot it in an ORM, and four fixes: a join, a batched IN, an aggregate, or a window function.
kind: lesson
track: sql
block: I · Performance
order: 56
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-23
answer: N+1 is one query to fetch a list and then one more per item in it. Replace the loop with a single join, a batched WHERE id IN (...), or your ORM's prefetch, so the number of round trips does not grow with the result.
faq:
  - question: Why is N+1 so slow when each query is fast?
    answer: Because latency dominates. A thousand 0.3 ms queries is 300 ms of round trips, and the database barely did any work — the time is in the back and forth.
  - question: How do I find N+1 in my application?
    answer: Log the query count per request. A page whose query count grows when the data grows has an N+1, and the count is a far better signal than total time.
  - question: Is a join always the fix?
    answer: No. A join duplicates the parent row once per child, which is wasteful for several child collections. Two queries with WHERE IN is often better than one join with a cross product.
  - question: Does an index fix N+1?
    answer: It makes each of the N queries fast, which hides the problem until the N grows. The fix is fewer queries, not faster ones.
---

The most expensive query is the one you ran a thousand times. N+1 is not a
slow query — every individual query is fast — it is **too many** queries.

```sql setup
CREATE TABLE authors (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL
) STRICT;

CREATE TABLE books (
    id        INTEGER PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES authors(id),
    title     TEXT    NOT NULL,
    year      INTEGER NOT NULL
) STRICT;

CREATE INDEX idx_books_author ON books(author_id);

INSERT INTO authors (id, name) VALUES
    (1, 'Ada Okoye'), (2, 'Bruno Sato'), (3, 'Chen Yu'), (4, 'Dalia Haddad');

INSERT INTO books (id, author_id, title, year) VALUES
    (1, 1, 'Indexes explained',  2024),
    (2, 1, 'Query plans',        2025),
    (3, 2, 'Window functions',   2024),
    (4, 2, 'Normalisation',      2026),
    (5, 2, 'Transactions',       2026),
    (6, 3, 'Joins in depth',     2025);
```

**N+1** is one query for the list, then one more **per row** — 101 queries for
100 posts. Each one is fast; the count is the problem.

| Fix | Right when | Jump to |
| --- | --- | --- |
| A join | You need one child collection | [Fix 1](#fix-1-a-join) |
| Two queries with `IN` | You need **several** child collections | [Fix 2](#fix-2-two-queries-with-in) |
| One aggregated query | You only need counts or totals | [Fix 3](#fix-3-one-query-aggregated) |
| Window functions | You need the top N per group | [Fix 4](#fix-4-window-functions-for-top-n-per-group) |

:::tip
Count the queries, not the milliseconds. The count is what reveals the growth.
:::

## What the code does

```text
authors = SELECT id, name FROM authors            <- 1 query
for author in authors:                               
    books = SELECT * FROM books
            WHERE author_id = author.id           <- N queries
    print(author.name, len(books))
```

That is 1 + 4 queries here, and 1 + 10,000 on a table of ten thousand
authors. The loop is the bug and it is nowhere in the SQL.

Here is what the database actually receives:

```sql
SELECT id, name FROM authors ORDER BY id;

SELECT * FROM books WHERE author_id = 1;
SELECT * FROM books WHERE author_id = 2;
SELECT * FROM books WHERE author_id = 3;
SELECT * FROM books WHERE author_id = 4;
```

```output
id | name
---+-------------
1  | Ada Okoye
2  | Bruno Sato
3  | Chen Yu
4  | Dalia Haddad
(4 rows)

id | author_id | title             | year
---+-----------+-------------------+-----
1  | 1         | Indexes explained | 2024
2  | 1         | Query plans       | 2025
(2 rows)

id | author_id | title            | year
---+-----------+------------------+-----
3  | 2         | Window functions | 2024
4  | 2         | Normalisation    | 2026
5  | 2         | Transactions     | 2026
(3 rows)

id | author_id | title          | year
---+-----------+----------------+-----
6  | 3         | Joins in depth | 2025
(1 row)

id | author_id | title | year
---+-----------+-------+-----
(0 rows)
```

Five result sets. Note the last one: author 4 has no books, so that round
trip bought nothing at all — which is typical, and is why N+1 gets worse as
your data gets sparser.

Every one of those queries uses the index and returns in microseconds. That
is precisely what makes the problem hard to see in a slow-query log: **no
individual query is slow enough to appear in it.**

## Why it costs what it costs

```text
one query                 network round trip + parse + plan + execute
                          ~0.3 ms on a local network, ~2 ms across a region

1 + 1,000 queries         1,000 round trips  = 300 ms to 2 s
1 query with a join       1 round trip       = a few ms
```

The database work is almost identical in both cases — the same rows are
found by the same index. What differs is 1,000 units of **latency**, and
latency is the one cost you cannot index away.

This is also why N+1 is so often invisible in development: against a local
database with 20 rows of seed data, 21 queries take 6 ms and nobody notices.
In production it is 10,001 queries across a network.

## Fix 1: a join

```sql
SELECT a.id, a.name, b.title, b.year
FROM authors AS a
LEFT JOIN books AS b ON b.author_id = a.id
ORDER BY a.id, b.id;
```

```output
id | name         | title             | year
---+--------------+-------------------+-----
1  | Ada Okoye    | Indexes explained | 2024
1  | Ada Okoye    | Query plans       | 2025
2  | Bruno Sato   | Window functions  | 2024
2  | Bruno Sato   | Normalisation     | 2026
2  | Bruno Sato   | Transactions      | 2026
3  | Chen Yu      | Joins in depth    | 2025
4  | Dalia Haddad | NULL              | NULL
(7 rows)
```

One query, one round trip, every row you needed. The `LEFT JOIN` is doing
real work: author 4 appears with a null title rather than vanishing, which is
what the loop version produced too.

The cost of a join is **duplication**. The author's name is repeated once per
book, and with two child collections it gets worse:

```sql
SELECT a.name, b.title, 'book' AS kind FROM authors a JOIN books b ON b.author_id = a.id
WHERE a.id = 2;
```

```output
name       | title            | kind
-----------+------------------+-----
Bruno Sato | Window functions | book
Bruno Sato | Normalisation    | book
Bruno Sato | Transactions     | book
(3 rows)
```

Three rows for one author. Add a second collection — say reviews — and you
get a **cross product**: three books × four reviews is twelve rows to carry
seven facts. That is when the join stops being the right answer.

## Fix 2: two queries with IN

```sql
SELECT id, name FROM authors ORDER BY id;

SELECT author_id, id, title FROM books
WHERE author_id IN (1, 2, 3, 4)
ORDER BY author_id, id;
```

```output
id | name
---+-------------
1  | Ada Okoye
2  | Bruno Sato
3  | Chen Yu
4  | Dalia Haddad
(4 rows)

author_id | id | title
----------+----+------------------
1         | 1  | Indexes explained
1         | 2  | Query plans
2         | 3  | Window functions
2         | 4  | Normalisation
2         | 5  | Transactions
3         | 6  | Joins in depth
(6 rows)
```

Two queries regardless of how many authors there are. The application groups
the second result by `author_id` and attaches each list to its author — which
is exactly what every ORM's prefetch does internally.

```text
N+1            1 + N queries      grows with the data
join           1 query            duplicates the parent row
IN batch       2 queries          no duplication, grouping in the app
```

Two caveats on the `IN` list:

Databases have a parameter limit — 32,766 on PostgreSQL, 999 by default on
older SQLite builds — so a batch of 50,000 ids has to be chunked. Chunking
into 1,000s turns 50,000 queries into 50, which is still the whole win.

And a very long `IN` list defeats the plan cache, because each distinct list
length is a different query text. That is a real cost on hot paths, and the
usual answer is a temporary table or a fixed-size padded list.

## Fix 3: one query, aggregated

Often the loop only needed a count or a total, in which case neither fix
above is necessary.

```sql
SELECT a.id, a.name, COUNT(b.id) AS books, MAX(b.year) AS latest
FROM authors AS a
LEFT JOIN books AS b ON b.author_id = a.id
GROUP BY a.id, a.name
ORDER BY a.id;
```

```output
id | name         | books | latest
---+--------------+-------+-------
1  | Ada Okoye    | 2     | 2025
2  | Bruno Sato   | 3     | 2026
3  | Chen Yu      | 1     | 2025
4  | Dalia Haddad | 0     | NULL
(4 rows)
```

The original loop printed `author.name, len(books)` — so it never needed the
book rows at all. It fetched six rows across four round trips to produce four
numbers.

**Check what the loop actually uses before reaching for a prefetch.** A
surprising share of N+1 problems are really "we fetched a collection to call
`.length` on it".

## Fix 4: window functions, for top-N-per-group

The hardest N+1 to spot is the one where the loop fetches "the latest 2 books
per author", because there is no single-query version using `LIMIT`.

```sql
SELECT author_id, title, year
FROM (
    SELECT author_id, title, year,
           ROW_NUMBER() OVER (PARTITION BY author_id ORDER BY year DESC, id DESC) AS rn
    FROM books
)
WHERE rn <= 2
ORDER BY author_id, rn;
```

```output
author_id | title             | year
----------+-------------------+-----
1         | Query plans       | 2025
1         | Indexes explained | 2024
2         | Transactions      | 2026
2         | Normalisation     | 2026
3         | Joins in depth    | 2025
(5 rows)
```

One query for a result that otherwise needs one `LIMIT 2` query per author.
This is the single most useful thing window functions do for performance, and
it is covered in full in block F.

## Spotting it

```text
Log the query COUNT per request, not just the total time.

  /authors                 5 queries   with 4 authors
  /authors                41 queries   with 40 authors    <- N+1

A count that scales with the data is the signature. Total time will not
show it until production.
```

```text
ORM                 what to look for          the fix
------------------  ------------------------  -----------------------------
Django              a loop over a related set  select_related / prefetch_related
Rails               N queries in the log       includes(:books)
SQLAlchemy          lazy='select' relations    selectinload / joinedload
Hibernate           FetchType.LAZY in a loop   JOIN FETCH / @BatchSize
```

Note the two kinds of fix in that column. `select_related` and `joinedload`
emit a **join**; `prefetch_related` and `selectinload` emit a **second query
with `IN`**. They are fixes 1 and 2 from this page, and the choice between
them is the same choice: one collection or several.

## Why it works

A query has two costs, and they do not scale together. The **work** is
finding and returning rows, which is proportional to how many rows you want.
The **overhead** is a round trip, a parse, a plan lookup and a result
assembly, which is a fixed charge per statement no matter how small it is.

N+1 holds the work constant and multiplies the overhead by N. That is why no
amount of indexing helps: the index makes each query's work smaller, and the
work was never the problem. It is also why the problem is invisible locally —
overhead is dominated by network latency, and there is no network.

The fixes all do the same thing, which is to make the number of statements
independent of the number of rows. A join does it by expressing the
relationship in the query. A batched `IN` does it by asking one question
about many keys. An aggregate does it by moving the computation to where the
data is.

And that reveals the shape of the general rule, which outlives any particular
ORM: **a loop containing a query is a query whose cost you do not control.**
Each iteration looks cheap because it is cheap; the loop is the expensive
part, and nothing in the SQL says so.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Adding an index to fix N+1 | Each query gets faster; there are still N of them | Reduce the **number** of queries |
| Joining to fix every case | Several child collections give a cross product | Separate batched queries |
| Fetching a collection to count it | All the rows, to produce one number | An aggregate, or a counter cache |
| Chunking an `IN` list one row at a time | N+1 wearing a hat | Chunk into thousands |
| Measuring total request time only | Hides the growth pattern | Count the queries |
| Fixing the one your profiler found | They come in clusters — a nested loop is N×M | Look for the others |

## Practice

<details><summary>Turn a three-level N+1 into two queries.</summary>

```sql setup
CREATE TABLE teams (
    id   INTEGER PRIMARY KEY,
    name TEXT NOT NULL
) STRICT;

CREATE TABLE members (
    id      INTEGER PRIMARY KEY,
    team_id INTEGER NOT NULL REFERENCES teams(id),
    name    TEXT    NOT NULL
) STRICT;

CREATE TABLE commits_made (
    id        INTEGER PRIMARY KEY,
    member_id INTEGER NOT NULL REFERENCES members(id),
    sha       TEXT    NOT NULL,
    added     INTEGER NOT NULL
) STRICT;

CREATE INDEX idx_members_team    ON members(team_id);
CREATE INDEX idx_commits_member  ON commits_made(member_id);

INSERT INTO teams (id, name) VALUES (1, 'Platform'), (2, 'Design');
INSERT INTO members (id, team_id, name) VALUES
    (1, 1, 'Ada'), (2, 1, 'Bruno'), (3, 2, 'Chen'), (4, 2, 'Dalia');
INSERT INTO commits_made (id, member_id, sha, added) VALUES
    (1, 1, 'a1', 40), (2, 1, 'a2', 12), (3, 2, 'b1', 88),
    (4, 3, 'c1', 5),  (5, 3, 'c2', 61), (6, 3, 'c3', 7);
```

The naive code is a nested loop — 1 + 2 + 4 = 7 queries for a page showing
two teams:

```text
teams = SELECT * FROM teams                              1
for team in teams:
    members = SELECT * FROM members WHERE team_id = ?     2
    for member in members:
        commits = SELECT * FROM commits_made
                  WHERE member_id = ?                    4
```

With 50 teams of 10 people that is 1 + 50 + 500 = 551 queries. The
report it produces is lines added per team, which is one number per team.

So the first question is what the loops actually need — and the answer is an
aggregate across all three tables:

```sql
SELECT t.id, t.name,
       COUNT(DISTINCT m.id) AS people,
       COUNT(c.id)          AS commits,
       COALESCE(SUM(c.added), 0) AS lines_added
FROM teams AS t
LEFT JOIN members      AS m ON m.team_id = t.id
LEFT JOIN commits_made AS c ON c.member_id = m.id
GROUP BY t.id, t.name
ORDER BY lines_added DESC;
```

```output
id | name     | people | commits | lines_added
---+----------+--------+---------+------------
1  | Platform | 2      | 3       | 140
2  | Design   | 2      | 3       | 73
(2 rows)
```

551 queries down to 1. Note `COUNT(DISTINCT m.id)` rather than `COUNT(m.id)`:
the join duplicates each member once per commit, so a plain count reports 3
and 4 people on two teams that have 2 each.

That is the tax a join charges for collapsing the loops, and `DISTINCT` is
how you pay it. Miss it and you get a plausible, wrong number — the kind that
survives review because nobody counts the staff by hand.

If the page genuinely needs the detail rows, the two-query form:

```sql
SELECT id, name FROM teams ORDER BY id;

SELECT m.team_id, m.id AS member_id, m.name,
       COUNT(c.id)               AS commits,
       COALESCE(SUM(c.added), 0) AS lines_added
FROM members AS m
LEFT JOIN commits_made AS c ON c.member_id = m.id
WHERE m.team_id IN (1, 2)
GROUP BY m.team_id, m.id, m.name
ORDER BY m.team_id, m.id;
```

```output
id | name
---+---------
1  | Platform
2  | Design
(2 rows)

team_id | member_id | name  | commits | lines_added
--------+-----------+-------+---------+------------
1       | 1         | Ada   | 2       | 52
1       | 2         | Bruno | 1       | 88
2       | 3         | Chen  | 3       | 73
2       | 4         | Dalia | 0       | 0
(4 rows)
```

Two queries, and two is the number whatever the data does. The application
groups the second result by `team_id`.

The deeper point is in the first fix rather than the second. The nested loop
was fetching 6 commit rows to produce 2 numbers, and the real saving came
from noticing that — not from making the 551 queries faster.

</details>

:::keypoints
- N+1 is a query count problem, not a query speed problem.
- Indexes make each query faster and leave the count untouched.
- One child collection: join. Several: separate queries batched with `IN`.
- Counts and totals should be aggregated in SQL, never by fetching rows.
- Count queries per request in development; the number is the symptom.
:::
