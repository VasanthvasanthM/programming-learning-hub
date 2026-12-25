---
title: Design snakes and ladders
description: A snake and a ladder are the same thing. Why modelling them as one jump map is the whole design, and what happens when a ladder lands on a snake head.
kind: lesson
track: lld
block: Design problems
order: 38
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A snake and a ladder are both a jump from one square to another, so they are one map rather than two classes. The design points worth scoring are injecting the dice so the game is reproducible, and following chained jumps when a ladder lands on a snake head.
faq:
  - question: Why model snakes and ladders as one thing?
    answer: Because nothing in the rules treats them differently. Both move a token from one square to another on landing. Two classes with identical behaviour and opposite names is duplication that the direction of the jump already expresses.
  - question: Why inject the dice?
    answer: Because a game that reads a random number inside itself cannot be tested or replayed. Passing the dice in means the same sequence of rolls produces the same game every time, which is how the example on this page is verifiable at all.
  - question: What happens if a ladder lands on a snake head?
    answer: Follow it. Boards usually avoid the situation, but the code should not assume so, and the loop that follows jumps needs cycle detection or a malformed board hangs the game.
  - question: What is the usual extension question?
    answer: Rolling a six grants another turn. It breaks the assumption that one turn is one roll, and the honest answer has to bound the recursion so three sixes do not loop for ever.
---

A snake and a ladder are both a jump from one square to another, so they are one
map rather than two classes. The points worth scoring are injecting the dice and
following chained jumps.

On this page you will learn:

- why two classes with identical behaviour and opposite names is duplication
- why a game that reads its own random numbers cannot be tested or replayed
- what happens when a ladder lands on a snake's head
- why the jump loop needs cycle detection

:::syntax
```python
JUMPS: dict[int, int] = {4: 14, 9: 31, 17: 7, 54: 34}
#        ^ square      ^ destination    (up is a ladder, down is a snake)
```

The direction of the jump already says which it is. Nothing in the rules treats
the two differently.
:::

| What is actually graded | The answer |
| --- | --- |
| Snakes and ladders as one concept | One map from square to destination — the sign of the difference is the only distinction |
| Whether the dice is injected | It must be. The same sequence of rolls has to produce the same game, every time |
| Chained jumps | Follow them. Polite boards avoid the case; the code must not assume so |
| Cycle detection | Required, or a malformed board hangs the game instead of being rejected |
| The exact-finish rule | Overshooting the last square means staying put, or the token walks past it and the game never ends |

:::note
`destination` lives on the board, not in the game. Chained jumps and cycle
detection are properties of a *board*, and need no players to exercise.
:::

## Clarify first

| Ask | Why it matters |
| --- | --- |
| Does a player need an exact roll to finish? | Usually yes — overshooting the last square means staying put. One branch, and interviewers ask about it |
| Does rolling a six give another turn? | Ask, because it changes what a turn *is*. It is also the extension question |
| Can two tokens share a square? | In the classic game, yes. If not, you have a collision rule and a much more interesting problem |
| How many players, and is the board fixed? | The board is data, so a custom board costs nothing — worth saying |

## Entities and relationships

```text
  +-------------------+ o-- 1  +--------------------+
  |       Game        |------->|       Board        |
  +-------------------+        +--------------------+
  | positions: {p:int}|        | size: int          |
  | players: [str]    |        | jumps: {int: int}  |  <- snakes AND ladders
  | turn: int         |        | destination(sq)    |
  | winner            |        +--------------------+
  | play_turn()       |
  +-------------------+        +--------------------+
          |  o-- 1             |   <<Protocol>>     |
          +------------------->|       Dice         |
                               | roll() -> int      |
                               +--------------------+
                                   ^            ^
                            RandomDice      ScriptedDice (tests, replay)
```

There is no `Snake` class and no `Ladder` class, and that absence is the design.
`jumps[3] = 22` is a ladder; `jumps[22] = 5` is a snake. The direction of the
jump is the only difference, and it is already in the data.

## Why it works — one concept, and a dice you control

```python
from dataclasses import dataclass
from typing import Protocol


class Dice(Protocol):
    def roll(self) -> int: ...


@dataclass
class ScriptedDice:
    """A game that cannot be replayed cannot be tested."""

    rolls: list[int]
    index: int = 0

    def roll(self) -> int:
        value = self.rolls[self.index % len(self.rolls)]
        self.index += 1
        return value


@dataclass(frozen=True)
class Board:
    size: int
    jumps: dict[int, int]        # a snake and a ladder are the same thing

    def destination(self, square: int) -> int:
        """Follow chained jumps: a ladder may land on a snake head."""
        seen: set[int] = set()
        while square in self.jumps:
            if square in seen:
                raise ValueError(f"jump cycle at {square}")
            seen.add(square)
            square = self.jumps[square]
        return square


class Game:
    def __init__(self, board: Board, players: list[str], dice: Dice) -> None:
        self.board = board
        self.dice = dice
        self.players = players
        self.positions = {player: 0 for player in players}
        self.turn = 0
        self.winner: str | None = None

    def play_turn(self) -> str:
        if self.winner is not None:
            return f"game over, {self.winner} won"

        player = self.players[self.turn % len(self.players)]
        self.turn += 1
        roll = self.dice.roll()
        start = self.positions[player]
        target = start + roll

        if target > self.board.size:
            needed = self.board.size - start
            return f"{player} rolled {roll}, needs exactly {needed}, stays on {start}"

        landed = self.board.destination(target)
        self.positions[player] = landed
        jumped = "" if landed == target else f" -> {landed}"

        if landed == self.board.size:
            self.winner = player
            return f"{player} rolled {roll}, {start} to {target}{jumped}, wins"
        return f"{player} rolled {roll}, {start} to {target}{jumped}"


# 3 is a ladder to 9, and 9 is a snake back to 4 -- so landing on 3 chains.
board = Board(size=12, jumps={3: 9, 9: 4, 6: 10})
game = Game(board, ["ama", "bo"], ScriptedDice([3, 6, 5, 1, 2, 6, 4, 1]))

for _ in range(9):
    print(game.play_turn())

try:
    Board(12, {5: 8, 8: 5}).destination(5)
except ValueError as error:
    print("rejected:", error)
```

```output
ama rolled 3, 0 to 3 -> 4
bo rolled 6, 0 to 6 -> 10
ama rolled 5, 4 to 9 -> 4
bo rolled 1, 10 to 11
ama rolled 2, 4 to 6 -> 10
bo rolled 6, needs exactly 1, stays on 11
ama rolled 4, needs exactly 2, stays on 10
bo rolled 1, 11 to 12, wins
game over, bo won
rejected: jump cycle at 5
```

Four behaviours worth pointing at.

**The first line is a chained jump.** `ama` landed on 3, took the ladder to 9, and
9 is a snake head, so she ended on 4. One `while` loop handles it, and a design
with separate snake and ladder lookups has to decide which to check first and then
remember to check again.

**The third line is the same square twice.** `ama` rolled 5 from 4, landed on 9,
and the snake put her straight back on 4. A net move of zero is correct and is
exactly the kind of thing a scripted dice lets you assert.

**Two turns report "needs exactly".** Overshooting 12 leaves the token where it
was, which is a rule, not an error.

**The malformed board was rejected rather than hanging.** `{5: 8, 8: 5}` is an
infinite chain, and without the `seen` set the game would loop for ever on a
square nobody expected a player to reach.

The dice is the quiet hero. Every line of that output is reproducible because
`ScriptedDice` was passed in, and the production game passes a `RandomDice` with
the same single method. A `Game` that called `random.randint` internally would
make this page unverifiable — and, more to the point, would make the real game
impossible to debug when a player reports a strange sequence.

## Key method signatures

```text
  Board.destination(square: int) -> int        # follows chained jumps
  Game.play_turn() -> str
  Dice.roll() -> int
```

`destination` being on the board rather than in the game is the split that makes
the board testable on its own: chained jumps and cycle detection are properties
of a board, and need no players to exercise.

## Concurrency concerns

Turn-based games with a single shared state have one real issue, and it is the
same one as tic-tac-toe and chess.

| The concern | The answer |
| --- | --- |
| Only one player may move at a time | Enforce it on the turn number: `UPDATE games SET positions = :positions, turn = :turn + 1 WHERE id = :id AND turn = :turn`. A zero row count means somebody moved first |
| The dice roll | Record it, never recompute it. If the server rolls and the client re-rolls to animate, the two can disagree — the roll is part of the move |
| A roll sent by a client | Do not trust it. This is why the dice lives on the server side of the interface, even though it is injectable |
| History | Store rolls and derive positions. That gives replay, and makes a dispute answerable |

## The same design in Java

```java
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class SnakesAndLaddersDemo {

    interface Dice {
        int roll();
    }

    static final class ScriptedDice implements Dice {
        private final List<Integer> rolls;
        private int index = 0;

        ScriptedDice(List<Integer> rolls) { this.rolls = rolls; }

        public int roll() {
            int value = rolls.get(index % rolls.size());
            index++;
            return value;
        }
    }

    record Board(int size, Map<Integer, Integer> jumps) {

        /** Follow chained jumps: a ladder may land on a snake head. */
        int destination(int square) {
            Set<Integer> seen = new HashSet<>();
            while (jumps.containsKey(square)) {
                if (!seen.add(square)) {
                    throw new IllegalArgumentException("jump cycle at " + square);
                }
                square = jumps.get(square);
            }
            return square;
        }
    }

    static final class Game {
        private final Board board;
        private final Dice dice;
        private final List<String> players;
        private final Map<String, Integer> positions = new LinkedHashMap<>();
        private int turn = 0;
        private String winner = null;

        Game(Board board, List<String> players, Dice dice) {
            this.board = board;
            this.players = players;
            this.dice = dice;
            for (String player : players) { positions.put(player, 0); }
        }

        String playTurn() {
            if (winner != null) { return "game over, " + winner + " won"; }

            String player = players.get(turn % players.size());
            turn++;
            int roll = dice.roll();
            int start = positions.get(player);
            int target = start + roll;

            if (target > board.size()) {
                return player + " rolled " + roll + ", needs exactly "
                    + (board.size() - start) + ", stays on " + start;
            }

            int landed = board.destination(target);
            positions.put(player, landed);
            String jumped = landed == target ? "" : " -> " + landed;

            if (landed == board.size()) {
                winner = player;
                return player + " rolled " + roll + ", " + start + " to "
                    + target + jumped + ", wins";
            }
            return player + " rolled " + roll + ", " + start + " to " + target + jumped;
        }
    }

    public static void main(String[] args) {
        Board board = new Board(12, Map.of(3, 9, 9, 4, 6, 10));
        Game game = new Game(board, new ArrayList<>(List.of("ama", "bo")),
            new ScriptedDice(List.of(3, 6, 5, 1, 2, 6, 4, 1)));

        for (int i = 0; i < 9; i++) {
            System.out.println(game.playTurn());
        }

        try {
            new Board(12, Map.of(5, 8, 8, 5)).destination(5);
        } catch (IllegalArgumentException e) {
            System.out.println("rejected: " + e.getMessage());
        }
    }
}
```

```output
ama rolled 3, 0 to 3 -> 4
bo rolled 6, 0 to 6 -> 10
ama rolled 5, 4 to 9 -> 4
bo rolled 1, 10 to 11
ama rolled 2, 4 to 6 -> 10
bo rolled 6, needs exactly 1, stays on 11
ama rolled 4, needs exactly 2, stays on 10
bo rolled 1, 11 to 12, wins
game over, bo won
rejected: jump cycle at 5
```

`!seen.add(square)` is worth noticing: `Set.add` returns whether the element was
new, so the membership test and the insertion are a single operation. Python
needed two statements for the same thing. It is a small win and it is the same
check-then-act collapse as `stops.remove(floor)` on the elevator page.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Separate `Snake` and `Ladder` classes | Identical behaviour, opposite names, and the jump lookup must now consult two collections | One map from square to destination |
| Reading the dice inside the game | Untestable, unreplayable, and a reported bug can never be reproduced | Inject it |
| Not following chained jumps | Works on a polite board and fails on a custom one | Follow the destination until it stops moving |
| No cycle detection | A malformed board hangs the game | Detect the cycle and reject the board |
| Forgetting the exact-finish rule | The token walks past the last square and the game never ends | Overshooting means staying put |
| Modelling the token, the cup and the physical board | No decisions in any of them | Name them and move on |

## The extension question

**"Rolling a six gives you another turn. What changes?"**

A turn stops being one roll, which means `play_turn` can no longer return one
line and move on. The clean restructuring is that a turn becomes a loop producing
a *list* of moves, and the loop continues while the roll was a six.

Two details separate a complete answer.

**It has to be bounded.** Three sixes in a row conventionally ends the turn with
no move at all, and without some such rule an unlucky-and-lucky player can roll
for ever. Saying "I would cap it at three" shows you noticed that the recursion
is unbounded.

**Winning mid-turn must stop the loop.** If a player reaches the final square on
the first of two rolls, the extra roll must not happen. That is the same guard as
the `if self.winner is not None` check, moved inside the loop — and it is the bug
you would actually ship, because the test for it only fails when someone wins on
a six.

Worth adding that the extra turn interacts with the exact-finish rule in a way
people find surprising: a player on square 11 of 12 who rolls a six stays put and
*still* gets another turn, because the six was rolled whether or not it was
usable.

:::keypoints
- One map from square to destination: the direction of the jump is the only difference between a snake and a ladder.
- Inject the dice, or the game cannot be tested, replayed, or have a bug reproduced.
- Follow chained jumps, and detect cycles — otherwise a custom board hangs instead of being rejected.
- Overshooting the last square means staying put, or the game never ends.
- `destination` belongs on the board, so chained jumps can be tested with no players at all.
- Store the rolls and derive the positions: replay, and an answer to any dispute.
:::
