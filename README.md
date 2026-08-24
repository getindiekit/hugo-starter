# indiekit-hugo-starter

A working [Indiekit](https://getindiekit.com) + [Hugo](https://gohugo.io) site. Click
**Use this template**, and you have a site that publishes posts and serves them at the
URLs Indiekit reports.

## Quick start

Install Hugo (a single static binary — do not use a package manager version, which is
often years old). Release assets embed the version, so resolve the latest tag first:

```sh
mkdir -p .tools
TAG=$(curl -sfL https://api.github.com/repos/gohugoio/hugo/releases/latest | grep -m1 '"tag_name"' | cut -d'"' -f4)
curl -sfL "https://github.com/gohugoio/hugo/releases/download/$TAG/hugo_extended_${TAG#v}_linux-amd64.tar.gz" | tar -xz -C .tools hugo
export PATH="$PWD/.tools:$PATH"   # add to your shell profile to make it permanent
```

`.tools/` is gitignored, so the 60 MB binary never lands in your repo. Check it worked:

```sh
hugo version
```

Then:

```sh
npm install
cp .env.example .env      # set SECRET to a long random string
npm start                 # Indiekit on :3000
```

Visit `http://localhost:3000/auth/new-password`, set a password, copy the generated value
into `PASSWORD_SECRET`, and restart. Then in a second terminal:

```sh
npm run build && npm run serve   # your site on :8080
```

Publish a post in Indiekit, then **re-run `npm run build`** and open the URL it gave you.
Nothing watches for you: `npm run build` is one-shot, so a freshly published post 404s
until you rebuild.

When you deploy, set `INDIEKIT_URL` to where Indiekit actually runs before building.
The `authorization_endpoint`, `token_endpoint` and `micropub` `<link rel>` tags are built
from it, and the default is `http://localhost:3000` — which on a public site points every
visitor at their own machine, so IndieAuth works for nobody.

## URLs

**Default — dateless.** `indiekit.config.js` sets `path` and `url` to the same shape for
every post type, so `content/notes/hello.md` is reported and served as `/notes/hello`.
Change the shape there and both halves stay in step.

**Dated URLs — opt-in.** If you want `/notes/2026/08/22/hello`, leave the content path
alone and change two things. First the advertised URL in `indiekit.config.js`:

```js
url: `${section}/{yyyy}/{MM}/{dd}/{slug}`,   // path stays content/${section}/{slug}.md
```

then teach Hugo the matching pattern in `hugo.toml`:

```toml
[permalinks.page]
  notes = "/notes/:year/:month/:day/:slug/"
```

One entry per section. Hugo takes the date from each post's front matter, which
`preset-hugo` already writes, so the files themselves need no renaming.

Verified against Hugo 0.165.0: `content/notes/hello.md` with a `date` builds to
`public/notes/2026/08/24/hello/index.html`.

## How the Hugo starter differs

The starters are the same idea per generator, but Hugo is not Eleventy and this one does
not pretend otherwise. What is genuinely different here:

**Layouts are not optional.** Hugo ships no default templates, so a site with no
`layouts/` renders no HTML at all — only RSS XML. Eleventy renders Markdown with no layout.
This is why `layouts/` is the point of this template rather than an extra.

**The store writes the repository root, not `content/`.** Hugo wants posts under `content/`
and uploads under `static/`, and one Indiekit store has to write both — so
`indiekit.config.js` sets `directory: "./"` and puts `content/…` and `static/media/…` in the
paths. The Eleventy sibling points its store straight at `content/`.

**Hugo answers `301` and redirects to a trailing slash.** The URL Indiekit reports
(`/notes/abc`) redirects to `/notes/abc/`. Browsers and `curl -L` follow it; tooling that
expects a bare `200` needs to follow redirects.

**`npm run build` clears `public/` itself**, same as the Eleventy sibling clears `_site`.
Hugo's own `--cleanDestinationDir` flag only prunes output whose source is gone when a
`static/` directory exists — this repo ships none (`static/media/` only appears at
runtime, after the first upload), so on a fresh clone the flag silently does nothing and a
deleted post's page keeps being served. `npm run build` no longer relies on it. Note the
remaining exception: `hugo server` does **not** prune anything — delete a post and the dev
server keeps serving it until you run a clean build.

**RSS, `tags/` and `categories/` come from stock Hugo**, not from anything this template
adds. See "What this is not" below.

**No permalink workaround is needed by default.** `preset-hugo` puts no date in either the
filename or the URL, so there is nothing to reconcile. `preset-eleventy` and `preset-jekyll`
advertise dated URLs their generators do not serve, which is why their starters override
`postTypes` rather than take the preset defaults — see
[indiekit#902](https://github.com/getindiekit/indiekit/issues/902). Opting Hugo *into* dated
URLs does need a `[permalinks]` entry; see the URLs section.

**Front matter arrives camelCased.** Micropub's `bookmark-of` is `.Params.bookmarkOf` in a
template, and `photo` is an array of objects (`.url`, `.alt`), not strings. That is why
`layouts/_default/single.html` tests with `reflect.IsMap` — a naive `{{ . }}` renders Go map
syntax into the page.

## What this is not

No pagination, 404 page or theming, and deliberately **no Hugo theme** — the layouts in
`layouts/` are the point. It is a floor to build on. Add what you need.

You do get Hugo's own defaults, because they cost nothing to keep: RSS feeds at
`index.xml`, and `tags/`/`categories/` pages. `layouts/_default/list.html` is the plain
list template that renders those (and each section index) — without it Hugo warns on every
build that the `taxonomy` and `term` kinds have no layout, and `/tags/<term>/` emits no
HTML at all.

Note that Hugo renders HTML only where a layout exists: if you delete `layouts/`, every
URL will 404.

## Adding a post type

Adding an entry to `publication.postTypes` in `indiekit.config.js` is not enough on its own.
Without the matching post-type plugin also listed in `plugins`, Indiekit silently drops the
type — no error, it just does not exist (`lib/post-types.js` only keeps types that have a
`properties` object, which only a post-type plugin supplies). Add the plugin as well as the
config entry.

## Tests

```sh
npm run smoke        # publish → resolve → marker → index → delete → 404
npm run test:types   # all six default post types, plus media upload
```

Both run against static output on a plain static server, not `hugo server` — dev servers
resolve extension-less paths and hide real breakage.

### MongoDB is optional, with one exception

Everything above works with no database at all. Without MongoDB, `npm run smoke` prints
`skip deleted post returns 404 — requires MongoDB` and reports `5/5 assertions passed, 1
skipped` — that skip is expected, not a broken template. Deleting a *published* post through
Indiekit's Micropub `delete` action needs a database to track it
([indiekit#904](https://github.com/getindiekit/indiekit/issues/904)).

If you need to remove a post, delete its Markdown file under `content/` and rebuild —
`npm run build` clears `public/` before running Hugo, so the stale page is always removed.
