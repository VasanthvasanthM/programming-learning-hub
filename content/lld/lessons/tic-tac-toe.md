---
title: Design tic-tac-toe
description: The question hidden in a trivial game: detect a win in constant time per move instead of scanning the board, and make the same code work for any board size.
kind: lesson
track: lld
block: Design problems
order: 36
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Keep a running count per row, column and diagonal — plus one for X, minus one for O — and a line is won when a count reaches plus or minus n. That makes win detection constant time per move rather than a scan of the board, and the same code works for any board size.
faq:
  - question: Why not just check the board after each move?
    answer: For a three by three board it does not matter. The question exists because the counting version is constant time per move and generalises to n by n without changing a line, and an interviewer wants to see whether you reach for it.
  - question: Why plus one and minus one instead of two counters?
    answer: Because one signed integer per line holds both players. A row reaching plus n means X owns it, minus n means O does, and a row containing both can never reach either bound.
  - question: Where does the move validation belong?
    answer: On the board, which owns the cells. The game owns whose turn it is. Putting bounds checks in the game means every future caller has to repeat them.
  - question: What is the usual extension question?
    answer: Make it n in a row on a larger board, like Connect Four or Gomoku. The running counts stop being enough, because a winning line no longer has to span the whole board.
---

Keep a running signed count per row, column and diagonal — plus one for X, minus
one for O. A line is won when a count reaches plus or minus `n`.

On this page you will learn:

- why one signed integer per line holds both players
- why win detection is constant time per move rather than a scan
- which object owns move validation, and which owns whose turn it is
- exactly what breaks when the win condition stops spanning the board

:::syntax
```python
rows[r]  += +1 if mark is Mark.X else -1
cols[c]  += +1 if mark is Mark.X else -1
# won when abs(count) == n
```

A row reaching `+n` means X owns it, `-n` means O does — and a row containing
both marks can never reach either bound.
:::

| What is actually graded | The answer |
| --- | --- |
| How a win is detected | Running counts, updated on each move: constant time, and the same code for any board size |
| Why signed rather than two counters | One integer per line holds both players, and mixed lines are self-cancelling |
| Who validates a move | The board, which owns the cells. The game owns whose turn it is |
| What makes undo and replay possible | Storing the move list and deriving the board — the same reasoning as derived balances |

:::note
`place` returns the outcome rather than setting a flag. That is what keeps the
board free of turn logic: the game asks "what happened" and decides what it
means.
:::

## Clarify first

| Ask | Why it matters |
| --- | --- |
| What size board, and how many in a row to win? | The whole question. Three in a row on three by three is the special case where a winning line always spans the board — which is exactly what makes the counting trick work |
| Two players, or is one a computer? | An opponent needs a move-selection strategy behind an interface. It does not change the board |
| Does the game need undo or replay? | If yes, store the move list and derive the board from it |
| Is the board square? | Assume yes, and say that you are assuming it |

## Entities and relationships

```text
  +------------------+ o-- 1  +--------------------+
  |      Game        |------->|       Board        |
  +------------------+        +--------------------+
  | players: (Mark,  |        | n                  |
  |           Mark)  |        | cells: {(r,c):Mark}|
  | turn: int        |        | rows[], cols[]     |
  | outcome          |        | diag, anti         |
  | play(row, col)   |        | place(r, c, mark)  |
  +------------------+        |   -> Outcome       |
          |  o-- 1            +--------------------+
          v
  +------------------+        +--------------------+
  |      Mark        |        |      Outcome       |
  |     <<enum>>     |        |      <<enum>>      |
  |      X, O        |        | IN_PROGRESS        |
  +------------------+        | WIN, DRAW          |
                              +--------------------+
```

The split is worth stating because interviewers listen for it: **the board owns
the cells and whether a line is complete; the game owns whose turn it is and
whether the game has ended.** A board does not know about turns, so it can be
used by a solver exploring hypothetical positions, and a game does not know how
a win is detected, so the detection can change.

## Why it works — a signed count per line

```python
from dataclasses import dataclass
from enum import Enum


class Mark(Enum):
    X = "X"
    O = "O"


class Outcome(Enum):
    IN_PROGRESS = "in progress"
    WIN = "win"
    DRAW = "draw"


class Board:
    """n x n. Win detection is O(1) per move, not a scan of the board."""

    def __init__(self, n: int) -> None:
        self.n = n
        self.cells: dict[tuple[int, int], Mark] = {}
        # +1 for X, -1 for O. A line is won when its count reaches +n or -n,
        # and a line holding both marks can never reach either bound.
        self.rows = [0] * n
        self.cols = [0] * n
        self.diag = 0
        self.anti = 0

    def place(self, row: int, col: int, mark: Mark) -> Outcome:
        if not (0 <= row < self.n and 0 <= col < self.n):
            raise ValueError(f"({row}, {col}) is off the board")
        if (row, col) in self.cells:
            taken = self.cells[(row, col)].value
            raise ValueError(f"({row}, {col}) is taken by {taken}")

        self.cells[(row, col)] = mark
        delta = 1 if mark is Mark.X else -1
        self.rows[row] += delta
        self.cols[col] += delta
        if row == col:
            self.diag += delta
        if row + col == self.n - 1:
            self.anti += delta

        target = self.n * delta
        if target in (self.rows[row], self.cols[col], self.diag, self.anti):
            return Outcome.WIN
        if len(self.cells) == self.n * self.n:
            return Outcome.DRAW
        return Outcome.IN_PROGRESS

    def render(self) -> str:
        return "\n".join(
            " ".join(
                self.cells[(r, c)].value if (r, c) in self.cells else "."
                for c in range(self.n)
            )
            for r in range(self.n)
        )


@dataclass
class Game:
    board: Board
    players: tuple[Mark, Mark] = (Mark.X, Mark.O)
    turn: int = 0
    outcome: Outcome = Outcome.IN_PROGRESS

    def play(self, row: int, col: int) -> str:
        if self.outcome is not Outcome.IN_PROGRESS:
            return f"game over: {self.outcome.value}"
        mark = self.players[self.turn % 2]
        self.outcome = self.board.place(row, col, mark)
        self.turn += 1
        if self.outcome is Outcome.WIN:
            return f"{mark.value} wins on move {self.turn}"
        if self.outcome is Outcome.DRAW:
            return "draw"
        return f"{mark.value} -> ({row}, {col})"


game = Game(Board(3))
for row, col in [(0, 0), (1, 1), (0, 1), (2, 2), (0, 2)]:
    print(game.play(row, col))
print(game.board.render())
print(game.play(1, 0))

taken = Game(Board(3))
taken.play(0, 0)
try:
    taken.play(0, 0)
except ValueError as error:
    print("rejected:", error)

print()
print("same code, 4x4, won on the anti-diagonal:")
big = Game(Board(4))
for row, col in [(0, 3), (0, 0), (1, 2), (1, 0), (2, 1), (2, 0), (3, 0)]:
    print(big.play(row, col))
```

```output
X -> (0, 0)
O -> (1, 1)
X -> (0, 1)
O -> (2, 2)
X wins on move 5
X X X
. O .
. . O
game over: win
rejected: (0, 0) is taken by X

same code, 4x4, won on the anti-diagonal:
X -> (0, 3)
O -> (0, 0)
X -> (1, 2)
O -> (1, 0)
X -> (2, 1)
O -> (2, 0)
X wins on move 7
```

Three things in there are the answer to the actual question.

**No loop looked at the board to find the win.** `place` touches at most four
integers and compares four values, whatever the board size. The scanning version
is eight lines of nested loops for three by three and has to be rewritten to
generalise; this one did not change at all between the 3x3 game and the 4x4
one below it.

**One signed counter holds both players.** `rows[0]` went 1, 1, 2, 2, 3 as X
filled the top row. Had O played there, it would have moved back towards zero,
and a row containing both marks can never reach `+n` or `-n`. Two separate
counters per line would work and would be twice the state for no gain.

**The invalid move was rejected by the board, not the game.** `(0, 0) is taken by
X` comes from the object that owns the cells. Put that check in `Game` and the
next caller — a solver, a replay, a test fixture — has to repeat it.

## Key method signatures

```text
  Board.place(row: int, col: int, mark: Mark) -> Outcome
  Board.render() -> str
  Game.play(row: int, col: int) -> str
  Player.choose(board: Board) -> tuple[int, int]      # for a computer opponent
```

`place` returning the outcome rather than setting a flag is what keeps the board
free of turn logic. The game asks "what happened", and decides what that means.

## Concurrency concerns

A two-player local game has none, and saying so briefly is the right answer. An
online version has exactly one real problem.

| The concern | The answer |
| --- | --- |
| Two players submitting a move at once | Turn order is the invariant, so make the move conditional on the turn number: `UPDATE games SET board = :board, turn = :turn + 1 WHERE id = :id AND turn = :turn`. No row changed means somebody moved first |
| Locking the game while a player thinks | Never. A lock held across a human decision is held for minutes — **the turn number is the lock** |
| Reconnection | Keep the move list rather than just the final grid, so the board is derived — which gives replay and undo for free |

## The same design in Java

```java
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class TicTacToeDemo {

    enum Mark { X, O }

    /**
     * The label is not decoration. Without overriding toString(), string
     * concatenation prints the constant name -- "game over: WIN" -- and any
     * text a user reads is then tied to the identifier you happened to choose.
     */
    enum Outcome {
        IN_PROGRESS("in progress"), WIN("win"), DRAW("draw");

        private final String label;

        Outcome(String label) { this.label = label; }

        @Override
        public String toString() { return label; }
    }

    record Cell(int row, int col) {}

    static final class Board {
        final int n;
        private final Map<Cell, Mark> cells = new HashMap<>();
        private final int[] rows;
        private final int[] cols;
        private int diag = 0;
        private int anti = 0;

        Board(int n) {
            this.n = n;
            this.rows = new int[n];
            this.cols = new int[n];
        }

        Outcome place(int row, int col, Mark mark) {
            if (row < 0 || row >= n || col < 0 || col >= n) {
                throw new IllegalArgumentException("(" + row + ", " + col + ") is off the board");
            }
            Cell cell = new Cell(row, col);
            if (cells.containsKey(cell)) {
                throw new IllegalArgumentException(
                    "(" + row + ", " + col + ") is taken by " + cells.get(cell));
            }

            cells.put(cell, mark);
            int delta = mark == Mark.X ? 1 : -1;
            rows[row] += delta;
            cols[col] += delta;
            if (row == col) { diag += delta; }
            if (row + col == n - 1) { anti += delta; }

            int target = n * delta;
            if (rows[row] == target || cols[col] == target
                    || diag == target || anti == target) {
                return Outcome.WIN;
            }
            return cells.size() == n * n ? Outcome.DRAW : Outcome.IN_PROGRESS;
        }

        String render() {
            StringBuilder out = new StringBuilder();
            for (int r = 0; r < n; r++) {
                if (r > 0) { out.append("\n"); }
                for (int c = 0; c < n; c++) {
                    if (c > 0) { out.append(" "); }
                    Mark mark = cells.get(new Cell(r, c));
                    out.append(mark == null ? "." : mark.toString());
                }
            }
            return out.toString();
        }
    }

    static final class Game {
        final Board board;
        private final Mark[] players = {Mark.X, Mark.O};
        private int turn = 0;
        private Outcome outcome = Outcome.IN_PROGRESS;

        Game(Board board) { this.board = board; }

        String play(int row, int col) {
            if (outcome != Outcome.IN_PROGRESS) {
                return "game over: " + outcome;
            }
            Mark mark = players[turn % 2];
            outcome = board.place(row, col, mark);
            turn++;
            if (outcome == Outcome.WIN) { return mark + " wins on move " + turn; }
            if (outcome == Outcome.DRAW) { return "draw"; }
            return mark + " -> (" + row + ", " + col + ")";
        }
    }

    public static void main(String[] args) {
        Game game = new Game(new Board(3));
        for (Cell move : List.of(new Cell(0, 0), new Cell(1, 1), new Cell(0, 1),
                                 new Cell(2, 2), new Cell(0, 2))) {
            System.out.println(game.play(move.row(), move.col()));
        }
        System.out.println(game.board.render());
        System.out.println(game.play(1, 0));

        Game taken = new Game(new Board(3));
        taken.play(0, 0);
        try {
            taken.play(0, 0);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }

        System.out.println();
        System.out.println("same code, 4x4, won on the anti-diagonal:");
        Game big = new Game(new Board(4));
        for (Cell move : List.of(new Cell(0, 3), new Cell(0, 0), new Cell(1, 2),
                                 new Cell(1, 0), new Cell(2, 1), new Cell(2, 0),
                                 new Cell(3, 0))) {
            System.out.println(big.play(move.row(), move.col()));
        }
    }
}
```

```output
X -> (0, 0)
O -> (1, 1)
X -> (0, 1)
O -> (2, 2)
X wins on move 5
X X X
. O .
. . O
game over: win
rejected: (0, 0) is taken by X

same code, 4x4, won on the anti-diagonal:
X -> (0, 3)
O -> (0, 0)
X -> (1, 2)
O -> (1, 0)
X -> (2, 1)
O -> (2, 0)
X wins on move 7
```

The `Cell` record is the Java equivalent of Python's tuple key, and the reason it
is a record rather than a plain class is the same as on the ATM page: `equals`
and `hashCode` come for free, so it works as a `HashMap` key with no boilerplate
and no chance of the classic bug where a key class overrides `equals` and forgets
`hashCode`.

`game.board.render()` reaching into a public field is a shortcut for the
demonstration. Production code would expose a read-only view rather than the board
itself, because a caller holding the board can call `place` on it and bypass the
turn order entirely.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Scanning the whole board after every move | Harmless at three by three, and the reason the question is asked at all | Running counts per row, column and diagonal |
| Two counters per line instead of one signed count | Twice the state, and mixed lines still need a special case | One signed integer: `+n` is X, `-n` is O, and mixed can reach neither |
| Putting bounds checks in the game | Every future caller has to repeat them | Validation belongs on the board, which owns the cells |
| Letting the board know whose turn it is | Turn logic and cell logic change for different reasons | `place` returns an outcome; the game decides what it means |
| Storing only the final grid | No undo, no replay, and nothing to reconstruct after a reconnection | Store the move list and derive the board |
| Holding a lock across a player's thinking time | A lock held for minutes | Make the move conditional on the turn number |

## The extension question

**"Now it is five in a row on a nineteen by nineteen board. What breaks?"**

The counting trick, and saying so immediately is the right first move. It works
only because a winning line in tic-tac-toe spans the whole board, so "this row
has n of my marks" and "I have a winning line" are the same statement. With five
in a row on nineteen by nineteen they are not: five in the middle of a row wins
and the row count is only five out of nineteen.

The replacement keeps the spirit and changes the scope. After placing at
`(r, c)`, walk outwards from that cell in each of the four directions —
horizontal, vertical, and the two diagonals — counting consecutive matching
marks on both sides. The move just played must be part of any new winning line,
so there is nothing else to check. That is at most `4 × 2 × (k − 1)` cell reads,
where `k` is the number in a row, which is constant in the board size and makes
the check independent of how large the board grows.

The detail worth volunteering: this is also how you support Connect Four, which
is the same win condition with gravity — the only difference is that the column
chooses the row, so `place(col)` replaces `place(row, col)`. Keeping win
detection on the board, rather than in the game, is what makes that a new board
class instead of a rewrite.

:::keypoints
- One signed count per row, column and diagonal: `+1` for X, `-1` for O, won at `±n`.
- A line holding both marks can never reach either bound, which is why one integer is enough.
- Win detection is constant time per move and unchanged for any board size.
- The board owns the cells and validation; the game owns whose turn it is.
- Store the move list and derive the board — that is undo, replay and reconnection for free.
- The counting trick works only because a winning line spans the board; five in a row on a large board needs an outward walk from the cell just played.
:::
