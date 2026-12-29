# Prompt — SEO hardening and the LeetCode-style banner slots

Paste the block below into a fresh session whose working directory is
`claudeProjects/programming-learning-hub`. It is written against the repo as it
actually stands on 2026-12-25 (500 built pages, 501 sitemap URLs, ads dormant),
so it asks for the work that is genuinely missing and marks the work the harness
already does, so the first hour is not spent rebuilding working code.

Structure follows the source conversation
(`share.gemini.google/BhwkntXN3JOP`, "SEO and UX Patterns"): on-page, off-page
and technical SEO, AI overviews, the tag list, `robots.txt`, `sitemap.xml`, and
the four eye-tracking patterns — then the ads, the verification rules, and the
write-up.

---

```
You are working in claudeProjects/programming-learning-hub — a 500-page, English-only,
static education site (programming tracks, SQL, HLD/LLD, DevOps, k6) that builds to plain
HTML and deploys to Cloudflare Pages with no backend. Revenue is banner ads only.

Read docs/BUILD-PLAN.md (§7 monetisation, §8 distribution, §10) and
docs/DECISIONS-AND-IDEAS.md before changing anything. The ads-only model, English-only,
and "no LeetCode problem statements" are settled decisions — do not reopen them.

Work the eleven parts below in order. Each item marked [VERIFY] is something I believe the
harness already does — confirm it in the built HTML before moving on, and tell me if I am
wrong. Each item marked [BUILD] is work I believe is missing. Challenge either label if
the code says otherwise; do not implement a fix for a problem that does not exist.

Part 11 is a deliverable, not a wrap-up: I want to understand this well enough to do it
myself next time. Start docs/SEO-ADS-WORKLOG.md with your FIRST change and append to it as
you go — before/after numbers, what surprised you, what you tried that did not work. Do
not leave it to the end; a retrospective written from memory loses the why, which is the
part I actually need.


=== PART 1 — ON-PAGE SEO (content, intent, structure) ===

1.1 Search intent, per URL. Classify all 500 pages into informational / commercial /
    navigational / transactional-utility. Write the classification to
    docs/INTENT-MAP.md as a table of URL → intent → page format → primary conversion.
    Then find the mismatches: an essay sitting on a transactional query, or a bare
    playground with no explanation sitting on an informational one. Report them; fix the
    template-level ones.

1.2 One primary intent per URL. Run a cannibalisation check across all 500 pages: group
    pages whose title + h1 + first 100 words target the same query. For each collision,
    either sharpen the angles or merge with a 301. Output the collision list before you
    change anything.

1.3 Answer-first opening. [VERIFY] check-content.js already asserts a .answer box exists
    on every lesson. [BUILD] Extend it to assert the box is a genuine direct answer:
    1–2 sentences, self-contained, and free of leading pronouns ("it", "this", "they")
    that break when a search engine or AI quotes the box out of context.

1.4 Title and description. [VERIFY] exactly one <title> and one <h1> per page, and
    descriptions held to 110–170 characters, are already asserted in check.js.
    [BUILD] check.js counts <title> tags but never measures one. Add a title-length
    budget: 50–60 characters, primary topic in the first words, unique across all 500.
    Use the withinBudget(candidates, budget) recipe from
    pdf-editor/scripts/render-utils.js — a second shorter form per templated line,
    candidates longest-first, falling through to the bare topic name. Measure the
    RENDERED text, not the HTML (&#39; is five characters in the file and one on screen).
    Keep the title tag separate from the H1: the H1 is the page's promise and must not be
    trimmed to fit a search result box.

1.5 Heading hierarchy. [VERIFY] no-skipped-levels is already asserted.
    [BUILD] Add an assertion that no prose run exceeds ~300 words without an <h2> or
    <h3>. Report the worst offenders per track rather than failing the build.

1.6 Internal linking. [VERIFY] prev/next lesson links exist.
    [BUILD] (a) Every page needs 3–5 contextual in-prose links with descriptive anchor
    text — "robots.txt crawl rules", never "here" or "click this". (b) Build the
    hub-and-spoke shape: each track index is the pillar, lessons link up to it and
    sideways to siblings. (c) Build the "related errors" blocks from BUILD-PLAN §7.6 —
    every error page links to three or four neighbouring errors (KeyError → IndexError,
    TypeError, AttributeError). This is the pageviews-per-visit lever and the cheapest
    revenue work on the whole list.

1.7 E-E-A-T proof. [VERIFY] the .trust review footer and report-an-error link exist.
    [BUILD] Audit that the proof is real and specific: concrete numbers, measured
    trade-offs, named gotchas, runnable output — not generic filler. Report any track
    whose pages read as interchangeable.

1.8 Media hygiene. Audit every <img> in the built HTML for: descriptive alt text tied to
    the surrounding paragraph, explicit width and height (CLS), loading="lazy" below the
    fold, and a descriptive filename. No decorative stock images.


=== PART 2 — OFF-PAGE SEO (authority) ===

Be honest with me here: backlinks are earned, not coded. What IS implementable in this
repo is making the pages worth linking to and shareable without friction.

2.1 Linkable assets. Identify which pages are the genuinely citable ones (reference
    tables, command references, comparison matrices, the DevOps command pages) and make
    each one a standalone, deep-linkable resource with stable anchor IDs on every
    section, so someone can link to a specific row rather than the page.

2.2 Share surface. [VERIFY] Open Graph, og:image and summary_large_image are emitted.
    [BUILD] One shared 1200×630 og-image for all 500 pages wastes the referral click.
    Generate a per-track (or per-page) OG image at build time with the page title
    rendered on it, so a link shared to Reddit, LinkedIn, X, Discord or WhatsApp shows
    what the page actually is.

2.3 Distribution. Read BUILD-PLAN §8 and write docs/DISTRIBUTION-CHECKLIST.md: the
    specific communities, the cadence, and what a post looks like that is not spam.
    Do not implement anything automated here.


=== PART 3 — TECHNICAL SEO ===

3.1 Crawlability. [VERIFY] robots.txt and sitemap.xml are generated by
    scripts/generate-sitemap.js and the sitemap is cross-referenced in robots.txt.
    Confirm robots.txt blocks nothing needed for rendering — no /css/, no /assets/, no
    /js/ — because blocking them stops Googlebot rendering the layout. Confirm it serves
    200 with text/plain.

3.2 Indexability. [VERIFY] self-referencing canonical on every page and
    "index, follow, max-image-preview:large, max-snippet:-1". [BUILD] Audit which pages
    SHOULD be noindex: playground pages, thin utility states, any stub. Confirm no page
    is both noindex and robots.txt-disallowed — a blocked page can never be read, so its
    noindex is never seen. Pick one canonical host form (apex vs www) and one trailing-
    slash convention, and confirm the Cloudflare Pages redirects enforce both with a
    single 301, no chains.

3.3 Rendering. This site is static HTML, which is the easy mode — so prove it. Assert
    that <title>, <meta description>, <h1> and the core explanatory text are present in
    the raw HTML response and not injected by client-side JS. Confirm no route uses hash
    routing (/#/topic): everything after # is ignored by search engines.

3.4 Core Web Vitals. Measure against the real targets — LCP ≤ 2.5s, INP ≤ 200ms,
    CLS ≤ 0.1 — using npm run measure and a headless Chrome run, not an estimate. The
    known risks on this site are the ad slots and the consent banner (Part 9), the
    syntax highlighting, and the sql.js/WASM playground payloads. Report per page type.

3.5 Structured data. [VERIFY] one @graph per page via scripts/seo.js — keep that file
    byte-identical to the other 20 sites, it is shared across the estate.
    [BUILD] Every page is currently a bare WebPage with a dateModified, which leaves the
    education rich results on the table. Through pageGraph() (so seo.js stays untouched),
    add: LearningResource on instructional lesson pages, carrying educationalLevel,
    teaches, proficiencyLevel and timeRequired from the front matter that already exists
    in content/; TechArticle where the page is explanatory rather than instructional;
    Course on each track index with hasCourseInstance (courseMode "online",
    courseWorkload) plus an ItemList of the lessons in track order; SoftwareSourceCode
    with programmingLanguage on the runnable examples. Wire the @ids so the WebPage
    actually references them — an appended block a parser cannot connect to the page
    teaches it nothing. Validate at least one page of each type against the Rich Results
    Test and paste the output.

3.6 Architecture and security. Assert every indexable URL is within 3 clicks of / by
    real <a href> navigation in the built HTML (parse the files, do not trust the route
    table) and report the hop-count distribution per track. Assert no page in the sitemap
    is an orphan. Confirm 404s return 404 and HTTPS is enforced.

3.7 The missing audit module. scripts/check-seo.js does not exist in this project and
    check:seo is not in package.json, while all 20 sibling sites under claudeProjects/
    carry both — the harness copy silently dropped the entire structured-data guard
    (seo.js itself is fine; I verified it is byte-identical by hash). Copy check-seo.js
    from a sibling unchanged, wire check:seo into package.json, chain it onto
    npm run check, then fix what it reports. Expect to teach it this project's page
    shapes, and expect some assertions written for a seven-locale site that this one
    deliberately is not. State clearly which lines you had to diverge on and why.

3.8 Search Console. Write docs/GSC-CHECKLIST.md: verify the property, submit the
    sitemap, and the 5-minute debug loop — URL Inspection → indexing status → View
    Crawled Page screenshot to confirm Googlebot saw content and not a spinner →
    Lighthouse for a CWV regression.


=== PART 4 — AI OVERVIEWS / GENERATIVE SEARCH ===

Users increasingly get a synthesised answer before they click. Make the content
extractable:
 - A direct 2-sentence answer immediately under each heading (this is 1.3, applied at
   section level, not just page level).
 - Real HTML <table> for every comparison — never a bulleted pseudo-table, never an
   image of a table.
 - Self-contained facts: each key takeaway must survive being quoted alone.
Audit a sample of 20 pages across tracks against those three and report.


=== PART 5 — THE SEO TAGS (audit every one, on every page) ===

Write the audit as assertions, not a document. For each of the 500 built pages confirm:
 <title>              exactly one, 50–60 chars, topic front-loaded, unique
 meta description     150–160 chars, reads like a click promise, unique
 link rel=canonical   self-referencing, absolute, https, correct host form
 meta robots          index,follow by default; noindex only where Part 3.2 decided
 meta viewport        width=device-width, initial-scale=1
 html lang + charset  lang="en", UTF-8
 h1–h6                one h1, no skipped levels, chosen for meaning not font size
 img alt              descriptive, plus width/height/loading
 <a>                  descriptive anchor text; rel="nofollow"/"sponsored"/"ugc" where
                      the link is untrusted, paid, or user-generated
 semantic HTML5       header / nav / main / article / footer so crawlers can separate
                      content from boilerplate
 Open Graph + Twitter og:title/description/image/url/type, twitter:card, 1200×630 image
 JSON-LD              Part 3.5
 meta keywords        must NOT be present anywhere — ignored since 2009, and it only
                      publishes your target queries to competitors

Note: hreflang must NOT be emitted anywhere. This site is deliberately single-locale and
a self-referencing alternate set of one is noise — the copied harness is where a stale
seven-locale loop would come from, so check for one.


=== PART 6 — robots.txt ===

Review the generated file against these rules and fix what is wrong:
 - User-agent / Allow / Disallow / Sitemap directives only; Crawl-delay is ignored by
   Googlebot, so do not add it.
 - Crawling is not indexing: never disallow a URL you want de-indexed — use noindex.
 - Never disallow CSS, JS or assets needed to render.
 - It is per-origin (scheme + host + port): confirm the canonical host serves it.
 - Keep wildcards simple so an edge rewrite cannot accidentally block /sitemap.xml.
 - Decide and document an explicit AI-crawler policy (GPTBot, ClaudeBot, and friends) —
   state the decision in docs/DECISIONS-AND-IDEAS.md, since it is a policy choice, not a
   technical one, and it is mine to make. Ask me if it is not already recorded.
 - Confirm 200 + text/plain, and that every URL in the sitemap is crawlable.


=== PART 7 — sitemap.xml ===

 - [VERIFY] <lastmod> comes from the real page.reviewed date, not the build clock. This
   matters: Google discounts lastmod on sitemaps whose dates bump on every deploy. Assert
   it so a future refactor cannot quietly wire it to Date.now().
 - Confirm <loc> holds only canonical, https, 200-status, indexable URLs — no query
   strings, no redirects, no noindex pages.
 - Confirm <priority> and <changefreq> are absent — Google ignores both.
 - Confirm XML entities are escaped and it serves as application/xml; charset=utf-8.
 - At 501 URLs a single file is correct (the split threshold is 50,000 URLs / 50 MB), but
   assert the threshold so growth to a sitemap index is a build error and not a silent
   truncation.
 - Consider an image sitemap extension only if the per-page OG images from 2.2 ship.


=== PART 8 — HUMAN SCANNING PATTERNS (F, Z, Layer-Cake, Spotted) ===

These are layout decisions, and each one applies to a DIFFERENT page type here. Do not
apply all four everywhere. For each, implement the specifics and then verify in a real
browser at 1280×720 and at 390px.

8.1 F-PATTERN — applies to: lesson pages, error pages, command references. The reader
    scans the top line, drops to a shorter second line, then runs down the left edge.
    Implement:
      - Front-load the topic in the first 2–3 words of every paragraph and every bullet.
        Audit the built HTML for paragraphs that open with filler ("In this lesson we
        will…", "There are several…") and report them per track.
      - Keep section markers and the table of contents on the LEFT.
      - No wall of text: enforce the ~300-word heading cadence from 1.5.
      - Cap the reading column measure (~70ch) so the left-edge scan actually works.

8.2 Z-PATTERN — applies to: the home page and the track index pages ONLY. The eye goes
    top-left → top-right → diagonally to bottom-left → bottom-right. Implement:
      - Brand/logo top-LEFT.
      - Navigation or the secondary action top-RIGHT.
      - The value proposition (what this site is, and the "runs right here" promise) on
        the centre diagonal.
      - The primary CTA — "Start the Python track" — at the BOTTOM-RIGHT of the hero,
        where the eye stops. One CTA, not three competing ones.
    Do NOT apply this to lesson pages; they are F-pattern documents.

8.3 LAYER-CAKE PATTERN — applies to: long guides, HLD/LLD pages, FAQs, comparison pages.
    The reader jumps heading to heading and skips the prose between. Implement:
      - Headings that state the answer, not the topic: "Use a queue when writes outpace
        reads", not "Queues". Audit and rewrite heading text per track.
      - An <h2> every 200–300 words (1.5).
      - Bulleted lists with BOLD LEAD-INS so the first two words carry the point.
      - A table of contents that mirrors the heading text exactly.
    This is also the pattern that feeds Part 4: the same strong hierarchy that lets a
    human skim is what lets a retrieval system extract.

8.4 SPOTTED PATTERN — applies to: track index cards, the home page feature list, pricing-
    style or comparison grids. The eye bounces between high-contrast anchors and skips
    plain prose entirely. Implement:
      - Make the anchors real and few: badges (difficulty, time required), bold numbers,
        high-contrast buttons, callout boxes.
      - ONE high-contrast action per card — competing anchors cancel each other.
      - Verify contrast ratios actually differ between the anchor and its surroundings;
        a "standout" that does not stand out is the failure mode here. Measure it, do not
        eyeball it.

8.5 Why this is SEO and not decoration — state it in the PR description: a reader who
    lands from Google, cannot find the answer in three seconds and bounces back to the
    results ("pogo-sticking") is a ranking signal. F and layer-cake exist to prevent it.
    Verify the claim the layouts make: measure time-to-first-answer by loading a sample of
    pages in headless Chrome and checking the .answer box is above the fold at 390px.


=== PART 9 — THE BANNER ADS (LeetCode-style, AdSense) ===

Important: the slot system is ALREADY BUILT — do not rewrite it. [VERIFY] adSlot() in
scripts/render.js with three placements (mid / end / rail) and three render modes,
min-height reserved on every wrapper so a filled or unfilled slot cannot shift text,
src/js/ads.js pushing exactly one adsbygoogle.push({}) per <ins>, and a build that emits
no ad markup, no loader, no ads.txt and a strict frame-src while ADSENSE_ID is unset.
The CSP in _headers already carries the AdSense and Funding Choices origins.

What LeetCode actually does, and what to copy: a banner inside the problem description
directly under the constraints block. Here that maps to an in-content unit immediately
after the first runnable example — which is what the `mid` slot already is. Keep it as the
primary unit on every page type. Know that much of LeetCode's own banner is first-party
promo served from their domain, which is why a blocker does not stop it; an AdSense unit
in the same pixel position is blocked for a large share of a developer audience. Same
position, very different fill rate. Do not try to defeat blockers — renaming classes or
proxying Google's script violates the AdSense terms.

[BUILD] 9.1 HOUSE_ADS in scripts/site.config.js is an empty frozen array, so the third
    render mode — the house-ad fallback that fills an unfilled or blocked slot — renders
    nothing, and every unfilled impression is wasted space. Populate it with first-party
    banners for my own tool sites (the other directories under claudeProjects/): 728×90
    for mid/end, 300×600 for rail, self-hosted under assets/, explicit width and height.
    Then extend the slot so a given placement can be pinned to a specific house or
    affiliate banner instead of always taking HOUSE_ADS[0]. First-party banners are the
    legitimate answer to ad blocking: there is no third-party script to block.

[BUILD] 9.2 The right rail is position: sticky; top: 58px; max-height: calc(100vh - 58px);
    overflow-y: auto and holds a 300×600 unit below the table of contents. On a short
    viewport that clips the unit, and a clipped AdSense unit is a policy problem, not just
    a visual one. Test at 1280×720 and 1366×768 in a real browser and fix it.

[BUILD] 9.3 Wire a Google-certified CMP (Privacy & messaging / Funding Choices) behind a
    build flag, gated exactly the way ADSENSE_ID gates the ads: unset means no consent
    script, no widened CSP, nothing shipped. Without a TCF-integrated CMP Google simply
    stops serving ads to the EEA, UK and Switzerland, which is where the tier-1 RPM lives.
    BUILD-PLAN §7.3 is the spec, including that the banner is a render-blocking CLS source
    that must be budgeted against the CWV targets in 3.4 rather than discovered at launch.

9.4 Density and placement limits, asserted not audited: no top banner above the H1 on
    mobile; max 2 units on mobile; anchor ads off; Auto ads off (manual units only —
    Auto ads would inject the exact layout this site is positioned against); and zero ads
    permanently on every playground page, the legal pages, the author page, and the first
    screen of every lesson.

9.5 Do not commit a publisher id, a slot id, or a CMP id.


=== PART 10 — VERIFICATION (a green build proves nothing here) ===

 - Build, then GREP THE ARTEFACT, not the source. A unit test passing while the generated
   HTML is broken is this estate's most common failure mode.
 - Run the ads-on build with real-shaped placeholders:
     ADSENSE_ID=ca-pub-0000000000000000 ADSENSE_SLOT_MID=1234567890 \
     ADSENSE_SLOT_END=9876543210 ADSENSE_SLOT_RAIL=1357924680 \
     SITE_URL=https://example.com npm run build
   Confirm the <ins>, the loader, ads.js, ads.txt and the widened frame-src all appear.
   Then REBUILD DORMANT and confirm every one of them is gone before you commit.
 - Drive headless Chrome for anything that only exists at runtime — the rail clipping, ad
   CLS, the consent banner, above-the-fold checks, contrast measurement. Chrome is at
   "/c/Program Files/Google/Chrome/Application/chrome.exe" and
   --headless=new --dump-dom works.
 - npm run check, npm run check:content and the new npm run check:seo must all pass.
   Report failures plainly with the output; do not report done on a partial pass.
 - Before diagnosing anything: npm run build deletes the four generated root files
   (404.html, _headers, robots.txt, sitemap.xml) and restores them in its last two steps,
   so an interrupted build shows them deleted in git status and looks exactly like an ads
   defect. Let the build finish first.


=== PART 11 — WRITE DOWN HOW IT WAS DONE (a deliverable, not a summary) ===

I want to be able to do this myself on the next site, and to judge whether the SEO was
actually any good. So the explanation is part of the job.

11.1 Keep docs/SEO-ADS-WORKLOG.md running from your FIRST change, not from the end. One
     short entry per item above: date, what you changed, which files, what you measured
     before and after, what surprised you, and what you tried that did not work. The
     failures matter as much as the fixes — they are the part I cannot reconstruct later.

11.2 At the end, distil the log into two teaching documents. Plain language, short
     sentences, real numbers and real file paths from this repo — not generic SEO advice I
     could read anywhere. Assume I am not an SEO specialist: define each piece of jargon
     once, in one line, at first use, and prefer a concrete example from this repo over an
     abstract rule every time. If a section cannot be explained plainly, that is a sign
     the implementation is more complicated than it needs to be — say so rather than
     dressing it up.

     docs/SEO-PLAYBOOK.md must answer:
       - What SEO actually consists of here, in the order it matters, with this site as
         the worked example — on-page, off-page, technical, and the scanning patterns.
       - What the harness already did BEFORE this work versus what we added. Be specific:
         that is the baseline list I carry to the next site, and the thing I most need.
       - For each item added: what it is, which file does it, why it matters, and the
         command that proves it still works. A short paragraph each, then the command.
       - The before/after numbers. How many pages had over-length titles, how many were
         orphans, how deep each track was in clicks, what the LCP/INP/CLS numbers were,
         how many check:seo assertions now run. Without numbers this is an opinion.
       - What NOT to do and why — the things that look like SEO and are not: meta
         keywords, hreflang on a single-locale site, faking lastmod, publishing pages for
         volume, chasing a keyword a page does not actually answer.
       - The rules stated so I can apply them without rereading the whole document: one
         primary intent per URL, answer first, within three clicks of home, no orphan
         pages, measure the rendered text.
       - A copy-forward checklist — "to do this on a new site, in this order", numbered —
         so I can hand it to you verbatim next time.

     docs/ADS-PLAYBOOK.md must answer:
       - How the ad system works end to end, with the real call path (site.config.js →
         adSlot() in render.js → ads.js in the browser → Google's loader), because I will
         need to debug this at some point with no context.
       - Every environment variable: what it is, where in the AdSense dashboard the value
         comes from, and what happens if one is set and the others are not.
       - The three render modes — AdSense unit, affiliate/sponsor banner, house ad — and
         exactly when each is chosen.
       - Where each slot sits and WHY there: why the primary unit is after the first
         runnable example, why there is no banner above the H1 on mobile, why Auto ads
         are off, why every slot reserves its height.
       - The policy limits as a short self-check list: ad density, the zero-ad page
         types, no clipped units, no blocker evasion.
       - The honest part: roughly what share of this audience blocks ads, what that does
         to the revenue numbers, and why first-party banners — not more AdSense units —
         are the answer.
       - The runbook, as literal steps: from "no ads" to "ads live" (apply, get approved,
         set the variables, build, verify the artefact, deploy, confirm ads.txt), and the
         exact steps to turn it all off again.
       - What to look at in the AdSense dashboard after launch, and what a problem looks
         like there as opposed to a slow week.

11.3 Append the dated decisions from this work to docs/DECISIONS-AND-IDEAS.md in the
     format that file already uses — including anything you proposed that I declined, so
     neither of us reopens it later.

11.4 Add one short section to README.md pointing at both playbooks, so they are findable
     six months from now.
```

---

## What this deliberately leaves to the writing pass, not the build

Two items from the source conversation are content work: front-loading keywords
in the first two or three words of each paragraph (F-pattern), and holding the
layer-cake heading rhythm at an `<h2>` every 200–300 words. The prompt asks for
the *assertions* that measure both, not a rewrite of 500 pages — the rewrite
belongs to whoever is writing that track.

`scripts/check-content.js` already enforces the answer-first box, the ≥3 FAQ
entries and the no-skipped-heading rule that those patterns depend on, which is
why Part 8 extends those checks rather than inventing new ones.
