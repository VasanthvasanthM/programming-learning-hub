---
title: URL encoding, and the space that becomes %20
description: A space in a link becomes %20 before anybody clicks it. Which characters survive a URL, which are rewritten, and why an ampersand must be escaped twice over.
kind: lesson
track: html
block: D · Links, images and embeds
order: 191
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A URL may only contain a restricted set of characters, so the browser percent-encodes anything else as it parses your href — a space becomes %20 before the link is ever clicked. Characters that already carry meaning in a URL, such as the ampersand and the question mark, must be encoded by you because the browser cannot tell your data from its own syntax.
faq:
  - question: Do I need to encode spaces in a link myself?
    answer: The browser will do it, but write them encoded anyway. A file name with a space is a file name you will fight on every server and in every log.
  - question: Why does my query string break at the ampersand?
    answer: Because an ampersand separates parameters. A value containing one has to arrive as %26, or the server reads it as the start of the next parameter.
  - question: Should I encode the whole URL at once?
    answer: No. Encode each value separately before joining them with the separators, or you will encode the slashes, question mark and ampersands that make the URL a URL.
  - question: Is URL encoding the same as HTML escaping?
    answer: No, and a link in markup needs both. Percent-encoding makes a value safe inside a URL; HTML escaping makes the ampersands safe inside an attribute.
---

A URL cannot hold every character, so the browser rewrites the ones it
cannot.

```html index.html
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Encoding</title>
<base href="https://example.com/"></head>
<body>
  <a href="/search?q=hello world" data-label="space in a query" data-measure="prop.search">x</a>
  <a href="/search?q=a%26b" data-label="encoded ampersand" data-measure="prop.search">x</a>
  <a href="/cafe%CC%81" data-label="already encoded" data-measure="prop.pathname">x</a>
  <a href="/a b/c d" data-label="spaces in a path" data-measure="prop.pathname">x</a>
</body>
</html>
```

```output
element           | property      | value
------------------+---------------+-----------------
space in a query  | prop.search   | ?q=hello%20world
encoded ampersand | prop.search   | ?q=a%26b
already encoded   | prop.pathname | /cafe%CC%81
spaces in a path  | prop.pathname | /a%20b/c%20d
```

The spaces are gone before anybody clicked anything. `hello world` became
`hello%20world` while the DOM was being built, in the query and in the path
alike.

The third row matters as much: `%CC%81` passed through **unchanged**. The
browser does not re-encode what is already encoded, so a percent sign in a
URL is never doubled by accident.

## What the browser will not do for you

The space was rewritten because a space has no meaning in a URL. An
ampersand does, and that changes everything.

```text
/search?q=salt & pepper     →  two parameters: q=salt and pepper
/search?q=salt %26 pepper   →  one parameter:  q=salt & pepper
```

The browser cannot tell which you meant, so it assumes you meant the
syntax. Anything that is part of a URL's grammar has to be encoded **by
you** before it goes in.

| Character | In a URL it means | In a value, write |
| --- | --- | --- |
| space | nothing — not allowed | `%20` |
| `&` | separates parameters | `%26` |
| `?` | starts the query | `%3F` |
| `#` | starts the fragment | `%23` |
| `/` | separates path segments | `%2F` |
| `=` | separates name from value | `%3D` |
| `+` | a space, in a query | `%2B` |
| `%` | starts an escape | `%25` |

The `+` row catches people. In a query string a literal plus is read as a
space by most servers, so a value like `C++` has to arrive as `C%2B%2B`.

## Two escapes, not one

A link written in HTML passes through two systems, and each needs its own
escape.

```text
value:     salt & pepper
url:       /search?q=salt%20%26%20pepper       ← percent-encoded
markup:    href="/search?q=salt%20%26%20pepper"
```

If the URL itself contains an ampersand as a separator, that ampersand then
needs HTML escaping too — `&amp;` — because it sits inside an attribute.
[Entities and encoding](/html/entities-and-encoding/) shows what happens
when it does not: `&copy=1` in a query silently becomes a © character.

## Why it works

A URL is a grammar, not a string. Slashes, question marks and ampersands
are its punctuation, and percent-encoding is how you put a character into a
URL without it acting as punctuation.

So the rule is about position rather than about the character. A `/` is
punctuation between path segments and ordinary data inside a query value.
Nothing about the character itself decides; only where it sits does.

That is also why encoding a whole finished URL is wrong. By then the
punctuation and the data are mixed, and an encoder cannot tell them apart —
it will encode the slashes that make the path a path. Encode each value
first, then join them with the separators.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| Encoding a whole assembled URL | The slashes, `?` and `&` are encoded and the URL stops working | Encode each value, then join |
| An unencoded `&` in a value | The server reads the start of a new parameter | `%26` |
| An unencoded `#` in a value | Everything after it never reaches the server at all | `%23` |
| Relying on the browser to fix spaces | It does, in the DOM — logs, servers and copied links are messier | Write `%20` |
| Forgetting the HTML escape as well | `&copy=1` in an href becomes a © character | `&amp;` in markup |
| Encoding twice | `%26` becomes `%2526` | Encode once, at the point the value goes in |

## Practice

**Why was `%CC%81` left alone?** Look at the third row of the output again.

Because it was already a valid escape. The browser percent-encodes
characters that cannot appear in a URL; a `%` followed by two hexadecimal
digits can, so there was nothing to rewrite.

That is the behaviour that makes double encoding your mistake rather than
the browser's. It will never encode a `%` that already looks like an
escape, so if `%26` turns into `%2526` somewhere in your stack, a value was
passed through an encoder twice.

:::keypoints
- A space in an `href` becomes `%20` as the DOM is built, in both the path and the query.
- The browser never re-encodes something that already looks like an escape.
- Characters that are URL punctuation — `&`, `?`, `#`, `/`, `=` — must be encoded by you.
- A literal `+` in a query means a space to most servers, so write `%2B`.
- Encode each value separately, then join; encoding a finished URL destroys it.
- A link in markup needs percent-encoding *and* HTML escaping, and they are different jobs.
:::
