---
title: Entities, encoding and invisible characters
description: Which characters must be escaped in HTML, what a numeric reference really produces, and why two strings that look identical can be different text.
kind: lesson
track: html
block: B · The document the browser builds
order: 120
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: Only three characters must be escaped in HTML text — the ampersand, the less-than sign and, inside attribute values, the quote you delimited with. Everything else can be written directly once the document declares UTF-8, and a character reference produces exactly one specific character.
faq:
  - question: Do I need to escape every accented character?
    answer: No. With a UTF-8 document you write them directly. Named references such as &eacute; exist for the days before reliable encoding and only make the source harder to read now.
  - question: Why does my ampersand sometimes work unescaped?
    answer: Because the parser only treats it as the start of a reference when what follows could be one. That recovery is for old documents; relying on it means one day the text after it becomes a valid entity name.
  - question: Is &nbsp; just a space?
    answer: No. It is U+00A0, a different character that happens to look like a space. It does not collapse and lines do not break at it, which is the entire reason it exists.
  - question: Why do two identical-looking strings compare as different?
    answer: Almost always because one uses a single precomposed character and the other uses a letter plus a combining accent. They render the same and are different text.
---

HTML needs to escape very little.

```html index.html
<p data-measure="text,codepoints">&amp; &lt; &gt;</p>
```

```output
element | property   | value
--------+------------+-------------------------
p       | text       | & < >
p       | codepoints | U+26 U+20 U+3C U+20 U+3E
```

| Character | Reference | Must you escape it? |
| --- | --- | --- |
| `&` | `&amp;` | **Always** — it starts a reference, so a literal one is ambiguous |
| `<` | `&lt;` | **Always** in text — it starts a tag |
| `>` | `&gt;` | No, but it costs nothing and avoids a judgement call |
| `"` | `&quot;` | Only inside a double-quoted attribute value |
| `'` | `&#39;` | Only inside a single-quoted attribute value |
| `é`, `—`, `©` | `&eacute;`, `&mdash;`, `&copy;` | No. With UTF-8 declared, type the character |

## A reference produces one specific character

```html index.html
<p data-measure="codepoints">&#8212;</p>
<p data-measure="codepoints">&#x2014;</p>
<p data-measure="codepoints">&mdash;</p>
<p data-measure="codepoints">&nbsp;</p>
```

```output
element | property   | value
--------+------------+-------
p       | codepoints | U+2014
p       | codepoints | U+2014
p       | codepoints | U+2014
p       | codepoints | U+A0
```

Three spellings of one character — decimal, hexadecimal, named. The fourth
is the one people describe wrongly: `&nbsp;` is **not a space**. It is
U+00A0, which looks like a space, never collapses, and refuses to break a
line. Several in a row always means the real answer was a margin or a gap.

## A missing semicolon is the trap

```html index.html
<p data-measure="text">&copy 2026</p>
<p data-measure="text">&notit;</p>
<p data-measure="text">&ampersand;</p>
```

```output
element | property | value
--------+----------+---------
p       | text     | © 2026
p       | text     | ¬it;
p       | text     | &ersand;
```

Read the third row twice. A short list of legacy references is recognised
*without* a semicolon, so `&copy` became ©, and `&notit;` is the not-sign
followed by the text `it;`.

The third line is the one worth the whole page. `&ampersand;` is not an
entity, and it still lost four characters — because `&amp` is on that legacy
list too.

So: **always write the semicolon, and always escape a literal ampersand as
`&amp;`.** A query string containing `&copy=1` is the real-world version of
this.

## Two strings that look the same and are not

```html index.html
<p data-measure="text,codepoints">caf&#233;</p>
<p data-measure="text,codepoints">caf&#101;&#769;</p>
```

```output
element | property   | value
--------+------------+--------------------------
p       | text       | café
p       | codepoints | U+63 U+61 U+66 U+E9
p       | text       | café
p       | codepoints | U+63 U+61 U+66 U+65 U+301
```

The same word twice. The first is four characters ending in a precomposed
`é`; the second is five, a plain `e` plus a combining accent drawn on top.
Different lengths, unequal when compared, and nothing on screen tells them
apart.

## Why it works

Three characters are special because each already has a structural job: `&`
starts a reference, `<` starts a tag, and inside an attribute the delimiting
quote ends the value. That is the whole list.

Everything else is encoding, and UTF-8 removes the question — it has a byte
sequence for every character in Unicode, so you type the character. Named
references for accented letters were essential when a document might be
decoded as any of a dozen single-byte encodings. They are noise now.

The combining accent is a different problem in the same clothes: Unicode
offers two encodings of one visual result and both are correct. Nothing in
HTML reconciles them, so normalise before you compare, sort or deduplicate —
in JavaScript, `String.prototype.normalize('NFC')`.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| A bare `&` in a URL | `?from=a&copy=b` contains `&copy`, which becomes © with no semicolon needed | Write `&amp;` in every URL in markup |
| Leaving the semicolon off | `&notit;` is the not-sign plus `it;` | Always close a reference with `;` |
| `&nbsp;` for spacing | It is a character, so it changes selection, line breaking and copied text | CSS margin, padding or gap |
| Escaping accented letters from habit | Nothing breaks; the source just becomes unreadable | Declare UTF-8 and type the character |
| Comparing user text without normalising | Two spellings of one word are different strings, so search quietly fails | Normalise with `normalize('NFC')` first |

## Practice

**What does a tab in the source become?** The text below holds a tab, a
newline and two leading spaces. Predict both rows for each element.

```html index.html
<p data-measure="dom.codepoints,codepoints">one	two
  three</p>
<pre data-measure="dom.codepoints,codepoints">one	two
  three</pre>
```

```output
element | property       | value
--------+----------------+-------------------------------------------------------------------------
p       | dom.codepoints | U+6F U+6E U+65 U+9 U+74 U+77 U+6F U+A U+20 U+20 U+74 U+68 U+72 U+65 U+65
p       | codepoints     | U+6F U+6E U+65 U+20 U+74 U+77 U+6F U+20 U+74 U+68 U+72 U+65 U+65
pre     | dom.codepoints | U+6F U+6E U+65 U+9 U+74 U+77 U+6F U+A U+20 U+20 U+74 U+68 U+72 U+65 U+65
pre     | codepoints     | U+6F U+6E U+65 U+9 U+74 U+77 U+6F U+A U+20 U+20 U+74 U+68 U+72 U+65 U+65
```

`dom.codepoints` — what the parser stored — is **identical for both**. The
tab, the newline and both spaces are in the DOM either way. Only the
rendered rows differ, where the paragraph collapsed the run into one U+20.

So collapsing is not a parsing rule at all. It is `white-space: normal` in
the browser's stylesheet, and `<pre>` simply carries `white-space: pre`
instead. The text never changed; the drawing of it did.

:::keypoints
- Only three characters are genuinely special: `&`, `<`, and the quote delimiting an attribute value.
- A reference is `&name;`, `&#decimal;` or `&#xhex;` — three spellings of one character.
- A missing semicolon still resolves for a short legacy list, which is why `&copy` in a URL becomes ©.
- `&nbsp;` is U+00A0, a character, not a layout tool.
- With UTF-8 declared you type accented characters directly; named references for them are a historical artefact.
- Two strings can render identically and still differ — normalise before comparing or deduplicating.
:::
