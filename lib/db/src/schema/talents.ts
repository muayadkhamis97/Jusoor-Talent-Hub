import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { accountsTable } from "./accounts";
export const talentsTable = pgTable("jusoor_talents", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").references(() => accountsTable.userId),
  isExample: boolean("is_example").notNull().default(false),
  name: text("name").notNull(),
  role: text("role").notNull(),
  location: text("location").notNull(),
  category: text("category").notNull(),
  skills: text("skills").array().notNull(),
  experience: integer("experience").notNull(),
  bio: text("bio").notNull(),
  availability: text("availability").notNull(),
  cvPath: text("cv_path"),
  cvName: text("cv_name"),
  cvSize: integer("cv_size"),
  cvContentType: text("cv_content_type"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
