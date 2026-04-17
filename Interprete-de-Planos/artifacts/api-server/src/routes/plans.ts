import { Router } from "express";
import { db, analysesTable } from "@workspace/db";
import { desc, count, avg } from "drizzle-orm";
import { spawn } from "node:child_process";
import { eq } from "drizzle-orm";
import multer from "multer";
import path from "node:path";
const WORKSPACE_ROOT = process.env.WORKSPACE_ROOT ?? path.resolve(process.cwd(), "../..");

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

function analyzePlanWithPython(imageBuffer: Buffer, mimetype: string): Promise<object> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.resolve(WORKSPACE_ROOT, "scripts/analyze_plan.py");
    const py = spawn("python3", [scriptPath], {
      env: { ...process.env },
    });

    let stdout = "";
    let stderr = "";

    py.stdout.on("data", (data: Buffer) => {
      stdout += data.toString();
    });
    py.stderr.on("data", (data: Buffer) => {
      stderr += data.toString();
    });

    py.on("close", (code: number) => {
      if (code !== 0) {
        reject(new Error(`Python script exited with code ${code}: ${stderr}`));
        return;
      }
      try {
        const result = JSON.parse(stdout);
        resolve(result);
      } catch {
        reject(new Error(`Failed to parse Python output: ${stdout}`));
      }
    });

    py.on("error", (err: Error) => {
      reject(new Error(`Failed to spawn Python script: ${err.message}`));
    });

    // Send: first 4 bytes = mimetype length, then mimetype, then image bytes
    const mimetypeBytes = Buffer.from(mimetype, "utf8");
    const header = Buffer.alloc(4);
    header.writeUInt32BE(mimetypeBytes.length, 0);
    py.stdin.write(header);
    py.stdin.write(mimetypeBytes);
    py.stdin.write(imageBuffer);
    py.stdin.end();
  });
}

router.post("/plans/analyze", upload.single("file"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }

  try {
    const result = await analyzePlanWithPython(req.file.buffer, req.file.mimetype) as Record<string, unknown>;

    if ("error" in result) {
      res.status(500).json({ error: result["error"] as string });
      return;
    }

    const analysisResult = result as {
      rooms: object[];
      walls: object[];
      openings: object[];
      scale_px_per_meter: number;
      units: string;
      image_size: { width: number; height: number };
      total_area_m2: number;
      exterior_wall_count: number;
      interior_wall_count: number;
      door_count: number;
      window_count: number;
    };

    const [saved] = await db.insert(analysesTable).values({
      filename: req.file.originalname,
      rooms: analysisResult.rooms as never,
      walls: analysisResult.walls as never,
      openings: (analysisResult.openings ?? []) as never,
      scalePxPerMeter: analysisResult.scale_px_per_meter,
      units: analysisResult.units,
      imageWidth: analysisResult.image_size.width,
      imageHeight: analysisResult.image_size.height,
      totalAreaM2: analysisResult.total_area_m2,
      exteriorWallCount: analysisResult.exterior_wall_count,
      interiorWallCount: analysisResult.interior_wall_count,
      doorCount: analysisResult.door_count ?? 0,
      windowCount: analysisResult.window_count ?? 0,
    }).returning();

    req.log.info({ id: saved.id, filename: saved.filename }, "Plan analyzed and saved");
    res.json(analysisResult);
  } catch (err) {
    req.log.error({ err }, "Error analyzing plan");
    res.status(500).json({ error: "Failed to analyze plan" });
  }
});

router.get("/plans/analyses", async (req, res) => {
  try {
    const analyses = await db
      .select({
        id: analysesTable.id,
        filename: analysesTable.filename,
        analyzed_at: analysesTable.analyzedAt,
        room_count: analysesTable.rooms,
        wall_count: analysesTable.walls,
        total_area_m2: analysesTable.totalAreaM2,
      })
      .from(analysesTable)
      .orderBy(desc(analysesTable.analyzedAt))
      .limit(50);

    const mapped = analyses.map((a) => ({
      id: String(a.id),
      filename: a.filename,
      analyzed_at: a.analyzed_at.toISOString(),
      room_count: Array.isArray(a.room_count) ? (a.room_count as unknown[]).length : 0,
      wall_count: Array.isArray(a.wall_count) ? (a.wall_count as unknown[]).length : 0,
      total_area_m2: a.total_area_m2,
    }));

    res.json(mapped);
  } catch (err) {
    req.log.error({ err }, "Error listing analyses");
    res.status(500).json({ error: "Failed to list analyses" });
  }
});

router.get("/plans/analyses/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  try {
    const [analysis] = await db
      .select()
      .from(analysesTable)
      .where(eq(analysesTable.id, id))
      .limit(1);

    if (!analysis) {
      res.status(404).json({ error: "Analysis not found" });
      return;
    }

    res.json({
      id: String(analysis.id),
      filename: analysis.filename,
      analyzed_at: analysis.analyzedAt.toISOString(),
      result: {
        rooms: analysis.rooms,
        walls: analysis.walls,
        openings: analysis.openings ?? [],
        scale_px_per_meter: analysis.scalePxPerMeter,
        units: analysis.units,
        image_size: { width: analysis.imageWidth, height: analysis.imageHeight },
        total_area_m2: analysis.totalAreaM2,
        exterior_wall_count: analysis.exteriorWallCount,
        interior_wall_count: analysis.interiorWallCount,
        door_count: analysis.doorCount ?? 0,
        window_count: analysis.windowCount ?? 0,
      },
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching analysis");
    res.status(500).json({ error: "Failed to fetch analysis" });
  }
});

router.get("/plans/stats", async (req, res) => {
  try {
    const [row] = await db
      .select({
        total_analyses: count(),
        avg_area_m2: avg(analysesTable.totalAreaM2),
      })
      .from(analysesTable);

    const allAnalyses = await db
      .select({
        rooms: analysesTable.rooms,
        walls: analysesTable.walls,
      })
      .from(analysesTable);

    let totalRooms = 0;
    let totalWalls = 0;
    for (const a of allAnalyses) {
      totalRooms += Array.isArray(a.rooms) ? (a.rooms as unknown[]).length : 0;
      totalWalls += Array.isArray(a.walls) ? (a.walls as unknown[]).length : 0;
    }

    const totalAnalyses = Number(row.total_analyses) || 0;

    res.json({
      total_analyses: totalAnalyses,
      total_rooms_detected: totalRooms,
      total_walls_detected: totalWalls,
      avg_rooms_per_plan: totalAnalyses > 0 ? totalRooms / totalAnalyses : 0,
      avg_area_m2: parseFloat(String(row.avg_area_m2 ?? 0)) || 0,
    });
  } catch (err) {
    req.log.error({ err }, "Error fetching stats");
    res.status(500).json({ error: "Failed to fetch stats" });
  }
});

export default router;
