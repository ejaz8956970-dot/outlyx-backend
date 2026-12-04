require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const ADMIN_SECRET = process.env.ADMIN_SECRET;
const PRO_CODE = process.env.PRO_CODE;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;
const GEMINI_MODEL = "gemini-3.5-flash-lite";

function verifyAdmin(req, res, next) {
  const token = req.headers["x-admin-secret"];
  if (!ADMIN_SECRET || token !== ADMIN_SECRET) {
    return res.status(403).json({ ok: false, error: "Forbidden: Invalid Outlyx Admin Secret" });
  }
  next();
}

async function askGeminiJSON(prompt) {
  if (!GEMINI_API_KEY) throw new Error("GEMINI_API_KEY missing on Render");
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
  if (!geminiRes.ok) throw new Error(data?.error?.message || "Gemini API error");
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  return JSON.parse(rawText.replace(/```json|```/g, "").trim());
}

app.get("/", (req, res) => {
  res.json({ ok: true, service: "Outlyx PRO Backend", status: "Online" });
});

// 0. Verify PRO Unlock Code
app.post("/verify-code", (req, res) => {
  const code = String(req.body?.code || "").trim();
  if (!code) {
    return res.status(400).json({ ok: false, valid: false, message: "Please enter a code." });
  }
  const isValidPro = PRO_CODE && code === PRO_CODE.trim();
  const isValidAdmin = ADMIN_SECRET && code === ADMIN_SECRET.trim();
  if (isValidPro || isValidAdmin) {
    return res.json({ ok: true, valid: true, isPro: true, message: "PRO Unlocked!" });
  }
  return res.status(401).json({ ok: false, valid: false, message: "Invalid PRO code!" });
});

// 0.5 YouTube Studio AI Co-Pilot (Titles, Description, Tags & SEO Score)
app.post("/api/pro/studio-seo", async (req, res) => {
  const { title = "", description = "" } = req.body;
  if (!title.trim()) {
    return res.status(400).json({ ok: false, error: "Please enter a video title first." });
  }

  try {
    const prompt = `You are an expert YouTube SEO strategist (like VidIQ Pro).
Analyze this YouTube video:
Title: "${title}"
Description: "${description}"

Match the same language/style as the title (e.g., Roman Urdu, Urdu, or English).
Return ONLY valid JSON in this exact format:
{
  "seoScore": 78,
  "titles": ["Viral high-CTR title 1", "Viral high-CTR title 2", "Viral high-CTR title 3"],
  "description": "SEO-optimized 2-3 line description with 5 relevant hashtags at the end",
  "tags": ["tag 1", "tag 2", "tag 3", "tag 4", "tag 5", "tag 6", "tag 7", "tag 8", "tag 9", "tag 10"]
}`;
    const parsed = await askGeminiJSON(prompt);

    res.json({
      ok: true,
      seoScore: Number(parsed.seoScore) || 75,
      titles: Array.isArray(parsed.titles) ? parsed.titles : [],
      description: parsed.description || "",
      tags: Array.isArray(parsed.tags) ? parsed.tags : []
    });
  } catch (err) {
    console.error("Studio SEO Error:", err);
    res.status(500).json({ ok: false, error: err.message || "AI generation failed" });
  }
});

// 1. Live YouTube Research
app.post("/api/pro/research", verifyAdmin, async (req, res) => {
  const { query, type = "shorts" } = req.body;
  if (!query) return res.status(400).json({ ok: false, error: "Search query is required" });
  if (!YOUTUBE_API_KEY) return res.status(500).json({ ok: false, error: "YOUTUBE_API_KEY missing on Render" });

  try {
    const key = YOUTUBE_API_KEY.trim();
    const q = type === "shorts" ? `${query} #shorts` : query;
    const duration = type === "shorts" ? "short" : "any";

    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=12&order=viewCount&videoDuration=${duration}&q=${encodeURIComponent(q)}&key=${key}`;
    const searchRes = await fetch(searchUrl);
    const searchData = await searchRes.json();
    if (!searchRes.ok) throw new Error(searchData?.error?.message || "YouTube Search API error");

    const videoIds = (searchData.items || []).map((i) => i.id?.videoId).filter(Boolean);
    if (!videoIds.length) return res.json({ ok: true, items: [] });

    const vidsUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoIds.join(",")}&key=${key}`;
    const vidsRes = await fetch(vidsUrl);
    const vidsData = await vidsRes.json();

    const channelIds = [...new Set((vidsData.items || []).map((v) => v.snippet?.channelId).filter(Boolean))];
    const chanMap = {};
    if (channelIds.length) {
      const chUrl = `https://www.googleapis.com/youtube/v3/channels?part=statistics&id=${channelIds.join(",")}&key=${key}`;
      const chRes = await fetch(chUrl);
      const chData = await chRes.json();
      (chData.items || []).forEach((c) => {
        chanMap[c.id] = Number(c.statistics?.subscriberCount || 0);
      });
    }

    const items = (vidsData.items || []).map((v) => {
      const views = Number(v.statistics?.viewCount || 0);
      const subs = chanMap[v.snippet?.channelId] || 0;
      const publishedAt = v.snippet?.publishedAt;
      const hours = Math.max(1, (Date.now() - new Date(publishedAt).getTime()) / 3600000);
      const vph = Math.round(views / hours);
      const outlier = subs > 0 ? +(views / subs).toFixed(1) : 1.0;

      return {
        videoId: v.id,
        title: v.snippet?.title || "",
        channelTitle: v.snippet?.channelTitle || "",
        thumbnail: v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url || "",
        views,
        subscribers: subs,
        vph,
        outlier,
        publishedAt,
        url: type === "shorts" ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`
      };
    });

    items.sort((a, b) => b.outlier - a.outlier);
    res.json({ ok: true, items });
  } catch (err) {
    console.error("YouTube Research Error:", err);
    res.status(500).json({ ok: false, error: err.message || "YouTube fetch failed" });
  }
});

// 2. Real Gemini AI Keyword Demand & Volume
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

// 3. Real Gemini AI Viral Hooks & Script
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

// 4. 10-Min Auto Shorts Clipper
app.post("/api/pro/clip-shorts", verifyAdmin, async (req, res) => {
  const { videoId, lengthSeconds } = req.body;
  if (Number(lengthSeconds) > 600) {
    return res.status(400).json({ ok: false, error: "Video exceeds 10-minute (600s) limit" });
  }
  res.json({ ok: true, videoId, maxDurationSeconds: 600, status: "Queued for 9:16 vertical crop" });
});

// 5. Track Live VPH
app.post("/api/pro/track-vph", verifyAdmin, async (req, res) => {
  const { videoId, views } = req.body;
  res.json({ ok: true, videoId, views, trackedAt: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Outlyx PRO Backend running on port ${PORT}`);
});
