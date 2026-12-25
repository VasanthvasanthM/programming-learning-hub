---
title: Top N per category
description: Filling a best-sellers rail with the top products in each category, why LIMIT cannot do it, and what to do when a tie lands exactly on the cut-off.
kind: lesson
track: sql
block: J · Interview queries
order: 77
runtime: sql
version: SQLite 3
tested: yes
reviewed: 2026-12-25
answer: Number the rows inside each category with ROW_NUMBER() OVER (PARTITION BY category ORDER BY measure DESC), then filter to the first N in an outer query. LIMIT cannot do this because it caps the whole result, not each group.
faq:
  - question: Why can't I just use LIMIT?
    answer: LIMIT truncates the final result set, so it returns N rows in total rather than N per category. One busy category would fill the whole rail and the others would get nothing.
  - question: ROW_NUMBER, RANK or DENSE_RANK?
    answer: ROW_NUMBER when the rail has a fixed number of tiles, because it guarantees exactly N. RANK returns more than N when a tie straddles the cut-off, which is honest but breaks a fixed grid.
  - question: Why does my tie-break change between runs?
    answer: Because the ORDER BY is not a total order. Two rows with the same measure can be numbered either way, so end the ORDER BY with a unique column such as the product id.
  - question: How do I keep categories that have fewer than N products?
    answer: They are already kept — they just return fewer rows. If the grid needs exactly N tiles, generate the slot numbers and LEFT JOIN the ranking onto them.
---

**Difficulty: Medium** · Needs: `PARTITION BY`, a derived table

Every category page on the storefront opens with a best-sellers rail. The rail
is a fixed grid, and the query that fills it runs once an hour.

## The problem

| Rule | Why it is there |
| --- | --- |
| Up to two products per category | The rail is two tiles wide |
| Ranked by revenue | Merchandising is paid on revenue, not units |
| Deterministic | The rail must not reshuffle between refreshes |
| Short categories still render | A category with one product shows one tile, not a broken grid |

## The data

The [sample database](/sql/the-sample-database/) has six products in three
categories. That is too shallow to show the pattern: a top-two of two is
every row. So this page reads the merchandising rollup the storefront itself
queries:

```sql setup
CREATE TABLE catalogue_sales (
    product   TEXT    NOT NULL,
    category  TEXT    NOT NULL,
    units     INTEGER NOT NULL,
    revenue   REAL    NOT NULL,
    PRIMARY KEY (product)
);

INSERT INTO catalogue_sales (product, category, units, revenue) VALUES
    ('Standing desk',   'Furniture',   12, 3840.00),
    ('Office chair',    'Furniture',    9, 2160.00),
    ('Desk lamp',       'Furniture',   46, 2093.00),
    ('Monitor riser',   'Furniture',   21,  630.00),
    ('Mechanical keys', 'Peripherals', 31, 3410.00),
    ('Mouse',           'Peripherals', 88, 2464.00),
    ('Webcam',          'Peripherals', 16, 2464.00),
    ('Headset',         'Peripherals', 11,  869.00),
    ('Monitor 27in',    'Displays',    14, 3360.00),
    ('Monitor 34in',    'Displays',     6, 2340.00),
    ('Monitor arm',     'Displays',    23, 1730.75),
    ('USB-C cable',     'Cables',      64,  832.00);
```

```sql
SELECT category, product, units, revenue
FROM catalogue_sales
ORDER BY category, revenue DESC;
```

```output
category    | product         | units | revenue
------------+-----------------+-------+--------
Cables      | USB-C cable     | 64    | 832.0
Displays    | Monitor 27in    | 14    | 3360.0
Displays    | Monitor 34in    | 6     | 2340.0
Displays    | Monitor arm     | 23    | 1730.75
Furniture   | Standing desk   | 12    | 3840.0
Furniture   | Office chair    | 9     | 2160.0
Furniture   | Desk lamp       | 46    | 2093.0
Furniture   | Monitor riser   | 21    | 630.0
Peripherals | Mechanical keys | 31    | 3410.0
Peripherals | Mouse           | 88    | 2464.0
Peripherals | Webcam          | 16    | 2464.0
Peripherals | Headset         | 11    | 869.0
(12 rows)
```

Three things in there will matter. Mouse and Webcam are tied on revenue at
2464. Cables holds one product. And units and revenue do not agree about
which product is best.

:::syntax
```sql
SELECT category, product, revenue FROM (
    SELECT category, product, revenue,
           ROW_NUMBER() OVER (
               PARTITION BY category ORDER BY revenue DESC
           ) AS slot
    FROM catalogue_sales
) WHERE slot <= 2;
```

"Number the rows inside each category, then keep the first N."
:::

## Why LIMIT cannot do it

```sql
SELECT category, product, revenue
FROM catalogue_sales
ORDER BY category, revenue DESC
LIMIT 2;
```

```output
category | product      | revenue
---------+--------------+--------
Cables   | USB-C cable  | 832.0
Displays | Monitor 27in | 3360.0
(2 rows)
```

Two rows for the whole storefront. `LIMIT` truncates the final result set; it
has no idea the rows belong to groups.

Sorting by revenue first makes it worse, not better:

```sql
SELECT category, product, revenue
FROM catalogue_sales
ORDER BY revenue DESC
LIMIT 8;
```

```output
category    | product         | revenue
------------+-----------------+--------
Furniture   | Standing desk   | 3840.0
Peripherals | Mechanical keys | 3410.0
Displays    | Monitor 27in    | 3360.0
Peripherals | Mouse           | 2464.0
Peripherals | Webcam          | 2464.0
Displays    | Monitor 34in    | 2340.0
Furniture   | Office chair    | 2160.0
Furniture   | Desk lamp       | 2093.0
(8 rows)
```

Eight rows, and Cables is not among them. Furniture takes three of the eight
while a whole category gets no tile at all. No value of `LIMIT` fixes this,
because the quantity being limited is the wrong one.

## The answer

```sql
SELECT category, product, revenue, slot
FROM (
    SELECT category, product, revenue,
           ROW_NUMBER() OVER (
               PARTITION BY category ORDER BY revenue DESC, product
           ) AS slot
    FROM catalogue_sales
)
WHERE slot <= 2
ORDER BY category, slot;
```

```output
category    | product         | revenue | slot
------------+-----------------+---------+-----
Cables      | USB-C cable     | 832.0   | 1
Displays    | Monitor 27in    | 3360.0  | 1
Displays    | Monitor 34in    | 2340.0  | 2
Furniture   | Standing desk   | 3840.0  | 1
Furniture   | Office chair    | 2160.0  | 2
Peripherals | Mechanical keys | 3410.0  | 1
Peripherals | Mouse           | 2464.0  | 2
(7 rows)
```

Seven rows: two for each of three categories, one for Cables. Every category
is represented, and no category can crowd out another.

The filter has to be in an outer query. Window functions are computed after
`WHERE`, so `WHERE ROW_NUMBER() OVER (…) <= 2` is a syntax error rather than
a shortcut:

```sql
SELECT category, product
FROM catalogue_sales
WHERE ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC) <= 2;
```

```output
Error: misuse of window function ROW_NUMBER()
```

A derived table or a CTE is how you get a second pass to filter in.

## The tie that lands on the cut

Mouse and Webcam both made 2464 in Peripherals, and the rail has one slot
left. The three ranking functions answer differently:

```sql
SELECT product, revenue,
       ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC) AS row_number,
       RANK()       OVER (PARTITION BY category ORDER BY revenue DESC) AS rank,
       DENSE_RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS dense_rank
FROM catalogue_sales
WHERE category = 'Peripherals'
ORDER BY revenue DESC, product;
```

```output
product         | revenue | row_number | rank | dense_rank
----------------+---------+------------+------+-----------
Mechanical keys | 3410.0  | 1          | 1    | 1
Mouse           | 2464.0  | 2          | 2    | 2
Webcam          | 2464.0  | 3          | 2    | 2
Headset         | 869.0   | 4          | 4    | 3
(4 rows)
```

| Function | Rows where `slot <= 2` | Good for |
| --- | --- | --- |
| `ROW_NUMBER` | Exactly 2 | A fixed grid |
| `RANK` | 3 — both tied products | A report that must not hide a tie |
| `DENSE_RANK` | 3 — same here | Ranking by distinct measure values |

`RANK` is the honest answer and the wrong one for a two-tile rail:

```sql
SELECT product, revenue, rank FROM (
    SELECT product, revenue,
           RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS rank
    FROM catalogue_sales WHERE category = 'Peripherals'
)
WHERE rank <= 2
ORDER BY rank, product;
```

```output
product         | revenue | rank
----------------+---------+-----
Mechanical keys | 3410.0  | 1
Mouse           | 2464.0  | 2
Webcam          | 2464.0  | 2
(3 rows)
```

Three products for two tiles. The page either overflows or drops one
arbitrarily in the template, which is the same bug moved somewhere harder to
find.

`ROW_NUMBER` guarantees two — and silently picks which. That choice must be
written down:

```sql
SELECT product, revenue, slot FROM (
    SELECT product, revenue,
           ROW_NUMBER() OVER (
               PARTITION BY category ORDER BY revenue DESC, product
           ) AS slot
    FROM catalogue_sales WHERE category = 'Peripherals'
)
WHERE slot <= 2
ORDER BY slot;
```

```output
product         | revenue | slot
----------------+---------+-----
Mechanical keys | 3410.0  | 1
Mouse           | 2464.0  | 2
(2 rows)
```

`ORDER BY revenue DESC, product` ends in a unique column, so Mouse wins the
tie every run. Without the second term the database may number the two tied
rows either way, and the rail would reshuffle on a refresh for no visible
reason.

:::warning
A `ROW_NUMBER` whose `ORDER BY` is not a total order is not wrong on any one
run. It is unreproducible, which is worse: it passes review and then differs
in production.
:::

## Which measure

Revenue and units rank these products very differently:

```sql
SELECT category,
       MAX(CASE WHEN by_revenue = 1 THEN product END) AS top_by_revenue,
       MAX(CASE WHEN by_units   = 1 THEN product END) AS top_by_units
FROM (
    SELECT category, product,
           ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC, product) AS by_revenue,
           ROW_NUMBER() OVER (PARTITION BY category ORDER BY units   DESC, product) AS by_units
    FROM catalogue_sales
)
GROUP BY category
ORDER BY category;
```

```output
category    | top_by_revenue  | top_by_units
------------+-----------------+-------------
Cables      | USB-C cable     | USB-C cable
Displays    | Monitor 27in    | Monitor arm
Furniture   | Standing desk   | Desk lamp
Peripherals | Mechanical keys | Mouse
(4 rows)
```

Three of the four categories disagree. Furniture's revenue leader is the
standing desk at twelve units; its volume leader is the desk lamp at
forty-six.

Two windows over the same rows, computed in one pass. That is the cheap way
to compare orderings — self-joining the table to itself would cost a second
scan and read far worse.

## Padding a short rail

Cables returns one row, which is correct and still leaves a hole in a
two-tile grid. If the template needs two rows per category, generate them:

```sql
WITH RECURSIVE slots(n) AS (
    SELECT 1 UNION ALL SELECT 2
),
ranked AS (
    SELECT category, product, revenue,
           ROW_NUMBER() OVER (
               PARTITION BY category ORDER BY revenue DESC, product
           ) AS slot
    FROM catalogue_sales
),
categories AS (SELECT DISTINCT category FROM catalogue_sales)
SELECT c.category, s.n AS slot,
       COALESCE(r.product, '—') AS tile,
       r.revenue
FROM categories AS c
CROSS JOIN slots AS s
LEFT JOIN ranked AS r ON r.category = c.category AND r.slot = s.n
ORDER BY c.category, s.n;
```

```output
category    | slot | tile            | revenue
------------+------+-----------------+--------
Cables      | 1    | USB-C cable     | 832.0
Cables      | 2    | —               | NULL
Displays    | 1    | Monitor 27in    | 3360.0
Displays    | 2    | Monitor 34in    | 2340.0
Furniture   | 1    | Standing desk   | 3840.0
Furniture   | 2    | Office chair    | 2160.0
Peripherals | 1    | Mechanical keys | 3410.0
Peripherals | 2    | Mouse           | 2464.0
(8 rows)
```

Eight rows for four categories, always. Cables keeps its second slot with a
placeholder, so the grid renders and the gap is visible rather than silent.

## Why it works

`LIMIT` and `ROW_NUMBER` both cut a result short. They differ in what they
can see.

| | Scope | Knows about groups |
| --- | --- | --- |
| `LIMIT` | The final result set | No |
| `ROW_NUMBER() … PARTITION BY` | One group at a time | Yes |

`PARTITION BY category` restarts the counter at each category boundary. That
restart is the entire mechanism, and everything else on this page is a
consequence of it.

The second idea is clause order. A window function runs after `FROM`,
`WHERE` and `GROUP BY`, because it may need to see the rows those clauses
produced. So a window result cannot be used in the `WHERE` of the same query
— it does not exist yet. Wrapping the query gives the number somewhere to
live before it is filtered.

:::note
This is the same reason you cannot put a window function in `HAVING` either.
The fix is always another level of query, never a different syntax.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `LIMIT 2` on the grouped query | Two rows in total, not two per category | `ROW_NUMBER` with `PARTITION BY` |
| `WHERE ROW_NUMBER() OVER (…) <= 2` | Syntax error — the window has not run yet | Filter in an outer query |
| `PARTITION BY` omitted | One numbering across the whole table, so later categories never reach slot 1 | Add it |
| `ORDER BY` without a unique tie-break | Tied rows numbered either way, so the rail reshuffles | End with a unique column |
| `RANK` where the grid is fixed | More than N rows when a tie straddles the cut | `ROW_NUMBER` |
| Assuming "best" means units | Merchandising and finance read different reports | Name the measure in the column |

## Practice

<details><summary><strong>Medium.</strong> For each category return the top two by revenue, each one's share of its category revenue, and the gap to the product below it.</summary>

Three different scopes again: the row itself, the whole partition, and the
next row down. All three are window functions over the same frame.

```sql
WITH ranked AS (
    SELECT category, product, revenue,
           ROW_NUMBER() OVER (
               PARTITION BY category ORDER BY revenue DESC, product
           ) AS slot,
           ROUND(100.0 * revenue / SUM(revenue) OVER (PARTITION BY category), 1) AS pct_of_category,
           revenue - LEAD(revenue) OVER (
               PARTITION BY category ORDER BY revenue DESC, product
           ) AS gap_below
    FROM catalogue_sales
)
SELECT category, slot, product, revenue, pct_of_category, gap_below
FROM ranked
WHERE slot <= 2
ORDER BY category, slot;
```

```output
category    | slot | product         | revenue | pct_of_category | gap_below
------------+------+-----------------+---------+-----------------+----------
Cables      | 1    | USB-C cable     | 832.0   | 100.0           | NULL
Displays    | 1    | Monitor 27in    | 3360.0  | 45.2            | 1020.0
Displays    | 2    | Monitor 34in    | 2340.0  | 31.5            | 609.25
Furniture   | 1    | Standing desk   | 3840.0  | 44.0            | 1680.0
Furniture   | 2    | Office chair    | 2160.0  | 24.8            | 67.0
Peripherals | 1    | Mechanical keys | 3410.0  | 37.0            | 946.0
Peripherals | 2    | Mouse           | 2464.0  | 26.8            | 0.0
(7 rows)
```

The percentages are still of the **whole** category, not of the two tiles
shown. That is because `WHERE slot <= 2` runs after the windows are computed.
Filter first and Furniture's two tiles would sum to 100%, which would be a
different and much less useful number.

Both blank-looking gaps are in this output and they mean opposite things.
`USB-C cable` shows `NULL`: no product beneath it at all. Mouse shows `0.0`:
a product beneath it on exactly the same revenue, which is Webcam. A report
that renders both as an empty cell has thrown that away.

`SUM(revenue) OVER (PARTITION BY category)` carries no `ORDER BY`, so its
frame is the entire partition. Add an `ORDER BY` and it silently becomes a
running total.

</details>

<details><summary><strong>Hard.</strong> Merchandising wants a single rail per category, choosing the revenue leader unless a product sells at least three times the units for at least half the revenue. Flag which rule fired.</summary>

The rule compares two different rankings of the same group. Both have to be
on the row before the choice can be made.

```sql
WITH scored AS (
    SELECT category, product, units, revenue,
           ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC, product) AS rev_rank,
           MAX(revenue) OVER (PARTITION BY category) AS top_revenue,
           MAX(units)   OVER (PARTITION BY category) AS top_units
    FROM catalogue_sales
),
eligible AS (
    SELECT category, product, units, revenue, rev_rank,
           units   >= 3 * MIN(units) FILTER (WHERE rev_rank = 1) OVER (PARTITION BY category)
             AND revenue >= 0.5 * top_revenue AS volume_pick
    FROM scored
)
SELECT category,
       product,
       units,
       revenue,
       CASE WHEN volume_pick THEN 'volume rule' ELSE 'revenue rule' END AS chosen_by
FROM eligible
WHERE volume_pick OR rev_rank = 1
ORDER BY category, volume_pick DESC, revenue DESC;
```

```output
category    | product         | units | revenue | chosen_by
------------+-----------------+-------+---------+-------------
Cables      | USB-C cable     | 64    | 832.0   | revenue rule
Displays    | Monitor 27in    | 14    | 3360.0  | revenue rule
Furniture   | Desk lamp       | 46    | 2093.0  | volume rule
Furniture   | Standing desk   | 12    | 3840.0  | revenue rule
Peripherals | Mechanical keys | 31    | 3410.0  | revenue rule
(5 rows)
```

Furniture returns two rows, because the desk lamp satisfies the volume rule
while the standing desk is still the revenue leader. The rail takes one, so
the query is not finished — it has surfaced the choice rather than made it.

`FILTER (WHERE …)` restricts which rows an aggregate sees. Combined with
`OVER (PARTITION BY category)` it puts the revenue leader's unit count on
every row of the category. That is what the "three times" comparison needs.
PostgreSQL and SQLite support `FILTER`; on MySQL you would write
`MAX(CASE WHEN rev_rank = 1 THEN units END)` instead.

The honest finish is a second `ROW_NUMBER` over the survivors, preferring the
volume pick:

```sql
WITH scored AS (
    SELECT category, product, units, revenue,
           ROW_NUMBER() OVER (PARTITION BY category ORDER BY revenue DESC, product) AS rev_rank,
           MAX(revenue) OVER (PARTITION BY category) AS top_revenue
    FROM catalogue_sales
),
eligible AS (
    SELECT category, product, units, revenue, rev_rank,
           units >= 3 * MIN(units) FILTER (WHERE rev_rank = 1) OVER (PARTITION BY category)
             AND revenue >= 0.5 * top_revenue AS volume_pick
    FROM scored
),
picked AS (
    SELECT category, product, units, revenue, volume_pick,
           ROW_NUMBER() OVER (
               PARTITION BY category
               ORDER BY volume_pick DESC, revenue DESC, product
           ) AS pick
    FROM eligible
    WHERE volume_pick OR rev_rank = 1
)
SELECT category, product, units, revenue,
       CASE WHEN volume_pick THEN 'volume rule' ELSE 'revenue rule' END AS chosen_by
FROM picked
WHERE pick = 1
ORDER BY category;
```

```output
category    | product         | units | revenue | chosen_by
------------+-----------------+-------+---------+-------------
Cables      | USB-C cable     | 64    | 832.0   | revenue rule
Displays    | Monitor 27in    | 14    | 3360.0  | revenue rule
Furniture   | Desk lamp       | 46    | 2093.0  | volume rule
Peripherals | Mechanical keys | 31    | 3410.0  | revenue rule
(4 rows)
```

Four rows for four categories, and Furniture's tile is now the desk lamp.
Stacking a second `ROW_NUMBER` on the output of the first is the normal way
to apply a preference after a filter. Each CTE does one thing, so the reader
can run them separately.

</details>

:::keypoints
- `LIMIT` caps the result; `PARTITION BY` caps each group. They are not alternatives.
- A window function cannot appear in `WHERE` or `HAVING` — wrap the query and filter outside.
- `ROW_NUMBER` guarantees exactly N; `RANK` keeps every tie and can exceed N.
- End the window's `ORDER BY` with a unique column or the result is unreproducible.
- Naming the measure matters: revenue and units pick different winners.
:::
