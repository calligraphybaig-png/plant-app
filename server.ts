import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const db = new Database("plants.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS collection (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    scientific_name TEXT,
    image_url TEXT,
    health_status TEXT,
    added_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plant_id INTEGER,
    type TEXT,
    frequency TEXT,
    last_done DATETIME,
    FOREIGN KEY(plant_id) REFERENCES collection(id)
  );
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  // API Routes
  app.get("/api/collection", (req, res) => {
    const plants = db.prepare("SELECT * FROM collection ORDER BY added_at DESC").all();
    res.json(plants);
  });

  // Serve PWA files (explicitly from public dir)
  app.get("/manifest.json", (req, res) => {
    res.sendFile(path.join(process.cwd(), "public", "manifest.json"));
  });

  app.get("/sw.js", (req, res) => {
    res.sendFile(path.join(process.cwd(), "public", "sw.js"));
  });

  app.post("/api/collection", (req, res) => {
    const { name, scientific_name, image_url, health_status } = req.body;
    const info = db.prepare(
      "INSERT INTO collection (name, scientific_name, image_url, health_status) VALUES (?, ?, ?, ?)"
    ).run(name, scientific_name, image_url, health_status);
    res.json({ id: info.lastInsertRowid });
  });

  app.delete("/api/collection/:id", (req, res) => {
    db.prepare("DELETE FROM collection WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);

    // SPA fallback for development
    app.get("*", async (req, res, next) => {
      if (req.originalUrl.startsWith('/api')) return next();
      try {
        let template = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf-8");
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ "Content-Type": "text/html" }).send(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    // Production setup
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(process.cwd(), "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
