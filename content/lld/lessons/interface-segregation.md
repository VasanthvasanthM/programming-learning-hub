---
title: Interface segregation: methods a client cannot use
description: Why a fat interface forces stub methods that raise, how small interfaces named by the caller fix it, and the rule that an interface belongs to its client.
kind: lesson
track: lld
block: Principles
order: 4
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: No class should be forced to depend on methods it does not use. A wide interface makes implementers write stubs that raise — which is a Liskov violation manufactured by the design — and makes clients depend on methods they never call. The fix is several narrow interfaces, each named for what one caller needs.
faq:
  - question: How small should an interface be?
    answer: As small as the caller's need. One method is common and completely normal. The question to ask is not "is this too small" but "does any caller of this interface ignore half of it" — if so, that half belongs elsewhere.
  - question: Does a class implement several interfaces then?
    answer: Yes, and that is the point. One office machine can satisfy Printer, Scanner and Fax at once. What changes is that a function only asks for the one it uses, so it can also be handed a device that does nothing else.
  - question: Is this not the same as single responsibility?
    answer: They are related but look in opposite directions. Single responsibility is about why a class changes. Interface segregation is about what a caller is forced to know. A class can have one clean responsibility and still publish a needlessly wide interface.
  - question: Why do Protocols suit this better than abstract base classes?
    answer: Because a Protocol is satisfied by shape, not by inheritance. A class can satisfy four narrow Protocols without importing or naming any of them, so the interfaces can be declared next to the code that needs them rather than next to the implementation.
---

No class should be forced to depend on methods it does not use. A wide interface
makes implementers write stubs that raise, and makes callers depend on methods
they never call.

On this page you will learn:

- why a wide interface *manufactures* Liskov violations rather than discovering them
- the three separate costs of depending on a method you never call
- how to name an interface after the caller's need instead of the implementer
- where each interface should live, which is the half most teams miss

:::syntax
```python
class Printer(Protocol):
    def print_document(self, text: str) -> str: ...

def print_payslip(printer: Printer) -> str:    # asks for exactly what it uses
    return printer.print_document("payslip")
```

One interface per need, named for the verb the caller uses — not for the device
that happens to implement it.
:::

| Cost of a wide interface | When it bites | What it looks like |
| --- | --- | --- |
| It manufactures Liskov violations | At run time, in production | `scan()` raising `NotImplementedError` because the interface demanded a `scan` |
| It couples clients to methods they never call | On the next signature change | `print_payslip` is re-read and re-tested because `fax` grew a country code |
| It narrows what you can pass in | Immediately, and least noticed | A test must build a full three-method fake to print one payslip |

## One interface, three capabilities, one unhappy implementer

```python
from abc import ABC, abstractmethod


class MultiFunctionDevice(ABC):
    @abstractmethod
    def print_document(self, text: str) -> str: ...

    @abstractmethod
    def scan(self) -> str: ...

    @abstractmethod
    def fax(self, number: str) -> str: ...


class OfficeMachine(MultiFunctionDevice):
    def print_document(self, text: str) -> str:
        return f"printed: {text}"

    def scan(self) -> str:
        return "scanned: page.png"

    def fax(self, number: str) -> str:
        return f"faxed to {number}"


class CheapPrinter(MultiFunctionDevice):
    def print_document(self, text: str) -> str:
        return f"printed: {text}"

    def scan(self) -> str:
        raise NotImplementedError("this printer cannot scan")

    def fax(self, number: str) -> str:
        raise NotImplementedError("this printer cannot fax")


def print_payslip(device: MultiFunctionDevice) -> str:
    """Prints. Never scans, never faxes."""
    return device.print_document("payslip")


print(print_payslip(OfficeMachine()))
print(print_payslip(CheapPrinter()))
try:
    CheapPrinter().scan()
except NotImplementedError as error:
    print("error:", error)
```

```output
printed: payslip
printed: payslip
error: this printer cannot scan
```

Two stub methods exist only because the interface demanded them, and both are
land mines. And they are not optional — leaving them out does not compile:

```python
from abc import ABC, abstractmethod


class MultiFunctionDevice(ABC):
    @abstractmethod
    def print_document(self, text: str) -> str: ...

    @abstractmethod
    def scan(self) -> str: ...

    @abstractmethod
    def fax(self, number: str) -> str: ...


class Minimal(MultiFunctionDevice):
    def print_document(self, text: str) -> str:
        return f"printed: {text}"


try:
    Minimal()
except TypeError as error:
    print("TypeError:", error)
```

```output
TypeError: Can't instantiate abstract class Minimal without an implementation for abstract methods 'fax', 'scan'
```

So the interface leaves you two options: a class you cannot instantiate, or two
methods that raise. Both are worse than the design that caused them.

## Why it works — a dependency you never call is still a dependency

Three separate costs come out of one wide interface, and they are worth naming
separately because they bite at different times.

**It manufactures Liskov violations.** The previous page spent a page explaining
why `raise NotImplementedError` in an override is a broken promise. A wide
interface forces honest implementers to write exactly that. The violation is not
carelessness; it is the design's fault.

**It couples clients to methods they never call.** `print_payslip` takes a
`MultiFunctionDevice`, so it depends on `fax`. Change the fax signature to take
a country code, and every implementer changes — but so does the review scope of
every module that merely mentions the type. In a compiled language this is
literal: the client is rebuilt. In Python it is a re-read and a re-test, which
costs a person rather than a machine.

**It narrows what you can pass in.** The most expensive cost, and the least
noticed. `print_payslip` cannot accept a plain object with one `print_document`
method, so a test has to build a full three-method fake, and a new single-purpose
device has to pretend to be a fax machine to be usable at all.

The repair is to notice **who the interface is for**. An interface is not a
description of the implementer; it is a statement of what one caller needs. So
name it after the need:

```python
from typing import Protocol, runtime_checkable


@runtime_checkable
class Printer(Protocol):
    def print_document(self, text: str) -> str: ...


@runtime_checkable
class Scanner(Protocol):
    def scan(self) -> str: ...


class CheapPrinter:
    """No stubs. No inheritance. Still a Printer."""

    def print_document(self, text: str) -> str:
        return f"printed: {text}"


class OfficeMachine:
    def print_document(self, text: str) -> str:
        return f"printed: {text}"

    def scan(self) -> str:
        return "scanned: page.png"

    def fax(self, number: str) -> str:
        return f"faxed to {number}"


def print_payslip(printer: Printer) -> str:
    return printer.print_document("payslip")


def archive(scanner: Scanner) -> str:
    return scanner.scan()


print(print_payslip(CheapPrinter()))
print(print_payslip(OfficeMachine()))
print(archive(OfficeMachine()))
print("office machine is a Scanner:", isinstance(OfficeMachine(), Scanner))
print("cheap printer is a Scanner:", isinstance(CheapPrinter(), Scanner))
```

```output
printed: payslip
printed: payslip
scanned: page.png
office machine is a Scanner: True
cheap printer is a Scanner: False
```

`CheapPrinter` now says exactly what it can do and nothing else, and it says it
without importing `Printer` at all. `OfficeMachine` satisfies three interfaces
by having three methods. Nothing raises, because nothing was promised that is not
there.

```text
  BEFORE                               AFTER

  +------------------------+           +-----------+  +-----------+  +--------+
  | <<abstract>>           |           | Printer   |  | Scanner   |  | Fax    |
  | MultiFunctionDevice    |           | print_doc |  | scan      |  | fax    |
  | print_document()       |           +-----------+  +-----------+  +--------+
  | scan()                 |                ^   ^          ^   ^         ^
  | fax()                  |                |   |          |   |         |
  +------------------------+     CheapPrinter   |  OfficeMachine ---------+
        ^            ^                          +----------+
        |            |
  OfficeMachine   CheapPrinter
                  (2 methods raise)
```

In the "after" drawing, every arrow is a capability something actually has.
In the "before" drawing, two of them are lies.

:::note
Single responsibility and interface segregation point at the same seam from
opposite directions. One asks *why a class changes*; the other asks *what a
caller is forced to know*. A class can have one clean responsibility and still
publish a needlessly wide interface.
:::

## The same design in Java

Java is where this principle was named, and the `I` in SOLID still carries its
Java spelling. The wide version is the one every codebase has:

```java
public class DeviceInterfaces {

    interface Printer {
        String printDocument(String text);
    }

    interface Scanner {
        String scan();
    }

    /** No stubs, no exceptions. It implements exactly what it can do. */
    static final class CheapPrinter implements Printer {
        public String printDocument(String text) { return "printed: " + text; }
    }

    static final class OfficeMachine implements Printer, Scanner {
        public String printDocument(String text) { return "printed: " + text; }
        public String scan() { return "scanned: page.png"; }
    }

    static String printPayslip(Printer printer) {
        return printer.printDocument("payslip");
    }

    static String archive(Scanner scanner) {
        return scanner.scan();
    }

    public static void main(String[] args) {
        System.out.println(printPayslip(new CheapPrinter()));
        System.out.println(printPayslip(new OfficeMachine()));
        System.out.println(archive(new OfficeMachine()));

        Object cheap = new CheapPrinter();
        System.out.println("cheap printer is a Scanner: " + (cheap instanceof Scanner));
    }
}
```

```output
printed: payslip
printed: payslip
scanned: page.png
cheap printer is a Scanner: false
```

One detail in that program is the strongest argument for narrow interfaces, and
it is easy to miss. The last check had to go through a variable typed `Object`.
Writing `new CheapPrinter() instanceof Scanner` directly **does not compile** —
the compiler knows a final class that does not implement `Scanner` can never be
one, and refuses the comparison.

That is the whole payoff stated in one sentence: with narrow interfaces, handing
a printer to something that needs a scanner is a build failure. With the wide
`MultiFunctionDevice`, it compiles cleanly and throws at run time, in
production, on somebody's payslip.

## Where the interface should live

The rule that follows, and the one most teams miss: **put each interface next to
the code that consumes it, not next to the code that implements it.**

`print_payslip` lives in the payroll module, so `Printer` lives in the payroll
module. The device driver does not import payroll, and payroll does not import
the driver. Each side depends only on the small shape in the middle, and the
shape is owned by the side that needs it. This is also how interface segregation
turns into dependency inversion, which is the next page.

Not every group of methods should be split. Usage decides:

| The interface | Segregate it? | Why |
| --- | --- | --- |
| `print_document` + `scan` + `fax` | Yes | Callers use one of them without the other two |
| `open` + `read` + `close` | No | No caller uses `read` without the other two — the usage is joined |
| `calculate_pay` + `save` + `report_hours` | Yes | Three callers, three verbs, three owners |
| `encode` + `decode` | No | A caller that encodes will decode, and a function cannot carry a pair |

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Splitting by implementer instead of by caller | `IOfficeMachine`, `ICheapPrinter` and `IScannerDevice` are three wide interfaces wearing narrow names | Name each one after a verb the caller uses |
| Leaving the wide interface in place "for convenience" | The moment one function takes it as a parameter, every cost above is back | Keep the union only if nothing ever asks for it |
| Trusting `runtime_checkable` too far | A `scan` with three required arguments passes `isinstance` and then fails when called | Use it for guards and demonstrations, never as a contract |
| Splitting one real responsibility into fragments | `open`, `read` and `close` become three interfaces no caller ever uses separately | Segregate by actual usage; here the usage is joined |
| Adding a capability check instead of a narrow type | `if device.can_scan:` puts the branch back where the type system cannot see it | Ask for a `Scanner`, and let the call site without one fail to type-check |

## Practice

An `Employee` interface has `calculate_pay()`, `save()` and `report_hours()`.
Three callers exist: payroll, the database layer, and the timesheet view. How
many interfaces, and what are they called?

### Answer

Three, each named by its caller's verb: `Payable` with `calculate_pay`,
`Storable` with `save`, and something like `TimeReporter` with `report_hours`.
One `Employee` class can implement all three. The payoff is visible the day the
reporting rules change: the timesheet view's interface moves, and payroll — which
never called `report_hours` — is outside the blast radius entirely. This is also
the textbook example of single responsibility and interface segregation pointing
at the same seam from two directions.

:::keypoints
- An interface is a statement of what one caller needs, not a description of the implementer.
- A one-method interface is normal. The question is whether any caller ignores half of it.
- A wide interface forces honest implementers to write stubs that raise, so the violation is the design's fault.
- One class may satisfy several narrow interfaces at once, and each caller asks only for the one it uses.
- Put each interface next to the code that consumes it — which is where this turns into dependency inversion.
- With narrow types, handing a printer to something that needs a scanner is a build failure, not a production one.
:::
