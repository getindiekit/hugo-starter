import fs from "node:fs";

/** Recursively list every .md file under `dir` (relative paths). */
const listMdFiles = (dir) => {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) out.push(...listMdFiles(path));
    else if (entry.name.endsWith(".md")) out.push(path);
  }
  return out;
};

/** Snapshot the store's .md files now; the returned function reports whether a
 * NEW .md file has appeared since. Never derives a file path from a URL, so it
 * works for any path/url combination. */
export const captureLocalStore = (dir = "content") => {
  const before = new Set(listMdFiles(dir));
  return () => listMdFiles(dir).some((file) => !before.has(file));
};
