require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const fetch   = require('node-fetch');
const path    = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const HF_API_KEY = process.env.HF_API_KEY;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const DB = {
  lpg: {
    topic: 'LPG Shortage India', status: 'Mostly False',
    reality: 'No nationwide LPG shortage has been officially reported. Supply chains remain stable.',
    claimsDetected: ['shortage', 'price hike', 'crisis'], impact: ['panic buying', 'hoarding']
  },
  iran: {
    topic: 'Iran Israel Conflict', status: 'Exaggerated',
    reality: 'Ongoing tensions exist but no full-scale world war has been declared by any nation.',
    claimsDetected: ['world war', 'full scale war', 'nuclear threat'], impact: ['oil prices', 'global panic']
  },
  'voice scam': {
    topic: 'AI Voice Scam', status: 'Verified Threat',
    reality: 'AI voice cloning scams are real and increasing. Always verify via callback before sending money.',
    claimsDetected: ['ai voice clone', 'bank theft', 'impersonation'], impact: ['financial fraud', 'family scams']
  },
  deepfake: {
    topic: 'Deepfake Political Video', status: 'Misinformation',
    reality: 'Deepfake political videos are fabricated using AI. Verify with two reputable news sources.',
    claimsDetected: ['leaked video', 'politician statement', 'secret policy'], impact: ['electoral manipulation', 'public distrust']
  }
};

function searchDatabase(text, topicKey) {
  if (topicKey && DB[topicKey]) return DB[topicKey];
  const lower = text.toLowerCase();
  for (const [key, val] of Object.entries(DB)) {
    if (lower.includes(key)) return val;
  }
  const keywords = {
    lpg:          ['lpg','cylinder','gas shortage','cooking gas'],
    iran:         ['iran','israel','world war','ww3','missile'],
    'voice scam': ['voice scam','voice clone','ai scam','ai voice','cloning'],
    deepfake:     ['deepfake','deep fake','fake video','ai video','politician video']
  };
  for (const [key, kws] of Object.entries(keywords)) {
    if (kws.some(kw => lower.includes(kw))) return DB[key];
  }
  return null;
}

async function fetchNews(text) {
  const key = process.env.NEWS_API_KEY;
  if (!key) throw new Error('No NEWS_API_KEY');
  const q = encodeURIComponent(text.slice(0, 80));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://newsapi.org/v2/everything?q=${q}&pageSize=5&sortBy=publishedAt&apiKey=${key}`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    const json = await res.json();
    if (!json.articles?.length) throw new Error('No articles');
    return { data: json.articles, query: text };
  } catch (e) {
    clearTimeout(timeout);
    throw e;
  }
}

async function scrapeGoogleNews(text) {
  const q = encodeURIComponent(text.slice(0, 80));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://news.google.com/rss/search?q=${q}&hl=en-IN&gl=IN&ceid=IN:en`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    const xml = await res.text();
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)];
    if (!items.length) throw new Error('No scraped items');

    const articles = items.slice(0, 5).map(m => ({
      title:  (m[1].match(/<title><!\[CDATA\[(.*?)\]\]><\/title>/) || [])[1] || '',
      url:    (m[1].match(/<link>(.*?)<\/link>/) || [])[1] || '',
      source: { name: 'Google News' }
    }));

    const titles = articles.map(a => a.title).filter(Boolean);

    // Build reality summary from actual article titles
    let reality = 'No articles found via Google News.';
    if (titles.length === 1) {
      reality = `Google News reports: "${titles[0]}". Verify this claim with multiple sources before sharing.`;
    } else if (titles.length >= 2) {
      reality = `Google News found ${titles.length} articles. Top stories: "${titles[0]}" and "${titles[1]}". Review linked articles to verify this claim.`;
    }

    // Build impact from article titles (trimmed)
    const impact = titles.slice(0, 3).map(t =>
      t.length > 90 ? t.slice(0, 90) + '…' : t
    );

    // Build claimsDetected from remaining titles
    const claimsDetected = [
      'Claim cross-referenced with Google News',
      ...titles.slice(0, 2).map(t => t.length > 70 ? t.slice(0, 70) + '…' : t)
    ];

    return { data: articles, reality, impact, claimsDetected };
  } catch (e) {
    clearTimeout(timeout);
    throw e;
  }
}

async function runAIAnalysis(text, truthLabel) {
  if (!HF_API_KEY) throw new Error('No HF_API_KEY');
  const res = await fetch('https://router.huggingface.co/hf-inference/models/mistralai/Mistral-7B-Instruct-v0.3', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      inputs: `Analyze this claim for misinformation: "${text}". Reply ONLY with JSON: {"topic":"...","reality":"...","status":"...","explanation":"...","claimsDetected":[],"impact":[]}`,
      parameters: { max_new_tokens: 350, return_full_text: false }
    })
  });
  if (res.status === 503) { const e = new Error('Model loading'); e.code = 'MODEL_LOADING'; e.retryAfter = 25; throw e; }
  const json = await res.json();
  const raw  = (json[0]?.generated_text || '').trim();
  try {
    return JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  } catch {
    return { topic: 'AI Analysis', reality: raw.slice(0, 200), status: truthLabel || 'Unverified', explanation: raw, claimsDetected: [], impact: [] };
  }
}

app.get('/health', (req, res) => res.json({
  status: 'ok',
  hfKeyLoaded:    !!HF_API_KEY,
  newsApiEnabled: !!process.env.NEWS_API_KEY
}));

app.post('/analyze', (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'Text required' });
  const lower = text.toLowerCase();
  const keywordMap = {
    lpg:          ['lpg','cylinder','gas shortage','cooking gas'],
    iran:         ['iran','israel','war','world war','ww3','missile'],
    'voice scam': ['voice scam','voice clone','ai scam','ai voice','cloning'],
    deepfake:     ['deepfake','deep fake','fake video','ai video','politician video']
  };
  let topicKey = null;
  for (const [key, kws] of Object.entries(keywordMap)) {
    if (kws.some(kw => lower.includes(kw))) { topicKey = key; break; }
  }
  let truthLabel = 'unknown';
  if (['massive','crisis','breaking','urgent','shocking','world war','no supply'].some(w => lower.includes(w))) truthLabel = 'exaggerated claim';
  if (['fake','deepfake','scam','clone','fraud'].some(w => lower.includes(w))) truthLabel = 'misinformation';
  if (['reportedly','may','could','possibly'].some(w => lower.includes(w))) truthLabel = 'factual statement';
  res.json({ topicKey, truthLabel, truthScore: 0.75 });
});

app.post('/news', async (req, res) => {
  const { text } = req.body;
  if (!text) return res.status(400).json({ error: 'Text required' });
  if (!process.env.NEWS_API_KEY) return res.json({ error: 'NewsAPI key not configured' });
  try {
    const r = await fetchNews(text);
    res.json({ articles: r.data, query: r.query, totalResults: r.data.length, relevant: true });
  } catch (e) {
    res.status(502).json({ error: 'news_fetch_failed', message: e.message });
  }
});

app.post('/factcheck', async (req, res) => {
  const { text, topicKey, truthLabel, truthScore } = req.body;
  if (!text) return res.status(400).json({ error: 'Text required' });

  // Layer 1: NewsAPI
  try {
    const r = await fetchNews(text);
    return res.json({ source: 'newsapi', sourcePriority: 1, sourceLabel: 'Live NewsAPI', articles: r.data, query: r.query });
  } catch (e) { console.warn('[L1 NewsAPI]', e.message); }

  // Layer 2: Google News scraper — now includes reality, impact, claimsDetected
  try {
    const r = await scrapeGoogleNews(text);
    return res.json({
      source: 'scraper',
      sourcePriority: 2,
      sourceLabel: 'Google News',
      articles: r.data,
      reality: r.reality,
      impact: r.impact,
      claimsDetected: r.claimsDetected
    });
  } catch (e) { console.warn('[L2 Scraper]', e.message); }

  // Layer 3: Local DB
  const dbResult = searchDatabase(text, topicKey);
  if (dbResult) {
    return res.json({ source: 'database', sourcePriority: 3, sourceLabel: 'Verified Database', ...dbResult });
  }

  // Layer 4: AI
  try {
    const aiData = await runAIAnalysis(text, truthLabel);
    return res.json({ source: 'ai', sourcePriority: 4, sourceLabel: 'AI Generated', ...aiData });
  } catch (e) {
    if (e.code === 'MODEL_LOADING') return res.status(503).json({ error: 'Model loading', retryAfter: e.retryAfter || 25 });
    return res.json({
      source: 'error', sourcePriority: 5, sourceLabel: 'Fallback',
      topic: 'Unable to verify', reality: 'All sources unavailable. Try again shortly.',
      status: 'Unverified', explanation: '', claimsDetected: [], impact: [], sources: []
    });
  }
});

app.post('/explain', async (req, res) => {
  const { text, truthLabel } = req.body;
  if (!text) return res.status(400).json({ error: 'Text required' });
  try {
    const data = await runAIAnalysis(text, truthLabel);
    res.json(data);
  } catch (e) {
    if (e.code === 'MODEL_LOADING') return res.status(503).json({ error: 'Model loading', retryAfter: e.retryAfter || 25 });
    res.status(500).json({ error: 'Server error', message: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n🚀 TruthLens AI — http://localhost:${PORT}`);
  console.log(`🔑 HF Key: ${HF_API_KEY ? 'YES ✓' : 'NO ✗'}  📰 NewsAPI: ${process.env.NEWS_API_KEY ? 'YES ✓' : 'NO ✗'}\n`);
});