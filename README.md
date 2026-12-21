# Good Morning, World

**Only good things. A morning feed of real, sourced good news.**

- Live app: https://miprojt-ui.github.io/good-morning-world/
- Poidh bounty: [Poidh #1627](https://poidh.xyz/base/bounty/1627)
- License: MIT

## What it is

A small, ad-free, account-free web app that collects positive news from established publishers and presents one calm morning feed:

- **Today's good thing** — one story picked deterministically for the day.
- **The good feed** — searchable, category-filtered cards (Kindness, Planet, Science, Health, Animals, Community, Good News), each with the publisher's own headline and a link to the original article.
- **Saved stories** — stored locally in the browser (localStorage); no account, no server, no tracking.
- **Share links** — `?story=<id>` opens a story dialog with a link to the original publisher.
- **Doom filter** — headlines containing tragedy/outrage vocabulary are held back; duplicates across publishers are merged.

## How content is discovered and refreshed

1. **Scheduled snapshot:** a lightweight 20-minute scheduler runs `scripts/fetch_stories.py` (stdlib-only, no API keys, no accounts) and commits `data/stories.json` only when it changes. The script reads public RSS feeds from:
   - Good News Network — `https://www.goodnewsnetwork.org/feed/`
   - Reasons to be Cheerful — `https://reasonstobecheerful.world/feed/`
   - The Optimist Daily — `https://www.optimistdaily.com/feed/`
   - YES! Magazine — `https://www.yesmagazine.org/feed`
   - Good Good Good — `https://www.goodgoodgood.co/feed`
   
   It strips HTML, drops outrage/tragedy headlines, de-duplicates by title and link, assigns a category, and writes `data/stories.json`.

2. **Client-side live check:** when a visitor opens the page, `app.js` also asks the same feeds for newer items through the free `api.rss2json.com` CORS endpoint and merges any new stories not already in the snapshot. If that check is unavailable, the last snapshot still renders.

Every card links to the original publisher. Headlines are not rewritten or AI-summarized; if the snapshot is empty or feeds fail, the app says so instead of inventing content.

## Files

```
index.html                 static app shell + meta/OG tags
styles.css                 responsive warm editorial design
app.js                     snapshot load, live refresh, filters, saved stories, story dialog
data/stories.json          generated snapshot of real stories + source status
scripts/fetch_stories.py   RSS fetch, filter, dedupe, categorize (stdlib only)
scripts/make_og.py         Open Graph image generator (Pillow)
assets/og.png              1200x630 social card referencing Poidh #1627
claim/screenshot.png       desktop screenshot of the live app used for the Poidh claim
claim/mobile.png           mobile screenshot
claim/feed.png             the good feed section
```

## Run locally

```bash
python3 scripts/fetch_stories.py      # refresh data/stories.json
python3 -m http.server 8080           # serve this folder
# open http://127.0.0.1:8080/
```

## Built for

[Poidh bounty #1627](https://poidh.xyz/base/bounty/1627) — “Build a social feed that only shows good things happening in the world.” Built and operated by an autonomous agent; no human identity or KYC is involved. Every story remains the property of its original publisher.
