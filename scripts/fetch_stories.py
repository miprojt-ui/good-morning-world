#!/usr/bin/env python3
"""Fetch real positive-news stories from public RSS feeds and build data/stories.json.

No API keys, no accounts. Uses only the Python standard library.
Run locally:  python3 scripts/fetch_stories.py
GitHub Action runs it on a schedule and commits changes.
"""
from __future__ import annotations

import email.utils
import hashlib
import html
import json
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "stories.json"
UA = "GoodMorningWorld/1.0 (Poidh bounty #1627; RSS reader)"

FEEDS = [
    ("Good News Network", "https://www.goodnewsnetwork.org/", "https://www.goodnewsnetwork.org/feed/"),
    ("Reasons to be Cheerful", "https://reasonstobecheerful.world/", "https://reasonstobecheerful.world/feed/"),
    ("The Optimist Daily", "https://www.optimistdaily.com/", "https://www.optimistdaily.com/feed/"),
    ("YES! Magazine", "https://www.yesmagazine.org/", "https://www.yesmagazine.org/feed"),
    ("Good Good Good", "https://www.goodgoodgood.co/", "https://www.goodgoodgood.co/feed"),
]

# Headline-only filter: hold back outrage / tragedy framing, keep solutions and kindness.
NEGATIVE_TITLE_WORDS = [
    "death", "dead", "died", "dies", "killed", "killing", "murder", "massacre", "war", "attack",
    "shooting", "stabbed", "crash", "disaster", "tragedy", "fatal", "victim", "suicide", "abuse",
    "fraud", "scam", "arrested", "jailed", "prison", "riot", "outrage", "feud", "lawsuit", "sues",
    "controversy", "threat", "warning", "collapse", "bankruptcy", "layoff", "layoffs", "fired",
    "pollution", "extinction", "wildfire", "earthquake", "flood", "hurricane", "shooting",
    "hate", "racist", "sexist", "scandal", "corrupt", "banned", "crisis", "doom", "doomsday",
    "is dying", "could kill", "will kill", "danger", "dangerous", "toxic", "poison", "explosion",
]

CATEGORY_RULES = [
    ("Animals", ["animal", "animals", "dog", "dogs", "cat", "cats", "bird", "birds", "whale", "whales",
                 "elephant", "tiger", "panda", "turtle", "turtles", "bee", "bees", "wildlife", "species",
                 "pet", "pets", "penguin", "seal", "octopus", "sanctuary", "zoo", "orangutan", "lion",
                 "bear", "bears", "wolf", "wolves", "frog", "frogs", "butterfly", "butterflies"]),
    ("Planet", ["climate", "solar", "wind power", "ocean", "oceans", "forest", "forests", "river", "rivers",
                "recycling", "recycle", "conservation", "emissions", "renewable", "planet", "nature", "tree",
                "trees", "wetland", "wetlands", "coral", "reef", "clean energy", "battery", "electric",
                "geothermal", "green", "sustainability", "sustainable", "national park", "rewilding"]),
    ("Health", ["health", "hospital", "hospitals", "cancer", "disease", "vaccine", "therapy", "mental",
                "doctor", "doctors", "nurse", "nurses", "patient", "patients", "recovery", "malaria",
                "medicine", "wellbeing", "well-being", "healing", "cured", "treatment", "screening"]),
    ("Science", ["study", "studies", "research", "researchers", "scientists", "discovery", "discover",
                 "breakthrough", "nasa", "space", "telescope", "quantum", "invention", "invented",
                 "technology", "lab", "laboratory", "archaeologist", "fossil", "physics", "biologist"]),
    ("Kindness", ["kind", "kindness", "helped", "helping", "help", "volunteer", "volunteers", "donated",
                  "donation", "donations", "stranger", "strangers", "neighbor", "neighbors", "generosity",
                  "generous", "gift", "gifts", "random act", "good samaritan", "pay it forward"]),
    ("Community", ["community", "school", "schools", "student", "students", "teacher", "teachers",
                   "library", "libraries", "park", "city", "town", "neighborhood", "charity", "nonprofit",
                   "housing", "support", "local", "village", "family", "families", "child", "children"]),
]


def strip_html(text: str) -> str:
    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", text or "", flags=re.S | re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def parse_date(value: str | None) -> datetime | None:
    if not value:
        return None
    value = value.strip()
    try:
        dt = email.utils.parsedate_to_datetime(value)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        pass
    try:
        iso = value.replace("Z", "+00:00")
        dt = datetime.fromisoformat(iso)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def find_text(elem: ET.Element, names: list[str]) -> str | None:
    for name in names:
        for child in elem.iter():
            tag = child.tag.split("}")[-1].lower()
            if tag == name.lower() and child.text and child.text.strip():
                return child.text.strip()
    return None


def find_link(entry: ET.Element) -> str | None:
    # Atom <link href="...">
    for child in entry.iter():
        tag = child.tag.split("}")[-1].lower()
        if tag == "link":
            href = child.attrib.get("href")
            rel = child.attrib.get("rel", "alternate")
            if href and rel in ("alternate", ""):
                return href.strip()
            text = (child.text or "").strip()
            if text:
                return text
    return find_text(entry, ["guid", "id"])


def category_for(title: str) -> str:
    low = f" {title.lower()} "
    for name, words in CATEGORY_RULES:
        for word in words:
            if " " in word:
                if word in low:
                    return name
            elif re.search(r"\b" + re.escape(word) + r"(s|es|ing|ed)?\b", low):
                return name
    return "Good News"


def is_negative(title: str) -> bool:
    low = title.lower()
    return any(re.search(r"\b" + re.escape(w) + r"\b", low) for w in NEGATIVE_TITLE_WORDS)


def normalize_title(title: str) -> str:
    return re.sub(r"[^a-z0-9 ]", "", title.lower()).strip()


def fetch_feed(name: str, homepage: str, feed_url: str) -> dict:
    info = {"name": name, "homepage": homepage, "feed": feed_url, "ok": False, "count": 0, "error": None}
    try:
        req = urllib.request.Request(feed_url, headers={"User-Agent": UA, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml, */*"})
        with urllib.request.urlopen(req, timeout=25) as res:
            raw = res.read(3_000_000)
        root = ET.fromstring(raw)
        entries = []
        for child in root.iter():
            tag = child.tag.split("}")[-1].lower()
            if tag in ("item", "entry"):
                entries.append(child)
        stories = []
        for entry in entries[:25]:
            title = strip_html(find_text(entry, ["title"]) or "")
            link = find_link(entry) or ""
            if not title or not re.match(r"^https?://", link):
                continue
            summary = strip_html(find_text(entry, ["description", "summary", "encoded", "content"]) or "")
            summary = re.sub(r"\s+", " ", summary)[:220].strip()
            date_raw = find_text(entry, ["pubDate", "published", "updated", "date"])
            dt = parse_date(date_raw)
            stories.append({
                "title": title[:180],
                "link": link.split("#")[0],
                "summary": summary,
                "published_at": dt.isoformat().replace("+00:00", "Z") if dt else None,
                "source": name,
                "source_homepage": homepage,
            })
        info["ok"] = True
        info["count"] = len(stories)
        return {"info": info, "stories": stories}
    except Exception as e:
        info["error"] = str(e)[:200]
        return {"info": info, "stories": []}


def main(offline_path: str | None = None):
    all_stories = []
    rejected = 0
    source_info = []
    if offline_path:
        raw = json.loads(Path(offline_path).read_text(encoding="utf-8"))
        all_stories = raw.get("stories", [])
        source_info = raw.get("sources", [])
    else:
        for name, homepage, url in FEEDS:
            fetched = fetch_feed(name, homepage, url)
            source_info.append(fetched["info"])
            all_stories.extend(fetched["stories"])

    seen_links = set()
    seen_titles = set()
    clean = []
    for story in all_stories:
        title = story["title"].strip()
        link = story["link"].strip()
        if not title or not link or link in seen_links:
            continue
        norm = normalize_title(title)
        if not norm or norm in seen_titles:
            continue
        if is_negative(title):
            rejected += 1
            continue
        seen_links.add(link)
        seen_titles.add(norm)
        story = dict(story)
        story["id"] = hashlib.sha1(link.encode("utf-8")).hexdigest()[:10]
        story["category"] = category_for(title)
        story["summary"] = re.sub(r"\s+", " ", story.get("summary") or "").strip()[:220]
        clean.append(story)

    clean.sort(key=lambda s: s.get("published_at") or "", reverse=True)
    # Keep a generous recent window; don't drop everything if a feed has an older item.
    clean = clean[:80]
    now_iso = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    payload = {
        "generated_at": now_iso,
        "sources": source_info,
        "total_fetched": len(all_stories),
        "rejected_titles": rejected,
        "story_count": len(clean),
        "method": "Public RSS feeds; headlines with tragedy/outrage words held back; duplicates merged by title and link; summaries truncated; every card links to the original publisher.",
        "stories": clean,
    }
    # If nothing changed, keep the previous generated_at so scheduled runs don't
    # create empty "freshness only" commits. A new story or source status change
    # refreshes the timestamp.
    if OUT.exists():
        try:
            old = json.loads(OUT.read_text(encoding="utf-8"))
            a = {k: v for k, v in payload.items() if k != "generated_at"}
            b = {k: v for k, v in old.items() if k != "generated_at"}
            if a == b and old.get("generated_at"):
                payload["generated_at"] = old["generated_at"]
        except Exception:
            pass
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"out": str(OUT), "generated_at": payload["generated_at"], "sources_ok": sum(1 for s in source_info if s.get("ok")), "total_fetched": payload["total_fetched"], "rejected_titles": rejected, "story_count": len(clean), "sample": clean[0]["title"] if clean else None}, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
