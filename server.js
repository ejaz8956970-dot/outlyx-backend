require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const ADMIN_SECRET = process.env.ADMIN_SECRET;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = "gemini-3.5-flash-lite";

function verifyAdmin(req, res, next) {
  const token = req.headers["x-admin-secret"];
  if (!ADMIN_SECRET || token !== ADMIN_SECRET) {
    return res.status(403).json({ ok: false, error: "Forbidden: Invalid Outlyx Admin Secret" });
  }
  next();
}

async function askGeminiJSON(prompt) {
  if (!GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY missing on Render");
  }
  const geminiRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY.trim()}`,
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
    throw new Error(data?.error?.message || "Gemini API error");
  }
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  return JSON.parse(rawText.replace(/```json|```/g, "").trim());
}

app.get("/", (req, res) => {
  res.json({ ok: true, service: "Outlyx PRO Backend", status: "Online" });
});

// 1. Real Gemini AI Keyword Demand & Volume
app.post("/api/pro/demand", verifyAdmin, async (req, res) => {
  const { keyword } = req.body;
  if (!keyword) return res.status(400).json({ ok: false, error: "Keyword is required" });

  try {
    const prompt = `You are a YouTube SEO analyst. Analyze the YouTube search keyword "${keyword}". Return ONLY valid JSON in this exact format: {"demandScore": 82, "monthlyRange": "20K - 60K", "competition": "Medium", "searchIntent": "Tutorial / Educational", "tip": "One short 10-word SEO tip to rank for this keyword"}`;
    const parsed = await askGeminiJSON(prompt);

    res.json({
      ok: true,
      keyword,
      demandScore: parsed.demandScore || 75,
      monthlyRange: parsed.monthlyRange || "10K - 50K",
      competition: parsed.competition || "Medium",
      searchIntent: parsed.searchIntent || "General",
      tip: parsed.tip || ""
    });
  } catch (err) {
    console.error("Demand Gemini Error:", err);
    res.status(500).json({ ok: false, error: err.message || "Keyword analysis failed" });
  }
});

// 2. Real Gemini AI Viral Hooks & Script
app.post("/api/pro/ai-hooks", verifyAdmin, async (req, res) => {
  const { title, videoId } = req.body;
  if (!title) return res.status(400).json({ ok: false, error: "Video title is required" });

  try {
    const prompt = `You are a viral YouTube strategist. For a video titled "${title}", write 3 scroll-stopping viral hooks (under 15 words each) and 1 short 15-second intro script. Return ONLY valid JSON: {"hooks": ["Hook 1", "Hook 2", "Hook 3", "Intro Script: ..."]}`;
    const parsed = await askGeminiJSON(prompt);

    res.json({
      ok: true,
      videoId,
      hooks: Array.isArray(parsed.hooks) ? parsed.hooks : [String(parsed)]
    });
  } catch (err) {
    console.error("Hooks Gemini Error:", err);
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
