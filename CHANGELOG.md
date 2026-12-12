# Changelog

## Release (2026-12-12)

* starpod 3.0.0 (major)

#### :boom: Breaking Change
* `starpod`
  * [#141](https://github.com/Skill-Issue-Studios-LLC/starpod/pull/141) Sponsor logos: square SVG or PNG, as a file or a URL ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### :rocket: Enhancement
* `starpod`
  * [#145](https://github.com/Skill-Issue-Studios-LLC/starpod/pull/145) Add a head option for extra tags in every page's <head> ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#144](https://github.com/Skill-Issue-Studios-LLC/starpod/pull/144) Parse feeds with fast-xml-parser 5, without rss-to-json ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#140](https://github.com/Skill-Issue-Studios-LLC/starpod/pull/140) Read guests and sponsors from a cast file, and give unnamed episodes the show's hosts ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### :house: Internal
* [#143](https://github.com/Skill-Issue-Studios-LLC/starpod/pull/143) Update release-plan setup to the current template ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### Committers: 1
- Robbie Wagner ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

## Release (2026-12-11)

* starpod 2.1.0 (minor)

#### :rocket: Enhancement
* `starpod`
  * [#138](https://github.com/Skill-Issue-Studios-LLC/starpod/pull/138) feat(search): show-notes search with Pagefind, word-start matching ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#137](https://github.com/Skill-Issue-Studios-LLC/starpod/pull/137) Let an episode link a sponsor through its own URL ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### :bug: Bug Fix
* `starpod`
  * [#135](https://github.com/Skill-Issue-Studios-LLC/starpod/pull/135) Fix /sitemap-index.xml 404 on Vercel ([@argyleink](https://github.com/argyleink))

#### :house: Internal
* `starpod`
  * [#139](https://github.com/Skill-Issue-Studios-LLC/starpod/pull/139) Point links at the repo's new home ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### Committers: 2
- Adam Argyle ([@argyleink](https://github.com/argyleink))
- Robbie Wagner ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

## Release (2026-12-07)

* starpod 2.0.1 (patch)

#### :bug: Bug Fix
* `starpod`
  * [#133](https://github.com/shipshapecode/starpod/pull/133) Let Vercel serve the widths Starpod's images ask for ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### Committers: 1
- Robbie Wagner ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

## Release (2026-12-06)

* starpod 2.0.0 (major)

#### :boom: Breaking Change
* `starpod`
  * [#126](https://github.com/shipshapecode/starpod/pull/126) Deploy Starpod anywhere: Node by default, Vercel extras only under its adapter ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#131](https://github.com/shipshapecode/starpod/pull/131) Upgrade to Astro 7 to close the AVIF and Host header advisories ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#110](https://github.com/shipshapecode/starpod/pull/110) Video-first media redesign ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### :rocket: Enhancement
* `starpod`
  * [#122](https://github.com/shipshapecode/starpod/pull/122) Download a build's feed transcripts eight at a time, ahead of the pages ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#103](https://github.com/shipshapecode/starpod/pull/103) Move the rail's script to rail.ts and hydrate the search palette when idle ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#96](https://github.com/shipshapecode/starpod/pull/96) Sample the video glow's colour only while playing, and write it as oklch() ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#104](https://github.com/shipshapecode/starpod/pull/104) Identify people and episodes the same way on every page ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#107](https://github.com/shipshapecode/starpod/pull/107) Drop the always-true data-world="stage" scope from the stage styles ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#111](https://github.com/shipshapecode/starpod/pull/111) Give the feed fetch a deadline again ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#72](https://github.com/shipshapecode/starpod/pull/72) Read episode video and timed transcript lines from the feed ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### :bug: Bug Fix
* `starpod`
  * [#132](https://github.com/shipshapecode/starpod/pull/132) End a section link's glide when its re-aimed scroll has nowhere to go ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#129](https://github.com/shipshapecode/starpod/pull/129) Hand Astro only remote artwork it can load ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#128](https://github.com/shipshapecode/starpod/pull/128) Test the phone card paused, and fill its More episodes when it opens ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#127](https://github.com/shipshapecode/starpod/pull/127) Read the item shapes real feeds send instead of failing the build ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#114](https://github.com/shipshapecode/starpod/pull/114) Keep scroll-revealed headings out of scroll anchoring, so WebKit lands section links under the bar ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#118](https://github.com/shipshapecode/starpod/pull/118) Keep the card closed when the dock's pause or play is tapped ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#100](https://github.com/shipshapecode/starpod/pull/100) Keep the engine's place through a source change, and retry a failed shelf once per opening ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#99](https://github.com/shipshapecode/starpod/pull/99) Open the now-playing card at its top ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### :house: Internal
* Other
  * [#130](https://github.com/shipshapecode/starpod/pull/130) Run the e2e suite on a fixture site with its own feed, media and database ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#119](https://github.com/shipshapecode/starpod/pull/119) Give the picture's flights time to land on CI's WebKit ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#117](https://github.com/shipshapecode/starpod/pull/117) Serve a short local MP3 to the audio Up next test ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#113](https://github.com/shipshapecode/starpod/pull/113) Wait for the palette's own load in its test, not for network idle ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
* `starpod`
  * [#116](https://github.com/shipshapecode/starpod/pull/116) Rename the MarkdownTranscript island to InteractiveTranscript ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#115](https://github.com/shipshapecode/starpod/pull/115) Open the palette from the card without waiting a frame, and fix the WebKit palette flakes ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
  * [#112](https://github.com/shipshapecode/starpod/pull/112) Keep the Impeccable tool's working files out of the repo ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### Committers: 1
- Robbie Wagner ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

## Release (2026-09-02)

* starpod 1.1.0 (minor)

#### :rocket: Enhancement
* `starpod`
  * [#66](https://github.com/shipshapecode/starpod/pull/66) Generalize Breadcrumbs and drop legacy favicon tags ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### Committers: 1
- Robbie Wagner ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

## Release (2026-08-30)

* starpod 1.0.1 (patch)

#### :bug: Bug Fix
* `starpod`
  * [#64](https://github.com/shipshapecode/starpod/pull/64) Emit site.standard.publication link tag from the package Layout ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### Committers: 1
- Robbie Wagner ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

## Release (2026-08-29)

* starpod 1.0.0 (major)

#### :boom: Breaking Change
* `starpod`
  * [#60](https://github.com/shipshapecode/starpod/pull/60) Convert Starpod into an installable Astro integration ([@RobbieTheWagner](https://github.com/RobbieTheWagner))

#### Committers: 1
- Robbie Wagner ([@RobbieTheWagner](https://github.com/RobbieTheWagner))
