---
title: Adapter: making a foreign interface fit
description: One class that translates a library you do not control into the interface you do. Why translating the error model matters more than translating the method names.
kind: lesson
track: lld
block: Patterns
order: 18
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: An adapter translates an interface you do not control into the one your code expects, so exactly one class knows the foreign vocabulary. Renaming methods is the easy half; the half that matters is translating the error model, the units and the absent-versus-empty rules.
faq:
  - question: What is the difference between an adapter and a facade?
    answer: An adapter makes a foreign interface match one that already exists, so the target interface is given to you. A facade invents a new, simpler interface over a subsystem. Adapter is about compatibility; facade is about complexity.
  - question: Object adapter or class adapter?
    answer: Object adapter — hold the foreign object as a field. The class form inherits from the thing being adapted, which ties you to its implementation, and in Java single inheritance means you often cannot do it anyway.
  - question: Where should the adapter live?
    answer: With the code that needs the interface, not with the library. The target interface belongs to your policy, so the adapter belongs just inside your boundary, and it should be the only file in the project that imports the vendor package.
  - question: Does an adapter add behaviour?
    answer: As little as possible. Translation, error mapping and unit conversion are in scope; business rules are not. The moment an adapter starts deciding things, it has become a service and should be named like one.
---

## Your interface, their library

```python
from typing import Protocol


# --- the interface your code needs. You own this. ---
class Notifier(Protocol):
    def notify(self, address: str, text: str) -> None: ...


# --- what the vendor package gives you. You do not own this. ---
class VendorGateway:
    """Pretend this arrived from a dependency: you cannot change it."""

    def __init__(self) -> None:
        self.outbox: list[dict[str, object]] = []

    def dispatch(self, payload: dict[str, object]) -> dict[str, object]:
        if not payload.get("to") or not payload.get("message"):
            return {"ok": False, "error": "missing to/message"}
        self.outbox.append(payload)
        return {"ok": True, "id": f"msg-{len(self.outbox)}"}


class VendorAdapter:
    """The only class in the project that speaks the vendor's vocabulary."""

    def __init__(self, gateway: VendorGateway, sender: str) -> None:
        self._gateway = gateway
        self._sender = sender

    def notify(self, address: str, text: str) -> None:
        result = self._gateway.dispatch(
            {"to": address, "message": text, "from": self._sender, "priority": 2}
        )
        if not result.get("ok"):
            raise RuntimeError(f"notification failed: {result.get('error')}")


def confirm_order(notifier: Notifier, order_id: str, address: str) -> None:
    """Policy. It has never heard of a gateway, a payload or a priority."""
    notifier.notify(address, f"Order {order_id} confirmed")


gateway = VendorGateway()
adapter = VendorAdapter(gateway, sender="orders@example.com")

confirm_order(adapter, "A-1", "ada@example.com")
confirm_order(adapter, "A-2", "lin@example.com")
for entry in gateway.outbox:
    print(entry)

try:
    adapter.notify("", "nobody to send this to")
except RuntimeError as error:
    print("adapter raised:", error)
```

```output
{'to': 'ada@example.com', 'message': 'Order A-1 confirmed', 'from': 'orders@example.com', 'priority': 2}
{'to': 'lin@example.com', 'message': 'Order A-2 confirmed', 'from': 'orders@example.com', 'priority': 2}
adapter raised: notification failed: missing to/message
```

## Why it works — the translation nobody remembers is the error model

Mapping `notify` onto `dispatch` is the part everyone gets right, and it is the
least valuable part. Look again at the last four lines of the adapter.

`VendorGateway` reports failure by **returning a dictionary with `ok: False`**.
Your policy reports failure by **raising**. Those are two incompatible error
models, and if the adapter does not reconcile them, the failure is silently
dropped: `notify` returns normally, the order is marked confirmed, and nobody is
told. That is not a hypothetical — a return code that nobody checks is the single
most common way an integration fails quietly.

So the real job of an adapter is reconciling four things, in roughly this order
of how often they cause damage:

**The error model.** Return codes, `None`, exceptions, a status field, an empty
list. Pick the one your policy uses and convert at the boundary.

**Absent versus empty.** The vendor accepted `to: ""` as present-but-blank. Your
interface may treat the empty string as no address at all. Decide once, here.

**Units and formats.** Cents or a decimal, seconds or milliseconds, UTC or local,
ISO dates or a vendor's own. Every one of these has shipped as a production
incident somewhere, and an adapter is the only sensible place to pin them down.

**Vocabulary.** The method names. Easy, and the only part a reader notices.

Doing this in one class buys the property that makes the pattern worth the file:
**swapping vendors is a one-class change**, and the diff is reviewable. Without
the adapter, the vendor's payload shape is spread across every call site, and the
swap is a search-and-replace across the codebase with no type to guide it.

```text
  +------------------+        +-------------------+        +------------------+
  |  confirm_order   |------->|  <<Protocol>>     |<- - - -|  VendorAdapter   |
  |  (your policy)   |  uses  |    Notifier       |implements                  |
  +------------------+        |  notify(addr,text)|        +------------------+
                              +-------------------+                 |
       you own everything to the left of this line                  | holds
       ------------------------------------------------------------|---------
       the vendor owns everything below                             v
                                                        +----------------------+
                                                        |    VendorGateway     |
                                                        |  dispatch(payload)   |
                                                        +----------------------+
```

One arrow crosses the boundary, and it starts at the adapter. That is the picture
to draw when an interviewer asks how you would integrate a third-party service.

## The same pattern in Java

```java
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class AdapterDemo {

    /** The interface your code needs. You own this. */
    interface Notifier {
        void notify(String address, String text);
    }

    /** The vendor's class. You do not own this. */
    static final class VendorGateway {
        final List<Map<String, Object>> outbox = new ArrayList<>();

        Map<String, Object> dispatch(Map<String, Object> payload) {
            Object to = payload.get("to");
            Object message = payload.get("message");
            if (to == null || to.toString().isEmpty()
                    || message == null || message.toString().isEmpty()) {
                return Map.of("ok", false, "error", "missing to/message");
            }
            outbox.add(payload);
            return Map.of("ok", true, "id", "msg-" + outbox.size());
        }
    }

    record VendorAdapter(VendorGateway gateway, String sender) implements Notifier {
        public void notify(String address, String text) {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("to", address);
            payload.put("message", text);
            payload.put("from", sender);
            payload.put("priority", 2);

            Map<String, Object> result = gateway.dispatch(payload);
            if (!Boolean.TRUE.equals(result.get("ok"))) {
                throw new IllegalStateException("notification failed: " + result.get("error"));
            }
        }
    }

    static void confirmOrder(Notifier notifier, String orderId, String address) {
        notifier.notify(address, "Order " + orderId + " confirmed");
    }

    public static void main(String[] args) {
        VendorGateway gateway = new VendorGateway();
        Notifier adapter = new VendorAdapter(gateway, "orders@example.com");

        confirmOrder(adapter, "A-1", "ada@example.com");
        confirmOrder(adapter, "A-2", "lin@example.com");
        gateway.outbox.forEach(System.out::println);

        try {
            adapter.notify("", "nobody to send this to");
        } catch (IllegalStateException e) {
            System.out.println("adapter raised: " + e.getMessage());
        }
    }
}
```

```output
{to=ada@example.com, message=Order A-1 confirmed, from=orders@example.com, priority=2}
{to=lin@example.com, message=Order A-2 confirmed, from=orders@example.com, priority=2}
adapter raised: notification failed: missing to/message
```

Two Java details worth copying.

`Boolean.TRUE.equals(result.get("ok"))` rather than `(boolean) result.get("ok")`.
The map's value type is `Object`, so a cast throws `NullPointerException` when
the key is missing and `ClassCastException` when the vendor changes `ok` to a
string. Comparing from the known side handles both without a branch — the habit
to build at any boundary where the data is not yours.

`LinkedHashMap` rather than `Map.of`. `Map.of` has no defined iteration order, so
the printed payloads would vary between runs and between JDK versions. Ordering
matters whenever output is logged, hashed, or signed — and a payload sent to a
vendor is often all three.

## The JDK is full of these, and naming them correctly is a good answer

```text
  new InputStreamReader(stream, UTF_8)   InputStream -> Reader   ADAPTER
  new BufferedReader(reader)             Reader      -> Reader   DECORATOR
  Arrays.asList(array)                   array       -> List     ADAPTER
  Collections.unmodifiableList(list)     List        -> List     DECORATOR (proxy-ish)
```

The test is purely whether the interface changed. `InputStreamReader` takes bytes
and gives characters, so it adapts; `BufferedReader` takes a `Reader` and is a
`Reader`, so it decorates. Being able to classify these on sight is the quickest
way to show you understand both patterns rather than having memorised two
definitions.

## Common mistakes

**Letting the vendor's types leak through.** If your `Notifier` interface mentions
the vendor's payload class or its exception type, the adapter has failed: callers
now import the vendor too, and the swap is no longer one file.

**Adapting in several places.** Two adapters for one library, written by two
people, with two different ideas about what an empty address means. One adapter,
one file.

**Putting business rules in it.** "If the address ends in a certain domain, send
by SMS instead" is a policy decision hiding in a translation layer, where no one
will look for it.

**Adapting something you do control.** If both interfaces are yours, you have two
interfaces for one idea. Change one of them instead of writing a translator to
sit between them for ever.

**Skipping the error translation.** The whole point, and the easiest thing to
leave out, because the happy path passes every test.

## Practice

A payment library returns `{"status": "PENDING"}` for transactions that will
settle later, and your `PaymentGateway` interface returns `bool`. What does the
adapter do?

### Answer

Nothing good, which is the point — the interface is wrong, not the adapter. A
boolean cannot represent three outcomes, so any mapping loses information:
`True` claims money that has not arrived, `False` fails an order that is about to
succeed, and an exception turns a normal state into an error. This is the most
useful thing an adapter does in practice: **it fails loudly when two models do
not fit, and tells you the interface needs a third case.** Widen the return type
to an enum of `settled`, `pending` and `declined`, and make every caller handle
the one they were quietly ignoring. An adapter that quietly picks a lie instead
is how a payments bug ships.
