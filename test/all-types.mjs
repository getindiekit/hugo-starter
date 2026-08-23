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

const TYPES = [
  ["article", { name: "An Article", content: "MARKER_article" }],
  ["note", { content: "MARKER_note" }],
  ["bookmark", { "bookmark-of": "https://example.com/x", content: "MARKER_bookmark" }],
  ["like", { "like-of": "https://example.com/y", content: "MARKER_like" }],
  ["reply", { "in-reply-to": "https://example.com/z", content: "MARKER_reply" }],
  ["photo", { photo: "https://example.com/p.jpg", content: "MARKER_photo" }],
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

// A 1×1 GIF, so the upload path is exercised without a binary fixture in the repo.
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
published.push(["media", upload.headers.get("location")]);

execFileSync("hugo", ["--cleanDestinationDir", "--quiet"], { stdio: "ignore" });

let failed = 0;
for (const [type, url] of published) {
  const response = await fetch(url, { redirect: "follow" });
  let ok = response.status === 200;
  let detail = `${response.status}`;

  // Media is a binary GIF; a 200 is the whole assertion. Everything else is
  // HTML and must actually contain its own marker — a page rendering
  // "map[url:…]" is still a 200, which is how a photo bug ships green.
  if (ok && type !== "media") {
    const body = await response.text();
    if (!body.includes(`MARKER_${type}`)) {
      ok = false;
      detail += ` lacks MARKER_${type}`;
    } else if (type === "photo" && !body.includes("https://example.com/p.jpg")) {
      ok = false;
      detail += " photo src not rendered";
    }
  }

  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${type.padEnd(9)} ${detail} ${url}`);
}
console.log(`\n${published.length - failed}/${published.length} resolve`);
process.exit(failed === 0 ? 0 : 1);
