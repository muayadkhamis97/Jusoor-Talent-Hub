import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { usersTable } from "./users";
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
  ownerId: text("owner_id").references(() => usersTable.clerkUserId, { onDelete: "cascade" }),
  isExample: boolean("is_example").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
