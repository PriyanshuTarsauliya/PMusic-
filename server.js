const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');
const crypto = require('crypto');
const zlib = require('zlib');
const cluster = require('cluster');
const os = require('os');

// ==========================================================================
// ENVIRONMENT CONFIGURATION (.env) LOADER
// ==========================================================================
(() => {
  const envCandidates = [
    path.join(__dirname, '.env'),
    path.join(process.cwd(), '.env'),
    path.join(__dirname, '../.env')
  ];
  for (const envPath of envCandidates) {
    if (fs.existsSync(envPath)) {
      try {
        if (typeof process.loadEnvFile === 'function') {
          process.loadEnvFile(envPath);
        } else {
          const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || trimmed.startsWith('#')) continue;
            const eq = trimmed.indexOf('=');
            if (eq > 0) {
              const k = trimmed.slice(0, eq).trim();
              let v = trimmed.slice(eq + 1).trim();
              if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
                v = v.slice(1, -1);
              }
              if (process.env[k] === undefined) process.env[k] = v;
            }
          }
        }
        break;
      } catch (_) {}
    }
  }
})();

const ChallengeService = require('./auth/challengeService');
const RiskScorer = require('./auth/riskScorer');
const TokenManager = require('./auth/tokenManager');

const PORT = parseInt(process.env.PORT, 10) || 3456;
const HOST = process.env.HOST || '0.0.0.0';
const DIR = __dirname;

// ==========================================================================
// MULTI-CORE LOAD BALANCER & SINGLE-INSTANCE ORCHESTRATION
// ==========================================================================

const webConcurrency = parseInt(process.env.WEB_CONCURRENCY || '', 10);
const requestedWorkers = process.env.WORKERS ? parseInt(process.env.WORKERS, 10) : null;
const numWorkers = requestedWorkers || (Number.isInteger(webConcurrency) && webConcurrency > 0 ? webConcurrency : Math.min(os.cpus().length, 2));

// On cloud hosting (Render, Railway, Heroku) or free-tier single-container environments (WEB_CONCURRENCY=1),
// run directly as single-process for instantaneous (<20ms) port binding and minimal memory footprint.
const isClusterMode = !process.env.NO_CLUSTER && (
  process.env.ENABLE_CLUSTER === 'true' ||
  process.argv.includes('--cluster')
) && numWorkers > 1;

if (isClusterMode && cluster.isPrimary) {
  const numWorkers = requestedWorkers || Math.min(os.cpus().length, 2);
  console.log(`=======================================================`);
  console.log(`🚀 PMusic Multi-Core Load Balancer initialized (PID: ${process.pid})`);
  console.log(`⚡ Scheduling Algorithm: Round-Robin (SCHED_RR)`);
  console.log(`👥 Spawning ${numWorkers} worker processes across ${os.cpus().length} CPUs...`);
  console.log(`🌐 Master Load Balancer listening on http://${HOST}:${PORT}`);
  console.log(`=======================================================`);

  // Round-Robin TCP load balancing
  cluster.schedulingPolicy = cluster.SCHED_RR;

  for (let i = 0; i < numWorkers; i++) {
    cluster.fork();
  }

  cluster.on('online', (worker) => {
    console.log(`[LoadBalancer] Worker #${worker.id} (PID ${worker.process.pid}) is online and accepting traffic.`);
  });

  // Zero-downtime auto-healing / failover
  cluster.on('exit', (worker, code, signal) => {
    console.warn(`[LoadBalancer] ⚠️ Worker #${worker.id} (PID ${worker.process.pid}) exited (${signal || code}). Auto-healing: spawning replacement...`);
    const newWorker = cluster.fork();
    console.log(`[LoadBalancer] 🔄 Replacement Worker #${newWorker.id} online.`);
  });

  const handleShutdown = () => {
    console.log('\n[LoadBalancer] Gracefully shutting down worker processes...');
    for (const id in cluster.workers) {
      cluster.workers[id].kill('SIGTERM');
    }
    process.exit(0);
  };
  process.on('SIGINT', handleShutdown);
  process.on('SIGTERM', handleShutdown);

  return; // Stop master execution here; only workers initialize the HTTP server
}

const MIME = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

// High-speed in-memory static file cache with pre-computed gzip buffers and ETags
const staticCache = new Map();

function getStaticFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return null;

    const cached = staticCache.get(filePath);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached;
    }

    const content = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    const isCompressible = ['.html', '.css', '.js', '.json', '.svg'].includes(ext);
    const gzip = isCompressible ? zlib.gzipSync(content, { level: 6 }) : null;
    const etag = '"' + crypto.createHash('md5').update(content).digest('hex') + '"';

    const entry = {
      content,
      gzip,
      etag,
      mime,
      mtimeMs: stat.mtimeMs,
      mtimeUtc: stat.mtime.toUTCString(),
      ext
    };
    staticCache.set(filePath, entry);
    return entry;
  } catch (err) {
    return null;
  }
}

// Warm up static cache on server startup for instantaneous (<0.2ms) initial response
['index.html', 'styles.css', 'app.js', 'manifest.json', 'sw.js'].forEach(fileName => {
  const p = path.join(DIR, fileName);
  if (fs.existsSync(p)) getStaticFile(p);
});

const DATA_DIR = path.join(DIR, 'data');
const LIBRARY_FILE = path.join(DATA_DIR, 'library.json');
const USERS_DB_FILE = path.join(DATA_DIR, 'users.json');
const FEEDBACK_FILE = path.join(DATA_DIR, 'feedback.json');
const STREAM_LEASES_FILE = path.join(DATA_DIR, 'stream_leases.json');
const CUSTOM_PLAYLISTS_FILE = path.join(DATA_DIR, 'custom_playlists.json');
const RESOLVE_CACHE_FILE = path.join(DATA_DIR, 'resolve_cache.json');

function setBoundedCache(cacheMap, key, value, maxSize = 800) {
  if (cacheMap.has(key)) {
    cacheMap.delete(key);
  } else if (cacheMap.size >= maxSize) {
    const oldest = cacheMap.keys().next().value;
    if (oldest !== undefined) cacheMap.delete(oldest);
  }
  cacheMap.set(key, value);
}

function getSavedPlaylists() {
  try {
    if (fs.existsSync(CUSTOM_PLAYLISTS_FILE)) {
      return JSON.parse(fs.readFileSync(CUSTOM_PLAYLISTS_FILE, 'utf8') || '[]');
    }
  } catch (e) {
    console.error('Error reading custom_playlists.json:', e.message);
  }
  return [];
}

function savePlaylists(playlists) {
  return safeWriteJson(CUSTOM_PLAYLISTS_FILE, playlists);
}

function getStreamLeasesDb() {
  try {
    if (fs.existsSync(STREAM_LEASES_FILE)) {
      return JSON.parse(fs.readFileSync(STREAM_LEASES_FILE, 'utf8') || '{}');
    }
  } catch (e) {}
  return {};
}

function saveStreamLeasesDb(db) {
  return safeWriteJson(STREAM_LEASES_FILE, db);
}

// Ensure database directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getSavedLibrary() {
  try {
    if (fs.existsSync(LIBRARY_FILE)) {
      const data = fs.readFileSync(LIBRARY_FILE, 'utf8');
      return JSON.parse(data || '[]');
    }
  } catch (e) {
    console.error('Error reading library.json:', e.message);
  }
  return [];
}

function safeWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const tempFile = path.join(dir, `.${path.basename(filePath)}.${process.pid}.${Date.now()}.${Math.random().toString(36).substring(2, 6)}.tmp`);
  try {
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tempFile, filePath);
    return true;
  } catch (e) {
    try { if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile); } catch (_) {}
    try {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
      return true;
    } catch (err) {
      console.error(`Error saving ${path.basename(filePath)}:`, err.message);
      return false;
    }
  }
}

function saveLibrary(tracks) {
  return safeWriteJson(LIBRARY_FILE, tracks);
}

// ==========================================================================
// FEEDBACK DATABASE & EXCEL SPREADSHEET EXPORTER
// ==========================================================================

function getFeedbackDb() {
  try {
    if (fs.existsSync(FEEDBACK_FILE)) {
      const data = fs.readFileSync(FEEDBACK_FILE, 'utf8');
      return JSON.parse(data || '[]');
    }
  } catch (e) {
    console.error('Error reading feedback.json:', e.message);
  }
  return [];
}

function saveFeedbackDb(list) {
  return safeWriteJson(FEEDBACK_FILE, list);
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Generate native XML Spreadsheet 2003 (.xls) - opens in Microsoft Excel with styling, green header, column widths
function generateExcelXml(feedbackList) {
  let rows = '';
  feedbackList.forEach((item, index) => {
    rows += `
   <Row ss:Height="22">
    <Cell><Data ss:Type="Number">${index + 1}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(item.id)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(item.dateFormatted || item.timestamp)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(item.name)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(item.category || 'General Feedback')}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(item.detail)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(item.client || 'Web App')}</Data></Cell>
   </Row>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Title>PMusic Feedback Report</Title>
  <Author>PMusic System</Author>
  <Created>${new Date().toISOString()}</Created>
 </DocumentProperties>
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Borders/>
   <Font ss:FontName="Segoe UI" ss:Size="11" ss:Color="#000000"/>
   <Interior/>
   <NumberFormat/>
   <Protection/>
  </Style>
  <Style ss:ID="HeaderStyle">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#10863A"/>
   </Borders>
   <Font ss:FontName="Segoe UI" ss:Size="11" ss:Color="#FFFFFF" ss:Bold="1"/>
   <Interior ss:Color="#1ED760" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Feedback Submissions">
  <Table ss:ExpandedColumnCount="7" x:FullColumns="1" x:FullRows="1" ss:DefaultRowHeight="20">
   <Column ss:AutoFitWidth="0" ss:Width="45"/>
   <Column ss:AutoFitWidth="0" ss:Width="110"/>
   <Column ss:AutoFitWidth="0" ss:Width="160"/>
   <Column ss:AutoFitWidth="0" ss:Width="160"/>
   <Column ss:AutoFitWidth="0" ss:Width="140"/>
   <Column ss:AutoFitWidth="0" ss:Width="420"/>
   <Column ss:AutoFitWidth="0" ss:Width="100"/>
   <Row ss:Height="28" ss:StyleID="HeaderStyle">
    <Cell><Data ss:Type="String">#</Data></Cell>
    <Cell><Data ss:Type="String">Feedback ID</Data></Cell>
    <Cell><Data ss:Type="String">Date &amp; Time</Data></Cell>
    <Cell><Data ss:Type="String">User Name</Data></Cell>
    <Cell><Data ss:Type="String">Category</Data></Cell>
    <Cell><Data ss:Type="String">Feedback Details</Data></Cell>
    <Cell><Data ss:Type="String">Platform</Data></Cell>
   </Row>
   ${rows}
  </Table>
 </Worksheet>
</Workbook>`;
}

// Generate Excel-compatible CSV with UTF-8 BOM
function generateExcelCsv(feedbackList) {
  const BOM = '\uFEFF';
  const escapeCsv = (str) => {
    let s = String(str || '');
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return `"${s.replace(/"/g, '""')}"`;
  };
  const header = ['#', 'Feedback ID', 'Date & Time', 'Name', 'Category', 'Details', 'Platform'].map(escapeCsv).join(',');
  const lines = feedbackList.map((item, index) => [
    index + 1,
    escapeCsv(item.id),
    escapeCsv(item.dateFormatted || item.timestamp),
    escapeCsv(item.name),
    escapeCsv(item.category || 'General Feedback'),
    escapeCsv(item.detail),
    escapeCsv(item.client || 'Web App')
  ].join(','));
  return BOM + [header, ...lines].join('\r\n');
}

// ==========================================================================
// USER DATABASE & AUTHENTICATION SYSTEM
// ==========================================================================

function getUsersDb() {
  try {
    if (fs.existsSync(USERS_DB_FILE)) {
      const data = fs.readFileSync(USERS_DB_FILE, 'utf8');
      return JSON.parse(data || '{}');
    }
  } catch (e) {
    console.error('Error reading users.json:', e.message);
  }
  return {};
}

function saveUsersDb(db) {
  return safeWriteJson(USERS_DB_FILE, db);
}

// ==========================================================================
// VIBE SECURITY HARDENED AUTHENTICATION & CRYPTO SYSTEM
// Checklist: PBKDF2 100k rounds, Timing-Safe verification, Session TTL, Rate Limiting
// ==========================================================================

const PBKDF2_ROUNDS = 100000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30-day session expiry
const MAX_PAYLOAD_BYTES = 512 * 1024; // 512 KB payload guard against memory-exhaustion DoS

function hashPassword(password, salt) {
  if (!salt) salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_ROUNDS, 64, 'sha512').toString('hex');
  return { hash, salt, rounds: PBKDF2_ROUNDS };
}

function verifyPassword(password, hash, salt, rounds = PBKDF2_ROUNDS) {
  if (!password || !hash || !salt) return false;
  try {
    const calc = crypto.pbkdf2Sync(password, salt, rounds || PBKDF2_ROUNDS, 64, 'sha512').toString('hex');
    const calcBuf = Buffer.from(calc, 'hex');
    const hashBuf = Buffer.from(hash, 'hex');
    if (calcBuf.length === hashBuf.length && crypto.timingSafeEqual(calcBuf, hashBuf)) {
      return true;
    }

    // Backwards compatibility check for legacy 1000 rounds
    if (rounds !== 1000) {
      const calcLegacy = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
      const calcLegacyBuf = Buffer.from(calcLegacy, 'hex');
      if (calcLegacyBuf.length === hashBuf.length && crypto.timingSafeEqual(calcLegacyBuf, hashBuf)) {
        return true;
      }
    }
  } catch (err) {
    return false;
  }
  return false;
}

// Persistent HMAC-signed token authentication with fast in-memory caching and TTL
const SESSION_SECRET = process.env.SESSION_SECRET || 'pmusic_super_secret_session_key_v1';
const activeSessions = new Map();
const revokedTokens = new Set();
const activeStreamLeases = new Map(); // userId -> { deviceId, deviceName, leasedAt, expiresAt }

function createSession(username) {
  const ts = Date.now();
  const payload = Buffer.from(username.toLowerCase()).toString('base64');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(`${payload}.${ts}`).digest('hex');
  const token = `pm_${payload}.${ts}.${signature}`;
  activeSessions.set(token, { username: username.toLowerCase(), createdAt: ts });
  return token;
}

function getSessionUser(token) {
  if (!token || revokedTokens.has(token)) return null;
  const db = getUsersDb();

  // 1. Check if token is a high-security v1 JWT access token
  const jwtPayload = TokenManager.verifyAccessToken(token);
  if (jwtPayload && jwtPayload.sub) {
    const userKey = (jwtPayload.email || jwtPayload.sub).toLowerCase();
    const user = db[userKey] || db[jwtPayload.sub];
    if (user) return user;
    // Fallback minimal user object if not in flat file
    return { username: jwtPayload.email || jwtPayload.sub, id: jwtPayload.sub, library: [], likedTracks: [] };
  }

  // 2. Check in-memory session cache
  if (activeSessions.has(token)) {
    const sess = activeSessions.get(token);
    if (Date.now() - sess.createdAt > SESSION_TTL_MS) {
      activeSessions.delete(token);
      return null;
    }
    return db[sess.username] || null;
  }

  if (token.startsWith('pm_')) {
    try {
      const parts = token.slice(3).split('.');
      if (parts.length === 3) {
        const [payload, ts, signature] = parts;
        const tsNum = Number(ts);

        // Session TTL expiration verification
        if (isNaN(tsNum) || Date.now() - tsNum > SESSION_TTL_MS) {
          return null;
        }

        const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(`${payload}.${ts}`).digest('hex');
        const sigBuf = Buffer.from(signature, 'hex');
        const expBuf = Buffer.from(expectedSig, 'hex');

        if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
          const username = Buffer.from(payload, 'base64').toString('utf8');
          const user = db[username];
          if (user) {
            activeSessions.set(token, { username, createdAt: tsNum });
            return user;
          }
        }
      }
    } catch (e) {}
  }
  return null;
}

function formatUserProfile(user) {
  if (!user) return null;
  const username = user.username || user.id || 'User';
  let playlistsCount = 0;
  try {
    const playlists = getSavedPlaylists();
    const userKey = username.toLowerCase();
    playlistsCount = playlists.filter(p => p && (
      (p.ownerId && p.ownerId.toLowerCase() === userKey) ||
      (p.curator && p.curator.toLowerCase() === userKey) ||
      (user.displayName && p.curator && p.curator.toLowerCase() === user.displayName.toLowerCase())
    )).length;
  } catch (e) {
    playlistsCount = 0;
  }
  const likedTracks = Array.isArray(user.likedTracks) ? user.likedTracks : (Array.isArray(user.library) ? user.library.map(t => t.id) : []);
  return {
    username: username,
    displayName: user.displayName || username,
    avatar: user.avatar || '',
    accountType: user.accountType || 'SPOTIFY PREMIUM',
    createdAt: user.createdAt || Date.now(),
    likedSongsCount: likedTracks.length,
    playlistsCount: playlistsCount,
    library: user.library || [],
    likedTracks: likedTracks
  };
}

// ==========================================================================
// LOAD BALANCER & REVERSE PROXY AWARE CLIENT IP RESOLUTION
// Supports Cloudflare, AWS ALB, Render, Nginx, Docker, & Direct
// ==========================================================================

function isLoopbackIp(ip) {
  if (!ip) return false;
  const clean = ip.replace(/^::ffff:/, '').trim().toLowerCase();
  return clean === '127.0.0.1' ||
         clean === '::1' ||
         clean === 'localhost';
}

function getClientIp(req) {
  // 1. Cloudflare Load Balancer
  if (req.headers['cf-connecting-ip']) {
    return req.headers['cf-connecting-ip'].trim();
  }
  // 2. True-Client-IP (Cloudflare Enterprise, Akamai)
  if (req.headers['true-client-ip']) {
    return req.headers['true-client-ip'].trim();
  }
  // 3. Standard Reverse Proxy / Load Balancer (Render, AWS ALB, Nginx)
  if (req.headers['x-real-ip']) {
    return req.headers['x-real-ip'].trim();
  }
  // 4. X-Forwarded-For chain: client, proxy1, proxy2...
  if (req.headers['x-forwarded-for']) {
    const list = req.headers['x-forwarded-for'].split(',');
    if (list.length > 0 && list[0].trim()) {
      return list[0].trim();
    }
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

// In-Memory IP Rate Limiter with Sliding Window and Localhost/Dev Exemption
const ipRateLimit = new Map();

// Periodic cleanup every 5 minutes to prevent memory leaks
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of ipRateLimit.entries()) {
    if (now > record.resetAt + 60000) {
      ipRateLimit.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

function checkRateLimit(ip, bucket, maxRequests, windowMs) {
  // In development mode or on local/private loopback, exempt from rate limits to prevent dev lockout
  if (process.env.NODE_ENV !== 'production' && isLoopbackIp(ip)) {
    return {
      allowed: true,
      remaining: 9999,
      resetInSec: 0
    };
  }

  const key = `${ip}:${bucket}`;
  const now = Date.now();
  const record = ipRateLimit.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + windowMs;
  }
  record.count++;
  ipRateLimit.set(key, record);
  return {
    allowed: record.count <= maxRequests,
    remaining: Math.max(0, maxRequests - record.count),
    resetInSec: Math.ceil((record.resetAt - now) / 1000)
  };
}

function readJsonBody(req, maxBytes = MAX_PAYLOAD_BYTES) {
  return new Promise((resolve, reject) => {
    let body = '';
    let bytesReceived = 0;
    req.on('data', chunk => {
      bytesReceived += chunk.length;
      if (bytesReceived > maxBytes) {
        req.destroy();
        reject(new Error('Payload Too Large'));
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function extractToken(req, parsedUrl) {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  return parsedUrl.query.token || null;
}

const resolveCache = new Map();
const resolveInFlight = new Map();
const radioCache = new Map();
let resolveCacheDirty = false;
let resolveCacheSaveTimer = null;

function scheduleSaveResolveCache() {
  resolveCacheDirty = true;
  if (resolveCacheSaveTimer) return;
  resolveCacheSaveTimer = setTimeout(() => {
    resolveCacheSaveTimer = null;
    if (!resolveCacheDirty) return;
    resolveCacheDirty = false;
    try {
      const obj = {};
      for (const [k, v] of resolveCache.entries()) {
        if (v && v.videoId) obj[k] = v.videoId;
      }
      safeWriteJson(RESOLVE_CACHE_FILE, obj);
    } catch (_) {}
  }, 1500);
  if (typeof resolveCacheSaveTimer.unref === 'function') {
    resolveCacheSaveTimer.unref();
  }
}

function normalizeMatchText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\((official|lyrics|audio|video|hd|4k|visualizer)[^)]*\)/gi, ' ')
    .replace(/\[(official|lyrics|audio|video|hd|4k|visualizer)[^\]]*\]/gi, ' ')
    .replace(/[^a-z0-9\u0900-\u097f]+/gi, ' ')
    .trim();
}

function scoreYoutubeCandidate(queryNorm, title, channel, durationSec) {
  const t = String(title || '').toLowerCase();
  const c = String(channel || '').toLowerCase();
  let score = 0;

  if (/\bofficial audio\b/.test(t)) score += 45;
  else if (/\baudio\b/.test(t)) score += 22;
  if (/\blyrics?\b/.test(t)) score += 12;
  if (c.includes(' - topic') || t.includes('provided to youtube')) score += 35;
  if (c.includes('vevo') || c.includes('official')) score += 15;

  // Prefer normal song length (90s..540s) and avoid intro-heavy full movies/loops
  if (durationSec >= 90 && durationSec <= 540) score += 18;
  else if (durationSec > 900) score -= 60;

  if (/\b(1\s*hour|hours|loop|slowed|reverb|karaoke|instrumental|reaction|cover|nightcore|8d audio|live at|concert|tutorial)\b/.test(t)) {
    score -= 55;
  }

  const queryTokens = queryNorm.split(/\s+/).filter(w => w.length >= 2);
  let hits = 0;
  for (const tok of queryTokens) {
    if (t.includes(tok) || c.includes(tok)) hits++;
  }
  if (queryTokens.length > 0) {
    score += Math.round((hits / queryTokens.length) * 40);
  }
  return score;
}

// High-speed scored YouTube audio resolver (with deduplication, timeout & Topic/Audio preference)
async function resolveFullSong(query) {
  const cleanQuery = String(query || '').trim().slice(0, 160);
  if (!cleanQuery) return { videoId: null, query: '' };
  const cacheKey = cleanQuery.toLowerCase().replace(/\s+/g, ' ');

  if (resolveCache.has(cacheKey)) {
    const cached = resolveCache.get(cacheKey);
    setBoundedCache(resolveCache, cacheKey, cached, 1000);
    return cached;
  }

  const normQ = normalizeMatchText(cleanQuery);
  const curatedHit = typeof CURATED_CATALOG !== 'undefined'
    ? CURATED_CATALOG.find(item => {
        const titleN = normalizeMatchText(item.name);
        const fullN = normalizeMatchText(`${item.artist} ${item.name}`);
        return fullN === normQ || titleN === normQ || (normQ.includes(titleN) && normQ.includes(normalizeMatchText(item.artist.split(/\s+/)[0])));
      })
    : null;
  if (curatedHit && curatedHit.youtubeId) {
    const fast = { videoId: curatedHit.youtubeId, query: cleanQuery, cached: true };
    setBoundedCache(resolveCache, cacheKey, fast, 1000);
    return fast;
  }

  if (resolveInFlight.has(cacheKey)) {
    return resolveInFlight.get(cacheKey);
  }

  const job = (async () => {
    try {
      const searchUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(cleanQuery + ' official audio');
      const res = await fetch(searchUrl, {
        signal: AbortSignal.timeout(3200),
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
          'Cookie': 'CONSENT=YES+cb.20210328-17-p0.en+FX+478; SOCS=CAESEwgDEgk0ODEzNzg5MjQaAmVuIAEaBgiA_LyaBg'
        }
      });
      const html = await res.text();
      let bestId = null;

      const initMatch = html.match(/ytInitialData\s*=\s*({.+?});<\/script>/);
      if (initMatch) {
        try {
          const initData = JSON.parse(initMatch[1]);
          const contents = initData.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents;
          const items = contents?.[0]?.itemSectionRenderer?.contents || [];
          let bestScore = -Infinity;
          for (const item of items) {
            const v = item.videoRenderer;
            if (!v || !v.videoId) continue;
            const title = v.title?.runs?.map(r => r.text).join('') || v.title?.simpleText || '';
            const channel = v.ownerText?.runs?.map(r => r.text).join('') || '';
            const lenParts = String(v.lengthText?.simpleText || '3:30').split(':').map(Number);
            const durSec = lenParts.length === 2 ? (lenParts[0] * 60 + lenParts[1])
              : lenParts.length === 3 ? (lenParts[0] * 3600 + lenParts[1] * 60 + lenParts[2]) : 210;
            const score = scoreYoutubeCandidate(normQ, title, channel, durSec);
            if (score > bestScore) {
              bestScore = score;
              bestId = v.videoId;
            }
            if (bestScore >= 90) break;
          }
        } catch (_) {}
      }

      if (!bestId) {
        const match = html.match(/\/watch\?v=([a-zA-Z0-9_-]{11})/) || html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
        if (match) bestId = match[1];
      }

      if (bestId) {
        const data = { videoId: bestId, query: cleanQuery };
        setBoundedCache(resolveCache, cacheKey, data, 1000);
        scheduleSaveResolveCache();
        return data;
      }
    } catch (err) {
      console.error('Error resolving full song for:', cleanQuery, err.message);
    } finally {
      resolveInFlight.delete(cacheKey);
    }
    return { videoId: null, query: cleanQuery };
  })();

  resolveInFlight.set(cacheKey, job);
  return job;
}

// ==========================================================================
// CURATED RECOMMENDATIONS & BROWSE CATEGORIES CATALOG
// ==========================================================================

const BROWSE_CATEGORIES_CATALOG = [
  { id: 'music', title: 'Music', color: '#dc148c', image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200&auto=format&fit=crop&q=80' },
  { id: 'podcasts', title: 'Podcasts', color: '#006450', image: 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=200&auto=format&fit=crop&q=80' },
  { id: 'live-events', title: 'Live Events', color: '#8400e7', image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=200&auto=format&fit=crop&q=80' },
  { id: 'made-for-you', title: 'Made For You', color: '#1e3264', image: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=200&auto=format&fit=crop&q=80' },
  { id: 'new-releases', title: 'New Releases', color: '#e8115b', image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=200&auto=format&fit=crop&q=80' },
  { id: 'pop', title: 'Pop', color: '#148a08', image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=200&auto=format&fit=crop&q=80' },
  { id: 'hip-hop', title: 'Hip-Hop', color: '#bc5900', image: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=200&auto=format&fit=crop&q=80' },
  { id: 'rock', title: 'Rock', color: '#e91429', image: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=200&auto=format&fit=crop&q=80' },
  { id: 'latin', title: 'Latin', color: '#e1118c', image: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?w=200&auto=format&fit=crop&q=80' },
  { id: 'dance', title: 'Dance / Electronic', color: '#d84000', image: 'https://images.unsplash.com/photo-1516873240891-4bf014598ab4?w=200&auto=format&fit=crop&q=80' },
  { id: 'workout', title: 'Workout', color: '#777777', image: 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=200&auto=format&fit=crop&q=80' },
  { id: 'chill', title: 'Chill', color: '#477d95', image: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=200&auto=format&fit=crop&q=80' }
];

const CURATED_CATALOG = [
  {
    id: 'track-1',
    name: 'Blinding Lights',
    artist: 'The Weeknd',
    album: 'After Hours',
    albumYear: '2020',
    duration: 200,
    durationFormatted: '3:20',
    artwork: 'https://i.ytimg.com/vi/fHI8X4OXluQ/hqdefault.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview116/v4/bc/c7/24/bcc724f1-6a2c-7357-61c3-caef795610ea/mzaf_10793132646399080649.plus.aac.p.m4a',
    youtubeId: 'fHI8X4OXluQ',
    popularity: 98
  },
  {
    id: 'track-2',
    name: 'Starboy',
    artist: 'The Weeknd ft. Daft Punk',
    album: 'Starboy',
    albumYear: '2016',
    duration: 230,
    durationFormatted: '3:50',
    artwork: 'https://i.ytimg.com/vi/34Na4j8AVgA/hqdefault.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/11/71/d6/1171d6ad-3c96-e027-2af6-58028426588c/mzaf_15137631797407745471.plus.aac.p.m4a',
    youtubeId: '34Na4j8AVgA',
    popularity: 95
  },
  {
    id: 'track-3',
    name: 'Cruel Summer',
    artist: 'Taylor Swift',
    album: 'Lover',
    albumYear: '2019',
    duration: 178,
    durationFormatted: '2:58',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/49/3d/ab/493dab54-f920-9043-6181-80993b8116c9/19UMGIM53909.rgb.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/44/af/81/44af8168-9609-1b85-5048-ada08dceacf3/mzaf_1341699644335558812.plus.aac.p.m4a',
    youtubeId: 'ic8j13piAhQ',
    popularity: 97
  },
  {
    id: 'track-4',
    name: 'Bohemian Rhapsody',
    artist: 'Queen',
    album: 'A Night at the Opera',
    albumYear: '1975',
    duration: 355,
    durationFormatted: '5:55',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/8b/0a/ea/8b0aea60-6f4a-195b-5958-cdf459c2333b/602527644271.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/17/fc/1e/17fc1eba-946d-84a9-710b-a0e88ea64209/mzaf_3049006317693088799.plus.aac.p.m4a',
    youtubeId: 'fJ9rUzIMcZQ',
    popularity: 98
  },
  {
    id: 'track-5',
    name: 'Get Lucky',
    artist: 'Daft Punk ft. Pharrell Williams',
    album: 'Random Access Memories',
    albumYear: '2013',
    duration: 370,
    durationFormatted: '6:10',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e8/43/5f/e8435ffa-b6b9-b171-40ab-4ff3959ab661/886443919266.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/57/a5/85/57a585aa-f1bc-7619-881b-f8a04a5541d5/mzaf_6906185026678279401.plus.aac.p.m4a',
    youtubeId: '5NV6Rdv1a3w',
    popularity: 91
  },
  {
    id: 'track-6',
    name: 'BIRDS OF A FEATHER',
    artist: 'Billie Eilish',
    album: 'HIT ME HARD AND SOFT',
    albumYear: '2024',
    duration: 210,
    durationFormatted: '3:30',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/34/31/d3/3431d34e-847f-5d66-df83-0bce688d997e/mzaf_18106743962423782018.plus.aac.p.m4a',
    youtubeId: 'V9PVRfjEBTI',
    popularity: 99
  },
  {
    id: 'track-7',
    name: 'Lose Yourself',
    artist: 'Eminem',
    album: '8 Mile',
    albumYear: '2002',
    duration: 322,
    durationFormatted: '5:22',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/08/23/fc/0823fcd9-cb44-695b-32bf-b3bf51d9f800/00606949351229.rgb.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/13/5a/61/135a6154-8ca2-0523-1fa2-f4ac0ea9e1e7/mzaf_13242749689945681184.plus.aac.p.m4a',
    youtubeId: '_Yhyp-_hX2s',
    popularity: 98
  },
  {
    id: 'track-8',
    name: 'Shape of You',
    artist: 'Ed Sheeran',
    album: '÷ (Deluxe)',
    albumYear: '2017',
    duration: 234,
    durationFormatted: '3:54',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/15/e6/e8/15e6e8a4-4190-6a8b-86c3-ab4a51b88288/190295851286.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/44/c7/4f/44c74f0d-72dc-6143-d4d0-ba14d661ca0d/mzaf_9566898362556366703.plus.aac.p.m4a',
    youtubeId: 'JGwWNGJdvx8',
    popularity: 95
  },
  {
    id: 'track-9',
    name: 'Levitating',
    artist: 'Dua Lipa',
    album: 'Future Nostalgia',
    albumYear: '2020',
    duration: 204,
    durationFormatted: '3:24',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/6c/11/d6/6c11d681-aa3a-d59e-4c2e-f77e181026ab/190295092665.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/59/dc/4d/59dc4dda-93ff-8f1c-c536-f005f6ea6af5/mzaf_3066686759813252385.plus.aac.p.m4a',
    youtubeId: 'TUVcZfQe-Kw',
    popularity: 97
  },
  {
    id: 'track-10',
    name: 'Sunflower',
    artist: 'Post Malone & Swae Lee',
    album: 'Spider-Man: Into the Spider-Verse',
    albumYear: '2018',
    duration: 158,
    durationFormatted: '2:38',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/4b/30/2c/4b302cb6-7a14-5464-4e97-0577e9d0be49/18UMGIM82277.rgb.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/98/f0/d6/98f0d67e-f8bf-762d-cac7-1c6b3b6b35dd/mzaf_4543283896248560946.plus.aac.p.m4a',
    youtubeId: 'BnoxtZ11vQ0',
    popularity: 97
  },
  {
    id: 'track-11',
    name: 'As It Was',
    artist: 'Harry Styles',
    album: "Harry's House",
    albumYear: '2022',
    duration: 167,
    durationFormatted: '2:47',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/2a/19/fb/2a19fb85-2f70-9e44-f2a9-82abe679b88e/886449990061.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/67/10/16/67101606-3869-ca44-6c03-e13d6322cb51/mzaf_1135399237022217274.plus.aac.p.m4a',
    youtubeId: 'H5v3kku4y6Q',
    popularity: 94
  },
  {
    id: 'track-12',
    name: 'Flowers',
    artist: 'Miley Cyrus',
    album: 'Endless Summer Vacation',
    albumYear: '2023',
    duration: 201,
    durationFormatted: '3:21',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/8c/67/ff/8c67ff91-31c3-3fef-1884-ce3ec89f3af4/196589946874.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/68/9e/f7/689ef7fe-14fe-a846-c87f-7d3b2d6344b1/mzaf_4167137058064023087.plus.aac.p.m4a',
    youtubeId: 'G7KNmW9a75Y',
    popularity: 94
  },
  {
    id: 'track-13',
    name: 'Believer',
    artist: 'Imagine Dragons',
    album: 'Evolve',
    albumYear: '2017',
    duration: 204,
    durationFormatted: '3:24',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/11/7a/b8/117ab805-6811-8929-18b9-0fad7baf0c25/17UMGIM98210.rgb.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/c0/3f/36/c03f367a-b66b-fd0a-a54c-30f8250c4410/mzaf_12768434238801682952.plus.aac.p.m4a',
    youtubeId: '7wtfhZwyrcc',
    popularity: 93
  },
  {
    id: 'track-14',
    name: 'Someone You Loved',
    artist: 'Lewis Capaldi',
    album: 'Divinely Uninspired',
    albumYear: '2019',
    duration: 182,
    durationFormatted: '3:02',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/92/d7/8f/92d78fb1-df3d-049e-c81d-7022808b151f/19UMGIM02973.rgb.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/e5/c8/17/e5c817e2-7830-091f-8686-d6276d5beaeb/mzaf_5586826958480073790.plus.aac.p.m4a',
    youtubeId: 'zABLecsR5UE',
    popularity: 93
  },
  {
    id: 'track-15',
    name: 'Counting Stars',
    artist: 'OneRepublic',
    album: 'Native',
    albumYear: '2013',
    duration: 257,
    durationFormatted: '4:17',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/25/46/a7/2546a71a-b2bb-b4c9-4c52-a4daa3ae23ca/13UMGIM15076.rgb.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/b0/db/7f/b0db7fbe-f8ff-1f67-fe72-ca8185ffbca2/mzaf_15298650366584767800.plus.aac.p.m4a',
    youtubeId: 'hT_nvWreIhg',
    popularity: 92
  },
  {
    id: 'track-16',
    name: 'Viva La Vida',
    artist: 'Coldplay',
    album: 'Viva La Vida',
    albumYear: '2008',
    duration: 241,
    durationFormatted: '4:01',
    artwork: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/52/aa/85/52aa851f-15b7-6322-f91f-df84b15b7b19/190295978044.jpg/400x400bb.jpg',
    previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/a3/30/8e/a3308eed-d8b7-e0b3-f09d-5e1b0f4d660a/mzaf_8517946447501075134.plus.aac.p.m4a',
    youtubeId: 'dvgZkm1xWPE',
    popularity: 94
  }
];

// Hydrate resolveCache from persistent disk cache + CURATED_CATALOG for 0ms hits
(() => {
  try {
    if (fs.existsSync(RESOLVE_CACHE_FILE)) {
      const saved = JSON.parse(fs.readFileSync(RESOLVE_CACHE_FILE, 'utf8') || '{}');
      for (const [k, vid] of Object.entries(saved)) {
        if (typeof vid === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(vid)) {
          setBoundedCache(resolveCache, k, { videoId: vid, query: k, cached: true }, 1000);
        }
      }
    }
  } catch (_) {}
  for (const item of CURATED_CATALOG) {
    if (!item.youtubeId) continue;
    const keys = [
      `${item.artist} ${item.name}`,
      `${item.name} ${item.artist}`,
      item.name
    ];
    for (const k of keys) {
      const norm = k.trim().toLowerCase().replace(/\s+/g, ' ');
      setBoundedCache(resolveCache, norm, { videoId: item.youtubeId, query: item.name, cached: true }, 1000);
    }
  }
})();

// ==========================================================================
// SPOTIFY PARITY HELPERS, CACHES & CURATED METADATA
// ==========================================================================

const DEFAULT_PLAYLIST_ARTWORK = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80';
const DEFAULT_ARTIST_IMAGE = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80';
const PARITY_CACHE_TTL_MS = 15 * 60 * 1000;

const whatsNewCache = new Map();
const madeForYouCache = new Map();
const artistProfileCache = new Map();

const DEFAULT_USER_PREFERENCES = Object.freeze({
  followingArtists: [],
  recentlyPlayed: [],
  crossfadeSec: 0,
  autoplay: true,
  normalizeVolume: false,
  monoAudio: false,
  fastStart: true
});

const CURATED_ARTIST_PROFILES = {
  'the weeknd': {
    name: 'The Weeknd',
    genre: 'R&B / Pop',
    monthlyListenersCount: 115420800,
    image: 'https://i.ytimg.com/vi/fHI8X4OXluQ/hqdefault.jpg',
    bio: 'Canadian singer-songwriter and record producer known for genre-bending synth-pop, R&B hits, and cinematic eras including After Hours, Starboy, and Dawn FM.',
    related: ['Daft Punk', 'Ariana Grande', 'Post Malone', 'Dua Lipa']
  },
  'taylor swift': {
    name: 'Taylor Swift',
    genre: 'Pop',
    monthlyListenersCount: 108210500,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/49/3d/ab/493dab54-f920-9043-6181-80993b8116c9/19UMGIM53909.rgb.jpg/400x400bb.jpg',
    bio: 'Grammy-winning singer-songwriter celebrated for narrative songwriting across pop, indie folk, and stadium anthems including Lover and Cruel Summer.',
    related: ['Ed Sheeran', 'Billie Eilish', 'Miley Cyrus', 'Harry Styles']
  },
  'queen': {
    name: 'Queen',
    genre: 'Classic Rock',
    monthlyListenersCount: 52640300,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/8b/0a/ea/8b0aea60-6f4a-195b-5958-cdf459c2333b/602527644271.jpg/400x400bb.jpg',
    bio: 'Legendary British rock band led by Freddie Mercury, renowned for operatic rock anthems including Bohemian Rhapsody.',
    related: ['Coldplay', 'Imagine Dragons', 'OneRepublic', 'Ed Sheeran']
  },
  'daft punk': {
    name: 'Daft Punk',
    genre: 'Electronic',
    monthlyListenersCount: 34890100,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e8/43/5f/e8435ffa-b6b9-b171-40ab-4ff3959ab661/886443919266.jpg/400x400bb.jpg',
    bio: 'Iconic French electronic duo famed for blending house, funk, and synth-pop on Random Access Memories and Discovery.',
    related: ['The Weeknd', 'Dua Lipa', 'Coldplay', 'Harry Styles']
  },
  'billie eilish': {
    name: 'Billie Eilish',
    genre: 'Alternative Pop',
    monthlyListenersCount: 96510400,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/400x400bb.jpg',
    bio: 'Academy Award and Grammy-winning alt-pop visionary behind HIT ME HARD AND SOFT and BIRDS OF A FEATHER.',
    related: ['Taylor Swift', 'Harry Styles', 'Dua Lipa', 'Lewis Capaldi']
  },
  'eminem': {
    name: 'Eminem',
    genre: 'Hip-Hop',
    monthlyListenersCount: 78930200,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/08/23/fc/0823fcd9-cb44-695b-32bf-b3bf51d9f800/00606949351229.rgb.jpg/400x400bb.jpg',
    bio: 'One of the best-selling hip-hop artists of all time, known for intricate rhyme schemes and era-defining tracks like Lose Yourself.',
    related: ['Post Malone', 'Imagine Dragons', 'The Weeknd', 'Ed Sheeran']
  },
  'ed sheeran': {
    name: 'Ed Sheeran',
    genre: 'Pop / Acoustic',
    monthlyListenersCount: 84120600,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/15/e6/e8/15e6e8a4-4190-6a8b-86c3-ab4a51b88288/190295851286.jpg/400x400bb.jpg',
    bio: 'Chart-topping British singer-songwriter blending acoustic pop, folk, and loop-pedal storytelling on Divide.',
    related: ['Taylor Swift', 'Lewis Capaldi', 'Harry Styles', 'OneRepublic']
  },
  'dua lipa': {
    name: 'Dua Lipa',
    genre: 'Pop / Dance',
    monthlyListenersCount: 76450900,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/6c/11/d6/6c11d681-aa3a-d59e-4c2e-f77e181026ab/190295092665.jpg/400x400bb.jpg',
    bio: 'Global dance-pop powerhouse whose disco-infused Future Nostalgia defined modern pop radio.',
    related: ['The Weeknd', 'Miley Cyrus', 'Billie Eilish', 'Daft Punk']
  },
  'post malone': {
    name: 'Post Malone',
    genre: 'Hip-Hop / Pop',
    monthlyListenersCount: 71320400,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/4b/30/2c/4b302cb6-7a14-5464-4e97-0577e9d0be49/18UMGIM82277.rgb.jpg/400x400bb.jpg',
    bio: 'Genre-fluid vocalist and songwriter blending hip-hop, pop, and rock across chart-toppers like Sunflower.',
    related: ['The Weeknd', 'Eminem', 'Dua Lipa', 'Harry Styles']
  },
  'harry styles': {
    name: 'Harry Styles',
    genre: 'Pop / Rock',
    monthlyListenersCount: 68790100,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/2a/19/fb/2a19fb85-2f70-9e44-f2a9-82abe679b88e/886449990061.jpg/400x400bb.jpg',
    bio: 'British pop-rock star and Grammy Album of the Year winner celebrated for Harry\'s House and As It Was.',
    related: ['Taylor Swift', 'Ed Sheeran', 'Coldplay', 'Miley Cyrus']
  },
  'miley cyrus': {
    name: 'Miley Cyrus',
    genre: 'Pop / Rock',
    monthlyListenersCount: 64510300,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/8c/67/ff/8c67ff91-31c3-3fef-1884-ce3ec89f3af4/196589946874.jpg/400x400bb.jpg',
    bio: 'Multi-platinum pop and rock vocalist known for powerful vocal delivery and global smash Flowers.',
    related: ['Dua Lipa', 'Taylor Swift', 'Harry Styles', 'Billie Eilish']
  },
  'imagine dragons': {
    name: 'Imagine Dragons',
    genre: 'Pop Rock',
    monthlyListenersCount: 61280700,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/11/7a/b8/117ab805-6811-8929-18b9-0fad7baf0c25/17UMGIM98210.rgb.jpg/400x400bb.jpg',
    bio: 'Las Vegas arena rock band behind high-energy anthems including Believer and Evolve.',
    related: ['Coldplay', 'OneRepublic', 'Queen', 'Eminem']
  },
  'lewis capaldi': {
    name: 'Lewis Capaldi',
    genre: 'Pop / Soul',
    monthlyListenersCount: 45920500,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/92/d7/8f/92d78fb1-df3d-049e-c81d-7022808b151f/19UMGIM02973.rgb.jpg/400x400bb.jpg',
    bio: 'Scottish singer-songwriter famed for emotionally raw ballads led by Someone You Loved.',
    related: ['Ed Sheeran', 'Coldplay', 'Billie Eilish', 'OneRepublic']
  },
  'onerepublic': {
    name: 'OneRepublic',
    genre: 'Pop Rock',
    monthlyListenersCount: 49810200,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/25/46/a7/2546a71a-b2bb-b4c9-4c52-a4daa3ae23ca/13UMGIM15076.rgb.jpg/400x400bb.jpg',
    bio: 'Grammy-nominated pop rock band fronted by Ryan Tedder, creators of Counting Stars.',
    related: ['Coldplay', 'Imagine Dragons', 'Ed Sheeran', 'Harry Styles']
  },
  'coldplay': {
    name: 'Coldplay',
    genre: 'Alternative Rock',
    monthlyListenersCount: 88340600,
    image: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/52/aa/85/52aa851f-15b7-6322-f91f-df84b15b7b19/190295978044.jpg/400x400bb.jpg',
    bio: 'Grammy-winning British rock band famous for atmospheric anthems like Viva La Vida and sold-out stadium shows.',
    related: ['OneRepublic', 'Imagine Dragons', 'Queen', 'Harry Styles']
  }
};

function sanitizeText(str, max = 120) {
  return String(str || '').replace(/[<>]/g, '').trim().slice(0, max);
}

function sanitizeHttpUrl(rawUrl, fallback = '') {
  const clean = String(rawUrl || '').trim();
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean.replace(/[<>"']/g, '').slice(0, 500);
  }
  return fallback;
}

function cleanPrimaryArtist(artistStr) {
  return String(artistStr || '').split(/,|&|\b(?:ft|feat|featuring)\.?/i)[0].trim();
}

function splitArtistCollaborators(artistStr) {
  return String(artistStr || '')
    .split(/,|&|\band\b|\b(?:ft|feat|featuring)\.?/i)
    .map(s => s.replace(/^[\s.,-]+|[\s.,-]+$/g, '').trim())
    .filter(s => s.length >= 2);
}

function stripFeaturedTag(title) {
  return String(title || '')
    .replace(/\((feat\.?|ft\.?|with|featuring)[^)]*\)/gi, ' ')
    .replace(/\[(feat\.?|ft\.?|with|featuring)[^\]]*\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTimedCache(cacheMap, key) {
  const entry = cacheMap.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cacheMap.delete(key);
    return null;
  }
  return entry.data;
}

function setTimedCache(cacheMap, key, data, ttlMs = PARITY_CACHE_TTL_MS, maxSize = 200) {
  setBoundedCache(cacheMap, key, { data, expiresAt: Date.now() + ttlMs }, maxSize);
}

function parseArtistsList(raw, fallbackList = []) {
  if (!raw || typeof raw !== 'string') return [...fallbackList];
  const seen = new Set();
  const list = [];
  for (const part of raw.split(',')) {
    const clean = sanitizeText(part, 80);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(clean);
    if (list.length >= 8) break;
  }
  return list.length > 0 ? list : [...fallbackList];
}

function lookupCachedYoutubeId(trackName, artistName) {
  const rawName = String(trackName || '').trim();
  const rawArtist = String(artistName || '').trim();
  if (!rawName) return null;

  const baseName = stripFeaturedTag(rawName);
  const primaryArtist = cleanPrimaryArtist(rawArtist);
  const candidates = [
    `${rawArtist} ${rawName}`,
    `${primaryArtist} ${rawName}`,
    `${primaryArtist} ${baseName}`,
    `${rawName} ${rawArtist}`,
    rawName,
    baseName
  ];

  for (const c of candidates) {
    const norm = c.trim().toLowerCase().replace(/\s+/g, ' ');
    if (norm && resolveCache.has(norm)) {
      const hit = resolveCache.get(norm);
      if (hit && hit.videoId) return hit.videoId;
    }
  }

  const nameNorm = normalizeMatchText(baseName);
  const artistNorm = normalizeMatchText(primaryArtist);
  if (!nameNorm) return null;

  const curatedHit = CURATED_CATALOG.find(item => {
    const itemTitle = normalizeMatchText(stripFeaturedTag(item.name));
    const itemArtist = normalizeMatchText(cleanPrimaryArtist(item.artist));
    if (itemTitle !== nameNorm) return false;
    return !artistNorm || itemArtist.includes(artistNorm) || artistNorm.includes(itemArtist);
  });
  return curatedHit ? curatedHit.youtubeId : null;
}

function formatDurationSeconds(sec) {
  const total = Math.max(0, Math.round(Number(sec) || 0));
  const mins = Math.floor(total / 60);
  const rem = String(total % 60).padStart(2, '0');
  return `${mins}:${rem}`;
}

function formatItunesTrack(item) {
  const totalSec = Math.round((item.trackTimeMillis || 180000) / 1000);
  const name = item.trackName || item.collectionName || 'Unknown Track';
  const artist = item.artistName || 'Unknown Artist';
  const youtubeId = lookupCachedYoutubeId(name, artist);
  return {
    id: `track-${item.trackId || Math.abs(name.length * 997)}`,
    name,
    artist,
    album: item.collectionName || 'Single',
    albumYear: (item.releaseDate || '').substring(0, 4) || String(new Date().getFullYear()),
    releaseDate: item.releaseDate || '',
    duration: totalSec,
    durationFormatted: formatDurationSeconds(totalSec),
    artwork: (item.artworkUrl100 || '').replace('100x100bb', '400x400bb') || DEFAULT_PLAYLIST_ARTWORK,
    previewUrl: item.previewUrl || '',
    youtubeId: youtubeId || null,
    type: 'track'
  };
}

function formatItunesCollection(item, forcedType = null) {
  const title = item.collectionName || item.trackName || 'Untitled Release';
  const trackCount = Number(item.trackCount) || 1;
  const isSingle = forcedType
    ? forcedType === 'single'
    : (/- Single$/i.test(title) || /- EP$/i.test(title) || trackCount <= 3);
  const releaseType = isSingle ? 'single' : 'album';
  return {
    id: `${releaseType}-${item.collectionId || item.trackId || normalizeMatchText(title).replace(/\s+/g, '-')}`,
    title,
    name: title,
    artist: item.artistName || item.collectionArtistName || 'Artist',
    releaseType,
    type: releaseType,
    releaseDate: item.releaseDate || `${(item.releaseDate || '2024').substring(0, 4)}-01-01T00:00:00Z`,
    year: (item.releaseDate || '').substring(0, 4) || '2024',
    artwork: (item.artworkUrl100 || '').replace('100x100bb', '400x400bb') || DEFAULT_PLAYLIST_ARTWORK,
    trackCount,
    genre: item.primaryGenreName || 'Music',
    album: title
  };
}

async function fetchItunesJson(itunesUrl, timeoutMs = 3500) {
  try {
    const res = await fetch(itunesUrl, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'User-Agent': 'PMusic-Server/1.0',
        'Accept': 'application/json'
      }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

function deterministicMonthlyListeners(artistName) {
  const key = String(artistName || '').trim().toLowerCase();
  const curated = CURATED_ARTIST_PROFILES[key];
  if (curated) {
    return {
      count: curated.monthlyListenersCount,
      formatted: curated.monthlyListenersCount.toLocaleString('en-US')
    };
  }
  const digest = crypto.createHash('sha256').update(key || 'artist').digest();
  const rawNum = digest.readUInt32BE(0);
  const count = 2500000 + (rawNum % 55000000);
  return {
    count,
    formatted: count.toLocaleString('en-US')
  };
}

function buildCuratedReleases(artists, limit = 24) {
  const artistNorms = artists.map(a => normalizeMatchText(a)).filter(Boolean);
  const sortedCatalog = [...CURATED_CATALOG].sort((a, b) => {
    const aMatch = artistNorms.some(an => normalizeMatchText(a.artist).includes(an));
    const bMatch = artistNorms.some(bn => normalizeMatchText(b.artist).includes(bn));
    if (aMatch !== bMatch) return aMatch ? -1 : 1;
    return Number(b.albumYear || 0) - Number(a.albumYear || 0);
  });

  const seen = new Set();
  const items = [];
  for (let idx = 0; idx < sortedCatalog.length; idx++) {
    const t = sortedCatalog[idx];
    const releaseType = (idx % 2 === 0 || t.name === t.album) ? 'single' : 'album';
    const title = releaseType === 'single' ? t.name : t.album;
    const key = `${normalizeMatchText(cleanPrimaryArtist(t.artist))}::${normalizeMatchText(title)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      id: `curated-${releaseType}-${t.id}`,
      title,
      name: title,
      artist: t.artist,
      album: t.album,
      releaseType,
      type: releaseType,
      releaseDate: `${t.albumYear || '2024'}-06-01T00:00:00Z`,
      year: t.albumYear || '2024',
      artwork: t.artwork,
      trackCount: releaseType === 'single' ? 1 : 12,
      genre: 'Pop',
      previewUrl: t.previewUrl || '',
      youtubeId: t.youtubeId || null,
      duration: t.duration,
      durationFormatted: t.durationFormatted
    });
    if (items.length >= limit) break;
  }
  return items;
}

async function buildWhatsNewFeed(artistsParam, typeParam, limitParam) {
  const defaultArtists = ['The Weeknd', 'Billie Eilish', 'Taylor Swift', 'Dua Lipa', 'Miley Cyrus', 'Harry Styles'];
  const artists = parseArtistsList(artistsParam, defaultArtists);
  const typeFilter = ['single', 'album'].includes(String(typeParam || '').toLowerCase())
    ? String(typeParam).toLowerCase()
    : 'all';
  const limit = Math.min(Math.max(Number(limitParam) || 24, 1), 50);

  const cacheKey = `whatsnew:${artists.map(a => a.toLowerCase()).sort().join('|')}:${typeFilter}:${limit}`;
  const cached = getTimedCache(whatsNewCache, cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const lookups = await Promise.all(
    artists.map(async (artist) => {
      const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(artist)}&media=music&entity=album,song&attribute=artistTerm&limit=12`;
      const data = await fetchItunesJson(itunesUrl, 3500);
      return { artist, results: Array.isArray(data?.results) ? data.results : [] };
    })
  );

  const seen = new Set();
  const liveItems = [];
  let usedLiveItunes = false;

  for (const { artist, results } of lookups) {
    if (results.length > 0) usedLiveItunes = true;
    const artistNorm = normalizeMatchText(artist);
    const trackByCollection = new Map();

    for (const r of results) {
      if (r.wrapperType === 'track') {
        const formatted = formatItunesTrack(r);
        const cKey = normalizeMatchText(r.collectionName || r.trackName);
        if (cKey && !trackByCollection.has(cKey)) {
          trackByCollection.set(cKey, formatted);
        }
      }
    }

    for (const r of results) {
      const rArtistRaw = r.artistName || r.collectionArtistName || '';
      const rArtistNorm = normalizeMatchText(rArtistRaw);
      const rPrimaryNorm = normalizeMatchText(cleanPrimaryArtist(rArtistRaw));
      if (artistNorm && rArtistNorm && !rArtistNorm.includes(artistNorm) && (!rPrimaryNorm || !artistNorm.includes(rPrimaryNorm))) {
        continue;
      }

      if (r.wrapperType === 'collection') {
        const rel = formatItunesCollection(r);
        const cKey = normalizeMatchText(rel.title);
        const matchTrack = trackByCollection.get(cKey);
        if (matchTrack) {
          rel.previewUrl = matchTrack.previewUrl || '';
          rel.duration = matchTrack.duration;
          rel.durationFormatted = matchTrack.durationFormatted;
          rel.youtubeId = matchTrack.youtubeId || lookupCachedYoutubeId(rel.title, rel.artist);
        } else {
          rel.previewUrl = '';
          rel.youtubeId = lookupCachedYoutubeId(rel.title, rel.artist);
        }
        const dedupKey = `${normalizeMatchText(cleanPrimaryArtist(rel.artist))}::${cKey}`;
        if (!seen.has(dedupKey)) {
          seen.add(dedupKey);
          liveItems.push(rel);
        }
      }
    }

    // Add standalone singles/recent tracks if collection wrapper wasn't returned for them
    for (const r of results) {
      if (r.wrapperType !== 'track') continue;
      const rArtistRaw = r.artistName || '';
      const rArtistNorm = normalizeMatchText(rArtistRaw);
      const rPrimaryNorm = normalizeMatchText(cleanPrimaryArtist(rArtistRaw));
      if (artistNorm && rArtistNorm && !rArtistNorm.includes(artistNorm) && (!rPrimaryNorm || !artistNorm.includes(rPrimaryNorm))) {
        continue;
      }
      const tr = formatItunesTrack(r);
      const colName = r.collectionName || tr.name;
      const isSingle = /- Single$/i.test(colName) || (Number(r.trackCount) > 0 && Number(r.trackCount) <= 3);
      const dedupKey = `${normalizeMatchText(cleanPrimaryArtist(tr.artist))}::${normalizeMatchText(colName)}`;
      if (!seen.has(dedupKey)) {
        seen.add(dedupKey);
        liveItems.push({
          id: `release-${tr.id}`,
          title: colName,
          name: colName,
          artist: tr.artist,
          album: colName,
          releaseType: isSingle ? 'single' : 'album',
          type: isSingle ? 'single' : 'album',
          releaseDate: tr.releaseDate || `${tr.albumYear}-01-01T00:00:00Z`,
          year: tr.albumYear,
          artwork: tr.artwork,
          trackCount: Number(r.trackCount) || 1,
          genre: r.primaryGenreName || 'Music',
          previewUrl: tr.previewUrl,
          youtubeId: tr.youtubeId,
          duration: tr.duration,
          durationFormatted: tr.durationFormatted
        });
      }
    }
  }

  let items = liveItems;
  let source = usedLiveItunes && liveItems.length > 0 ? 'itunes' : 'curated-fallback';
  if (items.length === 0) {
    items = buildCuratedReleases(artists, limit);
  }

  if (typeFilter !== 'all') {
    const filtered = items.filter(it => it.releaseType === typeFilter);
    items = filtered.length > 0 ? filtered : items;
  }

  items.sort((a, b) => String(b.releaseDate || b.year || '').localeCompare(String(a.releaseDate || a.year || '')));
  items = items.slice(0, limit);

  const result = {
    success: true,
    artists,
    count: items.length,
    items,
    releases: items,
    source,
    cached: false
  };
  setTimedCache(whatsNewCache, cacheKey, result, PARITY_CACHE_TTL_MS, 150);
  return result;
}

function enrichTrackYoutubeId(track) {
  if (!track) return null;
  const copy = { ...track };
  if (!copy.youtubeId) {
    copy.youtubeId = lookupCachedYoutubeId(copy.name, copy.artist);
  }
  if (!copy.type) copy.type = 'track';
  return copy;
}

function buildMixTracks(candidates, curatedFallback, { limit = 12, excludeIds = new Set(), offset = 0 } = {}) {
  const seen = new Set();
  const tracks = [];

  const pushUnique = (t) => {
    if (!t || !t.name) return false;
    const enriched = enrichTrackYoutubeId(t);
    const dedup = enriched.youtubeId
      ? `yt:${enriched.youtubeId}`
      : `${normalizeMatchText(enriched.name)}::${normalizeMatchText(cleanPrimaryArtist(enriched.artist))}`;
    if (seen.has(dedup) || excludeIds.has(dedup)) return false;
    seen.add(dedup);
    tracks.push(enriched);
    return true;
  };

  // Prefer tracks that already have youtubeId matched (from candidates first, then curatedFallback)
  for (const t of candidates) {
    const enriched = enrichTrackYoutubeId(t);
    if (enriched && enriched.youtubeId) {
      pushUnique(enriched);
      if (tracks.length >= limit) break;
    }
  }

  if (tracks.length < limit && curatedFallback.length > 0) {
    for (let i = 0; i < curatedFallback.length; i++) {
      const idx = (i + offset) % curatedFallback.length;
      pushUnique(curatedFallback[idx]);
      if (tracks.length >= limit) break;
    }
  }

  if (tracks.length < limit) {
    for (const t of candidates) {
      pushUnique(t);
      if (tracks.length >= limit) break;
    }
  }

  // Last resort ignoring excludeIds so mixes are never short
  if (tracks.length < Math.min(6, curatedFallback.length)) {
    for (let i = 0; i < curatedFallback.length; i++) {
      const idx = (i + offset) % curatedFallback.length;
      const t = enrichTrackYoutubeId(curatedFallback[idx]);
      const dedup = t.youtubeId ? `yt:${t.youtubeId}` : `${normalizeMatchText(t.name)}::${normalizeMatchText(cleanPrimaryArtist(t.artist))}`;
      if (!seen.has(dedup)) {
        seen.add(dedup);
        tracks.push(t);
      }
      if (tracks.length >= limit) break;
    }
  }

  return tracks;
}

async function buildMadeForYou(artistsParam, seedParam) {
  const defaultAnchors = ['The Weeknd', 'Taylor Swift', 'Billie Eilish', 'Coldplay'];
  const userArtists = parseArtistsList(artistsParam, []);
  const seedStr = sanitizeText(seedParam || '', 100);

  const seedArtists = [...userArtists];
  for (const a of defaultAnchors) {
    if (!seedArtists.some(x => x.toLowerCase() === a.toLowerCase())) {
      seedArtists.push(a);
    }
    if (seedArtists.length >= 4) break;
  }

  const cacheKey = `mfy:${userArtists.map(a => a.toLowerCase()).sort().join('|')}:${seedStr.toLowerCase()}`;
  const cached = getTimedCache(madeForYouCache, cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const querySpecs = [];
  if (seedStr) querySpecs.push({ key: 'seed', query: seedStr });
  for (const artist of userArtists.slice(0, 3)) {
    if (!querySpecs.some(s => s.query.toLowerCase() === artist.toLowerCase())) {
      querySpecs.push({ key: artist.toLowerCase(), query: artist });
    }
  }

  // If no custom seed/artists were sent, still fetch 1-2 quick queries or reuse cache cleanly
  if (querySpecs.length === 0) {
    querySpecs.push({ key: 'the weeknd', query: 'The Weeknd' });
    querySpecs.push({ key: 'billie eilish', query: 'Billie Eilish' });
  }

  const searchResults = await Promise.race([
    Promise.all(
      querySpecs.map(async (spec) => {
        const res = await proxySearch(spec.query, 15, 'auto').catch(() => ({ tracks: [] }));
        return { key: spec.key, tracks: Array.isArray(res?.tracks) ? res.tracks : [] };
      })
    ),
    new Promise(resolve => setTimeout(() => resolve([]), 4000))
  ]);

  const byKey = new Map();
  const allLiveTracks = [];
  for (const entry of searchResults) {
    const normalizedList = entry.tracks.map(enrichTrackYoutubeId).filter(Boolean);
    byKey.set(entry.key, normalizedList);
    allLiveTracks.push(...normalizedList);
  }

  const curatedMatched = CURATED_CATALOG.filter(item => {
    const itemA = normalizeMatchText(item.artist);
    const itemN = normalizeMatchText(item.name);
    const seedNorm = normalizeMatchText(seedStr);
    if (seedNorm && (itemN.includes(seedNorm) || itemA.includes(seedNorm))) return true;
    return seedArtists.some(sa => itemA.includes(normalizeMatchText(sa)));
  });

  const curatedRest = CURATED_CATALOG.filter(item => !curatedMatched.includes(item));
  const curatedOrdered = [...curatedMatched, ...curatedRest];

  const getPoolForAnchor = (anchor, offsetIdx) => {
    const anchorNorm = normalizeMatchText(anchor);
    const liveHit = byKey.get(anchor.toLowerCase()) || [];
    const liveFiltered = allLiveTracks.filter(t => normalizeMatchText(t.artist).includes(anchorNorm));
    const curatedAnchor = CURATED_CATALOG.filter(t => normalizeMatchText(t.artist).includes(anchorNorm));
    const seedLive = seedStr ? (byKey.get('seed') || []) : [];
    return [...liveHit, ...liveFiltered, ...curatedAnchor, ...seedLive.slice(offsetIdx * 2)];
  };

  const dailyMix1Tracks = buildMixTracks(getPoolForAnchor(seedArtists[0], 0), curatedOrdered, { limit: 10, offset: 0 });
  const usedInMix1 = new Set(dailyMix1Tracks.map(t => t.youtubeId ? `yt:${t.youtubeId}` : `${normalizeMatchText(t.name)}::${normalizeMatchText(cleanPrimaryArtist(t.artist))}`));

  const discoverPool = [
    ...(byKey.get('seed') || []),
    ...allLiveTracks.filter(t => t.youtubeId),
    ...curatedRest
  ];
  const discoverTracks = buildMixTracks(discoverPool, curatedOrdered, { limit: 12, excludeIds: usedInMix1, offset: 3 });

  const releaseRadarPool = [...allLiveTracks, ...CURATED_CATALOG].sort((a, b) => Number(b.albumYear || 0) - Number(a.albumYear || 0));
  const releaseRadarTracks = buildMixTracks(releaseRadarPool, [...CURATED_CATALOG].sort((a, b) => Number(b.albumYear || 0) - Number(a.albumYear || 0)), { limit: 12, offset: 1 });

  const dailyMix2Tracks = buildMixTracks(getPoolForAnchor(seedArtists[1], 1), curatedOrdered, { limit: 10, offset: 4 });
  const dailyMix3Tracks = buildMixTracks(getPoolForAnchor(seedArtists[2], 2), curatedOrdered, { limit: 10, offset: 8 });
  const dailyMix4Tracks = buildMixTracks(getPoolForAnchor(seedArtists[3], 3), curatedOrdered, { limit: 10, offset: 12 });

  const makeSubtitle = (tracks, fallbackText) => {
    const names = [];
    for (const t of tracks) {
      const p = cleanPrimaryArtist(t.artist);
      if (p && !names.includes(p)) names.push(p);
      if (names.length >= 3) break;
    }
    return names.length > 0 ? `${names.join(', ')} and more` : fallbackText;
  };

  const mixes = [
    {
      id: 'discover-weekly',
      title: 'Discover Weekly',
      subtitle: makeSubtitle(discoverTracks, 'Your weekly mixtape of fresh music'),
      description: seedStr ? `Fresh discoveries inspired by ${seedStr}.` : 'Your weekly mixtape of fresh music. Enjoy new music and deep cuts picked for you.',
      curator: 'Made for You',
      type: 'discover-weekly',
      accentColor: '#1e3264',
      artwork: discoverTracks[0]?.artwork || 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&auto=format&fit=crop&q=80',
      seedArtists,
      trackCount: discoverTracks.length,
      tracks: discoverTracks
    },
    {
      id: 'release-radar',
      title: 'Release Radar',
      subtitle: makeSubtitle(releaseRadarTracks, 'Catch all the latest music from artists you follow'),
      description: 'Catch all the latest music from artists you follow, plus new singles picked for you.',
      curator: 'Made for You',
      type: 'release-radar',
      accentColor: '#006450',
      artwork: releaseRadarTracks[0]?.artwork || 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80',
      seedArtists,
      trackCount: releaseRadarTracks.length,
      tracks: releaseRadarTracks
    },
    {
      id: 'daily-mix-1',
      title: 'Daily Mix 1',
      subtitle: makeSubtitle(dailyMix1Tracks, `${seedArtists[0]} and similar artists`),
      description: `Featuring ${seedArtists[0]} and curated hits tailored to your taste.`,
      curator: 'Made for You',
      type: 'daily-mix',
      mixNumber: 1,
      accentColor: '#1db954',
      artwork: dailyMix1Tracks[0]?.artwork || DEFAULT_PLAYLIST_ARTWORK,
      seedArtists: [seedArtists[0]],
      trackCount: dailyMix1Tracks.length,
      tracks: dailyMix1Tracks
    },
    {
      id: 'daily-mix-2',
      title: 'Daily Mix 2',
      subtitle: makeSubtitle(dailyMix2Tracks, `${seedArtists[1]} and similar artists`),
      description: `Featuring ${seedArtists[1]} and complementary chart favorites.`,
      curator: 'Made for You',
      type: 'daily-mix',
      mixNumber: 2,
      accentColor: '#e8115b',
      artwork: dailyMix2Tracks[0]?.artwork || DEFAULT_PLAYLIST_ARTWORK,
      seedArtists: [seedArtists[1]],
      trackCount: dailyMix2Tracks.length,
      tracks: dailyMix2Tracks
    },
    {
      id: 'daily-mix-3',
      title: 'Daily Mix 3',
      subtitle: makeSubtitle(dailyMix3Tracks, `${seedArtists[2]} and similar artists`),
      description: `Featuring ${seedArtists[2]} and essential mood tracks.`,
      curator: 'Made for You',
      type: 'daily-mix',
      mixNumber: 3,
      accentColor: '#8400e7',
      artwork: dailyMix3Tracks[0]?.artwork || DEFAULT_PLAYLIST_ARTWORK,
      seedArtists: [seedArtists[2]],
      trackCount: dailyMix3Tracks.length,
      tracks: dailyMix3Tracks
    },
    {
      id: 'daily-mix-4',
      title: 'Daily Mix 4',
      subtitle: makeSubtitle(dailyMix4Tracks, `${seedArtists[3]} and similar artists`),
      description: `Featuring ${seedArtists[3]} and energetic throwbacks.`,
      curator: 'Made for You',
      type: 'daily-mix',
      mixNumber: 4,
      accentColor: '#d84000',
      artwork: dailyMix4Tracks[0]?.artwork || DEFAULT_PLAYLIST_ARTWORK,
      seedArtists: [seedArtists[3]],
      trackCount: dailyMix4Tracks.length,
      tracks: dailyMix4Tracks
    }
  ];

  const payload = {
    success: true,
    seed: { artists: seedArtists, query: seedStr },
    count: mixes.length,
    mixes,
    cached: false
  };
  setTimedCache(madeForYouCache, cacheKey, payload, PARITY_CACHE_TTL_MS, 120);
  return payload;
}

async function buildArtistProfile(rawName) {
  const queryName = sanitizeText(rawName, 120);
  if (!queryName) return null;

  const cacheKey = queryName.toLowerCase();
  const cached = getTimedCache(artistProfileCache, cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const curatedMeta = CURATED_ARTIST_PROFILES[cacheKey] || null;
  let canonicalName = curatedMeta ? curatedMeta.name : queryName;
  let genre = curatedMeta ? curatedMeta.genre : 'Pop / Music';
  let itunesArtistId = null;

  // 1. iTunes Search for artist entity
  const artistSearch = await fetchItunesJson(
    `https://itunes.apple.com/search?term=${encodeURIComponent(queryName)}&media=music&entity=musicArtist&limit=5`,
    3500
  );
  const artistCandidates = Array.isArray(artistSearch?.results)
    ? artistSearch.results.filter(r => r.wrapperType === 'artist' || r.artistType === 'Artist')
    : [];

  const exactArtist = artistCandidates.find(a => String(a.artistName || '').toLowerCase() === cacheKey) || artistCandidates[0];
  if (exactArtist) {
    itunesArtistId = exactArtist.artistId || null;
    canonicalName = exactArtist.artistName || canonicalName;
    genre = exactArtist.primaryGenreName || genre;
  }

  // 2. Parallel iTunes Lookup (songs + albums) or fallback search
  let songResults = [];
  let albumResults = [];
  if (itunesArtistId) {
    const [songLookup, albumLookup] = await Promise.all([
      fetchItunesJson(`https://itunes.apple.com/lookup?id=${itunesArtistId}&entity=song&limit=25`, 3500),
      fetchItunesJson(`https://itunes.apple.com/lookup?id=${itunesArtistId}&entity=album&limit=30`, 3500)
    ]);
    songResults = Array.isArray(songLookup?.results) ? songLookup.results : [];
    albumResults = Array.isArray(albumLookup?.results) ? albumLookup.results : [];
  } else {
    const fallbackSearch = await fetchItunesJson(
      `https://itunes.apple.com/search?term=${encodeURIComponent(queryName)}&media=music&entity=song,album&limit=25`,
      3500
    );
    const allRes = Array.isArray(fallbackSearch?.results) ? fallbackSearch.results : [];
    songResults = allRes.filter(r => r.wrapperType === 'track');
    albumResults = allRes.filter(r => r.wrapperType === 'collection');
  }

  const normCanonical = normalizeMatchText(canonicalName);
  const topTracks = [];
  const seenTrackKeys = new Set();
  const appearsOn = [];
  const seenAppearsKeys = new Set();
  const collaboratorNames = new Set();

  // Seed curated tracks for this artist first so cached youtubeIds always appear prominently
  const curatedTracks = CURATED_CATALOG.filter(item => {
    const pArtist = normalizeMatchText(cleanPrimaryArtist(item.artist));
    return pArtist === normCanonical || normalizeMatchText(item.artist).includes(normCanonical);
  });

  for (const ct of curatedTracks) {
    const isPrimary = normalizeMatchText(cleanPrimaryArtist(ct.artist)) === normCanonical;
    for (const cName of splitArtistCollaborators(ct.artist)) {
      if (normalizeMatchText(cName) !== normCanonical) collaboratorNames.add(cName);
    }
    if (isPrimary) {
      const tk = normalizeMatchText(stripFeaturedTag(ct.name));
      if (!seenTrackKeys.has(tk)) {
        seenTrackKeys.add(tk);
        topTracks.push(enrichTrackYoutubeId(ct));
      }
    } else {
      const ak = normalizeMatchText(ct.album || ct.name);
      if (!seenAppearsKeys.has(ak)) {
        seenAppearsKeys.add(ak);
        appearsOn.push({
          id: `appears-${ct.id}`,
          title: ct.album || ct.name,
          name: ct.album || ct.name,
          artist: ct.artist,
          year: ct.albumYear || '2024',
          releaseDate: `${ct.albumYear || '2024'}-01-01T00:00:00Z`,
          artwork: ct.artwork,
          trackName: ct.name,
          type: 'album'
        });
      }
    }
  }

  // Classify iTunes tracks into topTracks vs appearsOn & extract collaborators
  for (const item of songResults) {
    if (item.wrapperType !== 'track') continue;
    const tr = formatItunesTrack(item);
    const primaryItemArtist = normalizeMatchText(cleanPrimaryArtist(item.artistName || ''));
    const colArtistNorm = normalizeMatchText(cleanPrimaryArtist(item.collectionArtistName || ''));

    for (const cName of splitArtistCollaborators(item.artistName)) {
      if (normalizeMatchText(cName) !== normCanonical) collaboratorNames.add(cName);
    }
    const featMatch = String(item.trackName || '').match(/\((?:feat\.?|ft\.?|with)\s+([^)]+)\)/i);
    if (featMatch && featMatch[1]) {
      for (const cName of splitArtistCollaborators(featMatch[1])) {
        if (normalizeMatchText(cName) !== normCanonical) collaboratorNames.add(cName);
      }
    }

    const isPrimaryArtist = primaryItemArtist === normCanonical ||
      (primaryItemArtist.includes(normCanonical) && !colArtistNorm) ||
      (!colArtistNorm && normalizeMatchText(item.artistName || '').startsWith(normCanonical));

    if (isPrimaryArtist && (!colArtistNorm || colArtistNorm === normCanonical)) {
      const tk = normalizeMatchText(stripFeaturedTag(tr.name));
      if (!seenTrackKeys.has(tk)) {
        seenTrackKeys.add(tk);
        topTracks.push(tr);
      }
    } else {
      const albumTitle = item.collectionName || tr.name;
      const ak = normalizeMatchText(albumTitle);
      if (ak && !seenAppearsKeys.has(ak)) {
        seenAppearsKeys.add(ak);
        appearsOn.push({
          id: `appears-${item.collectionId || item.trackId || ak.replace(/\s+/g, '-')}`,
          title: albumTitle,
          name: albumTitle,
          artist: item.collectionArtistName || item.artistName || 'Various Artists',
          year: tr.albumYear,
          releaseDate: tr.releaseDate,
          artwork: tr.artwork,
          trackName: tr.name,
          type: 'album'
        });
      }
    }
  }

  // Classify iTunes collections into albums vs singles
  const albums = [];
  const singles = [];
  const seenAlbumKeys = new Set();
  const seenSingleKeys = new Set();

  for (const item of albumResults) {
    if (item.wrapperType !== 'collection') continue;
    const rel = formatItunesCollection(item);
    const relArtistNorm = normalizeMatchText(cleanPrimaryArtist(rel.artist));
    if (relArtistNorm && normCanonical && !relArtistNorm.includes(normCanonical) && !normCanonical.includes(relArtistNorm)) {
      const ak = normalizeMatchText(rel.title);
      if (!seenAppearsKeys.has(ak)) {
        seenAppearsKeys.add(ak);
        appearsOn.push({
          id: `appears-${rel.id}`,
          title: rel.title,
          name: rel.title,
          artist: rel.artist,
          year: rel.year,
          releaseDate: rel.releaseDate,
          artwork: rel.artwork,
          type: 'album'
        });
      }
      continue;
    }

    const key = normalizeMatchText(rel.title.replace(/\s*-\s*(single|ep)$/i, ''));
    if (rel.releaseType === 'single') {
      if (!seenSingleKeys.has(key)) {
        seenSingleKeys.add(key);
        singles.push(rel);
      }
    } else {
      if (!seenAlbumKeys.has(key)) {
        seenAlbumKeys.add(key);
        albums.push(rel);
      }
    }
  }

  // Fallback albums/singles from curated tracks if iTunes returned none
  if (albums.length === 0 && singles.length === 0) {
    for (const ct of curatedTracks) {
      const aKey = normalizeMatchText(ct.album);
      if (ct.album && !seenAlbumKeys.has(aKey)) {
        seenAlbumKeys.add(aKey);
        albums.push({
          id: `album-${ct.id}`,
          title: ct.album,
          name: ct.album,
          artist: canonicalName,
          releaseType: 'album',
          type: 'album',
          releaseDate: `${ct.albumYear || '2020'}-01-01T00:00:00Z`,
          year: ct.albumYear || '2020',
          artwork: ct.artwork,
          trackCount: 12,
          genre
        });
      }
      const sKey = normalizeMatchText(ct.name);
      if (!seenSingleKeys.has(sKey)) {
        seenSingleKeys.add(sKey);
        singles.push({
          id: `single-${ct.id}`,
          title: ct.name,
          name: ct.name,
          artist: ct.artist,
          releaseType: 'single',
          type: 'single',
          releaseDate: `${ct.albumYear || '2020'}-01-01T00:00:00Z`,
          year: ct.albumYear || '2020',
          artwork: ct.artwork,
          trackCount: 1,
          genre
        });
      }
    }
  }

  albums.sort((a, b) => String(b.releaseDate || b.year || '').localeCompare(String(a.releaseDate || a.year || '')));
  singles.sort((a, b) => String(b.releaseDate || b.year || '').localeCompare(String(a.releaseDate || a.year || '')));

  // Build relatedArtists from collaborators + curated metadata
  const relatedArtists = [];
  const seenRelated = new Set([normCanonical]);
  const addRelated = (rName) => {
    const clean = sanitizeText(rName, 80);
    const rNorm = normalizeMatchText(clean);
    if (!rNorm || seenRelated.has(rNorm)) return;
    seenRelated.add(rNorm);
    const profile = CURATED_ARTIST_PROFILES[clean.toLowerCase()];
    const curatedTrack = CURATED_CATALOG.find(c => normalizeMatchText(cleanPrimaryArtist(c.artist)) === rNorm);
    relatedArtists.push({
      id: `artist-${rNorm.replace(/\s+/g, '-')}`,
      name: profile ? profile.name : clean,
      genre: profile ? profile.genre : genre,
      followers: `${deterministicMonthlyListeners(clean).formatted} monthly listeners`,
      image: profile ? profile.image : (curatedTrack ? curatedTrack.artwork : DEFAULT_ARTIST_IMAGE),
      verified: true,
      type: 'artist'
    });
  };

  for (const c of collaboratorNames) {
    addRelated(c);
    if (relatedArtists.length >= 6) break;
  }
  if (curatedMeta && Array.isArray(curatedMeta.related)) {
    for (const r of curatedMeta.related) {
      addRelated(r);
      if (relatedArtists.length >= 8) break;
    }
  }
  if (relatedArtists.length < 4) {
    const genreWord = normalizeMatchText(genre).split(' ')[0] || '';
    for (const p of Object.values(CURATED_ARTIST_PROFILES)) {
      if (genreWord && normalizeMatchText(p.genre).includes(genreWord)) {
        addRelated(p.name);
      }
      if (relatedArtists.length >= 6) break;
    }
    for (const p of Object.values(CURATED_ARTIST_PROFILES)) {
      addRelated(p.name);
      if (relatedArtists.length >= 6) break;
    }
  }

  const listeners = deterministicMonthlyListeners(canonicalName);
  const artistImage = curatedMeta?.image ||
    topTracks[0]?.artwork ||
    albums[0]?.artwork ||
    singles[0]?.artwork ||
    DEFAULT_ARTIST_IMAGE;

  const sampleHighlight = albums[0]?.title || topTracks[0]?.name || 'essential hits';
  const bio = curatedMeta?.bio ||
    `${canonicalName} is a verified ${genre} artist on PMusic known for ${sampleHighlight}${topTracks[1] ? ` and ${topTracks[1].name}` : ''}.`;

  const result = {
    success: true,
    id: `artist-${normCanonical.replace(/\s+/g, '-')}`,
    name: canonicalName,
    verified: true,
    genre,
    image: artistImage,
    monthlyListeners: listeners.formatted,
    monthlyListenersCount: listeners.count,
    followers: `${listeners.formatted} monthly listeners`,
    bio,
    topTracks: topTracks.slice(0, 15),
    albums: albums.slice(0, 20),
    singles: singles.slice(0, 20),
    appearsOn: appearsOn.slice(0, 16),
    relatedArtists: relatedArtists.slice(0, 8),
    source: (songResults.length > 0 || albumResults.length > 0) ? 'itunes' : 'curated-fallback',
    cached: false
  };

  setTimedCache(artistProfileCache, cacheKey, result, PARITY_CACHE_TTL_MS, 200);
  return result;
}

function normalizeRecentTrack(item) {
  if (!item || typeof item !== 'object') return null;
  const name = sanitizeText(item.name || item.title || '', 160);
  if (!name) return null;
  const artist = sanitizeText(item.artist || 'Unknown Artist', 160);
  const id = sanitizeText(item.id || `recent-${normalizeMatchText(name).replace(/\s+/g, '-')}`, 120);
  return {
    id,
    name,
    artist,
    album: sanitizeText(item.album || '', 160),
    duration: Math.max(0, Number(item.duration) || 0),
    durationFormatted: sanitizeText(item.durationFormatted || '', 20),
    artwork: sanitizeHttpUrl(item.artwork || item.artworkUrl || '', ''),
    previewUrl: sanitizeHttpUrl(item.previewUrl || item.audioUrl || '', ''),
    youtubeId: sanitizeText(item.youtubeId || '', 32) || null,
    type: sanitizeText(item.type || 'track', 32),
    playedAt: Number(item.playedAt) || Date.now()
  };
}

function normalizeUserPreferences(raw) {
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};

  const followingArtists = [];
  const seenArtists = new Set();
  if (Array.isArray(src.followingArtists)) {
    for (const a of src.followingArtists) {
      const clean = sanitizeText(a, 100);
      const key = clean.toLowerCase();
      if (clean && !seenArtists.has(key)) {
        seenArtists.add(key);
        followingArtists.push(clean);
        if (followingArtists.length >= 200) break;
      }
    }
  }

  const recentlyPlayed = [];
  const seenRecent = new Set();
  if (Array.isArray(src.recentlyPlayed)) {
    for (const item of src.recentlyPlayed) {
      const norm = normalizeRecentTrack(item);
      if (!norm) continue;
      const key = norm.id || `${norm.name.toLowerCase()}::${norm.artist.toLowerCase()}`;
      if (!seenRecent.has(key)) {
        seenRecent.add(key);
        recentlyPlayed.push(norm);
        if (recentlyPlayed.length >= 30) break;
      }
    }
  }

  const rawCf = src.crossfadeSec !== undefined ? Number(src.crossfadeSec) : DEFAULT_USER_PREFERENCES.crossfadeSec;
  const crossfadeSec = Number.isFinite(rawCf)
    ? Math.min(12, Math.max(0, Number(rawCf.toFixed(1))))
    : DEFAULT_USER_PREFERENCES.crossfadeSec;

  const toBool = (val, defVal) => {
    if (val === undefined || val === null) return defVal;
    if (typeof val === 'string') return val.toLowerCase() !== 'false' && val !== '0' && val !== '';
    return Boolean(val);
  };

  return {
    followingArtists,
    recentlyPlayed,
    crossfadeSec,
    autoplay: toBool(src.autoplay, DEFAULT_USER_PREFERENCES.autoplay),
    normalizeVolume: toBool(src.normalizeVolume, DEFAULT_USER_PREFERENCES.normalizeVolume),
    monoAudio: toBool(src.monoAudio, DEFAULT_USER_PREFERENCES.monoAudio),
    fastStart: toBool(src.fastStart, DEFAULT_USER_PREFERENCES.fastStart)
  };
}

function mergeUserPreferences(existingPrefs, payload) {
  const current = normalizeUserPreferences(existingPrefs);
  const src = (payload && payload.preferences && typeof payload.preferences === 'object' && !Array.isArray(payload.preferences))
    ? payload.preferences
    : (payload && typeof payload === 'object' ? payload : {});

  const next = { ...current };

  if (Array.isArray(src.followingArtists)) {
    next.followingArtists = src.followingArtists;
  }
  if (typeof src.followArtist === 'string') {
    const cleanFollow = sanitizeText(src.followArtist, 100);
    if (cleanFollow && !next.followingArtists.some(a => a.toLowerCase() === cleanFollow.toLowerCase())) {
      next.followingArtists = [...next.followingArtists, cleanFollow];
    }
  }
  if (typeof src.unfollowArtist === 'string') {
    const target = sanitizeText(src.unfollowArtist, 100).toLowerCase();
    if (target) {
      next.followingArtists = next.followingArtists.filter(a => a.toLowerCase() !== target);
    }
  }

  if (Array.isArray(src.recentlyPlayed)) {
    next.recentlyPlayed = src.recentlyPlayed;
  }
  if (src.addRecentlyPlayed && typeof src.addRecentlyPlayed === 'object') {
    const normNew = normalizeRecentTrack(src.addRecentlyPlayed);
    if (normNew) {
      next.recentlyPlayed = [
        normNew,
        ...next.recentlyPlayed.filter(item => item.id !== normNew.id)
      ].slice(0, 30);
    }
  }

  if (src.crossfadeSec !== undefined) next.crossfadeSec = src.crossfadeSec;
  if (src.autoplay !== undefined) next.autoplay = src.autoplay;
  if (src.normalizeVolume !== undefined) next.normalizeVolume = src.normalizeVolume;
  if (src.monoAudio !== undefined) next.monoAudio = src.monoAudio;
  if (src.fastStart !== undefined) next.fastStart = src.fastStart;

  return normalizeUserPreferences(next);
}

// In-memory lyrics cache
const lyricsCache = new Map();

// Real-time lyrics fetcher from LRCLIB (supports synced and plain lyrics)
async function fetchLyrics(track, artist) {
  const cacheKey = `${artist || ''} - ${track || ''}`.trim().toLowerCase();
  if (lyricsCache.has(cacheKey)) {
    return lyricsCache.get(cacheKey);
  }

  try {
    const qTrack = encodeURIComponent(track || '');
    const qArtist = encodeURIComponent(artist || '');
    const apiUrl = `https://lrclib.net/api/get?track_name=${qTrack}&artist_name=${qArtist}`;
    const res = await fetch(apiUrl, {
      signal: AbortSignal.timeout(3000),
      headers: {
        'User-Agent': 'PMusic-Server/1.0 (https://github.com/PriyanshuTarsauliya/PMusic-)'
      }
    });

    if (res.ok) {
      const data = await res.json();
      const result = {
        found: true,
        trackName: data.trackName || track,
        artistName: data.artistName || artist,
        plainLyrics: data.plainLyrics || null,
        syncedLyrics: data.syncedLyrics || null,
        instrumental: !!data.instrumental
      };
      setBoundedCache(lyricsCache, cacheKey, result, 400);
      return result;
    }

    // Fallback search if exact match doesn't hit
    const searchRes = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(`${artist || ''} ${track || ''}`)}`, {
      signal: AbortSignal.timeout(3000),
      headers: {
        'User-Agent': 'PMusic-Server/1.0 (https://github.com/PriyanshuTarsauliya/PMusic-)'
      }
    });
    if (searchRes.ok) {
      const list = await searchRes.json();
      if (Array.isArray(list) && list.length > 0) {
        const first = list[0];
        const result = {
          found: true,
          trackName: first.trackName || track,
          artistName: first.artistName || artist,
          plainLyrics: first.plainLyrics || null,
          syncedLyrics: first.syncedLyrics || null,
          instrumental: !!first.instrumental
        };
        setBoundedCache(lyricsCache, cacheKey, result, 400);
        return result;
      }
    }
  } catch (err) {
    console.error('Error fetching lyrics:', err.message);
  }

  const notFound = { found: false, plainLyrics: null, syncedLyrics: null, instrumental: false };
  setBoundedCache(lyricsCache, cacheKey, notFound, 400);
  return notFound;
}

// In-memory server search cache
const serverSearchCache = new Map();

// High-speed YouTube Search scraper for full-length songs and Hindi/Regional tracks
async function searchYouTube(query, limit = 25) {
  const cacheKey = `yt_${query.trim().toLowerCase()}_${limit}`;
  if (serverSearchCache.has(cacheKey)) {
    return serverSearchCache.get(cacheKey);
  }

  try {
    const searchUrl = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query);
    const res = await fetch(searchUrl, {
      signal: AbortSignal.timeout(3500),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'hi,en-US;q=0.9,en;q=0.8',
        'Cookie': 'CONSENT=YES+cb.20210328-17-p0.en+FX+478; SOCS=CAESEwgDEgk0ODEzNzg5MjQaAmVuIAEaBgiA_LyaBg'
      }
    });
    const html = await res.text();
    const tracks = [];
    const m = html.match(/ytInitialData\s*=\s*({.+?});<\/script>/);
    if (m) {
      try {
        const data = JSON.parse(m[1]);
        const contents = data.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents;
        const items = contents?.[0]?.itemSectionRenderer?.contents || [];
        for (const item of items) {
          const v = item.videoRenderer;
          if (v && v.videoId) {
            const title = v.title?.runs?.map(r => r.text).join('') || v.title?.simpleText || 'Unknown Song';
            const channel = v.ownerText?.runs?.map(r => r.text).join('') || 'YouTube Music';
            const lengthStr = v.lengthText?.simpleText || '3:30';
            const parts = lengthStr.split(':').map(Number);
            let totalSec = 210;
            if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
              totalSec = parts[0] * 60 + parts[1];
            } else if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
              totalSec = parts[0] * 3600 + parts[1] * 60 + parts[2];
            }
            const thumb = v.thumbnail?.thumbnails?.slice(-1)[0]?.url || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
            tracks.push({
              id: `yt-${v.videoId}`,
              name: title,
              artist: channel,
              album: 'YouTube Music',
              albumYear: new Date().getFullYear().toString(),
              duration: totalSec,
              durationFormatted: lengthStr,
              artwork: thumb,
              previewUrl: '',
              youtubeId: v.videoId,
              type: 'track',
              source: 'youtube'
            });
            if (tracks.length >= limit) break;
          }
        }
      } catch (e) {
        console.error('YouTube initialData parse error:', e.message);
      }
    }

    if (tracks.length === 0) {
      const videoIds = [...new Set([...html.matchAll(/\/watch\?v=([a-zA-Z0-9_-]{11})/g)].map(x => x[1]))];
      for (const vid of videoIds.slice(0, limit)) {
        tracks.push({
          id: `yt-${vid}`,
          name: query,
          artist: 'YouTube Music',
          album: 'YouTube Music',
          albumYear: new Date().getFullYear().toString(),
          duration: 210,
          durationFormatted: '3:30',
          artwork: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          previewUrl: '',
          youtubeId: vid,
          type: 'track',
          source: 'youtube'
        });
      }
    }

    setBoundedCache(serverSearchCache, cacheKey, tracks, 300);
    return tracks;
  } catch (err) {
    console.error('searchYouTube error:', err.message);
    return [];
  }
}

// Server-side Multi-Source Search (YouTube + iTunes) with Hindi language optimization
async function proxySearch(term, limit = 50, source = 'auto') {
  const cacheKey = `${term.trim().toLowerCase()}_${limit}_${source}`;
  if (serverSearchCache.has(cacheKey)) {
    return serverSearchCache.get(cacheKey);
  }

  const isHindi = /[\u0900-\u097F]/.test(term);
  const tasks = [];

  // 1. YouTube Search
  tasks.push(searchYouTube(term, limit).catch(err => {
    console.error('YouTube search error:', err.message);
    return [];
  }));

  // 2. iTunes Search (unless source explicitly set to youtube only)
  if (source !== 'youtube') {
    tasks.push((async () => {
      try {
        const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song,album,musicArtist&limit=${limit}`;
        const res = await fetch(itunesUrl, {
          signal: AbortSignal.timeout(3500),
          headers: {
            'User-Agent': 'PMusic-Server/1.0',
            'Accept': 'application/json'
          }
        });
        if (res.ok) {
          const data = await res.json();
          const tracks = [];
          const artists = [];
          const albums = [];

          (data.results || []).forEach(item => {
            if (item.wrapperType === 'track') {
              const totalSec = Math.round((item.trackTimeMillis || 180000) / 1000);
              const mins = Math.floor(totalSec / 60);
              const secs = String(totalSec % 60).padStart(2, '0');
              tracks.push({
                id: `track-${item.trackId}`,
                name: item.trackName,
                artist: item.artistName,
                album: item.collectionName || 'Single',
                albumYear: (item.releaseDate || '').substring(0, 4),
                duration: totalSec,
                durationFormatted: `${mins}:${secs}`,
                artwork: (item.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
                previewUrl: item.previewUrl,
                youtubeId: null,
                type: 'track'
              });
            } else if (item.wrapperType === 'artist') {
              artists.push({
                id: `artist-${item.artistId}`,
                name: item.artistName,
                genre: item.primaryGenreName || 'Artist',
                followers: 'Verified Artist',
                image: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=300&auto=format&fit=crop&q=80',
                type: 'artist'
              });
            } else if (item.wrapperType === 'collection') {
              albums.push({
                id: `album-${item.collectionId}`,
                title: item.collectionName,
                artist: item.artistName,
                year: (item.releaseDate || '').substring(0, 4),
                artwork: (item.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
                type: 'album'
              });
            }
          });
          return { tracks, artists, albums };
        }
      } catch (err) {
        console.error('iTunes proxy error:', err.message);
      }
      return { tracks: [], artists: [], albums: [] };
    })());
  }

  const [ytTracksResult, itunesResult] = await Promise.all(tasks);
  const ytTracks = Array.isArray(ytTracksResult) ? ytTracksResult : [];
  const itunes = itunesResult || { tracks: [], artists: [], albums: [] };

  // Pre-match YouTube IDs onto iTunes tracks using already-fetched results (0ms playback startup!)
  let resolveCacheUpdated = false;
  for (const it of itunes.tracks) {
    const k = `${it.artist || ''} ${it.name || ''}`.trim().toLowerCase().replace(/\s+/g, ' ');
    if (resolveCache.has(k)) {
      it.youtubeId = resolveCache.get(k).videoId;
      continue;
    }
    const nameN = normalizeMatchText(it.name);
    const artistFirst = normalizeMatchText(it.artist).split(' ')[0] || '';
    const matchYt = ytTracks.find(y => {
      const ytTitle = normalizeMatchText(`${y.name} ${y.artist}`);
      return nameN.length >= 3 && ytTitle.includes(nameN) && (!artistFirst || ytTitle.includes(artistFirst));
    });
    if (matchYt && matchYt.youtubeId) {
      it.youtubeId = matchYt.youtubeId;
      setBoundedCache(resolveCache, k, { videoId: matchYt.youtubeId, query: k }, 1000);
      resolveCacheUpdated = true;
    }
  }
  if (resolveCacheUpdated) scheduleSaveResolveCache();

  let combinedTracks = [];
  if (isHindi || source === 'youtube') {
    // Hindi queries or YouTube requests: prioritize YouTube songs at top
    combinedTracks = [...ytTracks, ...itunes.tracks];
  } else {
    // General queries: interleave top YouTube songs with iTunes results
    combinedTracks = [...ytTracks.slice(0, 6), ...itunes.tracks, ...ytTracks.slice(6)];
  }

  // De-duplicate tracks by youtubeId or title/artist
  const seenIds = new Set();
  const uniqueTracks = [];
  for (const t of combinedTracks) {
    const key = t.youtubeId ? `yt-${t.youtubeId}` : `t-${(t.name || '').toLowerCase()}-${(t.artist || '').toLowerCase()}`;
    if (!seenIds.has(key)) {
      seenIds.add(key);
      uniqueTracks.push(t);
    }
  }

  const result = {
    success: true,
    query: term,
    total: uniqueTracks.length + (itunes.artists || []).length + (itunes.albums || []).length,
    tracks: uniqueTracks.slice(0, limit),
    artists: itunes.artists || [],
    albums: itunes.albums || [],
    playlists: []
  };

  setBoundedCache(serverSearchCache, cacheKey, result, 300);
  return result;
}

// Spotify-style Song/Artist Radio generator (Autoplay & Go to Radio)
function detectScriptTag(text) {
  const s = String(text || '');
  if (/[\u0900-\u097F]/.test(s)) return 'hi';
  if (/[\u0A00-\u0A7F]/.test(s)) return 'pa';
  if (/[\u0B80-\u0BFF]/.test(s)) return 'ta';
  if (/[\u0C00-\u0C7F]/.test(s)) return 'te';
  if (/[\uAC00-\uD7AF]/.test(s)) return 'ko';
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(s)) return 'ja';
  if (/\b(tum|dil|pyaar|ishq|teri|mera|tere|mere|yaar|zindagi|kuch|hai|hoon|mohabbat|channa|kesariya|tumse)\b/i.test(s)) return 'hi';
  return 'en';
}

async function buildRadioQueue(track, artist, limit = 18, opts = {}) {
  const seedTrack = String(track || '').trim().slice(0, 100);
  const seedArtist = String(artist || '').trim().slice(0, 100);
  const discovery = Math.min(Math.max(Number(opts.discovery ?? 40), 0), 100);
  const langLock = opts.langLock === '1' || opts.langLock === true;
  const mood = String(opts.mood || '').trim().toLowerCase().slice(0, 32);
  const excludeArtists = new Set(
    String(opts.excludeArtists || '').split(',').map(s => normalizeMatchText(s)).filter(Boolean)
  );
  const excludeIds = new Set(
    String(opts.excludeIds || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  );

  const hasCustomOpts = discovery !== 40 || langLock || !!mood || excludeArtists.size > 0 || excludeIds.size > 0;
  const cacheKey = `radio_${seedArtist.toLowerCase()}_${seedTrack.toLowerCase()}_${limit}`;
  if (!hasCustomOpts && radioCache.has(cacheKey)) {
    return radioCache.get(cacheKey);
  }

  const cleanArtist = seedArtist.split(/,|&|\bft\.?\b|\bfeat\.?\b/i)[0].trim() || seedArtist;
  const moodHint = mood ? ` ${mood}` : '';
  const searchQuery = `${cleanArtist || seedTrack || 'top hits'}${moodHint}`.trim();
  const [searchRes, mixYt] = await Promise.all([
    proxySearch(searchQuery, 28, 'auto').catch(() => ({ tracks: [] })),
    searchYouTube(`${cleanArtist} ${seedTrack}${moodHint} mix hits official audio`, 14).catch(() => [])
  ]);

  const seedNorm = normalizeMatchText(seedTrack);
  const seedArtistNorm = normalizeMatchText(cleanArtist);
  const seedLang = detectScriptTag(`${seedTrack} ${seedArtist}`);
  const discFrac = discovery / 100; // 0 = familiar, 1 = discovery

  const weights = {
    artistAdj: Number((0.32 * (1 - discFrac * 0.85)).toFixed(3)),
    discovery: Number((0.28 * discFrac).toFixed(3)),
    language: langLock ? 0.30 : 0.14,
    durationProx: 0.12,
    moodHint: mood ? 0.14 : 0.04,
    curatedAnchor: Number((0.10 * (1 - discFrac * 0.5)).toFixed(3))
  };

  const pool = [...(searchRes.tracks || []), ...(Array.isArray(mixYt) ? mixYt : []), ...CURATED_CATALOG];
  const seedDur = Number(opts.seedDuration) || 210;
  const seen = new Set();
  const candidates = [];

  for (const t of pool) {
    const tName = normalizeMatchText(t.name);
    if (!tName || (seedNorm && tName === seedNorm)) continue;
    const tArtistNorm = normalizeMatchText(t.artist || '');
    const tIdLower = String(t.id || '').toLowerCase();
    const tKey = `${tName}::${tArtistNorm}`;

    if (excludeIds.has(tIdLower) || excludeIds.has(tName) || excludeIds.has(tKey)) continue;
    if (excludeArtists.size > 0 && [...excludeArtists].some(ea => ea && tArtistNorm.includes(ea))) continue;

    const dedup = t.youtubeId ? `yt:${t.youtubeId}` : `${tName}:${tArtistNorm}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);

    const sameArtist = Boolean(seedArtistNorm && tArtistNorm.includes(seedArtistNorm));
    const tLang = detectScriptTag(`${t.name || ''} ${t.artist || ''}`);
    const langMatch = tLang === seedLang;
    if (langLock && !langMatch) continue;

    const tDur = Number(t.duration) || 210;
    const durProx = Math.max(0, 1 - Math.abs(tDur - seedDur) / 150);
    const moodMatch = mood ? (normalizeMatchText(`${t.name || ''} ${t.album || ''} ${t.artist || ''}`).includes(mood) ? 1 : 0.3) : 0.5;
    const isCurated = CURATED_CATALOG.some(ct => ct.id === t.id) ? 1 : 0.4;

    const rawScore =
      weights.artistAdj * (sameArtist ? 1 : 0.25) +
      weights.discovery * (sameArtist ? 0.1 : 1) +
      weights.language * (langMatch ? 1 : 0) +
      weights.durationProx * durProx +
      weights.moodHint * moodMatch +
      weights.curatedAnchor * isCurated;

    const maxPossible = weights.artistAdj + weights.discovery + weights.language + weights.durationProx + weights.moodHint + weights.curatedAnchor || 1;
    const score = Math.round(Math.min(99, Math.max(12, (rawScore / maxPossible) * 100)));

    const reasons = [];
    if (sameArtist && discFrac < 0.7) reasons.push('Same artist');
    if (!sameArtist && discFrac >= 0.45) reasons.push('Discovery pick');
    if (langMatch) reasons.push(langLock ? 'Language locked' : 'Language match');
    if (durProx >= 0.78) reasons.push('Similar length');
    if (mood && moodMatch > 0.5) reasons.push(`Mood: ${mood}`);
    if (reasons.length === 0) reasons.push(sameArtist ? 'Artist match' : 'Adjacent vibe');

    candidates.push({
      ...t,
      score,
      reasons: reasons.slice(0, 2)
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const radioTracks = candidates.slice(0, limit);

  const payload = {
    success: true,
    seed: { track: seedTrack, artist: seedArtist },
    count: radioTracks.length,
    scoringModel: {
      weights,
      dials: { discovery, langLock, mood: mood || null, excludedArtists: [...excludeArtists], excludedCount: excludeIds.size }
    },
    tracks: radioTracks
  };
  if (!hasCustomOpts) {
    setBoundedCache(radioCache, cacheKey, payload, 150);
  }
  return payload;
}

const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  // Standard Web App Security Headers (Vibe Security Checklist Section 9)
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.youtube.com https://s.ytimg.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; frame-src https://www.youtube.com https://www.youtube-nocookie.com; img-src 'self' data: https:; media-src 'self' https: blob:; connect-src 'self' https:;");

  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // API Route: Register new user account (Vibe Security Checklist Section 1, 6, 14)
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(clientIp, 'register', 60, 60 * 1000);
    if (!rate.allowed) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(rate.resetInSec) });
      res.end(JSON.stringify({ error: `Too many registration attempts. Please try again in ${rate.resetInSec} seconds.` }));
      return;
    }

    try {
      const payload = await readJsonBody(req);
      const username = (payload.username || '').trim();
      const password = (payload.password || '').trim();
      const initialLibrary = Array.isArray(payload.library) && payload.library.length > 0
        ? payload.library
        : getSavedLibrary();

      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username) && username.length <= 128;
      const isUsername = /^[a-zA-Z0-9_.-]{3,32}$/.test(username);

      if (!username || (!isEmail && !isUsername)) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Username must be 3-32 characters long and contain only letters, numbers, hyphens or underscores.' }));
        return;
      }
      if (!password || password.length < 6 || password.length > 128) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Password must be between 6 and 128 characters long.' }));
        return;
      }

      const db = getUsersDb();
      const userKey = username.toLowerCase();
      if (db[userKey]) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'Username already exists. Please log in.',
          code: 'USER_EXISTS',
          message: 'An account with this username or email already exists. Please log in.'
        }));
        return;
      }

      const { hash, salt } = hashPassword(password);
      const displayName = (payload.displayName || (isEmail ? username.split('@')[0] : username)).trim();
      const avatar = (payload.avatar || '').trim();
      db[userKey] = {
        username,
        email: isEmail ? userKey : (payload.email || '').toLowerCase().trim(),
        displayName,
        avatar,
        accountType: 'SPOTIFY PREMIUM',
        passwordHash: hash,
        salt,
        createdAt: Date.now(),
        library: initialLibrary,
        likedTracks: (initialLibrary || []).map(t => t.id)
      };
      saveUsersDb(db);

      const token = createSession(userKey);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        token,
        user: {
          username: db[userKey].username,
          displayName: db[userKey].displayName,
          avatar: db[userKey].avatar,
          library: db[userKey].library,
          likedTracks: db[userKey].likedTracks
        },
        profile: formatUserProfile(db[userKey])
      }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid registration data.' }));
    }
    return;
  }

  // API Route: Log in existing user (Vibe Security Checklist Section 1 & 14)
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(clientIp, 'login', 20, 60 * 1000);
    if (!rate.allowed) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(rate.resetInSec) });
      res.end(JSON.stringify({ error: `Too many login attempts. Please try again in ${rate.resetInSec} seconds.` }));
      return;
    }

    try {
      const payload = await readJsonBody(req);
      const rawUser = (payload.username || payload.email || '').trim();
      const password = (payload.password || '').trim();

      const db = getUsersDb();
      const userKey = rawUser.toLowerCase();
      let user = db[userKey];

      // If not found by direct key, search by email or username
      if (!user) {
        for (const k of Object.keys(db)) {
          const candidate = db[k];
          if (candidate) {
            if ((candidate.email && candidate.email.toLowerCase() === userKey) ||
                (candidate.username && candidate.username.toLowerCase() === userKey)) {
              user = candidate;
              break;
            }
          }
        }
      }

      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'Invalid username or password.',
          code: 'USER_NOT_FOUND',
          message: 'Account not found. Please click "Create New Account" to register.'
        }));
        return;
      }

      if (!verifyPassword(password, user.passwordHash, user.salt)) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'Invalid username or password.',
          code: 'INVALID_PASSWORD',
          message: 'Incorrect password. Please try again.'
        }));
        return;
      }

      const actualKey = user.username.toLowerCase();
      const token = createSession(actualKey);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        token,
        user: {
          username: user.username,
          displayName: user.displayName || user.username,
          avatar: user.avatar || '',
          library: user.library || [],
          likedTracks: user.likedTracks || []
        },
        profile: formatUserProfile(user)
      }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid login request.' }));
    }
    return;
  }

  // API Route: Get current authenticated user
  if (pathname === '/api/auth/me' && req.method === 'GET') {
    const token = extractToken(req, parsedUrl);
    const user = getSessionUser(token);
    if (!user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not authenticated' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      user: {
        username: user.username,
        displayName: user.displayName || user.username,
        avatar: user.avatar || '',
        library: user.library || [],
        likedTracks: user.likedTracks || []
      },
      profile: formatUserProfile(user)
    }));
    return;
  }

  // API Route: Log out user
  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const token = extractToken(req, parsedUrl);
    if (token) {
      activeSessions.delete(token);
      revokedTokens.add(token);
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // ==========================================================================
  // HYPERSCALE 3-STEP HANDSHAKE & TOKEN AUTHENTICATION ENDPOINTS (v1)
  // ==========================================================================

  // Step 1: Request Challenge
  if ((pathname === '/api/v1/auth/challenge' || pathname === '/api/auth/challenge') && (req.method === 'GET' || req.method === 'POST')) {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(clientIp, 'challenge', 60, 60 * 1000);
    if (!rate.allowed) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(rate.resetInSec) });
      res.end(JSON.stringify({ error: `Too many challenge requests. Please retry in ${rate.resetInSec}s.` }));
      return;
    }

    const userAgent = req.headers['user-agent'] || 'unknown';
    const difficulty = isLoopbackIp(clientIp) ? 2 : 3;
    const challenge = ChallengeService.generateChallenge(clientIp, userAgent, difficulty);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      challenge: {
        nonce: challenge.nonce,
        timestamp: challenge.timestamp,
        difficulty: challenge.difficulty,
        prefix: challenge.prefix,
        signature: challenge.signature,
        expiresAt: challenge.expiresAt
      }
    }));
    return;
  }

  // Step 2 & 3: Submit Solution, Verify Credentials & Issue Rotating Tokens
  if ((pathname === '/api/v1/auth/login' || pathname === '/api/v1/auth/verify') && req.method === 'POST') {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(clientIp, 'v1_login', 30, 60 * 1000);
    if (!rate.allowed) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(rate.resetInSec) });
      res.end(JSON.stringify({ error: `Rate limit exceeded. Please back off for ${rate.resetInSec}s.` }));
      return;
    }

    try {
      const payload = await readJsonBody(req);
      const email = (payload.email || payload.username || '').trim();
      const password = (payload.password || '').trim();
      const { challenge = {}, powSolution, powDurationMs = 0, deviceInfo = {} } = payload;

      if (!email || !password) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Username/Email and password are required.' }));
        return;
      }

      // 1. Verify 3-Step Handshake Challenge (Proof of Work) if provided
      if (challenge.nonce && powSolution) {
        const userAgent = req.headers['user-agent'] || 'unknown';
        const challengeResult = ChallengeService.verifySolution({
          nonce: challenge.nonce,
          timestamp: challenge.timestamp,
          difficulty: challenge.difficulty,
          signature: challenge.signature,
          solution: powSolution,
          clientIp,
          userAgent
        });

        if (!challengeResult.valid) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            error: 'Security challenge failed',
            code: 'POW_INVALID',
            reason: challengeResult.reason
          }));
          return;
        }
      }

      // 2. Risk Assessment
      const risk = RiskScorer.evaluate({
        clientIp,
        userAgent: req.headers['user-agent'] || '',
        deviceInfo,
        powDurationMs
      });

      if (risk.decision === 'BLOCK') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'Access blocked by automated security policy',
          code: 'HIGH_RISK_DETECTED',
          flags: risk.flags
        }));
        return;
      }

      // 3. User verification against database
      const db = getUsersDb();
      const userKey = email.toLowerCase();
      let user = db[userKey];

      // If not found by direct key, search by email or username
      if (!user) {
        for (const k of Object.keys(db)) {
          const candidate = db[k];
          if (candidate) {
            if ((candidate.email && candidate.email.toLowerCase() === userKey) ||
                (candidate.username && candidate.username.toLowerCase() === userKey)) {
              user = candidate;
              break;
            }
          }
        }
      }

      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'Invalid credentials.',
          code: 'USER_NOT_FOUND',
          message: 'Account not found. Please click "Create New Account" to register.'
        }));
        return;
      }

      if (!verifyPassword(password, user.passwordHash, user.salt)) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          error: 'Invalid credentials.',
          code: 'INVALID_PASSWORD',
          message: 'Incorrect password. Please try again.'
        }));
        return;
      }

      // 4. Issue Rotating Tokens
      const userId = (user.username || userKey).toLowerCase();
      const deviceId = deviceInfo.deviceId || `dev_${crypto.randomBytes(8).toString('hex')}`;
      const refreshSession = TokenManager.issueRefreshToken(userId, null, deviceId);
      const accessSession = TokenManager.issueAccessToken({ id: userId, email: user.email || userKey }, refreshSession.familyId);
      const legacyToken = createSession(userId);

      // Set Refresh Token in secure cookie
      const isProd = process.env.NODE_ENV === 'production';
      res.setHeader('Set-Cookie', `spotify_rt=${refreshSession.rawRefreshToken}; HttpOnly; Path=/api/v1/auth; Max-Age=${14 * 24 * 3600}; SameSite=Lax${isProd ? '; Secure' : ''}`);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        token: legacyToken,
        user: {
          username: user.username,
          displayName: user.displayName || user.username,
          avatar: user.avatar || '',
          library: user.library || [],
          likedTracks: user.likedTracks || []
        },
        profile: formatUserProfile(user),
        tokens: {
          accessToken: accessSession.accessToken,
          expiresAt: accessSession.expiresAt,
          tokenType: 'Bearer',
          refreshToken: refreshSession.rawRefreshToken
        },
        riskScore: risk.score,
        requiresStepUp: risk.decision === 'CHALLENGE'
      }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid request data: ' + err.message }));
    }
    return;
  }

  // Refresh Token Rotation (RTR) Endpoint with Reuse Detection
  if (pathname === '/api/v1/auth/refresh' && req.method === 'POST') {
    try {
      const payload = await readJsonBody(req);
      let rawRefreshToken = payload.refreshToken;
      if (!rawRefreshToken && req.headers['cookie']) {
        const match = req.headers['cookie'].match(/spotify_rt=([^;]+)/);
        if (match) rawRefreshToken = match[1];
      }

      if (!rawRefreshToken) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Refresh token missing.' }));
        return;
      }

      const deviceId = payload.deviceId || 'unknown_device';
      const result = TokenManager.rotateRefreshToken(rawRefreshToken, deviceId);

      if (!result.success) {
        if (result.breachDetected) {
          res.setHeader('Set-Cookie', 'spotify_rt=; HttpOnly; Path=/api/v1/auth; Max-Age=0');
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            error: 'Token reuse detected',
            code: 'SECURITY_ALERT_BREACH',
            message: result.reason
          }));
          return;
        }

        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: result.reason }));
        return;
      }

      const isProd = process.env.NODE_ENV === 'production';
      res.setHeader('Set-Cookie', `spotify_rt=${result.refreshToken}; HttpOnly; Path=/api/v1/auth; Max-Age=${14 * 24 * 3600}; SameSite=Lax${isProd ? '; Secure' : ''}`);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        expiresIn: result.expiresIn
      }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid refresh request.' }));
    }
    return;
  }

  // Spotify-Style Single Active Stream Lease Enforcement
  if (
    (pathname === '/api/v1/stream/lease' ||
     pathname === '/api/v1/stream/lease/claim' ||
     pathname === '/api/v1/stream/lease/heartbeat' ||
     pathname === '/api/v1/stream/lease/release') &&
    (req.method === 'POST' || req.method === 'GET')
  ) {
    const token = extractToken(req, parsedUrl);
    const user = getSessionUser(token);

    if (!user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required for stream lease.' }));
      return;
    }

    const userId = user.username ? user.username.toLowerCase() : user.id;
    const leases = getStreamLeasesDb();

    if (req.method === 'GET') {
      const lease = leases[userId];
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ active: !!lease && lease.expiresAt > Date.now(), lease: lease || null }));
      return;
    }

    try {
      const payload = await readJsonBody(req);
      const { deviceId = 'web_player', deviceName = 'Web Browser' } = payload;
      const now = Date.now();
      const LEASE_TTL_MS = 25000;
      const currentLease = leases[userId];

      // Heartbeat action
      if (pathname === '/api/v1/stream/lease/heartbeat' || payload.action === 'heartbeat') {
        if (!currentLease || currentLease.deviceId !== deviceId || currentLease.expiresAt < now) {
          if (currentLease && currentLease.deviceId !== deviceId && currentLease.expiresAt > now) {
            res.writeHead(409, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              success: false,
              error: 'LEASE_CONFLICT_REVOKED',
              status: 'displaced',
              message: `Audio playback paused. You are listening on ${currentLease.deviceName}.`,
              playingOn: currentLease.deviceName
            }));
            return;
          }
        }
        if (currentLease && currentLease.deviceId === deviceId) {
          currentLease.expiresAt = now + LEASE_TTL_MS;
          saveStreamLeasesDb(leases);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, leaseValid: true, expiresAt: currentLease.expiresAt }));
          return;
        }
      }

      // Release action
      if (pathname === '/api/v1/stream/lease/release' || payload.action === 'release') {
        if (currentLease && currentLease.deviceId === deviceId) {
          delete leases[userId];
          saveStreamLeasesDb(leases);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
        return;
      }

      // Claim / Renew lease
      if (currentLease && currentLease.deviceId !== deviceId && currentLease.expiresAt > now) {
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: false,
          error: 'LEASE_CONFLICT_REVOKED',
          status: 'displaced',
          message: `Audio playback paused. You are listening on ${currentLease.deviceName}.`,
          playingOn: currentLease.deviceName
        }));
        return;
      }

      leases[userId] = {
        deviceId,
        deviceName,
        leasedAt: now,
        expiresAt: now + LEASE_TTL_MS
      };
      saveStreamLeasesDb(leases);

      const leaseToken = 'ls_' + crypto.randomBytes(12).toString('hex');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        status: 'granted',
        leaseToken,
        activeDevice: deviceName,
        leaseDurationSec: 25,
        heartbeatIntervalSec: 10
      }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid stream lease request.' }));
    }
    return;
  }

  // API Route: Sync user's library in database
  if (pathname === '/api/user/library' && req.method === 'POST') {
    try {
      const payload = await readJsonBody(req);
      const token = extractToken(req, parsedUrl) || payload.token;
      const user = getSessionUser(token);

      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Please log in to save to your personal account library.' }));
        return;
      }

      const tracks = Array.isArray(payload.tracks) ? payload.tracks : [];
      const db = getUsersDb();
      const userKey = (user.username || user.id || '').toLowerCase();
      if (db[userKey]) {
        db[userKey].library = tracks;
        db[userKey].likedTracks = tracks.map(t => t.id);
        db[userKey].updatedAt = Date.now();
        saveUsersDb(db);
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, count: tracks.length, username: user.username }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to update user library.' }));
    }
    return;
  }

  // API Route: Get user's library from database
  if (pathname === '/api/user/library' && req.method === 'GET') {
    const token = extractToken(req, parsedUrl);
    const user = getSessionUser(token);

    if (!user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required' }));
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ username: user.username, tracks: user.library || [] }));
    return;
  }

  // API Route: Get user profile
  if ((pathname === '/api/user/profile' || pathname === '/api/profile') && req.method === 'GET') {
    const token = extractToken(req, parsedUrl);
    const user = getSessionUser(token);
    if (!user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required' }));
      return;
    }
    const profile = formatUserProfile(user);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, profile }));
    return;
  }

  // API Route: Update user profile (display name, avatar)
  if ((pathname === '/api/user/profile' || pathname === '/api/profile') && (req.method === 'POST' || req.method === 'PUT')) {
    try {
      const payload = await readJsonBody(req);
      const token = extractToken(req, parsedUrl) || payload.token;
      const user = getSessionUser(token);
      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Authentication required' }));
        return;
      }

      const db = getUsersDb();
      const userKey = (user.username || user.id || '').toLowerCase();
      if (!db[userKey]) {
        db[userKey] = {
          username: user.username,
          displayName: user.username,
          avatar: '',
          accountType: 'SPOTIFY PREMIUM',
          createdAt: Date.now(),
          library: user.library || [],
          likedTracks: user.likedTracks || []
        };
      }

      if (payload.displayName !== undefined) {
        const dName = String(payload.displayName).trim().slice(0, 50);
        if (dName) {
          db[userKey].displayName = dName;
        }
      }
      if (payload.avatar !== undefined) {
        db[userKey].avatar = String(payload.avatar).trim().slice(0, 500);
      }
      db[userKey].updatedAt = Date.now();
      saveUsersDb(db);

      const profile = formatUserProfile(db[userKey]);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, profile }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to update profile: ' + err.message }));
    }
    return;
  }

  // Cloud Health Checks & Monitoring (Render Ready)
  if (pathname === '/health' || pathname === '/healthz' || pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      service: 'PMusic Search & Playback Engine',
      version: '1.2.0'
    }));
    return;
  }

  // API Route: Server Statistics
  if (pathname === '/api/stats') {
    const users = getUsersDb();
    const feedbacks = getFeedbackDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      uptimeSeconds: Math.floor(process.uptime()),
      userCount: Object.keys(users).length,
      activeSessions: activeSessions.size,
      feedbackCount: feedbacks.length,
      cachedSearches: serverSearchCache.size,
      cachedSongs: resolveCache.size,
      cachedLyrics: lyricsCache.size,
      memory: process.memoryUsage()
    }));
    return;
  }

  // API Route: Load Balancer Health & Distribution Telemetry
  if (pathname === '/api/load-balancer' || pathname === '/api/cluster' || pathname === '/api/cluster/status') {
    const clientIp = getClientIp(req);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'healthy',
      balancer: isClusterMode ? 'Cluster (SCHED_RR)' : 'Single Node Engine',
      isClustered: isClusterMode,
      workerId: cluster.isWorker ? cluster.worker.id : 'standalone',
      workerPid: process.pid,
      totalCPUs: os.cpus().length,
      uptimeSeconds: Math.floor(process.uptime()),
      clientIp: clientIp,
      proxyHeaders: {
        'cf-connecting-ip': req.headers['cf-connecting-ip'] || null,
        'true-client-ip': req.headers['true-client-ip'] || null,
        'x-real-ip': req.headers['x-real-ip'] || null,
        'x-forwarded-for': req.headers['x-forwarded-for'] || null,
        'x-forwarded-proto': req.headers['x-forwarded-proto'] || null
      },
      memory: process.memoryUsage()
    }));
    return;
  }

  // API Route: Emergency Rate Limit Reset (Protected by ADMIN_KEY)
  if (pathname === '/api/security/reset-rate-limit' && req.method === 'POST') {
    const adminKey = process.env.ADMIN_KEY || (process.env.NODE_ENV !== 'production' ? 'pmusic_dev_admin_key' : null);
    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!adminKey || token !== adminKey) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Forbidden: Admin authorization required' }));
      return;
    }

    ipRateLimit.clear();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, message: 'All rate limits reset successfully.' }));
    return;
  }

  // API Route: Live Multi-Source Search (YouTube + iTunes + Hindi Engine)
  if (pathname === '/api/search') {
    const q = (parsedUrl.query.q || parsedUrl.query.term || '').trim();
    const limit = Math.min(Math.max(Number(parsedUrl.query.limit) || 50, 1), 100);
    const source = (parsedUrl.query.source || 'auto').trim().toLowerCase();
    if (!q) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing search query parameter q or term' }));
      return;
    }

    const result = await proxySearch(q, limit, source);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(result));
    return;
  }

  // API Route: Dedicated Direct YouTube Song Search
  if (pathname === '/api/youtube/search') {
    const q = (parsedUrl.query.q || parsedUrl.query.term || '').trim();
    const limit = Math.min(Math.max(Number(parsedUrl.query.limit) || 20, 1), 50);
    if (!q) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing search query parameter q or term' }));
      return;
    }
    const tracks = await searchYouTube(q, limit);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ tracks, count: tracks.length, query: q }));
    return;
  }

  // API Route: Recommendations & Browse Categories
  if (pathname === '/api/recommendations' || pathname === '/api/curated') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      count: CURATED_CATALOG.length,
      curated: CURATED_CATALOG,
      categories: BROWSE_CATEGORIES_CATALOG
    }));
    return;
  }

  // API Route: Real-Time Lyrics Resolver (LRCLIB synced & plain)
  if (pathname === '/api/lyrics') {
    const track = (parsedUrl.query.track || parsedUrl.query.song || parsedUrl.query.q || '').trim();
    const artist = (parsedUrl.query.artist || '').trim();
    if (!track) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing track parameter' }));
      return;
    }

    const lyricsData = await fetchLyrics(track, artist);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(lyricsData));
    return;
  }

  // API Route: Resolve full song to YouTube stream/ID
  if (pathname === '/api/resolve-full-song') {
    const q = parsedUrl.query.q || '';
    if (!q) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing query parameter q' }));
      return;
    }

    const t0 = Date.now();
    const result = await resolveFullSong(q);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ...result, elapsedMs: Date.now() - t0 }));
    return;
  }

  // API Route: Batch pre-resolve track IDs for zero-latency playback
  if (pathname === '/api/resolve-batch' && req.method === 'POST') {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(clientIp, 'resolve_batch', 60, 60 * 1000);
    if (!rate.allowed) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(rate.resetInSec) });
      res.end(JSON.stringify({ error: 'Rate limit exceeded for batch resolution.' }));
      return;
    }
    try {
      const payload = await readJsonBody(req);
      const queries = Array.isArray(payload.queries)
        ? payload.queries.map(q => String(q || '').trim().slice(0, 150)).filter(Boolean).slice(0, 25)
        : [];
      const t0 = Date.now();
      const results = {};
      let cursor = 0;
      const concurrency = Math.min(5, queries.length);
      await Promise.all(Array.from({ length: concurrency }, async () => {
        while (cursor < queries.length) {
          const idx = cursor++;
          const q = queries[idx];
          const resolved = await resolveFullSong(q);
          if (resolved && resolved.videoId) {
            results[q] = resolved.videoId;
          }
        }
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, results, count: Object.keys(results).length, elapsedMs: Date.now() - t0 }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid batch resolve request.' }));
    }
    return;
  }

  // API Route: Spotify-style Song/Artist Radio & Autoplay Feed
  if (pathname === '/api/radio' && req.method === 'GET') {
    const track = (parsedUrl.query.track || parsedUrl.query.song || '').trim();
    const artist = (parsedUrl.query.artist || '').trim();
    const limit = Math.min(Math.max(Number(parsedUrl.query.limit) || 18, 1), 30);
    if (!track && !artist) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing track or artist parameter' }));
      return;
    }
    const radio = await buildRadioQueue(track, artist, limit, {
      discovery: parsedUrl.query.discovery,
      langLock: parsedUrl.query.langLock,
      mood: parsedUrl.query.mood,
      excludeArtists: parsedUrl.query.excludeArtists,
      excludeIds: parsedUrl.query.excludeIds,
      seedDuration: parsedUrl.query.seedDuration
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(radio));
    return;
  }

  // API Route: What's New feed across followed/curated artists
  if (pathname === '/api/whats-new' && req.method === 'GET') {
    const feed = await buildWhatsNewFeed(
      parsedUrl.query.artists,
      parsedUrl.query.type,
      parsedUrl.query.limit
    );
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(feed));
    return;
  }

  // API Route: Made For You dynamic mixes (Discover Weekly, Release Radar, Daily Mix 1-4)
  if (pathname === '/api/made-for-you' && req.method === 'GET') {
    const mixes = await buildMadeForYou(parsedUrl.query.artists, parsedUrl.query.seed);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(mixes));
    return;
  }

  // API Route: Rich Verified Artist Profile
  if (pathname === '/api/artist-profile' && req.method === 'GET') {
    const name = sanitizeText(parsedUrl.query.name || parsedUrl.query.artist || '', 120);
    if (!name) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Missing artist name parameter' }));
      return;
    }
    const profile = await buildArtistProfile(name);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(profile));
    return;
  }

  // API Route: Guest default playback & discovery preferences
  if (pathname === '/api/preferences' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      authenticated: false,
      preferences: normalizeUserPreferences(DEFAULT_USER_PREFERENCES)
    }));
    return;
  }

  // API Route: Authenticated user preferences (followingArtists, recentlyPlayed max 30, playback settings)
  if (pathname === '/api/user/preferences' && req.method === 'GET') {
    const token = extractToken(req, parsedUrl);
    const user = getSessionUser(token);
    if (!user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      username: user.username,
      preferences: normalizeUserPreferences(user.preferences)
    }));
    return;
  }

  if (pathname === '/api/user/preferences' && (req.method === 'POST' || req.method === 'PUT')) {
    try {
      const payload = await readJsonBody(req);
      const token = extractToken(req, parsedUrl) || payload.token;
      const user = getSessionUser(token);
      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Authentication required' }));
        return;
      }

      const db = getUsersDb();
      const userKey = (user.username || user.id || '').toLowerCase();
      if (!db[userKey]) {
        db[userKey] = {
          username: user.username,
          displayName: user.displayName || user.username,
          avatar: user.avatar || '',
          accountType: 'SPOTIFY PREMIUM',
          createdAt: Date.now(),
          library: user.library || [],
          likedTracks: user.likedTracks || [],
          preferences: normalizeUserPreferences(DEFAULT_USER_PREFERENCES)
        };
      }

      const updatedPrefs = mergeUserPreferences(db[userKey].preferences, payload);
      db[userKey].preferences = updatedPrefs;
      db[userKey].updatedAt = Date.now();
      saveUsersDb(db);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        username: db[userKey].username,
        preferences: updatedPrefs
      }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid preferences payload' }));
    }
    return;
  }

  // API Route: Fallback guest permanent library
  if (pathname === '/api/library' && req.method === 'GET') {
    const lib = getSavedLibrary();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ tracks: lib }));
    return;
  }

  // API Route: Save library (requires authentication; scoped to user's own account)
  if (pathname === '/api/library' && req.method === 'POST') {
    try {
      const payload = await readJsonBody(req);
      const token = extractToken(req, parsedUrl) || (payload && payload.token);
      const user = getSessionUser(token);
      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Authentication required to save library.' }));
        return;
      }
      const tracks = Array.isArray(payload) ? payload : (payload.tracks || []);
      const db = getUsersDb();
      const userKey = (user.username || user.id || '').toLowerCase();
      if (!db[userKey]) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'User account not found.' }));
        return;
      }
      db[userKey].library = tracks;
      db[userKey].updatedAt = Date.now();
      saveUsersDb(db);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, count: tracks.length }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
    }
    return;
  }

  // API Route: Custom User Playlists (authenticated & isolated per user)
  if (pathname === '/api/user/playlists' && req.method === 'GET') {
    const token = extractToken(req, parsedUrl);
    const user = getSessionUser(token);
    if (!user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required' }));
      return;
    }
    const db = getUsersDb();
    const userKey = (user.username || user.id || '').toLowerCase();
    const playlists = Array.isArray(db[userKey]?.playlists) ? db[userKey].playlists : [];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ playlists }));
    return;
  }

  if (pathname === '/api/user/playlists' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      const token = extractToken(req, parsedUrl) || body.token;
      const user = getSessionUser(token);
      if (!user) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Authentication required' }));
        return;
      }
      const db = getUsersDb();
      const userKey = (user.username || user.id || '').toLowerCase();
      if (!db[userKey]) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'User account not found' }));
        return;
      }
      if (!Array.isArray(db[userKey].playlists)) db[userKey].playlists = [];
      const playlists = db[userKey].playlists;
      const persistUserPlaylists = () => {
        db[userKey].playlists = playlists;
        db[userKey].updatedAt = Date.now();
        saveUsersDb(db);
      };
      if (body.action === 'create') {
        const safeArtwork = sanitizeHttpUrl(body.artwork || body.artworkUrl, DEFAULT_PLAYLIST_ARTWORK);

        const newPl = {
          id: (body.id && typeof body.id === 'string' && body.id.trim())
            ? body.id.trim().replace(/[<>]/g, '')
            : ('user-pl-' + Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 5)),
          title: sanitizeText(body.title, 120) || ('My Playlist #' + (playlists.length + 1)),
          description: sanitizeText(body.description, 300) || 'Created by user',
          artwork: safeArtwork,
          curator: sanitizeText(body.curator, 50) || (user.displayName || user.username || 'You'),
          createdAt: Date.now(),
          tracks: Array.isArray(body.tracks) ? body.tracks : []
        };
        playlists.unshift(newPl);
        persistUserPlaylists();
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, playlist: newPl }));
        return;
      } else if (body.action === 'updateMeta') {
        const targetId = body.playlistId || body.id;
        const pl = playlists.find(p => p.id === targetId);
        if (!pl) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Playlist not found' }));
          return;
        }
        if (body.title !== undefined) {
          const nextTitle = sanitizeText(body.title, 120);
          if (!nextTitle) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Playlist title cannot be empty' }));
            return;
          }
          pl.title = nextTitle;
        }
        if (body.description !== undefined) {
          pl.description = sanitizeText(body.description, 300);
        }
        if (body.artwork !== undefined || body.artworkUrl !== undefined) {
          const rawArt = body.artwork !== undefined ? body.artwork : body.artworkUrl;
          const safeArt = sanitizeHttpUrl(rawArt, pl.artwork || DEFAULT_PLAYLIST_ARTWORK);
          pl.artwork = safeArt;
        }
        pl.updatedAt = Date.now();
        persistUserPlaylists();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, playlist: pl }));
        return;
      } else if (body.action === 'reorderTrack') {
        const targetId = body.playlistId || body.id;
        const pl = playlists.find(p => p.id === targetId);
        if (!pl) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Playlist not found' }));
          return;
        }
        if (!Array.isArray(pl.tracks)) pl.tracks = [];
        const fromIndex = Number(body.fromIndex);
        const toIndex = Number(body.toIndex);
        if (
          !Number.isInteger(fromIndex) ||
          !Number.isInteger(toIndex) ||
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= pl.tracks.length ||
          toIndex >= pl.tracks.length
        ) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid fromIndex or toIndex' }));
          return;
        }
        if (fromIndex !== toIndex) {
          const [moved] = pl.tracks.splice(fromIndex, 1);
          pl.tracks.splice(toIndex, 0, moved);
          pl.updatedAt = Date.now();
          persistUserPlaylists();
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, playlist: pl }));
        return;
      } else if (body.action === 'addTrack') {
        const pl = playlists.find(p => p.id === body.playlistId);
        if (!pl) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Playlist not found' }));
          return;
        }
        if (!body.track || typeof body.track !== 'object') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing track object' }));
          return;
        }
        if (!pl.tracks) pl.tracks = [];
        if (!pl.tracks.some(t => t.id === body.track.id)) {
          pl.tracks.push(body.track);
          persistUserPlaylists();
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, playlist: pl }));
        return;
      } else if (body.action === 'removeTrack') {
        const pl = playlists.find(p => p.id === body.playlistId);
        if (pl && pl.tracks) {
          pl.tracks = pl.tracks.filter(t => t.id !== body.trackId);
          persistUserPlaylists();
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, playlist: pl }));
        return;
      } else {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unsupported playlist action' }));
        return;
      }
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: e.message }));
      return;
    }
  }

  if (pathname.startsWith('/api/user/playlists/') && req.method === 'GET') {
    const token = extractToken(req, parsedUrl);
    const user = getSessionUser(token);
    if (!user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required' }));
      return;
    }
    const id = pathname.replace('/api/user/playlists/', '');
    const db = getUsersDb();
    const userKey = (user.username || user.id || '').toLowerCase();
    const playlists = Array.isArray(db[userKey]?.playlists) ? db[userKey].playlists : [];
    const pl = playlists.find(p => p.id === id);
    if (!pl) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Playlist not found' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, playlist: pl }));
    return;
  }

  if (pathname.startsWith('/api/user/playlists/') && req.method === 'DELETE') {
    const token = extractToken(req, parsedUrl);
    const user = getSessionUser(token);
    if (!user) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required' }));
      return;
    }
    const id = pathname.replace('/api/user/playlists/', '');
    const db = getUsersDb();
    const userKey = (user.username || user.id || '').toLowerCase();
    if (db[userKey] && Array.isArray(db[userKey].playlists)) {
      db[userKey].playlists = db[userKey].playlists.filter(p => p.id !== id);
      db[userKey].updatedAt = Date.now();
      saveUsersDb(db);
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // API Route: Submit new user feedback (Rate-limited anti-spam)
  if (pathname === '/api/feedback' && req.method === 'POST') {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(clientIp, 'feedback', 10, 5 * 60 * 1000);
    if (!rate.allowed) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(rate.resetInSec) });
      res.end(JSON.stringify({ error: 'Feedback rate limit reached. Please wait before submitting more feedback.' }));
      return;
    }

    try {
      const payload = await readJsonBody(req);
      const name = (payload.name || '').trim();
      const detail = (payload.detail || payload.details || '').trim();
      const category = (payload.category || 'General Feedback').trim();
      const client = (payload.client || 'Web App').trim();

      if (!name || !detail) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Name and feedback details are required.' }));
        return;
      }

      const now = new Date();
      const entry = {
        id: `FB-${Date.now().toString(36).toUpperCase()}`,
        name,
        detail,
        category,
        client,
        timestamp: now.toISOString(),
        dateFormatted: now.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
      };

      const list = getFeedbackDb();
      list.unshift(entry);
      saveFeedbackDb(list);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        message: 'Feedback recorded successfully.',
        feedback: entry,
        totalCount: list.length
      }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid feedback submission.' }));
    }
    return;
  }

  // API Route: Get all feedback list
  if (pathname === '/api/feedback' && req.method === 'GET') {
    const list = getFeedbackDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, count: list.length, feedbacks: list }));
    return;
  }

  // API Route: Export feedback directly to Excel (.xls XML spreadsheet with styling)
  if ((pathname === '/api/feedback/export' || pathname === '/api/feedback/export.xls' || pathname === '/api/feedback/export-excel') && req.method === 'GET') {
    const list = getFeedbackDb();
    const xml = generateExcelXml(list);
    res.writeHead(200, {
      'Content-Type': 'application/vnd.ms-excel; charset=UTF-8',
      'Content-Disposition': 'attachment; filename="PMusic_Feedback_Report.xls"',
      'Cache-Control': 'no-cache'
    });
    res.end(xml);
    return;
  }

  // API Route: Export feedback to CSV (.csv with UTF-8 BOM for Excel)
  if (pathname === '/api/feedback/export.csv' && req.method === 'GET') {
    const list = getFeedbackDb();
    const csv = generateExcelCsv(list);
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="PMusic_Feedback_Report.csv"',
      'Cache-Control': 'no-cache'
    });
    res.end(csv);
    return;
  }

  // Static files with sub-millisecond in-memory cache, gzip compression, and 304 validation
  // Vibe Security Checklist Section 2 & 6: Path traversal prevention
  let reqPath = pathname === '/' ? '/index.html' : pathname;
  let decodedPath = '';
  try {
    decodedPath = decodeURIComponent(reqPath);
  } catch (e) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Bad Request');
    return;
  }

  const normalizedPath = path.normalize(decodedPath).replace(/^(\.\.[\/\\])+/, '');
  const filePath = path.resolve(DIR, '.' + path.sep + normalizedPath);

  // Strict jail directory boundary check
  if (!filePath.startsWith(DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  // Prevent direct retrieval of database, secret, and backend source files
  const lowerNorm = normalizedPath.toLowerCase();
  const isSensitiveFile =
    lowerNorm.startsWith('/data/') ||
    lowerNorm.startsWith('\\data\\') ||
    lowerNorm.startsWith('/auth/') ||
    lowerNorm.startsWith('\\auth\\') ||
    lowerNorm.includes('server.js') ||
    lowerNorm.includes('package') ||
    lowerNorm.includes('test') ||
    (lowerNorm.endsWith('.json') && lowerNorm !== '/manifest.json' && lowerNorm !== '\\manifest.json');

  if (isSensitiveFile) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  const fileData = getStaticFile(filePath);
  if (!fileData) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }

  // 304 Not Modified fast-path
  const ifNoneMatch = req.headers['if-none-match'];
  if (ifNoneMatch && ifNoneMatch === fileData.etag) {
    res.writeHead(304, {
      'ETag': fileData.etag,
      'Last-Modified': fileData.mtimeUtc,
      'Cache-Control': fileData.ext === '.html' ? 'public, max-age=0, must-revalidate' : 'public, max-age=86400, stale-while-revalidate=604800'
    });
    res.end();
    return;
  }

  const acceptEncoding = req.headers['accept-encoding'] || '';
  const canGzip = fileData.gzip && acceptEncoding.includes('gzip');

  const headers = {
    'Content-Type': fileData.mime,
    'ETag': fileData.etag,
    'Last-Modified': fileData.mtimeUtc,
    'Vary': 'Accept-Encoding'
  };

  if (fileData.ext === '.html') {
    headers['Cache-Control'] = 'public, max-age=0, must-revalidate';
  } else {
    headers['Cache-Control'] = 'public, max-age=86400, stale-while-revalidate=604800';
  }

  if (canGzip) {
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = fileData.gzip.length;
    res.writeHead(200, headers);
    res.end(fileData.gzip);
  } else {
    headers['Content-Length'] = fileData.content.length;
    res.writeHead(200, headers);
    res.end(fileData.content);
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`[PMusic Server] ❌ Port ${PORT} is already in use by another process.`);
  } else {
    console.error(`[PMusic Server] ❌ Server socket error:`, err);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`=======================================================`);
  console.log(`✅ Spotify server running at http://${HOST}:${PORT}`);
  console.log(`📡 Full-song resolver active at http://${HOST}:${PORT}/api/resolve-full-song?q=`);
  console.log(`🩺 Health check ready at http://${HOST}:${PORT}/healthz`);
  console.log(`=======================================================`);
});

module.exports = server;
