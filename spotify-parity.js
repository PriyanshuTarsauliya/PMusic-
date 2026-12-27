/**
 * SPOTIFY PARITY MODULE (v19)
 * Modular UI & playback controllers loaded after app.js:
 * 1. Home Feed Enrichment (Made For You, Recently Played, What's New)
 * 2. Rich Artist Page (/api/artist-profile, Discography tabs, Fans Also Like, Preferences sync)
 * 3. Queue Drawer Tabs (Queue | Recently played), Reordering & LocalStorage Persistence
 * 4. Local Audio Files Playback via HTML5 <audio> with active 5-band Web Audio EQ
 * 5. Custom Playlist Edit Details, Track Reordering & Export (JSON / M3U)
 * 6. Lyrics Cinema Mode & Sync Offset (-0.5s / +0.5s)
 * 7. Listening & Storage Preferences (Normalize Volume, Mono Audio, Clear Cache, Pop-out Miniplayer)
 */

(function () {
  'use strict';

  const FALLBACK_ART = 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&auto=format&fit=crop&q=80';
  const FALLBACK_ARTIST_ART = 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80';

  let initialized = false;
  let cachedMadeForYou = null;
  let cachedWhatsNew = [];
  let activeWhatsNewFilter = 'all';
  let activeEditPlaylist = null;
  let docPipWindow = null;
  let prefSyncTimer = null;

  function bridge() {
    return window.__PMUSIC_APP__ || {};
  }

  function esc(str) {
    const b = bridge();
    if (typeof b.escapeHtml === 'function') return b.escapeHtml(str);
    return String(str || '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c
    ));
  }

  function fmtDur(sec) {
    const b = bridge();
    if (typeof b.formatDuration === 'function') return b.formatDuration(sec);
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function toast(msg) {
    const b = bridge();
    if (typeof b.showFloatingToast === 'function') b.showFloatingToast(msg);
    else if (typeof window.showFloatingToast === 'function') window.showFloatingToast(msg);
  }

  function safeUrl(raw, fallback = FALLBACK_ART) {
    const s = String(raw || '').trim();
    if (!s) return fallback;
    if (s.startsWith('https://') || s.startsWith('http://') || s.startsWith('/') || s.startsWith('data:image/') || s.startsWith('blob:')) {
      return s;
    }
    return fallback;
  }

  // ========================================================================
  // 1. USER PREFERENCES & RECENTLY PLAYED SYNC (/api/user/preferences)
  // ========================================================================

  function persistRecentlyPlayedLocal() {
    const b = bridge();
    const State = b.State;
    if (!State) return;
    try {
      const serializable = (State.recentlyPlayed || [])
        .filter(t => t && !t.isLocalFile)
        .slice(0, 30);
      localStorage.setItem('pmusic_recently_played_v1', JSON.stringify(serializable));
    } catch (_) {}
  }

  const RADIO_DIALS_KEY = 'pmusic_radio_dials_v1';
  const NEVER_REC_KEY = 'pmusic_never_recommend_v1';
  let radioDials = (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RADIO_DIALS_KEY) || '{}');
      return {
        discovery: Number.isFinite(Number(saved.discovery)) ? Math.min(Math.max(Number(saved.discovery), 0), 100) : 40,
        langLock: Boolean(saved.langLock),
        incognito: false,
        excludeArtists: []
      };
    } catch (_) {
      return { discovery: 40, langLock: false, incognito: false, excludeArtists: [] };
    }
  })();

  function getNeverRecommendIds() {
    try {
      const arr = JSON.parse(localStorage.getItem(NEVER_REC_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function addNeverRecommend(track) {
    if (!track) return;
    const key = String(track.id || track.name || '').trim().toLowerCase();
    if (!key) return;
    const list = getNeverRecommendIds();
    if (!list.includes(key)) {
      list.unshift(key);
      try { localStorage.setItem(NEVER_REC_KEY, JSON.stringify(list.slice(0, 100))); } catch (_) {}
    }
  }

  function saveRadioDials() {
    try {
      localStorage.setItem(RADIO_DIALS_KEY, JSON.stringify({
        discovery: radioDials.discovery,
        langLock: radioDials.langLock
      }));
    } catch (_) {}
  }

  function getRadioDials() {
    return {
      discovery: radioDials.discovery,
      langLock: radioDials.langLock,
      incognito: radioDials.incognito,
      excludeArtists: [...radioDials.excludeArtists],
      excludeIds: getNeverRecommendIds()
    };
  }

  function recordRecentlyPlayed(track) {
    const b = bridge();
    const State = b.State;
    if (!State || !track || !track.name) return;
    if (radioDials.incognito) return;
    if (!Array.isArray(State.recentlyPlayed)) State.recentlyPlayed = [];
    const key = `${track.name || ''}::${track.artist || ''}`.toLowerCase();
    State.recentlyPlayed = [
      track,
      ...State.recentlyPlayed.filter(t => t && `${t.name || ''}::${t.artist || ''}`.toLowerCase() !== key)
    ].slice(0, 30);
    persistRecentlyPlayedLocal();
    renderRecentlyPlayedShelf();
    if (State.queueTab === 'history') renderQueueDrawer();
    schedulePreferenceSync();
  }

  function schedulePreferenceSync() {
    const b = bridge();
    const State = b.State;
    if (!State || !State.authToken) return;
    clearTimeout(prefSyncTimer);
    prefSyncTimer = setTimeout(() => syncPreferencesToServer(), 500);
  }

  async function syncPreferencesToServer() {
    const b = bridge();
    const State = b.State;
    if (!State || !State.authToken) return;
    try {
      await fetch('/api/user/preferences', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${State.authToken}`
        },
        body: JSON.stringify({
          followingArtists: [...(State.followingArtists || [])],
          recentlyPlayed: (State.recentlyPlayed || []).filter(t => t && !t.isLocalFile).slice(0, 30),
          crossfadeSec: Number(State.crossfadeSec) || 0,
          autoplay: !!State.autoplayEnabled,
          normalizeVolume: !!State.normalizeVolume,
          monoAudio: !!State.monoAudio,
          fastStart: !!State.fastStartEnabled
        })
      });
    } catch (_) {}
  }

  async function syncPreferencesFromServer() {
    const b = bridge();
    const State = b.State;
    if (!State) return;
    const endpoint = State.authToken ? '/api/user/preferences' : '/api/preferences';
    const headers = State.authToken ? { 'Authorization': `Bearer ${State.authToken}` } : {};
    try {
      const res = await fetch(endpoint, { headers, signal: AbortSignal.timeout(3500) });
      if (!res.ok) return;
      const data = await res.json();
      const prefs = (data && (data.preferences || data)) || {};

      if (State.authToken && Array.isArray(prefs.followingArtists)) {
        prefs.followingArtists.forEach(a => {
          if (a && typeof a === 'string') State.followingArtists.add(a);
        });
        if (typeof b.persistFollowingArtists === 'function') b.persistFollowingArtists();
      }
      if (State.authToken && Array.isArray(prefs.recentlyPlayed) && prefs.recentlyPlayed.length > 0) {
        const seen = new Set();
        const merged = [];
        [...prefs.recentlyPlayed, ...(State.recentlyPlayed || [])].forEach(t => {
          if (!t || !t.name) return;
          const k = `${t.name}::${t.artist || ''}`.toLowerCase();
          if (!seen.has(k)) {
            seen.add(k);
            merged.push(t);
          }
        });
        State.recentlyPlayed = merged.slice(0, 30);
        persistRecentlyPlayedLocal();
        renderRecentlyPlayedShelf();
      }
      if (typeof prefs.normalizeVolume === 'boolean' && State.authToken) {
        State.normalizeVolume = prefs.normalizeVolume;
        try { localStorage.setItem('pmusic_normalize_volume', State.normalizeVolume ? '1' : '0'); } catch (_) {}
      }
      if (typeof prefs.monoAudio === 'boolean' && State.authToken) {
        State.monoAudio = prefs.monoAudio;
        try { localStorage.setItem('pmusic_mono_audio', State.monoAudio ? '1' : '0'); } catch (_) {}
      }
      syncListeningPreferenceUI();
    } catch (_) {}
  }

  // ========================================================================
  // 2. HOME FEED ENRICHMENT: MADE FOR YOU, RECENTLY PLAYED, WHAT'S NEW
  // ========================================================================

  function buildFallbackMadeForYou() {
    const b = bridge();
    const CURATED_TRACKS = b.CURATED_TRACKS || [];
    const State = b.State || {};
    const pool = [...(State.libraryTracks || []), ...CURATED_TRACKS];
    const unique = [];
    const seen = new Set();
    pool.forEach(t => {
      if (!t || !t.name) return;
      const k = `${t.name}::${t.artist || ''}`.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        unique.push(t);
      }
    });
    const sliceWrap = (start, count) => {
      if (unique.length === 0) return [];
      const out = [];
      for (let i = 0; i < Math.min(count, unique.length); i++) {
        out.push(unique[(start + i) % unique.length]);
      }
      return out;
    };
    return [
      {
        id: 'mfy-discover-weekly',
        title: 'Discover Weekly',
        badge: 'Made For You',
        curator: 'Made for you • Weekly mixtape',
        description: 'Your weekly mixtape of fresh music picked around your taste.',
        artwork: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&auto=format&fit=crop&q=80',
        tracks: sliceWrap(0, 6)
      },
      {
        id: 'mfy-release-radar',
        title: 'Release Radar',
        badge: 'New Drops',
        curator: 'Made for you • Updated Fridays',
        description: 'Catch all the latest music from artists you follow and love.',
        artwork: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80',
        tracks: sliceWrap(3, 6)
      },
      {
        id: 'mfy-daily-mix-1',
        title: 'Daily Mix 1',
        badge: 'Daily Mix',
        curator: 'The Weeknd, Dua Lipa, Harry Styles',
        description: 'Pop & synthwave favorites tuned for nonstop listening.',
        artwork: 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=400&auto=format&fit=crop&q=80',
        tracks: sliceWrap(0, 5)
      },
      {
        id: 'mfy-daily-mix-2',
        title: 'Daily Mix 2',
        badge: 'Daily Mix',
        curator: 'Queen, Coldplay, Imagine Dragons',
        description: 'Anthems, rock classics, and high-energy stadium hits.',
        artwork: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=400&auto=format&fit=crop&q=80',
        tracks: sliceWrap(4, 5)
      },
      {
        id: 'mfy-daily-mix-3',
        title: 'Daily Mix 3',
        badge: 'Daily Mix',
        curator: 'Billie Eilish, Taylor Swift, Lewis Capaldi',
        description: 'Chill acoustic pop, moody vocals, and late-night tracks.',
        artwork: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=400&auto=format&fit=crop&q=80',
        tracks: sliceWrap(6, 5)
      }
    ];
  }

  function renderMadeForYouCards(mixes) {
    const b = bridge();
    const State = b.State || {};
    const grid = document.getElementById('home-made-for-you-grid');
    if (!grid) return;
    grid.innerHTML = '';

    (mixes || []).slice(0, 6).forEach((mix, i) => {
      const card = document.createElement('div');
      card.className = 'shelf-card';
      card.setAttribute('data-id', mix.id || `mfy-${i}`);
      const isPlayingThis = State.isPlaying && State.currentPlayingContext && State.currentPlayingContext.id === mix.id;
      const artUrl = safeUrl(mix.artwork || mix.image, FALLBACK_ART);
      const badgeLabel = mix.badge || (String(mix.title || '').includes('Daily') ? 'Daily Mix' : 'Made For You');
      card.innerHTML = `
        <div class="shelf-card-art-box">
          <img class="shelf-card-art" src="${esc(artUrl)}" alt="${esc(mix.title || 'Mix')}" loading="lazy">
          <span class="mix-badge">${esc(badgeLabel)}</span>
        </div>
        <div class="shelf-card-title">${esc(mix.title || 'Daily Mix')}</div>
        <div class="shelf-card-desc">${esc(mix.description || mix.curator || 'Made for you')}</div>
        <button type="button" class="card-floating-play-btn ${isPlayingThis ? 'is-active' : ''}" title="Play ${esc(mix.title || 'Mix')}" aria-label="Play ${esc(mix.title || 'Mix')}">
          <svg viewBox="0 0 24 24"><path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
        </button>
      `;
      const playBtn = card.querySelector('.card-floating-play-btn');
      if (playBtn) {
        playBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (typeof b.playPlaylist === 'function') b.playPlaylist(mix);
        });
      }
      card.addEventListener('click', () => {
        if (typeof b.showPlaylistDetail === 'function') b.showPlaylistDetail(mix);
      });
      grid.appendChild(card);
    });
  }

  async function renderMadeForYouSection(forceRefresh = false) {
    const b = bridge();
    const State = b.State || {};
    if (!cachedMadeForYou || forceRefresh) {
      cachedMadeForYou = buildFallbackMadeForYou();
    }
    renderMadeForYouCards(cachedMadeForYou);

    try {
      const artists = [...(State.followingArtists || [])].slice(0, 5).join(',');
      const seed = (State.currentTrack && State.currentTrack.artist) || '';
      const res = await fetch(`/api/made-for-you?artists=${encodeURIComponent(artists)}&seed=${encodeURIComponent(seed)}`, {
        signal: AbortSignal.timeout(3500)
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.mixes || data.playlists || data.items || []);
        if (Array.isArray(list) && list.length > 0) {
          cachedMadeForYou = list.map((m, idx) => ({
            id: m.id || `mfy-${idx + 1}`,
            title: m.title || m.name || `Daily Mix ${idx + 1}`,
            badge: m.badge || (String(m.title || '').includes('Daily') ? 'Daily Mix' : 'Made For You'),
            curator: m.curator || m.subtitle || 'Made for you',
            description: m.description || m.subtitle || 'Personalized mix',
            artwork: safeUrl(m.artwork || m.image, FALLBACK_ART),
            tracks: Array.isArray(m.tracks) ? m.tracks : []
          }));
          renderMadeForYouCards(cachedMadeForYou);
        }
      }
    } catch (_) {}
  }

  function renderRecentlyPlayedShelf() {
    const b = bridge();
    const State = b.State || {};
    const section = document.getElementById('home-recently-played-section');
    const grid = document.getElementById('home-recently-played-grid');
    if (!section || !grid) return;

    const list = (State.recentlyPlayed || []).slice(0, 8);
    if (list.length === 0) {
      section.style.display = 'none';
      return;
    }

    const activeHomePill = document.querySelector('.home-pill[data-home-pill].active')?.getAttribute('data-home-pill') || 'all';
    section.style.display = activeHomePill === 'playlists' ? 'none' : 'block';
    grid.innerHTML = '';

    list.forEach((track) => {
      const card = document.createElement('div');
      card.className = 'shelf-card';
      card.setAttribute('data-id', track.id || '');
      const isCur = State.isPlaying && State.currentTrack && State.currentTrack.id === track.id;
      const artUrl = safeUrl(track.artwork || track.image, FALLBACK_ART);
      card.innerHTML = `
        <div class="shelf-card-art-box">
          <img class="shelf-card-art" src="${esc(artUrl)}" alt="${esc(track.name || 'Track')}" loading="lazy">
        </div>
        <div class="shelf-card-title">${esc(track.name || track.title || 'Unknown Track')}</div>
        <div class="shelf-card-desc">${esc(track.artist || 'Recently played')}</div>
        <button type="button" class="card-floating-play-btn ${isCur ? 'is-active' : ''}" title="Play ${esc(track.name || '')}" aria-label="Play ${esc(track.name || '')}">
          <svg viewBox="0 0 24 24"><path d="${isCur ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
        </button>
      `;
      card.addEventListener('click', (e) => {
        if (e.target.closest('.card-floating-play-btn')) {
          e.stopPropagation();
        }
        if (State.currentTrack && State.currentTrack.id === track.id) {
          if (typeof b.togglePlayPause === 'function') b.togglePlayPause();
        } else if (typeof b.playFullTrack === 'function') {
          b.playFullTrack(track);
        }
      });
      card.addEventListener('contextmenu', (e) => {
        if (typeof b.openTrackContextMenu === 'function') b.openTrackContextMenu(e, track);
      });
      grid.appendChild(card);
    });
  }

  function buildFallbackWhatsNew() {
    const b = bridge();
    const CURATED_TRACKS = b.CURATED_TRACKS || [];
    const CURATED_ALBUMS = b.CURATED_ALBUMS || [];
    const items = [];
    CURATED_ALBUMS.forEach((al, idx) => {
      items.push({
        id: al.id || `wn-al-${idx}`,
        title: al.title,
        artist: al.artist,
        releaseType: 'album',
        releaseDate: al.year || '2024',
        artwork: safeUrl(al.artwork, FALLBACK_ART),
        album: al.title
      });
    });
    CURATED_TRACKS.slice(0, 8).forEach((t) => {
      items.push({
        ...t,
        title: t.name,
        releaseType: 'single',
        releaseDate: t.albumYear || '2024'
      });
    });
    return items;
  }

  function renderWhatsNewList() {
    const b = bridge();
    const container = document.getElementById('whats-new-list');
    if (!container) return;
    const source = cachedWhatsNew.length > 0 ? cachedWhatsNew : buildFallbackWhatsNew();
    const filtered = activeWhatsNewFilter === 'all'
      ? source
      : source.filter(it => (it.releaseType || it.type || 'single').toLowerCase().includes(activeWhatsNewFilter));

    if (filtered.length === 0) {
      container.innerHTML = `<div style="padding:32px; text-align:center; color:var(--spotify-subdued);">No releases in this category yet.</div>`;
      return;
    }

    container.innerHTML = '';
    filtered.forEach((item) => {
      const title = item.name || item.title || 'New Release';
      const artist = item.artist || 'Artist';
      const rType = String(item.releaseType || item.type || 'single').toUpperCase();
      const rawDate = item.year || item.releaseDate || item.albumYear || 'Recent';
      const rDate = String(rawDate).includes('T') ? String(rawDate).slice(0, 10) : String(rawDate);
      const art = safeUrl(item.artwork || item.image, FALLBACK_ART);

      const row = document.createElement('div');
      row.className = 'whats-new-row';
      row.innerHTML = `
        <img class="whats-new-art" src="${esc(art)}" alt="${esc(title)}" loading="lazy">
        <div class="whats-new-meta">
          <div class="whats-new-kicker">
            <span>${esc(rType)}</span>
            <span>&bull;</span>
            <span>${esc(rDate)}</span>
          </div>
          <div class="whats-new-title">${esc(title)}</div>
          <div class="whats-new-sub"><span class="clickable-artist-link">${esc(artist)}</span></div>
        </div>
        <div class="whats-new-actions">
          <button type="button" class="eq-mini-btn wn-queue-btn" title="Add to queue">+ Queue</button>
          <button type="button" class="home-quick-play-btn wn-play-btn" style="opacity:1; transform:none;" title="Play ${esc(title)}" aria-label="Play ${esc(title)}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          </button>
        </div>
      `;

      const asTrack = {
        id: item.id || `wn-${title.toLowerCase().replace(/\W+/g, '-')}`,
        name: title,
        artist,
        album: item.album || title,
        albumYear: rDate,
        duration: Number(item.duration) || 200,
        durationFormatted: item.durationFormatted || fmtDur(item.duration || 200),
        artwork: art,
        previewUrl: item.previewUrl || '',
        youtubeId: item.youtubeId || null,
        type: 'track'
      };

      row.addEventListener('click', (e) => {
        if (e.target.closest('.clickable-artist-link')) {
          e.stopPropagation();
          closeWhatsNewModal();
          if (typeof b.showArtistDetail === 'function') b.showArtistDetail({ name: artist });
          return;
        }
        if (e.target.closest('.wn-queue-btn')) {
          e.stopPropagation();
          if (typeof b.addToQueue === 'function') b.addToQueue(asTrack);
          return;
        }
        closeWhatsNewModal();
        if (rType === 'ALBUM' && typeof b.showAlbumDetail === 'function' && !e.target.closest('.wn-play-btn')) {
          b.showAlbumDetail({ id: item.id, title, artist, artwork: art, year: rDate });
        } else if (typeof b.playFullTrack === 'function') {
          b.playFullTrack(asTrack);
        }
      });

      container.appendChild(row);
    });
  }

  async function openWhatsNewModal() {
    const b = bridge();
    const State = b.State || {};
    const overlay = document.getElementById('whats-new-modal-overlay');
    const bellBtn = document.getElementById('btn-header-whats-new');
    if (bellBtn) bellBtn.classList.remove('has-unread');
    try { localStorage.setItem('pmusic_whats_new_seen', '1'); } catch (_) {}

    if (overlay) {
      overlay.style.setProperty('display', 'flex', 'important');
      overlay.classList.add('active');
    }

    if (cachedWhatsNew.length === 0) {
      cachedWhatsNew = buildFallbackWhatsNew();
    }
    renderWhatsNewList();

    try {
      const artists = [...(State.followingArtists || [])].slice(0, 6).join(',');
      const res = await fetch(`/api/whats-new?artists=${encodeURIComponent(artists)}`, {
        signal: AbortSignal.timeout(3800)
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.items || data.releases || data.tracks || []);
        if (Array.isArray(list) && list.length > 0) {
          cachedWhatsNew = list;
          renderWhatsNewList();
        }
      }
    } catch (_) {}
  }

  function closeWhatsNewModal(e) {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const overlay = document.getElementById('whats-new-modal-overlay');
    if (overlay) {
      overlay.style.setProperty('display', 'none', 'important');
      overlay.classList.remove('active');
    }
  }

  window.openWhatsNewModal = openWhatsNewModal;
  window.closeWhatsNewModal = closeWhatsNewModal;

  // ========================================================================
  // 3. RICH ARTIST PAGE (/api/artist-profile?name=...)
  // ========================================================================

  async function showRichArtistDetail(artist, pushHistory = true) {
    const b = bridge();
    const State = b.State;
    const CURATED_ALBUMS = b.CURATED_ALBUMS || [];
    const CURATED_ARTISTS = b.CURATED_ARTISTS || [];
    if (!artist || !State) return;

    const artistName = typeof artist === 'string' ? artist : (artist.name || artist.title || 'Artist');
    const artistObj = typeof artist === 'object'
      ? artist
      : { id: `artist-${artistName.toLowerCase().replace(/\s+/g, '-')}`, name: artistName };

    if (pushHistory && b.NavHistory) {
      b.NavHistory.push({ type: 'artist', data: artistObj });
    }
    if (typeof b.logUbiEvent === 'function') b.logUbiEvent('hitArtistDetail', artistName);

    const container = document.getElementById('drilldown-content-container');
    const titleElem = document.getElementById('drilldown-title');
    if (!container || !titleElem) return;

    titleElem.textContent = artistName;
    container.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:center; padding: 60px 0;">
        <div class="loader-spinner" style="width:38px; height:38px; border:3px solid rgba(255,255,255,0.15); border-top-color:var(--spotify-green); border-radius:50%; animation:spin 0.8s linear infinite;"></div>
      </div>
    `;
    if (typeof b.switchView === 'function') b.switchView('drilldown');

    let profile = null;
    const [fallbackTracks, apiProfile] = await Promise.all([
      typeof b.getArtistTracks === 'function' ? b.getArtistTracks(artistObj).catch(() => []) : Promise.resolve([]),
      fetch(`/api/artist-profile?name=${encodeURIComponent(artistName)}`, { signal: AbortSignal.timeout(3800) })
        .then(r => (r.ok ? r.json() : null))
        .catch(() => null)
    ]);

    if (apiProfile && (apiProfile.name || apiProfile.profile)) {
      profile = apiProfile.profile || apiProfile;
    }

    const tracks = (profile && Array.isArray(profile.topTracks) && profile.topTracks.length > 0)
      ? profile.topTracks
      : fallbackTracks;

    const searchAlbums = (State.currentSearchResults?.albums || []).filter(
      al => al.artist && al.artist.toLowerCase().includes(artistName.toLowerCase())
    );
    const curatedAlbums = CURATED_ALBUMS.filter(
      al => al.artist && al.artist.toLowerCase().includes(artistName.toLowerCase())
    );
    const albums = (profile && Array.isArray(profile.albums) && profile.albums.length > 0)
      ? profile.albums
      : (searchAlbums.length > 0 ? searchAlbums : curatedAlbums);

    const singles = (profile && Array.isArray(profile.singles) && profile.singles.length > 0)
      ? profile.singles
      : tracks.slice(0, 6).map(t => ({
          id: `single-${t.id || t.name}`,
          title: t.name,
          artist: t.artist || artistName,
          year: t.albumYear || '2024',
          artwork: safeUrl(t.artwork, FALLBACK_ART),
          type: 'single',
          track: t
        }));

    const appearsOn = (profile && Array.isArray(profile.appearsOn) && profile.appearsOn.length > 0)
      ? profile.appearsOn
      : (b.CURATED_PLAYLISTS || []).slice(0, 4).map(p => ({
          id: p.id,
          title: p.title,
          artist: p.curator || 'Spotify',
          year: 'Compilation',
          artwork: safeUrl(p.artwork, FALLBACK_ART),
          type: 'playlist',
          playlist: p
        }));

    const relatedArtists = (profile && Array.isArray(profile.relatedArtists) && profile.relatedArtists.length > 0)
      ? profile.relatedArtists
      : CURATED_ARTISTS.filter(a => a.name.toLowerCase() !== artistName.toLowerCase()).slice(0, 5);

    const isPlayingThis = State.currentPlayingContext && State.currentPlayingContext.id === artistObj.id && State.isPlaying;
    const isFollowing = State.followingArtists.has(artistName);
    const artistImg = safeUrl(
      (profile && (profile.image || profile.artwork)) || artistObj.image || (tracks[0] && tracks[0].artwork),
      FALLBACK_ARTIST_ART
    );
    const listenersText = (profile && (profile.followers || (profile.monthlyListeners ? `${profile.monthlyListeners} monthly listeners` : ''))) || artistObj.followers || '42,180,900 monthly listeners';
    const bioText = (profile && profile.bio) || '';
    const isVerified = profile ? profile.verified !== false : true;
    if (typeof b.addRecentItem === 'function') {
      b.addRecentItem({ ...artistObj, type: 'artist', kind: 'Artist', image: artistImg, followers: listenersText });
    }

    let activeDiscogTab = albums.length > 0 ? 'albums' : 'singles';

    container.innerHTML = `
      <div class="artist-detail-header">
        <img class="artist-avatar-img" src="${esc(artistImg)}" alt="${esc(artistName)}">
        <div style="display:flex; flex-direction:column; gap:6px; min-width:0; flex:1;">
          ${isVerified ? `
            <div class="artist-verified-row">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
              </svg>
              <span>Verified Artist</span>
            </div>
          ` : ''}
          <h1 class="artist-title-text">${esc(artistName)}</h1>
          <div class="artist-listeners-text"><span>${esc(listenersText)}</span></div>
          ${bioText ? `<p class="artist-bio-text">${esc(bioText)}</p>` : ''}
          <div class="artist-action-bar">
            <button type="button" class="album-header-play-btn artist-main-play-btn" style="width:56px; height:56px; border-radius:50%; background:var(--spotify-green); border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; box-shadow:0 8px 16px rgba(0,0,0,0.3);">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="#000">
                <path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/>
              </svg>
            </button>
            <button type="button" class="artist-follow-btn ${isFollowing ? 'following' : ''}" id="btn-artist-follow">${isFollowing ? 'Following' : 'Follow'}</button>
            <button type="button" class="playlist-action-pill" id="btn-artist-radio">Artist Radio</button>
            <button type="button" class="album-back-btn" id="btn-artist-back" style="background:transparent; border:1px solid rgba(255,255,255,0.2); color:var(--spotify-white); padding:8px 18px; border-radius:20px; font-size:0.85rem; font-weight:600; cursor:pointer;">&larr; Back</button>
          </div>
        </div>
      </div>

      <h2 class="detail-section-title">Popular</h2>
      <table class="full-tracklist-table" style="margin-bottom: 32px;">
        <thead>
          <tr>
            <th style="width:40px; text-align:center;">#</th>
            <th>Title</th>
            <th class="col-album">Album</th>
            <th style="width:50px; text-align:center;">Queue</th>
            <th style="width:80px; text-align:right;">Duration</th>
            <th style="width:40px; text-align:center;"></th>
          </tr>
        </thead>
        <tbody id="artist-popular-tbody"></tbody>
      </table>

      <div class="artist-discog-header">
        <h2 class="detail-section-title">Discography</h2>
        <div class="artist-discog-tabs" role="tablist" aria-label="Discography categories">
          <button type="button" class="artist-tab-pill ${activeDiscogTab === 'albums' ? 'active' : ''}" data-discog-tab="albums" role="tab">Albums (${albums.length})</button>
          <button type="button" class="artist-tab-pill ${activeDiscogTab === 'singles' ? 'active' : ''}" data-discog-tab="singles" role="tab">Singles (${singles.length})</button>
          <button type="button" class="artist-tab-pill" data-discog-tab="appearsOn" role="tab">Appears On (${appearsOn.length})</button>
        </div>
      </div>
      <div class="shelf-cards-grid" id="artist-discog-grid" style="margin-bottom: 32px;"></div>

      ${relatedArtists.length > 0 ? `
        <h2 class="detail-section-title">Fans also like</h2>
        <div class="shelf-cards-grid" id="artist-related-grid" style="margin-bottom: 32px;"></div>
      ` : ''}
    `;

    container.querySelector('.artist-main-play-btn')?.addEventListener('click', () => {
      if (tracks.length > 0 && typeof b.playAllSongs === 'function') {
        State.currentPlayingContext = { type: 'artist', id: artistObj.id, title: artistName };
        b.playAllSongs(tracks);
      } else if (typeof b.playArtist === 'function') {
        b.playArtist(artistObj);
      }
    });

    container.querySelector('#btn-artist-radio')?.addEventListener('click', () => {
      if (typeof b.startRadio === 'function') b.startRadio({ artist: artistName, name: tracks[0]?.name || '' });
    });

    const followBtn = container.querySelector('#btn-artist-follow');
    if (followBtn) {
      followBtn.addEventListener('click', () => {
        if (State.followingArtists.has(artistName)) {
          State.followingArtists.delete(artistName);
          followBtn.classList.remove('following');
          followBtn.textContent = 'Follow';
          toast(`Unfollowed ${artistName}`);
        } else {
          State.followingArtists.add(artistName);
          followBtn.classList.add('following');
          followBtn.textContent = 'Following';
          toast(`Following ${artistName}`);
        }
        if (typeof b.persistFollowingArtists === 'function') b.persistFollowingArtists();
        syncPreferencesToServer();
      });
    }

    container.querySelector('#btn-artist-back')?.addEventListener('click', () => b.NavHistory?.back());

    const tbody = container.querySelector('#artist-popular-tbody');
    if (tbody) {
      tracks.slice(0, 10).forEach((track, index) => {
        const isCurrent = State.currentTrack && State.currentTrack.id === track.id;
        const row = document.createElement('tr');
        row.className = `full-table-row ${isCurrent ? 'active' : ''}`;
        row.innerHTML = `
          <td style="text-align:center; color:var(--spotify-subdued);">${index + 1}</td>
          <td>
            <div style="display:flex; align-items:center; gap:12px;">
              <img src="${esc(safeUrl(track.artwork, FALLBACK_ART))}" style="width:40px; height:40px; border-radius:4px; object-fit:cover;" loading="lazy">
              <div>
                <div class="table-song-title" style="font-weight:600; color:${isCurrent ? 'var(--spotify-green)' : 'var(--spotify-white)'};">${esc(track.name || '')}</div>
                <div style="font-size:0.8rem; color:var(--spotify-subdued);">${esc(track.artist || artistName)}</div>
              </div>
            </div>
          </td>
          <td class="col-album" style="color:var(--spotify-subdued);">
            <span class="clickable-album-link">${esc(track.album || 'Single')}</span>
          </td>
          <td style="text-align:center;">
            <button type="button" class="track-queue-btn" title="Add to Queue">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z"/></svg>
            </button>
          </td>
          <td style="text-align:right; color:var(--spotify-subdued); font-variant-numeric:tabular-nums;">${esc(track.durationFormatted || fmtDur(track.duration || 200))}</td>
          <td style="text-align:center;">
            <button type="button" class="track-more-btn" title="More options" aria-label="More options">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"></circle><circle cx="12" cy="12" r="2"></circle><circle cx="19" cy="12" r="2"></circle></svg>
            </button>
          </td>
        `;
        row.addEventListener('pointerenter', () => b.scheduleHoverPrefetch?.(track));
        row.addEventListener('click', (e) => {
          if (e.target.closest('.track-more-btn')) {
            e.stopPropagation();
            b.openTrackContextMenu?.(e, track);
            return;
          }
          if (e.target.closest('.track-queue-btn')) {
            e.stopPropagation();
            b.addToQueue?.(track);
            return;
          }
          if (e.target.closest('.clickable-album-link')) {
            e.stopPropagation();
            b.showAlbumDetail?.({ title: track.album, artist: track.artist || artistName, artwork: track.artwork });
            return;
          }
          if (State.currentTrack && State.currentTrack.id === track.id) {
            b.togglePlayPause?.();
            return;
          }
          State.currentPlayingContext = { type: 'artist', id: artistObj.id, title: artistName };
          State.queue = [...tracks];
          State.queueIndex = index;
          b.renderQueueList?.();
          b.playFullTrack?.(track);
          b.addRecentItem?.(track);
        });
        row.addEventListener('contextmenu', (e) => b.openTrackContextMenu?.(e, track));
        tbody.appendChild(row);
      });
    }

    const renderDiscogTab = (tabName) => {
      activeDiscogTab = tabName;
      container.querySelectorAll('.artist-tab-pill').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-discog-tab') === tabName);
      });
      const grid = container.querySelector('#artist-discog-grid');
      if (!grid) return;
      const items = tabName === 'albums' ? albums : (tabName === 'singles' ? singles : appearsOn);
      if (!items || items.length === 0) {
        grid.innerHTML = `<div style="color:var(--spotify-subdued); font-size:0.86rem; padding:12px 0;">No items in this section.</div>`;
        return;
      }
      grid.innerHTML = '';
      items.forEach(item => {
        const card = document.createElement('div');
        card.className = 'shelf-card';
        const itemTitle = item.title || item.name || 'Release';
        const itemArt = safeUrl(item.artwork || item.image, FALLBACK_ART);
        const subText = tabName === 'appearsOn'
          ? (item.artist || 'Compilation')
          : `${item.year || '2024'} • ${tabName === 'singles' ? 'Single' : 'Album'}`;
        card.innerHTML = `
          <div class="shelf-card-art-box">
            <img class="shelf-card-art" src="${esc(itemArt)}" alt="${esc(itemTitle)}" loading="lazy">
          </div>
          <div class="shelf-card-title">${esc(itemTitle)}</div>
          <div class="shelf-card-desc">${esc(subText)}</div>
          <button type="button" class="card-floating-play-btn" title="Play ${esc(itemTitle)}">
            <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          </button>
        `;
        const openOrPlay = (playOnly) => {
          if (item.playlist) {
            if (playOnly) b.playPlaylist?.(item.playlist);
            else b.showPlaylistDetail?.(item.playlist);
          } else if (item.track) {
            b.playFullTrack?.(item.track);
          } else {
            if (playOnly) b.playAlbum?.(item);
            else b.showAlbumDetail?.(item);
          }
        };
        card.querySelector('.card-floating-play-btn')?.addEventListener('click', (e) => {
          e.stopPropagation();
          openOrPlay(true);
        });
        card.addEventListener('click', () => openOrPlay(false));
        grid.appendChild(card);
      });
    };

    container.querySelectorAll('.artist-tab-pill').forEach(btn => {
      btn.addEventListener('click', () => renderDiscogTab(btn.getAttribute('data-discog-tab') || 'albums'));
    });
    renderDiscogTab(activeDiscogTab);

    const relatedGrid = container.querySelector('#artist-related-grid');
    if (relatedGrid && relatedArtists.length > 0) {
      relatedArtists.forEach(rel => {
        const relName = typeof rel === 'string' ? rel : (rel.name || 'Artist');
        const relImg = safeUrl(rel.image || rel.artwork, FALLBACK_ARTIST_ART);
        const card = document.createElement('div');
        card.className = 'shelf-card';
        card.innerHTML = `
          <div class="shelf-card-art-box circle">
            <img class="shelf-card-art" src="${esc(relImg)}" alt="${esc(relName)}" loading="lazy">
          </div>
          <div class="shelf-card-title">${esc(relName)}</div>
          <div class="shelf-card-desc">${esc(rel.genre || 'Artist')}</div>
          <button type="button" class="card-floating-play-btn" title="Play ${esc(relName)}">
            <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
          </button>
        `;
        card.querySelector('.card-floating-play-btn')?.addEventListener('click', (e) => {
          e.stopPropagation();
          b.playArtist?.(typeof rel === 'object' ? rel : { name: relName });
        });
        card.addEventListener('click', () => showRichArtistDetail(typeof rel === 'object' ? rel : { name: relName }));
        relatedGrid.appendChild(card);
      });
    }
  }

  // ========================================================================
  // 4. QUEUE TABS (QUEUE | RECENTLY PLAYED), REORDERING & PERSISTENCE
  // ========================================================================

  function persistQueue() {
    const b = bridge();
    const State = b.State;
    if (!State) return;
    try {
      const clean = [];
      let mappedIdx = 0;
      (State.queue || []).forEach((t, i) => {
        if (!t || t.isLocalFile) return;
        if (i === State.queueIndex) mappedIdx = clean.length;
        clean.push(t);
      });
      localStorage.setItem('pmusic_queue_v1', JSON.stringify({
        queue: clean.slice(0, 120),
        queueIndex: mappedIdx
      }));
    } catch (_) {}
  }

  function renderQueueDrawer() {
    const b = bridge();
    const State = b.State;
    const container = document.getElementById('queue-list');
    if (!container || !State) return;

    document.querySelectorAll('.queue-tab-btn').forEach(btn => {
      const isAct = btn.getAttribute('data-queue-tab') === (State.queueTab || 'queue');
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });

    const clearBtn = document.getElementById('btn-clear-queue');
    if (clearBtn) {
      clearBtn.style.display = State.queueTab === 'history' ? 'none' : 'inline-block';
    }

    container.innerHTML = '';

    // Transparent Steering: Session Dials + Incognito Mood bar inside Queue Drawer
    if (State.queueTab !== 'history') {
      const dials = document.createElement('div');
      dials.className = 'radio-dials-panel';
      dials.innerHTML = `
        <div class="radio-dials-row">
          <span class="radio-dials-lbl">Familiar</span>
          <input type="range" id="radio-dial-discovery" class="radio-dial-slider" min="0" max="100" value="${radioDials.discovery}" aria-label="Familiar to Discovery slider">
          <span class="radio-dials-lbl">Discovery</span>
        </div>
        <div class="radio-dials-chips">
          <button type="button" class="radio-dial-chip ${radioDials.langLock ? 'active' : ''}" id="btn-dial-lang-lock" title="Keep queue in the seed song's language">Lang Lock</button>
          <button type="button" class="radio-dial-chip ${radioDials.incognito ? 'active' : ''}" id="btn-dial-incognito" title="Pause history &amp; taste updates for this session">Incognito</button>
          <button type="button" class="radio-dial-chip radio-dial-refresh" id="btn-dial-refresh" title="Refresh Up Next using these dials">Steer</button>
        </div>
        ${radioDials.excludeArtists.length > 0 ? `<div class="radio-dials-dropped">Dropped: ${esc(radioDials.excludeArtists.join(', '))} <button type="button" id="btn-dial-reset-drops" class="radio-drop-reset">Reset</button></div>` : ''}
      `;
      dials.querySelector('#radio-dial-discovery')?.addEventListener('input', (e) => {
        radioDials.discovery = Number(e.target.value) || 0;
        saveRadioDials();
      });
      dials.querySelector('#btn-dial-lang-lock')?.addEventListener('click', () => {
        radioDials.langLock = !radioDials.langLock;
        saveRadioDials();
        renderQueueDrawer();
      });
      dials.querySelector('#btn-dial-incognito')?.addEventListener('click', () => {
        radioDials.incognito = !radioDials.incognito;
        b.showBannerToast?.(
          radioDials.incognito
            ? 'Incognito Mood ON — history & taste updates paused'
            : 'Incognito Mood OFF — history tracking resumed',
          2600
        );
        renderQueueDrawer();
      });
      dials.querySelector('#btn-dial-reset-drops')?.addEventListener('click', () => {
        radioDials.excludeArtists = [];
        renderQueueDrawer();
      });
      dials.querySelector('#btn-dial-refresh')?.addEventListener('click', async () => {
        const seed = State.currentTrack || { name: '', artist: 'The Weeknd' };
        if (typeof b.fetchRadioRecommendations === 'function') {
          const recs = await b.fetchRadioRecommendations(seed, 16, getRadioDials());
          State.queue = [seed, ...recs.filter(t => t.id !== seed.id)];
          State.queueIndex = 0;
          persistQueue();
          renderQueueDrawer();
          b.showBannerToast?.(`Steered queue (${radioDials.discovery}% discovery${radioDials.langLock ? ', Lang Lock' : ''})`, 2400);
        }
      });
      container.appendChild(dials);
    }

    if (State.queueTab === 'history') {
      const history = State.recentlyPlayed || [];
      if (history.length === 0) {
        container.innerHTML = `<div style="padding:28px 16px; text-align:center; color:var(--spotify-subdued); font-size:0.84rem;">No recently played tracks yet.</div>`;
        return;
      }
      const lbl = document.createElement('div');
      lbl.className = 'queue-section-label';
      lbl.textContent = `Recently played (${history.length})`;
      container.appendChild(lbl);

      history.forEach((track) => {
        const row = document.createElement('div');
        row.className = 'queue-item-row';
        row.innerHTML = `
          <img class="queue-item-thumb" src="${esc(safeUrl(track.artwork || track.image, FALLBACK_ART))}" alt="${esc(track.name || '')}" loading="lazy">
          <div style="min-width:0;">
            <div class="queue-item-title">${esc(track.name || '')}</div>
            <div class="queue-item-artist">${esc(track.artist || '')}</div>
          </div>
          <div class="queue-row-actions">
            <button type="button" class="queue-move-btn queue-hist-add" title="Add to queue" aria-label="Add ${esc(track.name || '')} to queue">+</button>
          </div>
        `;
        row.addEventListener('click', (e) => {
          if (e.target.closest('.queue-hist-add')) {
            e.stopPropagation();
            b.addToQueue?.(track);
            return;
          }
          b.playFullTrack?.(track);
        });
        container.appendChild(row);
      });
      return;
    }

    if (!State.queue || State.queue.length === 0) {
      container.innerHTML = `<div style="padding:28px 16px; text-align:center; color:var(--spotify-subdued); font-size:0.84rem;">Your queue is empty. Play any song or add tracks via the 3-dot menu.</div>`;
      return;
    }

    const buildRow = (track, idx, isCurrent, orderedPos, orderedList) => {
      const row = document.createElement('div');
      row.className = `queue-item-row ${isCurrent ? 'current' : ''}`;
      const canMoveUp = !isCurrent && orderedPos > 0;
      const canMoveDown = !isCurrent && orderedPos >= 0 && orderedPos < orderedList.length - 1;

      const reasonsHtml = Array.isArray(track.reasons) && track.reasons.length > 0
        ? `<div class="queue-reasons-row">${track.reasons.slice(0, 2).map(r => `<span class="queue-reason-pill">${esc(r)}</span>`).join('')}${track.score ? `<span class="queue-score-pill">${esc(String(track.score))}</span>` : ''}</div>`
        : '';

      row.innerHTML = `
        <img class="queue-item-thumb" src="${esc(safeUrl(track.artwork || track.image, FALLBACK_ART))}" alt="${esc(track.name || '')}" loading="lazy" decoding="async">
        <div style="min-width:0;">
          <div class="queue-item-title">${esc(track.name || '')}</div>
          <div class="queue-item-artist">${esc(track.artist || '')}</div>
          ${reasonsHtml}
        </div>
        <div style="font-size:0.75rem; color:var(--spotify-subdued); font-variant-numeric:tabular-nums;">${esc(track.durationFormatted || fmtDur(track.duration || 200))}</div>
        <div class="queue-row-actions">
          ${!isCurrent ? `
            <button type="button" class="queue-move-btn queue-drop-artist-btn" title="Keep mood, drop artist" aria-label="Drop artist ${esc(track.artist || '')}">&#128683;</button>
            <button type="button" class="queue-move-btn queue-up-btn" title="Move up" aria-label="Move up" ${canMoveUp ? '' : 'disabled'}>&#9650;</button>
            <button type="button" class="queue-move-btn queue-down-btn" title="Move down" aria-label="Move down" ${canMoveDown ? '' : 'disabled'}>&#9660;</button>
          ` : ''}
          <button type="button" class="queue-remove-btn" title="Remove from queue" aria-label="Remove ${esc(track.name || '')} from queue">&times;</button>
        </div>
      `;

      row.addEventListener('click', (e) => {
        if (e.target.closest('.queue-drop-artist-btn')) {
          e.stopPropagation();
          const dropName = String(track.artist || '').split(/,|&|\bft\.?\b|\bfeat\.?\b/i)[0].trim();
          if (dropName && !radioDials.excludeArtists.includes(dropName)) {
            radioDials.excludeArtists.push(dropName);
          }
          const dropNorm = dropName.toLowerCase();
          State.queue = State.queue.filter((qt, qi) => qi === State.queueIndex || !String(qt.artist || '').toLowerCase().includes(dropNorm));
          persistQueue();
          renderQueueDrawer();
          b.showBannerToast?.(`Dropped ${dropName} for this session`, 2500);
          return;
        }
        if (e.target.closest('.queue-up-btn') && canMoveUp) {
          e.stopPropagation();
          const targetIdx = orderedList[orderedPos - 1];
          const tmp = State.queue[idx];
          State.queue[idx] = State.queue[targetIdx];
          State.queue[targetIdx] = tmp;
          persistQueue();
          renderQueueDrawer();
          return;
        }
        if (e.target.closest('.queue-down-btn') && canMoveDown) {
          e.stopPropagation();
          const targetIdx = orderedList[orderedPos + 1];
          const tmp = State.queue[idx];
          State.queue[idx] = State.queue[targetIdx];
          State.queue[targetIdx] = tmp;
          persistQueue();
          renderQueueDrawer();
          return;
        }
        if (e.target.closest('.queue-remove-btn')) {
          e.stopPropagation();
          const removed = State.queue.splice(idx, 1)[0];
          const prevIdx = State.queueIndex;
          if (idx < State.queueIndex) State.queueIndex = Math.max(0, State.queueIndex - 1);
          else if (idx === State.queueIndex && State.queueIndex >= State.queue.length) State.queueIndex = 0;
          persistQueue();
          renderQueueDrawer();

          // Inline Skip-Reason Undo bar (Not right now vs Never recommend)
          const oldBar = container.querySelector('.queue-undo-bar');
          if (oldBar) oldBar.remove();
          const bar = document.createElement('div');
          bar.className = 'queue-undo-bar';
          bar.innerHTML = `<span>Skipped "${esc((removed && removed.name) || 'track')}"</span><span class="queue-undo-actions"><button type="button" class="queue-undo-btn">Undo</button><button type="button" class="queue-never-btn">Never rec</button></span>`;
          bar.querySelector('.queue-undo-btn')?.addEventListener('click', () => {
            State.queue.splice(idx, 0, removed);
            State.queueIndex = prevIdx;
            persistQueue();
            renderQueueDrawer();
          });
          bar.querySelector('.queue-never-btn')?.addEventListener('click', () => {
            addNeverRecommend(removed);
            bar.remove();
            b.showBannerToast?.(`Won't recommend "${removed.name}" again`, 2400);
          });
          container.prepend(bar);
          setTimeout(() => { if (bar.parentNode) bar.remove(); }, 6000);
          return;
        }
        if (State.currentTrack && State.currentTrack.id === track.id) {
          b.togglePlayPause?.();
          return;
        }
        State.queueIndex = idx;
        b.playFullTrack?.(track);
        b.renderQueueList?.();
      });
      return row;
    };

    const currentItem = State.queue[State.queueIndex];
    if (currentItem) {
      const label = document.createElement('div');
      label.className = 'queue-section-label';
      label.textContent = 'Now playing';
      container.appendChild(label);
      container.appendChild(buildRow(currentItem, State.queueIndex, true, -1, []));
    }

    const upcomingIndices = [];
    for (let i = 0; i < State.queue.length; i++) {
      if (i !== State.queueIndex) upcomingIndices.push(i);
    }
    const ordered = [
      ...upcomingIndices.filter(i => i > State.queueIndex),
      ...upcomingIndices.filter(i => i < State.queueIndex)
    ];

    if (ordered.length > 0) {
      const nextLabel = document.createElement('div');
      nextLabel.className = 'queue-section-label';
      nextLabel.textContent = `Next up (${ordered.length})`;
      container.appendChild(nextLabel);
      ordered.forEach((idx, pos) => {
        container.appendChild(buildRow(State.queue[idx], idx, false, pos, ordered));
      });
    }

    if (State.autoplayEnabled && State.currentTrack) {
      const ap = document.createElement('div');
      ap.className = 'queue-autoplay-banner';
      ap.innerHTML = `<span>Autoplay similar tracks is <strong>On</strong></span><button type="button" class="npv-link-btn" id="btn-queue-load-radio">+ Load Radio</button>`;
      container.appendChild(ap);
      ap.querySelector('#btn-queue-load-radio')?.addEventListener('click', () => b.startRadio?.(State.currentTrack));
    }
  }

  // ========================================================================
  // 5. LOCAL AUDIO FILES PLAYBACK (+ LOCAL FILES) WITH WEB AUDIO EQ
  // ========================================================================

  function parseLocalAudioFilename(filename) {
    const clean = String(filename || 'Local Audio').replace(/\.[a-z0-9]{2,5}$/i, '').trim();
    const parts = clean.split(/\s+[-–]\s+/);
    if (parts.length >= 2) {
      return { artist: parts[0].trim(), name: parts.slice(1).join(' - ').trim() };
    }
    return { artist: 'Local File', name: clean || 'Local Audio' };
  }

  function handleLocalFilesPicked(fileList) {
    const b = bridge();
    const State = b.State;
    if (!State || !fileList || fileList.length === 0) return;
    if (!Array.isArray(State.localTracks)) State.localTracks = [];

    const allowedExt = /\.(mp3|wav|m4a|ogg|flac)$/i;
    let added = 0;
    Array.from(fileList).forEach((file) => {
      if (!file) return;
      if (!allowedExt.test(file.name) && !(file.type || '').startsWith('audio/')) return;
      const meta = parseLocalAudioFilename(file.name);
      const objectUrl = URL.createObjectURL(file);
      const track = {
        id: `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: meta.name,
        artist: meta.artist,
        album: 'Local Files',
        duration: 180,
        durationFormatted: '0:00',
        artwork: FALLBACK_ART,
        previewUrl: objectUrl,
        localUrl: objectUrl,
        isLocalFile: true,
        type: 'track'
      };
      State.localTracks.push(track);
      added++;

      // Probe true duration from metadata
      try {
        const probe = new Audio();
        probe.preload = 'metadata';
        probe.src = objectUrl;
        probe.addEventListener('loadedmetadata', () => {
          if (probe.duration && isFinite(probe.duration)) {
            track.duration = Math.round(probe.duration);
            track.durationFormatted = fmtDur(track.duration);
            renderSidebarLocalTracks();
            const libEl = document.getElementById('local-files-library-section');
            if (libEl) renderLocalFilesIntoLibrary(libEl);
          }
        }, { once: true });
      } catch (_) {}
    });

    if (added > 0) {
      toast(`Added ${added} local audio file${added > 1 ? 's' : ''}`);
      renderSidebarLocalTracks();
      if (typeof window.initWebAudioEQ === 'function') window.initWebAudioEQ();
      const libSection = document.getElementById('local-files-library-section');
      if (libSection) {
        renderLocalFilesIntoLibrary(libSection);
      } else {
        b.showLibraryDetail?.(false);
      }
      if (State.localTracks.length > 0 && added === State.localTracks.length) {
        b.playAllSongs?.(State.localTracks, 0);
      }
    } else {
      toast('Select .mp3, .wav, .m4a, .ogg, or .flac audio files');
    }
  }

  function renderSidebarLocalTracks() {
    const b = bridge();
    const State = b.State;
    const scrollContainer = document.getElementById('sidebar-library-scroll');
    if (!scrollContainer || !State) return;

    let shelf = document.getElementById('sidebar-local-files-shelf');
    if (!State.localTracks || State.localTracks.length === 0) {
      if (shelf) shelf.remove();
      return;
    }
    if (!shelf) {
      shelf = document.createElement('div');
      shelf.id = 'sidebar-local-files-shelf';
      scrollContainer.insertBefore(shelf, scrollContainer.firstChild);
    }
    shelf.innerHTML = `<div style="font-size:0.75rem; font-weight:700; color:var(--spotify-green); text-transform:uppercase; letter-spacing:0.05em; padding:8px 8px 4px 8px;">Local Files (${State.localTracks.length})</div>`;
    State.localTracks.forEach((t, idx) => {
      const row = document.createElement('div');
      row.className = 'sidebar-library-item';
      row.innerHTML = `
        <div class="sidebar-library-thumb" style="display:flex; align-items:center; justify-content:center; background:#242424; color:var(--spotify-green); font-weight:800; font-size:0.7rem;">MP3</div>
        <div class="sidebar-library-info">
          <div class="sidebar-library-title">${esc(t.name)}</div>
          <div class="sidebar-library-artist">${esc(t.artist)} &bull; ${esc(t.durationFormatted)}</div>
        </div>
      `;
      row.addEventListener('click', () => {
        State.queue = [...State.localTracks];
        State.queueIndex = idx;
        b.renderQueueList?.();
        b.playFullTrack?.(t);
      });
      shelf.appendChild(row);
    });
  }

  function renderLocalFilesIntoLibrary(targetContainer) {
    const b = bridge();
    const State = b.State;
    if (!targetContainer || !State) return;
    const locals = State.localTracks || [];
    if (locals.length === 0) {
      targetContainer.innerHTML = '';
      return;
    }
    targetContainer.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; margin:24px 0 12px;">
        <h2 class="detail-section-title" style="margin:0;">Local Audio Files (${locals.length})</h2>
        <button type="button" class="play-all-pill-btn" id="btn-play-all-local-files">Play Local Files</button>
      </div>
      <table class="full-tracklist-table" style="margin-bottom:28px;">
        <thead>
          <tr>
            <th style="width:40px; text-align:center;">#</th>
            <th>Title</th>
            <th class="col-album">Source</th>
            <th style="width:80px; text-align:right;">Duration</th>
          </tr>
        </thead>
        <tbody id="local-files-tbody"></tbody>
      </table>
    `;
    targetContainer.querySelector('#btn-play-all-local-files')?.addEventListener('click', () => {
      b.playAllSongs?.(locals, 0);
    });
    const tbody = targetContainer.querySelector('#local-files-tbody');
    if (tbody) {
      locals.forEach((t, idx) => {
        const isCurrent = State.currentTrack && State.currentTrack.id === t.id;
        const row = document.createElement('tr');
        row.className = `full-table-row ${isCurrent ? 'active' : ''}`;
        row.innerHTML = `
          <td style="text-align:center; color:var(--spotify-subdued);">${idx + 1}</td>
          <td>
            <div style="display:flex; align-items:center; gap:12px;">
              <div style="width:40px; height:40px; border-radius:4px; background:#242424; color:var(--spotify-green); display:flex; align-items:center; justify-content:center; font-size:0.7rem; font-weight:800;">FILE</div>
              <div>
                <div class="table-song-title" style="font-weight:600; color:${isCurrent ? 'var(--spotify-green)' : '#fff'};">${esc(t.name)}<span class="local-file-badge">5-Band EQ</span></div>
                <div style="font-size:0.8rem; color:var(--spotify-subdued);">${esc(t.artist)}</div>
              </div>
            </div>
          </td>
          <td class="col-album" style="color:var(--spotify-subdued);">Device Audio</td>
          <td style="text-align:right; color:var(--spotify-subdued); font-variant-numeric:tabular-nums;">${esc(t.durationFormatted)}</td>
        `;
        row.addEventListener('click', () => {
          State.queue = [...locals];
          State.queueIndex = idx;
          b.renderQueueList?.();
          b.playFullTrack?.(t);
        });
        tbody.appendChild(row);
      });
    }
  }

  function enhanceLibraryDetail(container) {
    if (!container) return;
    const chatBtn = container.querySelector('#btn-lib-open-chat');
    if (chatBtn && !container.querySelector('#btn-lib-local-files')) {
      const localBtn = document.createElement('button');
      localBtn.type = 'button';
      localBtn.id = 'btn-lib-local-files';
      localBtn.className = 'chat-action-btn secondary';
      localBtn.style.cssText = 'background:rgba(30,215,96,0.16); border:1px solid rgba(30,215,96,0.4); color:#1ed760; padding:10px 18px; border-radius:500px; font-weight:700; font-size:0.85rem; cursor:pointer;';
      localBtn.textContent = '+ Local Files';
      localBtn.addEventListener('click', () => document.getElementById('local-audio-file-input')?.click());
      chatBtn.parentElement?.insertBefore(localBtn, chatBtn.nextSibling);
    }

    let localSec = container.querySelector('#local-files-library-section');
    if (!localSec) {
      localSec = document.createElement('div');
      localSec.id = 'local-files-library-section';
      container.appendChild(localSec);
    }
    renderLocalFilesIntoLibrary(localSec);
  }

  // ========================================================================
  // 6. PLAYLIST EDIT DETAILS, REORDER & EXPORT (JSON / M3U)
  // ========================================================================

  function openEditPlaylistModal(playlist) {
    if (!playlist) return;
    activeEditPlaylist = playlist;
    const overlay = document.getElementById('edit-playlist-modal-overlay');
    const titleInput = document.getElementById('input-edit-playlist-title');
    const descInput = document.getElementById('textarea-edit-playlist-desc');
    const artInput = document.getElementById('input-edit-playlist-artwork');
    const preview = document.getElementById('edit-playlist-cover-preview');

    if (titleInput) titleInput.value = playlist.title || '';
    if (descInput) descInput.value = playlist.description || '';
    if (artInput) artInput.value = playlist.artwork || '';
    if (preview) preview.src = safeUrl(playlist.artwork, FALLBACK_ART);

    if (overlay) {
      overlay.style.setProperty('display', 'flex', 'important');
      overlay.classList.add('active');
    }
    if (titleInput) titleInput.focus();
  }

  function closeEditPlaylistModal(e) {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const overlay = document.getElementById('edit-playlist-modal-overlay');
    if (overlay) {
      overlay.style.setProperty('display', 'none', 'important');
      overlay.classList.remove('active');
    }
    activeEditPlaylist = null;
  }

  window.openEditPlaylistModal = openEditPlaylistModal;
  window.closeEditPlaylistModal = closeEditPlaylistModal;

  async function submitEditPlaylistDetails() {
    const b = bridge();
    const State = b.State;
    if (!activeEditPlaylist || !State) return;
    const titleInput = document.getElementById('input-edit-playlist-title');
    const descInput = document.getElementById('textarea-edit-playlist-desc');
    const artInput = document.getElementById('input-edit-playlist-artwork');

    const title = (titleInput?.value || '').replace(/[<>]/g, '').trim().slice(0, 120);
    const description = (descInput?.value || '').replace(/[<>]/g, '').trim().slice(0, 300);
    const rawArt = (artInput?.value || '').trim();
    const artwork = (rawArt.startsWith('https://') || rawArt.startsWith('http://'))
      ? rawArt.replace(/[<>"']/g, '')
      : activeEditPlaylist.artwork;

    if (!title) {
      toast('Playlist name cannot be empty');
      return;
    }

    const plRef = State.userPlaylists.find(p => p.id === activeEditPlaylist.id) || activeEditPlaylist;
    plRef.title = title;
    plRef.description = description;
    if (artwork) plRef.artwork = artwork;
    b.saveUserPlaylistsLocal?.();
    b.renderSidebarPlaylists?.();

    const playlistToOpen = plRef;
    closeEditPlaylistModal();

    if (b.State && b.State.authToken) {
      try {
        await fetch('/api/user/playlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${b.State.authToken}` },
          body: JSON.stringify({
            action: 'updateMeta',
            playlistId: playlistToOpen.id,
            title,
            description,
            artwork
          })
        });
      } catch (_) {}
    }

    toast(`Updated "${title}"`);
    b.showPlaylistDetail?.(playlistToOpen, false);
  }

  function downloadTextFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportPlaylist(playlist, tracks, format) {
    const safeSlug = String(playlist.title || 'playlist').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'playlist';
    if (format === 'm3u') {
      const lines = ['#EXTM3U', `#PLAYLIST:${playlist.title || 'PMusic Playlist'}`];
      (tracks || []).forEach(t => {
        const dur = Math.round(Number(t.duration) || 200);
        lines.push(`#EXTINF:${dur},${t.artist || 'Artist'} - ${t.name || 'Track'}`);
        lines.push(t.youtubeId ? `https://www.youtube.com/watch?v=${t.youtubeId}` : (t.previewUrl || `${window.location.origin}/?track=${encodeURIComponent(t.id || '')}`));
      });
      downloadTextFile(`${safeSlug}.m3u`, lines.join('\n') + '\n', 'audio/x-mpegurl;charset=utf-8');
      toast(`Exported "${playlist.title}" as M3U`);
    } else {
      const payload = JSON.stringify({
        id: playlist.id,
        title: playlist.title,
        description: playlist.description || '',
        curator: playlist.curator || 'Spotify',
        exportedAt: new Date().toISOString(),
        tracks: tracks || []
      }, null, 2);
      downloadTextFile(`${safeSlug}.json`, payload, 'application/json;charset=utf-8');
      toast(`Exported "${playlist.title}" as JSON`);
    }
  }

  function enhancePlaylistDetail(ctx) {
    const b = bridge();
    const State = b.State;
    if (!ctx || !ctx.container || !ctx.playlist) return;
    const { container, playlist, tracks, isCustom, renderPlaylistRows, getFilter, getSort } = ctx;

    const delBtn = container.querySelector('#btn-playlist-delete');
    if (isCustom && delBtn && !container.querySelector('#btn-playlist-edit-details')) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.id = 'btn-playlist-edit-details';
      editBtn.className = 'playlist-action-pill';
      editBtn.textContent = 'Edit details';
      editBtn.addEventListener('click', () => openEditPlaylistModal(playlist));
      delBtn.parentElement?.insertBefore(editBtn, delBtn);
    }

    const toolsBar = container.querySelector('.playlist-tools-bar');
    if (toolsBar && !toolsBar.querySelector('#btn-playlist-export-json')) {
      const exportGroup = document.createElement('div');
      exportGroup.className = 'playlist-export-group';
      exportGroup.innerHTML = `
        <button type="button" class="playlist-action-pill" id="btn-playlist-export-json">Export JSON</button>
        <button type="button" class="playlist-action-pill" id="btn-playlist-export-m3u">Export M3U</button>
      `;
      toolsBar.appendChild(exportGroup);
      exportGroup.querySelector('#btn-playlist-export-json')?.addEventListener('click', () => exportPlaylist(playlist, tracks, 'json'));
      exportGroup.querySelector('#btn-playlist-export-m3u')?.addEventListener('click', () => exportPlaylist(playlist, tracks, 'm3u'));
    }

    if (!isCustom) return;

    const tbody = container.querySelector('#playlist-tracks-tbody');
    if (!tbody) return;

    const attachReorderControls = () => {
      if (getSort() !== 'custom' || getFilter().trim() !== '') return;
      const rows = tbody.querySelectorAll('tr.full-table-row');
      rows.forEach((row, idx) => {
        const lastCell = row.lastElementChild;
        if (!lastCell || lastCell.querySelector('.playlist-reorder-up')) return;

        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'playlist-reorder-btn playlist-reorder-up';
        upBtn.title = 'Move track up';
        upBtn.setAttribute('aria-label', 'Move track up');
        upBtn.innerHTML = '&#9650;';
        upBtn.disabled = idx === 0;

        const downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'playlist-reorder-btn playlist-reorder-down';
        downBtn.title = 'Move track down';
        downBtn.setAttribute('aria-label', 'Move track down');
        downBtn.innerHTML = '&#9660;';
        downBtn.disabled = idx === rows.length - 1;

        const moveTrack = async (fromIndex, toIndex) => {
          if (fromIndex < 0 || toIndex < 0 || fromIndex >= tracks.length || toIndex >= tracks.length) return;
          const [moved] = tracks.splice(fromIndex, 1);
          tracks.splice(toIndex, 0, moved);
          const plRef = State.userPlaylists.find(p => p.id === playlist.id);
          if (plRef) {
            plRef.tracks = [...tracks];
            b.saveUserPlaylistsLocal?.();
          }
          renderPlaylistRows();
          if (b.State && b.State.authToken) {
            try {
              await fetch('/api/user/playlists', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${b.State.authToken}` },
                body: JSON.stringify({ action: 'reorderTrack', playlistId: playlist.id, fromIndex, toIndex })
              });
            } catch (_) {}
          }
        };

        upBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          moveTrack(idx, idx - 1);
        });
        downBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          moveTrack(idx, idx + 1);
        });

        lastCell.insertBefore(downBtn, lastCell.firstChild);
        lastCell.insertBefore(upBtn, lastCell.firstChild);
      });
    };

    attachReorderControls();
    const obs = new MutationObserver(() => attachReorderControls());
    obs.observe(tbody, { childList: true });
  }

  // ========================================================================
  // 7. LYRICS CINEMA MODE & SYNC OFFSET + LISTENING PREFS & MINIPLAYER
  // ========================================================================

  function updateLyricsOffsetDisplay() {
    const b = bridge();
    const State = b.State;
    const el = document.getElementById('lyrics-offset-value');
    if (!el || !State) return;
    const val = Number(State.lyricsOffsetSec) || 0;
    el.textContent = `${val > 0 ? '+' : ''}${val.toFixed(1)}s`;
  }

  function syncListeningPreferenceUI() {
    const b = bridge();
    const State = b.State;
    if (!State) return;
    const normEl = document.getElementById('normalize-volume-toggle');
    const monoEl = document.getElementById('mono-audio-toggle');
    if (normEl) normEl.checked = !!State.normalizeVolume;
    if (monoEl) monoEl.checked = !!State.monoAudio;
  }

  function clearAllAppCaches() {
    const b = bridge();
    let removedKeys = 0;
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(k => {
        if (k.startsWith('yt_vid_')) {
          localStorage.removeItem(k);
          removedKeys++;
        }
      });
    } catch (_) {}

    let clearedSearches = 0;
    const sc = window.pmusicSearchCache || b.searchCache;
    if (sc && typeof sc.size === 'number') {
      clearedSearches = sc.size;
      sc.clear();
    }

    toast(`Cleared cache (${removedKeys} track IDs, ${clearedSearches} searches)`);
  }

  function onTrackUIUpdate(track) {
    if (!track) return;
    const mini = document.getElementById('floating-miniplayer');
    const b = bridge();
    const State = b.State || {};
    const art = safeUrl(track.artwork || track.image, FALLBACK_ART);

    const updateCard = (doc) => {
      const artEl = doc.getElementById('miniplayer-art');
      const titleEl = doc.getElementById('miniplayer-title');
      const artistEl = doc.getElementById('miniplayer-artist');
      const playBtn = doc.getElementById('btn-miniplayer-play');
      if (artEl) artEl.src = art;
      if (titleEl) titleEl.textContent = track.name || track.title || '';
      if (artistEl) artistEl.textContent = track.artist || '';
      if (playBtn) playBtn.innerHTML = State.isPlaying ? '&#10074;&#10074;' : '&#9654;';
    };

    if (mini && mini.style.display !== 'none') updateCard(document);
    if (docPipWindow && !docPipWindow.closed) {
      try { updateCard(docPipWindow.document); } catch (_) {}
    }
  }

  async function togglePopoutMiniplayer() {
    const b = bridge();
    const State = b.State || {};
    const track = State.currentTrack || (b.CURATED_TRACKS && b.CURATED_TRACKS[0]);
    const floating = document.getElementById('floating-miniplayer');

    if (docPipWindow && !docPipWindow.closed) {
      docPipWindow.close();
      docPipWindow = null;
      return;
    }

    if (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === 'function') {
      try {
        const pipWin = await window.documentPictureInPicture.requestWindow({ width: 340, height: 170 });
        docPipWindow = pipWin;
        pipWin.document.body.style.cssText = 'margin:0;background:#121212;color:#fff;font-family:sans-serif;display:flex;align-items:center;gap:12px;padding:16px;box-sizing:border-box;height:100vh;';
        const art = safeUrl(track?.artwork, FALLBACK_ART);
        pipWin.document.body.innerHTML = `
          <img id="miniplayer-art" src="${esc(art)}" style="width:68px;height:68px;border-radius:8px;object-fit:cover;flex-shrink:0;">
          <div style="flex:1;min-width:0;">
            <div id="miniplayer-title" style="font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(track?.name || '')}</div>
            <div id="miniplayer-artist" style="color:#b3b3b3;font-size:12px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(track?.artist || '')}</div>
            <div style="display:flex;gap:8px;margin-top:10px;">
              <button id="btn-miniplayer-prev" style="background:#282828;color:#fff;border:none;border-radius:50%;width:32px;height:32px;cursor:pointer;">&#9198;</button>
              <button id="btn-miniplayer-play" style="background:#1ed760;color:#000;border:none;border-radius:50%;width:34px;height:34px;font-weight:800;cursor:pointer;">${State.isPlaying ? '&#10074;&#10074;' : '&#9654;'}</button>
              <button id="btn-miniplayer-next" style="background:#282828;color:#fff;border:none;border-radius:50%;width:32px;height:32px;cursor:pointer;">&#9197;</button>
            </div>
          </div>
        `;
        pipWin.document.getElementById('btn-miniplayer-prev')?.addEventListener('click', () => b.playPrevTrack?.());
        pipWin.document.getElementById('btn-miniplayer-play')?.addEventListener('click', () => b.togglePlayPause?.());
        pipWin.document.getElementById('btn-miniplayer-next')?.addEventListener('click', () => b.playNextTrack?.());
        pipWin.addEventListener('pagehide', () => { docPipWindow = null; });
        return;
      } catch (_) {}
    }

    if (floating) {
      const willShow = floating.style.display === 'none' || !floating.style.display;
      floating.style.display = willShow ? 'flex' : 'none';
      if (willShow && track) onTrackUIUpdate(track);
      document.getElementById('btn-popout-miniplayer')?.classList.toggle('is-active', willShow);
    }
  }

  // ========================================================================
  // 8. INITIALIZATION & DOM EVENT BINDINGS
  // ========================================================================

  function bindEventsOnce() {
    const b = bridge();
    const State = b.State;
    if (!State) return;

    // What's New Header Bell
    const wnBtn = document.getElementById('btn-header-whats-new');
    if (wnBtn) {
      try {
        if (localStorage.getItem('pmusic_whats_new_seen') !== '1') {
          wnBtn.classList.add('has-unread');
        }
      } catch (_) {}
      wnBtn.addEventListener('click', openWhatsNewModal);
    }
    document.getElementById('btn-close-whats-new-modal')?.addEventListener('click', closeWhatsNewModal);
    document.getElementById('whats-new-modal-overlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'whats-new-modal-overlay') closeWhatsNewModal(e);
    });
    document.querySelectorAll('[data-wn-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-wn-filter]').forEach(p => p.classList.toggle('active', p === btn));
        activeWhatsNewFilter = btn.getAttribute('data-wn-filter') || 'all';
        renderWhatsNewList();
      });
    });

    // Home section links
    document.getElementById('btn-refresh-made-for-you')?.addEventListener('click', () => {
      renderMadeForYouSection(true);
      toast('Refreshed Made For You mixes');
    });
    document.getElementById('btn-open-history-queue')?.addEventListener('click', () => {
      State.queueTab = 'history';
      document.getElementById('queue-drawer')?.classList.add('open');
      renderQueueDrawer();
    });

    // Queue Drawer Tabs
    document.querySelectorAll('.queue-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        State.queueTab = btn.getAttribute('data-queue-tab') || 'queue';
        renderQueueDrawer();
      });
    });

    // Local Files Picker
    const fileInput = document.getElementById('local-audio-file-input');
    document.getElementById('btn-sidebar-local-files')?.addEventListener('click', () => fileInput?.click());
    if (fileInput) {
      fileInput.addEventListener('change', (e) => {
        handleLocalFilesPicked(e.target.files);
        e.target.value = '';
      });
    }

    // Edit Playlist Details Modal
    document.getElementById('btn-close-edit-playlist-modal')?.addEventListener('click', closeEditPlaylistModal);
    document.getElementById('btn-cancel-edit-playlist')?.addEventListener('click', closeEditPlaylistModal);
    document.getElementById('btn-submit-edit-playlist')?.addEventListener('click', submitEditPlaylistDetails);
    document.getElementById('edit-playlist-modal-overlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'edit-playlist-modal-overlay') closeEditPlaylistModal(e);
    });
    document.getElementById('input-edit-playlist-artwork')?.addEventListener('input', (e) => {
      const prev = document.getElementById('edit-playlist-cover-preview');
      if (prev) prev.src = safeUrl(e.target.value, FALLBACK_ART);
    });

    // Lyrics Cinema Mode & Sync Offset
    updateLyricsOffsetDisplay();
    document.getElementById('btn-lyrics-offset-minus')?.addEventListener('click', () => {
      State.lyricsOffsetSec = Math.max(-10, Number(((State.lyricsOffsetSec || 0) - 0.5).toFixed(1)));
      try { localStorage.setItem('pmusic_lyrics_offset', String(State.lyricsOffsetSec)); } catch (_) {}
      updateLyricsOffsetDisplay();
      State.activeLyricIndex = -1;
      toast(`Lyrics sync: ${State.lyricsOffsetSec > 0 ? '+' : ''}${State.lyricsOffsetSec.toFixed(1)}s`);
    });
    document.getElementById('btn-lyrics-offset-plus')?.addEventListener('click', () => {
      State.lyricsOffsetSec = Math.min(10, Number(((State.lyricsOffsetSec || 0) + 0.5).toFixed(1)));
      try { localStorage.setItem('pmusic_lyrics_offset', String(State.lyricsOffsetSec)); } catch (_) {}
      updateLyricsOffsetDisplay();
      State.activeLyricIndex = -1;
      toast(`Lyrics sync: ${State.lyricsOffsetSec > 0 ? '+' : ''}${State.lyricsOffsetSec.toFixed(1)}s`);
    });
    document.getElementById('btn-lyrics-cinema')?.addEventListener('click', (e) => {
      const overlay = document.getElementById('lyrics-modal-overlay');
      if (!overlay) return;
      const isCinema = overlay.classList.toggle('cinema-mode');
      e.currentTarget.classList.toggle('is-active', isCinema);
    });

    // Normalize Volume, Mono Audio, Clear Cache, Pop-out Miniplayer
    syncListeningPreferenceUI();
    document.getElementById('normalize-volume-toggle')?.addEventListener('change', (e) => {
      State.normalizeVolume = !!e.target.checked;
      try { localStorage.setItem('pmusic_normalize_volume', State.normalizeVolume ? '1' : '0'); } catch (_) {}
      window.initWebAudioEQ?.();
      window.applyAudioDSPSettings?.();
      schedulePreferenceSync();
      toast(State.normalizeVolume ? 'Normalize Volume: On' : 'Normalize Volume: Off');
    });
    document.getElementById('mono-audio-toggle')?.addEventListener('change', (e) => {
      State.monoAudio = !!e.target.checked;
      try { localStorage.setItem('pmusic_mono_audio', State.monoAudio ? '1' : '0'); } catch (_) {}
      window.initWebAudioEQ?.();
      window.applyAudioDSPSettings?.();
      schedulePreferenceSync();
      toast(State.monoAudio ? 'Mono Audio: On' : 'Mono Audio: Off');
    });
    document.getElementById('btn-clear-cache')?.addEventListener('click', clearAllAppCaches);

    document.getElementById('btn-popout-miniplayer')?.addEventListener('click', togglePopoutMiniplayer);
    document.getElementById('btn-yt-dock-popout')?.addEventListener('click', togglePopoutMiniplayer);
    document.getElementById('btn-eq-popout-miniplayer')?.addEventListener('click', togglePopoutMiniplayer);
    document.getElementById('btn-miniplayer-prev')?.addEventListener('click', () => b.playPrevTrack?.());
    document.getElementById('btn-miniplayer-play')?.addEventListener('click', () => b.togglePlayPause?.());
    document.getElementById('btn-miniplayer-next')?.addEventListener('click', () => b.playNextTrack?.());
    document.getElementById('btn-close-floating-miniplayer')?.addEventListener('click', () => {
      const floating = document.getElementById('floating-miniplayer');
      if (floating) floating.style.display = 'none';
      document.getElementById('btn-popout-miniplayer')?.classList.remove('is-active');
    });
  }

  function onRenderHome() {
    renderMadeForYouSection(false);
    renderRecentlyPlayedShelf();
  }

  function init() {
    if (initialized) return;
    if (!window.__PMUSIC_APP__) return;
    initialized = true;
    document.addEventListener('error', (e) => {
      if (e.target && e.target.tagName === 'IMG' && !e.target.dataset.fbApplied) {
        e.target.dataset.fbApplied = '1';
        e.target.src = FALLBACK_ART;
      }
    }, true);
    bindEventsOnce();
    onRenderHome();
    renderQueueDrawer();
    syncPreferencesFromServer();
  }

  window.SpotifyParity = {
    init,
    onRenderHome,
    getRadioDials,
    renderQueueDrawer,
    persistQueue,
    recordRecentlyPlayed,
    showRichArtistDetail,
    enhancePlaylistDetail,
    enhanceLibraryDetail,
    syncPreferencesFromServer,
    syncPreferencesToServer,
    onTrackUIUpdate,
    openWhatsNewModal,
    closeWhatsNewModal,
    openEditPlaylistModal,
    closeEditPlaylistModal,
    clearAllAppCaches,
    togglePopoutMiniplayer
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
