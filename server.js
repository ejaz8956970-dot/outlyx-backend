require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const ADMIN_SECRET = process.env.ADMIN_SECRET;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

function verifyAdmin(req, res, next) {
  const token = req.headers["x-admin-secret"];
  if (!ADMIN_SECRET || token !== ADMIN_SECRET) {
    return res.status(403).json({ ok: false, error: "Forbidden: Invalid Outlyx Admin Secret" });
  }
  next();
}

app.get("/", (req, res) => {
  res.json({ ok: true, service: "Outlyx PRO Backend", status: "Online" });
});

// 1. Keyword Demand & Volume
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

// 2. Real Gemini AI Viral Hooks & Script
app.post("/api/pro/ai-hooks", verifyAdmin, async (req, res) => {
  const { title, videoId } = req.body;
  if (!title) return res.status(400).json({ ok: false, error: "Video title is required" });

  if (!GEMINI_API_KEY) {
    return res.status(500).json({ ok: false, error: "GEMINI_API_KEY missing on Render" });
  }

  try {
    const prompt = `You are a viral YouTube strategist. For a video titled "${title}", write 3 scroll-stopping viral hooks (under 15 words each) and 1 short 15-second intro script. Return ONLY valid JSON: {"hooks": ["Hook 1", "Hook 2", "Hook 3", "Intro Script: ..."]}`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${GEMINI_API_KEY.trim()}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      }
    );

    const data = await geminiRes.json();

    if (!geminiRes.ok) {
      return res.status(500).json({
        ok: false,
        error: data?.error?.message || "Gemini API error"
      });
    }

    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleaned = rawText.replace(/```json|```/g, "").trim();

    let hooks = [];
    try {
      const parsed = JSON.parse(cleaned);
      hooks = Array.isArray(parsed.hooks) ? parsed.hooks : [cleaned];
    } catch {
      hooks = cleaned.split("\n").filter(Boolean);
    }

    res.json({ ok: true, videoId, hooks });
  } catch (err) {
    console.error("Gemini Error:", err);
    res.status(500).json({ ok: false, error: err.message || "Server error" });
  }
});

// 3. 10-Min Auto Shorts Clipper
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
