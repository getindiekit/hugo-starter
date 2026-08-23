# indiekit-hugo-starter

A working [Indiekit](https://getindiekit.com) + [Hugo](https://gohugo.io) site. Click
**Use this template**, and you have a site that publishes posts and serves them at the
URLs Indiekit reports.

## Quick start

Install Hugo (a single static binary — do not use a package manager version, which is
often years old):

```sh
curl -sfL https://github.com/gohugoio/hugo/releases/latest/download/hugo_extended_linux-amd64.tar.gz | tar -xz hugo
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

Publish a post in Indiekit and open the URL it gives you.

## URLs

`indiekit.config.js` sets `path` and `url` to the same shape for every post type, so
`content/notes/hello.md` is reported and served as `/notes/hello`. Change the shape there
and both halves stay in step.

Hugo redirects `/notes/hello` to `/notes/hello/` with a `301`. That is normal — any browser
or `curl -L` follows it. Tooling that expects a bare `200` will need `-L`.

Unlike the Eleventy and Jekyll starters, this one needs no permalink workaround: `preset-hugo`
puts no date in either the filename or the URL, so there is nothing to reconcile. See
[indiekit#902](https://github.com/getindiekit/indiekit/issues/902).

## What this is not

No feeds, pagination, taxonomy pages, 404 page or theming, and deliberately **no Hugo theme** —
the layouts in `layouts/` are the point. It is a floor to build on. Add what you need.

Note that a Hugo site with no layouts renders no HTML at all, only RSS. If you delete
`layouts/`, every URL will 404.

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
`npm run build` runs `hugo --cleanDestinationDir`, so the stale page is always removed.
