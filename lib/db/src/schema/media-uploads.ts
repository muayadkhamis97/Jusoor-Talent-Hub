import { sql } from "drizzle-orm";
import { check, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { talentsTable } from "./talents";
import { usersTable } from "./users";

export const mediaUploadsTable = pgTable("jusoor_media_uploads", {
  id: serial("id").primaryKey(),
  assetType: text("asset_type").notNull(),
  talentId: integer("talent_id").references(() => talentsTable.id, { onDelete: "cascade" }),
  ownerId: text("owner_id").notNull().references(() => usersTable.clerkUserId, { onDelete: "cascade" }),
  objectPath: text("object_path").notNull().unique(),
  fileName: text("file_name").notNull(),
  fileSize: integer("file_size").notNull(),
  contentType: text("content_type").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check("jusoor_media_uploads_target_check", sql`(${table.assetType} IN ('cv','talent-photo') AND ${table.talentId} IS NOT NULL) OR (${table.assetType}='employer-logo' AND ${table.talentId} IS NULL)`),
]);

export type MediaUpload = typeof mediaUploadsTable.$inferSelect;
