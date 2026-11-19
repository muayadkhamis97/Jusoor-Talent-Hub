import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
export const talentsTable = pgTable("jusoor_talents", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  location: text("location").notNull(),
  category: text("category").notNull(),
  skills: text("skills").array().notNull(),
  experience: integer("experience").notNull(),
  bio: text("bio").notNull(),
  availability: text("availability").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
