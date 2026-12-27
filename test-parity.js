/**
 * test-parity.js
 * Isolated integration test suite for PMusic Spotify Desktop/Mobile parity endpoints.
 * Spins up an isolated server instance on a dynamically allocated ephemeral port
 * (never colliding with :3456) and backs up + restores data/*.json on completion.
 */

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const DATA_DIR = path.join(__dirname, 'data');

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = addr && typeof addr === 'object' ? addr.port : 3461;
      srv.close(() => resolve(port));
    });
  });
}

function backupDataDir() {
  const snapshot = new Map();
  if (!fs.existsSync(DATA_DIR)) return snapshot;
  for (const name of fs.readdirSync(DATA_DIR)) {
    const full = path.join(DATA_DIR, name);
    if (fs.statSync(full).isFile()) {
      snapshot.set(name, fs.readFileSync(full));
    }
  }
  return snapshot;
}

function restoreDataDir(snapshot) {
  if (!fs.existsSync(DATA_DIR)) return;
  for (const name of fs.readdirSync(DATA_DIR)) {
    const full = path.join(DATA_DIR, name);
    if (fs.statSync(full).isFile() && !snapshot.has(name)) {
      try { fs.unlinkSync(full); } catch (_) {}
    }
  }
  for (const [name, buf] of snapshot.entries()) {
    try {
      fs.writeFileSync(path.join(DATA_DIR, name), buf);
    } catch (_) {}
  }
}

function startIsolatedServer(port) {
  return new Promise((resolve, reject) => {
    const proc = spawn('node', [path.join(__dirname, 'server.js')], {
      env: {
        ...process.env,
        PORT: String(port),
        HOST: '127.0.0.1',
        NO_CLUSTER: 'true',
        NODE_ENV: 'test'
      },
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let settled = false;
    let out = '';
    let errOut = '';

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`Server startup timeout on port ${port}. stderr: ${errOut}`));
      }
    }, 8000);

    proc.stdout.on('data', (chunk) => {
      out += chunk.toString();
      if (!settled && out.includes('Spotify server running')) {
        settled = true;
        clearTimeout(timer);
        resolve(proc);
      }
    });

    proc.stderr.on('data', (chunk) => {
      errOut += chunk.toString();
    });

    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    proc.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Server exited early with code ${code}. stderr: ${errOut}`));
      }
    });
  });
}

function stopServer(proc) {
  return new Promise((resolve) => {
    if (!proc || proc.killed || proc.exitCode !== null) {
      resolve();
      return;
    }
    proc.once('exit', () => resolve());
    try { proc.kill(); } catch (_) { resolve(); }
    setTimeout(resolve, 1000);
  });
}

function requestJson(port, { path: reqPath, method = 'GET', headers = {} }, body = null) {
  return new Promise((resolve, reject) => {
    const reqHeaders = { ...headers };
    let rawBody = null;
    if (body !== null) {
      rawBody = typeof body === 'string' ? body : JSON.stringify(body);
      if (!reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(rawBody);
    }

    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: reqPath,
      method,
      headers: reqHeaders,
      timeout: 15000
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch (_) {}
        resolve({ statusCode: res.statusCode, headers: res.headers, body: data, json });
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Request timeout: ${method} ${reqPath}`));
    });
    if (rawBody) req.write(rawBody);
    req.end();
  });
}

async function runSuite() {
  const backup = backupDataDir();
  const port = await getFreePort();
  assert.notStrictEqual(port, 3456, 'Test port must not collide with :3456');

  let proc = null;
  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`   ✅ PASS: ${name}`);
    } catch (err) {
      failed++;
      console.error(`   ❌ FAIL: ${name}`);
      console.error(`      ${err.stack || err.message}`);
    }
  }

  try {
    console.log('===============================================================');
    console.log(`🧪 RUNNING PMUSIC SPOTIFY PARITY TEST SUITE (Port ${port})`);
    console.log('===============================================================\n');

    proc = await startIsolatedServer(port);

    // 1. /api/whats-new
    console.log('🔹 [SUITE] 1. GET /api/whats-new');
    await test('Returns latest singles/albums with default curated artists', async () => {
      const res = await requestJson(port, { path: '/api/whats-new' });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.json.success, true);
      assert(Array.isArray(res.json.artists) && res.json.artists.length > 0);
      assert(Array.isArray(res.json.items) && res.json.items.length > 0);
      assert(Array.isArray(res.json.releases) && res.json.releases.length === res.json.items.length);
      const first = res.json.items[0];
      assert(first.id && first.title && first.artist && first.artwork);
      assert(first.releaseType === 'single' || first.releaseType === 'album');
      assert('youtubeId' in first);
    });

    await test('Filters by artists query param, respects limit, type filter, and hits bounded cache', async () => {
      const urlPath = '/api/whats-new?artists=The%20Weeknd,Taylor%20Swift&limit=8';
      const res1 = await requestJson(port, { path: urlPath });
      assert.strictEqual(res1.statusCode, 200);
      assert.deepStrictEqual(res1.json.artists, ['The Weeknd', 'Taylor Swift']);
      assert(res1.json.items.length > 0 && res1.json.items.length <= 8);

      const res2 = await requestJson(port, { path: urlPath });
      assert.strictEqual(res2.statusCode, 200);
      assert.strictEqual(res2.json.cached, true);

      const singlesRes = await requestJson(port, { path: '/api/whats-new?artists=The%20Weeknd&type=single&limit=5' });
      assert.strictEqual(singlesRes.statusCode, 200);
      assert(singlesRes.json.items.length > 0);
    });

    await test('Gracefully falls back to CURATED_CATALOG for unknown artist', async () => {
      const res = await requestJson(port, { path: '/api/whats-new?artists=ZzzNonExistentArtist999888' });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.json.success, true);
      assert(Array.isArray(res.json.items) && res.json.items.length > 0);
    });

    // 2. /api/made-for-you
    console.log('\n🔹 [SUITE] 2. GET /api/made-for-you');
    await test('Returns Discover Weekly, Release Radar, and Daily Mix 1-4 with youtubeIds', async () => {
      const res = await requestJson(port, { path: '/api/made-for-you' });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.json.success, true);
      assert.strictEqual(res.json.mixes.length, 6);
      const ids = res.json.mixes.map(m => m.id);
      assert.deepStrictEqual(ids, [
        'discover-weekly',
        'release-radar',
        'daily-mix-1',
        'daily-mix-2',
        'daily-mix-3',
        'daily-mix-4'
      ]);
      for (const mix of res.json.mixes) {
        assert(mix.title && mix.artwork && Array.isArray(mix.tracks) && mix.tracks.length > 0);
        const withYt = mix.tracks.filter(t => typeof t.youtubeId === 'string' && t.youtubeId.length === 11);
        assert.strictEqual(withYt.length, mix.tracks.length, `Mix ${mix.id} tracks must have pre-matched youtubeIds`);
      }
    });

    await test('Tailors mixes dynamically to artists & seed query and uses cache', async () => {
      const urlPath = '/api/made-for-you?artists=Eminem,Coldplay&seed=Lose%20Yourself';
      const res1 = await requestJson(port, { path: urlPath });
      assert.strictEqual(res1.statusCode, 200);
      assert.strictEqual(res1.json.seed.query, 'Lose Yourself');
      assert(res1.json.seed.artists.includes('Eminem'));
      assert(res1.json.seed.artists.includes('Coldplay'));
      const daily1 = res1.json.mixes.find(m => m.id === 'daily-mix-1');
      assert(daily1 && daily1.tracks.some(t => /eminem/i.test(t.artist)));

      const res2 = await requestJson(port, { path: urlPath });
      assert.strictEqual(res2.statusCode, 200);
      assert.strictEqual(res2.json.cached, true);
    });

    // 3. /api/artist-profile
    console.log('\n🔹 [SUITE] 3. GET /api/artist-profile');
    await test('Rejects missing name parameter with HTTP 400', async () => {
      const res = await requestJson(port, { path: '/api/artist-profile' });
      assert.strictEqual(res.statusCode, 400);
    });

    await test('Returns complete verified artist profile with cached youtubeIds on topTracks', async () => {
      const urlPath = '/api/artist-profile?name=The%20Weeknd';
      const res1 = await requestJson(port, { path: urlPath });
      assert.strictEqual(res1.statusCode, 200);
      const p = res1.json;
      assert.strictEqual(p.success, true);
      assert.strictEqual(p.name, 'The Weeknd');
      assert.strictEqual(p.verified, true);
      assert(p.monthlyListeners && String(p.monthlyListeners).length > 3);
      assert(p.bio && p.bio.length > 10);
      assert(Array.isArray(p.topTracks) && p.topTracks.length > 0);
      assert(Array.isArray(p.albums));
      assert(Array.isArray(p.singles));
      assert(Array.isArray(p.appearsOn));
      assert(Array.isArray(p.relatedArtists) && p.relatedArtists.length > 0);
      for (const rel of p.relatedArtists) {
        assert(rel.name && !/^[.,-\s]/.test(rel.name), `Related artist name must be clean: ${rel.name}`);
      }

      const blinding = p.topTracks.find(t => /blinding lights/i.test(t.name));
      assert(blinding, 'Expected Blinding Lights in topTracks');
      assert.strictEqual(blinding.youtubeId, 'fHI8X4OXluQ');

      const res2 = await requestJson(port, { path: urlPath });
      assert.strictEqual(res2.statusCode, 200);
      assert.strictEqual(res2.json.cached, true);
    });

    // 4. POST /api/user/playlists (updateMeta & reorderTrack)
    console.log('\n🔹 [SUITE] 4. POST /api/user/playlists (updateMeta & reorderTrack)');
    let plId = null;
    let plHeaders = {};
    await test('Creates playlist, updates sanitized metadata, and rejects XSS/empty title', async () => {
      const unauthRes = await requestJson(port, { path: '/api/user/playlists' });
      assert.strictEqual(unauthRes.statusCode, 401, 'Unauthenticated GET /api/user/playlists must return 401');

      const regRes = await requestJson(port, { path: '/api/auth/register', method: 'POST' }, {
        username: `parity_pl_${Date.now().toString(36)}`,
        password: 'ParityPassword123!'
      });
      assert.strictEqual(regRes.statusCode, 200);
      plHeaders = { Authorization: `Bearer ${regRes.json.token}` };

      const createRes = await requestJson(port, { path: '/api/user/playlists', method: 'POST', headers: plHeaders }, {
        action: 'create',
        title: 'Parity Mix',
        description: 'Initial desc',
        tracks: [
          { id: 't1', name: 'Track One', artist: 'Artist A' },
          { id: 't2', name: 'Track Two', artist: 'Artist B' },
          { id: 't3', name: 'Track Three', artist: 'Artist C' }
        ]
      });
      assert.strictEqual(createRes.statusCode, 201);
      plId = createRes.json.playlist.id;

      const updateRes = await requestJson(port, { path: '/api/user/playlists', method: 'POST', headers: plHeaders }, {
        action: 'updateMeta',
        playlistId: plId,
        title: '<script>alert(1)</script>Renamed Parity',
        description: '<b>Updated</b> notes',
        artwork: 'javascript:alert(1)'
      });
      assert.strictEqual(updateRes.statusCode, 200);
      assert.strictEqual(updateRes.json.playlist.title, 'scriptalert(1)/scriptRenamed Parity');
      assert.strictEqual(updateRes.json.playlist.description, 'bUpdated/b notes');
      assert(updateRes.json.playlist.artwork.startsWith('https://'), 'Unsafe artwork scheme must be blocked');

      const validArtRes = await requestJson(port, { path: '/api/user/playlists', method: 'POST', headers: plHeaders }, {
        action: 'updateMeta',
        playlistId: plId,
        artwork: 'https://example.com/cover.jpg'
      });
      assert.strictEqual(validArtRes.statusCode, 200);
      assert.strictEqual(validArtRes.json.playlist.artwork, 'https://example.com/cover.jpg');

      const emptyTitleRes = await requestJson(port, { path: '/api/user/playlists', method: 'POST', headers: plHeaders }, {
        action: 'updateMeta',
        playlistId: plId,
        title: '   '
      });
      assert.strictEqual(emptyTitleRes.statusCode, 400);

      const missingPlRes = await requestJson(port, { path: '/api/user/playlists', method: 'POST', headers: plHeaders }, {
        action: 'updateMeta',
        playlistId: 'nonexistent-pl-id',
        title: 'Test'
      });
      assert.strictEqual(missingPlRes.statusCode, 404);
    });

    await test('Reorders tracks cleanly and validates bounds', async () => {
      const r1 = await requestJson(port, { path: '/api/user/playlists', method: 'POST', headers: plHeaders }, {
        action: 'reorderTrack',
        playlistId: plId,
        fromIndex: 0,
        toIndex: 2
      });
      assert.strictEqual(r1.statusCode, 200);
      assert.deepStrictEqual(r1.json.playlist.tracks.map(t => t.id), ['t2', 't3', 't1']);

      const r2 = await requestJson(port, { path: '/api/user/playlists', method: 'POST', headers: plHeaders }, {
        action: 'reorderTrack',
        playlistId: plId,
        fromIndex: 2,
        toIndex: 1
      });
      assert.strictEqual(r2.statusCode, 200);
      assert.deepStrictEqual(r2.json.playlist.tracks.map(t => t.id), ['t2', 't1', 't3']);

      const getRes = await requestJson(port, { path: `/api/user/playlists/${encodeURIComponent(plId)}`, headers: plHeaders });
      assert.strictEqual(getRes.statusCode, 200);
      assert.deepStrictEqual(getRes.json.playlist.tracks.map(t => t.id), ['t2', 't1', 't3']);

      const badBounds = await requestJson(port, { path: '/api/user/playlists', method: 'POST', headers: plHeaders }, {
        action: 'reorderTrack',
        playlistId: plId,
        fromIndex: 0,
        toIndex: 10
      });
      assert.strictEqual(badBounds.statusCode, 400);

      const badAction = await requestJson(port, { path: '/api/user/playlists', method: 'POST', headers: plHeaders }, {
        action: 'unknownAction'
      });
      assert.strictEqual(badAction.statusCode, 400);

      const delRes = await requestJson(port, { path: `/api/user/playlists/${encodeURIComponent(plId)}`, method: 'DELETE', headers: plHeaders });
      assert.strictEqual(delRes.statusCode, 200);
    });

    // 5. /api/preferences & /api/user/preferences
    console.log('\n🔹 [SUITE] 5. GET /api/preferences & GET/POST /api/user/preferences');
    await test('GET /api/preferences returns guest defaults without auth', async () => {
      const res = await requestJson(port, { path: '/api/preferences' });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.json.success, true);
      assert.strictEqual(res.json.authenticated, false);
      assert.deepStrictEqual(res.json.preferences, {
        followingArtists: [],
        recentlyPlayed: [],
        crossfadeSec: 0,
        autoplay: true,
        normalizeVolume: false,
        monoAudio: false,
        fastStart: true
      });
    });

    await test('Rejects unauthenticated or forged requests to /api/user/preferences with 401', async () => {
      const rGet = await requestJson(port, { path: '/api/user/preferences' });
      assert.strictEqual(rGet.statusCode, 401);

      const rPost = await requestJson(port, { path: '/api/user/preferences', method: 'POST' }, { crossfadeSec: 5 });
      assert.strictEqual(rPost.statusCode, 401);

      const rBad = await requestJson(port, {
        path: '/api/user/preferences',
        headers: { Authorization: 'Bearer forged_token_abc' }
      });
      assert.strictEqual(rBad.statusCode, 401);
    });

    await test('Stores, merges, caps recentlyPlayed at 30, sanitizes, and persists user preferences', async () => {
      const uname = `pref_user_${Date.now().toString(36)}`;
      const reg = await requestJson(port, { path: '/api/auth/register', method: 'POST' }, {
        username: uname,
        password: 'StrongPassword123!'
      });
      assert.strictEqual(reg.statusCode, 200);
      const token = reg.json.token;

      const initGet = await requestJson(port, {
        path: '/api/user/preferences',
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.strictEqual(initGet.statusCode, 200);
      assert.strictEqual(initGet.json.preferences.autoplay, true);
      assert.strictEqual(initGet.json.preferences.fastStart, true);

      const recent35 = Array.from({ length: 35 }, (_, i) => ({
        id: `rec-${i}`,
        name: `Track ${i}`,
        artist: 'Artist X',
        youtubeId: 'fHI8X4OXluQ'
      }));

      const postRes = await requestJson(port, {
        path: '/api/user/preferences',
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      }, {
        followingArtists: ['The Weeknd', 'the weeknd', 'Billie Eilish'],
        recentlyPlayed: recent35,
        crossfadeSec: 6,
        autoplay: false,
        normalizeVolume: true,
        monoAudio: true,
        fastStart: false
      });
      assert.strictEqual(postRes.statusCode, 200);
      const prefs = postRes.json.preferences;
      assert.deepStrictEqual(prefs.followingArtists, ['The Weeknd', 'Billie Eilish']);
      assert.strictEqual(prefs.recentlyPlayed.length, 30, 'recentlyPlayed must be capped at 30');
      assert.strictEqual(prefs.crossfadeSec, 6);
      assert.strictEqual(prefs.autoplay, false);
      assert.strictEqual(prefs.normalizeVolume, true);
      assert.strictEqual(prefs.monoAudio, true);
      assert.strictEqual(prefs.fastStart, false);

      // Partial update preserves existing preferences and clamps/sanitizes values
      const partialRes = await requestJson(port, {
        path: '/api/user/preferences',
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      }, {
        crossfadeSec: 99,
        followArtist: '<script>Coldplay</script>',
        addRecentlyPlayed: { id: 'rec-new', name: '<b>Viva</b>', artist: 'Coldplay' }
      });
      assert.strictEqual(partialRes.statusCode, 200);
      const merged = partialRes.json.preferences;
      assert.strictEqual(merged.crossfadeSec, 12);
      assert.strictEqual(merged.normalizeVolume, true);
      assert.strictEqual(merged.monoAudio, true);
      assert.strictEqual(merged.autoplay, false);
      assert.strictEqual(merged.fastStart, false);
      assert.strictEqual(merged.recentlyPlayed.length, 30);
      assert.strictEqual(merged.recentlyPlayed[0].id, 'rec-new');
      assert.strictEqual(merged.recentlyPlayed[0].name, 'bViva/b');
      assert(merged.followingArtists.includes('scriptColdplay/script'));

      const readBack = await requestJson(port, {
        path: '/api/user/preferences',
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.strictEqual(readBack.statusCode, 200);
      assert.strictEqual(readBack.json.preferences.crossfadeSec, 12);
      assert.strictEqual(readBack.json.preferences.recentlyPlayed[0].id, 'rec-new');

      // Logout revokes token
      const logoutRes = await requestJson(port, {
        path: '/api/auth/logout',
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.strictEqual(logoutRes.statusCode, 200);

      const postRevoke = await requestJson(port, {
        path: '/api/user/preferences',
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.strictEqual(postRevoke.statusCode, 401);
    });

    // 6. Existing Health & Security Contracts
    console.log('\n🔹 [SUITE] 6. Existing Contracts & Static Security Regression');
    await test('Preserves /healthz schema and blocks /data/users.json & /test-parity.js', async () => {
      const h = await requestJson(port, { path: '/healthz' });
      assert.strictEqual(h.statusCode, 200);
      assert.strictEqual(h.json.status, 'ok');
      assert.strictEqual(h.json.version, '1.2.0');

      const u = await requestJson(port, { path: '/data/users.json' });
      assert.strictEqual(u.statusCode, 403);

      const tp = await requestJson(port, { path: '/test-parity.js' });
      assert.strictEqual(tp.statusCode, 403);
    });

    console.log('\n===============================================================');
    console.log('📊 PARITY TEST SUITE SUMMARY:');
    console.log(`   Total Tests:  ${passed + failed}`);
    console.log(`   Passed:       ${passed}`);
    console.log(`   Failed:       ${failed}`);
    console.log('===============================================================\n');

    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await stopServer(proc);
    restoreDataDir(backup);
    console.log('🧹 Isolated server stopped and data/ directory restored.');
  }
}

runSuite().catch((err) => {
  console.error('Fatal parity test error:', err);
  process.exit(1);
});
