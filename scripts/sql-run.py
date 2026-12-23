"""
Execute a .sql file against an in-memory SQLite database and print results.

Called by scripts/verify-examples.js so that a ```sql block followed by an
```output block is a CLAIM, checked on every build exactly like Python and
JavaScript examples. Without this, SQL pages would be the one track on the
site whose examples nobody had run.

Usage:
    python sql-run.py <file.sql> [<setup.sql> ...]

Every setup file is executed first and silently; only the main file's output
is printed. Statements are split with sqlite3.complete_statement, which is
SQLite's own tokenizer, so a semicolon inside a string literal does not split
a statement the way a naive split(";") would.

Transactions: the connection runs in autocommit mode, so BEGIN, COMMIT,
ROLLBACK and SAVEPOINT in a page do exactly what they would in a real client.
A page that leaves a transaction open simply loses the uncommitted work when
the in-memory database is discarded, which is also what a disconnect does.

Row order: SQLite does not promise an order without ORDER BY. Pages are
written to use ORDER BY wherever the order is part of the point, and this
runner does nothing to impose one — a page that relies on an accidental
order should be fragile, because the reader's database will be too.
"""

import sqlite3
import sys


def statements(text):
    """Split SQL into complete statements, respecting strings and comments."""
    buffer = ""
    for line in text.splitlines(True):
        buffer += line
        if sqlite3.complete_statement(buffer):
            statement = buffer.strip()
            if statement:
                yield statement
            buffer = ""
    tail = buffer.strip()
    if tail:
        yield tail


def render(cursor):
    """A result set as an aligned text table, the way a SQL client shows it."""
    rows = cursor.fetchall()
    columns = [description[0] for description in cursor.description]

    cells = [["NULL" if value is None else str(value) for value in row] for row in rows]
    widths = [len(column) for column in columns]
    for row in cells:
        for index, value in enumerate(row):
            widths[index] = max(widths[index], len(value))

    lines = [" | ".join(c.ljust(widths[i]) for i, c in enumerate(columns)).rstrip()]
    lines.append("-+-".join("-" * width for width in widths))
    for row in cells:
        lines.append(" | ".join(v.ljust(widths[i]) for i, v in enumerate(row)).rstrip())
    lines.append(f"({len(rows)} row{'' if len(rows) == 1 else 's'})")
    return "\n".join(lines)


def main():
    target = sys.argv[1]
    setups = sys.argv[2:]

    connection = sqlite3.connect(":memory:")
    # Hand transaction control to the SQL itself. Python's sqlite3 defaults to
    # opening an implicit transaction before DML, which makes an explicit
    # BEGIN fail with "cannot start a transaction within a transaction" — so
    # without this a page about transactions could not run its own examples,
    # and every other page was being executed under a transaction boundary no
    # real client would have used.
    connection.isolation_level = None
    connection.execute("PRAGMA foreign_keys = ON")

    for path in setups:
        with open(path, encoding="utf-8") as handle:
            for statement in statements(handle.read()):
                try:
                    connection.execute(statement)
                except sqlite3.Error as error:
                    # A broken setup must fail loudly and on its own terms. An
                    # uncaught exception here puts a Python traceback into the
                    # page's expected-output block, which then VERIFIES -- the
                    # traceback becomes the documented result of the example.
                    print(f"Setup error in {path}: {error}", file=sys.stderr)
                    raise SystemExit(2)

    with open(target, encoding="utf-8") as handle:
        sql = handle.read()

    printed = 0
    for statement in statements(sql):
        try:
            cursor = connection.execute(statement)
        except sqlite3.Error as error:
            # Match the shape a command-line client prints, so the page shows
            # a reader what they will actually see. Execution CONTINUES, like
            # sqlite3 with `.bail off` and psql with ON_ERROR_STOP unset —
            # which is what lets a page show the state a failed statement left
            # behind instead of only the message.
            if printed:
                print()
            print(f"Error: {error}")
            printed += 1
            continue
        if cursor.description is not None:
            if printed:
                print()
            print(render(cursor))
            printed += 1


main()
