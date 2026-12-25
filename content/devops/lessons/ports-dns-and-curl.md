---
title: Ports, DNS and curl — commands with examples
description: Check a name with dig, a port with ss, and a response with curl. The four commands that tell you which part of a network problem is actually broken.
kind: lesson
track: devops
block: A · Linux and networking
order: 7
runtime: python
version: Python 3.13
tested: yes
reviewed: 2026-12-20
answer: When a service is unreachable, work through the layers in order. dig checks whether the name resolves, ss checks whether anything is listening, and curl -v checks whether the request and response actually work. Each command rules out one layer, so you stop guessing.
faq:
  - question: What is the difference between a connection refused and a timeout?
    answer: Refused means something answered and said no, so the machine is reachable and nothing is listening on that port. A timeout means no answer at all, which usually points to a firewall silently dropping packets or the wrong address.
  - question: Why does the site work on the server but not from outside?
    answer: Usually the service is bound to 127.0.0.1 instead of 0.0.0.0, so it only accepts connections from the machine itself. Check the Local Address column of ss -ltn before blaming the firewall.
  - question: What does curl -I do?
    answer: It sends a HEAD request and prints only the response headers. It is the quickest way to see a status code, a redirect target or a caching header without downloading the body.
  - question: Why is my DNS change not taking effect?
    answer: Because the old answer is cached for as long as its TTL. dig shows the remaining TTL counting down, and querying an authoritative server directly with dig @ns1.example.com shows the new value immediately.
---

Nearly every "the site is down" problem is one of four things: the name does not
resolve, nothing is listening, something is blocking the connection, or the
application is answering with an error. Four commands tell you which — and
running them in order saves hours of guessing.

On this page you will learn how to:

- check the four layers in order, so you never debug the wrong one
- read a `dig` answer, including the TTL that explains a "stale" DNS change
- tell `0.0.0.0` from `127.0.0.1` in `ss -ltn`, the single most confusing network fault
- tell **refused** from **timed out**, which point at completely different causes

:::syntax
```bash
dig +short <name>             # does the name resolve?
nc -zv <host> <port>          # can I reach the port?
ss -ltn                       # (on the server) what is listening?
curl -v <url>                 # what does the app say?
```

Run them in that order. Each one only makes sense if the one above passed.
:::

## The commands at a glance

| Command | What it answers |
| --- | --- |
| `dig <name>` | Does the name resolve, and to what? |
| `ss -ltn` | Is anything listening on that port? |
| `curl -v <url>` | What does the request and response actually look like? |
| `curl -I <url>` | Just the status code and headers |
| `nc -zv <host> <port>` | Can I reach that port at all? |

## Work through the layers in order

```text
  1  dig shop.example.com         does the NAME resolve?
         |  no  -> DNS problem. Stop here.
         v  yes
  2  nc -zv shop.example.com 443  can I REACH the port?
         |  refused -> nothing listening
         |  timeout -> a firewall is dropping it
         v  open
  3  ss -ltn                      (on the server) is it bound to the right address?
         |  127.0.0.1 -> only the server itself can reach it
         v  0.0.0.0
  4  curl -v https://shop.example.com   what does the APP say?
```

:::warning
Most wasted debugging time comes from starting at step 4 and assuming the
answer applies to steps 1 to 3.
:::

## dig — does the name resolve?

**What it does.** Asks DNS what a name points to. Use `+short` for the answer
alone.

```bash
$ dig +short shop.example.com
203.0.113.10
```

```bash
$ dig shop.example.com

; <<>> DiG 9.18.28 <<>> shop.example.com
;; global options: +cmd
;; Got answer:
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 42183
;; flags: qr rd ra; QUERY: 1, ANSWER: 1, AUTHORITY: 0, ADDITIONAL: 1

;; QUESTION SECTION:
;shop.example.com.              IN      A

;; ANSWER SECTION:
shop.example.com.       280     IN      A       203.0.113.10

;; Query time: 24 msec
;; SERVER: 127.0.0.53#53(127.0.0.53) (UDP)
```

Three things to read there:

| In the output | What it tells you |
| --- | --- |
| `status: NOERROR` | The name exists. `NXDOMAIN` means it does not. |
| `280` on the answer line | The **TTL** — how many more seconds this answer may be cached |
| `SERVER:` | Which resolver answered you |

:::tip
When a DNS change "has not appeared", that TTL is almost always the reason. Ask
the authoritative server directly to see the new value without waiting.
:::

```bash
$ dig +short @ns1.example.com shop.example.com
203.0.113.25
$ dig +short shop.example.com
203.0.113.10
```

Different answers: the change is live, and your resolver is still serving the
cached one for another few minutes.

| Option | What it does |
| --- | --- |
| `+short` | Just the answer |
| `@<server>` | Ask a specific DNS server |
| `MX` / `TXT` / `CNAME` | Query a different record type |
| `+trace` | Follow the delegation from the root down |

## ss — is anything listening?

**What it does.** Lists listening sockets. Run this *on the server*. It answers
"is my service actually up, and on which address?"

```bash
$ ss -ltn
State   Recv-Q  Send-Q   Local Address:Port    Peer Address:Port
LISTEN  0       4096         127.0.0.53:53           0.0.0.0:*
LISTEN  0       511             0.0.0.0:80           0.0.0.0:*
LISTEN  0       511           127.0.0.1:8080         0.0.0.0:*
LISTEN  0       128             0.0.0.0:22           0.0.0.0:*
```

The Local Address column is the one that matters, and it explains the most
confusing network problem there is.

| Local Address | Who can connect |
| --- | --- |
| `0.0.0.0:80` | Anyone who can reach the machine |
| `127.0.0.1:8080` | **Only the machine itself** |
| `[::]:80` | The same as `0.0.0.0`, over IPv6 |

:::warning
In that listing, port 80 is open to the world but port 8080 is bound to
`127.0.0.1`. A `curl localhost:8080` on the server works perfectly; the same
request from anywhere else is refused. Nothing is wrong with the firewall, and
hours get lost looking at it.
:::

The fix is in the application's own configuration — make it listen on `0.0.0.0`
rather than `127.0.0.1`.

Add `-p` to see which process owns each socket:

```bash
$ sudo ss -ltnp
State   Recv-Q  Send-Q   Local Address:Port   Process
LISTEN  0       511            0.0.0.0:80     users:(("nginx",pid=712,fd=6))
LISTEN  0       511          127.0.0.1:8080   users:(("node",pid=842,fd=22))
```

## curl — what does the server actually say?

**What it does.** Makes an HTTP request and shows you the result. `-I` gives
just the headers, which is usually all you need.

```bash
$ curl -I https://shop.example.com/products
HTTP/2 200
content-type: text/html; charset=utf-8
content-length: 14882
cache-control: public, max-age=3600
server: nginx
```

| Option | What it does |
| --- | --- |
| `-I` | Headers only (a HEAD request) |
| `-v` | Show the whole conversation, including TLS |
| `-L` | Follow redirects |
| `-f` | Fail with an exit code on 4xx and 5xx, for scripts |
| `-s` | Silent: no progress meter |
| `-o <file>` | Save the body to a file |
| `--max-time 5` | Give up after five seconds |

**For scripts, `-fsS` is the combination you want:**

```bash
$ curl -fsS https://shop.example.com/health > /dev/null && echo healthy
healthy
```

:::warning
Without `-f`, curl exits `0` even on a 500, so a health check reports success
while the site is broken. That is a genuinely common bug in monitoring scripts.
:::

## The three failures, and what each one means

```bash
$ curl https://shop.example.com
curl: (6) Could not resolve host: shop.example.com
```

DNS. Go back to `dig`; nothing else is worth checking yet.

```bash
$ curl http://203.0.113.10:8080
curl: (7) Failed to connect to 203.0.113.10 port 8080 after 12 ms: Connection refused
```

**Refused** means something answered. The machine is reachable and nothing is
listening on that port — check `ss -ltn` on the server.

```bash
$ curl --max-time 5 http://203.0.113.10:8080
curl: (28) Connection timed out after 5001 milliseconds
```

**Timed out** means nothing answered at all. Packets are being dropped, which is
what a firewall does by default. Refused and timed out point at completely
different causes, and the distinction is the most useful thing curl tells you.

## Why it works — see a real response, headers and all

The quickest way to understand what curl is showing you is to run a server and
watch it answer. The code below starts a real HTTP server on a spare port,
makes requests to it, and prints exactly what came back.

```python
import http.server, socketserver, threading, urllib.request, urllib.error

class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/health":
            body = b'{"status":"ok"}'
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("cache-control", "no-store")
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif self.path == "/products":
            self.send_response(301)                   # moved permanently
            self.send_header("location", "/health")
            self.send_header("content-length", "0")
            self.end_headers()
        else:
            self.send_response(404)
            self.send_header("content-length", "0")
            self.end_headers()

    def log_message(self, *args):
        pass                                          # keep the output clean

# Port 0 means "any free port", so this never clashes with something else.
server = socketserver.TCPServer(("127.0.0.1", 0), Handler)
port = server.server_address[1]
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{port}"

print("GET /health")
with urllib.request.urlopen(base + "/health") as response:
    print("  status        ", response.status)
    print("  content-type  ", response.headers["content-type"])
    print("  cache-control ", response.headers["cache-control"])
    print("  body          ", response.read().decode())

print("\nGET /products  (a redirect, followed automatically)")
with urllib.request.urlopen(base + "/products") as response:
    print("  final status  ", response.status)
    print("  ended up at   ", response.url.replace(base, ""))

print("\nGET /missing")
try:
    urllib.request.urlopen(base + "/missing")
except urllib.error.HTTPError as error:
    print("  status        ", error.code, error.reason)

print("\nthe same three, as curl would report them:")
for path, expected in [("/health", 200), ("/products", 301), ("/missing", 404)]:
    try:
        with urllib.request.urlopen(base + path) as response:
            # urlopen follows redirects, so a 301 arrives here as its target.
            code = response.status
    except urllib.error.HTTPError as error:
        code = error.code
    print(f"  curl -I {base.replace(base, 'http://127.0.0.1:PORT')}{path:10} "
          f"-> server sent {expected}, client saw {code}")

server.shutdown()
```

```output
GET /health
  status         200
  content-type   application/json
  cache-control  no-store
  body           {"status":"ok"}

GET /products  (a redirect, followed automatically)
  final status   200
  ended up at    /health

GET /missing
  status         404 Not Found

the same three, as curl would report them:
  curl -I http://127.0.0.1:PORT/health    -> server sent 200, client saw 200
  curl -I http://127.0.0.1:PORT/products  -> server sent 301, client saw 200
  curl -I http://127.0.0.1:PORT/missing   -> server sent 404, client saw 404
```

That is the whole of what `curl -v` shows you, produced by a server you can
read.

**The redirect is the row worth staring at.** The server answered `301`, and the
client reported `200` — because it followed the redirect to `/health` without
being asked. Plain `curl` does **not** do that; it would show you the `301` and
stop. So an endpoint that looks broken under `curl` and fine in a browser is very
often just a redirect you have not followed, and `curl -L` is the whole fix.

One thing this example deliberately does not show is a refused connection. The
behaviour depends on what sits between you and the port — a machine with a
firewall drops the packets and you get a timeout, while a machine without one
answers immediately with a refusal. That is exactly the distinction in the
section above, and it is a property of the network rather than of the server, so
it cannot honestly be demonstrated from a single local example.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Starting with `curl` | If the name does not resolve, nothing curl says is about your application | `dig` first, then work down the layers |
| Confusing refused with timed out | You spend the afternoon on a firewall that was never involved | Refused → check `ss -ltn`; timed out → check the firewall |
| No `-f` in a health check | `curl` exits `0` on a 500, so the check passes while the site is down | `curl -fsS` |
| Testing only from the server | `curl localhost:8080` succeeds even when the service is unreachable from everywhere else | Check the Local Address column, and test from outside |
| Blaming DNS caching without checking | The cache may be innocent, or the change may not be published at all | `dig` shows the TTL; `dig @ns1...` shows the real answer now |
| Expecting `curl` to follow redirects | A `301` looks like a failure | `curl -L` |

## Practice

A colleague says the new API "is not working". From your laptop:

```bash
$ dig +short api.example.com
203.0.113.10
$ curl --max-time 5 https://api.example.com/health
curl: (7) Failed to connect to api.example.com port 443 after 31 ms: Connection refused
```

What have you already ruled out, and what do you check next?

DNS is fine — the name resolved to an address. And the machine is reachable:
"Connection refused" after 31 milliseconds means something at `203.0.113.10`
actively answered and said no. A firewall would have given you a timeout instead,
so you can rule that out too.

So nothing is listening on port 443. On the server, run `ss -ltn` and look at the
Local Address column. The two likely answers are that the service is not running
at all, or that it is listening on `127.0.0.1:443` or on a different port such as
8443. Both show up immediately in that one column, and neither requires touching
the firewall.

:::keypoints
- Four layers: the name, the route, the listener, the application. Debug them in that order.
- `dig` prints the remaining TTL, which is usually why a DNS change "has not appeared"; `@<server>` asks the authority directly.
- **Refused** means something answered and said no. **Timed out** means nothing answered — a firewall dropping packets.
- A service bound to `127.0.0.1` works from the server and from nowhere else. Read the Local Address column.
- `curl` exits `0` on a 500 unless you pass `-f`; use `-fsS` in any health check.
- `curl` does not follow redirects without `-L`, which is why an endpoint can look broken in the terminal and fine in a browser.
:::
