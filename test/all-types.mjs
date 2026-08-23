import { execFileSync } from "node:child_process";
import process from "node:process";

import jwt from "jsonwebtoken";

import { captureLocalStore } from "./local-store-guard.mjs";

const INDIEKIT = process.env.INDIEKIT_URL || "http://localhost:3000";
const SITE = process.env.PUBLICATION_URL || "http://localhost:8080";

if (!process.env.SECRET) {
  console.error("SECRET is not set. Copy .env.example to .env and fill it in.");
  process.exit(1);
}

const token = jwt.sign({ me: SITE, scope: "create media" }, process.env.SECRET, {
  expiresIn: "10m",
});

const storeGained = captureLocalStore("content");

// Upload a 1x1 GIF FIRST, so the photo post references an image that really
// exists on this site. A photo post pointing at an off-site URL only proves a
// string was copied into an attribute; it never exercises the flow a user
// actually takes -- upload, then post referencing the upload.
const gif = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);
const form = new FormData();
form.append("file", new Blob([gif], { type: "image/gif" }), "pixel.gif");

const upload = await fetch(`${INDIEKIT}/media`, {
  method: "POST",
  headers: { authorization: `Bearer ${token}` },
  body: form,
});
const PHOTO = upload.headers.get("location");

if (!PHOTO) {
  console.error(
    `Media upload to ${INDIEKIT}/media returned no Location header ` +
      `(status ${upload.status}). The photo post cannot reference an uploaded image.`,
  );
  process.exit(1);
}

// Indiekit relativises media URLs that live on the publication's own host, so
// the upload's absolute Location becomes a site-relative src in the post.
// Compare paths, which holds whichever form is stored.
const PHOTO_PATH = new URL(PHOTO, SITE).pathname;

const TYPES = [
  ["article", { name: "An Article", content: "MARKER_article" }],
  ["note", { content: "MARKER_note" }],
  ["bookmark", { "bookmark-of": "https://example.com/x", content: "MARKER_bookmark" }],
  ["like", { "like-of": "https://example.com/y", content: "MARKER_like" }],
  ["reply", { "in-reply-to": "https://example.com/z", content: "MARKER_reply" }],
  ["photo", { photo: PHOTO, content: "MARKER_photo" }],
];

const published = [];
for (const [type, properties] of TYPES) {
  const response = await fetch(`${INDIEKIT}/micropub`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ h: "entry", ...properties }),
  });
  published.push([type, response.headers.get("location")]);
}

// Refuse to build against an Indiekit that does not write to this repo's store.
if (!storeGained()) {
  console.error(
    `\nNo new .md file appeared under ./content after publishing to ${INDIEKIT}.\n` +
      "That is not the Indiekit this repo configures. Aborting.",
  );
  process.exit(1);
}

// The uploaded image itself must be served — the photo post above links to it.
published.push(["media", PHOTO]);

execFileSync("hugo", ["--cleanDestinationDir", "--quiet"], { stdio: "ignore" });

let failed = 0;
for (const [type, url] of published) {
  const response = await fetch(url, { redirect: "follow" });
  let ok = response.status === 200;
  let detail = `${response.status}`;

  // The uploaded image must be served AS an image — an HTML error page also
  // returns 200, so the status alone proves nothing.
  if (ok && type === "media") {
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) {
      ok = false;
      detail += ` served as ${contentType || "no content-type"}, not an image`;
    }
  }

  // Everything else is HTML and must contain its own marker — a page rendering
  // "map[url:…]" is still a 200, which is how a photo bug ships green.
  if (ok && type !== "media") {
    const body = await response.text();
    if (!body.includes(`MARKER_${type}`)) {
      ok = false;
      detail += ` lacks MARKER_${type}`;
    } else if (type === "photo" && !body.includes(PHOTO_PATH)) {
      ok = false;
      detail += ` page lacks ${PHOTO_PATH}`;
    }
  }

  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${type.padEnd(9)} ${detail} ${url}`);
}
console.log(`\n${published.length - failed}/${published.length} resolve`);
process.exit(failed === 0 ? 0 : 1);
