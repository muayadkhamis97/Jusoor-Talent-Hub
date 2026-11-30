import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { accountsTable } from "./accounts";

export const employerProfilesTable = pgTable("jusoor_employer_profiles", {
  ownerId: text("owner_id").primaryKey().references(() => accountsTable.userId, { onDelete: "cascade" }),
  logoPath: text("logo_path"),
  logoName: text("logo_name"),
  logoSize: integer("logo_size"),
  logoContentType: text("logo_content_type"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
