---
title: Chain of responsibility: pass it on until handled
description: Every HTTP middleware stack is this pattern. How a handler short-circuits, why chain order is a security decision, and what happens when nothing handles it.
kind: lesson
track: lld
block: Patterns
order: 23
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: A request travels along a list of handlers, and each one either deals with it or passes it on. The order of the chain is part of the design, not a detail — put the rate limiter after the authentication check and an attacker gets unlimited free attempts at your login.
faq:
  - question: Where have I already used this?
    answer: Every HTTP middleware stack, every servlet filter chain, and most logging frameworks. A middleware that can return a response instead of calling the next one is exactly a handler that chose to handle the request.
  - question: What happens if no handler handles it?
    answer: That is a design decision you must make explicitly. Returning a default, raising, or logging loudly are all defensible; silently returning nothing is not, because an unhandled request then looks identical to a successful one.
  - question: Should a handler know who is next?
    answer: It should know only that there is a next, never which one. A handler naming a specific successor has hard-coded the chain, and the whole point is that the order is assembled elsewhere and can change.
  - question: How is this different from a list of validators?
    answer: A validator list runs every entry and collects all the failures. A chain stops at the first handler that acts. If you want every error reported at once, you want the list, not this pattern.
---

A request travels along a list of handlers, and each one either deals with it or
passes it on. The order of that list is part of the design, not a detail.

On this page you will learn:

- the two lines that are the whole mechanism
- why chain order is a security decision, shown with a rate limiter and a login
- what must happen when no handler handles the request
- how this differs from a list of validators

:::syntax
```python
def process(self, request: Request) -> Response | None:
    """Return a Response to stop here, or None to pass it on."""
```

That return type is the entire pattern. A handler knows only that a successor
may exist — never which one.
:::

| Participant | Here | Its job |
| --- | --- | --- |
| Handler (base) | `Handler` | Owns the traversal, and the explicit end of the chain |
| Concrete handlers | `RequireToken`, `RateLimit`, `Echo` | Return a response to stop, or `None` to continue |
| The chain builder | `chain(...)` | Holds the order — in one place, readable as a list |

| Problem it solves | When to use it | When not to |
| --- | --- | --- |
| A pile of cross-cutting checks in front of the real work, each one an `if` in the same function, with the order baked into the code | Each check can stop the request, and the order must be configurable or differ per route | Every rule must run and report — that is a validator list, and a chain makes users fix one field per submission |

## A request pipeline

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Request:
    path: str
    token: str = ""
    body: str = ""


@dataclass(frozen=True)
class Response:
    status: int
    text: str


class Handler:
    def __init__(self) -> None:
        self._next: "Handler | None" = None

    def handle(self, request: Request) -> Response:
        taken = self.process(request)
        if taken is not None:
            return taken                       # short-circuit: this one dealt with it
        if self._next is None:
            return Response(404, "no handler")  # the end of the chain is explicit
        return self._next.handle(request)

    def process(self, request: Request) -> Response | None:
        """Return a Response to stop here, or None to pass it on."""
        return None


def chain(*handlers: Handler) -> Handler:
    """Link them, and hand back the head. The order lives here, in one place."""
    for current, following in zip(handlers, handlers[1:]):
        current._next = following
    return handlers[0]


class RequireToken(Handler):
    def process(self, request: Request) -> Response | None:
        return None if request.token else Response(401, "missing token")


class RateLimit(Handler):
    def __init__(self, allowed: int) -> None:
        super().__init__()
        self._allowed = allowed
        self.seen = 0

    def process(self, request: Request) -> Response | None:
        self.seen += 1
        return None if self.seen <= self._allowed else Response(429, "too many requests")


class Echo(Handler):
    def process(self, request: Request) -> Response | None:
        return Response(200, f"echo {request.body}")


limiter = RateLimit(allowed=2)
pipeline = chain(RequireToken(), limiter, Echo())

for request in (
    Request("/echo", body="no token"),
    Request("/echo", token="t", body="second"),
    Request("/echo", token="t", body="third"),
    Request("/echo", token="t", body="fourth"),
):
    print(pipeline.handle(request))

print("requests that reached the limiter:", limiter.seen)
```

```output
Response(status=401, text='missing token')
Response(status=200, text='echo second')
Response(status=200, text='echo third')
Response(status=429, text='too many requests')
requests that reached the limiter: 3
```

## Why it works — and why the order is a security decision

The mechanism is two lines: `process` returns a response to stop, or `None` to
continue. Everything interesting is in the consequences.

**Handlers do not know each other.** `RateLimit` has never heard of
`RequireToken`. Each knows only that a successor may exist, so the chain can be
reordered, extended or shortened entirely in `chain(...)` — one place, readable
as a list.

**Adding a concern touches nothing.** A compression handler is a new class and
one more argument to `chain`. No existing handler changes, and neither does the
final `Echo`.

**The composition is data.** Because the order lives in one call, it can come
from configuration, differ per route, or be asserted in a test. In a framework
this is exactly the middleware list.

Now read the last line of output again, and this is the part worth remembering.
**Only three requests reached the rate limiter**, because the unauthenticated one
was rejected before it got there. That is a real decision, and as written it is
the wrong one for a login endpoint: an attacker sending requests with no token
consumes none of the quota, so they can attempt as many as they like for free.

Swap the two — rate limit first, then authentication — and every request counts
against the limit, including the bad ones, which is what protects the login. The
same two classes, the same ten lines, and a materially different security
posture, decided entirely by argument order in `chain(...)`.

This is why the pattern's usual criticism — that the behaviour is spread across
several small classes and is hard to follow — is both true and the point. The
behaviour is in the *composition*, so the composition is the thing to review.

```text
    request
       |
       v
  +--------------+  None   +------------+  None   +--------+
  | RequireToken |-------->| RateLimit  |-------->|  Echo  |
  +--------------+         +------------+         +--------+
       |                        |                      |
       | 401                    | 429                  | 200
       v                        v                      v
    response                 response               response

    each handler knows only "next", never which handler next is
```

## The same pattern in Java

```java
import java.util.List;

public class RequestChain {

    record Request(String path, String token, String body) {}

    record Response(int status, String text) {}

    abstract static class Handler {
        private Handler next;

        final Response handle(Request request) {
            Response taken = process(request);
            if (taken != null) { return taken; }
            if (next == null) { return new Response(404, "no handler"); }
            return next.handle(request);
        }

        /** Return a Response to stop here, or null to pass it on. */
        protected Response process(Request request) { return null; }

        static Handler chain(Handler... handlers) {
            for (int i = 0; i < handlers.length - 1; i++) {
                handlers[i].next = handlers[i + 1];
            }
            return handlers[0];
        }
    }

    static final class RequireToken extends Handler {
        protected Response process(Request request) {
            return request.token().isEmpty() ? new Response(401, "missing token") : null;
        }
    }

    static final class RateLimit extends Handler {
        private final int allowed;
        int seen = 0;

        RateLimit(int allowed) { this.allowed = allowed; }

        protected Response process(Request request) {
            seen++;
            return seen <= allowed ? null : new Response(429, "too many requests");
        }
    }

    static final class Echo extends Handler {
        protected Response process(Request request) {
            return new Response(200, "echo " + request.body());
        }
    }

    public static void main(String[] args) {
        RateLimit limiter = new RateLimit(2);
        Handler pipeline = Handler.chain(new RequireToken(), limiter, new Echo());

        for (Request request : List.of(
                new Request("/echo", "", "no token"),
                new Request("/echo", "t", "second"),
                new Request("/echo", "t", "third"),
                new Request("/echo", "t", "fourth"))) {
            System.out.println(pipeline.handle(request));
        }
        System.out.println("requests that reached the limiter: " + limiter.seen);
    }
}
```

```output
Response[status=401, text=missing token]
Response[status=200, text=echo second]
Response[status=200, text=echo third]
Response[status=429, text=too many requests]
requests that reached the limiter: 3
```

`handle` is `final` and `process` is `protected` — the same seal as the template
method page, and for the same reason: the traversal is the algorithm, and a
subclass that overrides `handle` breaks the chain for everyone.

This is also exactly the shape of `javax.servlet.Filter`, where `chain.doFilter`
is the "pass it on" call and returning without calling it is the short-circuit.
Recognising the standard library in a pattern is worth saying in an interview.

The same two classes, swapped, on a login endpoint:

| Chain order | What an unauthenticated request costs | Verdict for a login |
| --- | --- | --- |
| `RequireToken` then `RateLimit` | Nothing — it is rejected before the limiter sees it, so attempts are unlimited and free | Wrong |
| `RateLimit` then `RequireToken` | One unit of quota, exactly like every other request | Right |

:::warning
A chain whose last handler returns `None` hands the caller nothing, and an
unhandled request then looks identical to a successful one. Decide the end of
the chain explicitly: a default response, or an error.
:::

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| No end-of-chain behaviour | The caller gets nothing, and the request looks handled | Decide explicitly — a default response, or an error |
| Handlers that both act and pass on | Two handlers produce one response between them, and which part came from where is unknowable | Logging and continuing is fine; half-handling and continuing is not |
| Hard-coding the successor | The order is welded into the classes, and there is no single place left to read it | A handler knows only that a next exists |
| Using it where every rule must run | The user fixes one field per submission | Validation that must report everything is a list, not a chain |
| Long chains with no tracing | Fifteen handlers, a 403, and no indication of which one decided | Have each handler record its name on the response or in a log — one line, hours saved |

## Practice

Your chain is: authenticate, rate limit, validate body, handle. A customer
reports that sending a malformed body with a valid token returns 400, but
sending it with no token returns 401 — and they want 400 in both cases, because
"the body is wrong either way". Do you reorder?

### Answer

No. Returning 401 first is correct, and the customer's request would leak
information: a caller with no credentials would learn whether their payload was
well formed, which tells an attacker about your schema and your validation rules
without ever authenticating. The general principle — **cheapest and most
restrictive checks first, and never report anything that an unauthenticated
caller has not earned the right to know** — is what chain order encodes. The
right answer to the customer is documentation, not a reorder. This question is a
good one to practise saying out loud, because the pattern's mechanics are easy
and the judgement about ordering is what is actually being assessed.

:::keypoints
- Two lines are the mechanism: return a response to stop, return `None` to pass it on.
- Handlers never know each other, so the order lives in one call and can come from configuration or differ per route.
- Chain order is a security decision — a rate limiter behind an authentication check protects nothing on a login endpoint.
- Decide what happens when nothing handles the request, or an unhandled request looks successful.
- A handler that constructs its own successor has welded the order into the classes.
- If every rule must report, you want a validator list rather than a chain.
:::
