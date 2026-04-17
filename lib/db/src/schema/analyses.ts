import { pgTable, text, serial, timestamp, integer, real, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const analysesTable = pgTable("analyses", {
  id: serial("id").primaryKey(),
  filename: text("filename").notNull(),
  rooms: jsonb("rooms").notNull(),
  walls: jsonb("walls").notNull(),
  scalePxPerMeter: real("scale_px_per_meter").notNull().default(10),
  units: text("units").notNull().default("meters"),
  imageWidth: integer("image_width").notNull().default(0),
  imageHeight: integer("image_height").notNull().default(0),
  totalAreaM2: real("total_area_m2").notNull().default(0),
  exteriorWallCount: integer("exterior_wall_count").notNull().default(0),
  interiorWallCount: integer("interior_wall_count").notNull().default(0),
  openings: jsonb("openings").notNull().default([]),
  doorCount: integer("door_count").notNull().default(0),
  windowCount: integer("window_count").notNull().default(0),
  analyzedAt: timestamp("analyzed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAnalysisSchema = createInsertSchema(analysesTable).omit({ id: true, analyzedAt: true });
export type InsertAnalysis = z.infer<typeof insertAnalysisSchema>;
export type Analysis = typeof analysesTable.$inferSelect;
