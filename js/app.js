/* Decked — main application logic. System design is the built-in subject;
   learning goals in any subject live in js/learn.js. */

/* The native shells serve bundled assets from capacitor://localhost (iOS)
   or https://localhost (Android), so they must be checked before the local
   dev-server rule and always call the production API. */
const IS_NATIVE_APP = typeof DeckedPlatform !== 'undefined' && DeckedPlatform.isNative;
const SERVER_BASE = IS_NATIVE_APP ? DeckedPlatform.productionOrigin
  : window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:3456' : '';

/* Store builds cannot link to Stripe checkout, so purchase buttons are
   omitted there. Pro bought on the web still unlocks after sign-in. */
function upgradeButton(label, classes = 'btn btn-sm btn-primary') {
  if (IS_NATIVE_APP && !DeckedPlatform.allowsWebCheckout) return '';
  return `<button class="${classes}" type="button" onclick="APP.upgradeToPro()">${label}</button>`;
}

/* Screens that are URL-addressable via hash routes (#/welcome, #/search, ...).
   Concept Lab has an index route and a per-concept child route. The wiki and
   sandbox routes remain compatibility aliases for the child surface. */
const SCREEN_ROUTES = ['welcome', 'create', 'session', 'session-end', 'history', 'search', 'bookmarks', 'learning-path', 'concepts', 'concept', 'wiki', 'sandbox', 'stats', 'design-decisions', 'design-decision', 'learn', 'learn-session'];

/* A visible challenge ladder gives the adaptive planner a learner-facing
   progression. Thresholds are deliberately modest: level changes require
   both practice and evidence of accuracy across more than one topic. */
const LEARNING_LEVELS = Object.freeze([
  { level: 1, label: 'Foundations', description: 'Name the right building block.', minAnswered: 0, minAccuracy: 0, minTopics: 0 },
  { level: 2, label: 'Trade-offs', description: 'Choose under one concrete constraint.', minAnswered: 3, minAccuracy: 0.6, minTopics: 1 },
  { level: 3, label: 'Pressure test', description: 'Balance scale, latency, and cost.', minAnswered: 8, minAccuracy: 0.65, minTopics: 2 },
  { level: 4, label: 'Failure modes', description: 'Design around a broken dependency.', minAnswered: 16, minAccuracy: 0.72, minTopics: 4 },
  { level: 5, label: 'Architecture judgment', description: 'Defend a design across competing constraints.', minAnswered: 30, minAccuracy: 0.78, minTopics: 6 }
]);

function learningLevelForProfile(profile = {}) {
  const answered = Math.max(0, Number(profile.totalAnswered) || 0);
  const correct = Math.max(0, Number(profile.totalCorrect) || 0);
  const accuracy = answered > 0 ? correct / answered : 0;
  const topics = Object.values(profile.topicScores || {})
    .filter(score => score && Number(score.cardsReviewed) > 0).length;
  let level = LEARNING_LEVELS[0].level;
  for (const milestone of LEARNING_LEVELS) {
    if (answered >= milestone.minAnswered
        && accuracy >= milestone.minAccuracy
        && topics >= milestone.minTopics) {
      level = milestone.level;
    }
  }
  return level;
}

function normalizeProfileData(profile) {
  const normalized = profile && typeof profile === 'object' ? profile : {};
  normalized.topicScores = normalized.topicScores && typeof normalized.topicScores === 'object'
    ? normalized.topicScores : {};
  normalized.cardHistory = normalized.cardHistory && typeof normalized.cardHistory === 'object'
    ? normalized.cardHistory : {};
  normalized.streaks = normalized.streaks && typeof normalized.streaks === 'object'
    ? normalized.streaks : { current: 0, best: 0, lastDate: null };
  normalized.streaks.current = Number.isFinite(normalized.streaks.current)
    ? normalized.streaks.current : 0;
  normalized.streaks.best = Number.isFinite(normalized.streaks.best)
    ? normalized.streaks.best : 0;
  normalized.streaks.lastDate = normalized.streaks.lastDate || null;
  normalized.totalSessions = Number.isFinite(normalized.totalSessions)
    ? normalized.totalSessions : 0;
  normalized.totalAnswered = Number.isFinite(normalized.totalAnswered)
    ? normalized.totalAnswered : 0;
  normalized.dailyAnswers = normalized.dailyAnswers && typeof normalized.dailyAnswers === 'object'
    ? normalized.dailyAnswers : {};
  normalized.totalCorrect = Number.isFinite(normalized.totalCorrect)
    ? normalized.totalCorrect : 0;
  normalized._topicCardSeen = normalized._topicCardSeen && typeof normalized._topicCardSeen === 'object'
    ? normalized._topicCardSeen : {};
  normalized.seenScenarioFingerprints = Array.isArray(normalized.seenScenarioFingerprints)
    ? [...new Set(normalized.seenScenarioFingerprints.filter(value => typeof value === 'string' && value))]
    : [];

  normalized.topicAccuracy = normalized.topicAccuracy && typeof normalized.topicAccuracy === 'object'
    ? normalized.topicAccuracy : {};
  for (const [topic, entries] of Object.entries(normalized.topicAccuracy)) {
    normalized.topicAccuracy[topic] = Array.isArray(entries)
      ? entries.filter(entry => entry && typeof entry === 'object' && typeof entry.correct === 'boolean').slice(-10)
      : [];
  }

  normalized.sandbox = normalized.sandbox && typeof normalized.sandbox === 'object'
    ? normalized.sandbox : {};
  normalized.sandbox.runs = Number.isFinite(normalized.sandbox.runs)
    ? Math.max(0, normalized.sandbox.runs) : 0;
  normalized.sandbox.correctPredictions = Number.isFinite(normalized.sandbox.correctPredictions)
    ? Math.max(0, normalized.sandbox.correctPredictions) : 0;
  normalized.sandbox.currentStreak = Number.isFinite(normalized.sandbox.currentStreak)
    ? Math.max(0, normalized.sandbox.currentStreak) : 0;
  normalized.sandbox.bestStreak = Number.isFinite(normalized.sandbox.bestStreak)
    ? Math.max(0, normalized.sandbox.bestStreak) : 0;
  normalized.sandbox.completedLabs = Number.isFinite(normalized.sandbox.completedLabs)
    ? Math.max(0, normalized.sandbox.completedLabs) : 0;

  for (const score of Object.values(normalized.topicScores)) {
    score.daysSpanned = Array.isArray(score.daysSpanned) ? [...new Set(score.daysSpanned)] : [];
  }
  for (const [topic, cardIds] of Object.entries(normalized._topicCardSeen)) {
    normalized._topicCardSeen[topic] = Array.isArray(cardIds) ? [...new Set(cardIds)] : [];
  }
  for (const record of Object.values(normalized.cardHistory)) {
    if (!record || typeof record !== 'object') continue;
    if (!record.card || typeof record.card !== 'object') continue;
    record.card.options = Array.isArray(record.card.options) ? record.card.options : [];
    record.card.prerequisiteTopics = Array.isArray(record.card.prerequisiteTopics)
      ? record.card.prerequisiteTopics : [];
    if (record.card.nodes !== undefined && !Array.isArray(record.card.nodes)) {
      record.card.nodes = [];
    }
  }
  return normalized;
}

/* Cheap concept-name matching: fold any casing/separator variant
   ("Eventual Consistency", "eventual-consistency", "Eventual_Consistency")
   onto the canonical kebab-case topic key, plus a naive singular/plural
   fallback ("database" -> "databases", "load-balancing" -> "loadbalancing"
   is handled when the normalized form collides via the existing key set). */
function normalizeConceptName(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function matchWikiTopic(name, knownKeys = Object.keys(WIKI || {})) {
  const known = new Set(knownKeys);
  const normalized = normalizeConceptName(name);
  if (!normalized) return null;
  if (known.has(normalized)) return normalized;
  if (normalized.endsWith('s') && normalized.length > 1 && known.has(normalized.slice(0, -1))) {
    return normalized.slice(0, -1);
  }
  if (known.has(`${normalized}s`)) return `${normalized}s`;
  return null;
}

function shuffledOptions(options, rng = Math.random) {
  const shuffled = [...options];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const randomValue = Number(rng());
    const boundedValue = Number.isFinite(randomValue)
      ? Math.min(Math.max(randomValue, 0), 1 - Number.EPSILON)
      : 0;
    const swapIndex = Math.floor(boundedValue * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

/* ——— Feedback helpers (filed as GitHub issues, mirrors the system-design
       playground feedback flow: Turnstile + device id + runtime config) ——— */

let feedbackSiteKey = '';
let turnstileToken = '';
let turnstileWidgetId = null;

function getOrCreateDeviceId() {
  let id = localStorage.getItem('sdf_device_id');
  if (!id) {
    id = (crypto.randomUUID && crypto.randomUUID()) || `dev-${Math.random().toString(36).slice(2, 14)}`;
    localStorage.setItem('sdf_device_id', id);
  }
  return id;
}

async function loadFeedbackConfig() {
  try {
    const response = await fetch(`${SERVER_BASE}/api/feedback/config`);
    const body = await response.json().catch(() => ({}));
    feedbackSiteKey = body.turnstileSiteKey || '';
  } catch (_) {
    feedbackSiteKey = '';
  }
}

function renderTurnstile() {
  const container = document.getElementById('feedback-turnstile');
  if (!container || !feedbackSiteKey || turnstileWidgetId) return;
  const loadWidget = () => {
    if (!container || typeof window === 'undefined' || !window.turnstile || turnstileWidgetId) return;
    if (turnstileWidgetId) window.turnstile.remove(turnstileWidgetId);
    turnstileWidgetId = window.turnstile.render(container, {
      sitekey: feedbackSiteKey,
      theme: 'light',
      callback: token => { turnstileToken = token; },
      'expired-callback': () => { turnstileToken = ''; },
      'error-callback': () => { turnstileToken = ''; }
    });
  };
  const scriptId = 'feedback-turnstile-script';
  let script = document.getElementById(scriptId);
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.addEventListener('load', loadWidget, { once: true });
    document.head.appendChild(script);
  } else if (window.turnstile) {
    loadWidget();
  }
}

function resetTurnstile(remove) {
  turnstileToken = '';
  if (turnstileWidgetId && typeof window !== 'undefined' && window.turnstile) {
    if (remove) {
      window.turnstile.remove(turnstileWidgetId);
      turnstileWidgetId = null;
    } else {
      window.turnstile.reset(turnstileWidgetId);
    }
  }
}

/* ——— Accounts, free-tier quotas, and Pro billing ——— */

let appConfig = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  stripePriceId: '',
  freeDailyCardLimit: 100,
  freeDailyWikiLimit: 0,
  freeDailySandboxLimit: 0
};
let supabaseClient = null;
let currentSession = null;
let currentPlan = 'free';
let currentPlanKnown = false;
let quotaRequestVersion = 0;

function setAccountSession(session) {
  if (currentSession?.user?.id !== session?.user?.id) {
    currentPlan = 'free';
    currentPlanKnown = false;
    renderFreeAd();
    quotaRequestVersion++;
    const bar = document.getElementById('quota-bar');
    if (bar) { bar.innerHTML = ''; bar.classList.add('hidden'); }
  }
  currentSession = session;
}
const PROFILE_SYNC_DELAY_MS = 250;

function getOAuthRedirectUrl() {
  return 'https://decked.pages.dev';
}

function isOAuthCallbackHash(hash = window.location.hash) {
  return /^#(?:access_token|refresh_token|expires_at|error|error_description)=/.test(String(hash || ''));
}

function getOAuthCallbackError(hash = window.location.hash) {
  const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  if (!params.get('error')) return '';
  return params.get('error_description') || params.get('error') || 'OAuth sign-in failed.';
}

function escHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
}

async function loadAppConfig() {
  try {
    const response = await fetch(`${SERVER_BASE}/api/config`);
    const body = await response.json().catch(() => ({}));
    appConfig = { ...appConfig, ...body };
  } catch (_) { /* config unavailable — anonymous local mode continues */ }
}

function apiHeaders() {
  const headers = {};
  try {
    headers['X-Device-Id'] = getOrCreateDeviceId();
  } catch (_) { /* storage unavailable — omit the device id */ }
  if (currentSession?.access_token) headers.Authorization = `Bearer ${currentSession.access_token}`;
  return headers;
}

async function initAccount() {
  const callbackError = getOAuthCallbackError();
  await loadAppConfig();
  renderAccountBar();
  if (!appConfig.supabaseUrl || !appConfig.supabaseAnonKey) {
    if (callbackError) renderAccountError(callbackError);
    renderQuotaBar();
    if (typeof APP !== 'undefined') APP._onAccountIdentityReady().catch(() => {});
    return;
  }
  try {
    supabaseClient = window.supabase.createClient(appConfig.supabaseUrl, appConfig.supabaseAnonKey);
  } catch (_) {
    renderAccountError('Could not initialize sign-in. Check the Supabase client configuration.');
    renderQuotaBar();
    return;
  }
  let sessionData;
  try {
    sessionData = await supabaseClient.auth.getSession();
  } catch (_) {
    renderAccountError('Could not complete sign-in. Please try again.');
    renderQuotaBar();
    return;
  }
  const { data, error } = sessionData;
  const authError = callbackError || error?.message || '';
  setAccountSession(data?.session || null);
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    setAccountSession(session);
    renderAccountBar();
    renderQuotaBar();
    if (typeof APP !== 'undefined') APP._onAccountIdentityReady().catch(() => {});
  });
  if (IS_NATIVE_APP) DeckedPlatform.onAppUrlOpen(handleNativeAuthCallback);
  if (authError) renderAccountError(authError);
  else renderAccountBar();
  renderQuotaBar();
  handleUpgradeReturn();
  if (typeof APP !== 'undefined') await APP._onAccountIdentityReady();
}

/* Native GitHub sign-in: the OAuth page opens in the system browser (an
   embedded WebView is refused by GitHub and by store review), then Supabase
   redirects to the app's custom scheme and the tokens arrive here. */
async function signInGithubNative() {
  try {
    const { data, error } = await supabaseClient.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: DeckedPlatform.authCallbackUrl, skipBrowserRedirect: true }
    });
    if (error || !data?.url) throw error || new Error('missing sign-in URL');
    await DeckedPlatform.openExternal(data.url);
  } catch (_) {
    renderAccountError('Could not open GitHub sign-in. Please try again.');
  }
}

async function handleNativeAuthCallback(url) {
  const callback = DeckedPlatform.parseAuthCallback(url);
  if (!callback) return;
  await DeckedPlatform.closeExternal();
  if (callback.error) {
    renderAccountError(callback.error);
    return;
  }
  if (!callback.accessToken || !callback.refreshToken || !supabaseClient) {
    renderAccountError('Could not complete sign-in. Please try again.');
    return;
  }
  try {
    const { error } = await supabaseClient.auth.setSession({
      access_token: callback.accessToken,
      refresh_token: callback.refreshToken
    });
    if (error) throw error;
  } catch (_) {
    renderAccountError('Could not complete sign-in. Please try again.');
  }
}

function renderAccountError(message) {
  const bar = document.getElementById('account-bar');
  if (!bar) return;
  bar.classList.remove('hidden');
  bar.innerHTML = `<span class="account-error">GitHub sign-in failed: ${escHtml(message)}</span> <button class="btn btn-sm btn-outline" onclick="APP.signInGithub()">Try again</button>`;
}

function renderAccountBar() {
  renderFreeAd();
  const allowance = document.getElementById('session-allowance');
  if (allowance) allowance.textContent = `Free: up to ${appConfig.freeDailyCardLimit} questions per UTC day, in lessons and practice together. Writing new content with AI requires Pro. Your allowance resets at midnight UTC.`;
  const bar = document.getElementById('account-bar');
  if (!bar) return;
  const signedIn = Boolean(currentSession?.user);
  const email = currentSession?.user?.email || '';
  bar.classList.remove('hidden');
  bar.innerHTML = signedIn
    ? `<span class="account-chip">👤 <span class="account-email">${escHtml(email)}</span>${currentPlan === 'pro' ? ' <span class="plan-badge plan-pro">PRO</span>' : ' <span class="plan-badge">Free</span>'}</span> <button class="btn btn-sm btn-outline" onclick="APP.signOut()">Sign out</button> <button class="account-delete" type="button" onclick="APP.deleteAccount()">Delete account</button>`
    : `<span class="account-chip">Free: ${appConfig.freeDailyCardLimit} questions per UTC day · library content</span> <button class="btn btn-sm btn-outline" onclick="APP.signInGithub()">🐙 Sign in with GitHub</button>`;
}

async function renderQuotaBar() {
  const bar = document.getElementById('quota-bar');
  if (!bar) return;
  const version = ++quotaRequestVersion;
  const identity = currentSession?.user?.id;
  try {
    const response = await fetch(`${SERVER_BASE}/api/quota`, { headers: apiHeaders() });
    if (!response.ok) return;
    const data = await response.json();
    if (version !== quotaRequestVersion || identity !== currentSession?.user?.id) return;
    currentPlan = data.plan || 'free';
    currentPlanKnown = true;
    renderAccountBar();
    // Which lessons are open depends on the plan.
    if (APP.profile && APP._currentRoute() === 'welcome') APP.renderLearnHome?.();
    bar.classList.remove('hidden');
    if (data.plan === 'pro') {
      bar.innerHTML = '<span class="quota-text">♾️ Unlimited cards, wiki &amp; generated experiments — Pro</span>';
    } else {
      bar.innerHTML = `<span class="quota-text">Today: <strong><span id="free-question-usage">${APP._freeQuestionsUsed()}</span>/${appConfig.freeDailyCardLimit}</strong> questions · AI generation requires Pro</span> ${upgradeButton('Upgrade', 'btn btn-sm btn-outline')}`;
    }
  } catch (_) { /* offline — keep the bar hidden */ }
}

function renderFreeAd() {
  if (typeof FreeAds === 'undefined') return;
  const dashboard = document.getElementById('screen-welcome');
  const adsAllowed = !IS_NATIVE_APP || DeckedPlatform.allowsWebAds;
  FreeAds.render(appConfig.adsense, adsAllowed && currentPlanKnown && currentPlan === 'free'
    && dashboard && !dashboard.classList.contains('hidden'));
}

function handleUpgradeReturn() {
  const params = new URLSearchParams(window.location.search);
  const banner = document.getElementById('upgrade-banner');
  if (!banner) return;
  if (params.get('upgrade') === 'success') {
    banner.classList.remove('hidden');
    banner.innerHTML = '✅ Upgrade complete — activating your Pro plan…';
    window.history.replaceState({}, '', window.location.pathname);
    refreshPlanAfterUpgrade(banner);
  } else if (params.get('upgrade') === 'cancelled') {
    banner.classList.remove('hidden');
    banner.innerHTML = 'Upgrade cancelled — the free tier is always available.';
    window.history.replaceState({}, '', window.location.pathname);
  }
}

/* Stripe's webhook can land a few seconds after the checkout redirect, so poll
   a few times until the plan flips to Pro instead of leaving the stale Free
   badge and upgrade button on screen. */
async function refreshPlanAfterUpgrade(banner) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 2000));
    await renderQuotaBar();
    if (currentPlan === 'pro') {
      banner.innerHTML = '✅ Upgrade complete — you are on Pro. Thanks for supporting the app!';
      return;
    }
  }
  banner.innerHTML = '⏳ Payment received — your Pro plan is still activating and will appear here shortly.';
}

const APP = {
  profile: null,
  currentCard: null,
  sessionCards: [],
  sessionIndex: 0,
  sessionStart: null,
  _cardCache: {},
  _nextCard: null,
  _isGenerating: false,
  _optionRng: Math.random,
  _displayedOptions: [],
  _retriedCardIds: new Set(),
  _sessionResults: {},
  _profileSyncReady: false,
  _profileSyncInFlight: false,
  _profileSyncTimer: null,
  _profileSyncIdentity: null,
  _profileLocalUpdatedAt: 0,
  _profileLastSyncedClientUpdatedAt: 0,
  _profileChangeVersion: 0,
  _profilePendingMigration: null,
  _sandboxState: null,
  _generatedSandboxRequests: null,
  _sandboxGenerationTopic: '',

  init() {
    this.loadProfile();
    this._loadCustomCards();
    this.renderDeckStats();
    window.addEventListener('hashchange', () => this._handleHashChange());
    this._handleHashChange();
    this._setupKeyboard();
    this._setupConfidenceButtons();
    this._setupSessionControls();
    this._checkServerHealth();
    this._initTheme();
    this._initSwipe();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) this._onAccountIdentityReady().catch(() => {});
    });
    initAccount();
    // auto-resume prompt: show button if session was interrupted
    if (localStorage.getItem(this._resumeStorageKey())) {
      const btn = document.getElementById('resume-btn');
      if (btn) btn.classList.remove('hidden');
    }
  },

  _initTheme() {
    const saved = localStorage.getItem('sdf_theme');
    if (saved === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.getElementById('theme-toggle').textContent = '☀️';
    }
  },

  toggleTheme() {
    const el = document.documentElement;
    const isDark = el.getAttribute('data-theme') === 'dark';
    if (isDark) {
      el.removeAttribute('data-theme');
      localStorage.setItem('sdf_theme', 'light');
      document.getElementById('theme-toggle').textContent = '🌙';
    } else {
      el.setAttribute('data-theme', 'dark');
      localStorage.setItem('sdf_theme', 'dark');
      document.getElementById('theme-toggle').textContent = '☀️';
    }
  },

  _initSwipe() {
    let xStart = 0;
    document.addEventListener('touchstart', (e) => { xStart = e.touches[0].clientX; });
    document.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - xStart;
      if (dx < -80 && !document.getElementById('next-btn').classList.contains('hidden')) this.nextCard();
    });
  },

  _setupConfidenceButtons() {
    document.querySelectorAll('[data-confidence]').forEach(button => {
      button.addEventListener('click', () => {
        this.rateConfidence(Number(button.dataset.confidence));
      });
    });
  },

  _setupSessionControls() {
    document.getElementById('session-dashboard-btn')
      ?.addEventListener('click', () => this.exitSession());
  },

  async _checkServerHealth() {
    const el = document.getElementById('server-status');
    if (!el) return;
    try {
      const res = await fetch(`${SERVER_BASE}/api/cache-stats`);
      if (res.ok) {
        const stats = await res.json();
        el.innerHTML = `🟢 Server online (${stats.total} cached cards)`;
        el.style.color = '#43a047';
      } else throw new Error();
    } catch {
      el.innerHTML = '🔴 Server offline — using seed cards';
      el.style.color = '#e53935';
    }
  },

  /* ——— AI Card Generation (with localStorage cache & seed fallback) ——— */

  _cacheKey(topic, difficulty) { return `${topic}:${difficulty}`; },

  _scenarioFingerprint(scenario) {
    return typeof scenario === 'string'
      ? scenario.replace(/\s+/g, ' ').substring(0, 60).toLowerCase()
      : '';
  },

  _isDuplicateScenario(scenario, excludeList) {
    const fp = this._scenarioFingerprint(scenario);
    if (!fp) return true;
    for (const card of excludeList) {
      if (this._scenarioFingerprint(card?.scenario) === fp) return true;
    }
    return false;
  },

  _normalizeCardPool(value) {
    const candidates = Array.isArray(value?.cards) ? value.cards : [value];
    const byFingerprint = new Map();
    for (const candidate of candidates) {
      if (!candidate || typeof candidate !== 'object') continue;
      const fingerprint = this._scenarioFingerprint(candidate.scenario);
      if (!fingerprint) continue;
      const normalized = normalizeCardPrerequisites(candidate);
      if (!hasUsableCorrectOptionWiring(normalized)
          || hasDegenerateLinearOptionTopology(normalized)) continue;
      byFingerprint.delete(fingerprint);
      byFingerprint.set(fingerprint, normalized);
    }
    return { cards: [...byFingerprint.values()].slice(-20) };
  },

  _readCardPool(key) {
    const storageKey = 'sdf_gen_' + key;
    const stored = localStorage.getItem(storageKey);
    if (!stored) return { cards: [] };
    try {
      const pool = this._normalizeCardPool(JSON.parse(stored));
      localStorage.setItem(storageKey, JSON.stringify(pool));
      return pool;
    } catch (_) {
      localStorage.removeItem(storageKey);
      return { cards: [] };
    }
  },

  _writeCardPool(key, cards) {
    const pool = this._normalizeCardPool({ cards });
    this._cardCache[key] = pool;
    localStorage.setItem('sdf_gen_' + key, JSON.stringify(pool));
    return pool;
  },

  _excludedScenarioFingerprints(avoidList = []) {
    const fingerprints = new Set(this.profile?.seenScenarioFingerprints || []);
    for (const card of [...avoidList, ...this.sessionCards]) {
      const fingerprint = this._scenarioFingerprint(card?.scenario);
      if (fingerprint) fingerprints.add(fingerprint);
    }
    return [...fingerprints].slice(-100);
  },

  _recordDisplayedScenario(card) {
    const fingerprint = this._scenarioFingerprint(card?.scenario);
    if (!fingerprint || !this.profile) return;
    if (!Array.isArray(this.profile.seenScenarioFingerprints)) {
      this.profile.seenScenarioFingerprints = [];
    }
    if (this.profile.seenScenarioFingerprints.includes(fingerprint)) return;
    this.profile.seenScenarioFingerprints.push(fingerprint);
    this.saveProfile();
  },

  _loadCachedKeys() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith('sdf_gen_')) {
        keys.push(...this._readCardPool(k.substring('sdf_gen_'.length)).cards);
      }
    }
    return keys;
  },

  async fetchCard(topic, difficulty, avoidList = [], options = {}) {
    const key = this._cacheKey(topic, difficulty);
    if (options.force && currentPlan !== 'pro') { this.showProNotice('cards'); return null; }
    const excludedFingerprints = new Set(currentPlan === 'pro'
      ? this._excludedScenarioFingerprints(avoidList)
      : avoidList.map(card => this._scenarioFingerprint(card?.scenario)).filter(Boolean));
    const localPool = this._readCardPool(key);
    const memoryPool = this._normalizeCardPool(this._cardCache[key] || { cards: [] });
    const available = this._normalizeCardPool({ cards: [...localPool.cards, ...memoryPool.cards] });
    if (!options.force) {
      const unseen = available.cards.find(card => !excludedFingerprints.has(this._scenarioFingerprint(card.scenario)));
      if (unseen) {
        this._writeCardPool(key, available.cards);
        return unseen;
      }
    }

    try {
      const params = new URLSearchParams({ topic, difficulty: String(difficulty) });
      if (options.force) params.set('force', '1');
      if (currentPlan !== 'pro') params.set('cache_only', '1');
      for (const fingerprint of excludedFingerprints) params.append('exclude', fingerprint);
      const res = await fetch(`${SERVER_BASE}/api/generate?${params}`, { headers: apiHeaders() });
      if (res.status === 429) {
        const quotaBody = await res.json().catch(() => ({}));
        if (quotaBody.code === 'quota_exceeded') this.showQuotaNotice('cards');
        throw new Error(`server returned ${res.status}`);
      }
      if (!res.ok) throw new Error(`server returned ${res.status}`);
      const data = await res.json();
      const card = normalizeCardPrerequisites(data?.card);
      const fingerprint = this._scenarioFingerprint(card?.scenario);
      if (!card || !fingerprint || excludedFingerprints.has(fingerprint)
          || !hasUsableCorrectOptionWiring(card)
          || hasDegenerateLinearOptionTopology(card)) {
        throw new Error('server returned an invalid or excluded card');
      }
      this._writeCardPool(key, [...available.cards, card]);
      return card;
    } catch (err) {
      // server unavailable — continue to the existing offline fallback
      if (options.force) throw err;
    }

    // seed fallback: only a topic-matched, unseen seed card may substitute so
    // offline sessions never pad a slot with cross-topic content.
    if (!options.force) {
      const topicCards = this._bundledPracticeCards().filter(c =>
        c.topic === topic && !excludedFingerprints.has(this._scenarioFingerprint(c.scenario))
          && hasUsableCorrectOptionWiring(c)
          && !hasDegenerateLinearOptionTopology(c)
      );
      if (topicCards.length > 0) {
        return normalizeCardPrerequisites(topicCards[Math.floor(Math.random() * topicCards.length)]);
      }
    }
    return null;
  },

  _invalidatePrefetch() {
    this._prefetchRequest = null;
    this._isGenerating = false;
    this._nextCard = null;
    this._nextCardSlot = null;
  },

  async prefetchNext() {
    if (currentPlan !== 'pro') return;
    const cards = this.sessionCards;
    const slot = this.sessionIndex + 1;
    const target = cards[slot];
    if (this._isGenerating || !target || target.review || target.retry || isPlainCard(target)) return;
    const request = { cards, slot, target };
    this._prefetchRequest = request;
    this._isGenerating = true;
    try {
      const card = await this.fetchCard(target.topic, target.difficulty, cards);
      if (this._prefetchRequest !== request || this.sessionCards !== cards
          || cards[slot] !== target || this.sessionIndex >= slot) return;
      if (card && card.topic === target.topic && card.difficulty === target.difficulty) {
        this._nextCard = card;
        this._nextCardSlot = slot;
      }
    } catch (_) {
      if (this._prefetchRequest === request) this._nextCard = null;
    } finally {
      if (this._prefetchRequest === request) {
        this._isGenerating = false;
        this._prefetchRequest = null;
      }
    }
  },

  /* ——— Multi-profile ——— */

  switchProfile(profileId) {
    this.profile.userId = profileId;
    this.loadProfile();
    this.renderDeckStats();
  },

  /* ——— Study Goals ——— */

  setGoal(count) {
    const n = parseInt(count) || 10;
    localStorage.setItem('sdf_goal', n);
    this.renderGoal();
  },

  getGoal() { return parseInt(localStorage.getItem('sdf_goal')) || 10; },

  renderGoal() {
    const el = document.getElementById('goal-fill');
    const target = document.getElementById('goal-target');
    if (!el || !target) return;
    const goal = this.getGoal();
    target.value = goal;
    const today = new Date().toISOString().split('T')[0];
    const done = Math.min(goal, Number(this.profile.dailyAnswers?.[today]) || 0);
    const pct = Math.round(100 * done / goal);
    el.style.width = pct + '%';
  },

  /* —── Quick Review ——— */

  _beginSessionPreparation() {
    const token = { identity: this._profileIdentity() };
    this._sessionPreparation = token;
    this._sessionXp = 0;
    this._sessionBestCombo = 0;
    this._boss = null;
    return token;
  },

  _preparationIsCurrent(token) {
    return this._sessionPreparation === token && token.identity === this._profileIdentity();
  },

  async startQuickReview() {
    if (!this._canPractice()) return;
    const preparation = this._beginSessionPreparation();
    const { cards, requested } = await this._generateSessionCards(15);
    if (!this._preparationIsCurrent(preparation)) return;
    if (cards.length === 0) return alert('No cards available!');
    if (cards.length < requested && !this._confirmShortSession(requested, cards.length)) return;
    this.sessionCards = cards;
    this.sessionIndex = 0;
    this._sessionResults = {};
    this._sessionAttempts = [];
    this._retriedCardIds = new Set();
    this._nextCard = null;
    this.sessionStart = Date.now();
    this._quickReview = true;
    this._quickTimer = 120; // 2 minutes
    this.profile.totalSessions++;
    this._startTimer();
    this.prefetchNext();
    this.showCard();
    this.showScreen('session');
  },

  _tickQuickTimer() {
    if (!this._quickReview) return;
    const el = document.getElementById('session-timer');
    if (el) el.textContent = `⏱ ${this._quickTimer}s`;
    if (this._quickTimer <= 0) { this.endSession(); return; }
    this._quickTimer--;
    this._timerTimeout = setTimeout(() => this._tickQuickTimer(), 1000);
  },

  /* ——— Profile persistence ——— */
  _loadCustomCards() {
    let cards = [];
    try { cards = JSON.parse(localStorage.getItem('sdf_custom_cards') || '[]'); } catch (_) {}
    for (const card of cards.reverse()) {
      normalizeCardPrerequisites(card);
      // Cards written before own cards went diagram-free have no wiring.
      if (String(card.id).startsWith('custom-') && !hasUsableCorrectOptionWiring(card)) card.diagram = false;
      if (!hasUsableCorrectOptionWiring(card) || hasDegenerateLinearOptionTopology(card)) continue;
      if (!SEED_CARDS.some(existing => existing.id === card.id)) SEED_CARDS.unshift(card);
    }
  },

  _profileIdentity() {
    if (currentSession?.user?.id) return `user:${currentSession.user.id}`;
    try {
      const deviceId = getOrCreateDeviceId();
      return deviceId ? `dev:${deviceId}` : null;
    } catch (_) {
      return null;
    }
  },

  _profileStorageKey(identity = this._profileSyncIdentity || this._profileIdentity()) {
    if (identity?.startsWith('user:')) {
      return `sdf_profile_user_${encodeURIComponent(identity.slice(5))}`;
    }
    return 'sdf_profile';
  },

  _profileMetaKey(identity = this._profileSyncIdentity || this._profileIdentity()) {
    return `${this._profileStorageKey(identity)}:meta`;
  },

  _emptyProfile(identity) {
    return normalizeProfileData({
      userId: identity?.startsWith('user:')
        ? identity.slice(5)
        : (localStorage.getItem('sdf_profile_id') || 'local-' + Date.now().toString(36)),
      topicScores: {},
      cardHistory: {},
      streaks: { current: 0, best: 0, lastDate: null },
      totalSessions: 0,
      totalAnswered: 0,
      totalCorrect: 0
    });
  },

  _profileHasData(profile = this.profile) {
    if (!profile || typeof profile !== 'object') return false;
    return Object.keys(profile.cardHistory || {}).length > 0
      || Object.keys(profile.topicScores || {}).length > 0
      || Object.keys(profile.topicAccuracy || {}).length > 0
      || Object.keys(profile._topicCardSeen || {}).length > 0
      || (profile.seenScenarioFingerprints || []).length > 0
      || (profile.learning?.goals || []).length > 0
      || Number(profile.sandbox?.runs) > 0
      || Number(profile.totalSessions) > 0
      || Number(profile.totalAnswered) > 0
      || Number(profile.totalCorrect) > 0;
  },

  _persistLocalProfile(identity, updatedAt = 0) {
    const profileKey = this._profileStorageKey(identity);
    try {
      localStorage.setItem(profileKey, JSON.stringify(this.profile));
      localStorage.setItem(this._profileMetaKey(identity), JSON.stringify({ clientUpdatedAt: updatedAt }));
    } catch (_) { /* local storage is an optional offline cache */ }
  },

  loadProfile(identity = this._profileIdentity()) {
    this._profileSyncIdentity = identity || null;
    this._profileSyncReady = false;
    const profileKey = this._profileStorageKey(identity);
    const raw = localStorage.getItem(profileKey);
    if (raw) {
      try {
        this.profile = normalizeProfileData(JSON.parse(raw));
      } catch (_) {
        localStorage.removeItem(profileKey);
        this.profile = this._emptyProfile(identity);
      }
    } else {
      this.profile = this._emptyProfile(identity);
    }
    let updatedAt = 0;
    try {
      const metadata = JSON.parse(localStorage.getItem(this._profileMetaKey(identity)) || '{}');
      updatedAt = Number(metadata.clientUpdatedAt);
    } catch (_) {}
    this._profileLocalUpdatedAt = Number.isFinite(updatedAt) && updatedAt > 0
      ? updatedAt
      : (this._profileHasData() ? Date.now() : 0);
    this._profileLastSyncedClientUpdatedAt = 0;
    this._persistLocalProfile(identity, this._profileLocalUpdatedAt);
  },

  saveProfile() {
    const identity = this._profileSyncIdentity || this._profileIdentity();
    this._profileChangeVersion++;
    this._profileLocalUpdatedAt = Date.now();
    this._persistLocalProfile(identity, this._profileLocalUpdatedAt);
    if (this._profileSyncReady) this._scheduleProfileSync();
  },

  _cancelProfileSync() {
    if (this._profileSyncTimer) clearTimeout(this._profileSyncTimer);
    this._profileSyncTimer = null;
  },

  _scheduleProfileSync(delay = PROFILE_SYNC_DELAY_MS) {
    if (!this._profileSyncReady || !this._profileSyncIdentity) return;
    this._cancelProfileSync();
    this._profileSyncTimer = setTimeout(() => {
      this._profileSyncTimer = null;
      this._flushProfileSync();
    }, delay);
  },

  async _flushProfileSync() {
    if (this._profileSyncInFlight || !this._profileSyncReady || !this._profileSyncIdentity) return;
    const identity = this._profileSyncIdentity;
    const clientUpdatedAt = this._profileLocalUpdatedAt || Date.now();
    const profileChangeVersion = this._profileChangeVersion;
    this._profileSyncInFlight = true;
    try {
      const response = await fetch(`${SERVER_BASE}/api/profile`, {
        method: 'PUT',
        headers: { ...apiHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile: this.profile, clientUpdatedAt })
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 409 && body.profile && identity === this._profileSyncIdentity
          && profileChangeVersion === this._profileChangeVersion) {
        this.profile = normalizeProfileData(body.profile);
        this._profileLocalUpdatedAt = Number(body.clientUpdatedAt) || Date.now();
        this._profileLastSyncedClientUpdatedAt = this._profileLocalUpdatedAt;
        this._persistLocalProfile(identity, this._profileLocalUpdatedAt);
      } else if (!response.ok) {
        throw new Error(body.error || `profile sync failed: ${response.status}`);
      } else if (identity === this._profileSyncIdentity) {
        this._profileLastSyncedClientUpdatedAt = Number(body.clientUpdatedAt) || clientUpdatedAt;
        this._profilePendingMigration = null;
        this._persistLocalProfile(identity, this._profileLocalUpdatedAt);
      }
    } catch (_) {
      // Local state remains authoritative until a later visibility/auth sync.
    } finally {
      this._profileSyncInFlight = false;
      const changedDuringSave = identity === this._profileSyncIdentity && this._profileChangeVersion > profileChangeVersion;
      const newAccountHasPendingChanges = identity !== this._profileSyncIdentity && this._profileSyncReady
        && this._profileLocalUpdatedAt > (this._profileLastSyncedClientUpdatedAt || 0);
      if (changedDuringSave || newAccountHasPendingChanges) this._scheduleProfileSync(0);
    }
  },

  async _pullRemoteProfile(identity) {
    this._profileSyncReady = false;
    try {
      const response = await fetch(`${SERVER_BASE}/api/profile`, { headers: apiHeaders() });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || `profile load failed: ${response.status}`);
      if (identity !== this._profileSyncIdentity) return false;

      const remoteUpdatedAt = Number(body.clientUpdatedAt) || 0;
      const pending = this._profilePendingMigration;
      const localProfile = pending?.profile || this.profile;
      const localUpdatedAt = pending?.updatedAt || this._profileLocalUpdatedAt;
      if (body.profile && localUpdatedAt > remoteUpdatedAt && this._profileHasData(localProfile)) {
        this.profile = normalizeProfileData(localProfile);
        this.profile.userId = identity;
        this._profileLocalUpdatedAt = localUpdatedAt;
        this._profilePendingMigration = null;
        this._profileSyncReady = true;
        this._scheduleProfileSync(0);
      } else if (body.profile) {
        this.profile = normalizeProfileData(body.profile);
        this._profileLocalUpdatedAt = remoteUpdatedAt;
        this._profileLastSyncedClientUpdatedAt = remoteUpdatedAt;
        this._profilePendingMigration = null;
        this._profilePersistAfterRemote(identity);
      } else {
        this.profile = normalizeProfileData(localProfile);
        this.profile.userId = identity;
        this._profileLocalUpdatedAt = localUpdatedAt || Date.now();
        this._profilePendingMigration = null;
        this._profileSyncReady = true;
        this._scheduleProfileSync(0);
      }
      this.renderDeckStats();
      return true;
    } catch (_) {
      this._profileSyncReady = true;
      if (this._profileHasData()) this._scheduleProfileSync();
      return false;
    }
  },

  _profilePersistAfterRemote(identity) {
    this._profileSyncReady = true;
    this._persistLocalProfile(identity, this._profileLocalUpdatedAt);
  },

  async _onAccountIdentityReady() {
    const identity = this._profileIdentity();
    if (!identity) return false;
    const previousIdentity = this._profileSyncIdentity;
    if (previousIdentity && previousIdentity !== identity) {
      if (this._sessionTimer || this._advanceTimer) this.exitSession();
      const previousProfile = this.profile;
      const previousUpdatedAt = this._profileLocalUpdatedAt || (this._profileHasData() ? Date.now() : 0);
      this._profileSyncReady = false;
      this._cancelProfileSync();
      this._persistLocalProfile(previousIdentity, previousUpdatedAt);
      this._profilePendingMigration = previousIdentity.startsWith('dev:') && identity.startsWith('user:')
        && this._profileHasData(previousProfile)
        ? { profile: JSON.parse(JSON.stringify(previousProfile)), updatedAt: previousUpdatedAt }
        : null;
      this.loadProfile(identity);
      if (this._profilePendingMigration && this._profileHasData()
          && this._profileLocalUpdatedAt >= this._profilePendingMigration.updatedAt) {
        this._profilePendingMigration = null;
      }
    } else if (!previousIdentity) {
      this.loadProfile(identity);
    }
    this._profileSyncIdentity = identity;
    return this._pullRemoteProfile(identity);
  },

  /* ——— Topic scores ——— */

  getTopicScore(topic) {
    return this.profile.topicScores[topic]?.raw ?? 0.5;
  },

  getLearningLevel() {
    return learningLevelForProfile(this.profile || {});
  },

  isTopicMastered(topic) {
    const t = this.profile.topicScores[topic];
    if (!t) return false;
    if (t.raw < 0.7) return false;
    if (t.cardsReviewed < 3) return false;
    if ((t.daysSpanned || []).length < 2) return false;
    return true;
  },

  updateTopicScore(topic, correct, weight = 1) {
    const old = this.getTopicScore(topic);
    const delta = (correct ? 1 : 0) - old;
    const raw = Math.max(0, Math.min(1, old + delta * 0.15 * weight));
    const t = this.profile.topicScores[topic] || { raw: 0.5, cardsReviewed: 0, daysSpanned: [] };
    t.raw = raw;
    if (!correct) t.raw = Math.max(0, t.raw - 0.08); // harder penalty for wrong answers
    this.profile.topicScores[topic] = t;
    this.saveProfile();
  },

  _recordTopicReview(topic, cardId, correct) {
    const t = this.profile.topicScores[topic] || { raw: 0.5, cardsReviewed: 0, daysSpanned: [] };
    const today = new Date().toISOString().split('T')[0];
    t.daysSpanned = Array.isArray(t.daysSpanned) ? t.daysSpanned : [];
    if (!t.daysSpanned.includes(today)) t.daysSpanned.push(today);
    // count unique cards within this topic (not total reviews)
    const seen = this.profile._topicCardSeen || {};
    if (!Array.isArray(seen[topic])) seen[topic] = [];
    if (!seen[topic].includes(cardId)) {
      seen[topic].push(cardId);
      t.cardsReviewed = seen[topic].length;
    }
    this.profile._topicCardSeen = seen;
    this.profile.topicScores[topic] = t;
    this.saveProfile();
  },

  /* ——— Card history ——— */

  getCardReview(id) {
    return this.profile.cardHistory[id] || SRS.freshReview();
  },

  saveCardReview(id, review) {
    this.profile.cardHistory[id] = review;
    this.saveProfile();
  },

  /* Record one answered card: its schedule, its topic and the totals. `early`
     marks a right answer in a test before the card was due. That is counted as
     an answer, but moves neither the schedule nor the topic's mastery. */
  _recordCardAnswer(card, correct, { grade, early = false, details = {} }) {
    const review = this.getCardReview(card.id);
    review.timesReviewed++;
    if (correct) review.timesCorrect++;
    review.lastCorrect = correct;
    Object.assign(review, details);
    if (!early) {
      const newState = SRS.nextState(grade, review.stability, review.difficulty);
      review.stability = newState.stability;
      review.difficulty = newState.difficulty;
      review.interval = SRS.nextInterval(grade, review.stability, review.difficulty);
      review.nextReviewAt = Date.now() + review.interval * 86400000;
    }
    review.card = this._cardSnapshot(card);
    if (typeof review._createdAt !== 'number') review._createdAt = Date.now();
    this.saveCardReview(card.id, review);

    // Rank and topic mastery measure system design, so cards the learner wrote
    // stay out of them.
    if (isPlainCard(card)) return review;
    if (!early) {
      this.updateTopicScore(card.topic, correct, 1);
      this._recordTopicReview(card.topic, card.id, correct);
      this._recordTopicAnswer(card.topic, correct);
    }
    this.profile.totalAnswered++;
    if (correct) this.profile.totalCorrect++;
    return review;
  },

  /* Minimal card content snapshot, persisted beside the SRS state so a reviewed
     generated card can be re-served later without re-fetching. Only fields the
     renderer needs; no transient or derived fields. */
  _cardSnapshot(card) {
    if (!card || typeof card !== 'object') return undefined;
    const snapshot = {
      scenario: card.scenario,
      topic: card.topic,
      difficulty: card.difficulty,
      prerequisiteTopics: Array.isArray(card.prerequisiteTopics)
        ? [...card.prerequisiteTopics] : [],
      flows: Array.isArray(card.flows) ? card.flows.map(flow => ({ ...flow })) : [],
      options: (Array.isArray(card.options) ? card.options : []).map(option => ({
        id: option?.id,
        label: option?.label,
        prerequisiteTopics: Array.isArray(option?.prerequisiteTopics)
          ? [...option.prerequisiteTopics] : [],
        flows: Array.isArray(option?.flows) ? option.flows.map(flow => ({ ...flow })) : []
      })),
      correct: card.correct,
      explanation: card.explanation
    };
    if (Array.isArray(card.nodes)) snapshot.nodes = [...card.nodes];
    if (isPlainCard(card)) snapshot.diagram = false;
    return snapshot;
  },

  /* Resolve a reviewed card's content by id: prefer the persisted snapshot,
     else the matching seed card, else null (unresolvable). */
  _resolveCardContent(id) {
    const record = this.profile?.cardHistory?.[id];
    if (record && typeof record === 'object' && record.card && typeof record.card === 'object') {
      const card = normalizeCardPrerequisites({ ...record.card, id });
      if (hasUsableCorrectOptionWiring(card) && !hasDegenerateLinearOptionTopology(card)) {
        return card;
      }
    }
    const seed = this._bundledPracticeCards().find(card => card.id === id);
    if (!seed) return null;
    const normalizedSeed = normalizeCardPrerequisites(seed);
    return hasUsableCorrectOptionWiring(normalizedSeed)
      && !hasDegenerateLinearOptionTopology(normalizedSeed)
      ? normalizedSeed : null;
  },

  /* Cards whose scheduled review has arrived, ordered by predicted-recall
     risk (most likely to be forgotten first), capped at cap. The SRS ledger
     entry is the trigger for re-service — never the seen fingerprint ledger. */
  _dueReviewCards(cap) {
    const limit = Number.isFinite(cap) ? Math.max(0, Math.floor(cap)) : 0;
    const now = Date.now();
    const due = [];
    for (const [id, record] of Object.entries(this.profile?.cardHistory || {})) {
      if (!record || typeof record !== 'object') continue;
      if (typeof record.nextReviewAt !== 'number' || record.nextReviewAt > now) continue;
      const card = this._resolveCardContent(id);
      if (!card) continue;
      due.push({ card, recall: this._predictedRecall(record, now) });
    }
    due.sort((a, b) => a.recall - b.recall);
    return due.slice(0, limit).map(entry => ({ ...entry.card, review: true }));
  },

  /* Approximate the FSRS recall probability R = e^(-t/S) from the stored
     stability and the time elapsed since the last review. */
  _predictedRecall(record, now = Date.now()) {
    const stability = Math.max(0.1, record.stability || 0.1);
    const lastReviewedAt = (record.nextReviewAt || now) - (record.interval || 0) * 86400000;
    const elapsedDays = Math.max(0, (now - lastReviewedAt) / 86400000);
    return Math.exp(-elapsedDays / stability);
  },

  /* Distinct card ids in the studied set: every seed card plus every card the
     user has ever reviewed (generated and seed alike). */
  _studiedCardIds() {
    const ids = new Set(this._bundledPracticeCards().map(card => card.id));
    for (const id of Object.keys(this.profile?.cardHistory || {})) ids.add(id);
    return ids;
  },

  /* Distinct topics in the studied set: seed-card topics plus topics seen in
     reviewed-card snapshots or the topic-review ledger. */
  _studiedTopics() {
    const topics = new Set(this._bundledPracticeCards().filter(card => !isPlainCard(card)).map(card => card.topic));
    for (const record of Object.values(this.profile?.cardHistory || {})) {
      if (record && typeof record === 'object' && record.card && typeof record.card === 'object'
          && !isPlainCard(record.card) && typeof record.card.topic === 'string') {
        topics.add(record.card.topic);
      }
    }
    for (const topic of Object.keys(this.profile?._topicCardSeen || {})) topics.add(topic);
    return topics;
  },

  /* Count of reviewed cards whose scheduled review has arrived. Only
     actually-reviewed cards count; unreviewed seed cards are never "due". */
  _dueReviewCount() {
    const now = Date.now();
    let due = 0;
    for (const record of Object.values(this.profile?.cardHistory || {})) {
      if (record && typeof record === 'object' && typeof record.nextReviewAt === 'number'
          && record.nextReviewAt <= now) {
        due++;
      }
    }
    return due;
  },

  /* ——— Session management ——— */

  async startSession(count = 8) {
    if (!this._canPractice()) return;
    const preparation = this._beginSessionPreparation();
    const startButton = document.getElementById('start-session-btn')
      || document.querySelector('button[onclick="APP.startSession()"]');
    startButton.disabled = true;
    startButton.textContent = 'Preparing session...';
    try {
      const { cards, requested, mixShortfall } = await this._generateSessionCards(count);
      if (!this._preparationIsCurrent(preparation)) return;
      if (cards.length === 0) {
        alert('No cards available! Check back later.');
        return;
      }
      // Ask before starting fewer questions than the requested count.
      if (cards.length < requested && !mixShortfall && !this._confirmShortSession(requested, cards.length)) {
        return;
      }
      this.sessionCards = cards;
      this.sessionIndex = 0;
      this.sessionStart = Date.now();
      this._nextCard = null;
      this._retriedCardIds = new Set();
      this._sessionResults = {};
      this._sessionAttempts = [];
      this._quickReview = false;
      this.profile.totalSessions++;
      this._startTimer();
      this.saveProfile();
      // pre-generate the next card + pre-warm cache for other likely topics
      this.prefetchNext();
      this._warmCache();
      this.showCard();
      this.showScreen('session');
    } finally {
      startButton.disabled = false;
      startButton.textContent = 'Practice 8 questions · allow 5–10 min';
    }
  },

  async startTopicSession(topic) {
    if (!this._canPractice()) return;
    const preparation = this._beginSessionPreparation();
    if (!TOPIC_CATALOG[topic] && !(typeof isCustomConcept === 'function' && isCustomConcept(this._game(), topic))) return;
    const candidates = await Promise.all(
      [1, 2, 3, 4, 5].slice(0, this._freeQuestionsRemaining()).map(difficulty => this.fetchCard(topic, difficulty))
    );
    if (!this._preparationIsCurrent(preparation)) return;
    this.sessionCards = candidates.filter((card, index) =>
      card && !this._isDuplicateScenario(card.scenario, candidates.slice(0, index))
    );
    if (this.sessionCards.length === 0) {
      alert('No cards available for this topic.');
      return;
    }
    this.sessionIndex = 0;
    this.sessionStart = Date.now();
    this._nextCard = null;
    this._retriedCardIds = new Set();
    this._sessionResults = {};
    this._sessionAttempts = [];
    this._quickReview = false;
    this.profile.totalSessions++;
    this._startTimer();
    this.saveProfile();
    this.showCard();
    this.showScreen('session');
  },

  /* Full-catalog session planning: every topic at its mastery-derived target
     difficulty, ranked by adaptive weight with the existing random tie-break.
     Never-studied topics start at the easiest level, so new users ramp from
     lower difficulty up as mastery grows; recent answers steer difficulty
     toward the 60-80% accuracy band. */
  _rankedSessionTopics() {
    const topics = Object.keys(TOPIC_CATALOG || {});
    const earnedLevel = this.getLearningLevel();
    return topics.map(topic => {
      const mastery = this.profile.topicScores[topic]?.raw ?? 0;
      let difficulty = Math.min(5, 1 + Math.round(mastery * 4));
      // Desirable-difficulty pacing: with enough recent answers, difficulty
      // adjusts so accuracy stays in the 60-80% band (below → easier).
      const recent = this._topicRecentAccuracy(topic);
      if (recent !== null) {
        if (recent > 0.8) difficulty = Math.min(5, difficulty + 1);
        else if (recent < 0.6) difficulty = Math.max(1, difficulty - 1);
      }
      // Fresh learners earn harder levels through practice. Direct topic
      // scores from legacy profiles remain usable, while real answered
      // sessions get a clear, global ceiling that makes the ladder meaningful.
      if (Number(this.profile.totalAnswered) > 0) difficulty = Math.min(difficulty, earnedLevel);
      return {
        topic,
        difficulty,
        score: this._difficultyWeight({ topic, difficulty }) + Math.random() * 0.1
      };
    }).sort((a, b) => b.score - a.score);
  },

  /* Deterministic candidate plan: every catalog topic once at its target
     difficulty, then extra unique topic+difficulty pairs for the highest-ranked
     topics until the plan reaches `count`. */
  _buildSessionPlan(count) {
    const requested = Math.min(Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 8, this._freeQuestionsRemaining());
    if (requested === 0) return [];
    const ranked = this._rankedSessionTopics();
    const plan = [];
    const used = new Set();
    const add = (topic, difficulty, role) => {
      const key = topic + ':' + difficulty;
      if (used.has(key)) return;
      used.add(key);
      plan.push(role ? { topic, difficulty, role } : { topic, difficulty });
    };
    const path = this._learningPathGroups(ranked);
    if (path) {
      // Learning path order: introduce a few new concepts whose foundations
      // are understood, continue concepts in progress (then consolidate them
      // one level easier), and only then reach for more new, known, or
      // not-yet-ready concepts to fill the session.
      const ordered = [
        ...path.introduce.map(item => [item, 'new']),
        ...path.learning.map(item => [item, 'learning'])
      ];
      for (const [item, role] of ordered) {
        if (plan.length >= requested) break;
        add(item.topic, item.difficulty, role);
      }
      for (const item of path.learning) {
        for (let difficulty = item.difficulty - 1; difficulty >= 1 && plan.length < requested; difficulty--) {
          add(item.topic, difficulty, 'learning');
        }
      }
      for (const [items, role] of [[path.ready, 'new'], [path.known, 'known'], [path.later, 'stretch']]) {
        for (const item of items) {
          if (plan.length >= requested) break;
          add(item.topic, item.difficulty, role);
        }
      }
    }
    for (const item of ranked) {
      if (plan.length >= requested) break;
      add(item.topic, item.difficulty);
    }
    for (const item of ranked) {
      for (let difficulty = 1; difficulty <= 5; difficulty++) {
        if (plan.length >= requested) break;
        add(item.topic, difficulty);
      }
    }
    return plan;
  },

  /* Deterministic topological ordering of catalog topics (prerequisite topics
     before dependents), so within a difficulty tier sessions serve
     foundational cards first. */
  _topicTopoOrder() {
    let pool = Object.keys(TOPIC_CATALOG || {});
    const placed = new Set();
    const order = [];
    while (pool.length) {
      const ready = pool.filter(topic =>
        (TOPIC_CATALOG[topic]?.prerequisites || []).every(pre => placed.has(pre))
      );
      const batch = ready.length ? ready : pool;
      for (const topic of batch) {
        order.push(topic);
        placed.add(topic);
      }
      pool = pool.filter(topic => !placed.has(topic));
    }
    return order;
  },

  /* ——— Adaptive learning path (js/learning-path.js) ——— */

  _learningPathAvailable() {
    return typeof classifyLearningPath === 'function' && typeof TOPIC_CATALOG !== 'undefined';
  },

  /* Every catalog concept's path state: known, learning, ready or later. */
  _learningPath() {
    if (!this._learningPathAvailable()) return null;
    const scores = this.profile?.topicScores || {};
    return classifyLearningPath(
      Object.keys(TOPIC_CATALOG),
      topic => TOPIC_CATALOG[topic]?.prerequisites || [],
      topic => (Object.prototype.hasOwnProperty.call(scores, topic) ? scores[topic] : undefined)
    );
  },

  _topicTopoRankFn() {
    const rank = new Map(this._topicTopoOrder().map((topic, index) => [topic, index]));
    return topic => rank.get(topic) ?? rank.size;
  },

  /* A learner is struggling when a concept in progress has recent accuracy
     under the path's threshold; the path then introduces fewer new concepts. */
  _isStrugglingOnPath(classification) {
    return Object.entries(classification).some(([topic, entry]) => {
      if (entry.state !== 'learning') return false;
      const recent = this._topicRecentAccuracy(topic);
      return recent !== null && recent < LEARNING_PATH.STRUGGLING_ACCURACY;
    });
  },

  _learningPathGroups(ranked) {
    const classification = this._learningPath();
    if (!classification) return null;
    const quota = newConceptQuota(this._isStrugglingOnPath(classification));
    return groupByLearningPath(ranked, classification, this._topicTopoRankFn(), quota);
  },

  /* Path order for existing cards (free plan): new concepts within the
     quota, concepts in progress, other ready concepts, known concepts, then
     concepts whose foundations are missing; lowest mastery first within a
     group, and at most two cards per concept before any concept repeats. */
  _orderPoolByLearningPath(pool) {
    const byScore = (a, b) => this.getTopicScore(a.topic) - this.getTopicScore(b.topic);
    const classification = this._learningPath();
    if (!classification) return pool.slice().sort(byScore);
    const topics = [...new Set(pool.map(card => card.topic))].map(topic => ({ topic }));
    const quota = newConceptQuota(this._isStrugglingOnPath(classification));
    const groups = groupByLearningPath(topics, classification, this._topicTopoRankFn(), quota);
    const order = [...groups.introduce, ...groups.learning, ...groups.ready, ...groups.known, ...groups.later]
      .map(item => item.topic);
    const roles = new Map([
      ...groups.introduce.map(item => [item.topic, 'new']),
      ...groups.ready.map(item => [item.topic, 'new'])
    ]);
    const rank = new Map(order.map((topic, index) => [topic, index]));
    const sorted = pool.slice().sort((a, b) =>
      (rank.get(a.topic) ?? order.length) - (rank.get(b.topic) ?? order.length) || byScore(a, b));
    // Cards whose concepts are within reach come first; cards that would
    // introduce several unmet concepts at once only fill a session that
    // cannot be completed otherwise, fewest unmet concepts first.
    const isMet = this._conceptMetPredicate();
    const gaps = new Map(sorted.map(card => [card, this._cardConceptGaps(card, isMet).length]));
    const reachable = sorted.filter(card => isCardWithinReach(gaps.get(card)));
    const advanced = sorted.filter(card => !isCardWithinReach(gaps.get(card)))
      .sort((a, b) => (rank.get(a.topic) ?? order.length) - (rank.get(b.topic) ?? order.length)
        || gaps.get(a) - gaps.get(b));
    const spread = cards => {
      const first = [];
      const rest = [];
      const perTopic = {};
      for (const card of cards) {
        perTopic[card.topic] = (perTopic[card.topic] || 0) + 1;
        const tagged = roles.has(card.topic) ? { ...card, pathRole: roles.get(card.topic) } : card;
        (perTopic[card.topic] <= 2 ? first : rest).push(tagged);
      }
      return [...first, ...rest];
    };
    return [...spread(reachable), ...spread(advanced)];
  },

  /* One card from a known concept that is not yet due, the one the learner
     is most likely to have started forgetting. */
  _refresherCard(session = []) {
    const classification = this._learningPath();
    if (!classification) return null;
    const now = Date.now();
    const inSession = new Set(session.map(card => card.id));
    const candidates = [];
    for (const [id, record] of Object.entries(this.profile?.cardHistory || {})) {
      if (!record || typeof record !== 'object' || inSession.has(id)) continue;
      const card = this._resolveCardContent(id);
      if (!card || classification[card.topic]?.state !== 'known') continue;
      candidates.push({ card, recall: this._predictedRecall(record, now) });
    }
    candidates.sort((a, b) => a.recall - b.recall);
    const pick = candidates.find(entry => !this._isDuplicateScenario(entry.card.scenario, session));
    return pick ? { ...pick.card, review: true, refresher: true } : null;
  },

  /* Concepts the learner has met: catalog concepts they understand (path
     rule), concepts whose explanation or concept page they have read, and
     every concept behind a card they have already answered (the explanation
     introduced it). Returns a predicate for cardConceptGaps. */
  _conceptMetPredicate() {
    const scores = this.profile?.topicScores || {};
    const met = new Set();
    const game = this.profile?.game;
    if (game && Array.isArray(game.readTopics)) game.readTopics.forEach(topic => met.add(topic));
    for (const [id, record] of Object.entries(this.profile?.cardHistory || {})) {
      if (!record || typeof record !== 'object' || !(record.timesReviewed > 0)) continue;
      const card = record.card && typeof record.card === 'object' ? record.card : this._resolveCardContent(id);
      if (!card) continue;
      if (typeof card.topic === 'string') met.add(card.topic);
      const concepts = normalizeCardPrerequisites({ ...card }).prerequisiteTopics || [];
      concepts.forEach(concept => met.add(concept));
    }
    const catalog = typeof TOPIC_CATALOG === 'undefined' ? {} : TOPIC_CATALOG;
    return concept => {
      if (Object.prototype.hasOwnProperty.call(catalog, concept)
          && isPrerequisiteUnderstood(scores[concept])) return true;
      return met.has(concept);
    };
  },

  /* Unmet concepts behind a card, or [] when the path module is absent. */
  _cardConceptGaps(card, isMet = this._conceptMetPredicate()) {
    if (!this._learningPathAvailable() || typeof cardConceptGaps !== 'function') return [];
    return cardConceptGaps(normalizeCardPrerequisites({ ...card }), isMet);
  },

  _knownTopicCount() {
    const classification = this._learningPath();
    if (!classification) return 0;
    return Object.values(classification).filter(entry => entry.state === 'known').length;
  },

  _bundledPracticeCards() {
    return [...SEED_CARDS, ...(typeof FREE_CARDS === 'undefined' ? [] : FREE_CARDS)];
  },

  _existingPracticeCards() {
    const snapshots = Object.entries(this.profile?.cardHistory || {})
      .map(([id, review]) => review?.card ? { ...review.card, id } : null).filter(Boolean);
    return [
      ...this._bundledPracticeCards(),
      ...this._loadCachedKeys(), ...snapshots
    ].filter(card => !isPlainCard(card)).map(card => normalizeCardPrerequisites(card)).filter(card =>
      hasUsableCorrectOptionWiring(card) && !hasDegenerateLinearOptionTopology(card));
  },

  async _generateSessionCards(count) {
    const requested = Math.min(Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 8, this._freeQuestionsRemaining());
    if (requested === 0) return { cards: [], requested: 0, mixShortfall: false };
    const session = [];
    // Due reviews are served first, resolved from their stored content directly
    // (bypassing the seen-fingerprint ledger). Within a single session, cards
    // must still be fingerprint-distinct.
    // Due reviews may fill at most half the session (learning path rule), so a
    // review backlog never stops new concepts; overflow stays due.
    const reviewCap = this._learningPathAvailable() ? reviewSlotCap(requested) : requested;
    for (const card of this._dueReviewCards(requested)) {
      if (session.length >= reviewCap) break;
      if (this._isDuplicateScenario(card.scenario, session)) continue;
      session.push(card);
    }
    // With nothing due, a full session still revisits one known concept.
    if (this._learningPathAvailable() && wantsRefresher(requested, session.length, this._knownTopicCount())) {
      const refresher = this._refresherCard(session);
      if (refresher) session.push(refresher);
    }
    const dueCount = session.length;
    // Preserve due reviews first, then fill every remaining requested slot.
    const freshBudget = Math.max(0, requested - dueCount);
    const mixShortfall = false;
    if (currentPlan !== 'pro') {
      const pool = this._orderPoolByLearningPath(this._existingPracticeCards());
      for (const card of pool) {
        if (session.length >= requested) break;
        if (!this._isDuplicateScenario(card.scenario, session)) session.push(card);
      }
    } else {
      const plan = this._buildSessionPlan(freshBudget);
      // Generate one card at a time, in up to 3 refill rounds, so an
      // unavailable generator cannot loop forever (bounded at freshBudget*3
      // fetches) but every slot still gets retries with the accumulated
      // session exclusions. Never fires concurrent generation requests.
      const maxRounds = 3;
      const maxFetches = Math.max(1, freshBudget * 3);
      let fetches = 0;
      // Cards that would introduce several unmet concepts at once are held
      // back and only used if the session cannot be filled otherwise.
      const isMet = this._conceptMetPredicate();
      const advanced = [];
      for (let round = 0; round < maxRounds && session.length < dueCount + freshBudget && fetches < maxFetches; round++) {
        for (const item of plan) {
          if (session.length >= dueCount + freshBudget || fetches >= maxFetches) break;
          fetches++;
          let card = null;
          try {
            card = await this.fetchCard(item.topic, item.difficulty, session);
          } catch (error) {
            card = null;
          }
          if (!card) continue;
          if (this._isDuplicateScenario(card.scenario, session)) continue;
          if (card.topic !== item.topic) continue;
          const tagged = item.role === 'new' ? { ...card, pathRole: 'new' } : card;
          const gapCount = this._cardConceptGaps(card, isMet).length;
          if (this._learningPathAvailable() && !isCardWithinReach(gapCount)) {
            if (!advanced.some(entry => entry.card.id === card.id)) advanced.push({ card: tagged, gapCount });
            continue;
          }
          session.push(tagged);
        }
      }
      advanced.sort((a, b) => a.gapCount - b.gapCount);
      for (const { card } of advanced) {
        if (session.length >= dueCount + freshBudget) break;
        if (!this._isDuplicateScenario(card.scenario, session)) session.push(card);
      }
    }
    // Progressive difficulty ramp with prerequisite-first ordering: fresh
    // cards play easy → hard, and within a difficulty tier foundational topics
    // come before the topics that build on them. Due reviews (already-learned
    // cards) keep their first position; the adaptive plan order remains the
    // stable tie-break within each difficulty.
    const topo = this._topicTopoOrder();
    const topoRank = new Map(topo.map((topic, index) => [topic, index]));
    const fresh = session.slice(dueCount).sort((a, b) =>
      a.difficulty - b.difficulty ||
      (topoRank.get(a.topic) ?? 0) - (topoRank.get(b.topic) ?? 0)
    );
    return { cards: [...session.slice(0, dueCount), ...fresh], requested, mixShortfall };
  },

  /* Surface a real shortfall instead of silently starting an underfilled
     session; the user chooses to proceed smaller or cancel. */
  _confirmShortSession(requested, available) {
    const message = `Fresh card generation is currently unavailable, so this session can only reach ${available} of ${requested} requested cards. Start the ${available}-card session or cancel?`;
    return window.confirm(message);
  },

  _yesterday() {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().split('T')[0];
  },

  /* Desirable difficulty: weight cards by (1 - mastery) × challenge score */
  _difficultyWeight(card) {
    const mastery = this.getTopicScore(card.topic);
    const challenge = card.difficulty / 5;
    // adaptive difficulty: lower mastery → higher weight, but also prefer harder cards for strong topics
    return (1 - mastery) * (0.3 + challenge * 0.7);
  },

  /* Rolling recent-answer window per topic (last 10 answers, newest last),
     used to pace difficulty toward the 60-80% accuracy band. */
  _recordTopicAnswer(topic, correct) {
    if (!topic) return;
    const windows = this.profile.topicAccuracy || (this.profile.topicAccuracy = {});
    const list = windows[topic] || (windows[topic] = []);
    list.push({ correct: !!correct, ts: Date.now() });
    if (list.length > 10) list.splice(0, list.length - 10);
    this.saveProfile();
  },

  /* Recent accuracy for a topic, or null when there is not enough data yet. */
  _topicRecentAccuracy(topic) {
    const list = this.profile?.topicAccuracy?.[topic] || [];
    if (list.length < 3) return null;
    return list.filter(entry => entry.correct).length / list.length;
  },

  /* Revisit a mistake in an existing future slot, without extending the
     promised session length. Final-slot mistakes remain in the summary. */
  _maybeScheduleRetry(card) {
    // Boss runs have a fixed set of cards; a miss costs a heart instead.
    if (this._boss) return;
    const slot = this.sessionCards?.findLastIndex((candidate, index) => index > this.sessionIndex && !candidate.review && !candidate.retry);
    if (card?.id && slot > this.sessionIndex && !this._retriedCardIds.has(card.id)) {
      this._retriedCardIds.add(card.id);
      this.sessionCards[slot] = { ...card, review: true, retry: true };
    }
  },

  /* Cache warming: pre-generate cards for likely next topics in background */
  async _warmCache() {
    if (currentPlan !== 'pro') return;
    const scored = this._rankedSessionTopics();
    // pre-warm the top 3 likely topics
    for (const s of scored.slice(0, 3)) {
      const key = this._cacheKey(s.topic, 3);
      if (!localStorage.getItem('sdf_gen_' + key)) {
        this.fetchCard(s.topic, 3, this.sessionCards).catch(() => {});
      }
    }
  },

  /* Counter suffix telling the learner why this card is in the session. */
  _sessionCardTag(card) {
    if (card.retry) return ' · retry';
    if (card.refresher) return ' · refresher';
    if (card.review) return ' · review';
    if (card.pathRole === 'new') return ' · new concept';
    return '';
  },

  showCard() {
    if (!this._canPractice()) { this.endSession(); return; }
    if (this._advanceTimer) {
      clearTimeout(this._advanceTimer);
      this._advanceTimer = null;
    }
    if (this.sessionIndex >= this.sessionCards.length) {
      this.endSession();
      return;
    }
    this._cardStartTime = Date.now();
    this._cardResponseTime = null;
    this.currentCard = this.sessionCards[this.sessionIndex];
    const card = this.currentCard;
    this._recordDisplayedScenario(card);
    this._confidenceSubmitted = false;
    this._selectedId = null;
    this._struckOptions = [];
    this._assisted = false;

    document.getElementById('card-counter').textContent =
      `${this.sessionIndex + 1} / ${this.sessionCards.length}${this._sessionCardTag(card)}`;

    document.getElementById('card-topic').textContent =
      TOPIC_CATALOG[card.topic]?.label || card.topic;

    // A card the learner wrote has no architecture, requirements or level.
    const plain = isPlainCard(card);
    document.getElementById('screen-session')?.classList[plain ? 'add' : 'remove']('is-plain-card');

    const difficulty = difficultyFromScenario(card.scenario);
    const diffStars = '★'.repeat(difficulty) + '☆'.repeat(5 - difficulty);
    document.getElementById('card-difficulty').textContent = diffStars;
    const challengeEl = document.getElementById('challenge-stage');
    if (challengeEl) {
      const stage = LEARNING_LEVELS[difficulty - 1] || LEARNING_LEVELS[0];
      challengeEl.textContent = `Level ${stage.level} · ${stage.label}`;
      challengeEl.title = stage.description;
    }
    const requirementInfo = countScenarioRequirements(card.scenario);
    const requirementsEl = document.getElementById('card-requirements');
    if (requirementsEl) {
      requirementsEl.textContent = requirementInfo.count > 0
        ? `${requirementInfo.count} requirement${requirementInfo.count === 1 ? '' : 's'}: ${requirementInfo.requirements.map(item => item.value).join(' · ')}`
        : '';
    }

    document.getElementById('scenario').textContent = card.scenario;
    const prerequisites = normalizeCardPrerequisites(card).prerequisiteTopics;
    const prerequisiteEl = document.getElementById('card-prerequisites');
    const newToYou = new Set(card.review ? [] : this._cardConceptGaps(card));
    const knownFirst = prerequisites.filter(topic => !newToYou.has(topic));
    const prerequisiteParts = [];
    if (knownFirst.length) prerequisiteParts.push(`Know first: ${knownFirst.map(topic => this._wikiLink(topic)).join(', ')}`);
    if (newToYou.size) prerequisiteParts.push(`<span class="card-new-concepts">New to you: ${[...newToYou].map(topic => this._wikiLink(topic)).join(', ')}</span>`);
    prerequisiteEl.innerHTML = prerequisiteParts.length ? prerequisiteParts.join(' · ') : (plain ? '' : 'Foundational topic');

    // Retrieval practice: keep the design hidden until the learner commits to
    // an option. The answer action reveals every option wiring together.
    document.getElementById('diagram-container').innerHTML = '<p class="diagram-placeholder">📐 Choose an option to reveal the diagram</p>';

    // render options
    const optionsEl = document.getElementById('options');
    optionsEl.innerHTML = '';
    this._displayedOptions = shuffledOptions(card.options, this._optionRng);
    this._optionButtons = [];
    this._displayedOptions.forEach((opt, idx) => {
      const btn = document.createElement('button');
      this._optionButtons.push(btn);
      btn.className = 'option-btn';
      const keyNum = idx + 1;
      const optionPrerequisites = opt.prerequisiteTopics
        .map(topic => this._wikiLink(topic))
        .join(', ');
      btn.innerHTML = `<span class="option-letter">${opt.id}<span class="option-key">[${keyNum}]</span></span><span class="option-content"><span class="option-text">${escHtml(opt.label)}</span><span class="option-prerequisites">${optionPrerequisites ? `Know first: ${optionPrerequisites}` : plain ? '' : 'No additional prerequisites'}</span></span>`;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-label', `Option ${opt.id}: ${opt.label}`);
      btn.onclick = () => this.answer(opt.id);
      optionsEl.appendChild(btn);
    });

    // update bookmark button
    const bm = document.getElementById('bookmark-btn');
    if (bm) bm.textContent = this.isBookmarked(card.id) ? '★' : '☆';

    this._saveSessionState();
    document.getElementById('feedback').classList.add('hidden');
    document.getElementById('post-answer-actions').classList.add('hidden');
    const confidenceButtons = document.getElementById('confidence-buttons');
    confidenceButtons.classList.add('hidden');
    confidenceButtons.querySelectorAll('button').forEach(button => {
      button.disabled = false;
    });
    document.getElementById('next-btn').classList.add('hidden');
    document.getElementById('regenerate-btn').classList[currentPlan === 'pro' && !plain ? 'remove' : 'add']('hidden');
    document.getElementById('quality-rating').classList.add('hidden');
    this._renderSessionPips();
    this._renderComboMeter();
    this._renderStrikeButton();
    this._fx('bump', document.getElementById('scenario'), 'fx-card-in', 500);
  },

  answer(selectedId) {
    this.closeWikiModal();
    const card = this.currentCard;
    if (this._selectedId != null || !card || !card.options.some(option => option.id === selectedId)) return;
    this._cardResponseTime = Math.max(0, Date.now() - (this._cardStartTime ?? Date.now()));
    this._selectedId = selectedId;
    this._cardCorrect = selectedId === card.correct;

    // disable options and show correct/incorrect highlighting
    document.querySelectorAll('.option-btn').forEach(b => b.disabled = true);
    document.querySelectorAll('.option-btn').forEach((btn, i) => {
      const opt = this._displayedOptions[i];
      if (opt.id === card.correct) btn.classList.add('correct');
      else if (opt.id === selectedId && !this._cardCorrect) btn.classList.add('incorrect');
    });

    // Reveal the complete candidate wiring immediately after the choice. This
    // is intentionally before confidence submission so the diagram explains
    // the result while the decision is still fresh.
    if (!isPlainCard(card)) Render.diagram(card, 'diagram-container', { reveal: true, compare: true });
    this._renderStrikeButton();
    const chosenButton = (this._optionButtons || [])[this._displayedOptions.findIndex(opt => opt.id === selectedId)];
    const correctButton = (this._optionButtons || [])[this._displayedOptions.findIndex(opt => opt.id === card.correct)];
    if (this._cardCorrect) {
      this._fx('bump', correctButton, 'fx-pop');
      this._fx('haptic', 15);
    } else {
      this._fx('bump', chosenButton, 'fx-shake');
      this._fx('bump', correctButton, 'fx-reveal', 900);
      this._fx('haptic', [30, 40, 30]);
    }

    // show feedback with correct answer, then let user rate confidence
    const feedbackEl = document.getElementById('feedback');
    const isCorrect = this._cardCorrect;
    feedbackEl.className = isCorrect ? 'feedback correct' : 'feedback incorrect';
    feedbackEl.innerHTML = `<strong>${isCorrect ? '✓ Correct!' : '✗ The answer was ' + escHtml(card.correct)}</strong><br><br>${escHtml(card.explanation)}`;
    if (!isCorrect) {
      feedbackEl.innerHTML += `<br><br><em>The correct answer was <strong>${escHtml(card.correct)}</strong>.</em>`;
    }

    // show confidence buttons (hidden until user taps one)
    const actionsEl = document.getElementById('post-answer-actions');
    actionsEl.classList.remove('hidden');
    document.getElementById('confidence-buttons').classList.remove('hidden');
    document.getElementById('next-btn').classList.add('hidden'); // wait for confidence
    document.getElementById('regenerate-btn').classList.add('hidden');
    document.getElementById('quality-rating').classList.add('hidden');
    actionsEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },

  /* Count one answer toward today's allowance and the day streak. */
  _recordStudyDay() {
    const today = new Date().toISOString().split('T')[0];
    this.profile.dailyAnswers = this.profile.dailyAnswers || {};
    this.profile.dailyAnswers[today] = (Number(this.profile.dailyAnswers[today]) || 0) + 1;
    const freeUsage = document.getElementById('free-question-usage');
    if (freeUsage) freeUsage.textContent = this._freeQuestionsUsed();
    if (this.profile.streaks.lastDate === today) {
      // already counted today
    } else if (this.profile.streaks.lastDate === this._yesterday()) {
      this.profile.streaks.current++;
      this.profile.streaks.lastDate = today;
    } else {
      this.profile.streaks.current = 1;
      this.profile.streaks.lastDate = today;
    }
    this.profile.streaks.best = Math.max(this.profile.streaks.best, this.profile.streaks.current);
    localStorage.setItem('sdf_last_study_date', today);
  },

  rateConfidence(confidence) {
    if (!this._canPractice()) { this.exitSession(); return; }
    if (this._confidenceSubmitted || !Number.isInteger(confidence) || confidence < 1 || confidence > 4) {
      return;
    }
    this._confidenceSubmitted = true;
    const card = this.currentCard;
    const correct = this._cardCorrect;
    const responseTime = this._cardResponseTime ?? Math.max(0, Date.now() - (this._cardStartTime ?? Date.now()));

    // Respond to the tap before storage or rendering work can fail.
    const confidenceButtons = document.getElementById('confidence-buttons');
    confidenceButtons.querySelectorAll('button').forEach(button => {
      button.disabled = true;
    });
    confidenceButtons.classList.add('hidden');
    const nextButton = document.getElementById('next-btn');
    nextButton.textContent = 'Next question...';
    nextButton.disabled = true;
    nextButton.classList.remove('hidden');
    this._advanceTimer = setTimeout(() => this.nextCard(), 3000);

    try {
    // update SRS with confidence-based grading
    const review = this._recordCardAnswer(card, correct, {
      grade: correct ? SRS.gradeCard(confidence) : 0,
      details: {
        lastConfidence: confidence,
        confidenceSum: (this.getCardReview(card.id).confidenceSum || 0) + (correct ? confidence : 0),
        lastResponseTime: responseTime
      }
    });

    // track per-card outcomes for this session (mistake review + retries)
    this._sessionResults = this._sessionResults || {};
    this._sessionResults[card.id] = correct;
    this._sessionAttempts = this._sessionAttempts || [];
    this._sessionAttempts.push({ card, correct, confidence });
    if (!correct) this._maybeScheduleRetry(card);

    this._saveSessionState();
    this._recordStudyDay();
    // show consecutive correct streak
    // The combo meter shows the streak; this badge shows the XP just earned.
    const streakEl = document.getElementById('consecutive-correct');
    if (streakEl) streakEl.textContent = '';

    // track consecutive correct for achievements
    const comboBefore = this._consecutiveCorrect || 0;
    if (correct) {
      this._consecutiveCorrect = (this._consecutiveCorrect || 0) + 1;
    } else {
      this._consecutiveCorrect = 0;
    }
    this._sessionBestCombo = Math.max(this._sessionBestCombo || 0, this._consecutiveCorrect);
    const xpGained = this._gameRecordAnswer(card, correct, review.timesReviewed);
    this._gameAfterAnswer(card, correct);
    if (streakEl && xpGained) streakEl.textContent = `+${xpGained} XP`;
    this._gameAnswerFx(correct, xpGained, comboBefore);
    this._checkAchievements();
    this.saveProfile();
    } catch (error) {
      console.error('Unable to persist confidence feedback', error);
    }

    this.renderDeckStats();
    this.prefetchNext();
  },

  async regenerateCard() {
    if (currentPlan !== 'pro') { this.showProNotice('cards'); return; }
    if (this._regenerating || this._selectedId != null || !this.currentCard) return;
    this._regenerating = true;
    const button = document.getElementById('regenerate-btn');
    const snapshotCard = this.currentCard;
    const snapshotIndex = this.sessionIndex;
    const snapshotCards = this.sessionCards;
    const snapshotView = this._viewVersion;
    const isCurrent = () => this.sessionCards === snapshotCards
      && this.currentCard === snapshotCard && this.sessionIndex === snapshotIndex
      && this._viewVersion === snapshotView && this._selectedId == null;
    if (button) {
      button.disabled = true;
      button.textContent = '⏳ Generating...';
    }
    let newCard = null;
    try {
      const avoidList = this.sessionCards.filter(c => c && c.id !== snapshotCard?.id);
      newCard = await this.fetchCard(snapshotCard.topic, snapshotCard.difficulty,
        [snapshotCard, ...avoidList], { force: true });
      if (!newCard) throw new Error('fresh generation returned no card');
    } catch (error) {
      if (isCurrent()) this._announceRegenerate('Fresh generation is unavailable right now — please try again.', true);
      return;
    } finally {
      this._regenerating = false;
      if (button) {
        button.disabled = false;
        button.textContent = '🔄 Regenerate';
      }
    }
    if (!isCurrent()) return;
    if (this.sessionIndex < this.sessionCards.length) this.sessionCards[this.sessionIndex] = newCard;
    this.currentCard = newCard;
    this.showCard();
    this._regenerated = true;
    this._announceRegenerate('');
  },

  _announceRegenerate(message, isError = false) {
    try {
      let el = document.getElementById('regenerate-status');
      if (!el) {
        el = document.createElement('span');
        el.id = 'regenerate-status';
        el.setAttribute('role', 'status');
        const button = document.getElementById('regenerate-btn');
        if (button && button.parentNode) {
          button.parentNode.insertBefore(el, button.nextSibling);
        } else if (document.body) {
          document.body.appendChild(el);
        }
      }
      el.textContent = message;
      el.style.color = isError ? '#e53935' : '';
    } catch (_) {
      // announcement is best-effort; never break regeneration over DOM issues
    }
  },

  _setupKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.getElementById('feedback-modal')?.classList.contains('hidden') === false) {
        this.closeFeedbackModal();
        return;
      }
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const key = e.key;
      // 1-4 for option selection
      const sessionVisible = !document.getElementById('screen-session').classList.contains('hidden');
      if (sessionVisible && ['1','2','3','4'].includes(key)) {
        const btns = document.querySelectorAll('.option-btn');
        const idx = parseInt(key) - 1;
        if (btns[idx] && !btns[idx].disabled) btns[idx].click();
      }
      // N for next card
      if (key.toLowerCase() === 'n' && !document.getElementById('next-btn').classList.contains('hidden')) {
        this.nextCard();
      }
      // R for regenerate
      if (key.toLowerCase() === 'r' && !document.getElementById('regenerate-btn').classList.contains('hidden')) {
        this.regenerateCard();
      }
    });
  },

  rateCard(quality) {
    // quality: 'good' or 'bad' — adjusts topic score accordingly
    const card = this.currentCard;
    if (quality === 'good') {
      this.updateTopicScore(card.topic, true, 0.3);
    } else {
      this.updateTopicScore(card.topic, false, 0.3);
    }
    document.getElementById('quality-rating').querySelectorAll('button').forEach(b => b.disabled = true);
  },

  nextCard() {
    if (this._advanceTimer) {
      clearTimeout(this._advanceTimer);
      this._advanceTimer = null;
    }
    const nextButton = document.getElementById('next-btn');
    nextButton.disabled = false;
    nextButton.innerHTML = 'Next Card <span class="keyboard-hint">[N]</span> →';
    this.sessionIndex++;
    this._cardStartTime = Date.now();

    // try to use the prefetched card for next session slot, unless that slot is
    // a due review or retry (their SRS ledger entry / failure is what triggers
    // their re-service)
    if (this._nextCard) {
      const nextIdx = this.sessionIndex;
      if ((this._nextCardSlot == null || this._nextCardSlot === nextIdx) && nextIdx < this.sessionCards.length && !this.sessionCards[nextIdx]?.review && !this.sessionCards[nextIdx]?.retry) {
        this.sessionCards[nextIdx] = this._nextCard;
      }
      this._nextCard = null;
    }

    // Prefetch only while another planned question remains.
    if (this.sessionIndex < this.sessionCards.length - 1) this.prefetchNext();

    this.showCard();
  },

  exitSession() {
    this._sessionPreparation = null;
    this._boss = null;
    this._saveSessionState();
    this._invalidatePrefetch();
    if (this._advanceTimer) {
      clearTimeout(this._advanceTimer);
      this._advanceTimer = null;
    }
    this._quickReview = false;
    this._stopTimer();
    this.renderDeckStats();
    this.showScreen('welcome');
  },

  _sessionStats() {
    const attempts = this._sessionAttempts || [];
    const answered = attempts.length;
    const correct = attempts.filter(attempt => attempt.correct).length;
    return { attempts, answered, correct, percent: answered ? Math.round(100 * correct / answered) : 0 };
  },

  endSession() {
    this._sessionPreparation = null;
    this._invalidatePrefetch();
    if (this._advanceTimer) clearTimeout(this._advanceTimer);
    this._advanceTimer = null;
    this._stopTimer();
    localStorage.removeItem(this._resumeStorageKey(this._sessionOwner || undefined));
    this._quickReview = false;
    this.showScreen('session-end');
    const stats = this._sessionStats();
    if (stats.answered > 0) this._gameQuest('session');
    const bossHtml = this._bossSessionEndHtml();
    // The game results lead, then the card-by-card review. Both are written in
    // one pass so the review cannot overwrite the boss finale button.
    const summaryHtml = `${bossHtml}${this._sessionGameSummaryHtml()}
      <p>Cards reviewed: <strong>${stats.answered}</strong></p>
      <p>Topics covered: <strong>${new Set(stats.attempts.map(attempt => attempt.card.topic)).size}</strong></p>
      <p>Current streak: <strong>${this.profile.streaks.current} day${this.profile.streaks.current === 1 ? '' : 's'}</strong> (best: ${this.profile.streaks.best})</p>
    `;
    this.showSessionReview(summaryHtml);
    this._stopTimer();
    this._saveSession(stats.answered, stats.correct, stats.attempts.map(attempt => attempt.card));
    this._sessionResultsFx(stats);
    this._sessionXp = 0;
    this._sessionBestCombo = 0;
    this.saveProfile();
    this.renderDeckStats();
  },

  /* ——— Statistics Dashboard ——— */

  showStats() {
    this.renderStudyCalendar();
    this.renderMasteryChart();
    this.renderLearnStats?.();
    // Someone learning only other subjects has nothing to read here.
    document.getElementById('system-design-stats')?.classList[this._practicesSystemDesign() ? 'remove' : 'add']('hidden');
    const total = this._studiedCardIds().size;
    const mastered = Object.keys(this.profile.topicScores).filter(t => this.isTopicMastered(t)).length;
    const totalTopics = this._studiedTopics().size;
    const statsEl = document.getElementById('stats-global');
    if (statsEl) {
      statsEl.innerHTML = `
        <strong>System design practice</strong><br>
        Cards: ${total} in your deck, ${this.profile.totalAnswered} answered, ${Math.round(100 * this.profile.totalCorrect / Math.max(1, this.profile.totalAnswered))}% correct<br>
        Topics: ${mastered} / ${totalTopics} mastered (${Math.round(100 * mastered / totalTopics)}%)<br>
        Sessions: ${this.profile.totalSessions}<br>
        Best streak: ${this.profile.streaks.best} days
      `;
    }
    this.showScreen('stats');
    // The current week is at the right end and may be out of view.
    const calendar = document.getElementById('study-calendar');
    if (calendar) calendar.scrollLeft = calendar.scrollWidth;
    this.drawRadarChart();
  },

  renderStudyCalendar() {
    const el = document.getElementById('study-calendar');
    if (!el) return;
    if (typeof el.replaceChildren === 'function') el.replaceChildren();
    else el.innerHTML = '';
    const today = new Date();
    const dayMs = 86400000;
    // Count completed answers by UTC day, including repeated reviews.
    const reviewsByDay = this.profile.dailyAnswers || {};

    const makeElement = (className, text = '') => {
      const node = document.createElement('span');
      node.className = className;
      node.textContent = text;
      return node;
    };
    const weekCount = 53;
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (6 - today.getDay()));
    const start = new Date(end.getTime() - (weekCount * 7 - 1) * dayMs);
    const shell = document.createElement('div');
    shell.className = 'study-calendar-shell';

    const weekdays = document.createElement('div');
    weekdays.className = 'study-calendar-weekdays';
    // The first row holds the month names, the second is Sunday.
    ['', '', 'Mon', '', 'Wed', '', 'Fri', ''].forEach(label => weekdays.appendChild(makeElement('', label)));
    shell.appendChild(weekdays);

    const main = document.createElement('div');
    main.className = 'study-calendar-main';
    const months = document.createElement('div');
    months.className = 'study-calendar-months';
    const days = document.createElement('div');
    days.className = 'study-calendar-days';
    days.setAttribute('role', 'grid');

    for (let week = 0; week < weekCount; week++) {
      const weekStart = new Date(start.getTime() + week * 7 * dayMs);
      const previousWeekStart = new Date(start.getTime() + (week - 1) * 7 * dayMs);
      const monthLabel = weekStart.toLocaleDateString(undefined, { month: 'short' });
      const month = makeElement('', week === 0 || weekStart.getMonth() !== previousWeekStart.getMonth() ? monthLabel : '');
      month.style.gridColumn = String(week + 1);
      months.appendChild(month);

      for (let day = 0; day < 7; day++) {
        const date = new Date(weekStart.getTime() + day * dayMs);
        const key = date.toISOString().split('T')[0];
        const reviewsOnDay = reviewsByDay[key] || 0;
        const level = date > today ? 'is-future' : reviewsOnDay === 0 ? 'level-0' : reviewsOnDay === 1 ? 'level-1' : reviewsOnDay <= 2 ? 'level-2' : reviewsOnDay <= 4 ? 'level-3' : 'level-4';
        const cell = makeElement(`study-calendar-cell ${level}`);
        cell.title = `${key}: ${reviewsOnDay} review${reviewsOnDay === 1 ? '' : 's'}`;
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-label', cell.title);
        days.appendChild(cell);
      }
    }

    main.appendChild(months);
    main.appendChild(days);
    shell.appendChild(main);
    el.appendChild(shell);
  },

  /* One bar per system design topic. Scheduling starts every topic at a neutral
     50%, which must not be shown as if the learner had earned it. */
  _topicRowsHtml(topics) {
    return topics.map(topic => {
      const practiced = Boolean(this.profile.topicScores[topic]);
      const pct = practiced ? Math.round(this.getTopicScore(topic) * 100) : 0;
      const mastered = this.isTopicMastered(topic);
      return `<div class="topic-row"><span>${escHtml(formatPrerequisiteLabel(topic))}</span><div class="topic-bar"><div class="topic-fill${mastered ? ' mastered-fill' : ''}" style="width:${pct}%"></div></div><span class="topic-pct">${practiced ? `${pct}%${mastered ? ' ✓' : ''}` : 'New'}</span></div>`;
    }).join('');
  },

  renderMasteryChart() {
    const el = document.getElementById('mastery-chart');
    if (!el) return;
    const topics = [...this._studiedTopics()];
    el.innerHTML = this._topicRowsHtml(topics);

    // topic coverage heatmap over the studied set (seed + reviewed cards)
    const heatEl = document.getElementById('coverage-heatmap');
    if (!heatEl) return;
    const cells = topics.map(t => {
      const cardsInTopic = [...this._studiedCardIds()].filter(id => {
        const card = this._resolveCardContent(id);
        return card && card.topic === t;
      }).length;
      const level = cardsInTopic <= 2 ? 'low' : cardsInTopic <= 4 ? 'med' : 'high';
      const colors = { low: '#ffcdd2', med: '#fff9c4', high: '#c8e6c9', mastered: '#a5d6a7' };
      const mastered = this.isTopicMastered(t);
      const color = mastered ? colors.mastered : colors[level];
      const label = formatPrerequisiteLabel(t);
      return `<div class="heatmap-cell" style="background:${color}" title="${label}: ${cardsInTopic} cards${mastered ? ' ✓mastered' : ''}">${label}</div>`;
    });
    heatEl.innerHTML = `<h2>Coverage Heatmap</h2><div class="heatmap">${cells.join('')}<div class="heatmap-label">Topic coverage by number of cards and mastery</div></div>`;
  },

  /* ——— Card Authoring ——— */

  showCreateCard() {
    document.getElementById('create-result').innerHTML = '';
    this.renderMyCards();
    this.showScreen('create');
  },

  _myCards() {
    return SEED_CARDS.filter(card => isPlainCard(card));
  },

  renderMyCards() {
    const count = this._myCards().length;
    document.querySelectorAll('.my-cards-btn').forEach(button => {
      button.textContent = `🃏 Practice my cards (${count})`;
      button.classList[count ? 'remove' : 'add']('hidden');
    });
  },

  /* Practice the learner's own cards: due and new ones first, then the ones
     whose review is closest. */
  startMyCards() {
    if (!this._canPractice()) return false;
    const dueAt = card => this.profile.cardHistory[card.id]?.nextReviewAt || 0;
    const cards = this._myCards()
      .sort((a, b) => dueAt(a) - dueAt(b))
      .slice(0, Math.min(8, this._freeQuestionsRemaining()))
      .map(card => ({ ...normalizeCardPrerequisites({ ...card }), review: dueAt(card) > 0 }));
    if (!cards.length) return false;
    this._startPreparedSession(cards);
    return true;
  },

  saveCreatedCard() {
    const field = id => document.getElementById(id);
    const text = id => field(id).value.trim();
    const topic = text('create-topic').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, '-').replace(/^-+|-+$/g, '');
    const scenario = text('create-scenario');
    const answer = text('create-answer');
    const wrong = ['create-wrong1', 'create-wrong2', 'create-wrong3'].map(text).filter(Boolean);
    const explanation = text('create-explanation');
    const result = field('create-result');
    if (!topic || !scenario || !answer || !wrong.length || !explanation) {
      result.innerHTML = '<p style="color:var(--danger)">Please fill in the topic, the question, the right answer, at least one wrong answer, and the explanation.</p>';
      return;
    }

    // The letters are shown with the options, so the right one must vary.
    const position = Math.floor(Math.random() * (wrong.length + 1));
    const labels = [...wrong.slice(0, position), answer, ...wrong.slice(position)];
    const card = {
      id: 'custom-' + Date.now().toString(36),
      topic,
      difficulty: 1,
      diagram: false,
      scenario,
      options: labels.map((label, index) => ({ id: 'ABCD'[index], label })),
      correct: 'ABCD'[position],
      explanation
    };

    const stored = JSON.parse(localStorage.getItem('sdf_custom_cards') || '[]');
    stored.push(card);
    localStorage.setItem('sdf_custom_cards', JSON.stringify(stored));
    SEED_CARDS.unshift(card);

    result.innerHTML = `<p style="color:var(--success)">✓ Card saved. You have ${stored.length} card${stored.length === 1 ? '' : 's'} of your own.</p>`;
    ['create-topic', 'create-scenario', 'create-answer', 'create-wrong1', 'create-wrong2', 'create-wrong3', 'create-explanation']
      .forEach(id => { field(id).value = ''; });
    this.renderDeckStats();
  },

  /* ——— Game loop (see PRDs/gamified-learning-loop.md) ———
     Every helper is a no-op when js/game.js is not loaded, so tests and older
     shells that only load app.js keep working. */

  _game() {
    if (typeof normalizeGameState !== 'function' || !this.profile) return null;
    if (!this._gameState || this.profile.game !== this._gameState) {
      const game = normalizeGameState(this.profile.game);
      backfillGameState(game, this.profile);
      this.profile.game = game;
      this._gameState = game;
    }
    return this._gameState;
  },

  _gameSeed() {
    return String(this.profile?.userId || '');
  },

  /* Whether the learner has started on the built-in system design subject. */
  _practicesSystemDesign() {
    return Object.keys(this.profile?.topicScores || {}).some(topic => TOPIC_CATALOG[topic])
      || (this.profile?.game?.readTopics || []).length > 0
      || Number(this.profile?.sandbox?.runs) > 0;
  },

  /* What today's quests may ask for, so nobody is sent to a subject they are
     not learning. */
  _questNeeds() {
    return [
      ...(this._practicesSystemDesign() ? ['system-design'] : []),
      ...((this.profile?.learning?.goals || []).length ? ['goal'] : [])
    ];
  },

  _dailyQuests(game) {
    return ensureDailyQuests(game, gameToday(), this._gameSeed(), this._questNeeds());
  },

  _gameToast(message) {
    const toast = document.getElementById('achievement-toast');
    if (!toast) return;
    toast.innerHTML = this._escapeHtml(message);
    toast.className = 'toast show';
    // An earlier message must not hide this one early.
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { toast.className = 'toast'; }, 4000);
  },

  _gameAward(key, event) {
    const game = this._game();
    if (!game) return 0;
    const xp = awardGameXp(game, key, xpForEvent(event));
    if (xp) this._sessionXp = (this._sessionXp || 0) + xp;
    return xp;
  },

  _gameQuest(eventType, amount = 1) {
    const game = this._game();
    if (!game) return [];
    const completed = advanceQuests(game, eventType, amount, gameToday(), this._gameSeed(), this._questNeeds());
    for (const quest of completed) {
      if (quest.xp) this._sessionXp = (this._sessionXp || 0) + quest.xp;
      this._gameToast(`✅ Quest complete: ${quest.label} · +${quest.xp} XP${quest.lifeline ? ' · +1 🎯 Strike' : ''}`);
      // In a lesson the banner would cover the heading; the toast is enough.
      if (this._currentRoute() !== 'learn-session') this._fx('banner', '✅ Quest complete', 'quest');
      this._fx('confetti', { count: 30 });
      this._fx('haptic', [20, 30, 20]);
    }
    return completed;
  },

  _sandboxModelIdsForTopic(topic) {
    if (typeof getSandboxModelsForWikiTopic !== 'function') return [];
    try {
      return getSandboxModelsForWikiTopic(topic).map(model => model.id);
    } catch (_) {
      return [];
    }
  },

  /* Recompute one concept's stars from what has been recorded. A first star on
     a concept advances the "new star" quest. Returns the stored star count. */
  _gameRefreshStars(topic) {
    const game = this._game();
    if (!game || !topic) return 0;
    const derived = deriveConceptStars({
      read: game.readTopics.includes(topic),
      clearedLevelSets: this._sandboxModelIdsForTopic(topic).map(id => game.clearedSituations[id] || []),
      correctDrills: game.correctByTopic[topic] || 0
    });
    const { previous, stars } = updateConceptStars(game, topic, derived);
    if (stars > previous) {
      if (previous === 0) this._gameQuest('newStar');
      this._gameToast(`${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${formatPrerequisiteLabel(topic)}`);
      this._fx('banner', `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`, 'stars');
      if (stars === 3) this._fx('confetti', { count: 44 });
    }
    return stars;
  },

  conceptStars(topic) {
    const game = this._game();
    return game ? game.stars[topic] || 0 : 0;
  },

  _gameMarkRead(topic) {
    const game = this._game();
    if (!game || !topic || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic)) return;
    if (!game.readTopics.includes(topic)) game.readTopics.push(topic);
    this._gameRefreshStars(topic);
    this.saveProfile();
  },

  /* Called once per confidence submission, after the combo counter updates. */
  _gameRecordAnswer(card, correct, reviewNumber) {
    const game = this._game();
    if (!game || !card) return 0;
    const xp = this._gameAward(`answer:${card.id}:${reviewNumber}`, {
      type: 'answer', correct, difficulty: card.difficulty, consecutiveCorrect: this._consecutiveCorrect,
      assisted: this._assisted === true
    });
    if (correct && xp > 0) {
      if (!isPlainCard(card)) game.correctByTopic[card.topic] = (game.correctByTopic[card.topic] || 0) + 1;
      this._gameQuest('correct');
      if ((this._consecutiveCorrect || 0) >= 3) this._gameQuest('combo3');
    }
    if (!isPlainCard(card)) this._gameRefreshStars(card.topic);
    return xp;
  },

  /* Called after each sandbox run. XP for a correct prediction is earned once
     per situation per day; a situation's first correct clear earns level XP. */
  _gameRecordSandboxRun(node, situationId, predictionCorrect) {
    const game = this._game();
    if (!game || !node || !predictionCorrect) return 0;
    const situation = (node.situations || []).find(item => item.id === situationId);
    const level = Number(situation?.level) || 0;
    let xp = this._gameAward(`prediction:${node.id}:${situationId}:${gameToday()}`, {
      type: 'prediction', correct: true, consecutiveCorrect: this.profile.sandbox?.currentStreak
    });
    this._gameQuest('prediction');
    if (level >= 1 && level <= 5) {
      const cleared = game.clearedSituations[node.id] || (game.clearedSituations[node.id] = []);
      if (!cleared.includes(level)) {
        cleared.push(level);
        cleared.sort();
        xp += this._gameAward(`situation:${node.id}:${level}`, { type: 'situation', level });
        this._gameQuest('situation');
      }
    }
    const topics = new Set(typeof getSandboxWikiTopics === 'function' ? getSandboxWikiTopics(node.id) : []);
    if (this._activeWikiTopic && this._sandboxModelIdsForTopic(this._activeWikiTopic).includes(node.id)) {
      topics.add(this._activeWikiTopic);
    }
    topics.forEach(topic => this._gameRefreshStars(topic));
    this.saveProfile();
    return xp;
  },

  _orderedMapTopics() {
    return this._orderedConceptGroups(this._conceptEntries())
      .flatMap(group => group.items.map(item => item.entry.topic));
  },

  recommendedConcept() {
    const game = this._game();
    if (!game) return null;
    const prerequisites = topic => (typeof TOPIC_CATALOG !== 'undefined' && TOPIC_CATALOG[topic]?.prerequisites) || [];
    return recommendNextConcept(this._orderedMapTopics(), game.stars, prerequisites);
  },

  /* One line for the Play home: where the learner is on the path and which
     concepts practice will introduce next. */
  learningPathSummaryText() {
    const classification = this._learningPath();
    if (!classification) return '';
    const { counts, upNext } = learningPathSummary(classification, this._topicTopoRankFn());
    const label = topic => TOPIC_CATALOG[topic]?.label || topic;
    const total = counts.known + counts.learning + counts.ready + counts.later;
    const parts = [`${counts.known}/${total} known`, `${counts.learning} learning`];
    const next = upNext.length
      ? `Next new: ${upNext.map(label).join(', ')}`
      : (counts.later ? 'Firm up what you are learning to unlock new concepts' : 'Every concept is under way');
    return `Your path: ${parts.join(' · ')}. ${next}.`;
  },

  /* The one next thing to do, across every subject: revision first, then a
     weekly test of what was learned, then the newest goal, then system design practice. A backlog of due cards takes one
     session a day, so it cannot hold a goal back. */
  _nextUp() {
    const goals = this._learning?.().goals || [];
    const ideas = this._learnTotals?.().due || 0;
    const cards = this._dueReviewCount();
    if (ideas) {
      return { label: `Revise ${ideas} idea${ideas === 1 ? '' : 's'} from your goals`, run: () => this.startLearnReview() };
    }
    const reviseCards = { label: `Revise ${cards} practice card${cards === 1 ? '' : 's'}`, run: () => this.startSession() };
    const today = new Date().toISOString().slice(0, 10);
    const practicedToday = Object.values(this.profile.topicScores || {}).some(score => score?.daysSpanned?.includes?.(today));
    if (cards && !practicedToday) return reviseCards;
    if (this._testItems && isTestDue(this._learning(), this._testItems().length)) {
      return { label: 'Test yourself on what you have learned', run: () => this.startLearnTest() };
    }
    for (const goal of goals) {
      const step = this._learnStep(goal);
      if (step.type !== 'learn') continue;
      const concept = goal.concepts.find(item => item.id === step.conceptId);
      return { label: `${this._learnVerb(concept.id)} ${concept.title} (${this._learnTitle(goal)})`, run: () => this.continueLearnGoal(goal.id) };
    }
    if (cards) return reviseCards;
    if (this._learning && !this._practicesSystemDesign()) {
      return { label: goals.length ? 'You’re caught up. Pick something new to learn' : 'Pick something to learn', run: () => this._chooseConcept() };
    }
    const game = this._game();
    const quest = game && this._dailyQuests(game).items.find(item => !item.done);
    if (quest && questDefinition(quest.id)?.action === 'concept') {
      const topic = this.recommendedConcept();
      if (topic) return { label: `Explore ${formatPrerequisiteLabel(topic)}`, run: () => this.openConcept(topic) };
    }
    return { label: 'Practice system design', run: () => this.startSession() };
  },

  play() {
    return this._nextUp().run();
  },

  /* Go to the box where a new concept is named. */
  _chooseConcept() {
    this.showScreen('welcome');
    this.renderDeckStats();
    const input = document.getElementById('learn-input');
    input?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    input?.focus?.({ preventScroll: true });
    return null;
  },

  renderGameHud() {
    const hud = document.getElementById('game-hud');
    const game = this._game();
    if (!hud) return;
    // A first visit leads with choosing a concept, not with an empty score.
    if (!game || !this._profileHasData()) { hud.classList.add('hidden'); if (!game) return; }
    else hud.classList.remove('hidden');
    const level = this.getLearningLevel();
    const rank = LEARNING_LEVELS[level - 1] || LEARNING_LEVELS[0];
    const today = gameToday();
    const quests = this._dailyQuests(game);
    const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    // First-time visitors have nothing to revise or test yet.
    document.getElementById('gym')?.classList[this._profileHasData() ? 'remove' : 'add']('hidden');
    set('game-next-up', `Up next: ${this._nextUp().label}`);
    set('game-rank', `Rank ${level} · ${rank.label}`);
    set('game-xp-today', `${xpToday(game, today)} XP today`);
    set('game-xp-total', `${xpThisWeek(game, today)} this week · ${game.xp.total} total`);
    set('game-streak', `🔥 ${this.profile.streaks?.current || 0}-day streak`);
    set('game-strikes', `🎯 ${game.lifelines} Strike${game.lifelines === 1 ? '' : 's'}`);
    const questList = document.getElementById('game-quests');
    if (questList) {
      questList.innerHTML = quests.items.map(item => {
        const quest = questDefinition(item.id);
        const pct = Math.round(100 * item.progress / item.target);
        return `<li class="game-quest${item.done ? ' is-done' : ''}">
          <span class="game-quest-check" aria-hidden="true">${item.done ? '✓' : '○'}</span>
          <span class="game-quest-label">${this._escapeHtml(quest.label)}</span>
          <span class="game-quest-progress">${item.progress}/${item.target}</span>
          <span class="game-quest-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>
        </li>`;
      }).join('');
    }
    const rematchButton = document.getElementById('rematch-btn');
    if (rematchButton) {
      const count = game.rematches.length;
      rematchButton.textContent = `🔁 Rematch (${count})`;
      rematchButton.classList[count ? 'remove' : 'add']('hidden');
    }
    const pathEl = document.getElementById('game-path-summary');
    if (pathEl) pathEl.textContent = this.learningPathSummaryText();
    const recommended = this.recommendedConcept();
    const nextEl = document.getElementById('game-next-concept');
    if (nextEl) {
      nextEl.textContent = recommended
        ? `Next on the map: ${formatPrerequisiteLabel(recommended)}`
        : 'Every concept on the map is mastered.';
    }
  },

  /* ——— Game feel (js/fx.js) ———
     Effects are decoration only: each call is skipped when fx.js is not
     loaded, and FX itself never throws. */

  _fx(name, ...args) {
    if (typeof FX === 'undefined' || typeof FX[name] !== 'function') return;
    FX[name](...args);
  },

  _selectedOptionButton() {
    const index = (this._displayedOptions || []).findIndex(opt => opt.id === this._selectedId);
    return (this._optionButtons || [])[index] || document.getElementById('next-btn');
  },

  _gameAnswerFx(correct, xpGained, comboBefore) {
    const anchor = this._selectedOptionButton();
    if (xpGained) this._fx('floatText', anchor, `+${xpGained} XP`, correct ? 'xp' : 'xp-small');
    const combo = this._consecutiveCorrect || 0;
    if (correct && (combo === 3 || combo === 5 || (combo > 5 && combo % 5 === 0))) {
      this._fx('banner', `🔥 ${combo} in a row · ×${comboMultiplier(combo)}`, 'combo');
      if (combo >= 5) this._fx('burstFrom', anchor, 28);
      this._fx('haptic', [15, 30, 15]);
    } else if (!correct && comboBefore >= 3) {
      this._fx('floatText', document.getElementById('combo-meter') || anchor, `Combo of ${comboBefore} ended`, 'lost');
    }
    const game = this._game();
    if (game && correct && typeof comboEarnsLifeline === 'function' && comboEarnsLifeline(combo) && grantLifeline(game)) {
      this._gameToast(`🎯 ${combo} in a row earned a Strike. Use it to cross out a wrong option.`);
    }
    this._renderComboMeter(correct && combo > comboBefore);
    this._renderSessionPips();
  },

  _bossHeartLostFx() {
    const hearts = document.getElementById('boss-hearts');
    this._fx('bump', hearts, 'fx-shake');
    this._fx('floatText', hearts || document.getElementById('boss-status'), '−❤', 'lost');
    this._fx('haptic', [60]);
  },

  _sandboxRunFx(correct, xpGained, combo) {
    const results = document.getElementById('sandbox-results');
    const anchor = document.getElementById('sandbox-run-btn') || results;
    if (correct) {
      if (xpGained) this._fx('floatText', anchor, `+${xpGained} XP`, 'xp');
      this._fx('bump', results, 'fx-pop');
      this._fx('haptic', 15);
      if (combo >= 3) {
        this._fx('banner', `🔥 ${combo} predictions in a row`, 'combo');
        this._fx('burstFrom', anchor, 24);
      }
    } else {
      this._fx('bump', results, 'fx-shake');
      this._fx('haptic', [30, 40, 30]);
    }
  },

  _sessionResultsFx(stats) {
    const xpEl = document.getElementById('game-session-xp');
    if (xpEl) this._fx('countUp', xpEl, Number(xpEl.dataset?.xp ?? this._sessionXp) || 0, { prefix: '+', suffix: ' XP' });
    const grade = typeof sessionGrade === 'function' ? sessionGrade(stats.answered, stats.correct) : null;
    if (grade && (grade.grade === 'S' || grade.grade === 'A')) {
      this._fx('confetti', { count: grade.grade === 'S' ? 70 : 40 });
      this._fx('haptic', [20, 40, 20]);
    }
  },

  /* The combo meter fills toward the next multiplier tier (×1.5 at three in a
     row, ×2 at five). */
  _renderComboMeter(bumped = false) {
    const el = document.getElementById('combo-meter');
    if (!el || typeof comboTier !== 'function') return;
    const tier = comboTier(this._consecutiveCorrect || 0);
    const heat = tier.multiplier >= 2 ? 3 : tier.multiplier > 1 ? 2 : tier.streak > 0 ? 1 : 0;
    const next = tier.next ? `${tier.toNext} more for ×${tier.next}` : 'Max combo';
    el.className = `combo-meter heat-${heat}`;
    el.innerHTML = `<span class="combo-meter-label">🔥 ${tier.streak} · ×${tier.multiplier}</span>
      <span class="combo-meter-track"><span class="combo-meter-fill" style="width:${Math.round(tier.progress * 100)}%"></span></span>
      <span class="combo-meter-next">${next}</span>`;
    if (bumped) this._fx('bump', el, 'fx-pop');
  },

  /* One pip per card in the run: green for right, red for wrong, outlined for
     the current card. */
  _renderSessionPips() {
    const el = document.getElementById('session-pips');
    if (!el) return;
    const cards = this.sessionCards || [];
    const attempts = this._sessionAttempts || [];
    if (!cards.length) { el.innerHTML = ''; return; }
    el.innerHTML = cards.slice(0, 30).map((card, index) => {
      const attempt = attempts[index];
      const state = attempt ? (attempt.correct ? 'is-correct' : 'is-wrong')
        : index === this.sessionIndex ? 'is-current' : '';
      return `<span class="session-pip ${state}${card?.retry ? ' is-retry' : ''}"></span>`;
    }).join('');
  },

  _renderStrikeButton() {
    const button = document.getElementById('strike-btn');
    const game = this._game();
    if (!button) return;
    const remaining = (this._displayedOptions || [])
      .filter(opt => opt.id !== this.currentCard?.correct && !(this._struckOptions || []).includes(opt.id)).length;
    const usable = game && this._selectedId == null && this.currentCard && remaining > 1;
    if (!game || this._selectedId != null || !this.currentCard) {
      button.classList.add('hidden');
      return;
    }
    button.classList.remove('hidden');
    button.disabled = !usable || game.lifelines <= 0;
    button.textContent = `🎯 Strike a wrong option · ${game.lifelines} left`;
    button.title = 'Cross out one wrong option. This card then earns half XP.';
  },

  /* Spend a Strike to cross out one wrong option on the current card. */
  useStrike() {
    const game = this._game();
    const card = this.currentCard;
    if (!game || !card || this._selectedId != null || typeof pickStrikeOption !== 'function') return false;
    this._struckOptions = this._struckOptions || [];
    const optionId = pickStrikeOption(this._displayedOptions || [], card.correct, this._struckOptions);
    if (!optionId || !spendLifeline(game)) {
      this._renderStrikeButton();
      return false;
    }
    this._struckOptions.push(optionId);
    this._assisted = true;
    const index = this._displayedOptions.findIndex(opt => opt.id === optionId);
    const button = (this._optionButtons || [])[index];
    if (button) {
      button.disabled = true;
      button.classList?.add('is-struck');
      button.setAttribute?.('aria-label', `Option ${optionId}: crossed out by a Strike`);
      this._fx('bump', button, 'fx-shake');
    }
    this._fx('haptic', 20);
    this.saveProfile();
    this._renderStrikeButton();
    return true;
  },

  _sessionGameSummaryHtml() {
    const game = this._game();
    if (!game) return '';
    const quests = this._dailyQuests(game);
    const done = quests.items.filter(item => item.done).length;
    const stats = this._sessionStats();
    const grade = typeof sessionGrade === 'function' ? sessionGrade(stats.answered, stats.correct) : null;
    const bestCombo = typeof bestComboOf === 'function' ? bestComboOf(stats.attempts) : 0;
    const pips = stats.attempts.map(attempt => `<span class="session-pip ${attempt.correct ? 'is-correct' : 'is-wrong'}"></span>`).join('');
    return `<div class="game-session-summary${grade ? ` grade-${grade.grade.toLowerCase()}` : ''}">
      ${grade ? `<div class="game-results-hero">
        <span class="game-grade" aria-label="Grade ${grade.grade}">${grade.grade}</span>
        <div class="game-results-main">
          <p class="game-grade-label">${grade.label} · ${stats.correct}/${stats.answered} right</p>
          <p class="game-session-xp" id="game-session-xp" data-xp="${this._sessionXp || 0}">+${this._sessionXp || 0} XP</p>
          <p class="game-results-combo">Best combo 🔥 ${bestCombo} · 🎯 ${game.lifelines} Strike${game.lifelines === 1 ? '' : 's'} held</p>
        </div>
      </div>
      <div class="session-pips session-pips-summary" aria-hidden="true">${pips}</div>` : `<p class="game-session-xp">+${this._sessionXp || 0} XP</p>`}
      <p>Quests today: <strong>${done}/${quests.items.length}</strong> · Total XP: <strong>${game.xp.total}</strong></p>
      ${game.rematches.length ? `<button class="btn btn-sm btn-outline" type="button" onclick="APP.startRematch()">🔁 Rematch ${game.rematches.length} missed card${game.rematches.length === 1 ? '' : 's'}</button>` : ''}
    </div>`;
  },

  /* ——— Rematches and bosses ——— */

  _gameAfterAnswer(card, correct) {
    const game = this._game();
    if (!game || !card) return;
    if (correct) {
      if (resolveRematch(game, card.id)) this._gameToast('🔁 Rematch won!');
    } else {
      addRematch(game, card);
    }
    const boss = this._boss;
    if (boss?.stage === 'cards' && !correct) {
      boss.hearts = bossHeartsAfter(boss.hearts, false);
      this._bossHeartLostFx();
      // Out of hearts: the current card becomes the last one of the run.
      if (boss.hearts === 0) this.sessionCards = this.sessionCards.slice(0, this.sessionIndex + 1);
    }
    this._renderBossHearts();
  },

  _renderBossHearts() {
    const el = document.getElementById('boss-hearts');
    if (!el) return;
    const boss = this._boss;
    if (!boss || boss.stage !== 'cards') {
      el.textContent = '';
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    el.textContent = `⚔️ ${boss.world} boss · ${'❤'.repeat(boss.hearts)}${'♡'.repeat(BOSS_HEARTS - boss.hearts)}`;
  },

  _startPreparedSession(cards) {
    this.sessionCards = cards;
    this.sessionIndex = 0;
    this.sessionStart = Date.now();
    this._nextCard = null;
    this._retriedCardIds = new Set();
    this._sessionResults = {};
    this._sessionAttempts = [];
    this._quickReview = false;
    this.profile.totalSessions++;
    this._startTimer();
    this.saveProfile();
    this.showCard();
    this.showScreen('session');
    this._renderBossHearts();
  },

  /* Replay up to five missed cards, exactly as they were shown. */
  startRematch() {
    if (!this._canPractice()) return false;
    const game = this._game();
    if (!game) return false;
    this._beginSessionPreparation();
    const resolvable = game.rematches.filter(item => this._resolveCardContent(item.cardId));
    if (resolvable.length !== game.rematches.length) game.rematches = resolvable;
    const cards = resolvable.slice(0, 5)
      .map(item => ({ ...this._resolveCardContent(item.cardId), review: true, retry: true }));
    if (!cards.length) {
      this._gameToast('No rematches waiting. Missed cards show up here.');
      this.renderGameHud();
      return false;
    }
    this._startPreparedSession(cards);
    return true;
  },

  _worldTopics(world) {
    const group = this._orderedConceptGroups(this._conceptEntries()).find(item => item.category === world);
    return group ? group.items.map(item => item.entry.topic) : [];
  },

  bossStatus(world) {
    const game = this._game();
    if (!game || typeof BOSS_WORLDS === 'undefined' || !BOSS_WORLDS[world]) return null;
    const model = BOSS_WORLDS[world];
    const node = typeof getSandboxNode === 'function' ? getSandboxNode(model) : null;
    return {
      ...bossProgress(this._worldTopics(world), game.stars),
      world,
      model,
      modelLabel: node && node.id === model ? node.label : formatPrerequisiteLabel(model),
      record: game.bosses[world] || null
    };
  },

  _bossMapHtml(world) {
    const status = this.bossStatus(world);
    if (!status) return '';
    const name = this._escapeHtml(status.modelLabel);
    const worldArg = this._escapeHtml(JSON.stringify(world));
    if (!status.available) {
      return `<p class="concept-boss is-waiting">⚔️ Boss: ${name} appears at ${status.needed} concept${status.needed === 1 ? '' : 's'} with ★★ (${status.tested}/${status.needed})</p>`;
    }
    const cleared = status.record?.clearedAt;
    const best = cleared ? ` · best ${'❤'.repeat(status.record.bestHearts)}` : '';
    return `<p class="concept-boss is-ready${cleared ? ' is-cleared' : ''}"><span>⚔️ Boss: ${name}${cleared ? ' · cleared' : ''}${best}</span><button class="btn btn-sm ${cleared ? 'btn-outline' : 'btn-primary'}" type="button" onclick='APP.startBoss(${worldArg})'>${cleared ? 'Replay boss' : 'Fight boss'}</button></p>`;
  },

  /* A boss run: drill cards from the world's catalog topics, three hearts,
     then one level-4 situation on the world's boss model. */
  async startBoss(world) {
    if (!this._canPractice()) return false;
    const status = this.bossStatus(world);
    if (!status || !status.available) return false;
    const preparation = this._beginSessionPreparation();
    const topics = this._worldTopics(world).filter(topic => typeof TOPIC_CATALOG !== 'undefined' && TOPIC_CATALOG[topic]);
    const plan = [];
    for (const difficulty of [3, 4, 2]) {
      for (const topic of topics) if (plan.length < 4) plan.push([topic, difficulty]);
    }
    const fetched = await Promise.all(plan.map(([topic, difficulty]) =>
      Promise.resolve().then(() => this.fetchCard(topic, difficulty)).catch(() => null)));
    if (!this._preparationIsCurrent(preparation)) return false;
    const cards = fetched.filter((card, index) => card && !this._isDuplicateScenario(card.scenario, fetched.slice(0, index)));
    if (!cards.length) {
      this._gameToast('No boss cards are available right now. Try again when you are online.');
      return false;
    }
    this._boss = { world, model: status.model, hearts: BOSS_HEARTS, stage: 'cards' };
    this._startPreparedSession(cards);
    return true;
  },

  _bossSessionEndHtml() {
    const boss = this._boss;
    if (!boss || boss.stage !== 'cards') return '';
    const world = this._escapeHtml(boss.world);
    if (boss.hearts > 0) {
      boss.stage = 'finale';
      return `<div class="boss-summary is-ready"><p><strong>⚔️ ${world} boss: cards cleared with ${'❤'.repeat(boss.hearts)}</strong></p><p>One level-4 situation stands between you and the clear. Predict how the system behaves, then run the model.</p><button class="btn btn-primary" type="button" onclick="APP.startBossFinale()">Start the final situation →</button></div>`;
    }
    const game = this._game();
    if (game) recordBossResult(game, boss.world, 0, false);
    this._boss = null;
    this.saveProfile();
    const worldArg = this._escapeHtml(JSON.stringify(boss.world));
    return `<div class="boss-summary is-lost"><p><strong>💔 Out of hearts on the ${world} boss.</strong></p><p>Your missed cards are waiting as rematches. The boss can be retried any time.</p><button class="btn btn-outline" type="button" onclick='APP.startBoss(${worldArg})'>Try the boss again</button></div>`;
  },

  startBossFinale() {
    const boss = this._boss;
    if (!boss || boss.stage !== 'finale' || typeof getSandboxNode !== 'function') return false;
    boss.stage = 'sandbox';
    this.showSandbox(boss.model);
    const node = getSandboxNode(boss.model);
    const state = this._ensureSandboxState();
    let index = node.situations.findIndex(situation => Number(situation.level) === 4);
    if (index < 0) index = node.situations.length - 1;
    const situation = node.situations[index];
    state.situationIndex = index;
    state.situationId = situation.id;
    state.input = node.normalize(situation.values);
    state.prediction = null;
    state.result = null;
    state.dirty = false;
    this.renderSandbox();
    this._renderBossBanner();
    return true;
  },

  _bossAfterSandboxRun(node, situationId, correct) {
    const boss = this._boss;
    if (!boss || boss.stage !== 'sandbox' || !node || node.id !== boss.model) return;
    const situation = (node.situations || []).find(item => item.id === situationId);
    if (Number(situation?.level) < 4) return;
    const game = this._game();
    if (correct) {
      const xp = game ? recordBossResult(game, boss.world, boss.hearts, true) : 0;
      if (xp) this._sessionXp = (this._sessionXp || 0) + xp;
      boss.stage = 'won';
      boss.xp = xp;
      this._gameToast(`🏆 ${boss.world} boss cleared${xp ? ` · +${xp} XP` : ''}`);
      this._fx('banner', '🏆 Boss cleared!', 'boss');
      this._fx('confetti', { count: 70 });
      this._fx('haptic', [40, 40, 80]);
    } else {
      boss.hearts = bossHeartsAfter(boss.hearts, false);
      this._bossHeartLostFx();
      if (boss.hearts === 0) {
        if (game) recordBossResult(game, boss.world, 0, false);
        boss.stage = 'lost';
      }
    }
    this.saveProfile();
    this._renderBossBanner();
  },

  _renderBossBanner() {
    const el = document.getElementById('boss-status');
    if (!el) return;
    const boss = this._boss;
    if (!boss || !['sandbox', 'won', 'lost'].includes(boss.stage)) {
      el.innerHTML = '';
      el.classList.add('hidden');
      return;
    }
    const world = this._escapeHtml(boss.world);
    const hearts = `${'❤'.repeat(boss.hearts)}${'♡'.repeat(BOSS_HEARTS - boss.hearts)}`;
    const mapButton = '<button class="btn btn-sm btn-outline" type="button" onclick="APP.showConceptLab()">Back to the world map</button>';
    let html;
    if (boss.stage === 'sandbox') {
      html = `<strong>⚔️ ${world} boss finale · ${hearts}</strong><span>Predict the outcome of this level-4 situation, then run the model. A wrong prediction costs a heart.</span>`;
    } else if (boss.stage === 'won') {
      html = `<strong>🏆 ${world} boss cleared with ${hearts}${boss.xp ? ` · +${boss.xp} XP` : ''}</strong>${mapButton}`;
      this._boss = null;
    } else {
      html = `<strong>💔 Out of hearts on the ${world} boss.</strong><span>Read the explanation, then retry from the world map.</span>${mapButton}`;
      this._boss = null;
    }
    el.innerHTML = html;
    el.className = `boss-status is-${boss.stage}`;
  },

  _setConceptAddStatus(html, state = '') {
    const status = document.getElementById('concept-add-status');
    if (!status) return;
    status.innerHTML = html;
    status.className = `concept-add-status${state ? ` is-${state}` : ''}`;
  },

  /* One-step Add a concept. The explanation is the anchor: the concept joins
     the map only after its wiki entry loads, so a failure leaves nothing
     behind. The sandbox is generated when the concept page opens, and one
     starter card is requested in the background. */
  async addConcept(rawName) {
    const game = this._game();
    if (!game || typeof parseConceptName !== 'function') return false;
    const input = document.getElementById('concept-add-input');
    const parsed = parseConceptName(rawName ?? input?.value);
    if (parsed.error) {
      this._setConceptAddStatus(this._escapeHtml(parsed.error), 'error');
      return false;
    }
    const existing = matchWikiTopic(parsed.topic) || (isCustomConcept(game, parsed.topic) ? parsed.topic : null);
    if (existing) {
      this._setConceptAddStatus(`${this._escapeHtml(formatPrerequisiteLabel(existing))} is already on the map. Opening it.`, 'ready');
      this.openConcept(existing);
      return true;
    }
    if (this._addingConcept) return false;
    this._addingConcept = parsed.topic;
    const button = document.getElementById('concept-add-btn');
    if (button) button.disabled = true;
    this._setConceptAddStatus(`Adding ${this._escapeHtml(formatPrerequisiteLabel(parsed.topic))}…`, 'loading');
    let entry;
    try {
      entry = await this._ensureWiki(parsed.topic);
    } catch (error) {
      const message = error?.code === 'pro_required'
        ? 'This concept isn’t in the system design library yet, and writing a new one needs Pro. ' + upgradeButton('Upgrade to Pro')
        : error?.code === 'quota_exceeded'
          ? 'You’ve reached today’s generation limit. Try again after midnight UTC.'
          : 'Couldn’t add that concept right now. Nothing was added; please try again.';
      this._setConceptAddStatus(message, 'error');
      return false;
    } finally {
      this._addingConcept = null;
      if (button) button.disabled = false;
    }
    addCustomConcept(game, entry.topic, entry.title);
    try {
      localStorage.setItem(this._wikiStorageKey(entry.topic), JSON.stringify(entry));
    } catch (_) { /* full or private storage — the server copy is still cached */ }
    this.saveProfile();
    if (input) input.value = '';
    this._setConceptAddStatus(`Added ${this._escapeHtml(entry.title || entry.topic)} to My Concepts.`, 'ready');
    this._requestStarterCard(entry.topic);
    this.renderConceptCloud();
    this.openConcept(entry.topic);
    return true;
  },

  /* The map only holds system design. A concept from another subject typed
     there becomes a learning goal instead. */
  learnFromMap() {
    const input = document.getElementById('concept-add-input');
    const name = String(input?.value || '').trim();
    if (name) {
      input.value = '';
      return this.startGoal(name);
    }
    return this._chooseConcept();
  },

  _requestStarterCard(topic) {
    return Promise.resolve()
      .then(() => this.fetchCard(topic, 1))
      .then(card => {
        const item = this._game()?.customConcepts.find(concept => concept.topic === topic);
        if (card && item) {
          item.hasStarterCard = true;
          this.saveProfile();
        }
        return card;
      })
      .catch(() => null);
  },

  /* ——— Achievements ——— */

  /* Questions answered and topics or concepts mastered, in every subject. */
  _answeredTotal() {
    const own = Object.values(this.profile.cardHistory || {})
      .reduce((sum, record) => sum + (isPlainCard(record?.card) ? Number(record.timesReviewed) || 0 : 0), 0);
    return this.profile.totalAnswered + own + (this._learnTotals?.().answered || 0);
  },

  _masteredTotal() {
    return Object.keys(this.profile.topicScores).filter(topic => this.isTopicMastered(topic)).length
      + (this._learnTotals?.().mastered || 0);
  },

  _achievementDefs: [
    { id: 'first-card', label: 'First Answer', desc: 'Answer your first question', check: app => app._answeredTotal() >= 1 },
    { id: 'quick-learner', label: 'Quick Learner', desc: '3 correct in a row', check: app => Math.max(app._consecutiveCorrect || 0, app._learnSession?.combo || 0) >= 3 },
    { id: 'streak-7', label: 'Hot Streak', desc: '7-day study streak', check: app => app.profile.streaks.current >= 7 },
    { id: 'scholar', label: 'Scholar', desc: 'Master 1 topic or concept', check: app => app._masteredTotal() >= 1 },
    { id: 'master', label: 'Master', desc: 'Master 3 topics or concepts', check: app => app._masteredTotal() >= 3 },
    { id: 'dedicated', label: 'Dedicated', desc: 'Answer 50 questions', check: app => app._answeredTotal() >= 50 },
    { id: 'architect', label: 'Centurion', desc: 'Answer 100 questions', check: app => app._answeredTotal() >= 100 },
    { id: 'deck-explorer', label: 'Card Explorer', desc: 'Review 25 distinct cards', check: app => Object.keys(app.profile.cardHistory).length >= 25 }
  ],

  _checkAchievements() {
    const earned = new Set(this.profile.achievements || []);
    const today = new Date().toISOString().split('T')[0];
    for (const def of this._achievementDefs) {
      if (!earned.has(def.id) && def.check(this)) {
        earned.add(def.id);
        console.log(`🏆 Achievement unlocked: ${def.label}`);
        // show inline toast
        this._gameToast(`🏆 ${def.label}: ${def.desc}`);
      }
    }
    this.profile.achievements = [...earned];
    this.saveProfile();
  },

  getAchievedCount() {
    return (this.profile.achievements || []).length;
  },

  /* ——— UI ——— */

  /* URL routing: every screen has its own address (#/search, #/wiki, ...).
     The hash is the source of truth for navigation; direct links, refresh,
     and the browser back/forward buttons all restore the right screen. */

  _currentRoute() {
    const match = String(window.location.hash || '').match(/^#\/([\w-]+)/);
    return match && SCREEN_ROUTES.includes(match[1]) ? match[1] : null;
  },

  _navigate(path) {
    const target = '#/' + path;
    if ((window.location.hash || '') !== target) {
      window.location.hash = target;
    }
  },

  _syncScreen(route) {
    if (this._currentRoute() !== route) this._navigate(route);
  },

  _routeTopic(route) {
    const prefix = route === 'concept' ? '#/concept/' : '#/wiki/';
    const hash = String(window.location.hash || '');
    if (!hash.startsWith(prefix)) return '';
    const encoded = hash.slice(prefix.length).split('/')[0];
    if (!encoded) return '';
    try {
      return decodeURIComponent(encoded);
    } catch (_) {
      return '';
    }
  },

  _handleHashChange() {
    let route = this._currentRoute() || 'welcome';
    // The old Topic Map route now opens the world map's Learning path view.
    if (route === 'learning-path') return this.showLearningPath();
    if ((route === 'session' || route === 'session-end') && this.sessionCards.length === 0) {
      route = 'welcome';
    }
    this.showScreen(route);
    if (route === 'concepts') {
      this.showConceptLab({ navigate: false });
    } else if (route === 'concept' || route === 'wiki') {
      const topic = this._routeTopic(route);
      if (topic) this.openConcept(topic, { navigate: false });
      else this.showConceptLab({ navigate: false });
    } else if (route === 'welcome') {
      this.renderDeckStats();
    } else if (route === 'create') {
      this.showCreateCard();
    } else if (route === 'search') {
      this.filterCards();
    } else if (route === 'bookmarks') {
      this.renderBookmarks();
    } else if (route === 'sandbox') {
      this.showSandbox();
    } else if (route === 'stats') {
      this.showStats();
    } else if (route === 'design-decisions') {
      this.renderDesignDecisions();
    } else if (route === 'design-decision') {
      const decisionId = this._routeDesignDecisionId();
      if (decisionId) this.renderDesignDecision(decisionId);
      else this.showDesignDecisions();
    } else if (route === 'history') {
      this.showHistory();
    } else if (route === 'learn') {
      this.showLearnGoal?.();
    } else if (route === 'learn-session') {
      this.resumeLearnSession?.();
    }
  },

  showScreen(id) {
    this._viewVersion = (this._viewVersion || 0) + 1;
    if (id !== 'session') this._sessionPreparation = null;
    document.querySelectorAll('.screen').forEach(el => el.classList.add('hidden'));
    const renderedScreen = ['concept', 'wiki', 'sandbox'].includes(id) ? 'wiki' : id;
    const el = document.getElementById('screen-' + renderedScreen);
    if (el) el.classList.remove('hidden');
    renderFreeAd();
    // Supabase's implicit OAuth response lives in the hash. Keep it intact
    // until the Supabase client has consumed it instead of replacing it with
    // the app's normal #/welcome route.
    if (SCREEN_ROUTES.includes(id) && !isOAuthCallbackHash()) this._syncScreen(id);
    window.scrollTo?.(0, 0);
  },

  renderDeckStats() {
    const total = this._studiedCardIds().size;
    const learning = this._learnTotals?.() || { learned: 0, due: 0 };
    const reviewed = Object.keys(this.profile.cardHistory).length + learning.learned;
    const due = this._dueReviewCount() + learning.due;

    // The onboarding intro is only relevant before a user has any study
    // history; returning users land directly on their dashboard.
    // The More menu (dashboard tools) stays collapsed so the home screen leads
    // with Play and today's quests. Returning users also skip the sample.
    const returning = this._profileHasData();
    const introHero = document.getElementById('intro-hero');
    if (introHero) {
      if (returning) introHero.classList.add('hidden');
      else introHero.classList.remove('hidden');
    }
    const sample = document.getElementById('sample-challenge');
    if (sample) sample.classList[returning ? 'add' : 'remove']('hidden');
    const startButton = document.getElementById('start-session-btn');
    if (startButton && startButton.classList) {
      startButton.classList[returning ? 'remove' : 'add']('btn-primary');
      startButton.classList[returning ? 'add' : 'remove']('btn-outline');
    }

    const statTotal = document.getElementById('stat-total');
    if (statTotal) statTotal.textContent = total;
    const statReviewed = document.getElementById('stat-reviewed');
    if (statReviewed) statReviewed.textContent = reviewed;
    const statDue = document.getElementById('stat-due');
    if (statDue) statDue.textContent = due;
    const statStreak = document.getElementById('stat-streak');
    if (statStreak) statStreak.textContent = this.profile.streaks.current;
    this.renderGoal();
    this.renderChallengeLadder();
    this.renderGameHud();
    this.renderLearnHome?.();
    this.renderMyCards();
    // show resume button if session state exists
    const resumeBtn = document.getElementById('resume-btn');
    if (resumeBtn) resumeBtn.classList.toggle('hidden', !localStorage.getItem(this._resumeStorageKey()));

    // achievements display
    const aEl = document.getElementById('achievement-list');
    if (aEl) {
      const earned = new Set(this.profile.achievements || []);
      aEl.innerHTML = this._achievementDefs.map(d => {
        const has = earned.has(d.id);
        return `<span class="achievement-pill${has ? ' is-earned' : ''}">${has ? '✓' : '○'} ${d.label}</span>`;
      }).join('');
    }

    // topic breakdown
    const topics = [...this._studiedTopics()];
    const topicEl = document.getElementById('topic-breakdown');
    if (topicEl) {
      topicEl.innerHTML = this._topicRowsHtml(topics);
    }
  },

  renderChallengeLadder() {
    const shell = document.getElementById('challenge-ladder');
    if (!shell) return;
    const level = this.getLearningLevel();
    const current = LEARNING_LEVELS[level - 1] || LEARNING_LEVELS[0];
    const next = LEARNING_LEVELS[level];
    const title = document.getElementById('learning-level-title');
    if (title) title.textContent = `Level ${level} · ${current.label}`;
    const copy = document.getElementById('learning-level-copy');
    if (copy) copy.textContent = current.description;
    const nextEl = document.getElementById('learning-level-next');
    if (nextEl) {
      nextEl.textContent = next
        ? `Next: Level ${next.level} after ${next.minAnswered} answers, ${Math.round(next.minAccuracy * 100)}% accuracy, and ${next.minTopics} topic${next.minTopics === 1 ? '' : 's'}.`
        : 'Top level reached — keep pressure-testing your judgment.';
    }
    const steps = document.getElementById('learning-level-steps');
    if (steps) {
      steps.innerHTML = LEARNING_LEVELS.map(item => `
        <li class="challenge-step${item.level < level ? ' is-complete' : ''}${item.level === level ? ' is-current' : ''}">
          <span class="challenge-step-number">${item.level < level ? '✓' : item.level}</span>
          <span><strong>${item.label}</strong><small>${item.description}</small></span>
        </li>`).join('');
    }
    const fill = document.getElementById('learning-level-fill');
    if (fill) fill.style.width = `${level / LEARNING_LEVELS.length * 100}%`;
    const sandboxSummary = document.getElementById('sandbox-progress-summary');
    if (sandboxSummary) {
      const sandbox = this.profile.sandbox || {};
      const runs = Number(sandbox.runs) || 0;
      const correct = Number(sandbox.correctPredictions) || 0;
      sandboxSummary.textContent = runs
        ? `Concept lab: ${correct}/${runs} predictions matched · best streak ${sandbox.bestStreak || 0}`
        : 'Concept lab: make a prediction, then see the system respond.';
    }
  },

  /* ——— Session Timer ——— */

  _sessionTimer: false,

  _startTimer() {
    this._sessionOwner = this._profileIdentity() || this._profileSyncIdentity || this.profile?.userId;
    this._invalidatePrefetch();
    this._stopTimer();
    this._sessionStartMs = Date.now();
    this._sessionTimer = true;
    if (this._quickReview) this._tickQuickTimer();
    else this._tickTimer();
  },

  _tickTimer() {
    if (!this._sessionTimer) return;
    const elapsed = Math.floor((Date.now() - this._sessionStartMs) / 1000);
    const m = Math.floor(elapsed / 60);
    const s = elapsed % 60;
    const el = document.getElementById('session-timer');
    if (el) el.textContent = `${m}:${s.toString().padStart(2, '0')}`;
    this._timerTimeout = setTimeout(() => this._tickTimer(), 1000);
  },

  _stopTimer() {
    this._sessionTimer = false;
    if (this._timerTimeout) clearTimeout(this._timerTimeout);
    this._timerTimeout = null;
  },

  /* ——— Session History ——— */

  _saveSession(cardCount, correct, cards = this.sessionCards, title = undefined) {
    const sessions = JSON.parse(localStorage.getItem('sdf_sessions') || '[]');
    sessions.unshift({ date: new Date().toISOString(), cards: cardCount, correct, topics: [...new Set(cards.map(c => c.topic))], title });
    if (sessions.length > 50) sessions.length = 50;
    localStorage.setItem('sdf_sessions', JSON.stringify(sessions));
  },

  showHistory() {
    const sessions = JSON.parse(localStorage.getItem('sdf_sessions') || '[]');
    const el = document.getElementById('history-list');
    if (sessions.length === 0) {
      el.innerHTML = '<p style="color:var(--muted)">No sessions yet.</p>';
    } else {
      el.innerHTML = sessions.map((s, i) => {
        const d = new Date(s.date);
        const pct = s.cards > 0 ? Math.round(100 * s.correct / s.cards) : 0;
        return `<div class="history-item"><span>${d.toLocaleDateString()} ${d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</span><span>${s.title ? `${this._escapeHtml(s.title)} · ` : ''}${s.cards} question${s.cards === 1 ? '' : 's'} · ${pct}%${s.title ? '' : ` · ${s.topics.length} topics`}</span></div>`;
      }).join('');
    }
    this.showScreen('history');
  },

  exportSession() {
    const stats = this._sessionStats();
    const cards = stats.attempts.map(attempt => attempt.card);
    const topics = [...new Set(cards.map(c => c.topic))];
    const lines = [
      `Decked — Session Results`,
      `Date: ${new Date().toLocaleString()}`,
      `Cards: ${stats.answered}`,
      `Correct: ${stats.correct} (${stats.percent}%)`,
      `Topics: ${topics.join(', ')}`,
      `Streak: ${this.profile.streaks.current} days`,
      ``,
      `Cards in this session:`,
      ...cards.map(c => `  • ${c.topic}: ${c.scenario.substring(0, 60)}... [${c.correct}]`)
    ].join('\n');
    navigator.clipboard.writeText(lines).then(() => {
      const toast = document.getElementById('achievement-toast');
      if (toast) { toast.textContent = '📋 Results copied to clipboard!'; toast.className = 'toast show'; setTimeout(() => toast.className = 'toast', 3000); }
    }).catch(() => alert('Could not copy to clipboard.\n\n' + lines));
  },

  /* ——— Session Review ——— */

  /* Session-end mistake review: cards answered wrong in this session, with
     the correct answer and explanation. Retried cards that were answered
     correctly on the retry are excluded. */
  _mistakesHtml() {
    const mistakes = this.sessionCards.filter(card => this._sessionResults?.[card.id] === false);
    if (!mistakes.length) return '';
    return '<h2>Review your mistakes</h2>' + mistakes.map(card => `
      <details class="mistake-item" style="background:var(--card-bg);border-radius:6px;margin:4px 0;border-left:3px solid var(--danger);padding:8px;">
        <summary style="font-size:0.8rem;"><strong>${this._escapeHtml(card.topic)}</strong>: ${this._escapeHtml(String(card.scenario || '').substring(0, 90))}…</summary>
        <p style="font-size:0.8rem;margin:6px 0 0;">The answer was <strong>${this._escapeHtml(card.correct)}</strong> — ${this._escapeHtml(card.explanation)}</p>
      </details>`).join('');
  },

  /* Topics are stored as ids; the learner's own cards keep what they typed. */
  _cardTopicLabel(card) {
    return isPlainCard(card) ? card.topic : formatPrerequisiteLabel(card.topic);
  },

  showSessionReview(leadHtml = '') {
    const el = document.getElementById('session-summary');
    const stats = this._sessionStats();
    let html = `<p><strong>${stats.correct} of ${stats.answered}</strong> right (${stats.percent}%). The right answers:</p><div class="review-list">`;
    for (let i = 0; i < stats.attempts.length; i++) {
      const { card, correct: wasCorrect, confidence } = stats.attempts[i];
      html += `<div class="review-item ${wasCorrect ? 'is-correct' : 'is-incorrect'}">
        <span class="review-index">${i+1}.</span>
        <div class="review-copy">
          <strong>${escHtml(this._cardTopicLabel(card))}</strong>: ${escHtml(card.scenario.substring(0, 70))}${card.scenario.length > 70 ? '…' : ''}<br>
          <span class="review-meta">→ ${escHtml(card.options?.find(option => option.id === card.correct)?.label || card.correct)} · ${SRS.confidenceLabel(confidence)}</span>
        </div>
      </div>`;
    }
    html += '</div>';
    html += this._mistakesHtml();
    el.innerHTML = `${leadHtml}${html}`;
  },

  /* ——— Learning Path ———
     The old Topic Map now lives inside the world map as its "Learning path"
     view. The drill topic catalog is grouped by prerequisite depth; every
     topic stays playable (prerequisites are advisory, never locks). */

  showLearningPath() {
    return this.showConceptLab({ view: 'path' });
  },

  _learningPathLevels() {
    const catalog = typeof TOPIC_CATALOG !== 'undefined' ? TOPIC_CATALOG : {};
    const depthCache = {};
    const depthOf = (topic, visiting = new Set()) => {
      if (depthCache[topic] !== undefined) return depthCache[topic];
      if (visiting.has(topic)) return 0;
      const prerequisites = (catalog[topic]?.prerequisites || []).filter(item => catalog[item]);
      if (!prerequisites.length) return (depthCache[topic] = 0);
      const nextVisiting = new Set(visiting).add(topic);
      return (depthCache[topic] = 1 + Math.max(...prerequisites.map(item => depthOf(item, nextVisiting))));
    };
    const levels = new Map();
    for (const topic of Object.keys(catalog)) {
      const depth = depthOf(topic);
      if (!levels.has(depth)) levels.set(depth, []);
      levels.get(depth).push(topic);
    }
    return [...levels.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([depth, topics]) => ({ depth, label: depth === 0 ? 'Foundations' : `Level ${depth + 1}`, topics }));
  },

  /* Prerequisites and dependents of one drill topic, as catalog keys. */
  _topicPathLinks(topic) {
    const catalog = typeof TOPIC_CATALOG !== 'undefined' ? TOPIC_CATALOG : {};
    if (!catalog[topic]) return null;
    return {
      knowFirst: (catalog[topic].prerequisites || []).filter(item => catalog[item]),
      leadsTo: Object.keys(catalog).filter(item => (catalog[item].prerequisites || []).includes(topic))
    };
  },

  /* Card mastery for a drill topic, or null before any card was answered. */
  _topicCardMastery(topic) {
    const score = this.profile?.topicScores?.[topic];
    if (!score) return null;
    return Math.round(Math.max(0, Math.min(1, Number(score.raw) || 0)) * 100);
  },

  _learningPathHtml() {
    const catalog = typeof TOPIC_CATALOG !== 'undefined' ? TOPIC_CATALOG : {};
    const recommended = this.recommendedConcept?.() || null;
    const label = topic => this._escapeHtml(catalog[topic]?.label || formatPrerequisiteLabel(topic));
    return this._learningPathLevels().map(({ depth, label: levelLabel, topics }) => {
      const earned = topics.reduce((sum, topic) => sum + this.conceptStars(topic), 0);
      const nodes = topics.map(topic => {
        const links = this._topicPathLinks(topic);
        const mastery = this._topicCardMastery(topic);
        const entry = { topic, title: catalog[topic].label };
        const knowFirst = links.knowFirst.length ? `Know first: ${links.knowFirst.map(label).join(', ')}` : 'Start here';
        const leadsTo = links.leadsTo.length ? `Leads to: ${links.leadsTo.map(label).join(', ')}` : 'Advanced endpoint';
        const masteryText = mastery === null ? 'No cards answered yet' : `Cards ${mastery}%`;
        return `<article class="path-node" role="listitem" data-topic="${this._escapeHtml(topic)}">
          ${this._conceptCloudItem(entry, 2, topic === recommended).replace(' role="listitem"', '')}
          <div class="path-node-progress" role="progressbar" aria-label="${label(topic)} card mastery" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${mastery ?? 0}"><span style="width:${mastery ?? 0}%"></span></div>
          <p class="path-node-mastery">${masteryText}</p>
          <p>${knowFirst}</p>
          <p>${leadsTo}</p>
          <button class="btn btn-sm btn-outline" type="button" onclick="APP.startTopicSession('${this._escapeHtml(topic)}')">🃏 Practice cards</button>
        </article>`;
      }).join('');
      return `<section class="concept-group path-level" aria-labelledby="path-level-${depth}">
        <h3 class="concept-group-heading" id="path-level-${depth}">${levelLabel} <span class="concept-group-count">${topics.length}</span><span class="concept-group-stars">★ ${earned}/${topics.length * 3}</span></h3>
        <div class="path-level-items" role="list" aria-label="${levelLabel} topics">${nodes}</div>
      </section>`;
    }).join('');
  },

  setMapView(view) {
    this._mapView = view === 'path' ? 'path' : 'area';
    try { localStorage.setItem('decked.mapView', this._mapView); } catch (_) {}
    this.renderConceptCloud();
  },

  _currentMapView() {
    if (!this._mapView) {
      let stored = null;
      try { stored = localStorage.getItem('decked.mapView'); } catch (_) {}
      this._mapView = stored === 'path' ? 'path' : 'area';
    }
    return this._mapView;
  },

  /* ——— Concept Sandbox ——— */

  _newSandboxState(nodeId = 'redis-cache') {
    const node = getSandboxNode(nodeId);
    const situation = node.situations[0];
    return {
      nodeId: node.id,
      situationIndex: 0,
      situationId: situation.id,
      input: node.normalize(situation.values),
      prediction: null,
      result: null,
      completedSituationIds: [],
      labComplete: false,
      dirty: false
    };
  },

  _ensureSandboxState() {
    if (!this._sandboxState) this._sandboxState = this._newSandboxState();
    return this._sandboxState;
  },

  _ensureConceptLabNode(topic = '', nodeId = '') {
    if (typeof getSandboxNode !== 'function') return null;
    const relatedModels = topic && typeof getSandboxModelsForWikiTopic === 'function'
      ? getSandboxModelsForWikiTopic(topic)
      : [];
    const currentNode = this._sandboxState
      ? getSandboxNode(this._sandboxState.nodeId)
      : null;
    const currentMatchesTopic = currentNode && (!relatedModels.length
      || relatedModels.some(model => model.id === currentNode.id));
    const node = nodeId
      ? getSandboxNode(nodeId)
      : currentMatchesTopic ? currentNode : relatedModels[0] || currentNode || getSandboxNode();
    if (!this._sandboxState || this._sandboxState.nodeId !== node.id) {
      this._sandboxState = this._newSandboxState(node.id);
    }
    return node;
  },

  _conceptForSandboxNode(node) {
    const topics = typeof getSandboxWikiTopics === 'function'
      ? getSandboxWikiTopics(node.id)
      : [];
    if (topics.includes(this._activeWikiTopic)) return this._activeWikiTopic;
    return topics[0] || Object.keys(WIKI || {})[0] || '';
  },

  _generatedSandboxStorageKey(topic) {
    return `sdf_generated_sandbox_v1:${topic}`;
  },

  _setSandboxGenerationStatus(message, state = '') {
    const status = document.getElementById('sandbox-generation-status');
    if (!status) return;
    status.textContent = message;
    if (status.dataset) status.dataset.state = state;
  },

  _loadCachedGeneratedSandbox(topic) {
    try {
      const raw = localStorage.getItem(this._generatedSandboxStorageKey(topic));
      if (!raw || typeof registerGeneratedSandboxModel !== 'function') return null;
      return registerGeneratedSandboxModel(JSON.parse(raw));
    } catch (_) {
      try { localStorage.removeItem(this._generatedSandboxStorageKey(topic)); } catch (_) {}
      return null;
    }
  },

  async _ensureGeneratedSandboxForTopic(topic) {
    const normalizedTopic = normalizeConceptName(topic);
    if (!normalizedTopic || typeof registerGeneratedSandboxModel !== 'function') return null;
    const existing = typeof getSandboxModelsForWikiTopic === 'function'
      ? getSandboxModelsForWikiTopic(normalizedTopic).find(model => model.generated)
      : null;
    if (existing) return existing;

    const cached = this._loadCachedGeneratedSandbox(normalizedTopic);
    if (cached) return cached;

    if (!this._generatedSandboxRequests) this._generatedSandboxRequests = new Map();
    if (this._generatedSandboxRequests.has(normalizedTopic)) {
      return this._generatedSandboxRequests.get(normalizedTopic);
    }
    const request = (async () => {
      const response = await fetch(`${SERVER_BASE}/api/sandbox?topic=${encodeURIComponent(normalizedTopic)}`, {
        headers: apiHeaders()
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 403) { this.showProNotice('sandbox'); throw new Error(body.error); }
      if (response.status === 429) {
        if (body.code === 'quota_exceeded') this.showQuotaNotice('sandbox');
        throw new Error(`sandbox generation failed with ${response.status}`);
      }
      if (!response.ok) throw new Error(body.error || `sandbox generation failed with ${response.status}`);
      const model = registerGeneratedSandboxModel(body);
      try {
        localStorage.setItem(this._generatedSandboxStorageKey(normalizedTopic), JSON.stringify(body));
      } catch (_) { /* private browsing or full storage — session registration still works */ }
      return model;
    })();
    this._generatedSandboxRequests.set(normalizedTopic, request);
    try {
      return await request;
    } finally {
      this._generatedSandboxRequests.delete(normalizedTopic);
    }
  },

  showSandbox(nodeId) {
    const node = this._ensureConceptLabNode('', nodeId || '');
    if (!node) return;
    const topic = this._conceptForSandboxNode(node);
    if (node.generated) {
      this._sandboxGenerationTopic = node.sourceConcept || topic;
      this._setSandboxGenerationStatus('Generated experiment. It uses the app’s bounded educational model.', 'ready');
    } else {
      this._sandboxGenerationTopic = '';
      this._setSandboxGenerationStatus('', '');
    }
    this.showScreen('concept');
    if (topic) this._navigate('concept/' + encodeURIComponent(topic));
    this.renderWikiSidebar();
    this.renderSandbox();
    if (topic) this.openWiki(topic, { navigate: false });
  },

  _sandboxFormatValue(value, control) {
    const numeric = Number(value);
    const formatted = Number.isFinite(numeric)
      ? numeric.toLocaleString('en-US', { maximumFractionDigits: 2 })
      : String(value ?? '');
    return `${formatted} ${control.unit}`;
  },

  _sandboxFormatMetric(value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return this._escapeHtml(value);
    return this._escapeHtml(numeric.toLocaleString('en-US', { maximumFractionDigits: 1 }));
  },

  _sandboxControlHtml(node, control, state) {
    const limit = node.limits[control.key];
    if (!limit) return '';
    const value = state.input[control.key];
    const key = this._escapeHtml(control.key);
    return `<label class="sandbox-control" for="sandbox-input-${key}">
      <span class="sandbox-control-heading"><strong>${this._escapeHtml(control.label)}</strong><output id="sandbox-value-${key}">${this._escapeHtml(this._sandboxFormatValue(value, control))}</output></span>
      <input id="sandbox-input-${key}" type="range" min="${limit.min}" max="${limit.max}" step="${limit.step}" value="${value}" oninput="APP.updateSandboxInput('${key}', this.value)">
    </label>`;
  },

  _sandboxWikiBridgeHtml(node) {
    const topics = typeof getSandboxWikiTopics === 'function'
      ? getSandboxWikiTopics(node.id)
      : [];
    if (!topics.length) return '';
    const links = topics.map(topic => {
      const entry = typeof WIKI !== 'undefined' && WIKI ? WIKI[topic] : null;
      const label = entry?.title || formatPrerequisiteLabel(topic);
      return `<button class="sandbox-wiki-topic" type="button" onclick="APP.openConcept('${this._escapeHtml(topic)}')">${this._escapeHtml(label)}</button>`;
    }).join('');
    return `<aside class="sandbox-wiki-bridge" aria-label="Learn the concepts behind this experiment">
      <div class="sandbox-wiki-bridge-copy">
        <span class="sandbox-wiki-kicker">Learn the concept</span>
        <strong>Read the trade-offs, then test them here.</strong>
        <p>Open a short Wiki explanation without losing this node's experiment.</p>
      </div>
      <div class="sandbox-wiki-topics">${links}</div>
    </aside>`;
  },

  _sandboxEmptyHtml(node) {
    const preview = node.flowPreview || ['Input', 'Node', 'Output'];
    const previewLabel = preview.join(' to ');
    return `<div class="sandbox-empty-state">
      <span class="sandbox-empty-kicker">Simulation preview</span>
      <strong>Make a prediction before you run the model.</strong>
      <p>Change one assumption, choose the outcome you expect, then run the experiment to see the causal chain.</p>
      <div class="sandbox-preview-flow" role="img" aria-label="${this._escapeHtml(previewLabel)}">
        ${preview.map((label, index) => `<span class="sandbox-preview-step"><small>${index + 1}</small>${this._escapeHtml(label)}</span>`).join('')}
      </div>
    </div>`;
  },

  _sandboxProblemsHtml(node, situation) {
    const problems = typeof getSandboxLearnerProblems === 'function'
      ? getSandboxLearnerProblems(node.id)
      : [];
    if (!problems.length) return '';
    const focusId = situation.focusProblemId || problems[0].id;
    return `<section class="sandbox-learner-problems-card" aria-labelledby="sandbox-problems-title">
      <div class="sandbox-problems-heading"><div><span class="sandbox-problems-kicker">Answer a real design question</span><h3 id="sandbox-problems-title">What should this experiment help you decide?</h3></div><span class="sandbox-problems-focus">Focus: ${this._escapeHtml(problems.find(problem => problem.id === focusId)?.id || problems[0].id)}</span></div>
      <div class="sandbox-problems-grid">${problems.map(problem => `
        <article class="sandbox-problem${problem.id === focusId ? ' is-focus' : ''}">
          <span class="sandbox-problem-label">${this._escapeHtml(GENERATED_SANDBOX_PROBLEM_SPECS?.[problem.id]?.label || problem.id)}</span>
          <strong>${this._escapeHtml(problem.question)}</strong>
          <p>${this._escapeHtml(problem.explanation)}</p>
        </article>`).join('')}</div>
    </section>`;
  },

  _sandboxProblemEvidenceHtml(node, situation, result) {
    const problems = typeof getSandboxLearnerProblems === 'function'
      ? getSandboxLearnerProblems(node.id)
      : [];
    if (!problems.length || typeof getSandboxProblemEvidence !== 'function') return '';
    const focusId = situation.focusProblemId || problems[0].id;
    const problem = problems.find(item => item.id === focusId) || problems[0];
    const evidence = getSandboxProblemEvidence(node.id, problem.id, result);
    if (!evidence.length) return '';
    return `<section class="sandbox-problem-evidence" aria-labelledby="sandbox-evidence-title">
      <span class="sandbox-problems-kicker">Evidence for your decision</span>
      <h3 id="sandbox-evidence-title">${this._escapeHtml(problem.question)}</h3>
      <p>${this._escapeHtml(problem.explanation)}</p>
      <div class="sandbox-evidence-grid">${evidence.map(item => `
        <div class="sandbox-evidence-item"><span>${this._escapeHtml(item.label)}</span><strong>${this._sandboxFormatMetric(item.value)} <small>${this._escapeHtml(item.unit)}</small></strong><em>${item.source === 'input' ? 'assumption' : 'derived signal'}</em></div>`).join('')}</div>
    </section>`;
  },

  _sandboxSimulationHtml(result) {
    const simulation = result?.simulation;
    if (!simulation) return '';
    const allowedTones = ['neutral', 'healthy', 'watch', 'stress'];
    const tone = allowedTones.includes(result.status) ? result.status : 'neutral';
    const stageList = simulation.stages || [];
    const stages = stageList.map((stage, index) => `
      <div class="sandbox-flow-stage sandbox-flow-tone-${allowedTones.includes(stage.tone) ? stage.tone : 'neutral'}">
        <span class="sandbox-flow-stage-label">${this._escapeHtml(stage.label)}</span>
        <strong class="sandbox-flow-stage-value">${this._escapeHtml(stage.value)} <small>${this._escapeHtml(stage.unit || '')}</small></strong>
        <span class="sandbox-flow-stage-detail">${this._escapeHtml(stage.detail)}</span>
      </div>${index < stageList.length - 1 ? '<span class="sandbox-flow-arrow" aria-hidden="true">→</span>' : ''}`).join('');
    const outcomes = (simulation.outcomes || []).map(outcome => `
      <div class="sandbox-flow-outcome sandbox-flow-tone-${allowedTones.includes(outcome.tone) ? outcome.tone : 'neutral'}">
        <span class="sandbox-flow-outcome-label">${this._escapeHtml(outcome.label)}</span>
        <strong class="sandbox-flow-outcome-value">${this._escapeHtml(outcome.value)} <small>${this._escapeHtml(outcome.unit || '')}</small></strong>
        <span class="sandbox-flow-outcome-detail">${this._escapeHtml(outcome.detail)}</span>
      </div>`).join('');
    return `<section class="sandbox-simulation sandbox-simulation-${tone}" aria-labelledby="sandbox-simulation-title">
      <div class="sandbox-simulation-header">
        <div><span class="sandbox-simulation-kicker">Simulation trace</span><h3 id="sandbox-simulation-title">${this._escapeHtml(simulation.title)}</h3></div>
        <span class="sandbox-simulation-window">${this._escapeHtml(simulation.windowLabel)}</span>
      </div>
      <p class="sandbox-simulation-caption">${this._escapeHtml(simulation.caption)}</p>
      <div class="sandbox-flow-stages" role="img" aria-label="${this._escapeHtml(simulation.ariaLabel)}">${stages}</div>
      <div class="sandbox-flow-outcomes-heading">Branches observed</div>
      <div class="sandbox-flow-outcomes">${outcomes}</div>
      <p class="sandbox-flow-callout"><strong>Why:</strong> ${this._escapeHtml(simulation.callout)}</p>
      <p class="sr-only">${this._escapeHtml(simulation.ariaLabel)}</p>
    </section>`;
  },

  renderSandbox() {
    const state = this._ensureSandboxState();
    const node = getSandboxNode(state.nodeId);
    const situation = node.situations[state.situationIndex] || node.situations[0];
    state.situationIndex = node.situations.indexOf(situation);
    state.situationId = situation.id;
    state.input = node.normalize(state.input || situation.values);

    const nodeSelect = document.getElementById('sandbox-node');
    if (nodeSelect) {
      nodeSelect.innerHTML = SANDBOX_NODE_MODELS.map(model =>
        `<option value="${this._escapeHtml(model.id)}">${this._escapeHtml(model.label)}</option>`
      ).join('');
      nodeSelect.value = node.id;
    }
    const nodeDescription = document.getElementById('sandbox-node-description');
    if (nodeDescription) nodeDescription.textContent = node.description;
    const wikiLinks = document.getElementById('sandbox-wiki-links');
    if (wikiLinks) wikiLinks.innerHTML = this._sandboxWikiBridgeHtml(node);
    const learnerProblems = document.getElementById('sandbox-learner-problems');
    if (learnerProblems) learnerProblems.innerHTML = this._sandboxProblemsHtml(node, situation);

    const situationSelect = document.getElementById('sandbox-situation');
    if (situationSelect) {
      situationSelect.innerHTML = node.situations.map(item =>
        `<option value="${this._escapeHtml(item.id)}">Level ${item.level}: ${this._escapeHtml(item.label)}</option>`
      ).join('');
      situationSelect.value = situation.id;
    }
    const situationDescription = document.getElementById('sandbox-situation-description');
    if (situationDescription) situationDescription.textContent = situation.description;
    const situationObjective = document.getElementById('sandbox-situation-objective');
    if (situationObjective) situationObjective.textContent = situation.objective;

    const controls = document.getElementById('sandbox-controls');
    if (controls) {
      const primaryControls = node.controls.filter(control => !control.advanced);
      const advancedControls = node.controls.filter(control => control.advanced);
      const renderControls = controlsToRender => controlsToRender
        .map(control => this._sandboxControlHtml(node, control, state)).join('');
      controls.innerHTML = `<div class="sandbox-controls-header"><h3>Change the experiment</h3><span>Start with one knob</span></div>
        <div class="sandbox-controls-grid">${renderControls(primaryControls)}</div>
        ${advancedControls.length ? `<details class="sandbox-advanced-controls"><summary>Show advanced assumptions (${advancedControls.length})</summary><div class="sandbox-controls-grid">${renderControls(advancedControls)}</div></details>` : ''}`;
    }

    const question = document.getElementById('sandbox-prediction-question');
    const learnerProblemsForQuestion = typeof getSandboxLearnerProblems === 'function'
      ? getSandboxLearnerProblems(node.id)
      : [];
    const focusProblem = learnerProblemsForQuestion.find(problem => problem.id === situation.focusProblemId)
      || learnerProblemsForQuestion[0];
    if (question) question.textContent = focusProblem?.question || node.predictionQuestion;
    const predictions = document.getElementById('sandbox-predictions');
    if (predictions) {
      predictions.innerHTML = node.predictionOptions.map(option => `
        <label class="sandbox-prediction-option">
          <input type="radio" name="sandbox-prediction" value="${this._escapeHtml(option.id)}"${state.prediction === option.id ? ' checked' : ''} onchange="APP.selectSandboxPrediction(this.value)">
          <span>${this._escapeHtml(option.label)}</span>
        </label>`).join('');
    }
    const error = document.getElementById('sandbox-prediction-error');
    if (error) error.textContent = '';

    const completed = state.completedSituationIds.length;
    const progress = document.getElementById('sandbox-progress-text');
    if (progress) progress.textContent = `${completed} / ${node.situations.length} situations complete`;
    const progressFill = document.getElementById('sandbox-progress-fill');
    if (progressFill) progressFill.style.width = `${completed / node.situations.length * 100}%`;
    const level = document.getElementById('sandbox-current-level');
    if (level) level.textContent = `Level ${situation.level}`;

    const runButton = document.getElementById('sandbox-run-btn');
    if (runButton) runButton.textContent = state.result ? 'Run again' : 'Run experiment';
    const nextButton = document.getElementById('sandbox-next-btn');
    if (nextButton) {
      nextButton.disabled = !state.result;
      nextButton.textContent = state.labComplete ? 'Restart this node lab' : 'Try next situation →';
    }

    const results = document.getElementById('sandbox-results');
    if (results) {
      results.innerHTML = state.result
        ? this._sandboxResultHtml(node, state)
        : this._sandboxEmptyHtml(node);
    }
  },

  _sandboxResultHtml(node, state) {
    const result = state.result;
    const situation = node.situations.find(item => item.id === state.situationId) || node.situations[0];
    const expectedId = getSandboxPredictionBucket(node.id, result.input);
    const expected = node.predictionOptions.find(option => option.id === expectedId);
    const selected = node.predictionOptions.find(option => option.id === result.prediction);
    const matched = result.predictionCorrect;
    const metrics = node.metrics.map(metric => {
      const rawValue = metric.source === 'input' ? result.input[metric.key] : result[metric.key];
      const source = metric.source === 'input' ? 'assumption' : 'derived';
      return `<div class="sandbox-metric"><span>${this._escapeHtml(metric.label)}</span><strong>${this._sandboxFormatMetric(rawValue)} <small>${this._escapeHtml(metric.unit)}</small></strong><em>${source}</em></div>`;
    }).join('');
    const observations = (result.observations || [])
      .map(observation => `<li>${this._escapeHtml(observation)}</li>`).join('');
    const assumptions = (result.assumptions || [])
      .map(assumption => `<li>${this._escapeHtml(assumption)}</li>`).join('');
    return `<article class="sandbox-result-card">
      <div class="sandbox-outcome sandbox-outcome-${this._escapeHtml(result.status)}">
        <div><span class="sandbox-kicker">Model outcome</span><strong>${this._escapeHtml(result.statusLabel)}</strong></div>
        <span class="sandbox-model-tag">Model v${result.modelVersion}</span>
      </div>
      <div class="sandbox-prediction-result ${matched ? 'is-correct' : 'is-incorrect'}">
        <strong>${matched ? '✓ Your prediction matched' : '△ The model took a different path'}</strong>${result.xpGained ? ` <span class="game-xp-badge">+${Number(result.xpGained)} XP</span>` : ''}${result.combo ? ` <span class="game-xp-badge game-combo-badge">🔥 combo ×${Number(result.combo)}</span>` : ''}
        <p>You chose: ${this._escapeHtml(selected?.label || 'Unknown')}<br>Model expected: ${this._escapeHtml(expected?.label || 'Unknown')}</p>
      </div>
      ${state.dirty ? '<p class="sandbox-dirty-note">The controls changed after this run. Run again to evaluate the new assumptions.</p>' : ''}
      ${this._sandboxProblemEvidenceHtml(node, situation, result)}
      ${this._sandboxSimulationHtml(result)}
      <div class="sandbox-metrics">${metrics}</div>
      <h3>What happened</h3>
      <ul class="sandbox-observations">${observations}</ul>
      <p class="sandbox-conclusion"><strong>Teaching takeaway:</strong> ${this._escapeHtml(result.teachingConclusion)}</p>
      <details class="sandbox-assumptions"><summary>Show model assumptions</summary><ul>${assumptions}</ul></details>
    </article>`;
  },

  updateSandboxInput(key, value) {
    const state = this._ensureSandboxState();
    const node = getSandboxNode(state.nodeId);
    if (!node.limits[key]) return;
    state.input = node.normalize({ ...state.input, [key]: value });
    state.dirty = Boolean(state.result);
    const control = node.controls.find(item => item.key === key);
    const output = document.getElementById('sandbox-value-' + key);
    if (output && control) output.textContent = this._sandboxFormatValue(state.input[key], control);
  },

  selectSandboxNode(nodeId) {
    const node = getSandboxNode(nodeId);
    this._sandboxState = this._newSandboxState(node.id);
    if (node.generated) {
      this._sandboxGenerationTopic = node.sourceConcept || '';
      this._setSandboxGenerationStatus('Generated experiment. It uses the app’s bounded educational model.', 'ready');
    } else {
      this._sandboxGenerationTopic = '';
      this._setSandboxGenerationStatus('', '');
    }
    this.renderSandbox();
    const topic = this._conceptForSandboxNode(node);
    if (topic) this.openWiki(topic, { navigate: false });
  },

  selectSandboxSituation(situationId) {
    const state = this._ensureSandboxState();
    const node = getSandboxNode(state.nodeId);
    const index = node.situations.findIndex(situation => situation.id === situationId);
    if (index < 0) return;
    const situation = node.situations[index];
    state.situationIndex = index;
    state.situationId = situation.id;
    state.input = node.normalize(situation.values);
    state.prediction = null;
    state.result = null;
    state.dirty = false;
    this.renderSandbox();
  },

  selectSandboxPrediction(prediction) {
    const state = this._ensureSandboxState();
    const node = getSandboxNode(state.nodeId);
    if (!node.predictionOptions.some(option => option.id === prediction)) return;
    state.prediction = prediction;
    const error = document.getElementById('sandbox-prediction-error');
    if (error) error.textContent = '';
  },

  _recordSandboxRun(nodeId, situationId, correct, completedLab) {
    if (!this.profile) this.loadProfile();
    const stats = this.profile.sandbox || (this.profile.sandbox = {});
    stats.runs = (Number(stats.runs) || 0) + 1;
    if (correct) stats.correctPredictions = (Number(stats.correctPredictions) || 0) + 1;
    stats.currentStreak = correct ? (Number(stats.currentStreak) || 0) + 1 : 0;
    stats.bestStreak = Math.max(Number(stats.bestStreak) || 0, stats.currentStreak);
    stats.lastNodeId = nodeId;
    stats.lastSituationId = situationId;
    if (completedLab) stats.completedLabs = (Number(stats.completedLabs) || 0) + 1;
    this.saveProfile();
  },

  runSandbox() {
    const state = this._ensureSandboxState();
    const node = getSandboxNode(state.nodeId);
    if (!state.prediction) {
      const error = document.getElementById('sandbox-prediction-error');
      if (error) error.textContent = 'Choose the outcome you expect before running the model.';
      return false;
    }
    const result = simulateSandboxNode(node.id, state.input);
    const expected = getSandboxPredictionBucket(node.id, state.input);
    const predictionCorrect = expected === state.prediction;
    const situationWasNew = !state.completedSituationIds.includes(state.situationId);
    if (situationWasNew) state.completedSituationIds.push(state.situationId);
    const completedLab = !state.labComplete
      && state.completedSituationIds.length === node.situations.length;
    if (completedLab) state.labComplete = true;
    state.result = { ...result, prediction: state.prediction, predictionCorrect };
    state.dirty = false;
    this._recordSandboxRun(node.id, state.situationId, predictionCorrect, completedLab);
    const xpGained = this._gameRecordSandboxRun(node, state.situationId, predictionCorrect);
    if (xpGained) state.result.xpGained = xpGained;
    if (predictionCorrect && (this.profile.sandbox?.currentStreak || 0) >= 3) state.result.combo = this.profile.sandbox.currentStreak;
    this._bossAfterSandboxRun(node, state.situationId, predictionCorrect);
    this.renderSandbox();
    this.renderChallengeLadder();
    this._sandboxRunFx(predictionCorrect, xpGained, state.result.combo);
    return true;
  },

  advanceSandboxChallenge() {
    const state = this._ensureSandboxState();
    const node = getSandboxNode(state.nodeId);
    if (state.labComplete) {
      this._sandboxState = this._newSandboxState(node.id);
      this.renderSandbox();
      return true;
    }
    if (!state.result) return false;
    let index = state.situationIndex + 1;
    while (index < node.situations.length
        && state.completedSituationIds.includes(node.situations[index].id)) index++;
    if (index >= node.situations.length) {
      index = node.situations.findIndex(situation => !state.completedSituationIds.includes(situation.id));
    }
    if (index < 0) {
      state.labComplete = true;
      this.renderSandbox();
      return true;
    }
    const situation = node.situations[index];
    state.situationIndex = index;
    state.situationId = situation.id;
    state.input = node.normalize(situation.values);
    state.prediction = null;
    state.result = null;
    state.dirty = false;
    this.renderSandbox();
    return true;
  },

  resetSandbox() {
    const state = this._ensureSandboxState();
    this._sandboxState = this._newSandboxState(state.nodeId);
    this.renderSandbox();
  },

  /* ——— Concept Wiki ——— */

  _escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  _conceptEntries() {
    const seen = new Set();
    const game = this._game?.();
    const added = (game?.customConcepts || [])
      .filter(item => !(WIKI || {})[item.topic])
      .map(item => [item.topic, { topic: item.topic, title: item.title || formatPrerequisiteLabel(item.topic), related_topics: [] }]);
    return [...Object.entries(WIKI || {}), ...added]
      .map(([key, entry]) => ({
        ...entry,
        topic: typeof entry?.topic === 'string' ? entry.topic : key
      }))
      .filter(entry => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.topic))
      .filter(entry => {
        if (seen.has(entry.topic)) return false;
        seen.add(entry.topic);
        return true;
      })
      .sort((a, b) => String(a.title || a.topic).localeCompare(String(b.title || b.topic)));
  },

  _conceptCloudWeight(entry) {
    const catalog = typeof TOPIC_CATALOG !== 'undefined' ? TOPIC_CATALOG[entry.topic] : null;
    const related = Array.isArray(entry.related_topics) ? entry.related_topics.length : 0;
    const prerequisites = Array.isArray(catalog?.prerequisites) ? catalog.prerequisites.length : 0;
    let coverage = 0;
    if (this.profile && typeof this.getTopicScore === 'function') {
      try { coverage = Math.max(0, Math.min(1, Number(this.getTopicScore(entry.topic)) || 0)); } catch (_) {}
    }
    return related + prerequisites + coverage * 4;
  },

  _conceptCloudItem(entry, size, recommended = false) {
    const title = entry.title || formatPrerequisiteLabel(entry.topic);
    const topic = this._escapeHtml(entry.topic);
    const stars = this.conceptStars(entry.topic);
    const starMarks = `<span class="concept-stars concept-stars-${stars}" aria-hidden="true">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>`;
    const state = stars >= 3 ? ' is-mastered' : stars > 0 ? ' is-started' : '';
    const label = `Open ${title} concept, ${stars} of 3 stars${recommended ? ', recommended next' : ''}`;
    return `<button class="concept-cloud-item concept-cloud-size-${size}${state}${recommended ? ' is-recommended' : ''}" type="button" role="listitem" data-topic="${topic}" data-stars="${stars}" aria-label="${this._escapeHtml(label)}" onclick="APP.openConcept('${topic}')">${this._escapeHtml(title)}${starMarks}</button>`;
  },

  /* Partition a flat, alphabetized entry list into authored categories in the
     display order defined by CONCEPT_CATEGORY_ORDER. Unknown categories (and
     the "Other" fallback) sort alphabetically after the authored order. */
  _orderedConceptGroups(entries) {
    const groups = new Map();
    entries.forEach((entry, index) => {
      const category = typeof isCustomConcept === 'function' && isCustomConcept(this._game?.(), entry.topic)
        ? MY_CONCEPTS_WORLD
        : typeof conceptCategory === 'function'
          ? conceptCategory(entry.topic)
          : 'Other';
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category).push({ entry, index });
    });
    const authoredOrder = typeof CONCEPT_CATEGORY_ORDER !== 'undefined'
      ? CONCEPT_CATEGORY_ORDER
      : [];
    const myWorld = typeof MY_CONCEPTS_WORLD !== 'undefined' ? MY_CONCEPTS_WORLD : null;
    return [...groups.keys()].sort((a, b) => {
      if (a === myWorld || b === myWorld) return a === myWorld ? 1 : -1;
      const aIndex = authoredOrder.indexOf(a);
      const bIndex = authoredOrder.indexOf(b);
      if (aIndex !== -1 && bIndex !== -1) return aIndex - bIndex;
      if (aIndex !== -1) return -1;
      if (bIndex !== -1) return 1;
      return a.localeCompare(b);
    }).map(category => ({ category, items: groups.get(category) }));
  },

  renderConceptCloud() {
    const cloud = document.getElementById('concept-cloud');
    if (!cloud) return;
    const entries = this._conceptEntries();
    const count = document.getElementById('concept-cloud-count');
    if (count) count.textContent = `${entries.length} concept${entries.length === 1 ? '' : 's'}`;
    if (!entries.length) {
      cloud.innerHTML = '<p class="concept-cloud-empty">No concepts are available yet. Add a Wiki entry to begin exploring.</p>';
      return;
    }
    const weights = entries.map(entry => this._conceptCloudWeight(entry));
    const minimum = Math.min(...weights);
    const maximum = Math.max(...weights);
    const sizeFor = index => maximum === minimum
      ? 3
      : 1 + Math.round((weights[index] - minimum) / (maximum - minimum) * 4);

    const recommended = this.recommendedConcept();
    const banner = document.getElementById('concept-recommended');
    if (banner) {
      if (recommended) {
        const name = this._escapeHtml(formatPrerequisiteLabel(recommended));
        banner.innerHTML = `<span>Recommended next: <strong>${name}</strong></span><button class="btn btn-sm btn-primary" type="button" onclick="APP.openConcept('${this._escapeHtml(recommended)}')">▶ Play ${name}</button>`;
        banner.classList.remove('hidden');
      } else {
        banner.innerHTML = '';
        banner.classList.add('hidden');
      }
    }
    const view = this._currentMapView();
    for (const [id, value] of [['map-view-area', 'area'], ['map-view-path', 'path']]) {
      const button = document.getElementById(id);
      if (button?.setAttribute) button.setAttribute('aria-pressed', String(view === value));
    }
    const intro = document.getElementById('concept-cloud-intro');
    if (intro) {
      intro.textContent = view === 'path'
        ? 'The drill topics in prerequisite order, from foundations up. Each shows your stars, card mastery, what to know first, and what it leads to. Nothing is locked.'
        : 'Concepts are grouped by area. Larger words reflect connections and study coverage as a discovery hint, not a ranking or a gate.';
    }
    if (view === 'path') {
      cloud.innerHTML = this._learningPathHtml();
      return;
    }
    cloud.innerHTML = this._orderedConceptGroups(entries).map(({ category, items }) => {
      const label = this._escapeHtml(category);
      const slug = category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const buttons = items.map(({ entry, index }) => this._conceptCloudItem(entry, sizeFor(index), entry.topic === recommended)).join('');
      const earned = items.reduce((sum, { entry }) => sum + this.conceptStars(entry.topic), 0);
      const mastered = items.filter(({ entry }) => this.conceptStars(entry.topic) >= 3).length;
      return `<section class="concept-group" aria-labelledby="concept-group-${slug}">
        <h3 class="concept-group-heading" id="concept-group-${slug}">${label} <span class="concept-group-count">${items.length}</span><span class="concept-group-stars" title="${mastered} mastered">★ ${earned}/${items.length * 3}</span></h3>
        ${this._bossMapHtml(category)}
        <div class="concept-group-items" role="list" aria-label="${label} concepts">${buttons}</div>
      </section>`;
    }).join('');
  },

  /* ——— Design Decisions reference ——— */

  showDesignDecisions() {
    this._navigate('design-decisions');
    this.showScreen('design-decisions');
    this.renderDesignDecisions();
  },

  showDesignDecision(id) {
    const decision = this._designDecisionById(id);
    if (!decision) return this.showDesignDecisions();
    this._navigate('design-decision/' + encodeURIComponent(decision.id));
    this.showScreen('design-decision');
    this.renderDesignDecision(decision.id);
  },

  _designDecisionById(id) {
    const decisions = Array.isArray(DESIGN_DECISIONS) ? DESIGN_DECISIONS : [];
    return decisions.find(decision => decision && decision.id === id) || null;
  },

  _routeDesignDecisionId() {
    const hash = String(window.location.hash || '');
    const prefix = '#/design-decision/';
    if (!hash.startsWith(prefix)) return '';
    const encoded = hash.slice(prefix.length).split('/')[0];
    if (!encoded) return '';
    try {
      return decodeURIComponent(encoded);
    } catch (_) {
      return '';
    }
  },

  renderDesignDecisions() {
    const list = document.getElementById('design-decisions-list');
    if (!list) return;
    const decisions = Array.isArray(DESIGN_DECISIONS) ? DESIGN_DECISIONS : [];
    if (!decisions.length) {
      list.innerHTML = '<p class="concept-cloud-empty">No design decisions are available yet.</p>';
      return;
    }
    list.innerHTML = decisions.map((decision, index) => this._decisionIndexHtml(decision, index + 1)).join('');
  },

  _decisionIndexHtml(decision, index) {
    const title = this._escapeHtml(decision.title);
    const question = this._escapeHtml(decision.question);
    const id = this._escapeHtml(decision.id);
    const open = `APP.showDesignDecision('${id}')`;
    return `<article class="decision-card decision-card-link" role="link" tabindex="0"
      aria-label="Open ${title}" onclick="${open}"
      onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();${open}}">
      <header class="decision-card-header">
        <span class="decision-index" aria-hidden="true">${index}</span>
        <div>
          <h2>${title}</h2>
          <p class="decision-question">${question}</p>
        </div>
      </header>
      <p class="decision-view">View decision →</p>
    </article>`;
  },

  renderDesignDecision(id) {
    const container = document.getElementById('design-decision-content');
    const decision = this._designDecisionById(id);
    if (!container) return;
    if (!decision) {
      this.showDesignDecisions();
      return;
    }
    const decisions = Array.isArray(DESIGN_DECISIONS) ? DESIGN_DECISIONS : [];
    const index = Math.max(0, decisions.findIndex(entry => entry && entry.id === decision.id)) + 1;
    container.innerHTML = this._decisionDetailHtml(decision, index);
  },

  _decisionDetailHtml(decision, index) {
    const title = this._escapeHtml(decision.title);
    const question = this._escapeHtml(decision.question);
    const context = decision.context
      ? `<p class="decision-context">${this._escapeHtml(decision.context)}</p>`
      : '';
    const options = Array.isArray(decision.options) ? decision.options : [];
    const criteria = Array.isArray(decision.criteria) ? decision.criteria : [];
    const cells = Array.isArray(decision.cells) ? decision.cells : [];
    const headRow = `<tr><th scope="col">Criterion</th>${options.map(option => `<th scope="col">${this._escapeHtml(option)}</th>`).join('')}</tr>`;
    const bodyRows = criteria.map((criterion, rowIndex) => {
      const row = Array.isArray(cells[rowIndex]) ? cells[rowIndex] : [];
      return `<tr><th scope="row">${this._escapeHtml(criterion)}</th>${options.map((_option, colIndex) => `<td>${this._escapeHtml(row[colIndex] ?? '')}</td>`).join('')}</tr>`;
    }).join('');

    const conceptLinks = (Array.isArray(decision.relatedConcepts) ? decision.relatedConcepts : [])
      .filter(topic => (WIKI || {})[topic])
      .map(topic => {
        const label = this._escapeHtml((WIKI || {})[topic].title || formatPrerequisiteLabel(topic));
        const t = this._escapeHtml(topic);
        return `<button class="btn btn-sm btn-outline decision-link-btn" type="button" onclick="APP.openConcept('${t}')">📚 ${label}</button>`;
      }).join('');

    const practiceLinks = (Array.isArray(decision.practiceTopics) ? decision.practiceTopics : [])
      .filter(topic => (typeof TOPIC_CATALOG !== 'undefined' ? TOPIC_CATALOG[topic] : false))
      .map(topic => {
        const label = this._escapeHtml(formatPrerequisiteLabel(topic));
        const t = this._escapeHtml(topic);
        return `<button class="btn btn-sm btn-outline decision-link-btn" type="button" onclick="APP.startTopicSession('${t}')">🃏 ${label}</button>`;
      }).join('');

    const related = (conceptLinks || practiceLinks)
      ? `<div class="decision-related">
          ${conceptLinks ? `<div class="decision-related-group"><p class="decision-label">Read the concepts</p><div class="decision-links">${conceptLinks}</div></div>` : ''}
          ${practiceLinks ? `<div class="decision-related-group"><p class="decision-label">Practice the flashcards</p><div class="decision-links">${practiceLinks}</div></div>` : ''}
        </div>`
      : '';

    return `<article class="decision-card">
      <header class="decision-card-header">
        <span class="decision-index" aria-hidden="true">${index}</span>
        <div>
          <h2>${title}</h2>
          <p class="decision-question">${question}</p>
        </div>
      </header>
      ${context}
      <div class="decision-table-wrap">
        <table class="decision-table">
          <thead>${headRow}</thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>
      <div class="decision-outcome">
        <p class="decision-label">Decision</p>
        <p class="decision-text">${this._escapeHtml(decision.decision)}</p>
        <p class="decision-label">Rationale</p>
        <p class="decision-text">${this._escapeHtml(decision.rationale)}</p>
      </div>
      ${related}
    </article>`;
  },

  showConceptLab({ navigate = true, view } = {}) {
    if (view) {
      this._mapView = view === 'path' ? 'path' : 'area';
      try { localStorage.setItem('decked.mapView', this._mapView); } catch (_) {}
    }
    if (this._boss && ['won', 'lost'].includes(this._boss.stage)) this._boss = null;
    if (navigate) this._navigate('concepts');
    this.showScreen('concepts');
    this.renderConceptCloud();
    const status = document.getElementById('concept-prewarm-status');
    if (status) status.textContent = 'Sandbox experiments are prepared in the background. A missing one will be generated when you open it.';
  },

  openConcept(topic, { navigate = true } = {}) {
    const normalized = typeof normalizeConceptName === 'function' ? normalizeConceptName(topic) : String(topic || '').trim();
    const selectedTopic = (typeof matchWikiTopic === 'function' ? matchWikiTopic(topic) : null)
      || normalized
      || this._activeWikiTopic
      || Object.keys(WIKI || {})[0]
      || '';
    if (!selectedTopic) return this.showConceptLab({ navigate });
    if (navigate) this._navigate('concept/' + encodeURIComponent(selectedTopic));
    if (typeof getSandboxModelsForWikiTopic === 'function'
        && !getSandboxModelsForWikiTopic(selectedTopic).length) {
      this._loadCachedGeneratedSandbox(selectedTopic);
    }
    const relatedModels = typeof getSandboxModelsForWikiTopic === 'function'
      ? getSandboxModelsForWikiTopic(selectedTopic)
      : [];
    if (typeof getSandboxNode === 'function') {
      this._ensureConceptLabNode(relatedModels.length ? selectedTopic : '');
    }
    this.showScreen('concept');
    this._renderBossBanner();
    this.renderWikiSidebar();
    if (typeof getSandboxNode === 'function') this.renderSandbox();
    this.openWiki(selectedTopic, { navigate: false });

    const generatedModel = relatedModels.find(model => model.generated);
    if (generatedModel) {
      this._sandboxGenerationTopic = selectedTopic;
      this._setSandboxGenerationStatus('Generated experiment ready. It uses the app’s bounded educational model.', 'ready');
      return;
    }
    if (!relatedModels.length) {
      this._sandboxGenerationTopic = selectedTopic;
      this._setSandboxGenerationStatus('Generating a bounded experiment for this concept…', 'loading');
      return this._ensureGeneratedSandboxForTopic(selectedTopic)
        .then(model => {
          if (!model || this._activeWikiTopic !== selectedTopic) return model;
          const activeState = this._sandboxState;
          const preserveExperiment = Boolean(activeState?.result || activeState?.dirty);
          if (!preserveExperiment) this._sandboxState = this._newSandboxState(model.id);
          this._setSandboxGenerationStatus(
            preserveExperiment
              ? 'Generated experiment ready — choose it from Node model to try it without losing this run.'
              : 'Generated experiment ready. It uses the app’s bounded educational model.',
            'ready'
          );
          this.renderSandbox();
          this.openWiki(selectedTopic, { navigate: false });
          return model;
        })
        .catch(error => {
          if (this._activeWikiTopic !== selectedTopic) return null;
          console.error('Sandbox generation failed for', selectedTopic, error);
          this._setSandboxGenerationStatus(
            'A concept-specific experiment is unavailable right now. The reviewed Sandbox catalog is still available.',
            'error'
          );
          this.renderSandbox();
          return null;
        });
    }
    this._sandboxGenerationTopic = '';
    this._setSandboxGenerationStatus('', '');
  },

  /* Legacy Wiki links now land on the Concept Lab child page. */
  showWiki(topic) {
    return topic ? this.openConcept(topic) : this.showConceptLab();
  },

  renderWikiSidebar() {
    const sidebar = document.getElementById('wiki-sidebar');
    if (!sidebar) return;
    const active = this._activeWikiTopic || '';
    const entries = this._conceptEntries();
    if (!entries.length) {
      sidebar.innerHTML = '';
      return;
    }
    sidebar.innerHTML = this._orderedConceptGroups(entries).map(({ category, items }) => {
      const label = this._escapeHtml(category);
      const slug = category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const buttons = items.map(({ entry }) => {
        const title = entry.title || formatPrerequisiteLabel(entry.topic);
        return `<button class="wiki-topic${entry.topic === active ? ' active' : ''}" data-topic="${this._escapeHtml(entry.topic)}" onclick="APP.openConcept('${this._escapeHtml(entry.topic)}')">${this._escapeHtml(title)}</button>`;
      }).join('');
      return `<div class="wiki-group" role="group" aria-labelledby="wiki-group-${slug}">
        <h4 class="wiki-group-heading" id="wiki-group-${slug}">${label} <span class="wiki-group-count">${items.length}</span></h4>
        <div class="wiki-group-items">${buttons}</div>
      </div>`;
    }).join('');
  },

  /* Lazy wiki: fetch a missing entry from /api/wiki, merge it into WIKI so
     the sidebar and links pick it up, and return it. */
  _wikiStorageKey(topic) {
    return `sdf_wiki_${topic}`;
  },

  async _ensureWiki(topic) {
    if ((WIKI || {})[topic]) return WIKI[topic];
    try {
      const stored = JSON.parse(localStorage.getItem(this._wikiStorageKey(topic)) || 'null');
      if (stored && stored.topic === topic) {
        WIKI[topic] = stored;
        return stored;
      }
    } catch (_) { /* unreadable local copy — fetch below */ }
    const response = await fetch(`${SERVER_BASE}/api/wiki?topic=${encodeURIComponent(topic)}`, { headers: apiHeaders() });
    if (response.status === 403) {
      this.showProNotice('wiki');
      const error = new Error('Fresh wiki entries require Pro');
      error.code = 'pro_required';
      throw error;
    }
    if (response.status === 429) {
      const quotaBody = await response.json().catch(() => ({}));
      if (quotaBody.code === 'quota_exceeded') this.showQuotaNotice('wiki');
      const error = new Error(`wiki fetch failed with ${response.status}`);
      error.code = quotaBody.code === 'quota_exceeded' ? 'quota_exceeded' : 'rate_limited';
      throw error;
    }
    if (!response.ok) throw new Error(`wiki fetch failed with ${response.status}`);
    const entry = await response.json();
    if (!entry || !entry.topic || entry.topic !== topic) throw new Error('wiki server returned an invalid entry');
    WIKI[topic] = entry;
    return entry;
  },

  openWiki(topic, { navigate = true } = {}) {
    const el = document.getElementById('wiki-content');
    if (!el) return;
    this._activeWikiTopic = topic;
    if (navigate) this._navigate('concept/' + encodeURIComponent(topic));
    document.querySelectorAll('.wiki-topic').forEach(button =>
      button.classList.toggle('active', button.dataset.topic === topic)
    );
    el.innerHTML = '<p>Loading wiki entry…</p>';
    this._ensureWiki(topic)
      .then(entry => {
        el.innerHTML = this._wikiEntryHtml(entry);
        this._gameMarkRead(entry?.topic || topic);
        this.renderWikiSidebar();
      })
      .catch(error => {
        console.error('Wiki render failed for', topic, error);
        el.innerHTML = `<p>No wiki entry yet for ${this._escapeHtml(formatPrerequisiteLabel(topic))}.</p>`;
      });
  },

  async openWikiModal(topic) {
    const modal = document.getElementById('wiki-modal');
    const body = document.getElementById('wiki-modal-body');
    if (!modal || !body) return;
    body.innerHTML = '<p>Loading wiki entry…</p>';
    modal.classList.remove('hidden');
    try {
      const entry = await this._ensureWiki(topic);
      body.innerHTML = this._wikiEntryHtml(entry);
      this._gameMarkRead(entry?.topic || topic);
      this.renderWikiSidebar();
    } catch (error) {
      console.error('Wiki render failed for', topic, error);
      body.innerHTML = `<p>Wiki entry not available yet for ${this._escapeHtml(formatPrerequisiteLabel(topic))}.</p>`;
    }
  },

  closeWikiModal() {
    const modal = document.getElementById('wiki-modal');
    if (modal) modal.classList.add('hidden');
  },

  /* Inline know-first link: opens the wiki modal. The name is first resolved
     against existing concepts via cheap matching so "Database" / "Databases"
     land on the same entry; unresolved concepts are still clickable — the
     entry is generated lazily (or shown as unavailable if the server cannot
     produce it). */
  _wikiLink(topic) {
    const canonical = matchWikiTopic(topic) || normalizeConceptName(topic);
    const entry = (WIKI || {})[canonical];
    const open = `event.stopPropagation();APP.openWikiModal('${this._escapeHtml(canonical)}')`;
    const label = this._escapeHtml(entry ? entry.title : formatPrerequisiteLabel(canonical));
    return `<span class="wiki-link${entry ? '' : ' wiki-link-pending'}" role="link" tabindex="0" data-topic="${this._escapeHtml(canonical)}" onclick="${open}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();${open}}">${label}</span>`;
  },

  /* Where a drill topic sits on the learning path: what to know first, what
     it leads to, and card mastery, with a practice action. */
  _conceptPathHtml(topic) {
    const links = this._topicPathLinks(topic);
    if (!links) return '';
    const mastery = this._topicCardMastery(topic);
    const list = topics => topics.map(item => this._wikiLink(item)).join('');
    const title = this._escapeHtml(TOPIC_CATALOG[topic].label);
    return `<aside class="concept-path" aria-label="${title} on the learning path">
      <span class="wiki-lab-kicker">On the learning path</span>
      <p class="concept-path-mastery">${mastery === null ? 'No cards answered yet' : `Card mastery ${mastery}%`}</p>
      <p class="concept-path-row"><span>Know first</span>${links.knowFirst.length ? `<span class="wiki-related">${list(links.knowFirst)}</span>` : '<em>Start here</em>'}</p>
      <p class="concept-path-row"><span>Leads to</span>${links.leadsTo.length ? `<span class="wiki-related">${list(links.leadsTo)}</span>` : '<em>Advanced endpoint</em>'}</p>
      <div class="concept-path-actions">
        <button class="btn btn-sm btn-outline" type="button" onclick="APP.startTopicSession('${this._escapeHtml(topic)}')">🃏 Practice ${title} cards</button>
        <button class="btn btn-sm btn-outline" type="button" onclick="APP.showLearningPath()">🧭 See the learning path</button>
      </div>
    </aside>`;
  },

  _wikiEntryHtml(entry) {
    const pathBlock = this._conceptPathHtml(entry.topic);
    const practiceAdded = !pathBlock && typeof isCustomConcept === 'function' && isCustomConcept(this._game?.(), entry.topic)
      ? `<p class="concept-added-practice"><button class="btn btn-sm btn-outline" type="button" onclick="APP.startTopicSession('${this._escapeHtml(entry.topic)}')">🃏 Practice ${this._escapeHtml(entry.title || entry.topic)} cards</button></p>`
      : '';
    const related = (entry.related_topics || [])
      .map(t => this._wikiLink(t))
      .join('');
    const sandboxModels = typeof getSandboxModelsForWikiTopic === 'function'
      ? getSandboxModelsForWikiTopic(entry.topic)
      : [];
    const sandboxActions = sandboxModels.length
      ? sandboxModels.map(model => `<button class="btn btn-sm btn-primary" type="button" onclick="APP.showSandbox('${this._escapeHtml(model.id)}')">Try ${this._escapeHtml(model.label)} →</button>`).join('')
      : '<button class="btn btn-sm btn-primary" type="button" onclick="APP.showSandbox()">Browse Concept Sandbox →</button>';
    const sandboxDescription = sandboxModels.length
      ? `Apply ${this._escapeHtml(entry.title)} to a bounded node experiment, then return here for the explanation.`
      : 'A concept-specific bounded experiment will be generated when you open this topic. The reviewed Sandbox catalog remains available while it loads.';
    const sandboxCallout = `<aside class="wiki-lab-callout"><span class="wiki-lab-kicker">Learn ↔ experiment</span><strong>Put this concept under pressure</strong><p>${sandboxDescription}</p><div class="wiki-lab-actions">${sandboxActions}</div></aside>`;
    return `
      <h2>${this._escapeHtml(entry.title)}</h2>
      <p class="wiki-summary">${this._escapeHtml(entry.summary)}</p>
      <h3>Why it matters</h3>
      <p>${this._escapeHtml(entry.why_it_matters)}</p>
      <h3>Key points</h3>
      <ul>${(entry.key_points || []).map(point => `<li>${this._escapeHtml(point)}</li>`).join('')}</ul>
      <h3>Common pitfalls</h3>
      <ul>${(entry.common_pitfalls || []).map(pitfall => `<li>${this._escapeHtml(pitfall)}</li>`).join('')}</ul>
      ${related ? `<h3>Related concepts</h3><div class="wiki-related">${related}</div>` : ''}
      ${pathBlock}
      ${practiceAdded}
      <p class="concept-learn"><button class="btn btn-sm btn-outline" type="button" onclick="APP.startGoalForConcept('${this._escapeHtml(entry.topic)}')">🎯 Learn this from the ground up</button></p>
      ${sandboxCallout}`;
  },

  /* ——— Radar Chart (Canvas) ——— */

  drawRadarChart() {
    const canvas = document.getElementById('radar-canvas');
    if (!canvas) return;
    const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (!ctx) return;
    const availableWidth = canvas.parentElement?.clientWidth || 300;
    const size = Math.max(220, Math.min(360, availableWidth - 24));
    canvas.width = size;
    canvas.height = size;
    const cx = size / 2, cy = size / 2, r = size * 0.35;
    const topics = ['caching', 'queues', 'databases', 'consensus', 'api-design', 'loadbalancing'];
    const labels = { caching: 'Cache', queues: 'Queue', databases: 'DB', consensus: 'Consensus', 'api-design': 'API', loadbalancing: 'LB' };
    const n = topics.length;
    const labelColor = globalThis.getComputedStyle?.(canvas).getPropertyValue('--muted-text').trim() || '#666';
    ctx.clearRect(0, 0, size, size);

    // background grid
    for (let ring = 1; ring <= 5; ring++) {
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const angle = (Math.PI * 2 * i / n) - Math.PI / 2;
        const x = cx + Math.cos(angle) * r * ring / 5;
        const y = cy + Math.sin(angle) * r * ring / 5;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = '#ddd'; ctx.lineWidth = 0.5; ctx.stroke();
    }

    // data polygon
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = topics[i % n];
      // A topic nobody practiced has no score yet, only a neutral start value.
      const score = this.profile.topicScores?.[t] ? Math.max(0, Math.min(1, Number(this.getTopicScore(t)) || 0)) : 0;
      const angle = (Math.PI * 2 * i / n) - Math.PI / 2;
      const x = cx + Math.cos(angle) * r * score;
      const y = cy + Math.sin(angle) * r * score;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.fillStyle = 'rgba(57, 73, 171, 0.15)'; ctx.fill();
    ctx.strokeStyle = '#3949ab'; ctx.lineWidth = 2; ctx.stroke();

    // labels
    for (let i = 0; i < n; i++) {
      const angle = (Math.PI * 2 * i / n) - Math.PI / 2;
      const lx = cx + Math.cos(angle) * (r + 20);
      const ly = cy + Math.sin(angle) * (r + 20);
      ctx.fillStyle = labelColor; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(labels[topics[i]], lx, ly);
    }
  },

  /* ——— Bookmarks ——— */

  toggleBookmark(cardId) {
    const bm = JSON.parse(localStorage.getItem('sdf_bookmarks') || '[]');
    const idx = bm.indexOf(cardId);
    if (idx >= 0) bm.splice(idx, 1); else bm.push(cardId);
    localStorage.setItem('sdf_bookmarks', JSON.stringify(bm));
    let snapshots = {};
    try { snapshots = JSON.parse(localStorage.getItem('sdf_bookmark_cards') || '{}'); } catch (_) {}
    if (bm.includes(cardId) && this.currentCard?.id === cardId) snapshots[cardId] = this._cardSnapshot(this.currentCard);
    if (!bm.includes(cardId)) delete snapshots[cardId];
    localStorage.setItem('sdf_bookmark_cards', JSON.stringify(snapshots));
    this.renderBookmarks();
  },

  isBookmarked(cardId) { return JSON.parse(localStorage.getItem('sdf_bookmarks') || '[]').includes(cardId); },

  renderBookmarks() {
    const el = document.getElementById('bookmark-list');
    if (!el) return;
    const bm = JSON.parse(localStorage.getItem('sdf_bookmarks') || '[]');
    if (bm.length === 0) { el.innerHTML = '<p style="color:var(--muted);font-size:0.85rem;">No bookmarked cards yet. Use the ★ button during a session to save one.</p>'; return; }
    let snapshots = {};
    try { snapshots = JSON.parse(localStorage.getItem('sdf_bookmark_cards') || '{}'); } catch (_) {}
    const cached = this._loadCachedKeys();
    const cards = bm.map(id => snapshots[id] ? { ...snapshots[id], id }
      : this._resolveCardContent(id) || cached.find(card => card.id === id)).filter(Boolean);
    if (!cards.length) { el.textContent = 'Saved card content is unavailable in this browser.'; return; }
    el.innerHTML = cards.map(c => `<div class="bookmark-item"><strong>${escHtml(this._cardTopicLabel(c))}</strong>: ${escHtml(c.scenario)}</div>`).join('');
  },

  /* ——— Search / Filter ——— */

  filterCards() {
    const query = document.getElementById('search-input')?.value?.toLowerCase().trim() || '';
    const diffFilter = parseInt(document.getElementById('diff-filter')?.value) || 0;
    const topicFilter = document.getElementById('topic-filter')?.value || '';
    let results = this._bundledPracticeCards();
    if (query) results = results.filter(c => c.scenario.toLowerCase().includes(query) || c.topic.includes(query));
    if (diffFilter) results = results.filter(c => c.difficulty === diffFilter);
    if (topicFilter) results = results.filter(c => c.topic === topicFilter);
    document.getElementById('search-results').innerHTML = results.length === 0
      ? '<p style="color:var(--muted);font-size:0.85rem;">No matching cards.</p>'
      : results.slice(0, 20).map(c => `<div class="search-item"><strong>${escHtml(this._cardTopicLabel(c))}</strong> <span class="difficulty-mark">★${c.difficulty}</span>: ${escHtml(c.scenario)}</div>`).join('');
  },

  /* ——— Session Resume ——— */

  _resumeStorageKey(identity = this._profileIdentity() || this._profileSyncIdentity || this.profile?.userId) {
    return `sdf_resume_${encodeURIComponent(identity || 'local')}`;
  },

  _saveSessionState() {
    if (this.sessionCards.length > 0 && this.sessionIndex < this.sessionCards.length) {
      localStorage.setItem(this._resumeStorageKey(this._sessionOwner || undefined), JSON.stringify({ cards: this.sessionCards, index: this.sessionIndex + (this._confidenceSubmitted ? 1 : 0), start: this.sessionStart, quickReview: Boolean(this._quickReview), quickTimer: this._quickTimer, attempts: this._sessionAttempts || [], results: this._sessionResults || {} }));
    } else {
      localStorage.removeItem(this._resumeStorageKey(this._sessionOwner || undefined));
    }
  },

  resumeSession() {
    if (!this._canPractice()) return false;
    const raw = localStorage.getItem(this._resumeStorageKey());
    if (!raw) return false;
    try {
      const state = JSON.parse(raw);
      const savedCards = Array.isArray(state.cards) ? state.cards : [];
      const savedIndex = Number.isInteger(state.index) ? state.index : 0;
      let resumeIndex = 0;
      const cards = [];
      savedCards.forEach((candidate, index) => {
        const card = normalizeCardPrerequisites(candidate);
        if (!hasUsableCorrectOptionWiring(card)
            || hasDegenerateLinearOptionTopology(card)) return;
        if (index < savedIndex) resumeIndex++;
        cards.push(card);
      });
      if (!cards.length || resumeIndex >= cards.length) {
        localStorage.removeItem(this._resumeStorageKey());
        return false;
      }
      this.sessionCards = cards;
      this.sessionIndex = resumeIndex;
      this.sessionStart = state.start || Date.now();
      this._sessionAttempts = Array.isArray(state.attempts) ? state.attempts : [];
      this._sessionResults = state.results || {};
      this._retriedCardIds = new Set(cards.filter(card => card.retry).map(card => card.id));
      this._nextCard = null;
      this._quickReview = Boolean(state.quickReview);
      this._quickTimer = Number.isFinite(state.quickTimer) ? Math.max(0, state.quickTimer) : 120;
      this._startTimer();
      this.showCard();
      this.showScreen('session');
      return true;
    } catch { return false; }
  },

  /* ——— Auto-Calibrate Difficulty ——— */

  autoCalibrate() {
    const cards = this._bundledPracticeCards();
    for (const card of cards) {
      const review = this.getCardReview(card.id);
      if (review.timesReviewed >= 3) {
        const accuracy = review.timesCorrect / review.timesReviewed;
        // If accuracy > 80% and difficulty < 5, increase difficulty
        if (accuracy > 0.8 && card.difficulty < 5) card.difficulty = Math.min(5, card.difficulty + 1);
        if (accuracy < 0.4 && card.difficulty > 1) card.difficulty = Math.max(1, card.difficulty - 1);
      }
    }
    this.renderDeckStats();
  },

  /* ——— High Contrast Mode ——— */

  toggleContrast() {
    const el = document.documentElement;
    const isHigh = el.getAttribute('data-theme') === 'high-contrast';
    if (isHigh) {
      el.setAttribute('data-theme', localStorage.getItem('sdf_theme') === 'dark' ? 'dark' : '');
      localStorage.setItem('sdf_contrast', 'normal');
    } else {
      el.setAttribute('data-theme', 'high-contrast');
      localStorage.setItem('sdf_contrast', 'high');
    }
  },

  /* ——— Feedback ——— */

  revealSample() {
    const answer = document.getElementById('sample-answer');
    const template = document.getElementById('sample-answer-template');
    const button = document.getElementById('sample-reveal');
    if (!answer || !template || !button) return;
    if (!answer.childNodes.length) answer.append(template.content.cloneNode(true));
    answer.hidden = !answer.hidden;
    button.setAttribute('aria-expanded', String(!answer.hidden));
    button.textContent = answer.hidden ? 'Reveal the trade-off' : 'Hide the trade-off';
  },

  reportExplanation(card = this.currentCard) {
    this.openFeedbackModal();
    document.getElementById('feedback-category').value = 'content';
    document.getElementById('feedback-title').value = `Explanation concern: ${card?.title || 'study card'}`.slice(0, 120);
    document.getElementById('feedback-text').value = `Card ID: ${card?.id || 'unknown'}\nScenario: ${card?.scenario || ''}\n\nWhat seems incorrect, and why?\n`;
    document.getElementById('feedback-text').focus();
  },

  openFeedbackModal() {
    const modal = document.getElementById('feedback-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    const titleEl = document.getElementById('feedback-title');
    if (titleEl) titleEl.focus();
    loadFeedbackConfig().then(() => renderTurnstile());
  },

  closeFeedbackModal() {
    const modal = document.getElementById('feedback-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    const status = document.getElementById('feedback-status');
    if (status) status.textContent = '';
    resetTurnstile(true);
  },

  async submitFeedback(event) {
    if (event?.preventDefault) event.preventDefault();
    const titleEl = document.getElementById('feedback-title');
    const textEl = document.getElementById('feedback-text');
    const statusEl = document.getElementById('feedback-status');
    const submitEl = document.getElementById('feedback-submit');
    if (!titleEl || !textEl || !statusEl) return false;
    const title = (titleEl.value || '').trim();
    const details = (textEl.value || '').trim();
    if (!title || !details) {
      statusEl.textContent = 'Please fill in both a title and details.';
      statusEl.style.color = 'var(--danger)';
      return false;
    }
    if (feedbackSiteKey && !turnstileToken) {
      statusEl.textContent = 'Complete the verification challenge before submitting.';
      statusEl.style.color = 'var(--danger)';
      return false;
    }
    if (submitEl) {
      submitEl.disabled = true;
      submitEl.textContent = 'Submitting...';
    }
    statusEl.textContent = '';
    try {
      const category = document.getElementById('feedback-category')?.value || 'other';
      const contact = document.getElementById('feedback-contact')?.value || '';
      const response = await fetch(`${SERVER_BASE}/api/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          title,
          details,
          contact,
          pagePath: window.location.pathname || '/',
          userId: getOrCreateDeviceId(),
          turnstileToken
        })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        statusEl.textContent = body.error || 'Could not submit feedback. Please try again.';
        statusEl.style.color = 'var(--danger)';
        return false;
      }
      statusEl.textContent = body.issueUrl
        ? 'Thanks — your feedback was filed as an issue in the project repo.'
        : 'Thanks — your feedback was recorded and will be reviewed.';
      statusEl.style.color = 'var(--success)';
      titleEl.value = '';
      textEl.value = '';
      resetTurnstile(false);
      return true;
    } catch (_) {
      statusEl.textContent = 'Network error — check your connection and try again.';
      statusEl.style.color = 'var(--danger)';
      return false;
    } finally {
      if (submitEl) {
        submitEl.disabled = false;
        submitEl.textContent = 'Submit';
      }
    }
  },

  /* ——— Accounts & Pro ——— */

  signInGithub() {
    if (!supabaseClient) return;
    if (IS_NATIVE_APP) return signInGithubNative();
    supabaseClient.auth.signInWithOAuth({ provider: 'github', redirectTo: getOAuthRedirectUrl() });
  },

  signOut() {
    if (supabaseClient) supabaseClient.auth.signOut();
  },

  /* Permanent account deletion (required in-app by both app stores). Data
     kept on this device stays until the learner clears it. */
  async deleteAccount() {
    if (!currentSession?.access_token) return;
    const confirmed = window.confirm('Delete your Decked account? This cancels any Pro subscription and permanently removes your synced progress and sign-in. This cannot be undone.');
    if (!confirmed) return;
    try {
      const response = await fetch(`${SERVER_BASE}/api/account`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${currentSession.access_token}` }
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Could not delete your account. Please try again.');
      if (supabaseClient) await supabaseClient.auth.signOut().catch(() => {});
      this._gameToast('Your account was deleted.');
    } catch (error) {
      renderAccountError(error.message || 'Could not delete your account. Please try again.');
    }
  },

  async upgradeToPro() {
    const banner = document.getElementById('upgrade-banner');
    if (IS_NATIVE_APP && !DeckedPlatform.allowsWebCheckout) return;
    if (!currentSession?.access_token) {
      if (banner) {
        banner.classList.remove('hidden');
        banner.innerHTML = '🔑 Sign in first, then upgrade.';
      }
      return;
    }
    try {
      const response = await fetch(`${SERVER_BASE}/api/billing/checkout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentSession.access_token}` }
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'checkout failed');
      window.location.href = body.url;
    } catch (_) {
      if (banner) {
        banner.classList.remove('hidden');
        banner.innerHTML = 'Could not start checkout. Please try again.';
      }
    }
  },

  _freeQuestionsUsed() {
    return Math.max(0, Number(this.profile?.dailyAnswers?.[new Date().toISOString().slice(0, 10)]) || 0);
  },

  _freeQuestionsRemaining() {
    return currentPlan === 'pro' ? Infinity : Math.max(0, appConfig.freeDailyCardLimit - this._freeQuestionsUsed());
  },

  _canPractice() {
    if (this._freeQuestionsRemaining() > 0) return true;
    this.showQuotaNotice('cards');
    return false;
  },

  showProNotice(kind) {
    const banner = document.getElementById('upgrade-banner');
    if (!banner) return;
    banner.classList.remove('hidden');
    banner.innerHTML = 'Fresh AI generation requires Pro. You can keep using existing cards, wiki entries, and experiments. ' + upgradeButton('Upgrade to Pro');
  },

  showQuotaNotice(kind) {
    const banner = document.getElementById('upgrade-banner');
    if (!banner) return;
    banner.classList.remove('hidden');
    if (kind === 'cards') {
      banner.innerHTML = IS_NATIVE_APP ? '📊 Daily card limit reached. Your allowance resets at midnight UTC.'
        : `📊 Daily card limit reached — ${upgradeButton('Upgrade to Pro')} for unlimited cards.`;
    } else if (kind === 'wiki') {
      banner.innerHTML = IS_NATIVE_APP ? '📖 Daily wiki limit reached. Your allowance resets at midnight UTC.'
        : `📖 Daily wiki limit reached — ${upgradeButton('Upgrade to Pro')} for unlimited entries.`;
    } else {
      banner.innerHTML = IS_NATIVE_APP ? '🧪 Daily generated-experiment limit reached. Your allowance resets at midnight UTC.'
        : `🧪 Daily generated-experiment limit reached — ${upgradeButton('Upgrade to Pro')} for unlimited generated experiments.`;
    }
  }
};

// Boot
document.addEventListener('DOMContentLoaded', () => APP.init());
