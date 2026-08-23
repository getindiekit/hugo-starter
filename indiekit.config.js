import fs from "node:fs";
import process from "node:process";

if (fs.existsSync(".env")) process.loadEnvFile(".env");

const postType = (section) => ({
  post: {
    path: `content/${section}/{slug}.md`,
    url: `${section}/{slug}`,
  },
  media: {
    path: `static/media/${section}/{filename}`,
    url: `media/${section}/{filename}`,
  },
});

export default {
  plugins: ["@indiekit/preset-hugo", "@indiekit/store-file-system"],
  publication: {
    me: process.env.PUBLICATION_URL || "http://localhost:8080",
    postTypes: {
      article: postType("articles"),
      bookmark: postType("bookmarks"),
      like: postType("likes"),
      note: postType("notes"),
      photo: postType("photos"),
      reply: postType("replies"),
    },
  },
  "@indiekit/store-file-system": { directory: "./" },
};
