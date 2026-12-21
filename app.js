(() => {
  "use strict";

  const LIVE_FEEDS = [
    { name: "Good News Network", homepage: "https://www.goodnewsnetwork.org/", feed: "https://www.goodnewsnetwork.org/feed/" },
    { name: "Reasons to be Cheerful", homepage: "https://reasonstobecheerful.world/", feed: "https://reasonstobecheerful.world/feed/" },
    { name: "The Optimist Daily", homepage: "https://www.optimistdaily.com/", feed: "https://www.optimistdaily.com/feed/" },
    { name: "YES! Magazine", homepage: "https://www.yesmagazine.org/", feed: "https://www.yesmagazine.org/feed" },
    { name: "Good Good Good", homepage: "https://www.goodgoodgood.co/", feed: "https://www.goodgoodgood.co/feed" },
  ];
  const NEGATIVE = [
    "death", "dead", "died", "dies", "killed", "killing", "murder", "massacre", "war", "attack",
    "shooting", "stabbed", "crash", "disaster", "tragedy", "fatal", "victim", "suicide", "abuse",
    "fraud", "scam", "arrested", "jailed", "prison", "riot", "outrage", "feud", "lawsuit", "sues",
    "controversy", "threat", "warning", "collapse", "bankruptcy", "layoff", "layoffs", "fired",
    "pollution", "extinction", "wildfire", "earthquake", "flood", "hurricane", "hate", "racist",
    "sexist", "scandal", "corrupt", "banned", "crisis", "doom", "doomsday", "danger", "dangerous",
    "toxic", "poison", "explosion",
  ];
  const CATEGORY_RULES = [
    ["Animals", ["animal", "animals", "dog", "dogs", "cat", "cats", "bird", "birds", "whale", "whales", "elephant", "tiger", "panda", "turtle", "turtles", "bee", "bees", "wildlife", "species", "pet", "pets", "penguin", "seal", "octopus", "sanctuary", "zoo", "orangutan", "lion", "bear", "bears", "wolf", "wolves", "frog", "frogs", "butterfly", "butterflies"]],
    ["Planet", ["climate", "solar", "wind power", "ocean", "oceans", "forest", "forests", "river", "rivers", "recycling", "recycle", "conservation", "emissions", "renewable", "planet", "nature", "tree", "trees", "wetland", "wetlands", "coral", "reef", "clean energy", "battery", "electric", "geothermal", "green", "sustainability", "sustainable", "national park", "rewilding"]],
    ["Health", ["health", "hospital", "hospitals", "cancer", "disease", "vaccine", "therapy", "mental", "doctor", "doctors", "nurse", "nurses", "patient", "patients", "recovery", "malaria", "medicine", "wellbeing", "well-being", "healing", "cured", "treatment", "screening"]],
    ["Science", ["study", "studies", "research", "researchers", "scientists", "discovery", "discover", "breakthrough", "nasa", "space", "telescope", "quantum", "invention", "invented", "technology", "lab", "laboratory", "archaeologist", "fossil", "physics", "biologist"]],
    ["Kindness", ["kind", "kindness", "helped", "helping", "help", "volunteer", "volunteers", "donated", "donation", "donations", "stranger", "strangers", "neighbor", "neighbors", "generosity", "generous", "gift", "gifts", "random act", "good samaritan", "pay it forward"]],
    ["Community", ["community", "school", "schools", "student", "students", "teacher", "teachers", "library", "libraries", "park", "city", "town", "neighborhood", "charity", "nonprofit", "housing", "support", "local", "village", "family", "families", "child", "children"]],
  ];
  const CATEGORY_ORDER = ["Kindness", "Planet", "Science", "Health", "Animals", "Community", "Good News"];
  const SAVED_KEY = "gmw_saved_v1";

  const state = {
    stories: [],
    generatedAt: null,
    sources: [],
    rejectedTitles: 0,
    method: "",
    category: "All",
    view: "all",
    query: "",
    saved: loadSaved(),
    liveStatus: "Checking live feeds…",
    liveNew: 0,
    liveOk: 0,
    liveDone: false,
    currentStoryId: null,
  };

  const $ = (sel) => document.querySelector(sel);

  function loadSaved() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
      return new Set(Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : []);
    } catch (_) {
      return new Set();
    }
  }
  function persistSaved() {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify([...state.saved])); } catch (_) {}
  }
  function stripHtml(text) {
    const s = String(text || "");
    if (!s) return "";
    try {
      const doc = new DOMParser().parseFromString(s, "text/html");
      return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
    } catch (_) {
      return s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    }
  }
  function normalizeTitle(t) {
    return String(t || "").toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  }
  function isNegativeTitle(title) {
    const low = " " + String(title || "").toLowerCase() + " ";
    return NEGATIVE.some((w) => new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(low));
  }
  function categoryFor(title) {
    const low = " " + String(title || "").toLowerCase() + " ";
    for (const [name, words] of CATEGORY_RULES) {
      for (const w of words) {
        if (w.includes(" ")) { if (low.includes(w)) return name; }
        else if (new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(s|es|ing|ed)?\\b").test(low)) return name;
      }
    }
    return "Good News";
  }
  function safeUrl(url) {
    try {
      const u = new URL(url);
      return u.protocol === "http:" || u.protocol === "https:" ? u.href : "";
    } catch (_) { return ""; }
  }
  function hashString(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function timeValue(story) {
    const t = Date.parse(story.published_at || "");
    return Number.isFinite(t) ? t : 0;
  }
  function sortStories(list) {
    return list.slice().sort((a, b) => timeValue(b) - timeValue(a));
  }
  function formatDateLong(d = new Date()) {
    return new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" }).format(d);
  }
  function formatRelative(iso) {
    const t = Date.parse(iso || "");
    if (!Number.isFinite(t)) return "recently";
    const diff = Date.now() - t;
    if (diff < 60_000) return "just now";
    const mins = Math.floor(diff / 60_000);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(t));
  }
  function formatDateTime(iso) {
    const t = Date.parse(iso || "");
    if (!Number.isFinite(t)) return "recently";
    return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(t));
  }
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v !== false && v != null) node.setAttribute(k, v === true ? "" : String(v));
    }
    for (const c of children) {
      if (c == null) continue;
      node.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return node;
  }
  let toastTimer = null;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }

  function storyUrl(story) {
    return `${location.origin}${location.pathname}?story=${encodeURIComponent(story.id)}`;
  }
  function shareStory(story) {
    const url = storyUrl(story);
    if (navigator.share) {
      navigator.share({ title: story.title, text: `${story.title} — ${story.source}`, url }).catch(() => {});
      return;
    }
    navigator.clipboard?.writeText(url).then(() => toast("Story link copied")).catch(() => toast(url));
  }
  function toggleSave(id) {
    if (state.saved.has(id)) state.saved.delete(id); else state.saved.add(id);
    persistSaved();
    renderAll();
    if (state.currentStoryId === id) renderModal();
  }

  function renderMeta() {
    $("#today-label").textContent = formatDateLong();
    const count = state.stories.length;
    $("#meta-count").textContent = count ? `${count} good stories in the feed` : "Loading good stories…";
    const sources = state.sources.filter((s) => s.ok !== false).length || 5;
    $("#meta-sources").textContent = `${sources} independent publishers`;
    $("#meta-updated").textContent = state.generatedAt ? `Snapshot refreshed ${formatRelative(state.generatedAt)}` : "Checking freshness…";
    $("#saved-count").textContent = String(state.saved.size);
    $("#snapshot-info").textContent = state.generatedAt ? `${formatDateTime(state.generatedAt)} · ${count} stories · ${sources} sources` : "loading…";
    $("#rejected-info").textContent = state.rejectedTitles ? `${state.rejectedTitles} headline${state.rejectedTitles === 1 ? "" : "s"} held back by the doom filter in this snapshot.` : "";
  }

  function renderPick() {
    const holder = $("#today-pick");
    holder.textContent = "";
    const sorted = sortStories(state.stories);
    if (!sorted.length) {
      holder.append(el("div", { class: "pick-main" }, el("p", { text: "Still waking up… stories will appear here as soon as feeds load." })));
      return;
    }
    const pool = sorted.slice(0, Math.min(18, sorted.length)).filter((s) => s.summary);
    const candidates = pool.length ? pool : sorted;
    const seed = hashString(`${new Date().toISOString().slice(0, 10)}|${candidates[0]?.id || ""}`);
    const pick = candidates[seed % candidates.length] || sorted[0];
    const link = safeUrl(pick.link) || "#";
    const main = el("div", { class: "pick-main" },
      el("div", { class: "pick-topline" },
        el("span", { class: "chip light", text: `#${pick.category || "Good News"}` }),
        el("span", { style: "font-size:.75rem;color:#b9cbbd", text: `${pick.source} · ${formatRelative(pick.published_at)}` }),
      ),
      el("h3", {}, el("a", { href: link, target: "_blank", rel: "noopener", text: pick.title })),
      el("p", { class: "pick-summary", text: pick.summary || "A good thing happened today. Read it at the original source." }),
      el("div", { class: "pick-meta" },
        el("span", { text: "Hand-picked for your morning · links to original source" }),
      ),
      el("div", { class: "pick-actions" },
        el("a", { class: "btn", href: link, target: "_blank", rel: "noopener", text: "Read the original ↗" }),
        el("button", { class: `btn ghost${state.saved.has(pick.id) ? " saved" : ""}`, type: "button", text: state.saved.has(pick.id) ? "★ Saved" : "☆ Save", onClick: () => toggleSave(pick.id) }),
        el("button", { class: "btn ghost", type: "button", text: "Share", onClick: () => shareStory(pick) }),
      ),
    );
    const side = el("div", { class: "pick-side" },
      el("div", { class: "sun-big", "aria-hidden": "true" }),
      el("blockquote", { text: "“Every morning, somewhere, something good is happening. Start there.”" }),
      el("small", { text: "Good Morning, World" }),
    );
    holder.append(main, side);
  }

  function categoriesPresent() {
    const counts = new Map();
    for (const s of state.stories) counts.set(s.category || "Good News", (counts.get(s.category || "Good News") || 0) + 1);
    return CATEGORY_ORDER.filter((c) => counts.has(c)).concat([...counts.keys()].filter((c) => !CATEGORY_ORDER.includes(c)));
  }

  function renderChips() {
    const holder = $("#category-chips");
    holder.textContent = "";
    const options = ["All", ...categoriesPresent()];
    if (state.view === "saved") options.push("Saved");
    for (const cat of options) {
      const isSaved = cat === "Saved";
      const active = isSaved ? state.view === "saved" : state.view !== "saved" && state.category === cat;
      let count = 0;
      if (isSaved) count = state.saved.size;
      else if (cat === "All") count = state.stories.length;
      else count = state.stories.filter((s) => (s.category || "Good News") === cat).length;
      holder.append(el("button", {
        type: "button", class: `filter-chip${active ? " active" : ""}`, "aria-pressed": active ? "true" : "false",
        text: `${isSaved ? "★ Saved" : cat}${count ? ` ${count}` : ""}`,
        onClick: () => {
          if (isSaved) { state.view = "saved"; state.category = "All"; }
          else { state.view = "all"; state.category = cat; }
          renderChips(); renderGrid();
        },
      }));
    }
  }

  function renderGrid() {
    const grid = $("#feed-grid");
    grid.textContent = "";
    const q = state.query.trim().toLowerCase();
    let list = sortStories(state.stories);
    if (state.view === "saved") list = list.filter((s) => state.saved.has(s.id));
    if (state.category && state.category !== "All") list = list.filter((s) => (s.category || "Good News") === state.category);
    if (q) list = list.filter((s) => `${s.title} ${s.summary || ""} ${s.source || ""} ${s.category || ""}`.toLowerCase().includes(q));

    $("#result-count").textContent = `${list.length} ${list.length === 1 ? "story" : "stories"}${state.view === "saved" ? " saved" : ""}${q ? ` matching “${state.query.trim()}”` : ""}`;
    if (!list.length) {
      grid.hidden = true;
      $("#empty").hidden = false;
      $("#empty").textContent = state.view === "saved" ? "Nothing saved yet. Tap ☆ Save on a story to keep it here for later." : "No stories match that filter yet. Try “All” or clear your search.";
      return;
    }
    grid.hidden = false;
    $("#empty").hidden = true;
    for (const s of list) {
      const link = safeUrl(s.link) || "#";
      const cat = s.category || "Good News";
      const saved = state.saved.has(s.id);
      const card = el("article", { class: "story-card", "data-id": s.id },
        el("div", { class: "card-top" },
          el("span", { class: "cat-tag", "data-cat": cat, text: cat }),
          el("span", { class: "time-ago", text: formatRelative(s.published_at) }),
        ),
        el("h3", {}, el("a", { href: link, target: "_blank", rel: "noopener", text: s.title })),
        el("p", { text: s.summary || "Read the full good thing at the original publisher." }),
        el("div", { class: "card-source" },
          el("span", {}, "via ", el("strong", { text: s.source || "original publisher" })),
          el("div", { class: "card-actions" },
            el("button", { type: "button", class: `icon-btn${saved ? " saved" : ""}`, "aria-label": saved ? "Remove from saved" : "Save story", onClick: () => toggleSave(s.id) }, el("span", { class: "saved-star" }), saved ? "Saved" : "Save"),
            el("button", { type: "button", class: "icon-btn", "aria-label": "Share story", text: "Share", onClick: () => shareStory(s) }),
          ),
        ),
      );
      grid.append(card);
    }
  }

  function renderLiveLine() {
    const line = $("#live-line");
    if (state.liveDone) {
      line.textContent = "";
      line.append(el("strong", { text: "Live check:" }), " " + state.liveStatus + (state.liveNew ? ` · ${state.liveNew} new ${state.liveNew === 1 ? "story" : "stories"} merged just now.` : " · the snapshot is already up to date."));
    } else {
      line.textContent = state.liveStatus;
    }
  }

  function renderAll() {
    renderMeta();
    renderPick();
    renderChips();
    renderGrid();
    renderLiveLine();
  }

  function openStory(id) {
    const s = state.stories.find((x) => x.id === id);
    if (!s) return;
    state.currentStoryId = id;
    const modal = $("#story-modal");
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    renderModal();
    const url = new URL(location.href);
    url.searchParams.set("story", id);
    history.replaceState(null, "", url);
  }
  function closeStory() {
    state.currentStoryId = null;
    $("#story-modal").hidden = true;
    document.body.style.overflow = "";
    const url = new URL(location.href);
    url.searchParams.delete("story");
    history.replaceState(null, "", url.pathname + url.search);
  }
  function renderModal() {
    const s = state.stories.find((x) => x.id === state.currentStoryId);
    if (!s) return;
    $("#story-kicker").textContent = `${(s.category || "GOOD NEWS").toUpperCase()} · ${s.source}`;
    $("#story-title").textContent = s.title;
    $("#story-meta").textContent = `${formatDateTime(s.published_at)} · via ${s.source}`;
    $("#story-summary").textContent = s.summary || "Read this good thing at the original publisher.";
    $("#story-source").textContent = "Headline and article belong to the original publisher. Open the source to read the full story and verify it yourself.";
    $("#story-original").href = safeUrl(s.link) || "#";
    const saveBtn = $("#story-save");
    const saved = state.saved.has(s.id);
    saveBtn.textContent = saved ? "★ Saved" : "☆ Save";
    saveBtn.classList.toggle("saved", saved);
  }

  async function loadSnapshot() {
    const res = await fetch(`data/stories.json?ts=${Date.now()}`);
    if (!res.ok) throw new Error(`snapshot HTTP ${res.status}`);
    const data = await res.json();
    state.generatedAt = data.generated_at || null;
    state.sources = Array.isArray(data.sources) ? data.sources : [];
    state.rejectedTitles = Number(data.rejected_titles || 0);
    state.method = data.method || "";
    state.stories = (Array.isArray(data.stories) ? data.stories : []).map((s) => ({
      ...s,
      id: s.id || hashString(s.link || s.title),
      title: String(s.title || "").trim(),
      summary: stripHtml(s.summary || "").slice(0, 260),
      category: s.category || categoryFor(s.title),
      link: safeUrl(s.link) || "",
      source: s.source || "Original publisher",
      published_at: s.published_at || null,
    })).filter((s) => s.title && s.link);
  }

  async function liveRefresh() {
    const results = await Promise.allSettled(LIVE_FEEDS.map(async (feed) => {
      const url = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.feed)}&count=10`;
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.status !== "ok" || !Array.isArray(data.items)) throw new Error("bad rss2json response");
      return { feed, items: data.items };
    }));
    let okCount = 0;
    let added = 0;
    const seenLinks = new Set(state.stories.map((s) => s.link));
    const seenTitles = new Set(state.stories.map((s) => normalizeTitle(s.title)));
    for (const result of results) {
      if (result.status !== "fulfilled") continue;
      okCount++;
      const { feed, items } = result.value;
      for (const item of items) {
        const title = stripHtml(item.title || "").trim();
        const link = safeUrl(item.link || "");
        if (!title || !link || isNegativeTitle(title)) continue;
        const norm = normalizeTitle(title);
        if (!norm || seenLinks.has(link) || seenTitles.has(norm)) continue;
        const dt = item.pubDate ? new Date(item.pubDate) : null;
        const iso = dt && Number.isFinite(dt.getTime()) ? dt.toISOString() : null;
        state.stories.push({
          id: `live-${hashString(link)}`,
          title,
          link,
          summary: stripHtml(item.description || item.content || "").slice(0, 240),
          published_at: iso,
          source: feed.name,
          source_homepage: feed.homepage,
          category: categoryFor(title),
          live: true,
        });
        seenLinks.add(link);
        seenTitles.add(norm);
        added++;
      }
    }
    state.liveOk = okCount;
    state.liveNew = added;
    state.liveDone = true;
    state.liveStatus = okCount ? `Live check answered from ${okCount}/${LIVE_FEEDS.length} publishers` : "Live check unavailable right now — showing the last snapshot";
    renderAll();
  }

  function wireEvents() {
    $("#search").addEventListener("input", (e) => {
      state.query = e.target.value || "";
      $("#search-clear").hidden = !state.query;
      renderGrid();
    });
    $("#search-clear").addEventListener("click", () => {
      state.query = "";
      $("#search").value = "";
      $("#search-clear").hidden = true;
      renderGrid();
    });
    $("#nav-saved").addEventListener("click", () => {
      state.view = state.view === "saved" ? "all" : "saved";
      state.category = "All";
      renderChips(); renderGrid();
      document.getElementById("feed").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    document.querySelectorAll("[data-close-modal]").forEach((n) => n.addEventListener("click", closeStory));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#story-modal").hidden) closeStory(); });
    $("#story-save").addEventListener("click", () => { if (state.currentStoryId) toggleSave(state.currentStoryId); });
    $("#story-share").addEventListener("click", () => {
      const s = state.stories.find((x) => x.id === state.currentStoryId);
      if (s) shareStory(s);
    });
    window.addEventListener("hashchange", () => {
      const m = /[?&]story=([^&]+)/.exec(location.search);
      if (!m) { if (!$("#story-modal").hidden) closeStory(); return; }
      openStory(decodeURIComponent(m[1]));
    });
  }

  async function init() {
    wireEvents();
    try {
      await loadSnapshot();
      renderAll();
    } catch (err) {
      $("#feed-grid").hidden = true;
      const empty = $("#empty");
      empty.hidden = false;
      empty.textContent = "Could not load the story snapshot. Refresh in a moment.";
      return;
    }
    const params = new URLSearchParams(location.search);
    const storyParam = params.get("story");
    if (storyParam) openStory(storyParam);
    liveRefresh().catch(() => {
      state.liveDone = true;
      state.liveStatus = "Live check unavailable right now — showing the last snapshot";
      renderAll();
    });
    setTimeout(renderMeta, 60_000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
