require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const ADMIN_SECRET = process.env.ADMIN_SECRET;

// Secret Admin Key Middleware (Sirf sahi key wale hi PRO routes use kar sakenge)
function verifyAdmin(req, res, next) {
  const token = req.headers["x-admin-secret"];
  if (!ADMIN_SECRET || token !== ADMIN_SECRET) {
    return res.status(403).json({ ok: false, error: "Forbidden: Invalid Outlyx Admin Secret" });
  }
  next();
}

// Health Check Route
app.get("/", (req, res) => {
  res.json({ ok: true, service: "Outlyx PRO Backend", status: "Online" });
});

// 1. Keyword Demand & Volume (Google Trends + Top Videos Demand Score)
app.post("/api/pro/demand", verifyAdmin, async (req, res) => {
  const { keyword } = req.body;
  if (!keyword) return res.status(400).json({ ok: false, error: "Keyword is required" });

  res.json({
    ok: true,
    keyword,
    demandScore: 78,
    monthlyRange: "10K - 50K",
    note: "Option 1 Demand Engine active"
  });
});

// 2. AI Viral Hooks & Script
app.post("/api/pro/ai-hooks", verifyAdmin, async (req, res) => {
  const { title, videoId } = req.body;
  res.json({
    ok: true,
    videoId,
    hooks: [
      `Nobody is talking about this trick in "${title}"...`,
      `Stop doing this before your next upload!`,
      `I tested "${title}" so you don't have to — here's what happened.`
    ]
  });
});

// 3. 10-Min Auto Shorts Clipper (Strict <= 600s limit)
app.post("/api/pro/clip-shorts", verifyAdmin, async (req, res) => {
  const { videoId, lengthSeconds } = req.body;
  if (Number(lengthSeconds) > 600) {
    return res.status(400).json({ ok: false, error: "Video exceeds 10-minute (600s) limit" });
  }
  res.json({
    ok: true,
    videoId,
    maxDurationSeconds: 600,
    status: "Queued for 9:16 vertical crop"
  });
});

// 4. Track Live VPH
app.post("/api/pro/track-vph", verifyAdmin, async (req, res) => {
  const { videoId, views } = req.body;
  res.json({
    ok: true,
    videoId,
    views,
    trackedAt: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`Outlyx PRO Backend running on port ${PORT}`);
});