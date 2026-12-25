---
title: Design chess
description: One abstraction covers every piece, and legality has two layers. Why pseudo-legal moves are not legal moves, and the make-and-undo that proves a piece is pinned.
kind: lesson
track: lld
block: Design problems
order: 37
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: Every piece reduces to a set of direction vectors plus one flag for whether it slides, so there is no switch on piece type. The part candidates miss is that legality has two layers — geometry first, then the check that your own king is not left exposed, which needs make-move and undo-move.
faq:
  - question: What is the difference between a pseudo-legal and a legal move?
    answer: A pseudo-legal move obeys the geometry of the piece and the occupancy of the board. A legal move also leaves your own king out of check. A pinned rook has many pseudo-legal moves and very few legal ones.
  - question: How do you check legality without copying the board?
    answer: Apply the move, test whether your king is attacked, then undo it. Copying the whole board per candidate move is correct but allocates heavily, and a move generator runs millions of times in any engine.
  - question: Do I need a class per piece?
    answer: You need data per piece and behaviour shared by all of them. Direction vectors plus a sliding flag covers rook, bishop, queen, knight and king. Pawns are the exception and are worth saying so out loud.
  - question: What is the usual extension question?
    answer: Castling, en passant, or promotion — all three are moves that do not fit "piece goes from square to square". The answer is to make a Move an object with its own apply and undo rather than a pair of squares.
---

Every piece reduces to a set of direction vectors plus one flag for whether it
slides, so there is no switch on piece type. Legality then has **two layers**,
and the second one is what candidates miss.

On this page you will learn:

- how direction vectors plus a sliding flag replace a class per piece
- the difference between a pseudo-legal and a legal move
- why legality is tested by make-move and undo-move rather than by copying the board
- why a `Move` has to become an object before castling can exist

:::syntax
```python
ROOK   = (((1, 0), (-1, 0), (0, 1), (0, -1)), True)    # directions, slides
KNIGHT = (((2, 1), (1, 2), (-1, 2), ...),      False)   # directions, steps
```

One loop walks both. Sliding repeats a direction until blocked; stepping takes
it once.
:::

| Layer | Question it answers | What it misses on its own |
| --- | --- | --- |
| Pseudo-legal | Does the move obey the piece's geometry and the board's occupancy? | Pins and discovered checks — a pinned rook has many pseudo-legal moves and very few legal ones |
| Legal | Does it also leave your own king out of check? | Nothing. This is the real answer |

| What is actually graded | The answer |
| --- | --- |
| Whether you need a class per piece | No: data per piece, behaviour shared. Pawns are the exception, and say so out loud |
| That legality is two-layered | Geometry first, then king safety — stopping at geometry is the defining mistake |
| How king safety is tested | Apply the move, test whether the king is attacked, undo it. Never copy the board per candidate |
| How checkmate is defined | "In check and no legal moves" — one line, once legality exists |

## Clarify first

Chess is too large to design completely in an interview, so the first move is to
scope it out loud.

| Ask | Why it matters |
| --- | --- |
| A rules engine, or a playable game? | The rules engine — move generation and legality — is where all the design is. Clocks, draw offers and notation are peripheral |
| Every piece and every special move? | Say you will model the general mechanism and name the exceptions, rather than pretending pawns are simple. Interviewers accept this readily, and it saves ten minutes |
| Is check and checkmate in scope? | Check must be: it is what makes legality two-layered. Checkmate is then one line |
| Will this drive an engine? | If yes, move generation is hot, and make-and-undo beats copying the board — which is what justifies the design |

The code on this page models **king, rook and knight on a real 8x8 board** — one
sliding piece, two stepping pieces, and full check detection. That is enough to
show every decision that matters; bishop and queen are two more direction tuples
with nothing new in them.

## Entities and relationships

```text
  +--------------------+          +----------------------+
  |       Board        |*-- 0..* |     <<abstract>>      |
  +--------------------+-------->|        Piece          |
  | pieces: {Sq: Piece}|          +----------------------+
  | pseudo_legal(sq)   |          | colour               |
  | legal(sq)          |          | sliding: bool        |
  | in_check(colour)   |          | steps() -> vectors   |
  | attacked_by(colour)|          +----------------------+
  +--------------------+             ^       ^        ^
                                     |       |        |
                                   Rook   Knight    King
                                 sliding  stepping  stepping

  +---------------+
  |    Colour     |   WHITE / BLACK, with .other
  |   <<enum>>    |
  +---------------+
```

There is no `Move` class in that drawing and that is a deliberate simplification
the extension question comes back to. There is also no switch on piece type
anywhere: `steps()` plus `sliding` is the entire difference between a rook and a
knight.

## Why it works — geometry and safety are two different questions

```python
from abc import ABC, abstractmethod
from enum import Enum

Square = tuple[int, int]          # (file, rank), both 0-based


class Colour(Enum):
    WHITE = "w"
    BLACK = "b"

    @property
    def other(self) -> "Colour":
        return Colour.BLACK if self is Colour.WHITE else Colour.WHITE


class Piece(ABC):
    """A piece is direction vectors plus whether it repeats them."""

    letter = "?"
    sliding = False

    def __init__(self, colour: Colour) -> None:
        self.colour = colour

    @abstractmethod
    def steps(self) -> tuple[Square, ...]:
        """Direction vectors. Sliding pieces repeat them until blocked."""


class Rook(Piece):
    letter = "R"
    sliding = True

    def steps(self) -> tuple[Square, ...]:
        return ((1, 0), (-1, 0), (0, 1), (0, -1))


class Knight(Piece):
    letter = "N"

    def steps(self) -> tuple[Square, ...]:
        return ((1, 2), (2, 1), (2, -1), (1, -2),
                (-1, -2), (-2, -1), (-2, 1), (-1, 2))


class King(Piece):
    letter = "K"

    def steps(self) -> tuple[Square, ...]:
        return ((1, 0), (1, 1), (0, 1), (-1, 1),
                (-1, 0), (-1, -1), (0, -1), (1, -1))


class Board:
    def __init__(self, pieces: dict[Square, Piece]) -> None:
        self.pieces = dict(pieces)

    @staticmethod
    def _on_board(square: Square) -> bool:
        return 0 <= square[0] < 8 and 0 <= square[1] < 8

    def pseudo_legal(self, origin: Square) -> list[Square]:
        """Geometry and occupancy only. Says nothing about your own king."""
        piece = self.pieces[origin]
        out: list[Square] = []
        for dx, dy in piece.steps():
            square = (origin[0] + dx, origin[1] + dy)
            while self._on_board(square):
                target = self.pieces.get(square)
                if target is not None:
                    if target.colour is not piece.colour:
                        out.append(square)          # capture
                    break                           # blocked either way
                out.append(square)
                if not piece.sliding:
                    break
                square = (square[0] + dx, square[1] + dy)
        return out

    def king_square(self, colour: Colour) -> Square:
        for square, piece in self.pieces.items():
            if isinstance(piece, King) and piece.colour is colour:
                return square
        raise ValueError(f"no {colour.value} king on the board")

    def attacked_by(self, colour: Colour) -> set[Square]:
        attacked: set[Square] = set()
        for square, piece in list(self.pieces.items()):
            if piece.colour is colour:
                attacked.update(self.pseudo_legal(square))
        return attacked

    def in_check(self, colour: Colour) -> bool:
        return self.king_square(colour) in self.attacked_by(colour.other)

    def legal(self, origin: Square) -> list[Square]:
        """Pseudo-legal, minus anything leaving your own king in check."""
        piece = self.pieces[origin]
        out: list[Square] = []
        for target in self.pseudo_legal(origin):
            captured = self.pieces.get(target)       # make
            self.pieces[target] = piece
            del self.pieces[origin]

            if not self.in_check(piece.colour):
                out.append(target)

            self.pieces[origin] = piece              # undo
            if captured is None:
                del self.pieces[target]
            else:
                self.pieces[target] = captured
        return out


def name(square: Square) -> str:
    return "abcdefgh"[square[0]] + str(square[1] + 1)


# White king a1, white rook a2, black rook a8: the rook is pinned on the file.
board = Board({
    (0, 0): King(Colour.WHITE),
    (0, 1): Rook(Colour.WHITE),
    (0, 7): Rook(Colour.BLACK),
})

print("white king on", name(board.king_square(Colour.WHITE)))
print("white in check:", board.in_check(Colour.WHITE))

pseudo = sorted(board.pseudo_legal((0, 1)))
legal = sorted(board.legal((0, 1)))
print("rook a2 pseudo-legal moves:", len(pseudo))
print("rook a2 legal moves:", len(legal), [name(s) for s in legal])

knights = Board({
    (0, 0): King(Colour.WHITE),
    (7, 7): King(Colour.BLACK),
    (1, 0): Knight(Colour.WHITE),
    (4, 4): Knight(Colour.BLACK),
})
print("knight b1 moves:", len(knights.pseudo_legal((1, 0))))
print("knight e5 moves:", len(knights.pseudo_legal((4, 4))))
```

```output
white king on a1
white in check: False
rook a2 pseudo-legal moves: 13
rook a2 legal moves: 6 ['a3', 'a4', 'a5', 'a6', 'a7', 'a8']
knight b1 moves: 3
knight e5 moves: 8
```

Those numbers are the two layers, measured.

**13 pseudo-legal, 6 legal.** The rook on a2 can geometrically reach seven squares
along the second rank and six up the a-file. Every one of the seven sideways moves
is illegal, because stepping off the file exposes the king on a1 to the black rook
on a8. Nothing in `pseudo_legal` knows that; `legal` discovers it by playing each
move and asking whether the king is attacked.

This is the single most common gap in a chess answer. A design that generates
moves from geometry and stops is wrong in a way that only shows up in positions
with a pin — which is most positions.

**3 moves from b1, 8 from e5.** The same knight code, no special cases for edges.
Off-board squares are filtered by `_on_board`, so a corner is not a branch.

**`isinstance(piece, King)` rather than `piece.letter == "K"`.** The letter exists
for display. Routing logic through a display string is how a renaming becomes a
rules bug, and the type is already there to be asked.

## Key method signatures

```text
  Board.pseudo_legal(origin: Square) -> list[Square]     # geometry
  Board.legal(origin: Square) -> list[Square]            # geometry + king safety
  Board.in_check(colour: Colour) -> bool
  Board.attacked_by(colour: Colour) -> set[Square]
  Piece.steps() -> tuple[Square, ...]
  Move.apply(board) / Move.undo(board)                   # see the extension
```

`legal` mutating the board and restoring it is deliberate, not a shortcut. A move
generator is the hottest code in any engine; copying an eight by eight board for
every candidate move is correct and allocates millions of boards a second.
Make-and-undo keeps one board and is the standard approach — but it does mean
`legal` is not safe to call from two threads, which is worth saying before an
interviewer asks.

## Concurrency concerns

| The concern | The answer |
| --- | --- |
| Is the rules engine thread-safe? | No, deliberately. Make-and-undo mutates shared state, so `legal` is not reentrant. A parallel search gives each thread its own board — one per thread, not one per move |
| Two players submitting at once | The same turn race as tic-tac-toe, resolved on the ply number: `WHERE game_id = :id AND ply = :ply`. The loser is told the position moved on |
| Locking during thinking time | Never — chess clocks run for minutes. **The ply number is the concurrency control** |
| Reconstructing a position | Store moves and derive the board. Threefold repetition needs position history anyway, so a design holding only the current board cannot implement a draw |

## The same design in Java

```java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

public class ChessDemo {

    enum Colour {
        WHITE("w"), BLACK("b");

        final String code;
        Colour(String code) { this.code = code; }

        Colour other() { return this == WHITE ? BLACK : WHITE; }
    }

    record Square(int file, int rank) implements Comparable<Square> {
        public int compareTo(Square o) {
            return file != o.file ? Integer.compare(file, o.file)
                                  : Integer.compare(rank, o.rank);
        }

        String name() { return "abcdefgh".charAt(file) + String.valueOf(rank + 1); }
    }

    abstract static class Piece {
        final Colour colour;

        Piece(Colour colour) { this.colour = colour; }

        boolean sliding() { return false; }

        /** Direction vectors. Sliding pieces repeat them until blocked. */
        abstract int[][] steps();
    }

    static final class Rook extends Piece {
        Rook(Colour colour) { super(colour); }

        @Override boolean sliding() { return true; }

        @Override int[][] steps() {
            return new int[][] {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
        }
    }

    static final class Knight extends Piece {
        Knight(Colour colour) { super(colour); }

        @Override int[][] steps() {
            return new int[][] {{1, 2}, {2, 1}, {2, -1}, {1, -2},
                                {-1, -2}, {-2, -1}, {-2, 1}, {-1, 2}};
        }
    }

    static final class King extends Piece {
        King(Colour colour) { super(colour); }

        @Override int[][] steps() {
            return new int[][] {{1, 0}, {1, 1}, {0, 1}, {-1, 1},
                                {-1, 0}, {-1, -1}, {0, -1}, {1, -1}};
        }
    }

    static final class Board {
        final Map<Square, Piece> pieces;

        Board(Map<Square, Piece> pieces) { this.pieces = new HashMap<>(pieces); }

        private static boolean onBoard(Square square) {
            return square.file() >= 0 && square.file() < 8
                && square.rank() >= 0 && square.rank() < 8;
        }

        List<Square> pseudoLegal(Square origin) {
            Piece piece = pieces.get(origin);
            List<Square> out = new ArrayList<>();
            for (int[] step : piece.steps()) {
                Square square = new Square(origin.file() + step[0], origin.rank() + step[1]);
                while (onBoard(square)) {
                    Piece target = pieces.get(square);
                    if (target != null) {
                        if (target.colour != piece.colour) { out.add(square); }
                        break;
                    }
                    out.add(square);
                    if (!piece.sliding()) { break; }
                    square = new Square(square.file() + step[0], square.rank() + step[1]);
                }
            }
            return out;
        }

        Square kingSquare(Colour colour) {
            for (Map.Entry<Square, Piece> entry : pieces.entrySet()) {
                if (entry.getValue() instanceof King && entry.getValue().colour == colour) {
                    return entry.getKey();
                }
            }
            throw new IllegalStateException("no " + colour.code + " king on the board");
        }

        Set<Square> attackedBy(Colour colour) {
            Set<Square> attacked = new HashSet<>();
            for (Square square : new ArrayList<>(pieces.keySet())) {
                if (pieces.get(square).colour == colour) {
                    attacked.addAll(pseudoLegal(square));
                }
            }
            return attacked;
        }

        boolean inCheck(Colour colour) {
            return attackedBy(colour.other()).contains(kingSquare(colour));
        }

        List<Square> legal(Square origin) {
            Piece piece = pieces.get(origin);
            List<Square> out = new ArrayList<>();
            for (Square target : pseudoLegal(origin)) {
                Piece captured = pieces.get(target);           // make
                pieces.put(target, piece);
                pieces.remove(origin);

                if (!inCheck(piece.colour)) { out.add(target); }

                pieces.put(origin, piece);                     // undo
                if (captured == null) { pieces.remove(target); }
                else { pieces.put(target, captured); }
            }
            return out;
        }
    }

    public static void main(String[] args) {
        Board board = new Board(Map.of(
            new Square(0, 0), new King(Colour.WHITE),
            new Square(0, 1), new Rook(Colour.WHITE),
            new Square(0, 7), new Rook(Colour.BLACK)));

        System.out.println("white king on " + board.kingSquare(Colour.WHITE).name());
        System.out.println("white in check: " + board.inCheck(Colour.WHITE));

        List<Square> pseudo = board.pseudoLegal(new Square(0, 1));
        TreeSet<Square> legal = new TreeSet<>(board.legal(new Square(0, 1)));
        System.out.println("rook a2 pseudo-legal moves: " + pseudo.size());
        System.out.println("rook a2 legal moves: " + legal.size() + " "
            + legal.stream().map(Square::name).toList());

        Board knights = new Board(Map.of(
            new Square(0, 0), new King(Colour.WHITE),
            new Square(7, 7), new King(Colour.BLACK),
            new Square(1, 0), new Knight(Colour.WHITE),
            new Square(4, 4), new Knight(Colour.BLACK)));
        System.out.println("knight b1 moves: " + knights.pseudoLegal(new Square(1, 0)).size());
        System.out.println("knight e5 moves: " + knights.pseudoLegal(new Square(4, 4)).size());
    }
}
```

```output
white king on a1
white in check: false
rook a2 pseudo-legal moves: 13
rook a2 legal moves: 6 [a3, a4, a5, a6, a7, a8]
knight b1 moves: 3
knight e5 moves: 8
```

Same two layers, same thirteen-to-six collapse. Two Java notes.

**`Square` as a record implementing `Comparable`.** Python compared tuples for
free; Java needs the comparison spelled out, and writing it on the record keeps
the ordering with the type rather than in whichever sort happens to need it.

**`instanceof King` rather than a type field.** Java's pattern matching makes the
type test first-class, and it is checked at compile time — a renamed class is a
build error, where a renamed letter constant is a silent rules bug.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A switch on piece type for move generation | Six branches, each with its own bounds checking, and bishop and queen duplicate the rook's sliding loop | Direction vectors plus a sliding flag, walked by one loop |
| Stopping at pseudo-legal moves | The defining mistake: pins and discovered checks are not geometry | Apply, test the king, undo |
| Copying the board to test legality | Correct but costly — millions of boards a second in any engine | Make-and-undo on one board, and say that it costs reentrancy |
| Modelling a pawn as just another direction vector | It moves one way, captures another, has a double first move, takes en passant and promotes | Say it is special rather than pretending the abstraction covers it |
| Storing only the current position | Neither takeback nor threefold repetition is possible | Store the moves |
| Finding the king by scanning on every check test | `in_check` runs once per candidate move | Fine at this scale; name it as the first thing to cache in an engine |

## The extension question

**"How do you add castling?"**

Castling does not fit the design above, and the honest answer leads with that.
It moves two pieces at once, depends on history — neither king nor rook may have
moved — depends on three squares being empty, and is forbidden out of, through, or
into check. None of that is expressible as "a piece goes from one square to
another".

The repair is to **promote a move from a pair of squares to an object with `apply`
and `undo`.** `QuietMove`, `Capture`, `Castle`, `EnPassant` and `Promotion` each
know how to mutate the board and how to put it back, and `legal` becomes
"apply the move, test the king, undo" over that interface rather than over a
target square. That is the open/closed principle landing exactly where the
problem needs it: en passant and promotion then cost one class each and change
nothing that exists.

Two pieces of state come with it. Each piece needs a `has_moved` flag — or, better,
the board derives it from the move list, since the move list has to exist anyway
for repetition. And the "through check" rule is the one people forget: castling is
illegal if the king *passes over* an attacked square, so `Castle.legal` tests
three squares rather than one, which is only awkward if legality is hard-coded to
test the destination.

:::keypoints
- A piece is direction vectors plus a sliding flag — one loop generates moves for all of them, with no switch on type.
- Pawns genuinely are special. Saying so is better than stretching the abstraction over them.
- Legality is two layers: geometry first, then your own king's safety. Stopping at geometry is the defining mistake.
- Test king safety by applying the move, checking, and undoing — copying the board per candidate allocates millions of boards.
- Make-and-undo costs reentrancy, so a parallel search gives each thread its own board.
- Castling, en passant and promotion do not fit "a piece goes from square to square": promote `Move` to an object with `apply` and `undo`.
:::
