---
title: Video and audio
description: A video with no attributes is 300 by 150 and an audio element without controls is invisible. What each attribute does, and why autoplay needs muted.
kind: lesson
track: html
block: D · Links, images and embeds
order: 240
runtime: html
version: Chrome 159
tested: yes
reviewed: 2027-01-01
answer: A video element defaults to a 300 by 150 box whether or not a file loads, and an audio element with no controls attribute is display none — invisible and taking no space. Both take their file from a src attribute or from source children, and the text inside them is fallback nobody modern will see.
faq:
  - question: Why can I not see my audio player?
    answer: Because audio without a controls attribute is display none in the browser's own stylesheet. Add controls, or play it from JavaScript.
  - question: Why does my autoplay video not play?
    answer: Browsers block autoplay with sound. Add muted and it is allowed; that pairing, with playsinline, is how silent background video works.
  - question: Should I use src or source children?
    answer: Use source children when you have the same clip in more than one format. The browser picks the first it can play, which is how you serve webm and fall back to mp4.
  - question: Does the text inside a video element ever show?
    answer: Practically never. It renders only where the video element itself is unsupported, which no current browser is. Write a caption or a transcript instead.
---

A media element has a size before it has a file.

```html index.html
<style>body { margin: 0; }</style>
<video data-label="video, no attributes" data-measure="display,rect.width,rect.height"></video>
<audio data-label="audio, no controls" data-measure="display,rect.width,rect.height"></audio>
<audio controls data-label="audio with controls" data-measure="display,rect.height"></audio>
```

```output
element              | property    | value
---------------------+-------------+-------
video, no attributes | display     | inline
video, no attributes | rect.width  | 300px
video, no attributes | rect.height | 150px
audio, no controls   | display     | none
audio, no controls   | rect.width  | 0px
audio, no controls   | rect.height | 0px
audio with controls  | display     | inline
audio with controls  | rect.height | 54px
```

Three things worth keeping. A `video` is 300 × 150 with no file at all — the
same fallback an [iframe](/html/iframes-and-embeds/) gets, for the same
reason: no intrinsic size.

An `audio` element **without `controls` is `display: none`**. Not empty,
not transparent — absent, taking no space. That is the answer to "why can I
not see my audio player".

With `controls` it is 54px tall, which is the browser's own player.

## What each attribute does

```html index.html
<video controls muted loop data-label="video" data-measure="prop.controls,prop.muted,prop.loop,prop.autoplay,prop.preload"></video>
```

```output
element | property      | value
--------+---------------+---------
video   | prop.controls | true
video   | prop.muted    | true
video   | prop.loop     | true
video   | prop.autoplay | false
video   | prop.preload  | metadata
```

All booleans, set by presence like every other boolean attribute. Note
`preload`: it is not a boolean, and its default here is `metadata` — the
browser fetches enough to know the duration and nothing more.

| Attribute | Does | Worth knowing |
| --- | --- | --- |
| `controls` | Shows the browser's player | Without it, `audio` is invisible |
| `muted` | Starts silent | Required for `autoplay` to be allowed |
| `autoplay` | Starts without a click | Blocked unless also `muted` |
| `loop` | Repeats forever | |
| `playsinline` | Plays in place rather than fullscreen | Needed on iOS |
| `poster` | An image shown before playback | Video only |
| `preload` | `none`, `metadata` or `auto` | Defaults to `metadata` |

Autoplay with sound is blocked by every current browser, so `autoplay
muted playsinline` is the combination that actually works, and it is only
defensible for decorative background video.

## Why it works

Media is expensive in a way images are not. A video can be hundreds of
times the size of the whole rest of a page, and it arrives over time rather
than all at once. So the defaults are conservative: nothing preloads fully,
nothing plays on its own, and nothing makes noise without a gesture from the
reader.

The autoplay rule is the clearest example. Sound that starts by itself is
the single most complained-about behaviour on the web, so browsers made it
require an interaction. Muted video is allowed because it cannot produce
that complaint.

`display: none` on a controls-less `audio` follows the same logic from the
other side: an audio element with nothing to operate has nothing to draw, so
it draws nothing.

## Common mistakes

| Mistake | What happens | The fix |
| --- | --- | --- |
| `audio` with no `controls` | Invisible and zero-sized — it looks like the element failed | Add `controls` |
| `autoplay` without `muted` | Silently blocked, so nothing plays at all | `autoplay muted playsinline`, or do not autoplay |
| No `width`/`height` or CSS size | The 300 × 150 default box, then a jump when the real size is known | Size it, or give the wrapper an `aspect-ratio` |
| Relying on the fallback text | It shows only where `<video>` itself is unsupported, which is nowhere now | Write a real caption or transcript |
| One `mp4` and no captions | No subtitles for anyone who needs or wants them | Add a `<track kind="captions">` |
| A large video above the fold | It competes with everything else for bandwidth | `preload="none"` and a `poster`, or a thumbnail that loads on click |

## Practice

**What is inside a video element, and does the fallback text render?**

```html index.html
<video controls data-measure="children,childCount,text">
  <source src="clip.webm" type="video/webm">
  <source src="clip.mp4" type="video/mp4">
  Your browser cannot play this video.
</video>
```

```output
element | property   | value
--------+------------+--------------
video   | children   | source source
video   | childCount | 2
video   | text       |
```

Two `source` children, and the rendered text is **empty**. The sentence is
in the file and the reader never sees it, because this browser supports
`<video>` and so the fallback never applies.

The browser walks the sources in order and takes the first format it can
play, which is how you offer a smaller modern file and keep an older one
behind it.

:::keypoints
- A `video` with no file is still a 300 × 150 box; it has no intrinsic size to use.
- `audio` without `controls` is `display: none` — invisible and zero-sized.
- The media attributes are booleans set by presence, except `preload`, which defaults to `metadata`.
- Autoplay with sound is blocked: `autoplay muted playsinline` is the combination that works.
- `source` children let the browser pick the first format it can play.
- The text inside a media element is fallback for unsupported browsers, so nobody sees it now.
:::
