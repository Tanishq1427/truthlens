// ─────────────────────────────────────────────────────────────────────────────
// CONFIG
// ─────────────────────────────────────────────────────────────────────────────
const BACKEND_URL   = 'http://localhost:3000/analyze';
const NEWS_URL      = 'http://localhost:3000/news';
const FACTCHECK_URL = 'http://localhost:3000/factcheck';
const EXPLAIN_URL   = 'http://localhost:3000/explain';

// ─────────────────────────────────────────────────────────────────────────────
// STATIC DATA — hardcoded fact-checked database for known topics
// ─────────────────────────────────────────────────────────────────────────────
const newsData = {
  "lpg": {
    topic: "LPG Shortage in India",
    reality: "Temporary supply disruption affects mainly commercial cylinders. Household LPG supply remains stable and no official price increase has been announced.",
    status: "Partially False / Exaggerated",
    claimsDetected: ["Nationwide LPG shortage", "Prices will increase sharply", "Cylinders will run out soon", "Massive supply crisis"],
    impact: ["Panic buying", "Market speculation", "Public misinformation", "Hoarding behaviour"]
  },
  "iran": {
    topic: "Iran vs Israel War",
    reality: "There is an escalating regional conflict involving Iran and Israel with missile strikes, but it is not a global world war.",
    status: "Exaggerated",
    claimsDetected: ["World War 3 has begun", "Global multi-nation conflict", "Imminent country-wide involvement", "Full-scale world war declared"],
    impact: ["Mass public fear", "Financial market volatility", "Diplomatic misjudgement", "Misinformed civil unrest"]
  },
  "voice scam": {
    topic: "AI Voice Scam",
    reality: "Voice cloning scams exist but criminals rely on social engineering to trick victims into sending money — direct bank theft via audio alone is not possible.",
    status: "Misleading",
    claimsDetected: ["Instant voice cloning by criminals", "Direct bank account theft via audio", "No human interaction required", "All accounts at immediate risk"],
    impact: ["Unnecessary public panic", "Erosion of digital trust", "Reduced cybersecurity awareness", "Victim misidentification"]
  },
  "deepfake": {
    topic: "Deepfake Political Videos",
    reality: "Many such videos online are AI-generated deepfakes and should be verified using trusted news sources before sharing.",
    status: "Potentially Fake",
    claimsDetected: ["Authentic politician video", "Secret undisclosed policy", "Genuine leaked footage", "Official government announcement"],
    impact: ["Electoral manipulation", "Loss of institutional trust", "Viral disinformation spread", "Policy misjudgement by public"]
  }
};

const aiExplanations = {
  "lpg":        "Our system detected <strong>significant exaggeration</strong> in this viral claim. While a minor, localised disruption in commercial LPG supply was observed, verified government statements confirm household supply chains remain unaffected. The message uses alarming language like <strong>'massive crisis'</strong> and <strong>'will run out soon'</strong> — not supported by official data.",
  "iran":       "This claim exhibits classic <strong>scope inflation</strong> — a regional conflict magnified into a global catastrophe. Verified reports confirm active hostilities between Iran and Israel, but <strong>no major world powers have formally entered the conflict</strong>, and no credible institution has declared World War 3.",
  "voice scam": "This claim contains a <strong>kernel of truth wrapped in misleading framing</strong>. AI voice cloning is real, but direct bank theft via cloned audio is inaccurate. Real attacks rely on <strong>social engineering</strong> — tricking people into willingly transferring money.",
  "deepfake":   "Our system flagged this as <strong>potentially AI-generated disinformation</strong>. Deepfake political videos have surged in 2024–2025. Without metadata analysis, authenticity cannot be confirmed. <strong>Always verify with two independent reputable outlets</strong> before sharing."
};

const keywordMap = {
  "lpg":        ["lpg", "cylinder", "gas shortage", "cooking gas", "lpg crisis"],
  "iran":       ["iran", "israel", "war", "world war", "ww3", "missile", "conflict"],
  "voice scam": ["voice scam", "voice clone", "ai scam", "ai voice", "bank account", "cloning"],
  "deepfake":   ["deepfake", "deep fake", "fake video", "ai video", "politician video", "ai-generated"]
};

const statusColors = {
  "Partially False / Exaggerated": "yellow",
  "Partially False":  "yellow",
  "Exaggerated":      "yellow",
  "Misleading":       "blue",
  "Potentially Fake": "red",
  "Unverified":       "blue",
  "AI-Based Detection": "blue",
  "Accurate":         "green"
};

const sampleClaims = {
  "lpg":        "Breaking news! India is facing a massive LPG crisis. Gas cylinders will run out very soon and prices will increase sharply. Stock up now!",
  "iran":       "URGENT: World War 3 has officially started! Iran and Israel are at full-scale war and many other countries will join soon. Stay alert!",
  "voice scam": "Warning: Scammers are now using AI to clone your voice and can steal money directly from your bank account instantly. Be careful!",
  "deepfake":   "SHOCKING: A viral video is circulating showing a top politician secretly announcing a hidden policy that will affect all citizens."
};

// ─────────────────────────────────────────────────────────────────────────────
// HEALTH CHECK — populate API key badges on page load
// ─────────────────────────────────────────────────────────────────────────────
async function checkHealth() {
  try {
    const res  = await fetch('http://localhost:3000/health');
    const data = await res.json();

    const hfBadge   = document.getElementById('hfKeyBadge');
    const newsBadge = document.getElementById('newsKeyBadge');

    if (data.hfKeyLoaded) {
      hfBadge.className   = 'key-badge ok';
      hfBadge.textContent = 'HF API Key ✓';
    } else {
      hfBadge.className   = 'key-badge warn';
      hfBadge.textContent = 'HF API Missing';
    }

    if (data.newsApiEnabled) {
      newsBadge.className   = 'key-badge ok';
      newsBadge.textContent = 'NewsAPI Key ✓';
    } else {
      newsBadge.className   = 'key-badge warn';
      newsBadge.textContent = 'NewsAPI Missing';
    }
  } catch (e) {
    ['hfKeyBadge','newsKeyBadge'].forEach(id => {
      const el = document.getElementById(id);
      el.className   = 'key-badge warn';
      el.textContent = id === 'hfKeyBadge' ? 'HF API ?' : 'NewsAPI ?';
    });
  }
}

checkHealth();

// ─────────────────────────────────────────────────────────────────────────────
// TONE DETECTION
// ─────────────────────────────────────────────────────────────────────────────
function detectTone(text) {
  const lower = text.toLowerCase();
  let score = 0;
  if (lower.includes("massive") || lower.includes("crisis") || lower.includes("panic")) score += 2;
  if (lower.includes("world war 3") || lower.includes("no supply"))                      score += 2;
  if (lower.includes("limited") || lower.includes("temporary"))                          score -= 2;
  if (lower.includes("some areas") || lower.includes("minor"))                           score -= 1;
  return score;
}

// ─────────────────────────────────────────────────────────────────────────────
// UI HELPERS
// ─────────────────────────────────────────────────────────────────────────────
function correctSpelling(text) {
  const corrections = {
    'goverment':'government','govenment':'government','govermant':'government',
    'artifical':'artificial','artifcial':'artificial','artficial':'artificial',
    'tecnology':'technology','techonology':'technology','technolgy':'technology',
    'clonning':'cloning','missinformation':'misinformation','misinformaton':'misinformation',
    'vacine':'vaccine','vaccin':'vaccine','vacccine':'vaccine',
    'politican':'politician','politicion':'politician','politicain':'politician',
    'dangerus':'dangerous','dangrous':'dangerous','dangeros':'dangerous',
    'cheamical':'chemical','chemicle':'chemical','chemiacl':'chemical',
    'radiaton':'radiation','radition':'radiation','radiaiton':'radiation',
    'shortege':'shortage','shotage':'shortage','shortag':'shortage',
    'crises':'crisis','crissis':'crisis','chrisis':'crisis',
    'millitary':'military','milltary':'military','militery':'military',
    'nucelar':'nuclear','nucleer':'nuclear','nulcear':'nuclear',
    'terroist':'terrorist','terrost':'terrorist','terrrorist':'terrorist',
    'canceer':'cancer','cancr':'cancer','cncer':'cancer',
    'microchp':'microchip','microchipp':'microchip','mirochip':'microchip',
    'electon':'election','elecion':'election','ellection':'election',
    'covd':'covid','coivd':'covid','cvoid':'covid',
    'enviroment':'environment','enviornment':'environment','enviorment':'environment',
    'waether':'weather','wheather':'weather','wether':'weather',
    'sattelite':'satellite','satelite':'satellite','satellit':'satellite',
    'midia':'media','meida':'media','meda':'media',
    'govermental':'governmental','parliment':'parliament','pariliament':'parliament',
    'halth':'health','helath':'health','healt':'health',
    'econamy':'economy','ecomony':'economy','economoy':'economy',
  };
  let corrected = text;
  for (const [wrong, right] of Object.entries(corrections)) {
    const regex = new RegExp('\\b' + wrong + '\\b', 'gi');
    corrected = corrected.replace(regex, match =>
      match[0] === match[0].toUpperCase() ? right.charAt(0).toUpperCase() + right.slice(1) : right
    );
  }
  return corrected;
}

document.getElementById('claimInput').addEventListener('input', function () {
  document.getElementById('charCount').textContent = this.value.length + ' characters';
});

document.getElementById('claimInput').addEventListener('blur', function () {
  const corrected = correctSpelling(this.value);
  if (corrected !== this.value) {
    this.value = corrected;
    document.getElementById('charCount').textContent = corrected.length + ' characters';
  }
});

document.getElementById('claimInput').addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    analyze();
  }
});

function fillSample(key) {
  document.getElementById('claimInput').value = sampleClaims[key];
  document.getElementById('charCount').textContent = sampleClaims[key].length + ' characters';
  hideAll();
  analyze();
}

function hideAll() {
  document.getElementById('results').classList.remove('visible');
  document.getElementById('notFound').classList.remove('visible');
  document.getElementById('loading').classList.remove('active');
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

function animateNumber(el, from, to, duration, suffix = '') {
  const start = performance.now();
  function tick(now) {
    const t    = Math.min((now - start) / duration, 1);
    const ease = 1 - Math.pow(1 - t, 4);
    el.textContent = Math.round(from + (to - from) * ease) + suffix;
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function highlightKeywords(text, keywords) {
  let result = text;
  const sorted = [...keywords].sort((a, b) => b.length - a.length);
  sorted.forEach(k => {
    const regex = new RegExp(`(${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    result = result.replace(regex, `<span class="keyword-highlight">$1</span>`);
  });
  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// KEYWORD FALLBACK TOPIC DETECTION
// ─────────────────────────────────────────────────────────────────────────────
function detectTopicKeyword(text) {
  const lower = text.toLowerCase();
  for (const [key, keywords] of Object.entries(keywordMap)) {
    if (keywords.some(kw => lower.includes(kw))) return key;
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// HuggingFace BART classifier via backend proxy
// ─────────────────────────────────────────────────────────────────────────────
async function detectTopicNLP(text) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);

  const response = await fetch(BACKEND_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
    signal: controller.signal
  }).finally(() => clearTimeout(timeout));

  if (response.status === 503) {
    const data = await response.json().catch(() => ({}));
    const wait = data.retryAfter ? `~${Math.ceil(data.retryAfter)}s` : 'a moment';
    throw new Error(`MODEL_LOADING:${wait}`);
  }

  if (!response.ok) return null;
  return await response.json();
}

async function detectTopic(text) {
  try {
    const nlpResult = await detectTopicNLP(text);
    if (nlpResult) { window._apiFailed = false; return nlpResult; }
    window._apiFailed = false;
    return detectTopicKeyword(text);
  } catch (err) {
    if (err.message.startsWith('MODEL_LOADING:')) {
      console.warn('[TruthLens] Model warming up');
    } else {
      console.warn('[TruthLens] Backend unreachable — keyword fallback:', err.message);
    }
    window._apiFailed = true;
    return detectTopicKeyword(text);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// NewsAPI — fetch live articles via backend /news endpoint
// ─────────────────────────────────────────────────────────────────────────────
async function fetchNewsArticles(text, topicKey) {
  const res = await fetch(NEWS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, topicKey })
  });
  return await res.json();
}

function renderNewsArticles(newsResult) {
  const contentEl  = document.getElementById('newsContent');
  const queryBadge = document.getElementById('newsQueryBadge');

  if (newsResult.error === 'NewsAPI key not configured') {
    queryBadge.textContent = 'key not configured';
    contentEl.innerHTML = `
      <div class="news-no-key">
        📰 <strong>NewsAPI key not set.</strong><br>
        Add <code>NEWS_API_KEY=your_key</code> to your <code>.env</code> file.<br>
        Get a free key (100 req/day) at <a href="https://newsapi.org/register" target="_blank">newsapi.org/register</a>
      </div>`;
    return false;
  }

  if (newsResult.error || !newsResult.articles) {
    queryBadge.textContent = 'error';
    contentEl.innerHTML = `<div class="news-empty">⚠ Could not fetch news articles. ${newsResult.message || newsResult.error || ''}</div>`;
    return false;
  }

  queryBadge.textContent = `"${newsResult.query}"`;

  if (newsResult.articles.length === 0) {
    contentEl.innerHTML = `<div class="news-empty">No recent news articles found for this topic. Try a more specific claim.</div>`;
    return true;
  }

  const list = document.createElement('div');
  list.className = 'news-list';

  newsResult.articles.forEach((article, i) => {
    const date = article.publishedAt
      ? new Date(article.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : '';

    const el = document.createElement('a');
    el.className    = 'news-article';
    el.href         = article.url;
    el.target       = '_blank';
    el.rel          = 'noopener noreferrer';
    el.style.transitionDelay = `${i * 80}ms`;
    el.innerHTML = `
      <div class="news-article-title">${article.title}</div>
      <div class="news-article-meta">
        <span class="news-source-name">${article.source}</span>
        ${date ? `<span class="news-date">${date}</span>` : ''}
        <span class="news-link-icon" style="margin-left:auto;">↗</span>
      </div>`;
    list.appendChild(el);

    setTimeout(() => {
      el.style.opacity   = '1';
      el.style.transform = 'translateY(0)';
    }, 60 + i * 80);
  });

  contentEl.innerHTML = '';
  contentEl.appendChild(list);
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// ENGINE STATUS PANEL
// ─────────────────────────────────────────────────────────────────────────────
function resetEnginePanel() {
  ['eng-news', 'eng-scraper', 'eng-db', 'eng-api'].forEach(id => {
    document.getElementById(id).className = 'engine-row';
    const badge = document.getElementById(id + '-badge');
    badge.className = 'engine-badge';
    badge.innerHTML = '<span class="eng-dot"></span><span>Standby</span>';
  });
  const sum = document.getElementById('engineSummary');
  sum.className   = 'engine-summary';
  sum.textContent = '';
}

function updateEnginePanel(apiOk, factSource, dbUsed) {
  const setRow = (id, rowCls, badgeCls, label) => {
    document.getElementById(id).className = 'engine-row ' + rowCls;
    const badge = document.getElementById(id + '-badge');
    badge.className = 'engine-badge ' + badgeCls;
    badge.innerHTML = `<span class="eng-dot"></span><span>${label}</span>`;
  };

  const setFailed = id => {
    document.getElementById(id).className = 'engine-row inactive';
    const badge = document.getElementById(id + '-badge');
    badge.className = 'engine-badge status-failed';
    badge.innerHTML = '<span class="eng-dot"></span><span>Failed</span>';
  };

  const setSkipped = id => {
    document.getElementById(id).className = 'engine-row inactive';
    const badge = document.getElementById(id + '-badge');
    badge.className = 'engine-badge status-skipped';
    badge.innerHTML = '<span class="eng-dot"></span><span>Skipped</span>';
  };

  const sum = document.getElementById('engineSummary');

  if (apiOk) {
    setRow('eng-api', 'active-api', 'status-used-api', 'Used ✓');
    document.getElementById('eng-api-desc').textContent = 'Classified topic & truth label successfully';
  } else {
    setFailed('eng-api');
    document.getElementById('eng-api-desc').textContent = 'Unreachable — keyword fallback was used';
  }

  if (factSource === 'newsapi') {
    setRow('eng-news', 'active-news', 'status-used-news', 'Primary ✓');
    document.getElementById('eng-news-desc').textContent = 'Priority 1 — Live articles fetched and used as fact source';
  } else if (factSource === 'scraper') {
    setFailed('eng-news');
    document.getElementById('eng-news-desc').textContent = 'Priority 1 failed — fell back to Google News scraper';
  } else if (factSource === 'database') {
    setFailed('eng-news');
    document.getElementById('eng-news-desc').textContent = 'Priority 1 failed — fell back to local database';
  } else {
    setFailed('eng-news');
    document.getElementById('eng-news-desc').textContent = 'Priority 1 failed — fell through to AI analysis';
  }

  if (factSource === 'scraper') {
    setRow('eng-scraper', 'active-news', 'status-used-news', 'Used ✓');
    document.getElementById('eng-scraper-desc').textContent = 'Priority 2 — NewsAPI failed; Google News RSS scraped successfully';
  } else if (factSource === 'newsapi') {
    setSkipped('eng-scraper');
    document.getElementById('eng-scraper-desc').textContent = 'Not needed — NewsAPI succeeded at Priority 1';
  } else {
    setFailed('eng-scraper');
    document.getElementById('eng-scraper-desc').textContent = 'Priority 2 failed — fell through to local DB or AI';
  }

  if (factSource === 'database') {
    setRow('eng-db', 'active-db', 'status-used-db', 'Fallback ✓');
    document.getElementById('eng-db-desc').textContent = 'Priority 3 — NewsAPI + scraper failed; local DB entry matched';
  } else if (factSource === 'newsapi' || factSource === 'scraper') {
    setSkipped('eng-db');
    document.getElementById('eng-db-desc').textContent = 'Not needed — live data source succeeded';
  } else {
    setSkipped('eng-db');
    document.getElementById('eng-db-desc').textContent = 'Priority 3 skipped — no DB match; using AI analysis';
  }

  const sourceLabels = {
    newsapi:  'live NewsAPI articles used (Priority 1)',
    scraper:  'Google News scraper used (Priority 2)',
    database: 'local verified database used (Priority 3)',
    ai:       'AI generative analysis used (Priority 4 — last resort)',
    huggingface_generative: 'AI generative analysis used (last resort)'
  };

  const parts = [];
  if (apiOk) parts.push('HuggingFace AI classified the claim');
  if (sourceLabels[factSource]) parts.push(sourceLabels[factSource]);
  if (!apiOk) parts.push('keyword fallback used (HF API unreachable)');

  if (parts.length) {
    const sumCls = factSource === 'newsapi' || factSource === 'scraper'
      ? 'sum-news'
      : factSource === 'database'
        ? 'sum-db'
        : 'sum-fail';
    sum.className   = `engine-summary visible ${sumCls}`;
    sum.textContent = '✓ ' + parts.map((p, i) => i === 0 ? p[0].toUpperCase() + p.slice(1) : p).join(' · ') + '.';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// FACTCHECK — calls /factcheck which runs NewsAPI → DB → HF Generative chain
// ─────────────────────────────────────────────────────────────────────────────
async function runFactCheck(text, topicKey, truthLabel, truthScore) {
  const res = await fetch(FACTCHECK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, topicKey, truthLabel, truthScore })
  });
  return await res.json();
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN ANALYZE FUNCTION
// ─────────────────────────────────────────────────────────────────────────────
async function analyze() {
  const input     = document.getElementById('claimInput').value.trim();
  const toneScore = detectTone(input);

  if (!input) { document.getElementById('claimInput').focus(); return; }

  hideAll();
  resetEnginePanel();

  const btn = document.getElementById('analyzeBtn');
  btn.disabled = true;

  document.getElementById('loading').classList.add('active');
  const steps = ['step1','step2','step3','step4'];
  steps.forEach(s => { document.getElementById(s).className = 'loading-step pending'; });

  document.getElementById(steps[0]).className = 'loading-step active';
  const topicPromise = detectTopic(input);

  await delay(340);
  document.getElementById(steps[0]).className = 'loading-step done';
  document.getElementById(steps[1]).className = 'loading-step active';

  let result;
  try {
    result = await topicPromise;
  } catch (err) {
    console.warn('HF classification failed, using fallback');
    result = null;
  }

  const topicKey   = result && result.topicKey  ? result.topicKey  : detectTopicKeyword(input);
  const truthLabel = result && result.truthLabel ? result.truthLabel : 'unknown';
  const truthScore = result && result.truthScore ? result.truthScore * 100 : 50;
  const apiOk      = !window._apiFailed;

  let finalDistortion = 30;
  if      (truthLabel === 'misinformation')    finalDistortion += 50;
  else if (truthLabel === 'exaggerated claim') finalDistortion += 35;
  else if (truthLabel === 'panic message')     finalDistortion += 45;
  else if (truthLabel === 'factual statement') finalDistortion -= 10;
  else                                          finalDistortion += 10;

  if (truthScore > 80) finalDistortion += 10;
  finalDistortion += toneScore * 10;

  const lower = input.toLowerCase();

  const sensationalPatterns = [
    'alien life','ufo confirmed','miracle cure','cures cancer','government hiding',
    'secret cure','they don\'t want you to know','suppressed truth','free energy',
    'nasa confirmed','nasa discovered alien','scientists hiding'
  ];
  if (sensationalPatterns.some(p => lower.includes(p))) finalDistortion = Math.max(finalDistortion, 70);

  const deathWords = ['died','dead','death','killed','assassinated','passed away','no more'];
  const publicFigurePatterns = [
    'modi','biden','trump','putin','xi jinping','zelensky','pope','president',
    'prime minister','pm ','king','queen','chancellor','ceo','minister'
  ];
  const hasFalseDeath = deathWords.some(d => lower.includes(d));
  const hasFigure     = publicFigurePatterns.some(p => lower.includes(p));
  if (hasFalseDeath && hasFigure) finalDistortion = Math.max(finalDistortion, 85);

  const strongFalsePatterns = [
    'no lpg','no gas left','completely finished','100% shortage',
    'entire country','no supply anywhere','total shutdown','complete ban'
  ];
  if (strongFalsePatterns.some(p => lower.includes(p))) finalDistortion += 25;

  const warPatterns = ['world war 3','ww3','nuclear war','world war iii','global war'];
  if (warPatterns.some(p => lower.includes(p))) finalDistortion = Math.max(finalDistortion, 75);

  finalDistortion = Math.max(0, Math.min(100, finalDistortion));

  document.getElementById(steps[1]).className = 'loading-step done';
  document.getElementById(steps[2]).className = 'loading-step active';

  let factResult = null;
  try {
    factResult = await runFactCheck(input, topicKey, truthLabel, truthScore);
  } catch (err) {
    console.warn('[TruthLens] /factcheck failed:', err.message);
    factResult = { source: 'database', topicKey };
  }

  document.getElementById(steps[2]).className = 'loading-step done';
  document.getElementById(steps[3]).className = 'loading-step active';

  let displayData   = null;
  let newsArticles  = null;
  let newsQuery     = '';
  let factSource    = factResult ? factResult.source : 'database';
  let needsExplain  = false;

  if (factResult && factResult.source === 'newsapi' && factResult.articles && factResult.articles.length > 0) {
    newsArticles = factResult.articles;
    newsQuery    = factResult.query;

    const sourceNames = [...new Set(factResult.articles.slice(0, 3).map(a => a.source))].join(', ');
    const latestDate  = factResult.articles[0].publishedAt
      ? new Date(factResult.articles[0].publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'recently';

    const liveReality = `${factResult.articles.length} related news articles found from ${sourceNames} (latest: ${latestDate}). Review the live articles below to verify this claim against real reporting.`;

    displayData = newsData[topicKey] || {
      topic:          topicKey ? topicKey.toUpperCase() : 'Live News Analysis',
      reality:        liveReality,
      status:         truthLabel === 'misinformation'    ? 'Misleading' :
                      truthLabel === 'exaggerated claim' ? 'Exaggerated' :
                      truthLabel === 'panic message'     ? 'Potentially Fake' : 'Unverified',
      claimsDetected: ['Claim cross-referenced with live news', 'See linked articles for full context'],
      impact:         ['Verify with linked sources below', 'Check article dates for recency']
    };

  } else if (factResult && factResult.source === 'scraper' && factResult.articles && factResult.articles.length > 0) {
    newsArticles = factResult.articles;
    newsQuery    = '';
    displayData = newsData[topicKey] || {
      topic:          topicKey ? topicKey.toUpperCase() : 'Google News Analysis',
      reality:        factResult.reality || `${factResult.articles.length} articles found via Google News.`,
      status:         truthLabel === 'misinformation'    ? 'Misleading' :
                      truthLabel === 'exaggerated claim' ? 'Exaggerated' :
                      truthLabel === 'panic message'     ? 'Potentially Fake' : 'Unverified',
      claimsDetected: factResult.claimsDetected || ['Claim cross-referenced with Google News'],
      impact:         factResult.impact || ['NewsAPI was unavailable — scraped data used']
    };

  } else if (factResult && factResult.source === 'database') {
    const dbKey = factResult.topicKey;
    displayData  = dbKey && newsData[dbKey] ? newsData[dbKey] : {
      topic:          factResult.topic || 'Verified Database Entry',
      reality:        factResult.reality || 'Matched from local verified database.',
      status:         factResult.status || 'Unverified',
      claimsDetected: factResult.claimsDetected || [],
      impact:         factResult.impact || []
    };
    fetchNewsArticles(input, topicKey).then(nr => {
      renderNewsArticles(nr);
    }).catch(() => renderNewsArticles({ error: 'fetch_failed' }));

  } else if (factResult && (factResult.source === 'ai' || factResult.source === 'huggingface_generative')) {
    if (factResult.topic || factResult.reality) {
      displayData = {
        topic:          factResult.topic          || 'AI-Based Detection',
        reality:        factResult.reality        || 'AI analysis complete.',
        status:         factResult.status         || 'Unverified',
        claimsDetected: factResult.claimsDetected || [],
        impact:         factResult.impact         || []
      };
      window._aiExplanationOverride = factResult.explanation || null;
      window._aiSourcesOverride     = factResult.sources     || null;
      factSource = 'ai';
    } else {
      needsExplain = true;
      displayData  = {
        topic:          'AI-Based Detection',
        reality:        'No database match found. Generating AI analysis…',
        status:         'Unverified',
        claimsDetected: ['Generating AI analysis…'],
        impact:         ['Please wait for AI result']
      };
    }
    fetchNewsArticles(input, topicKey).then(nr => renderNewsArticles(nr)).catch(() => renderNewsArticles({ error: 'fetch_failed' }));

  } else {
    displayData = topicKey && newsData[topicKey] ? newsData[topicKey] : {
      topic:          'General Claim Analysis',
      reality:        'No exact database match found. Distortion score based on AI tone and classification analysis.',
      status:         'Unverified',
      claimsDetected: ['Unverified claim', 'Needs fact-check'],
      impact:         ['Possible misinformation spread']
    };
  }

  await delay(200);
  document.getElementById(steps[3]).className = 'loading-step done';
  document.getElementById('loading').classList.remove('active');

  showResults(topicKey || '_general', displayData, finalDistortion, input, truthLabel);

  if (newsArticles) {
    renderNewsArticles({ articles: newsArticles, query: newsQuery });
  }

  if (window._aiExplanationOverride) {
    document.getElementById('aiText').innerHTML = window._aiExplanationOverride;
    document.getElementById('aiSubLabel').textContent = 'AI Generated · Mistral-7B (Priority 4)';
    window._aiExplanationOverride = null;
  }
  if (window._aiSourcesOverride) {
    window._aiSourcesOverride = null;
  }

  if (needsExplain) {
    fetch(EXPLAIN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: input, truthLabel, truthScore })
    })
    .then(r => r.json())
    .then(explained => {
      if (explained && !explained.error) {
        if (explained.topic)   document.getElementById('resultTopic').textContent = explained.topic;
        if (explained.reality) document.getElementById('realityText').textContent = explained.reality;
        if (explained.explanation) document.getElementById('aiText').innerHTML = explained.explanation;
        if (explained.status) {
          const chipColor = statusColors[explained.status] || 'blue';
          document.getElementById('resultStatus').innerHTML = `<span class="status-chip ${chipColor}">${explained.status}</span>`;
        }
        if (explained.claimsDetected) {
          const cl = document.getElementById('claimsList');
          cl.innerHTML = '';
          explained.claimsDetected.forEach((c, i) => {
            const el = document.createElement('span');
            el.className = 'source-tag';
            el.textContent = c;
            cl.appendChild(el);
          });
        }
        if (explained.impact) {
          const il = document.getElementById('impactList');
          il.innerHTML = '';
          explained.impact.forEach(imp => {
            const el = document.createElement('span');
            el.className = 'source-tag impact-tag';
            el.textContent = imp;
            il.appendChild(el);
          });
        }
        document.getElementById('aiSubLabel').textContent = 'AI Generated · HuggingFace Mistral-7B';
        factSource = 'huggingface_generative';
      }
      fetchNewsArticles(input, topicKey).then(nr => renderNewsArticles(nr)).catch(() => {});
    })
    .catch(err => {
      console.warn('[TruthLens] /explain failed:', err.message);
      renderNewsArticles({ error: 'fetch_failed' });
    });
  }

  const newsOk = factSource === 'newsapi'
    ? true
    : (!NEWS_URL ? 'no-key' : false);

  const dbUsed = factSource === 'database';
  updateEnginePanel(apiOk, factSource, dbUsed);

  btn.disabled = false;
}

// ─────────────────────────────────────────────────────────────────────────────
// RENDER RESULTS
// ─────────────────────────────────────────────────────────────────────────────
function showResults(key, data, finalDistortion, input, truthLabel) {
  document.getElementById('resultTopic').textContent = data.topic;

  const chipColor = statusColors[data.status] || 'blue';
  document.getElementById('resultStatus').innerHTML =
    `<span class="status-chip ${chipColor}">${data.status}</span>`;

  const fill = document.getElementById('meterFill');
  const val  = document.getElementById('meterValue');
  fill.style.width = '0%';
  val.textContent  = '0%';

  const color = finalDistortion >= 65
    ? 'linear-gradient(90deg, #f87171, #f43f5e)'
    : finalDistortion >= 45
      ? 'linear-gradient(90deg, #facc15, #fb923c)'
      : 'linear-gradient(90deg, #38bdf8, #818cf8)';
  fill.style.background = color;

  requestAnimationFrame(() => {
    setTimeout(() => {
      fill.style.width = finalDistortion + '%';
      animateNumber(val, 0, finalDistortion, 1200, '%');
    }, 60);
  });

  document.getElementById('claimText').innerHTML =
    highlightKeywords(input, keywordMap[key] || []);
  document.getElementById('realityText').textContent = data.reality;

  const explanation = (key !== '_general' && aiExplanations[key])
    ? aiExplanations[key]
    : finalDistortion > 65
      ? 'This claim is <strong>highly exaggerated or false</strong> and uses alarming language to spread fear. Cross-check with reputable sources before sharing.'
      : finalDistortion > 40
        ? 'This claim is <strong>partially misleading</strong> — it may contain some truth but the framing amplifies concern beyond what evidence supports.'
        : 'This claim appears <strong>mostly factual</strong> with minimal distortion detected. Normal caution applies when sharing unverified information.';

  document.getElementById('aiText').innerHTML = explanation;

  const sourceLabel = key === '_general' ? `AI Tone Score · Distortion ${finalDistortion}%` : `AI · Confidence: HIGH`;
  document.getElementById('aiSubLabel').textContent = sourceLabel;

  const claimsList = document.getElementById('claimsList');
  claimsList.innerHTML = '';
  (data.claimsDetected || []).forEach((c, i) => {
    const el = document.createElement('span');
    el.className = 'source-tag';
    el.textContent = c;
    el.style.cssText = `opacity:0;transform:translateY(6px);transition:opacity 0.35s ${i*80}ms,transform 0.35s ${i*80}ms`;
    claimsList.appendChild(el);
    setTimeout(() => { el.style.opacity = '1'; el.style.transform = 'none'; }, 50);
  });

  const impactList = document.getElementById('impactList');
  impactList.innerHTML = '';
  (data.impact || []).forEach((imp, i) => {
    const el = document.createElement('span');
    el.className = 'source-tag impact-tag';
    el.textContent = imp;
    el.style.cssText = `opacity:0;transform:translateY(6px);transition:opacity 0.35s ${i*80+120}ms,transform 0.35s ${i*80+120}ms`;
    impactList.appendChild(el);
    setTimeout(() => { el.style.opacity = '1'; el.style.transform = 'none'; }, 50);
  });

  document.getElementById('newsContent').innerHTML =
    `<div class="news-loading"><div class="news-spinner"></div>Fetching live articles from NewsAPI…</div>`;
  document.getElementById('newsQueryBadge').textContent = '';

  document.getElementById('results').classList.add('visible');
  document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ─────────────────────────────────────────────────────────────────────────────
// SHARE + RESET
// ─────────────────────────────────────────────────────────────────────────────
function shareResult() {
  const topic  = document.getElementById('resultTopic').textContent;
  const status = document.querySelector('#resultStatus .status-chip')?.textContent || '';
  const score  = document.getElementById('meterValue').textContent;
  const text   =
    `🔍 TruthLens AI – Misinformation Report\n` +
    `Topic: ${topic}\nStatus: ${status}\nDistortion Score: ${score}\n\n` +
    `TruthLens AI detected potential misinformation in this claim.\n` +
    `Always verify information before sharing.\n— Powered by TruthLens AI`;

  navigator.clipboard.writeText(text).then(() => {
    const btn  = document.getElementById('shareBtn');
    const orig = btn.innerHTML;
    btn.innerHTML = '✓ Copied!';
    btn.style.background   = 'rgba(74,222,128,0.15)';
    btn.style.borderColor  = 'rgba(74,222,128,0.35)';
    btn.style.color        = 'var(--green)';
    setTimeout(() => {
      btn.innerHTML = orig;
      btn.style.background = btn.style.borderColor = btn.style.color = '';
    }, 2200);
  }).catch(() => alert('Topic: ' + topic + '\nDistortion: ' + score));
}

function reset() {
  document.getElementById('claimInput').value = '';
  document.getElementById('charCount').textContent = '0 characters';
  hideAll();
  document.getElementById('claimInput').focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
