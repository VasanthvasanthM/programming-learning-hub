---
title: Design a library system
description: The modelling question everyone gets wrong is the first one: a book and a copy of a book are different entities. Loans, holds, fines and the queue that follows.
kind: lesson
track: lld
block: Design problems
order: 33
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: The decision that makes or breaks this design is separating the work from the physical item — a Book is one row per ISBN, a Copy is one row per barcode. Searches and holds attach to the book; loans and fines attach to the copy. Everything else follows from that split.
faq:
  - question: Why separate Book from Copy?
    answer: Because a library owns four copies of one title. Search, reservations and recommendations are about the title; borrowing, due dates and damage are about a specific physical object with a barcode. Merging them makes a four-copy title into four unrelated books.
  - question: Should a hold be on the title or on a copy?
    answer: On the title. A reader wants the book, not a particular barcode, so the queue is per ISBN and the first available copy is assigned when one is returned.
  - question: Where do the borrowing rules live?
    answer: In a policy object, not in the library class. Loan length, borrowing limits and fine rates differ per member type and change every year, which is the signature of something that belongs behind an interface.
  - question: What is the usual extension question?
    answer: Reservations with a collection deadline. It turns the hold queue from a list into something with timers, and it forces you to say what happens to the next person when the first does not collect.
---

## Clarify first

**How many copies of a title?** The question that reveals whether you have the
central modelling split. If the interviewer says "several", say the word "copy"
out loud immediately.

**Are the loan rules the same for everyone?** Students, staff and visitors
usually differ in limit and length, which makes the rules a policy object rather
than constants.

**Are there fines, and are they per day?** Decides whether returning needs a
calculation or just a status change.

**Can a reader reserve a title that is all out?** If yes, you need a hold queue,
and the queue is the part with the interesting failure modes.

**Is this one branch or several?** Several branches mean a copy belongs to a
location and transfers exist — a real extension, worth confirming it is out of
scope.

## Entities and relationships

```text
  +------------------+ 1      1..* +------------------+
  |      Book        |o-----------*|      Copy        |
  +------------------+             +------------------+
  | isbn  (identity) |             | barcode (identity)|
  | title, author    |             | isbn              |
  +------------------+             | status            |
          ^  1                     +------------------+
          |                                 ^ 1
          | holds queue                     |  0..1
  +------------------+             +------------------+
  |     Member       |            *|       Loan       |
  +------------------+-------------+------------------+
  | id, name         |      1      | barcode          |
  +------------------+             | member_id        |
                                   | due: date        |
  +--------------------+           +------------------+
  |   <<Protocol>>     |
  |    LoanPolicy      |   max_loans, loan_days, fine per day
  | fine(due, back)    |
  +--------------------+
```

Read the two identity lines. `Book` is identified by ISBN and `Copy` by barcode,
and a `Loan` names a **barcode**, never an ISBN. That is the whole split, and
nearly every mistake in this problem is a consequence of collapsing it.

Note also that the holds queue hangs off `Book`, not `Copy`. A reader waiting for
a title does not care which physical object arrives.

## Why it works — the work and the item have different lives

```python
from dataclasses import dataclass, field
from datetime import date, timedelta
from enum import Enum


@dataclass(frozen=True)
class Book:
    """The work. One of these per ISBN, however many copies exist."""

    isbn: str
    title: str
    author: str


class CopyStatus(Enum):
    AVAILABLE = "available"
    ON_LOAN = "on loan"
    LOST = "lost"


@dataclass
class Copy:
    """The physical object. One of these per barcode."""

    barcode: str
    isbn: str
    status: CopyStatus = CopyStatus.AVAILABLE


@dataclass(frozen=True)
class Loan:
    barcode: str          # a loan is of a COPY, never of a title
    member_id: str
    due: date


@dataclass(frozen=True)
class LoanPolicy:
    max_loans: int
    loan_days: int
    fine_cents_per_day: int

    def fine(self, due: date, returned: date) -> int:
        return max(0, (returned - due).days) * self.fine_cents_per_day


class Library:
    def __init__(self, policy: LoanPolicy) -> None:
        self.policy = policy
        self.books: dict[str, Book] = {}
        self.copies: dict[str, Copy] = {}
        self.loans: dict[str, Loan] = {}
        self.holds: dict[str, list[str]] = {}        # isbn -> member queue

    def add_book(self, book: Book, barcodes: list[str]) -> None:
        self.books[book.isbn] = book
        for barcode in barcodes:
            self.copies[barcode] = Copy(barcode, book.isbn)

    def _available(self, isbn: str) -> Copy | None:
        for copy in self.copies.values():
            if copy.isbn == isbn and copy.status is CopyStatus.AVAILABLE:
                return copy
        return None

    def borrow(self, member_id: str, isbn: str, today: date) -> str:
        on_loan = [loan for loan in self.loans.values() if loan.member_id == member_id]
        if len(on_loan) >= self.policy.max_loans:
            return f"refused: {member_id} already has {len(on_loan)} books"

        queue = self.holds.get(isbn, [])
        if queue and queue[0] != member_id:
            return f"refused: reserved for {queue[0]}"

        copy = self._available(isbn)
        if copy is None:
            self.holds.setdefault(isbn, []).append(member_id)
            position = len(self.holds[isbn])
            return f"no copy free: {member_id} is position {position} in the queue"

        copy.status = CopyStatus.ON_LOAN
        due = today + timedelta(days=self.policy.loan_days)
        self.loans[copy.barcode] = Loan(copy.barcode, member_id, due)
        if queue and queue[0] == member_id:
            queue.pop(0)
        return f"{member_id} borrowed {copy.barcode}, due {due.isoformat()}"

    def give_back(self, barcode: str, today: date) -> str:
        loan = self.loans.pop(barcode)
        copy = self.copies[barcode]
        copy.status = CopyStatus.AVAILABLE
        fine = self.policy.fine(loan.due, today)
        queue = self.holds.get(copy.isbn, [])
        notice = f", next in queue: {queue[0]}" if queue else ""
        return f"returned {barcode}, fine {fine} cents{notice}"


TODAY = date(2026, 3, 1)

library = Library(LoanPolicy(max_loans=2, loan_days=14, fine_cents_per_day=25))
library.add_book(Book("978-0", "Deep Work", "Newport"), ["C-1", "C-2"])
library.add_book(Book("978-1", "Clean Code", "Martin"), ["C-3"])

print(library.borrow("alice", "978-0", TODAY))
print(library.borrow("bilal", "978-0", TODAY))
print(library.borrow("chen", "978-0", TODAY))          # both copies out
print(library.borrow("alice", "978-1", TODAY))
print(library.borrow("alice", "978-0", TODAY))         # at her limit
print(library.give_back("C-1", TODAY + timedelta(days=20)))
print(library.borrow("bilal", "978-0", TODAY))         # C-1 is spoken for
print(library.borrow("chen", "978-0", TODAY))
```

```output
alice borrowed C-1, due 2026-03-15
bilal borrowed C-2, due 2026-03-15
no copy free: chen is position 1 in the queue
alice borrowed C-3, due 2026-03-15
refused: alice already has 2 books
returned C-1, fine 150 cents, next in queue: chen
refused: reserved for chen
chen borrowed C-1, due 2026-03-15
```

Four behaviours in that output are worth defending in an interview.

**Two readers borrowed the same title at the same time.** `alice` got `C-1` and
`bilal` got `C-2`, and neither blocked the other. A design that models a book as
having a single `is_borrowed` flag cannot express this, which is the practical
cost of collapsing the two entities.

**The third reader joined a queue rather than being told no.** The queue is keyed
by ISBN, so it does not matter which copy comes back first.

**The returned copy was reserved, not free.** `bilal` was refused `C-1` even
though its status was `AVAILABLE`, because the queue outranks availability. Get
that order wrong and the hold queue is decorative — the reader who waited two
weeks loses to whoever happens to be standing at the desk.

**The fine came from the policy, not the library.** Six days late at 25 cents a
day. Change the rate for students and no library code moves.

## Key method signatures

```text
  Library.borrow(member_id: str, isbn: str, today: date) -> str
  Library.give_back(barcode: str, today: date) -> str
  Library.search(query: str) -> list[Book]            # titles, not copies
  LoanPolicy.fine(due: date, returned: date) -> int    # cents
```

`borrow` takes an ISBN and `give_back` takes a barcode, and that asymmetry is
correct rather than sloppy: a reader asks for a title, and hands back a specific
object. `search` returns `Book` values because nobody searches for a barcode.

Returning strings is a demonstration convenience. Real code returns a result
object — the caller needs the due date and the fine as values, not as prose.

## Concurrency concerns

**The last copy is the same race as the last parking space.** Two readers at two
desks, one copy left: both run `_available`, both get `C-1`, both write a loan.
The claim must be one operation — `UPDATE copies SET status = 'ON_LOAN' WHERE
barcode = :barcode AND status = 'AVAILABLE'`, acting only if a row changed.

**`_available` is a scan, and that is a deliberate simplification here.** A real
catalogue keeps an available-count per ISBN, or an index on
`(isbn, status)`, for the reason the parking lot keeps free lists: a branch with
half a million copies cannot scan them per request.

**The borrowing limit is a read-then-write too.** Counting a member's loans and
then inserting another is check-then-act, so two simultaneous borrows can take a
member to three books under a limit of two. In practice the fix is a constraint
the database enforces, or a per-member lock — and it is worth saying which,
because "I would count again inside a transaction" is not sufficient on its own.

**Fines are derived, not stored.** Computing a fine from the due date and today
means nothing goes stale. Storing a running fine means a nightly job, and a
nightly job that does not run means a reader is charged for a week it did not
exist.

## The same design in Java

```java
import java.time.LocalDate;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class LibraryDemo {

    enum CopyStatus { AVAILABLE, ON_LOAN, LOST }

    record Book(String isbn, String title, String author) {}

    static final class Copy {
        final String barcode;
        final String isbn;
        CopyStatus status = CopyStatus.AVAILABLE;

        Copy(String barcode, String isbn) {
            this.barcode = barcode;
            this.isbn = isbn;
        }
    }

    record Loan(String barcode, String memberId, LocalDate due) {}

    record LoanPolicy(int maxLoans, int loanDays, int fineCentsPerDay) {
        int fine(LocalDate due, LocalDate returned) {
            long late = java.time.temporal.ChronoUnit.DAYS.between(due, returned);
            return (int) Math.max(0, late) * fineCentsPerDay;
        }
    }

    static final class Library {
        private final LoanPolicy policy;
        private final Map<String, Book> books = new HashMap<>();
        private final Map<String, Copy> copies = new LinkedHashMap<>();
        private final Map<String, Loan> loans = new LinkedHashMap<>();
        private final Map<String, Deque<String>> holds = new HashMap<>();

        Library(LoanPolicy policy) { this.policy = policy; }

        void addBook(Book book, List<String> barcodes) {
            books.put(book.isbn(), book);
            for (String barcode : barcodes) {
                copies.put(barcode, new Copy(barcode, book.isbn()));
            }
        }

        private Copy available(String isbn) {
            for (Copy copy : copies.values()) {
                if (copy.isbn.equals(isbn) && copy.status == CopyStatus.AVAILABLE) {
                    return copy;
                }
            }
            return null;
        }

        String borrow(String memberId, String isbn, LocalDate today) {
            long held = loans.values().stream()
                .filter(l -> l.memberId().equals(memberId)).count();
            if (held >= policy.maxLoans()) {
                return "refused: " + memberId + " already has " + held + " books";
            }

            Deque<String> queue = holds.get(isbn);
            if (queue != null && !queue.isEmpty() && !queue.peek().equals(memberId)) {
                return "refused: reserved for " + queue.peek();
            }

            Copy copy = available(isbn);
            if (copy == null) {
                Deque<String> waiting = holds.computeIfAbsent(isbn, k -> new ArrayDeque<>());
                waiting.addLast(memberId);
                return "no copy free: " + memberId + " is position "
                    + waiting.size() + " in the queue";
            }

            copy.status = CopyStatus.ON_LOAN;
            LocalDate due = today.plusDays(policy.loanDays());
            loans.put(copy.barcode, new Loan(copy.barcode, memberId, due));
            if (queue != null && !queue.isEmpty() && queue.peek().equals(memberId)) {
                queue.poll();
            }
            return memberId + " borrowed " + copy.barcode + ", due " + due;
        }

        String giveBack(String barcode, LocalDate today) {
            Loan loan = loans.remove(barcode);
            Copy copy = copies.get(barcode);
            copy.status = CopyStatus.AVAILABLE;
            int fine = policy.fine(loan.due(), today);
            Deque<String> queue = holds.get(copy.isbn);
            String notice = (queue != null && !queue.isEmpty())
                ? ", next in queue: " + queue.peek() : "";
            return "returned " + barcode + ", fine " + fine + " cents" + notice;
        }
    }

    public static void main(String[] args) {
        LocalDate today = LocalDate.parse("2026-03-01");
        Library library = new Library(new LoanPolicy(2, 14, 25));
        library.addBook(new Book("978-0", "Deep Work", "Newport"),
            new ArrayList<>(List.of("C-1", "C-2")));
        library.addBook(new Book("978-1", "Clean Code", "Martin"),
            new ArrayList<>(List.of("C-3")));

        System.out.println(library.borrow("alice", "978-0", today));
        System.out.println(library.borrow("bilal", "978-0", today));
        System.out.println(library.borrow("chen", "978-0", today));
        System.out.println(library.borrow("alice", "978-1", today));
        System.out.println(library.borrow("alice", "978-0", today));
        System.out.println(library.giveBack("C-1", today.plusDays(20)));
        System.out.println(library.borrow("bilal", "978-0", today));
        System.out.println(library.borrow("chen", "978-0", today));
    }
}
```

```output
alice borrowed C-1, due 2026-03-15
bilal borrowed C-2, due 2026-03-15
no copy free: chen is position 1 in the queue
alice borrowed C-3, due 2026-03-15
refused: alice already has 2 books
returned C-1, fine 150 cents, next in queue: chen
refused: reserved for chen
chen borrowed C-1, due 2026-03-15
```

Identical, including the date formatting: `LocalDate.toString()` produces ISO
`2026-03-15`, which is what Python's `date.isoformat()` gave. Writing dates that
way rather than as a slashed day, month and year is not a style preference. The
slashed form is read in two different orders in two different halves of the
world, and the ISO form is read correctly everywhere.

`LinkedHashMap` for `copies` rather than `HashMap` is doing real work: it keeps
insertion order, so "the first available copy" means `C-1` before `C-2` in both
languages. With a plain `HashMap` the chosen barcode would depend on hash order
and the page could not claim a specific one.

## Common mistakes

**One `Book` class with an `is_borrowed` flag.** The defining mistake. It makes
four copies into four books, breaks search, and makes "two people borrowed this
title today" unrepresentable.

**Loans that reference an ISBN.** You can no longer say which object is overdue,
and a damaged copy cannot be distinguished from its siblings.

**Borrowing rules as constants in the library class.** They differ per member
type and change annually.

**Holds on a copy instead of a title.** The reader then waits for one specific
object while identical ones are returned and lent out around them.

**Storing a running fine.** A derived value kept as state, requiring a job to
maintain it. Compute it on read.

**Modelling shelves, racks and the catalogue card.** None of them change a
decision.

## The extension question

**"A reserved copy comes back and the reader does not collect it. What happens?"**

This is the question, and the design above cannot answer it yet — which is the
honest place to start. A hold is currently a name in a list, with no state and no
clock.

The fix has three parts, and naming all three is the complete answer. First, a
hold becomes an entity with a status — `waiting`, `ready`, `expired`, `collected`
— rather than a string in a queue. Second, when a copy is returned it is
**allocated** to the first waiting hold and that copy is taken out of general
circulation with a collection deadline, typically a few days. Third, something
has to expire it: when the deadline passes the hold becomes `expired`, the copy is
offered to the next hold in the queue, and if the queue is empty it returns to
the shelf.

The part interviewers listen for is where the expiry comes from. A background job
that sweeps expired holds is the obvious answer and it has the familiar failure —
if the job stops, copies sit reserved for nobody for ever. The more robust
version computes readiness on read, the same way the fine is computed: a hold is
expired if its deadline has passed, whether or not any job has run, and the job
only exists to send the notification.
