import { relations } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth-schema";

export * from "./auth-schema";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const contentType = pgEnum("content_type", ["post", "page"]);
export const contentStatus = pgEnum("content_status", ["draft", "pending", "published", "trash"]);
export const lang = pgEnum("lang", ["en", "es"]);

export const posts = pgTable(
  "posts",
  {
    id: serial("id").primaryKey(),
    wpId: integer("wp_id").unique(),
    type: contentType("type").notNull().default("post"),
    status: contentStatus("status").notNull().default("draft"),
    lang: lang("lang").notNull().default("en"),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    /** Sanitized HTML. Only ever written through `sanitizePostHtml`. */
    contentHtml: text("content_html").notNull().default(""),
    featuredImage: text("featured_image"),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    /** Rank Math style: comma-separated, the first one is the primary focus keyword. */
    focusKeyword: text("focus_keyword"),
    /** Last computed SEO score (0-100), refreshed on every save. */
    seoScore: integer("seo_score"),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    /** Set whenever someone saves the post in /admin, so the content/ seed never overwrites their edits. */
    editedAt: timestamp("edited_at", { withTimezone: true }),
    /** The `revision` of the content/ file this row was last loaded from. */
    sourceRevision: integer("source_revision").notNull().default(0),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [index("posts_status_type_idx").on(t.status, t.type)],
);

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
});

export const postCategories = pgTable(
  "post_categories",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.postId, t.categoryId] })],
);

export const tags = pgTable("tags", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
});

export const postTags = pgTable(
  "post_tags",
  {
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    tagId: integer("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.postId, t.tagId] })],
);

/** WordPress-style revisions: a snapshot taken before every overwrite. */
export const postRevisions = pgTable(
  "post_revisions",
  {
    id: serial("id").primaryKey(),
    postId: integer("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    contentHtml: text("content_html").notNull().default(""),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    focusKeyword: text("focus_keyword"),
    authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("post_revisions_post_idx").on(t.postId, t.createdAt)],
);

/**
 * Media library. Files uploaded in /admin are stored in `data` and served from /media/<id>/<filename>.
 * Images that ship in public/uploads are listed here too, with `data` left empty.
 */
export const media = pgTable("media", {
  id: serial("id").primaryKey(),
  url: text("url").notNull().unique(),
  filename: text("filename").notNull(),
  mime: text("mime").notNull(),
  size: integer("size").notNull().default(0),
  width: integer("width"),
  height: integer("height"),
  title: text("title").notNull().default(""),
  alt: text("alt").notNull().default(""),
  caption: text("caption").notNull().default(""),
  data: bytea("data"),
  external: boolean("external").notNull().default(false),
  uploadedBy: text("uploaded_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Redirect manager: old URL paths that should send visitors somewhere else. */
export const redirects = pgTable("redirects", {
  id: serial("id").primaryKey(),
  /** Path starting with "/", without the domain, e.g. /old-post */
  source: text("source").notNull().unique(),
  /** A path on this site or a full https URL. */
  destination: text("destination").notNull(),
  code: integer("code").notNull().default(301),
  enabled: boolean("enabled").notNull().default(true),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Site options, like wp_options. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const postsRelations = relations(posts, ({ many }) => ({
  postCategories: many(postCategories),
}));
export const categoriesRelations = relations(categories, ({ many }) => ({
  postCategories: many(postCategories),
}));
export const postCategoriesRelations = relations(postCategories, ({ one }) => ({
  post: one(posts, { fields: [postCategories.postId], references: [posts.id] }),
  category: one(categories, {
    fields: [postCategories.categoryId],
    references: [categories.id],
  }),
}));

export type Post = typeof posts.$inferSelect;
export type Tag = typeof tags.$inferSelect;
export type Redirect = typeof redirects.$inferSelect;
export type Media = typeof media.$inferSelect;
export type PostRevision = typeof postRevisions.$inferSelect;
export type Category = typeof categories.$inferSelect;
