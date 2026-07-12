# memoryglass

Web apps built for the Meta AI glasses with display (600×600 screen, d-pad / gesture navigation).

## Apps

| App | File | What it does |
|-----|------|--------------|
| **MemoryGlass** | `index.html` | Remember where you put things and recall them later |
| **GlassBrowser** | `browser.html` | Enter any web URL (or dictate a search) and read the page on your glasses |

## GlassBrowser

A web browser designed for the glasses display:

- **URL bar** — type or dictate a URL, or any search phrase (searches DuckDuckGo)
- **Reader mode (default)** — page content is fetched through a text-extraction proxy
  (`r.jina.ai`, with an `allorigins.win` fallback) and rendered as clean, large,
  glasses-readable text. This works even for sites that block being embedded.
- **Full-site mode (🌐)** — loads the real page in an iframe for sites that allow it
- **Links are navigable** — swipe left/right to jump between links, pinch/Enter to follow
- **Quick links & history** — recent pages are saved on-device (localStorage)

### Controls

| Gesture / key | Home screen | Reader view |
|---|---|---|
| Swipe up / down (↑ ↓) | Move between items | Scroll the page |
| Swipe left / right (← →) | — | Jump between links |
| Pinch / Enter | Select | Open focused link |
| Back / Esc | — | Return home |

## Installing on your glasses

These are plain static web pages — nothing to build or install. You "install" them by
hosting them at a URL and opening that URL in the glasses browser:

1. **Host it** — enable GitHub Pages for this repo
   (*Settings → Pages → Deploy from branch → `main` / root*).
   Your apps will be live at:
   - `https://<your-username>.github.io/memoryglass/` (MemoryGlass)
   - `https://<your-username>.github.io/memoryglass/browser.html` (GlassBrowser)
2. **Open it on the glasses** — ask Meta AI to open the browser and go to that URL,
   or send the link to your glasses from your phone.
3. **Bookmark it** in the glasses browser so it's one tap away — that's as close to
   an "installed app" as the glasses' web runtime allows.
