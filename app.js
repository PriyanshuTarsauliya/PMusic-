/**
 * SPOTIFY FULL-SONG PLAYBACK & SEARCH RUNTIME
 * Integrates:
 * 1. Hybrid Search (Live Apple Music/iTunes metadata + Curated hits)
 * 2. Full-Length Audio/Video Engine via YouTube IFrame API & Local Resolver
 * 3. Continuous Queue Autoplay ("listen to all songs")
 * 4. UBI Telemetry & REA Evidence Tracking
 */

// ==========================================================================
// 1. CURATED CATALOG & BROWSE CATEGORIES
// ==========================================================================

const BROWSE_CATEGORIES = [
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

const SILENT_AUDIO_URI = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const CURATED_TRACKS = [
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
    youtubeId: 'ApXoWvfEYVU',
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
    album: 'Divinely Uninspired To A Hellish Extent',
    albumYear: '2018',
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

const CURATED_ARTISTS = [
  { id: 'artist-weeknd', name: 'The Weeknd', genre: 'R&B / Pop', followers: '115M followers', image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80' },
  { id: 'artist-taylor', name: 'Taylor Swift', genre: 'Pop', followers: '108M followers', image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80' },
  { id: 'artist-queen', name: 'Queen', genre: 'Classic Rock', followers: '52M followers', image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&auto=format&fit=crop&q=80' },
  { id: 'artist-daft', name: 'Daft Punk', genre: 'Electronic', followers: '34M followers', image: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=300&auto=format&fit=crop&q=80' },
  { id: 'artist-billie', name: 'Billie Eilish', genre: 'Alternative Pop', followers: '96M followers', image: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=300&auto=format&fit=crop&q=80' }
];

const CURATED_ALBUMS = [
  { id: 'album-after-hours', title: 'After Hours', artist: 'The Weeknd', year: '2020', artwork: 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=300&auto=format&fit=crop&q=80' },
  { id: 'album-lover', title: 'Lover', artist: 'Taylor Swift', year: '2019', artwork: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=300&auto=format&fit=crop&q=80' },
  { id: 'album-ram', title: 'Random Access Memories', artist: 'Daft Punk', year: '2013', artwork: 'https://images.unsplash.com/photo-1516873240891-4bf014598ab4?w=300&auto=format&fit=crop&q=80' },
  { id: 'album-hit-hard', title: 'HIT ME HARD AND SOFT', artist: 'Billie Eilish', year: '2024', artwork: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=300&auto=format&fit=crop&q=80' }
];

const CURATED_PLAYLISTS = [
  {
    id: 'playlist-today-top-hits',
    title: "Today's Top Hits",
    curator: 'By Spotify • 34M saves',
    description: 'The hottest global tracks right now.',
    artwork: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=400&auto=format&fit=crop&q=80',
    trackIds: ['track-1', 'track-3', 'track-6', 'track-9', 'track-10']
  },
  {
    id: 'playlist-mega-hit-mix',
    title: 'Mega Hit Mix',
    curator: 'By Spotify • 12M saves',
    description: 'A mega mix of 75 favorites to keep your energy high.',
    artwork: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80',
    trackIds: ['track-2', 'track-5', 'track-8', 'track-11', 'track-12', 'track-15']
  },
  {
    id: 'playlist-chill-hits',
    title: 'Chill Hits',
    curator: 'By Spotify • 8.5M saves',
    description: 'Kick back to the best soothing pop and acoustic vibes.',
    artwork: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?w=400&auto=format&fit=crop&q=80',
    trackIds: ['track-6', 'track-13', 'track-14', 'track-9', 'track-3']
  },
  {
    id: 'playlist-rock-classics',
    title: 'Rock Classics',
    curator: 'By Spotify • 11M saves',
    description: 'Rock legends & epic anthems that define generations.',
    artwork: 'https://images.unsplash.com/photo-1498038432885-c6f3f1b912ee?w=400&auto=format&fit=crop&q=80',
    trackIds: ['track-4', 'track-7', 'track-16', 'track-15', 'track-12']
  },
  {
    id: 'playlist-pop-rising',
    title: 'Pop Rising',
    curator: 'By Spotify • 4.2M saves',
    description: 'The hits of tomorrow are here today.',
    artwork: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80',
    trackIds: ['track-3', 'track-6', 'track-10', 'track-11', 'track-13']
  },
  {
    id: 'playlist-all-out-2010s',
    title: 'All Out 2010s',
    curator: 'By Spotify • 14M saves',
    description: 'The biggest and most unforgettable songs of the 2010s.',
    artwork: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=400&auto=format&fit=crop&q=80',
    trackIds: ['track-1', 'track-2', 'track-5', 'track-8', 'track-15', 'track-16']
  },
  {
    id: 'playlist-rap-caviar',
    title: 'RapCaviar',
    curator: 'By Spotify • 15M saves',
    description: 'Music at the center of hip-hop culture.',
    artwork: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=400&auto=format&fit=crop&q=80',
    trackIds: ['track-7', 'track-2', 'track-1', 'track-10']
  },
  {
    id: 'playlist-global-butter',
    title: 'Hot Hits Global',
    curator: 'By Spotify • 9.8M saves',
    description: 'Catch every trending chart-topper from Spotify Global 50.',
    artwork: 'https://images.unsplash.com/photo-1465847899084-d164df4dedc6?w=400&auto=format&fit=crop&q=80',
    trackIds: ['track-1', 'track-2', 'track-3', 'track-4', 'track-5', 'track-6', 'track-7', 'track-8']
  }
];

// ==========================================================================
// 2. RUNTIME STATE & UBI TELEMETRY
// ==========================================================================

const LIBRARY_STORAGE_KEY = 'pmusic_user_library_v1';
const LIKED_STORAGE_KEY = 'pmusic_liked_tracks_v1';
const AUTH_TOKEN_KEY = 'pmusic_auth_token_v1';
const AUTH_USER_KEY = 'pmusic_auth_user_v1';

function loadStoredAuth() {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY) || sessionStorage.getItem(AUTH_TOKEN_KEY);
    const userRaw = localStorage.getItem(AUTH_USER_KEY) || sessionStorage.getItem(AUTH_USER_KEY);
    const user = userRaw ? JSON.parse(userRaw) : null;
    return { token: token || null, user: user || null };
  } catch (e) {
    return { token: null, user: null };
  }
}

const initialAuth = loadStoredAuth();

function loadLikedTrackIds() {
  try {
    const raw = localStorage.getItem(LIKED_STORAGE_KEY);
    return raw ? JSON.parse(raw) : ['track-1'];
  } catch (e) {
    return ['track-1'];
  }
}

function saveLikedTrackIds() {
  try {
    localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify([...State.likedTracks]));
  } catch (e) {}
}

function loadUserLibrary() {
  try {
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(t => ({
          ...t,
          name: stripMarkdownAndUrls(t.name || t.title || ''),
          artist: stripMarkdownAndUrls(t.artist || 'Various Artists')
        }));
      }
    }
  } catch (e) {
    console.warn('Error loading localStorage library:', e);
  }
  return [CURATED_TRACKS[0], CURATED_TRACKS[1], CURATED_TRACKS[2]];
}

function loadSavedBool(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    if (v === '1' || v === 'true') return true;
    if (v === '0' || v === 'false') return false;
  } catch (_) {}
  return fallback;
}

function loadFollowingArtists() {
  try {
    const raw = localStorage.getItem('pmusic_following_artists');
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch (_) {
    return new Set();
  }
}

function persistFollowingArtists() {
  try {
    localStorage.setItem('pmusic_following_artists', JSON.stringify([...State.followingArtists]));
  } catch (_) {}
}

function loadSavedQueueState() {
  try {
    const raw = localStorage.getItem('pmusic_queue_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.queue) && parsed.queue.length > 0) {
        const clean = parsed.queue.filter(t => t && !t.isLocalFile);
        if (clean.length > 0) {
          const idx = Math.max(0, Math.min(clean.length - 1, Number(parsed.queueIndex) || 0));
          return { queue: clean, queueIndex: idx };
        }
      }
    }
  } catch (_) {}
  return { queue: [...CURATED_TRACKS], queueIndex: 0 };
}

function loadRecentlyPlayed() {
  try {
    const raw = localStorage.getItem('pmusic_recently_played_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 30);
    }
  } catch (_) {}
  return [...CURATED_TRACKS.slice(0, 4)];
}

const initialQueueState = loadSavedQueueState();

const State = {
  query: '',
  activeCategory: 'all',
  useLiveSearch: true,
  serpId: generateId('serp'),
  requestId: generateId('req'),
  currentTrack: initialQueueState.queue[initialQueueState.queueIndex] || CURATED_TRACKS[0],
  isPlaying: false,
  activeEngine: 'none', // 'none' | 'youtube' | 'audio'
  playbackMode: 'full', // 'full' (YouTube streaming) or 'preview'
  likedTracks: new Set(loadLikedTrackIds()),
  libraryTracks: loadUserLibrary(),
  localTracks: [],
  recentlyPlayed: loadRecentlyPlayed(),
  recentSearches: loadRecentSearches(),
  queue: initialQueueState.queue,
  queueIndex: initialQueueState.queueIndex,
  queueTab: 'queue',
  isShuffle: false,
  shuffleMode: 'off', // 'off' | 'shuffle' | 'smart'
  isRepeat: false,
  repeatMode: 'off', // 'off' | 'all' | 'one'
  autoplayEnabled: loadSavedBool('pmusic_autoplay', true),
  fastStartEnabled: loadSavedBool('pmusic_fast_start', true),
  normalizeVolume: loadSavedBool('pmusic_normalize_volume', false),
  monoAudio: loadSavedBool('pmusic_mono_audio', false),
  lyricsOffsetSec: (() => {
    try { return Number(localStorage.getItem('pmusic_lyrics_offset') || '0') || 0; } catch (_) { return 0; }
  })(),
  isLyricsOpen: false,
  currentLyrics: null,
  activeLyricIndex: -1,
  syncedLyricList: [],
  followingArtists: loadFollowingArtists(),
  authToken: initialAuth.token,
  currentUser: initialAuth.user,
  userPlaylists: [],
  activePlaylistContext: null,
  sleepTimer: null,
  sleepTimerEndsAt: null,
  crossfadeSec: (() => {
    try { return Math.max(0, Math.min(12, Number(localStorage.getItem('pmusic_crossfade_sec') || '0') || 0)); } catch (_) { return 0; }
  })(),
  contextMenuTrack: null,
  currentSearchResults: {
    topResult: null,
    tracks: [],
    artists: [],
    albums: [],
    playlists: []
  },
  overviewShowAllSongs: false,
  currentPlayingContext: null,
  userExplicitlyPaused: false,
  isLockedBackground: false,
  handoffFromYoutube: false,
  audioSessionPrimed: false
};

function generateId(prefix) {
  return `${prefix}_${Math.random().toString(36).substring(2, 9)}`;
}

function loadRecentSearches() {
  try {
    const raw = localStorage.getItem('spotify_recent_searches');
    if (!raw) return [CURATED_TRACKS[0], CURATED_ARTISTS[0]];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [CURATED_TRACKS[0], CURATED_ARTISTS[0]];
    return parsed.filter(item => item && !item.isLocalFile && !String(item.artwork || item.image || '').startsWith('blob:'));
  } catch (e) {
    return [CURATED_TRACKS[0], CURATED_ARTISTS[0]];
  }
}

function saveRecentSearches() {
  try {
    const clean = (State.recentSearches || [])
      .filter(item => item && !item.isLocalFile && !String(item.artwork || item.image || '').startsWith('blob:'))
      .slice(0, 10);
    localStorage.setItem('spotify_recent_searches', JSON.stringify(clean));
  } catch (e) {}
}

// ==========================================================================
// PERMANENT USER LIBRARY & CHAT IMPORTER LOGIC
// ==========================================================================

// Floating notification toast banner for feedback
function showBannerToast(msg, duration = 3500) {
  let toast = document.getElementById('pmusic-toast-banner');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'pmusic-toast-banner';
    toast.style.cssText = `
      position: fixed;
      bottom: calc(var(--player-height, 86px) + var(--mobile-nav-height, 54px) + 18px);
      left: 50%;
      transform: translateX(-50%) translateY(20px);
      background: #1ed760;
      color: #000;
      font-weight: 700;
      font-size: 0.85rem;
      padding: 10px 22px;
      border-radius: 500px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.7);
      z-index: 10050;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.25s ease, transform 0.25s ease;
      display: flex;
      align-items: center;
      gap: 8px;
      max-width: calc(100vw - 24px);
    `;
    document.body.appendChild(toast);
  }
  toast.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg><span>${msg}</span>`;
  toast.style.opacity = '1';
  toast.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(20px)';
  }, duration);
}

// Sync library with permanent server database
async function syncServerLibrary() {
  try {
    if (State.authToken) {
      const res = await fetch('/api/user/library', {
        headers: {
          'Authorization': `Bearer ${State.authToken}`
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.tracks)) {
          const remoteKeys = new Set(data.tracks.map(t => `${t.name}-${t.artist}`.toLowerCase()));
          let needsRemoteUpdate = false;
          (State.libraryTracks || []).forEach(t => {
            const key = `${t.name}-${t.artist}`.toLowerCase();
            if (!remoteKeys.has(key)) {
              data.tracks.push(t);
              remoteKeys.add(key);
              needsRemoteUpdate = true;
            }
          });

          State.libraryTracks = data.tracks;
          State.libraryTracks.forEach(t => State.likedTracks.add(t.id));
          saveLikedTrackIds();
          saveUserLibrary(State.libraryTracks, needsRemoteUpdate);
          renderSidebarLibrary();
          return;
        }
      } else if (res.status === 401) {
        handleLogout(false);
      }
    }

    // Guest fallback sync
    const res = await fetch('/api/library');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.tracks) && data.tracks.length > 0) {
        const existingKeys = new Set(State.libraryTracks.map(t => `${t.name}-${t.artist}`.toLowerCase()));
        let added = false;
        data.tracks.forEach(t => {
          const key = `${t.name}-${t.artist}`.toLowerCase();
          if (!existingKeys.has(key)) {
            State.libraryTracks.push(t);
            existingKeys.add(key);
            added = true;
          }
        });
        if (added) {
          saveUserLibrary(State.libraryTracks, false);
          renderSidebarLibrary();
        }
      }
    }
  } catch (e) {
    // LocalStorage keeps working seamlessly
  }
}

// Save library locally & synchronize to database
function saveUserLibrary(tracks, syncServer = true) {
  try {
    localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(tracks));
  } catch (e) {
    console.error('Error saving library to localStorage:', e);
  }

  if (syncServer) {
    try {
      if (State.authToken) {
        fetch('/api/user/library', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${State.authToken}`
          },
          body: JSON.stringify({ tracks })
        }).catch(() => {});
      } else {
        fetch('/api/library', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tracks })
        }).catch(() => {});
      }
    } catch (e) {}
  }

  renderSidebarLibrary();
}

// Update authentication UI elements throughout header and sidebar
function updateAuthUI() {
  const headerLoginBtn = document.getElementById('btn-header-login');
  const headerGuestProfileBtn = document.getElementById('btn-header-profile-guest');
  const userProfileWrapper = document.getElementById('user-profile-wrapper');
  const userAvatarInitial = document.getElementById('user-avatar-initial');
  const userDropdownUsername = document.getElementById('user-dropdown-username');
  const sidebarUserCard = document.getElementById('sidebar-user-card');
  const sidebarUserAvatar = document.getElementById('sidebar-user-avatar');
  const sidebarUserName = document.getElementById('sidebar-user-name');
  const sidebarUserStatus = document.getElementById('sidebar-user-status');
  const btnSidebarAuth = document.getElementById('btn-sidebar-auth');

  if (State.currentUser && State.authToken) {
    const username = State.currentUser.username || 'User';
    const displayName = State.currentUser.displayName || username;
    const initial = (displayName[0] || username[0] || 'U').toUpperCase();

    if (headerLoginBtn) headerLoginBtn.style.display = 'none';
    if (headerGuestProfileBtn) headerGuestProfileBtn.style.display = 'none';
    if (userProfileWrapper) userProfileWrapper.style.display = 'block';
    if (userAvatarInitial) userAvatarInitial.textContent = initial;
    if (userDropdownUsername) userDropdownUsername.textContent = displayName;

    if (sidebarUserCard) sidebarUserCard.classList.add('logged-in');
    if (sidebarUserAvatar) sidebarUserAvatar.textContent = initial;
    if (sidebarUserName) sidebarUserName.textContent = displayName;
    if (sidebarUserStatus) sidebarUserStatus.textContent = '● Synced in Cloud Database';
    if (btnSidebarAuth) btnSidebarAuth.textContent = 'Profile';
  } else {
    if (headerLoginBtn) headerLoginBtn.style.display = 'block';
    if (headerGuestProfileBtn) headerGuestProfileBtn.style.display = 'flex';
    if (userProfileWrapper) userProfileWrapper.style.display = 'none';
    const popover = document.getElementById('user-dropdown-popover');
    if (popover) popover.style.display = 'none';

    if (sidebarUserCard) sidebarUserCard.classList.remove('logged-in');
    if (sidebarUserAvatar) {
      sidebarUserAvatar.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>';
    }
    if (sidebarUserName) sidebarUserName.textContent = 'Guest Mode';
    if (sidebarUserStatus) sidebarUserStatus.textContent = 'Log in to save songs anywhere';
    if (btnSidebarAuth) btnSidebarAuth.textContent = 'Log In';
  }
  if (typeof renderHomeGreetingAndQuickGrid === 'function') {
    renderHomeGreetingAndQuickGrid();
  }
  if (typeof updateDevicesPopover === 'function') {
    updateDevicesPopover();
  }
}

function openProfileModal() {
  const overlay = document.getElementById('profile-modal-overlay');
  const user = State.currentUser;
  if (!user || !State.authToken) {
    openAuthModal('login');
    return;
  }
  const username = user.username || 'User';
  const displayName = user.displayName || username;
  const initial = (displayName[0] || username[0] || 'U').toUpperCase();

  const nameEl = document.getElementById('profile-modal-name');
  const handleEl = document.getElementById('profile-modal-handle');
  const initialEl = document.getElementById('profile-modal-initial-lg');
  const inputEl = document.getElementById('profile-edit-displayname');
  const likedCountEl = document.getElementById('profile-modal-liked-count');
  const plCountEl = document.getElementById('profile-modal-playlists-count');

  if (nameEl) nameEl.textContent = displayName;
  if (handleEl) handleEl.textContent = '@' + username;
  if (initialEl) initialEl.textContent = initial;
  if (inputEl) inputEl.value = displayName;
  if (likedCountEl) likedCountEl.textContent = String(State.likedTracks ? State.likedTracks.size : (State.libraryTracks ? State.libraryTracks.length : 0));
  if (plCountEl) plCountEl.textContent = String(State.userPlaylists ? State.userPlaylists.length : 0);

  // Fetch updated stats from backend
  if (State.authToken) {
    fetch('/api/user/profile', {
      headers: { 'Authorization': 'Bearer ' + State.authToken }
    })
    .then(r => r.json())
    .then(data => {
      if (data && data.profile) {
        if (likedCountEl && typeof data.profile.likedSongsCount === 'number') {
          likedCountEl.textContent = String(data.profile.likedSongsCount);
        }
        if (plCountEl && typeof data.profile.playlistsCount === 'number') {
          plCountEl.textContent = String(data.profile.playlistsCount);
        }
        if (data.profile.displayName) {
          State.currentUser.displayName = data.profile.displayName;
          if (nameEl) nameEl.textContent = data.profile.displayName;
          if (inputEl) inputEl.value = data.profile.displayName;
          updateAuthUI();
        }
      }
    })
    .catch(() => {});
  }

  if (overlay) overlay.style.display = 'flex';
}

function closeProfileModal(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  const overlay = document.getElementById('profile-modal-overlay');
  if (overlay) {
    overlay.style.setProperty('display', 'none', 'important');
    overlay.classList.remove('active');
  }
}

window.openProfileModal = openProfileModal;
window.closeProfileModal = closeProfileModal;

async function handleSaveProfileName() {
  const input = document.getElementById('profile-edit-displayname');
  const newName = (input ? input.value : '').trim();
  if (!newName) {
    showBannerToast('Please enter a valid display name');
    return;
  }
  if (!State.authToken) {
    showBannerToast('Authentication required');
    return;
  }

  showBannerToast('Saving profile to database...');
  try {
    const res = await fetch('/api/user/profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + State.authToken
      },
      body: JSON.stringify({ displayName: newName })
    });
    const json = await res.json();
    if (json.success && json.profile) {
      State.currentUser.displayName = json.profile.displayName;
      updateAuthUI();
      const nameEl = document.getElementById('profile-modal-name');
      if (nameEl) nameEl.textContent = json.profile.displayName;
      showBannerToast('Profile updated successfully!');
      closeProfileModal();
    } else {
      showBannerToast(json.error || 'Failed to update profile');
    }
  } catch (err) {
    showBannerToast('Network error while updating profile');
  }
}

let currentAuthMode = 'login'; // 'login' or 'register'

function openAuthModal(mode = 'login') {
  currentAuthMode = mode;
  const overlay = document.getElementById('auth-modal-overlay');
  const alertEl = document.getElementById('auth-alert');
  const loginTab = document.getElementById('auth-tab-login');
  const registerTab = document.getElementById('auth-tab-register');
  const confirmGroup = document.getElementById('auth-confirm-group');
  const title = document.getElementById('auth-modal-title');
  const subtitle = document.getElementById('auth-modal-subtitle');
  const submitLabel = document.getElementById('auth-submit-label');
  const userInput = document.getElementById('auth-username-input');

  if (alertEl) {
    alertEl.style.setProperty('display', 'none', 'important');
    alertEl.textContent = '';
  }

  if (mode === 'register') {
    if (loginTab) loginTab.classList.remove('active');
    if (registerTab) registerTab.classList.add('active');
    if (confirmGroup) {
      confirmGroup.style.setProperty('display', 'flex', 'important');
      confirmGroup.classList.remove('hidden');
    }
    if (title) title.textContent = 'Create a Free Account';
    if (subtitle) subtitle.textContent = 'Choose any username & password to permanently save all your songs in the database.';
    if (submitLabel) submitLabel.textContent = 'Create Account & Sync';
  } else {
    if (loginTab) loginTab.classList.add('active');
    if (registerTab) registerTab.classList.remove('active');
    if (confirmGroup) {
      confirmGroup.style.setProperty('display', 'none', 'important');
      confirmGroup.classList.add('hidden');
    }
    if (title) title.textContent = 'Log in to save songs anywhere';
    if (subtitle) subtitle.textContent = 'Log in with any username & password to access your songs on any phone, browser, or laptop.';
    if (submitLabel) submitLabel.textContent = 'Log In';
    const confirmInput = document.getElementById('auth-password-confirm');
    if (confirmInput) confirmInput.value = '';
  }

  if (overlay) {
    overlay.style.setProperty('display', 'flex', 'important');
    overlay.classList.add('active');
  }
  if (userInput) {
    setTimeout(() => userInput.focus(), 80);
  }
}

function closeAuthModal(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  const overlay = document.getElementById('auth-modal-overlay');
  if (overlay) {
    overlay.style.setProperty('display', 'none', 'important');
    overlay.classList.remove('active');
  }
  const alertEl = document.getElementById('auth-alert');
  if (alertEl) {
    alertEl.style.setProperty('display', 'none', 'important');
    alertEl.textContent = '';
  }
}

window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;

// ==========================================================================
// HYPERSCALE SECURITY: 3-STEP HANDSHAKE & STREAM LEASE ENGINE
// ==========================================================================

function getClientDeviceMetadata() {
  let deviceId = localStorage.getItem('pmusic_device_id');
  if (!deviceId) {
    deviceId = `dev_${Math.random().toString(36).substring(2, 10)}_${Date.now()}`;
    localStorage.setItem('pmusic_device_id', deviceId);
  }
  return {
    deviceId,
    deviceName: navigator.userAgent.includes('Mobile') ? 'Mobile Web Player' : 'Web Player',
    platform: navigator.platform || 'Web',
    canvasHash: (function() {
      try {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        ctx.textBaseline = 'top';
        ctx.font = "14px 'Arial'";
        ctx.fillText("SpotifySecurity", 2, 2);
        return canvas.toDataURL().slice(-16);
      } catch (e) { return 'c_hash_fallback'; }
    })(),
    webdriver: !!navigator.webdriver
  };
}

async function solveClientPoW(nonce, prefix) {
  const enc = new TextEncoder();
  let solution = 0;
  while (solution < 100000) {
    const candidate = `${nonce}:${solution}`;
    const buf = await crypto.subtle.digest('SHA-256', enc.encode(candidate));
    const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    if (hex.startsWith(prefix)) {
      return { solution: String(solution), hash: hex };
    }
    solution++;
  }
  return { solution: '0', hash: '' };
}

let streamLeaseInterval = null;
let latestSecurityTelemetry = {
  powLatencyMs: null,
  riskScore: null
};

function startStreamLeaseHeartbeat() {
  if (streamLeaseInterval) clearInterval(streamLeaseInterval);
  if (!State.authToken) return;

  const deviceMeta = getClientDeviceMetadata();

  const pingLease = async () => {
    if (!State.isPlaying || !State.authToken) {
      clearInterval(streamLeaseInterval);
      streamLeaseInterval = null;
      return;
    }

    try {
      const res = await fetch('/api/v1/stream/lease', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${State.authToken}`
        },
        body: JSON.stringify({
          deviceId: deviceMeta.deviceId,
          deviceName: deviceMeta.deviceName
        })
      });

      if (res.status === 409) {
        const data = await res.json();
        if (State.isPlaying) {
          togglePlayPause();
          showBannerToast(data.message || `Audio paused. You are listening on ${data.playingOn || 'another device'}.`, 6000);
        }
        clearInterval(streamLeaseInterval);
        streamLeaseInterval = null;
      }
    } catch (_) {}
  };

  pingLease();
  streamLeaseInterval = setInterval(pingLease, 10000);
}

function stopStreamLeaseHeartbeat() {
  if (streamLeaseInterval) {
    clearInterval(streamLeaseInterval);
    streamLeaseInterval = null;
  }
}

let isAuthSubmitting = false;

async function handleAuthSubmit(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  if (isAuthSubmitting) return;

  const userInput = document.getElementById('auth-username-input');
  const pwdInput = document.getElementById('auth-password-input');
  const confirmInput = document.getElementById('auth-password-confirm');
  const alertEl = document.getElementById('auth-alert');
  const submitBtn = document.getElementById('btn-auth-submit');
  const spinner = document.getElementById('auth-submit-spinner');

  const username = (userInput ? userInput.value : '').trim();
  const password = (pwdInput ? pwdInput.value : '').trim();
  const confirmPwd = (confirmInput ? confirmInput.value : '').trim();

  function showError(msg) {
    if (alertEl) {
      alertEl.className = 'auth-alert error';
      alertEl.textContent = msg;
      alertEl.style.setProperty('display', 'block', 'important');
    }
  }

  if (!username) {
    showError('Please enter an email or username.');
    return;
  }
  if (!password) {
    showError('Please enter a password.');
    return;
  }

  if (currentAuthMode === 'register') {
    if (password.length < 4) {
      showError('Password must be at least 4 characters long.');
      return;
    }
    if (!confirmPwd) {
      showError('Please confirm your password.');
      return;
    }
    if (password !== confirmPwd) {
      showError('Passwords do not match. Please re-enter.');
      return;
    }
  }

  isAuthSubmitting = true;
  if (submitBtn) submitBtn.disabled = true;
  if (spinner) spinner.style.display = 'inline-block';

  try {
    let res;
    let data;

    if (currentAuthMode === 'login') {
      // Step 1: Request Security Challenge (Proof-of-Work Handshake)
      let challengePayload = null;
      let powSolution = null;
      let powDurationMs = 0;

      try {
        const chRes = await fetch('/api/v1/auth/challenge', { method: 'POST' });
        if (chRes.ok) {
          const chData = await chRes.json();
          if (chData.success && chData.challenge) {
            challengePayload = chData.challenge;
            // Step 2: Solve Proof-of-Work puzzle on client
            const t0 = performance.now();
            const powRes = await solveClientPoW(challengePayload.nonce, challengePayload.prefix);
            powSolution = powRes.solution;
            powDurationMs = Math.round(performance.now() - t0);
          }
        }
      } catch (e) {
        console.warn('V1 challenge pre-flight skipped or offline:', e);
      }

      // Step 3: Submit Solution, Credentials & Device Signals
      const deviceMeta = getClientDeviceMetadata();
      const loginPayload = {
        email: username,
        password,
        challenge: challengePayload || undefined,
        powSolution: powSolution || undefined,
        powDurationMs,
        deviceInfo: deviceMeta
      };

      res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginPayload)
      });

      data = await res.json();

      // Fallback to legacy endpoint if v1 returned non-auth server failure
      if (!res.ok && res.status !== 401 && res.status !== 403 && res.status !== 429) {
        res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        data = await res.json();
      }
    } else {
      res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password,
          initialLibrary: State.libraryTracks
        })
      });
      data = await res.json();
    }

    if (!res.ok) {
      if (res.status === 429) {
        let retrySeconds = parseInt(res.headers.get('Retry-After') || '15', 10);
        if (isNaN(retrySeconds) || retrySeconds <= 0) retrySeconds = 15;
        showError(`Too many attempts. Unlocking in ${retrySeconds}s...`);

        if (submitBtn) submitBtn.disabled = true;
        let countdown = retrySeconds;
        const timer = setInterval(() => {
          countdown--;
          if (countdown <= 0) {
            clearInterval(timer);
            if (alertEl) alertEl.style.display = 'none';
            if (submitBtn) submitBtn.disabled = false;
          } else {
            showError(`Too many attempts. Unlocking in ${countdown}s...`);
          }
        }, 1000);
        return;
      }
      if (data && data.code === 'USER_NOT_FOUND') {
        if (alertEl) {
          alertEl.className = 'auth-alert error';
          alertEl.innerHTML = `No account found with this ${username.includes('@') ? 'email' : 'username'}.<br><button type="button" id="btn-quick-switch-register" style="margin-top:8px; background:#1db954; color:#000; border:none; padding:6px 14px; border-radius:20px; font-weight:700; cursor:pointer; font-size:13px;">Create Free Account Now</button>`;
          alertEl.style.setProperty('display', 'block', 'important');
          const quickBtn = document.getElementById('btn-quick-switch-register');
          if (quickBtn) {
            quickBtn.onclick = () => {
              openAuthModal('register');
              const uInp = document.getElementById('auth-username-input');
              const pInp = document.getElementById('auth-password-input');
              const cInp = document.getElementById('auth-password-confirm');
              if (uInp) uInp.value = username;
              if (pInp) pInp.value = password;
              if (cInp) {
                cInp.value = password;
                cInp.focus();
              }
              const alertBox = document.getElementById('auth-alert');
              if (alertBox) {
                alertBox.className = 'auth-alert';
                alertBox.textContent = 'Account ready to create! Click "Create Account & Sync" below.';
                alertBox.style.setProperty('display', 'block', 'important');
              }
            };
          }
        }
        return;
      }
      if (data && data.code === 'INVALID_PASSWORD') {
        showError('Incorrect password. Please verify and try again.');
        return;
      }
      if (data && (data.code === 'USER_EXISTS' || (data.error && data.error.includes('already exists')))) {
        if (alertEl) {
          alertEl.className = 'auth-alert error';
          alertEl.innerHTML = `An account already exists with this ${username.includes('@') ? 'email' : 'username'}.<br><button type="button" id="btn-quick-switch-login" style="margin-top:8px; background:#1db954; color:#000; border:none; padding:6px 14px; border-radius:20px; font-weight:700; cursor:pointer; font-size:13px;">Log In to this Account</button>`;
          alertEl.style.setProperty('display', 'block', 'important');
          const quickLoginBtn = document.getElementById('btn-quick-switch-login');
          if (quickLoginBtn) {
            quickLoginBtn.onclick = () => {
              openAuthModal('login');
              const uInp = document.getElementById('auth-username-input');
              const pInp = document.getElementById('auth-password-input');
              if (uInp) uInp.value = username;
              if (pInp) {
                pInp.value = password;
                pInp.focus();
              }
              const alertBox = document.getElementById('auth-alert');
              if (alertBox) {
                alertBox.className = 'auth-alert';
                alertBox.textContent = 'Account found! Click "Log In" below.';
                alertBox.style.setProperty('display', 'block', 'important');
              }
            };
          }
        }
        return;
      }
      showError(data.error || 'Authentication failed. Please check credentials.');
      return;
    }
 
    if (powDurationMs !== undefined && powDurationMs !== null) {
      latestSecurityTelemetry.powLatencyMs = powDurationMs;
    }
    if (data && typeof data.riskScore === 'number') {
      latestSecurityTelemetry.riskScore = data.riskScore;
    }

    const token = data.token || (data.tokens && data.tokens.accessToken);
    State.authToken = token;
    State.currentUser = data.user;
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    if (data.user) localStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user));

    if (State.isPlaying) {
      startStreamLeaseHeartbeat();
    }

    if (Array.isArray(data.user.library)) {
      const serverKeys = new Set(data.user.library.map(t => `${t.name}-${t.artist}`.toLowerCase()));
      let mergedAny = false;
      State.libraryTracks.forEach(t => {
        const key = `${t.name}-${t.artist}`.toLowerCase();
        if (!serverKeys.has(key)) {
          data.user.library.push(t);
          serverKeys.add(key);
          mergedAny = true;
        }
      });
      State.libraryTracks = data.user.library;
      State.libraryTracks.forEach(t => State.likedTracks.add(t.id));
      saveLikedTrackIds();
      saveUserLibrary(State.libraryTracks, true);
    }

    updateAuthUI();
    closeAuthModal();
    if (window.SpotifyParity && typeof window.SpotifyParity.syncPreferencesFromServer === 'function') {
      window.SpotifyParity.syncPreferencesFromServer();
    }

    showBannerToast(`Welcome, ${data.user.username}! All songs are saved to database.`);
  } catch (err) {
    showError('Connection error. Could not contact PMusic database server.');
  } finally {
    isAuthSubmitting = false;
    if (submitBtn) submitBtn.disabled = false;
    if (spinner) spinner.style.display = 'none';
  }
}

async function handleLogout(callApi = true) {
  if (callApi && State.authToken) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${State.authToken}` }
      });
    } catch (e) {}
  }

  State.authToken = null;
  State.currentUser = null;
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_USER_KEY);

  updateAuthUI();
  showBannerToast('Logged out. Switched to Guest Mode.');
}

function addTrackToLibrary(track) {
  const key = `${track.name}-${track.artist}`.toLowerCase();
  const exists = State.libraryTracks.some(t => `${t.name}-${t.artist}`.toLowerCase() === key);
  if (!exists) {
    State.libraryTracks.unshift(track);
    State.likedTracks.add(track.id);
    saveLikedTrackIds();
    saveUserLibrary(State.libraryTracks);
    logUbiEvent('hitAddToLibrary', `${track.name} by ${track.artist}`);
    return true;
  }
  return false;
}

function removeTrackFromLibrary(trackId) {
  State.libraryTracks = State.libraryTracks.filter(t => t.id !== trackId);
  State.likedTracks.delete(trackId);
  saveLikedTrackIds();
  saveUserLibrary(State.libraryTracks);
  logUbiEvent('hitRemoveFromLibrary', trackId);
  updatePlayerUI();
}

function clearUserLibrary() {
  if (confirm('Are you sure you want to clear all saved songs from your library?')) {
    State.libraryTracks = [];
    State.likedTracks.clear();
    saveLikedTrackIds();
    saveUserLibrary(State.libraryTracks);
    logUbiEvent('hitClearLibrary', 'all');
  }
}

function toggleLikeTrack(trackId) {
  if (!trackId && State.currentTrack) trackId = State.currentTrack.id;
  if (!trackId) return;

  const track = (State.currentTrack && State.currentTrack.id === trackId)
    ? State.currentTrack
    : State.libraryTracks.find(t => t.id === trackId) || CURATED_TRACKS.find(t => t.id === trackId);

  if (State.likedTracks.has(trackId)) {
    State.likedTracks.delete(trackId);
    if (track) removeTrackFromLibrary(track.id);
  } else {
    State.likedTracks.add(trackId);
    if (track) addTrackToLibrary(track);
  }
  saveLikedTrackIds();
  updatePlayerUI();
}

function renderSidebarLibrary() {
  const container = document.getElementById('sidebar-library-scroll');
  const countPill = document.getElementById('library-count-pill');
  const playAllBtn = document.getElementById('btn-library-play-all');
  const clearBtn = document.getElementById('btn-library-clear-all');
  const likedSub = document.getElementById('sidebar-liked-subtitle');

  const tracks = State.libraryTracks || [];
  if (countPill) countPill.textContent = `${tracks.length} song${tracks.length === 1 ? '' : 's'}`;
  if (likedSub) likedSub.textContent = `Playlist · ${tracks.length} song${tracks.length === 1 ? '' : 's'}`;
  if (playAllBtn) playAllBtn.disabled = tracks.length === 0;
  if (clearBtn) clearBtn.style.display = tracks.length > 0 ? 'inline-block' : 'none';

  if (!container) return;
  const activeFilter = State.sidebarLibraryFilter || 'all';
  const query = (State.sidebarLibraryQuery || '').trim().toLowerCase();

  // Preserve custom playlists shelf if already rendered
  const existingShelf = document.getElementById('sidebar-custom-playlists-shelf');
  container.innerHTML = '';
  if (existingShelf && (activeFilter === 'all' || activeFilter === 'playlists')) {
    container.appendChild(existingShelf);
  }

  if (activeFilter === 'playlists') {
    if (!State.userPlaylists || State.userPlaylists.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'sidebar-library-empty';
      empty.innerHTML = `<p>No custom playlists yet.</p><button type="button" class="sidebar-library-empty-btn" id="btn-library-empty-pl">Create Playlist</button>`;
      container.appendChild(empty);
      const btn = document.getElementById('btn-library-empty-pl');
      if (btn && typeof window.openCreatePlaylistModal === 'function') btn.addEventListener('click', () => window.openCreatePlaylistModal());
    }
    if (typeof window.renderSidebarPlaylists === 'function') window.renderSidebarPlaylists();
    return;
  }

  const visibleTracks = query
    ? tracks.filter(t => `${t.name || ''} ${t.artist || ''} ${t.album || ''}`.toLowerCase().includes(query))
    : tracks;

  if (visibleTracks.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'sidebar-library-empty';
    if (tracks.length === 0) {
      empty.innerHTML = `
        <p>Your library is empty.</p>
        <button type="button" class="sidebar-library-empty-btn" id="btn-library-empty-add">Import with Chat Box</button>
      `;
      container.appendChild(empty);
      const emptyBtn = document.getElementById('btn-library-empty-add');
      if (emptyBtn) emptyBtn.addEventListener('click', openChatModal);
    } else {
      empty.innerHTML = `<p>No songs match "${escapeHtml(query)}"</p>`;
      container.appendChild(empty);
    }
    return;
  }

  visibleTracks.forEach(track => {
    const item = document.createElement('div');
    const isCurrent = State.currentTrack && (State.currentTrack.name === track.name);
    item.className = `sidebar-library-item ${isCurrent ? 'active' : ''}`;
    item.innerHTML = `
      <img class="sidebar-library-thumb" src="${track.artwork || 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100'}" alt="${escapeHtml(track.name)}" loading="lazy" decoding="async">
      <div class="sidebar-library-info">
        <div class="sidebar-library-title">${escapeHtml(track.name)}</div>
        <div class="sidebar-library-artist">${escapeHtml(track.artist)}</div>
      </div>
      <div class="sidebar-library-actions">
        <button type="button" class="sidebar-lib-btn play" title="Play Now" aria-label="Play ${escapeHtml(track.name)}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
        </button>
        <button type="button" class="sidebar-lib-btn delete" title="Remove from Library" aria-label="Remove ${escapeHtml(track.name)}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
        </button>
      </div>
    `;

    item.addEventListener('click', (e) => {
      if (e.target.closest('.delete')) {
        e.stopPropagation();
        removeTrackFromLibrary(track.id);
        return;
      }
      if (State.currentTrack && State.currentTrack.id === track.id) {
        togglePlayPause();
        return;
      }
      playFullTrack(track);
      State.queue = [...State.libraryTracks];
      State.queueIndex = State.queue.findIndex(t => t.id === track.id);
      renderQueueList();
    });

    item.addEventListener('contextmenu', (e) => {
      if (typeof window.openTrackContextMenu === 'function') window.openTrackContextMenu(e, track);
    });

    container.appendChild(item);
  });

  if (activeFilter === 'all' && typeof window.renderSidebarPlaylists === 'function') {
    window.renderSidebarPlaylists();
  }
}

const SAMPLE_INPUTS = {
  numbered: `1. Starboy - The Weeknd
2. Yellow - Coldplay
3. Levitating - Dua Lipa
4. Believer - Imagine Dragons
5. Kesariya - Arijit Singh`,

  lines: `Coldplay - Viva La Vida
Queen - Bohemian Rhapsody
Ed Sheeran - Perfect
Alan Walker - Faded
Taylor Swift - Cruel Summer`,

  comma: `Blinding Lights, Birds of a Feather, Get Lucky, Starboy, Flowers - Miley Cyrus`,

  chat: `Hey, please add these favorite songs to my library:
- Night Changes by One Direction
- As It Was by Harry Styles
- Stay by Justin Bieber
- Heat Waves by Glass Animals`
};

function parseSongNamesFromText(rawText) {
  if (!rawText || !rawText.trim()) return [];

  // Strip markdown links/URLs BEFORE comma splitting so commas inside link labels survive
  let text = stripMarkdownAndUrls(rawText)
    .replace(/^(hey|hi|hello|please|can you|could you|i want to|add|save|these songs|to my library|to the library|here are|my list of songs|thanks)[:,\s]*/gim, '')
    .replace(/(please add them|add to library|thank you|thanks).*$/gim, '');

  const lines = text.split(/\r?\n/);
  const candidates = [];

  for (let line of lines) {
    line = line.trim();
    if (!line || /:\s*$/.test(line)) continue;

    if (line.includes(',') && !line.includes(' - ') && !line.includes(' — ') && !line.includes(' – ') && !line.includes(' by ')) {
      const parts = line.split(',');
      for (let p of parts) {
        cleanAndPush(p, candidates);
      }
    } else {
      cleanAndPush(line, candidates);
    }
  }

  return candidates;
}

function stripMarkdownAndUrls(str) {
  if (!str) return '';
  return String(str)
    .replace(/\[([^\]]+)\]\((?:https?:\/\/)?[^)\s]+\)/gi, '$1')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\b(?:open\.spotify\.com|spotify\.link|youtube\.com|youtu\.be|music\.apple\.com|www\.)\S*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function cleanAndPush(str, targetList) {
  let s = stripMarkdownAndUrls(str);
  s = s.replace(/^(\d+[\.\)\:]|\*|\-|•|\[\d+\])\s*/, '').trim();
  s = s.replace(/^["'“](.*)["'”]$/, '$1').trim();
  if (s.length >= 2 && !/^(song|track|artist|album|name|playlist)$/i.test(s)) {
    targetList.push(s);
  }
}

async function resolveSingleSongQuery(query) {
  const cleanQuery = stripMarkdownAndUrls(query);
  try {
    const localRes = await fetch(`/api/search?q=${encodeURIComponent(cleanQuery)}&limit=1`);
    if (localRes.ok) {
      const localData = await localRes.json();
      const first = (localData.tracks && localData.tracks[0]) || (localData.results && localData.results[0]);
      if (first && (first.name || first.title)) {
        const durSec = first.duration || 180;
        return {
          id: first.id || `lib-${Date.now()}-${Math.random().toString(36).substring(2,6)}`,
          name: stripMarkdownAndUrls(first.name || first.title),
          artist: stripMarkdownAndUrls(first.artist || 'Various Artists'),
          album: stripMarkdownAndUrls(first.album || 'Single'),
          albumYear: first.albumYear || '2024',
          duration: durSec,
          durationFormatted: first.durationFormatted || formatDuration(durSec),
          artwork: first.artwork || first.image || '',
          previewUrl: first.previewUrl || null,
          youtubeId: first.youtubeId || null,
          addedAt: Date.now()
        };
      }
    }
  } catch (_) {}

  try {
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(cleanQuery)}&media=music&entity=song&limit=1`);
    if (res.ok) {
      const data = await res.json();
      if (data.results && data.results.length > 0) {
        const item = data.results[0];
        const durSec = Math.round(item.trackTimeMillis / 1000) || 180;
        return {
          id: `lib-${item.trackId || Date.now()}-${Math.random().toString(36).substring(2,6)}`,
          name: item.trackName,
          artist: item.artistName,
          album: item.collectionName || 'Single',
          albumYear: (item.releaseDate || '').substring(0, 4) || '2024',
          duration: durSec,
          durationFormatted: formatDuration(durSec),
          artwork: (item.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
          previewUrl: item.previewUrl,
          youtubeId: null,
          addedAt: Date.now()
        };
      }
    }
  } catch (err) {
    console.warn('iTunes search error for query:', cleanQuery, err);
  }

  // Fallback: parse query into Title and Artist
  let title = cleanQuery;
  let artist = 'Various Artists';
  const emMatch = cleanQuery.match(/^(.+?)\s+[—–]\s+(.+)$/);
  if (emMatch) {
    title = emMatch[1].trim();
    artist = emMatch[2].trim();
  } else if (cleanQuery.includes(' - ')) {
    const parts = cleanQuery.split(' - ');
    title = parts[0].trim();
    artist = parts.slice(1).join(' - ').trim();
  } else if (cleanQuery.toLowerCase().includes(' by ')) {
    const parts = cleanQuery.split(/ by /i);
    title = parts[0].trim();
    artist = parts[1].trim();
  }

  return {
    id: `lib-custom-${Date.now()}-${Math.random().toString(36).substring(2,6)}`,
    name: title,
    artist: artist,
    album: 'Custom Track',
    albumYear: '2024',
    duration: 200,
    durationFormatted: '3:20',
    artwork: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80',
    previewUrl: null,
    youtubeId: null,
    addedAt: Date.now()
  };
}

// ==========================================================================
// FEEDBACK & EXCEL EXPORTER LOGIC
// ==========================================================================

let selectedFeedbackCategory = 'General Feedback';

function openFeedbackModal() {
  const overlay = document.getElementById('feedback-modal-overlay');
  if (!overlay) return;
  overlay.style.display = 'flex';

  // Pre-fill name if user is logged in
  const nameInput = document.getElementById('feedback-name-input');
  if (nameInput && !nameInput.value && State.currentUser && State.currentUser.username) {
    nameInput.value = State.currentUser.username;
  }
  setTimeout(() => {
    if (nameInput) nameInput.focus();
  }, 100);
  logUbiEvent('hitOpenFeedbackModal');
}

function closeFeedbackModal(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  const overlay = document.getElementById('feedback-modal-overlay');
  if (overlay) {
    overlay.style.setProperty('display', 'none', 'important');
    overlay.classList.remove('active');
  }
}

window.openFeedbackModal = openFeedbackModal;
window.closeFeedbackModal = closeFeedbackModal;

// Download native XML Spreadsheet 2003 or Excel file directly in the browser
function triggerClientExcelDownload(feedbackItem) {
  const escapeXml = (str) => String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  
  const excelXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Font ss:FontName="Segoe UI" ss:Size="11" ss:Color="#000000"/>
  </Style>
  <Style ss:ID="Header">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Segoe UI" ss:Size="11" ss:Color="#FFFFFF" ss:Bold="1"/>
   <Interior ss:Color="#1ED760" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Feedback">
  <Table ss:DefaultRowHeight="20">
   <Column ss:Width="110"/>
   <Column ss:Width="160"/>
   <Column ss:Width="160"/>
   <Column ss:Width="140"/>
   <Column ss:Width="420"/>
   <Column ss:Width="100"/>
   <Row ss:Height="26" ss:StyleID="Header">
    <Cell><Data ss:Type="String">Feedback ID</Data></Cell>
    <Cell><Data ss:Type="String">Date &amp; Time</Data></Cell>
    <Cell><Data ss:Type="String">User Name</Data></Cell>
    <Cell><Data ss:Type="String">Category</Data></Cell>
    <Cell><Data ss:Type="String">Feedback Details</Data></Cell>
    <Cell><Data ss:Type="String">Platform</Data></Cell>
   </Row>
   <Row ss:Height="24">
    <Cell><Data ss:Type="String">${escapeXml(feedbackItem.id)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(feedbackItem.dateFormatted || feedbackItem.timestamp)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(feedbackItem.name)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(feedbackItem.category)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(feedbackItem.detail)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(feedbackItem.client || 'Web Player')}</Data></Cell>
   </Row>
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([excelXml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (feedbackItem.name || 'User').replace(/[^a-zA-Z0-9]/g, '_');
  a.href = url;
  a.download = `PMusic_Feedback_${safeName}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function handleFeedbackSubmit(e) {
  if (e) e.preventDefault();
  const nameInput = document.getElementById('feedback-name-input');
  const detailInput = document.getElementById('feedback-detail-input');
  const submitBtn = document.getElementById('btn-submit-feedback');
  const submitLabel = document.getElementById('feedback-submit-label');

  const name = nameInput ? nameInput.value.trim() : '';
  const detail = detailInput ? detailInput.value.trim() : '';

  if (!name) {
    if (nameInput) nameInput.focus();
    showBannerToast('Please enter your name.');
    return;
  }
  if (!detail) {
    if (detailInput) detailInput.focus();
    showBannerToast('Please enter your feedback details.');
    return;
  }

  if (submitBtn) submitBtn.disabled = true;
  if (submitLabel) submitLabel.textContent = 'Submitting & Generating Excel...';

  const feedbackData = {
    id: `FB-${Date.now().toString(36).toUpperCase()}`,
    name,
    detail,
    category: selectedFeedbackCategory,
    client: 'Web Player',
    timestamp: new Date().toISOString(),
    dateFormatted: new Date().toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
  };

  try {
    // Send to backend server
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(feedbackData)
    });
    if (res.ok) {
      const data = await res.json();
      if (data.feedback) {
        feedbackData.id = data.feedback.id;
      }
    }
  } catch (err) {
    console.warn('Backend feedback recording fallback:', err);
  }

  // Trigger immediate Excel sheet download in browser
  triggerClientExcelDownload(feedbackData);

  logUbiEvent('hitSubmitFeedback', `user=${name}, cat=${selectedFeedbackCategory}`);
  showBannerToast(`Thank you, ${name}! Feedback saved & Excel sheet downloaded.`);

  // Reset detail and re-enable button
  if (detailInput) detailInput.value = '';
  if (submitBtn) submitBtn.disabled = false;
  if (submitLabel) submitLabel.textContent = 'Submit & Download Excel';

  setTimeout(() => {
    closeFeedbackModal();
  }, 600);
}

function handleExportAllFeedbackExcel() {
  logUbiEvent('hitExportAllFeedbackExcel');
  showBannerToast('Downloading complete feedback Excel report...');
  window.location.href = '/api/feedback/export.xls';
}

function openChatModal() {
  const modal = document.getElementById('chat-modal-overlay');
  if (modal) {
    modal.style.display = 'flex';
    const textarea = document.getElementById('chat-song-textarea');
    if (textarea) {
      if (!textarea.value.trim()) {
        textarea.value = SAMPLE_INPUTS.numbered;
      }
      updateChatInputCounter();
      setTimeout(() => textarea.focus(), 80);
    }
    logUbiEvent('hitOpenChatImporter', 'modal');
  }
}

function closeChatModal(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  const modal = document.getElementById('chat-modal-overlay');
  if (modal) {
    modal.style.setProperty('display', 'none', 'important');
    modal.classList.remove('active');
  }
}

window.openChatModal = openChatModal;
window.closeChatModal = closeChatModal;

function updateChatInputCounter() {
  const textarea = document.getElementById('chat-song-textarea');
  const counter = document.getElementById('chat-input-counter');
  if (!textarea || !counter) return;

  const count = parseSongNamesFromText(textarea.value).length;
  counter.textContent = `${count} song${count === 1 ? '' : 's'} detected`;
}

async function executeChatImport() {
  const textarea = document.getElementById('chat-song-textarea');
  const rawText = textarea ? textarea.value.trim() : '';
  if (!rawText) {
    alert('Please enter or paste at least one song name.');
    return;
  }

  const queries = parseSongNamesFromText(rawText);
  if (queries.length === 0) {
    alert('No song titles could be detected. Please check the examples above.');
    return;
  }

  const submitBtn = document.getElementById('btn-chat-submit-import');
  const submitText = document.getElementById('btn-chat-submit-text');
  const resultsPanel = document.getElementById('chat-results-panel');
  const statusMessage = document.getElementById('chat-status-message');
  const spinner = document.getElementById('chat-spinner');
  const resultsList = document.getElementById('chat-results-list');
  const actionsRow = document.getElementById('chat-results-actions');

  if (submitBtn) submitBtn.disabled = true;
  if (submitText) submitText.textContent = 'Resolving Songs...';
  if (resultsPanel) resultsPanel.style.display = 'block';
  if (spinner) spinner.style.display = 'inline-block';
  if (actionsRow) actionsRow.style.display = 'none';
  if (resultsList) resultsList.innerHTML = '';

  const newlyAdded = [];

  for (let i = 0; i < queries.length; i++) {
    const q = queries[i];
    if (statusMessage) {
      statusMessage.textContent = `Resolving (${i + 1}/${queries.length}): "${q}"...`;
    }

    const track = await resolveSingleSongQuery(q);
    const added = addTrackToLibrary(track);
    newlyAdded.push(track);

    if (resultsList) {
      const card = document.createElement('div');
      card.className = 'chat-result-card fade-in';
      card.innerHTML = `
        <div class="chat-result-card-left">
          <img class="chat-result-thumb" src="${track.artwork}" alt="${escapeHtml(track.name)}">
          <div>
            <div class="chat-result-title">${escapeHtml(track.name)}</div>
            <div class="chat-result-artist">${escapeHtml(track.artist)} &middot; ${track.durationFormatted}</div>
          </div>
        </div>
        <div class="chat-result-badge">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
          <span>${added ? 'Added to Library' : 'Already in Library'}</span>
        </div>
      `;
      resultsList.appendChild(card);
    }
  }

  if (spinner) spinner.style.display = 'none';
  if (statusMessage) {
    statusMessage.textContent = `🎉 Successfully processed ${queries.length} song${queries.length === 1 ? '' : 's'} and saved permanently!`;
  }
  if (actionsRow) actionsRow.style.display = 'block';
  if (submitBtn) submitBtn.disabled = false;
  if (submitText) submitText.textContent = 'Parse & Save to Library';

  const playImportedBtn = document.getElementById('btn-modal-play-imported');
  if (playImportedBtn) {
    playImportedBtn.onclick = () => {
      closeChatModal();
      playAllSongs(newlyAdded);
    };
  }

  logUbiEvent('hitBatchImportComplete', `Count: ${queries.length}`);
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function addRecentItem(item) {
  if (!item || item.isLocalFile) return;
  const imgCandidate = item.image || item.artwork || '';
  if (typeof imgCandidate === 'string' && imgCandidate.startsWith('blob:')) return;
  const itemKey = (item.id || item.name || item.title || '').toLowerCase();
  if (!itemKey) return;
  State.recentSearches = [
    item,
    ...State.recentSearches.filter(i => i && (i.id || i.name || i.title || '').toLowerCase() !== itemKey)
  ].slice(0, 8);
  saveRecentSearches();
  renderRecentSearches();
}

function removeRecentItem(id, e) {
  if (e) e.stopPropagation();
  State.recentSearches = State.recentSearches.filter(i => (i.id || i.name) !== id);
  saveRecentSearches();
  renderRecentSearches();
  logUbiEvent('hitUiSelect', `remove_recent:${id}`);
}

function logUbiEvent(action, destinationOrParam) {
  const timestamp = new Date().toTimeString().split(' ')[0];
  const logContainer = document.getElementById('evidence-event-log');
  if (logContainer) {
    const entry = document.createElement('div');
    entry.className = 'event-entry fade-in';
    entry.innerHTML = `<span class="event-time">[${timestamp}]</span> <strong>${action}</strong>: ${destinationOrParam} <span style="opacity:0.6;font-size:0.68rem;">(serp:${State.serpId.slice(0,8)})</span>`;
    logContainer.prepend(entry);
    if (logContainer.children.length > 20) {
      logContainer.lastElementChild.remove();
    }
  }

  const queryDisplay = document.getElementById('evidence-active-query');
  if (queryDisplay) {
    const op = State.activeCategory === 'all' ? 'searchDesktop' : `search${capitalize(State.activeCategory)}`;
    queryDisplay.textContent = `operation: ${op}
persistedQueryHash: eef7cc54888d91bdd6802623477873caa3948ae173a0c34fd86827b267e94c03
searchTerm: "${State.query}"
category: "${State.activeCategory}"
serpId: ${State.serpId}
requestId: ${State.requestId}`;
  }
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatDuration(seconds) {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

// ==========================================================================
// 3. YOUTUBE FULL-SONG PLAYBACK ENGINE
// ==========================================================================

let ytPlayer = null;
let ytReady = false;
let ytWarmPlayer = null;
let ytWarmReady = false;
let ytProgressInterval = null;
let pendingYtVideoId = null;
let crossfadeTriggeredForTrackId = null;
let activeCrossfadeTimer = null;
const batchResolveInFlight = new Set();

function getTrackCacheKey(track) {
  return `yt_vid_${(`${track?.artist || ''} ${track?.name || ''}`).trim().toLowerCase()}`;
}

function getCachedVideoId(track) {
  if (!track) return null;
  if (track.youtubeId) return track.youtubeId;
  try {
    const hit = localStorage.getItem(getTrackCacheKey(track));
    if (hit) {
      track.youtubeId = hit;
      return hit;
    }
  } catch (_) {}
  return null;
}

async function prefetchTracksBatch(trackList, maxItems = 12) {
  if (!State.fastStartEnabled || !Array.isArray(trackList) || trackList.length === 0) return;
  const unresolved = [];
  const queryToTracks = new Map();

  for (const t of trackList) {
    if (!t || getCachedVideoId(t)) continue;
    const q = `${t.artist || ''} ${t.name || ''}`.trim();
    if (!q || batchResolveInFlight.has(q.toLowerCase())) continue;
    batchResolveInFlight.add(q.toLowerCase());
    if (!queryToTracks.has(q)) {
      queryToTracks.set(q, []);
      unresolved.push(q);
    }
    queryToTracks.get(q).push(t);
    if (unresolved.length >= maxItems) break;
  }

  if (unresolved.length === 0) return;
  try {
    const res = await fetch('/api/resolve-batch', {
      method: 'POST',
      signal: AbortSignal.timeout(4500),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ queries: unresolved })
    });
    if (res.ok) {
      const data = await res.json();
      const map = (data && data.results) || {};
      for (const q of unresolved) {
        const vid = map[q];
        if (!vid) continue;
        for (const t of (queryToTracks.get(q) || [])) {
          t.youtubeId = vid;
          try { localStorage.setItem(getTrackCacheKey(t), vid); } catch (_) {}
        }
      }
    }
  } catch (_) {
  } finally {
    unresolved.forEach(q => batchResolveInFlight.delete(q.toLowerCase()));
  }
}

let hoverPrefetchTimer = null;
function scheduleHoverPrefetch(track) {
  if (!State.fastStartEnabled || !track || getCachedVideoId(track)) return;
  clearTimeout(hoverPrefetchTimer);
  hoverPrefetchTimer = setTimeout(() => {
    prefetchTracksBatch([track], 1);
  }, 60);
}

function getNextCandidateIndex() {
  if (!State.queue || State.queue.length === 0) return -1;
  if (State.repeatMode === 'one') return State.queueIndex;
  if (State.queueIndex + 1 < State.queue.length) return State.queueIndex + 1;
  if (State.repeatMode === 'all') return 0;
  return -1;
}

function prefetchNextQueueTracks() {
  if (!State.queue || State.queue.length === 0) return;
  const upcoming = [];
  for (let offset = 1; offset <= 3; offset++) {
    const idx = (State.queueIndex + offset) % State.queue.length;
    if (State.queue[idx]) upcoming.push(State.queue[idx]);
  }
  prefetchTracksBatch(upcoming, 3).then(() => {
    const nextIdx = getNextCandidateIndex();
    const nextTrack = nextIdx >= 0 ? State.queue[nextIdx] : null;
    if (nextTrack && nextTrack.youtubeId && ytWarmPlayer && ytWarmReady && typeof ytWarmPlayer.cueVideoById === 'function') {
      try {
        if (ytWarmPlayer._cuedVideoId !== nextTrack.youtubeId) {
          ytWarmPlayer._cuedVideoId = nextTrack.youtubeId;
          ytWarmPlayer.cueVideoById(nextTrack.youtubeId);
        }
      } catch (_) {}
    }
  });
}

function swapToWarmYtPlayer() {
  if (!ytWarmPlayer || !ytWarmReady || !ytPlayer) return false;
  const prev = ytPlayer;
  ytPlayer = ytWarmPlayer;
  ytReady = ytWarmReady;
  ytWarmPlayer = prev;
  ytWarmReady = true;
  window.ytPlayer = ytPlayer;
  return true;
}

window.onYouTubeIframeAPIReady = function() {
  ytPlayer = new YT.Player('youtube-player', {
    height: '100%',
    width: '100%',
    videoId: 'fHI8X4OXluQ', // default Blinding Lights
    playerVars: {
      autoplay: 0,
      controls: 1,
      modestbranding: 1,
      rel: 0,
      playsinline: 1
    },
    events: {
      onReady: onYtReady,
      onStateChange: onYtStateChange,
      onError: onYtError
    }
  });
  window.ytPlayer = ytPlayer;

  const warmEl = document.getElementById('youtube-player-warm');
  if (warmEl) {
    ytWarmPlayer = new YT.Player('youtube-player-warm', {
      height: '100%',
      width: '100%',
      playerVars: {
        autoplay: 0,
        controls: 0,
        modestbranding: 1,
        rel: 0,
        playsinline: 1
      },
      events: {
        onReady: () => {
          ytWarmReady = true;
          prefetchNextQueueTracks();
        },
        onStateChange: (ev) => {
          if (ev.target === ytPlayer) onYtStateChange(ev);
        },
        onError: (ev) => {
          if (ev.target === ytPlayer) onYtError(ev);
        }
      }
    });
  }
};

if (window.YT && window.YT.Player) {
  try { window.onYouTubeIframeAPIReady(); } catch (_) {}
}


// ==========================================================================
// MOBILE BROWSER LOCK SCREEN AUDIO ENGINE & CONTINUOUS PLAYBACK SUPPORT
// ==========================================================================
let screenWakeLock = null;
let progressThrottleCounter = 0;

async function requestWakeLock() {
  if ('wakeLock' in navigator && document.visibilityState === 'visible' && State.isPlaying) {
    try {
      if (!screenWakeLock) {
        screenWakeLock = await navigator.wakeLock.request('screen');
        screenWakeLock.addEventListener('release', () => {
          screenWakeLock = null;
        });
      }
    } catch (_) {}
  }
}

function releaseWakeLock() {
  if (screenWakeLock) {
    try { screenWakeLock.release(); } catch (_) {}
    screenWakeLock = null;
  }
}

function primeMobileAudioSession() {
  if (State.audioSessionPrimed) return;
  State.audioSessionPrimed = true;

  const keepAlive = document.getElementById('bg-keepalive-engine');
  if (keepAlive) {
    if (!keepAlive.src) keepAlive.src = SILENT_AUDIO_URI;
    keepAlive.volume = 0.001;
    keepAlive.play().then(() => {
      console.log('[Mobile Lock Screen] Background audio keepalive primed.');
    }).catch(() => {
      State.audioSessionPrimed = false;
    });
  }

  const audio = document.getElementById('audio-engine');
  if (audio && !audio.src) {
    try { audio.load(); } catch (_) {}
  }
}

function handleMobileLockScreenSuspension() {
  if (!State.isPlaying || State.userExplicitlyPaused) return;
  const audio = document.getElementById('audio-engine');
  if (!audio) return;

  const track = State.currentTrack;
  if (!track) return;

  let curTime = 0;
  try {
    if (ytPlayer && typeof ytPlayer.getCurrentTime === 'function') {
      curTime = ytPlayer.getCurrentTime() || 0;
    }
  } catch (_) {}

  console.log(`[Mobile Lock Screen] Handing off track "${track.name}" at ${curTime.toFixed(1)}s to background audio engine.`);

  if (track.previewUrl) {
    try {
      if (ytPlayer && typeof ytPlayer.pauseVideo === 'function') {
        ytPlayer.pauseVideo();
      }
    } catch (_) {}
    State.activeEngine = 'audio';
    State.handoffFromYoutube = true;
    audio.loop = false;
    audio.src = track.previewUrl;
    audio.onended = () => {
      if (!State.userExplicitlyPaused) {
        playNextTrack({ backgroundAudioOnly: true });
      }
    };

    const dur = (audio.duration && !isNaN(audio.duration) && audio.duration > 0)
      ? audio.duration
      : (track.duration || 30);
    const seekOffset = dur > 0 ? (curTime % dur) : 0;

    audio.currentTime = seekOffset;
    audio.play().then(() => {
      State.isPlaying = true;
      updatePlayerUI();
      updateAndroidMediaSession();
      startYtProgress();
    }).catch(err => {
      console.warn('[Mobile Lock Screen] Audio handoff play error:', err);
      primeMobileAudioSession();
    });
  } else {
    primeMobileAudioSession();
  }
}

function playTrackViaAudioEngine(track) {
  if (!track) return;
  State.currentTrack = track;
  State.isPlaying = true;
  State.activeEngine = 'audio';
  startStreamLeaseHeartbeat();

  const audio = document.getElementById('audio-engine');
  if (audio && track.previewUrl) {
    audio.src = track.previewUrl;
    audio.currentTime = 0;
    audio.play().then(() => {
      State.isPlaying = true;
      updatePlayerUI();
      updateAndroidMediaSession();
      startYtProgress();
    }).catch(err => {
      console.warn('[LockScreen] Background audio play error:', err);
    });
  }
  updatePlayerUI();
  updateAndroidMediaSession();
}

function onYtReady(event) {
  const readyPlayer = event && event.target ? event.target : ytPlayer;
  if (readyPlayer === ytPlayer || !ytPlayer) {
    ytPlayer = readyPlayer;
    window.ytPlayer = ytPlayer;
    ytReady = true;
  }
  console.log('YouTube Full Audio Engine Ready.');
  const targetVid = pendingYtVideoId || (State.currentTrack && State.currentTrack.youtubeId);
  if (targetVid && State.isPlaying && State.activeEngine === 'youtube') {
    pendingYtVideoId = null;
    try {
      ytPlayer.loadVideoById(targetVid);
      ytPlayer.playVideo();
      if (State.playbackSpeed && typeof ytPlayer.setPlaybackRate === 'function') {
        ytPlayer.setPlaybackRate(State.playbackSpeed);
      }
    } catch (_) {}
  }
}

function onYtStateChange(event) {
  if (event && event.target && ytPlayer && event.target !== ytPlayer) return;
  // YT.PlayerState: -1 (unstarted), 0 (ended), 1 (playing), 2 (paused), 3 (buffering), 5 (cued)
  if (event.data === YT.PlayerState.PLAYING) {
    if (State.playbackSpeed && typeof ytPlayer.setPlaybackRate === 'function') {
      try { ytPlayer.setPlaybackRate(State.playbackSpeed); } catch (_) {}
    }
    State.activeEngine = 'youtube';
    const audio = document.getElementById('audio-engine');
    if (audio && !audio.paused) {
      audio.pause();
    }
    State.isPlaying = true;
    updatePlayerUI();
    startYtProgress();
  } else if (event.data === YT.PlayerState.PAUSED) {
    if (State.activeEngine === 'youtube') {
      State.isPlaying = false;
      updatePlayerUI();
      stopYtProgress();
    }
  } else if (event.data === YT.PlayerState.ENDED) {
    if (State.activeEngine === 'youtube') {
      // CONTINUOUS AUTOPLAY: Next song in queue automatically plays!
      console.log('YouTube track ended, auto-advancing to next song in queue...');
      logUbiEvent('hitTrackEnded', State.currentTrack ? State.currentTrack.name : 'track');
      playNextTrack({ fromEnded: true });
    }
  }
}

function onYtError(e) {
  console.warn('YouTube Player error code:', e.data, 'Falling back to preview audio.');
  // Fallback to HTML5 audio if YouTube has embed restriction
  const audio = document.getElementById('audio-engine');
  if (audio && State.currentTrack && State.currentTrack.previewUrl) {
    State.activeEngine = 'audio';
    audio.src = State.currentTrack.previewUrl;
    audio.play().catch(err => console.warn('Preview fallback error:', err));
  } else {
    State.isPlaying = false;
    updatePlayerUI();
  }
}

let isSeekingTimeline = false;
let isSeekingVolume = false;

function getPlaybackProgress() {
  if (State.activeEngine === 'youtube' && ytPlayer && ytReady && typeof ytPlayer.getCurrentTime === 'function') {
    const cur = ytPlayer.getCurrentTime();
    const dur = ytPlayer.getDuration() || (State.currentTrack ? State.currentTrack.duration : 0) || 180;
    if (!isNaN(cur) && dur > 0) return { current: cur, duration: dur };
  }
  if (State.activeEngine === 'audio') {
    const audio = document.getElementById('audio-engine');
    if (audio && audio.duration && !isNaN(audio.duration) && audio.duration > 0) {
      return { current: audio.currentTime, duration: audio.duration };
    }
  }
  // Generic fallback if engine wasn't explicitly tagged
  if (ytPlayer && ytReady && typeof ytPlayer.getCurrentTime === 'function') {
    const cur = ytPlayer.getCurrentTime();
    const dur = ytPlayer.getDuration() || (State.currentTrack ? State.currentTrack.duration : 0) || 180;
    if (!isNaN(cur) && dur > 0) return { current: cur, duration: dur };
  }
  const audio = document.getElementById('audio-engine');
  if (audio && audio.duration && !isNaN(audio.duration) && audio.duration > 0) {
    return { current: audio.currentTime, duration: audio.duration };
  }
  return null;
}

// ==========================================================================
// REAL-TIME KARAOKE & SYNCHRONIZED LYRICS ENGINE
// ==========================================================================

function parseLrc(lrcText) {
  if (!lrcText) return [];
  const lines = lrcText.split('\n');
  const result = [];
  const timeRegex = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/g;

  lines.forEach(line => {
    const text = line.replace(timeRegex, '').trim();
    if (!text) return;
    let match;
    timeRegex.lastIndex = 0;
    while ((match = timeRegex.exec(line)) !== null) {
      const minutes = parseInt(match[1], 10);
      const seconds = parseInt(match[2], 10);
      const millis = parseInt(match[3].padEnd(3, '0').substring(0, 3), 10);
      const time = minutes * 60 + seconds + millis / 1000;
      result.push({ time, text });
    }
  });

  return result.sort((a, b) => a.time - b.time);
}

async function fetchAndDisplayLyrics(track) {
  const overlay = document.getElementById('lyrics-modal-overlay');
  const loading = document.getElementById('lyrics-loading');
  const empty = document.getElementById('lyrics-empty');
  const container = document.getElementById('lyrics-lines-container');
  const art = document.getElementById('lyrics-artwork');
  const title = document.getElementById('lyrics-song-title');
  const artist = document.getElementById('lyrics-song-artist');
  const badge = document.getElementById('lyrics-type-badge');

  if (!track) return;

  if (art) art.src = track.artwork || 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=120';
  if (title) title.textContent = track.name || 'Unknown Track';
  if (artist) artist.textContent = track.artist || 'Unknown Artist';
  if (container) container.innerHTML = '';
  if (empty) empty.style.display = 'none';
  if (loading) loading.style.display = 'flex';

  State.syncedLyricList = [];
  State.activeLyricIndex = -1;
  State.currentLyrics = null;

  try {
    const qTrack = encodeURIComponent(track.name);
    const qArtist = encodeURIComponent(track.artist);
    const res = await fetch(`/api/lyrics?track=${qTrack}&artist=${qArtist}`);
    if (res.ok) {
      const data = await res.json();
      if (loading) loading.style.display = 'none';

      if (data && data.found && (data.syncedLyrics || data.plainLyrics)) {
        State.currentLyrics = data;
        State.currentLyrics.trackId = track.id;
        const isSynced = !!data.syncedLyrics;
        if (badge) {
          badge.textContent = isSynced ? 'SYNCED' : 'PLAIN';
          badge.style.display = 'inline-block';
        }
        const npvPreview = document.getElementById('npv-lyrics-preview');
        if (npvPreview) {
          const previewText = isSynced
            ? parseLrc(data.syncedLyrics).slice(0, 4).map(l => l.text).join('\n')
            : (data.plainLyrics || '').split('\n').filter(l => l.trim()).slice(0, 4).join('\n');
          if (previewText) npvPreview.textContent = previewText;
        }

        if (isSynced) {
          State.syncedLyricList = parseLrc(data.syncedLyrics);
          if (container) {
            State.syncedLyricList.forEach((item, index) => {
              const lineEl = document.createElement('div');
              lineEl.className = 'lyrics-line';
              lineEl.textContent = item.text;
              lineEl.dataset.time = item.time;
              lineEl.dataset.index = index;
              lineEl.addEventListener('click', () => {
                seekPlaybackToSeconds(Math.max(0, item.time - (State.lyricsOffsetSec || 0)));
              });
              container.appendChild(lineEl);
            });
          }
        } else {
          const plainLines = data.plainLyrics.split('\n').filter(l => l.trim().length > 0);
          if (container) {
            plainLines.forEach((text) => {
              const lineEl = document.createElement('div');
              lineEl.className = 'lyrics-line';
              lineEl.style.color = 'rgba(255,255,255,0.7)';
              lineEl.textContent = text;
              container.appendChild(lineEl);
            });
          }
        }
        return;
      }
    }
  } catch (err) {
    console.error('Error fetching lyrics:', err);
  }

  if (loading) loading.style.display = 'none';
  if (empty) {
    empty.style.display = 'flex';
    const msg = document.getElementById('lyrics-empty-message');
    if (msg) msg.textContent = `No lyrics found for "${track.name}".`;
  }
}

function updateLyricsHighlight(currentTime) {
  if (!State.isLyricsOpen || !State.syncedLyricList || State.syncedLyricList.length === 0) return;

  let activeIndex = -1;
  for (let i = 0; i < State.syncedLyricList.length; i++) {
    if (currentTime >= State.syncedLyricList[i].time) {
      activeIndex = i;
    } else {
      break;
    }
  }

  if (activeIndex === State.activeLyricIndex) return;
  State.activeLyricIndex = activeIndex;

  const container = document.getElementById('lyrics-lines-container');
  const scrollArea = document.getElementById('lyrics-content-scroll');
  if (!container || !scrollArea) return;

  const lineEls = container.querySelectorAll('.lyrics-line');
  lineEls.forEach((el, index) => {
    if (index === activeIndex) {
      el.classList.add('active');
      el.classList.remove('passed');
      const elTop = el.offsetTop;
      const scrollHeight = scrollArea.clientHeight;
      scrollArea.scrollTo({
        top: Math.max(0, elTop - scrollHeight / 2 + el.clientHeight / 2),
        behavior: 'smooth'
      });
    } else if (index < activeIndex) {
      el.classList.remove('active');
      el.classList.add('passed');
    } else {
      el.classList.remove('active', 'passed');
    }
  });
}

function seekPlaybackToSeconds(seconds) {
  if (State.activeEngine === 'youtube' && ytPlayer && typeof ytPlayer.seekTo === 'function') {
    ytPlayer.seekTo(seconds, true);
  } else {
    const audio = document.getElementById('audio-engine');
    if (audio) audio.currentTime = seconds;
  }
}

function openLyricsModal() {
  const overlay = document.getElementById('lyrics-modal-overlay');
  const btn = document.getElementById('btn-toggle-lyrics');
  if (overlay) overlay.style.display = 'flex';
  if (btn) btn.classList.add('active-tool');
  State.isLyricsOpen = true;
  if (State.currentTrack) {
    fetchAndDisplayLyrics(State.currentTrack);
  }
}

function closeLyricsModal(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  const overlay = document.getElementById('lyrics-modal-overlay');
  const btn = document.getElementById('btn-toggle-lyrics');
  if (overlay) {
    overlay.style.setProperty('display', 'none', 'important');
    overlay.classList.remove('active');
    overlay.classList.remove('cinema-mode');
  }
  const cinemaBtn = document.getElementById('btn-lyrics-cinema');
  if (cinemaBtn) cinemaBtn.classList.remove('is-active');
  if (btn) btn.classList.remove('active-tool');
  State.isLyricsOpen = false;
}

window.openLyricsModal = openLyricsModal;
window.closeLyricsModal = closeLyricsModal;
window.toggleLyricsModal = toggleLyricsModal;

function toggleLyricsModal() {
  if (State.isLyricsOpen) {
    closeLyricsModal();
  } else {
    openLyricsModal();
  }
}

function toggleFullscreen() {
  const btn = document.getElementById('btn-toggle-fullscreen');
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().then(() => {
      if (btn) btn.classList.add('active-tool');
      showFloatingToast('Fullscreen Mode On (Press F or Esc)');
    }).catch(() => {});
  } else {
    document.exitFullscreen().then(() => {
      if (btn) btn.classList.remove('active-tool');
      showFloatingToast('Exited Fullscreen');
    }).catch(() => {});
  }
}

function startYtProgress() {
  stopYtProgress();
  ytProgressInterval = setInterval(() => {
    if (isSeekingTimeline) return;
    const progress = getPlaybackProgress();
    if (!progress) return;

    const { current, duration } = progress;
    const pct = Math.min(100, Math.max(0, (current / duration) * 100));

    const fill = document.getElementById('timeline-fill');
    const handle = document.getElementById('timeline-handle');
    const timeCurr = document.getElementById('player-current-time');
    const timeTotal = document.getElementById('player-total-time');

    if (fill) fill.style.width = `${pct}%`;
    if (handle) handle.style.left = `${pct}%`;
    if (timeCurr) timeCurr.textContent = formatDuration(current);
    if (timeTotal) timeTotal.textContent = formatDuration(duration);

    // Sync immersive fullscreen Now Playing scrubber
    const fsFill = document.getElementById('np-fs-timeline-fill');
    const fsHandle = document.getElementById('np-fs-timeline-handle');
    const fsCurr = document.getElementById('np-fs-time-curr');
    const fsTotal = document.getElementById('np-fs-time-total');
    if (fsFill) fsFill.style.width = `${pct}%`;
    if (fsHandle) fsHandle.style.left = `${pct}%`;
    if (fsCurr) fsCurr.textContent = formatDuration(current);
    if (fsTotal) fsTotal.textContent = formatDuration(duration);

    updateLyricsHighlight(current + (State.lyricsOffsetSec || 0));

    // True Spotify-style Crossfade transition when N seconds remain
    const cfSec = Number(State.crossfadeSec) || 0;
    const curId = State.currentTrack && State.currentTrack.id;
    if (
      cfSec > 0 &&
      duration > cfSec + 4 &&
      duration - current <= cfSec &&
      curId &&
      crossfadeTriggeredForTrackId !== curId &&
      State.sleepTimer !== 'end'
    ) {
      const nextIdx = getNextCandidateIndex();
      const nextTrack = nextIdx >= 0 ? State.queue[nextIdx] : null;
      if (nextTrack && nextTrack.youtubeId && ytWarmPlayer && ytWarmReady) {
        crossfadeTriggeredForTrackId = curId;
        performCrossfadeToNext(nextIdx, nextTrack, cfSec);
      }
    }
  }, 60);
}

function getTargetVolumePct() {
  const vf = document.getElementById('volume-fill');
  const pct = vf ? parseFloat(vf.style.width || '80') : 80;
  return isNaN(pct) ? 80 : Math.max(0, Math.min(100, pct));
}

function performCrossfadeToNext(nextIndex, nextTrack, crossfadeSec) {
  if (activeCrossfadeTimer) clearInterval(activeCrossfadeTimer);
  const outgoingPlayer = ytPlayer;
  const incomingPlayer = ytWarmPlayer;
  if (!outgoingPlayer || !incomingPlayer || !nextTrack || !nextTrack.youtubeId) {
    playNextTrack({ fromEnded: true });
    return;
  }

  const baseVol = getTargetVolumePct();
  swapToWarmYtPlayer();

  State.queueIndex = nextIndex;
  State.currentTrack = nextTrack;
  State.isPlaying = true;
  State.activeEngine = 'youtube';
  crossfadeTriggeredForTrackId = nextTrack.id;

  try {
    incomingPlayer.setVolume(0);
    if (incomingPlayer._cuedVideoId === nextTrack.youtubeId) {
      incomingPlayer.playVideo();
    } else {
      incomingPlayer.loadVideoById(nextTrack.youtubeId);
      incomingPlayer.playVideo();
    }
    if (State.playbackSpeed && typeof incomingPlayer.setPlaybackRate === 'function') {
      incomingPlayer.setPlaybackRate(State.playbackSpeed);
    }
  } catch (_) {}

  const steps = Math.max(10, Math.round(crossfadeSec * 10));
  let step = 0;
  activeCrossfadeTimer = setInterval(() => {
    step++;
    const ratio = Math.min(1, step / steps);
    try { outgoingPlayer.setVolume(Math.round(baseVol * (1 - ratio))); } catch (_) {}
    try { incomingPlayer.setVolume(Math.round(baseVol * ratio)); } catch (_) {}
    if (step >= steps) {
      clearInterval(activeCrossfadeTimer);
      activeCrossfadeTimer = null;
      try {
        outgoingPlayer.pauseVideo();
        outgoingPlayer.setVolume(baseVol);
      } catch (_) {}
    }
  }, 100);

  renderQueueList();
  updatePlayerUI();
  prefetchNextQueueTracks();
}

function stopYtProgress() {
  if (ytProgressInterval) clearInterval(ytProgressInterval);
}

// Resolve full track to YouTube stream & play complete 100% full song
async function playFullTrack(track) {
  if (!track) return;
  if (activeCrossfadeTimer) {
    clearInterval(activeCrossfadeTimer);
    activeCrossfadeTimer = null;
  }
  crossfadeTriggeredForTrackId = null;
  State.currentTrack = track;
  State.userExplicitlyPaused = false;
  State.isPlaying = true;
  primeMobileAudioSession();
  requestWakeLock();
  if (window.SpotifyParity && typeof window.SpotifyParity.recordRecentlyPlayed === 'function') {
    window.SpotifyParity.recordRecentlyPlayed(track);
  }
  startStreamLeaseHeartbeat();
  updatePlayerUI();
  logUbiEvent('hitPlayFullSong', `${track.name} by ${track.artist}`);

  if (State.isLyricsOpen) {
    fetchAndDisplayLyrics(track);
  }

  const audio = document.getElementById('audio-engine');

  // Local audio file playback routed through HTML5 <audio> with active 5-band Web Audio EQ
  if (track.isLocalFile || track.localUrl) {
    if (ytPlayer && ytReady && typeof ytPlayer.pauseVideo === 'function') {
      try { ytPlayer.pauseVideo(); } catch (_) {}
    }
    if (audio && (track.localUrl || track.previewUrl)) {
      State.activeEngine = 'audio';
      if (typeof window.initWebAudioEQ === 'function') window.initWebAudioEQ();
      if (typeof window.applyAudioDSPSettings === 'function') window.applyAudioDSPSettings();
      audio.src = track.localUrl || track.previewUrl;
      audio.playbackRate = State.playbackSpeed || 1.0;
      audio.play().catch(err => {
        console.warn('Local audio play error:', err);
      });
      updatePlayerUI();
    }
    return;
  }

  // Helper to start YouTube full-song playback (zero redundant re-resolve if ytReady is still initializing)
  const startYouTube = (vId) => {
    track.youtubeId = vId;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    State.activeEngine = 'youtube';
    try {
      const targetVol = getTargetVolumePct();
      if (ytWarmPlayer && ytWarmReady && ytWarmPlayer._cuedVideoId === vId && ytPlayer) {
        const oldPlayer = ytPlayer;
        try { oldPlayer.pauseVideo(); } catch (_) {}
        swapToWarmYtPlayer();
        ytPlayer.setVolume(targetVol);
        ytPlayer.playVideo();
        if (State.playbackSpeed && typeof ytPlayer.setPlaybackRate === 'function') {
          ytPlayer.setPlaybackRate(State.playbackSpeed);
        }
        updatePlayerUI();
        prefetchNextQueueTracks();
        return true;
      }
      if (ytPlayer && ytReady && typeof ytPlayer.loadVideoById === 'function') {
        ytPlayer.setVolume(targetVol);
        ytPlayer.loadVideoById(vId);
        ytPlayer.playVideo();
        if (State.playbackSpeed && typeof ytPlayer.setPlaybackRate === 'function') {
          ytPlayer.setPlaybackRate(State.playbackSpeed);
        }
        updatePlayerUI();
        prefetchNextQueueTracks();
        return true;
      }
      // YouTube API still booting: queue immediately for onYtReady instead of redundant network scrape
      pendingYtVideoId = vId;
      prefetchNextQueueTracks();
      return true;
    } catch (err) {
      console.warn('YouTube loadVideoById error:', err);
    }
    return false;
  };

  // 1. Check cached or embedded videoId for 0ms startup
  let videoId = getCachedVideoId(track);
  if (videoId && startYouTube(videoId)) return;

  // 2. Fast bounded server resolution (with 3.2s timeout)
  try {
    const q = `${track.artist} ${track.name}`;
    const res = await fetch(`/api/resolve-full-song?q=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(3400)
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.videoId) {
        videoId = data.videoId;
        track.youtubeId = videoId;
        try { localStorage.setItem(getTrackCacheKey(track), videoId); } catch (_) {}

        if (State.currentTrack && State.currentTrack.id === track.id) {
          if (startYouTube(videoId)) return;
        }
      }
    }
  } catch (e) {
    console.warn('Server full-song resolution error (offline fallback mode):', e);
  }

  // 3. Fallback to HTML5 audio preview ONLY if YouTube resolution failed completely
  if (track.previewUrl && audio) {
    if (ytPlayer && ytReady && typeof ytPlayer.pauseVideo === 'function') {
      try { ytPlayer.pauseVideo(); } catch (_) {}
    }
    State.activeEngine = 'audio';
    audio.src = track.previewUrl;
    audio.playbackRate = State.playbackSpeed || 1.0;
    audio.play().catch(err => {
      console.warn('HTML5 audio play blocked by browser gesture policy:', err);
    });
    if (!videoId) {
      showBannerToast(`Playing preview for "${track.name}".`);
    }
  } else {
    State.isPlaying = false;
    updatePlayerUI();
  }
}

function togglePlayPause() {
  if (!State.currentTrack) {
    State.currentTrack = CURATED_TRACKS[0];
  }
  const audio = document.getElementById('audio-engine');

  // If no audio engine has started yet (e.g. user clicks play button on fresh page load)
  if (State.activeEngine === 'none') {
    playFullTrack(State.currentTrack);
    return;
  }

  // If current active engine is YouTube
  if (State.activeEngine === 'youtube') {
    if (ytPlayer && ytReady && typeof ytPlayer.getPlayerState === 'function') {
      const pState = ytPlayer.getPlayerState();
      // If currently playing (1) or buffering (3)
      if (pState === 1 || pState === 3 || State.isPlaying) {
        ytPlayer.pauseVideo();
        State.isPlaying = false;
      } else {
        ytPlayer.playVideo();
        State.isPlaying = true;
      }
    } else {
      // YouTube unavailable, fallback to audio preview
      if (audio && State.currentTrack.previewUrl) {
        State.activeEngine = 'audio';
        audio.src = State.currentTrack.previewUrl;
        audio.play().then(() => {
          State.isPlaying = true;
          updatePlayerUI();
        }).catch(err => {
          console.warn('Audio play error:', err);
          State.isPlaying = false;
          updatePlayerUI();
        });
        return;
      }
    }
  } else if (State.activeEngine === 'audio') {
    // Current active engine is HTML5 audio
    if (audio) {
      if (audio.paused || !State.isPlaying) {
        if (!audio.src && State.currentTrack.previewUrl) {
          audio.src = State.currentTrack.previewUrl;
        }
        audio.play().then(() => {
          State.isPlaying = true;
          updatePlayerUI();
        }).catch(err => {
          console.warn('Audio resume blocked:', err);
          State.isPlaying = false;
          updatePlayerUI();
        });
        return;
      } else {
        audio.pause();
        State.isPlaying = false;
      }
    }
  } else {
    // Fallback: initiate track playback
    playFullTrack(State.currentTrack);
    return;
  }

  if (State.isPlaying) {
    State.userExplicitlyPaused = false;
    primeMobileAudioSession();
    requestWakeLock();
    startStreamLeaseHeartbeat();
  } else {
    State.userExplicitlyPaused = true;
    releaseWakeLock();
    stopStreamLeaseHeartbeat();
  }

  updatePlayerUI();
  logUbiEvent(State.isPlaying ? 'hitResume' : 'hitPause', State.currentTrack.name);
}

async function fetchRadioRecommendations(track, limit = 12, extraOpts = null) {
  const artist = (track && track.artist) || 'The Weeknd';
  const name = (track && track.name) || '';
  const opts = extraOpts || (window.SpotifyParity && typeof window.SpotifyParity.getRadioDials === 'function'
    ? window.SpotifyParity.getRadioDials()
    : {});
  const params = new URLSearchParams({
    track: name,
    artist,
    limit: String(limit)
  });
  if (opts.discovery !== undefined) params.set('discovery', String(opts.discovery));
  if (opts.langLock) params.set('langLock', '1');
  if (opts.mood) params.set('mood', String(opts.mood));
  if (Array.isArray(opts.excludeArtists) && opts.excludeArtists.length > 0) {
    params.set('excludeArtists', opts.excludeArtists.join(','));
  }
  if (Array.isArray(opts.excludeIds) && opts.excludeIds.length > 0) {
    params.set('excludeIds', opts.excludeIds.join(','));
  }
  if (track && track.duration) params.set('seedDuration', String(track.duration));
  try {
    const res = await fetch(`/api/radio?${params.toString()}`, {
      signal: AbortSignal.timeout(4500)
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.tracks) && data.tracks.length > 0) {
        return data.tracks;
      }
    }
  } catch (_) {}
  return CURATED_TRACKS.filter(t => !track || t.id !== track.id).sort(() => Math.random() - 0.5).slice(0, limit);
}

async function startRadio(seedTrackOrArtist) {
  if (!seedTrackOrArtist) return;
  const seed = typeof seedTrackOrArtist === 'string'
    ? { name: '', artist: seedTrackOrArtist }
    : seedTrackOrArtist;
  const radioLabel = seed.name ? `${seed.name} Radio` : `${seed.artist} Radio`;
  showFloatingToast(`Starting ${radioLabel}...`);
  const tracks = await fetchRadioRecommendations(seed, 18);
  const fullQueue = seed.id ? [seed, ...tracks.filter(t => t.id !== seed.id)] : tracks;
  if (fullQueue.length > 0) {
    State.currentPlayingContext = { type: 'radio', id: `radio-${Date.now()}`, title: radioLabel };
    State.queue = fullQueue;
    State.queueIndex = 0;
    renderQueueList();
    playFullTrack(fullQueue[0]);
    prefetchTracksBatch(fullQueue, 12);
    logUbiEvent('hitStartRadio', radioLabel);
  }
}

window.startRadio = startRadio;

function playNextInQueue(track) {
  if (!track) return;
  if (!State.queue || State.queue.length === 0) {
    State.queue = [track];
    State.queueIndex = 0;
    playFullTrack(track);
  } else {
    const insertAt = Math.min(State.queue.length, State.queueIndex + 1);
    State.queue.splice(insertAt, 0, track);
    showFloatingToast(`Playing next: ${track.name}`);
  }
  renderQueueList();
  prefetchNextQueueTracks();
}

window.playNextInQueue = playNextInQueue;

function skipSeconds(deltaSec) {
  const prog = getPlaybackProgress();
  if (!prog) return;
  const target = Math.max(0, Math.min(prog.duration, prog.current + deltaSec));
  seekPlaybackToSeconds(target);
  showFloatingToast(deltaSec > 0 ? `+${deltaSec}s` : `${deltaSec}s`);
}

window.skipSeconds = skipSeconds;

// Queue Next / Previous
async function playNextTrack(opts = {}) {
  if (opts && opts.fromEnded && State.sleepTimer === 'end') {
    if (State.isPlaying) togglePlayPause();
    if (typeof window.showFloatingToast === 'function') {
      window.showFloatingToast('Sleep timer finished: Audio paused at end of track.');
    }
    if (typeof window.setSleepTimer === 'function') window.setSleepTimer(0);
    return;
  }
  if (State.queue.length === 0) return;
  if (opts && opts.fromEnded && State.repeatMode === 'one' && State.currentTrack) {
    playFullTrack(State.currentTrack);
    return;
  }
  if (State.isShuffle) {
    if (State.queue.length > 1) {
      let randIndex;
      do {
        randIndex = Math.floor(Math.random() * State.queue.length);
      } while (randIndex === State.queueIndex);
      State.queueIndex = randIndex;
    }
  } else if (State.queueIndex + 1 < State.queue.length) {
    State.queueIndex = State.queueIndex + 1;
  } else if (State.repeatMode === 'all' || !(opts && opts.fromEnded)) {
    if (opts && opts.fromEnded && State.repeatMode === 'off') {
      return;
    }
    State.queueIndex = 0;
  } else {
    // Repeat is OFF at end of queue: Spotify Autoplay similar songs if enabled
    if (State.autoplayEnabled && State.currentTrack) {
      const recs = await fetchRadioRecommendations(State.currentTrack, 10);
      const existingIds = new Set(State.queue.map(t => t.id));
      const fresh = recs.filter(r => !existingIds.has(r.id));
      const toAppend = fresh.length > 0 ? fresh : recs;
      if (toAppend.length > 0) {
        toAppend.forEach(r => { r._isAutoplay = true; });
        State.queue.push(...toAppend);
        State.queueIndex = State.queueIndex + 1;
        State.currentPlayingContext = {
          type: 'radio',
          id: 'autoplay-radio',
          title: `Autoplay • Based on ${State.currentTrack.name}`
        };
        const next = State.queue[State.queueIndex];
        showFloatingToast(`Autoplay: ${next.name}`);
        playFullTrack(next);
        renderQueueList();
        return;
      }
    }
    State.isPlaying = false;
    updatePlayerUI();
    showFloatingToast('Queue ended');
    return;
  }
  const next = State.queue[State.queueIndex];
  playFullTrack(next);
  renderQueueList();
}

function playPrevTrack() {
  if (State.queue.length === 0) return;
  State.queueIndex = (State.queueIndex - 1 + State.queue.length) % State.queue.length;
  const prev = State.queue[State.queueIndex];
  playFullTrack(prev);
  renderQueueList();
}

// Add a track to the play queue without interrupting current song
function addToQueue(track) {
  if (!track) return;
  State.queue.push(track);
  renderQueueList();
  showFloatingToast(`Added to queue: ${track.name}`);
  logUbiEvent('hitAddToQueue', track.name);
}

// Ambient dynamic color palette per track (CORS-safe deterministic tint)
const AMBIENT_PALETTES = [
  'rgba(30, 215, 96, 0.22)',
  'rgba(99, 102, 241, 0.28)',
  'rgba(225, 29, 72, 0.26)',
  'rgba(14, 165, 233, 0.25)',
  'rgba(168, 85, 247, 0.26)',
  'rgba(245, 158, 11, 0.22)',
  'rgba(20, 184, 166, 0.24)'
];

function applyAmbientTintForTrack(track) {
  if (!track) return;
  const seed = `${track.name || ''}${track.artist || ''}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash) + seed.charCodeAt(i);
    hash |= 0;
  }
  const color = AMBIENT_PALETTES[Math.abs(hash) % AMBIENT_PALETTES.length];
  document.documentElement.style.setProperty('--ambient-tint', color);
  const npvLyrics = document.getElementById('npv-lyrics-card');
  if (npvLyrics) {
    npvLyrics.style.background = `linear-gradient(155deg, ${color} 0%, #1a1a1a 100%)`;
  }
}

function updateNpvPanel() {
  const track = State.currentTrack;
  if (!track) return;
  const art = track.artwork || track.image || '';
  const isLiked = State.likedTracks.has(track.id);

  const ctx = document.getElementById('npv-context-label');
  if (ctx) ctx.textContent = (State.currentPlayingContext && (State.currentPlayingContext.title || State.currentPlayingContext.name)) || track.album || 'Now Playing';
  const img = document.getElementById('npv-artwork');
  if (img && art) img.src = art;
  const title = document.getElementById('npv-track-title');
  if (title) title.textContent = track.name || track.title || '';
  const artist = document.getElementById('npv-track-artist');
  if (artist) artist.textContent = track.artist || '';
  const likeBtn = document.getElementById('btn-npv-like');
  if (likeBtn) likeBtn.classList.toggle('liked', isLiked);
  const artistImg = document.getElementById('npv-artist-img');
  if (artistImg && art) artistImg.src = art;
  const artistName = document.getElementById('npv-artist-name');
  if (artistName) artistName.textContent = track.artist || 'Artist';
  const lyricsPreview = document.getElementById('npv-lyrics-preview');
  if (lyricsPreview && (!State.currentLyrics || State.currentLyrics.trackId !== track.id)) {
    lyricsPreview.textContent = `Tap "Show lyrics" for real-time synchronized lyrics for "${track.name || 'this track'}".`;
  }

  // Next in queue preview
  const nextIdx = State.queue.length > 0 ? (State.queueIndex + 1) % State.queue.length : -1;
  const nextTrackItem = nextIdx >= 0 ? State.queue[nextIdx] : null;
  const nextThumb = document.getElementById('npv-next-thumb');
  const nextTitle = document.getElementById('npv-next-title');
  const nextArtist = document.getElementById('npv-next-artist');
  if (nextTrackItem) {
    if (nextThumb) nextThumb.src = nextTrackItem.artwork || nextTrackItem.image || 'https://i.ytimg.com/vi/fHI8X4OXluQ/hqdefault.jpg';
    if (nextTitle) nextTitle.textContent = nextTrackItem.name || nextTrackItem.title || '';
    if (nextArtist) nextArtist.textContent = nextTrackItem.artist || '';
  }
}

function updateNowPlayingFullscreenUI() {
  const track = State.currentTrack;
  if (!track) return;
  const art = track.artwork || track.image || '';
  const backdrop = document.getElementById('np-fs-backdrop');
  if (backdrop && art) backdrop.style.backgroundImage = `url("${art}")`;
  const artImg = document.getElementById('np-fs-art');
  if (artImg && art) artImg.src = art;
  const titleEl = document.getElementById('np-fs-title');
  if (titleEl) titleEl.textContent = track.name || track.title || '';
  const artistEl = document.getElementById('np-fs-artist');
  if (artistEl) artistEl.textContent = track.artist || '';
  const ctxEl = document.getElementById('np-fs-context-name');
  if (ctxEl) ctxEl.textContent = (State.currentPlayingContext && (State.currentPlayingContext.title || State.currentPlayingContext.name)) || track.album || 'PMusic Library';
  const playIcon = document.getElementById('np-fs-play-icon');
  if (playIcon) {
    playIcon.innerHTML = State.isPlaying
      ? '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>'
      : '<path d="M8 5v14l11-7z"/>';
  }
  const likeBtn = document.getElementById('btn-np-fs-like');
  if (likeBtn) likeBtn.classList.toggle('liked', State.likedTracks.has(track.id));
  const shufBtn = document.getElementById('btn-np-fs-shuffle');
  if (shufBtn) shufBtn.classList.toggle('is-active', !!State.isShuffle);
  const repBtn = document.getElementById('btn-np-fs-repeat');
  if (repBtn) {
    repBtn.classList.toggle('is-active', State.repeatMode !== 'off');
    repBtn.classList.toggle('repeat-one', State.repeatMode === 'one');
  }
}

function updateDevicesPopover() {
  const engineEl = document.getElementById('devices-engine-status');
  const leaseEl = document.getElementById('devices-lease-status');
  if (engineEl) {
    engineEl.textContent = State.activeEngine === 'youtube'
      ? 'Full Song (YouTube HD)'
      : State.activeEngine === 'audio'
        ? 'Preview (AAC 256kbps)'
        : 'Standby';
  }
  if (leaseEl) {
    leaseEl.textContent = State.authToken
      ? (State.isPlaying ? 'Active Single Lease' : 'Synced · Idle')
      : 'Local Guest Mode';
  }
}

function openNowPlayingFullscreen() {
  const overlay = document.getElementById('now-playing-fs-overlay');
  if (!overlay) return;
  updateNowPlayingFullscreenUI();
  overlay.style.setProperty('display', 'flex', 'important');
  overlay.classList.add('open');
}

function closeNowPlayingFullscreen(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  const overlay = document.getElementById('now-playing-fs-overlay');
  if (!overlay) return;
  overlay.style.setProperty('display', 'none', 'important');
  overlay.classList.remove('open');
}

function toggleNpvPanel(forceState) {
  const container = document.getElementById('app-container');
  const btn = document.getElementById('btn-toggle-npv');
  if (!container) return;
  const shouldOpen = typeof forceState === 'boolean' ? forceState : !container.classList.contains('npv-open');
  container.classList.toggle('npv-open', shouldOpen);
  if (btn) btn.classList.toggle('is-active', shouldOpen);
  if (shouldOpen) updateNpvPanel();
  try { localStorage.setItem('pmusic_npv_open', shouldOpen ? '1' : '0'); } catch (_) {}
}

window.openNowPlayingFullscreen = openNowPlayingFullscreen;
window.closeNowPlayingFullscreen = closeNowPlayingFullscreen;
window.toggleNpvPanel = toggleNpvPanel;

function updatePlayerUI() {
  if (!State.currentTrack) return;

  const track = State.currentTrack;
  const art = document.getElementById('player-track-art');
  if (art) art.src = track.artwork || track.image || 'https://i.ytimg.com/vi/fHI8X4OXluQ/hqdefault.jpg';
  const name = document.getElementById('player-track-name');
  if (name) name.textContent = track.name || track.title;
  const artist = document.getElementById('player-track-artist');
  if (artist) artist.textContent = track.artist || track.genre || '';

  const heartBtn = document.getElementById('player-heart-btn');
  if (heartBtn) heartBtn.classList.toggle('liked', State.likedTracks.has(track.id));

  // Sync mode badge (FULL SONG vs PREVIEW vs LOCAL)
  const modeBadge = document.getElementById('playback-mode-badge');
  if (modeBadge) {
    modeBadge.textContent = track.isLocalFile ? 'LOCAL' : (State.activeEngine === 'audio' ? 'PREVIEW' : 'FULL SONG');
  }
  if (window.SpotifyParity && typeof window.SpotifyParity.onTrackUIUpdate === 'function') {
    window.SpotifyParity.onTrackUIUpdate(track);
  }

  // Update play icon
  const playIcon = document.getElementById('main-play-icon');
  if (playIcon) {
    playIcon.innerHTML = State.isPlaying 
      ? '<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>'
      : '<path d="M8 5v14l11-7z"/>';
  }

  // Sync active green indicator dots
  const shufBtn = document.getElementById('btn-shuffle');
  if (shufBtn) shufBtn.classList.toggle('is-active', !!State.isShuffle);
  const repBtn = document.getElementById('btn-repeat');
  if (repBtn) {
    repBtn.classList.toggle('is-active', State.repeatMode !== 'off');
    repBtn.classList.toggle('repeat-one', State.repeatMode === 'one');
  }

  // Waveform equalizer bars
  const waveBars = document.getElementById('player-wave-bars');
  if (waveBars) waveBars.style.display = State.isPlaying ? 'inline-flex' : 'none';

  // Ambient tint, NPV panel, fullscreen overlay & devices popover
  applyAmbientTintForTrack(track);
  updateNpvPanel();
  updateNowPlayingFullscreenUI();
  updateDevicesPopover();

  // Keep pinned sidebar liked count synced
  const likedSub = document.getElementById('sidebar-liked-subtitle');
  if (likedSub) {
    const count = (State.libraryTracks || []).length;
    likedSub.textContent = `Playlist · ${count} song${count === 1 ? '' : 's'}`;
  }

  // Highlight active row in search lists and sync play/pause icon in hover overlay
  document.querySelectorAll('.track-row, .full-table-row').forEach(row => {
    const title = row.querySelector('.track-title, .table-song-title')?.textContent;
    const isCurrent = title === track.name;
    row.classList.toggle('active', isCurrent);
    const playOverlayPath = row.querySelector('.track-thumb-overlay-play svg path');
    if (playOverlayPath) {
      playOverlayPath.setAttribute('d', isCurrent && State.isPlaying ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z');
    }
  });

  // Sync all floating play buttons across cards (albums, playlists, artists, songs, top result)
  document.querySelectorAll('.shelf-card, .recent-search-card, #top-result-card').forEach(card => {
    const playPath = card.querySelector('.card-floating-play-btn svg path');
    const playBtn = card.querySelector('.card-floating-play-btn');
    if (!playPath) return;

    const cardId = card.getAttribute('data-id');
    const isContextPlaying = State.isPlaying && (
      (State.currentPlayingContext && cardId && State.currentPlayingContext.id === cardId) ||
      (State.currentTrack && cardId && State.currentTrack.id === cardId)
    );

    playPath.setAttribute('d', isContextPlaying ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z');
    if (playBtn) {
      playBtn.classList.toggle('is-active', isContextPlaying);
      playBtn.title = isContextPlaying ? 'Pause' : 'Play';
    }
  });

  // Sync all detail header play buttons if visible
  document.querySelectorAll('.album-header-play-btn svg path, .artist-main-play-btn svg path, .playlist-main-play-btn svg path, .library-main-play-btn svg path').forEach(path => {
    path.setAttribute('d', State.isPlaying ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z');
  });

  // Android lockscreen & notification media controls
  updateAndroidMediaSession();
}

function updateAndroidMediaSession() {
  if (!('mediaSession' in navigator) || !State.currentTrack) return;
  try {
    const track = State.currentTrack;
    const art = track.artwork || track.image || 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=512&auto=format&fit=crop&q=80';
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.name || track.title || 'Unknown Title',
      artist: track.artist || 'PMusic Artist',
      album: track.album || 'PMusic - Spotify',
      artwork: [
        { src: art, sizes: '96x96' },
        { src: art, sizes: '128x128' },
        { src: art, sizes: '192x192' },
        { src: art, sizes: '256x256' },
        { src: art, sizes: '512x512' }
      ]
    });

    navigator.mediaSession.playbackState = State.isPlaying ? 'playing' : 'paused';

    navigator.mediaSession.setActionHandler('play', () => {
      State.userExplicitlyPaused = false;
      if (!State.isPlaying) togglePlayPause();
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      State.userExplicitlyPaused = true;
      if (State.isPlaying) togglePlayPause();
    });
    navigator.mediaSession.setActionHandler('previoustrack', () => {
      State.userExplicitlyPaused = false;
      playPrevTrack({ backgroundAudioOnly: document.hidden });
    });
    navigator.mediaSession.setActionHandler('nexttrack', () => {
      State.userExplicitlyPaused = false;
      playNextTrack({ backgroundAudioOnly: document.hidden });
    });

    try {
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined && !isNaN(details.seekTime)) {
          seekPlaybackToSeconds(details.seekTime);
          syncMediaSessionPosition();
        }
      });
    } catch (_) {}

    try {
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset || 10;
        const prog = getPlaybackProgress();
        if (prog) {
          seekPlaybackToSeconds(Math.max(0, prog.current - offset));
          syncMediaSessionPosition();
        }
      });
    } catch (_) {}

    try {
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset || 10;
        const prog = getPlaybackProgress();
        if (prog) {
          seekPlaybackToSeconds(Math.min(prog.duration, prog.current + offset));
          syncMediaSessionPosition();
        }
      });
    } catch (_) {}

    try {
      navigator.mediaSession.setActionHandler('stop', () => {
        State.userExplicitlyPaused = true;
        togglePlayPause();
      });
    } catch (_) {}

    syncMediaSessionPosition();
  } catch (e) {
    // Graceful fallback if MediaSession not permitted
  }
}


// =========================================================================
// PLAYBACK SPEED CONTROLLER (0.5x, 0.75x, 1.0x, 1.25x, 1.5x, 2.0x)
// =========================================================================
const PLAYBACK_SPEEDS = [1.0, 1.25, 1.5, 2.0, 0.5, 0.75];
let currentSpeedIndex = 0;

function setPlaybackSpeed(speed) {
  State.playbackSpeed = speed;
  const activeYt = ytPlayer || window.ytPlayer;
  if (activeYt && typeof activeYt.setPlaybackRate === 'function') {
    try { activeYt.setPlaybackRate(speed); } catch (_) {}
  }
  const audio = document.getElementById('audio-engine');
  if (audio) {
    audio.playbackRate = speed;
  }
  const btn = document.getElementById('btn-playback-speed');
  if (btn) {
    btn.textContent = `${speed}x`;
    btn.classList.toggle('is-active', Math.abs(speed - 1.0) >= 0.05);
    btn.title = `Playback Speed: ${speed}x (Click to change)`;
  }
  syncMediaSessionPosition();
  try { localStorage.setItem('pmusic_playback_speed', String(speed)); } catch (_) {}
}

function openCreditsModal(track) {
  const t = track || State.currentTrack;
  const overlay = document.getElementById('credits-modal-overlay');
  const subtitle = document.getElementById('credits-song-subtitle');
  const body = document.getElementById('credits-modal-body');
  if (!overlay || !body || !t) return;
  if (subtitle) subtitle.textContent = `${t.name} • ${t.artist}`;
  const engineText = t.youtubeId
    ? `Full Song Stream (YouTube ID: ${t.youtubeId})`
    : (t.previewUrl ? 'Direct AAC Audio Stream' : 'Metadata Catalog');
  body.innerHTML = `
    <div class="credit-row"><div class="credit-label">Track Title</div><div class="credit-value">${escapeHtml(t.name || 'Unknown')}</div></div>
    <div class="credit-row"><div class="credit-label">Performed by</div><div class="credit-value">${escapeHtml(t.artist || 'Unknown Artist')}</div></div>
    <div class="credit-row"><div class="credit-label">Album &amp; Release</div><div class="credit-value">${escapeHtml(t.album || 'Single')}${t.albumYear ? ` (${escapeHtml(t.albumYear)})` : ''}</div></div>
    <div class="credit-row"><div class="credit-label">Duration</div><div class="credit-value">${escapeHtml(t.durationFormatted || formatDuration(t.duration || 0))}</div></div>
    <div class="credit-row"><div class="credit-label">Audio Source</div><div class="credit-value">${escapeHtml(engineText)}</div></div>
    <div class="credit-row"><div class="credit-label">Playback Settings</div><div class="credit-value">Speed ${State.playbackSpeed || 1.0}x • Crossfade ${State.crossfadeSec || 0}s • Autoplay ${State.autoplayEnabled ? 'On' : 'Off'}</div></div>
  `;
  overlay.style.setProperty('display', 'flex', 'important');
  overlay.classList.add('active');
}

function closeCreditsModal(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  const overlay = document.getElementById('credits-modal-overlay');
  if (overlay) {
    overlay.style.setProperty('display', 'none', 'important');
    overlay.classList.remove('active');
  }
}

function openShortcutsModal() {
  const overlay = document.getElementById('shortcuts-modal-overlay');
  if (overlay) {
    overlay.style.setProperty('display', 'flex', 'important');
    overlay.classList.add('active');
  }
}

function closeShortcutsModal(e) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  const overlay = document.getElementById('shortcuts-modal-overlay');
  if (overlay) {
    overlay.style.setProperty('display', 'none', 'important');
    overlay.classList.remove('active');
  }
}

window.openCreditsModal = openCreditsModal;
window.closeCreditsModal = closeCreditsModal;
window.openShortcutsModal = openShortcutsModal;
window.closeShortcutsModal = closeShortcutsModal;

function cyclePlaybackSpeed() {
  currentSpeedIndex = (currentSpeedIndex + 1) % PLAYBACK_SPEEDS.length;
  setPlaybackSpeed(PLAYBACK_SPEEDS[currentSpeedIndex]);
}

function syncMediaSessionPosition() {
  if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return;
  try {
    const prog = getPlaybackProgress();
    if (prog && prog.duration > 0 && !isNaN(prog.current)) {
      navigator.mediaSession.setPositionState({
        duration: Math.max(1, prog.duration),
        playbackRate: State.playbackSpeed || 1.0,
        position: Math.min(Math.max(0, prog.current), prog.duration)
      });
    }
  } catch (_) {}
}

function renderQueueList() {
  if (window.SpotifyParity && typeof window.SpotifyParity.persistQueue === 'function') {
    window.SpotifyParity.persistQueue();
  }
  if (window.SpotifyParity && typeof window.SpotifyParity.renderQueueDrawer === 'function') {
    window.SpotifyParity.renderQueueDrawer();
    updateNpvPanel();
    return;
  }
  const container = document.getElementById('queue-list');
  if (!container) return;
  container.innerHTML = '';

  if (!State.queue || State.queue.length === 0) {
    container.innerHTML = `<div style="padding:28px 16px; text-align:center; color:var(--spotify-subdued); font-size:0.84rem;">Your queue is empty. Play any song or add tracks via the 3-dot menu.</div>`;
    updateNpvPanel();
    return;
  }

  const currentItem = State.queue[State.queueIndex];
  if (currentItem) {
    const label = document.createElement('div');
    label.className = 'queue-section-label';
    label.textContent = 'Now playing';
    container.appendChild(label);
    container.appendChild(buildQueueRow(currentItem, State.queueIndex, true));
  }

  const upcomingIndices = [];
  for (let i = 0; i < State.queue.length; i++) {
    if (i !== State.queueIndex) upcomingIndices.push(i);
  }
  // Order starting right after queueIndex
  const ordered = [
    ...upcomingIndices.filter(i => i > State.queueIndex),
    ...upcomingIndices.filter(i => i < State.queueIndex)
  ];

  if (ordered.length > 0) {
    const nextLabel = document.createElement('div');
    nextLabel.className = 'queue-section-label';
    nextLabel.textContent = `Next up (${ordered.length})`;
    container.appendChild(nextLabel);
    ordered.forEach(idx => {
      container.appendChild(buildQueueRow(State.queue[idx], idx, false));
    });
  }

  if (State.autoplayEnabled && State.currentTrack) {
    const ap = document.createElement('div');
    ap.className = 'queue-autoplay-banner';
    ap.innerHTML = `<span>Autoplay similar tracks is <strong>On</strong></span><button type="button" class="npv-link-btn" id="btn-queue-load-radio">+ Load Radio</button>`;
    container.appendChild(ap);
    const loadRadioBtn = ap.querySelector('#btn-queue-load-radio');
    if (loadRadioBtn) {
      loadRadioBtn.onclick = () => startRadio(State.currentTrack);
    }
  }

  updateNpvPanel();
}

function buildQueueRow(track, idx, isCurrent) {
  const row = document.createElement('div');
  row.className = `queue-item-row ${isCurrent ? 'current' : ''}`;
  row.innerHTML = `
    <img class="queue-item-thumb" src="${track.artwork || track.image}" alt="${escapeHtml(track.name || '')}" loading="lazy" decoding="async">
    <div style="min-width:0;">
      <div class="queue-item-title">${escapeHtml(track.name || '')}</div>
      <div class="queue-item-artist">${escapeHtml(track.artist || '')}</div>
    </div>
    <div style="font-size:0.75rem; color:var(--spotify-subdued); font-variant-numeric:tabular-nums;">${track.durationFormatted || '3:20'}</div>
    <button type="button" class="queue-remove-btn" title="Remove from queue" aria-label="Remove ${escapeHtml(track.name || '')} from queue">&times;</button>
  `;
  row.addEventListener('click', (e) => {
    if (e.target.closest('.queue-remove-btn')) {
      e.stopPropagation();
      State.queue.splice(idx, 1);
      if (idx < State.queueIndex) State.queueIndex = Math.max(0, State.queueIndex - 1);
      else if (idx === State.queueIndex && State.queueIndex >= State.queue.length) State.queueIndex = 0;
      renderQueueList();
      return;
    }
    if (State.currentTrack && State.currentTrack.id === track.id) {
      togglePlayPause();
      return;
    }
    State.queueIndex = idx;
    playFullTrack(track);
    renderQueueList();
  });
  return row;
}

// ==========================================================================
// 4. SEARCH PIPELINE (HYBRID LIVE API + DEBOUNCE)
// ==========================================================================

let debounceTimer = null;

function onSearchInput(e) {
  const query = e.target.value.trim();
  State.query = query;

  const clearBtn = document.getElementById('search-clear-btn');
  const hint = document.getElementById('search-shortcut-hint');
  if (clearBtn) clearBtn.classList.toggle('visible', query.length > 0);
  if (hint) hint.style.display = query.length > 0 ? 'none' : 'block';

  clearTimeout(debounceTimer);

  if (!query) {
    switchView('browse-all');
    document.getElementById('filter-chips-bar').classList.remove('visible');
    if (typeof NavHistory !== 'undefined') NavHistory.push({ type: 'browse-all' });
    if (typeof setActiveNav === 'function') setActiveNav('home');
    logUbiEvent('hitUiNavigate', 'spotify:app:search:empty');
    return;
  }

  document.getElementById('filter-chips-bar').classList.add('visible');
  debounceTimer = setTimeout(() => {
    executeSearch(query);
  }, 280);
}

// High-speed client-side search cache for instantaneous (0ms) results on repeat queries and category filters
const searchCache = new Map();

async function executeSearch(query) {
  State.serpId = generateId('serp');
  State.requestId = generateId('req');
  logUbiEvent('hitSearchQuery', `query="${query}"`);

  const cacheKey = query.trim().toLowerCase();
  if (searchCache.has(cacheKey)) {
    State.currentSearchResults = searchCache.get(cacheKey);
    const cached = State.currentSearchResults;
    if (!cached.topResult && 
        (cached.tracks || []).length === 0 && 
        (cached.artists || []).length === 0 && 
        (cached.albums || []).length === 0 && 
        (cached.playlists || []).length === 0) {
      switchView('empty');
      document.getElementById('empty-title').textContent = `No results found for "${query}"`;
    } else {
      if (State.activeCategory === 'all') {
        renderOverviewResults();
        switchView('results');
      } else {
        renderDrilldownResults(State.activeCategory);
        switchView('drilldown');
      }
    }
    return;
  }

  let tracks = [];
  let artists = [];
  let albums = [];
  let playlists = [];

  if (State.useLiveSearch) {
    const isHindiQuery = /[\u0900-\u097F]/.test(query);
    const sourceParam = State.activeCategory === 'youtube' ? 'youtube' : 'auto';

    // 1. Primary: PMusic backend multi-source search (YouTube Music + iTunes + Hindi Devanagari detection)
    try {
      const serverRes = await fetch(`/api/search?q=${encodeURIComponent(query)}&source=${sourceParam}&limit=50`);
      if (serverRes.ok) {
        const sData = await serverRes.json();
        if (Array.isArray(sData.tracks) && sData.tracks.length > 0) {
          tracks.push(...sData.tracks);
        }
        if (Array.isArray(sData.artists) && sData.artists.length > 0) {
          artists.push(...sData.artists);
        }
        if (Array.isArray(sData.albums) && sData.albums.length > 0) {
          albums.push(...sData.albums);
        }
      }
    } catch (sErr) {
      console.warn('PMusic server proxy search error, attempting direct iTunes fallback:', sErr);
    }

    // 2. Direct Apple iTunes fallback if server is offline or returned no tracks (and query is not Devanagari)
    if (tracks.length === 0 && !isHindiQuery) {
      try {
        const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song,album,musicArtist&limit=60`);
        if (res.ok) {
          const data = await res.json();
          (data.results || []).forEach(item => {
            if (item.wrapperType === 'track') {
              tracks.push({
                id: `track-${item.trackId}`,
                name: item.trackName,
                artist: item.artistName,
                album: item.collectionName || 'Single',
                albumYear: (item.releaseDate || '').substring(0, 4),
                duration: Math.round(item.trackTimeMillis / 1000) || 180,
                durationFormatted: formatDuration(Math.round(item.trackTimeMillis / 1000) || 180),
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
        }
      } catch (err) {
        console.warn('Direct Apple search failed:', err);
      }
    }
  }

  // Fallback to local curated
  const qLower = query.toLowerCase();
  const localTracks = CURATED_TRACKS.filter(t => t.name.toLowerCase().includes(qLower) || t.artist.toLowerCase().includes(qLower));
  const localArtists = CURATED_ARTISTS.filter(a => a.name.toLowerCase().includes(qLower) || a.genre.toLowerCase().includes(qLower));
  const localAlbums = CURATED_ALBUMS.filter(a => a.title.toLowerCase().includes(qLower) || a.artist.toLowerCase().includes(qLower));
  const localPlaylists = CURATED_PLAYLISTS.filter(p => p.title.toLowerCase().includes(qLower) || p.curator.toLowerCase().includes(qLower));

  tracks = [...tracks, ...localTracks];
  artists = [...artists, ...localArtists];
  albums = [...albums, ...localAlbums];
  playlists = [...playlists, ...localPlaylists];

  let topResult = null;
  if (artists.length > 0 && artists[0].name.toLowerCase() === qLower) {
    topResult = { ...artists[0], kind: 'Artist' };
  } else if (playlists.length > 0 && playlists[0].title.toLowerCase() === qLower) {
    topResult = { ...playlists[0], kind: 'Playlist' };
  } else if (albums.length > 0 && albums[0].title.toLowerCase() === qLower) {
    topResult = { ...albums[0], kind: 'Album' };
  } else if (tracks.length > 0) {
    topResult = { ...tracks[0], kind: 'Song' };
  } else if (artists.length > 0) {
    topResult = { ...artists[0], kind: 'Artist' };
  } else if (albums.length > 0) {
    topResult = { ...albums[0], kind: 'Album' };
  } else if (playlists.length > 0) {
    topResult = { ...playlists[0], kind: 'Playlist' };
  }

  State.currentSearchResults = { topResult, tracks, artists, albums, playlists };
  searchCache.set(cacheKey, State.currentSearchResults);
  if (searchCache.size > 80) {
    const oldestKey = searchCache.keys().next().value;
    searchCache.delete(oldestKey);
  }
  prefetchTracksBatch(tracks, 12);

  if (!topResult && tracks.length === 0 && artists.length === 0 && albums.length === 0 && playlists.length === 0) {
    switchView('empty');
    document.getElementById('empty-title').textContent = `No results found for "${query}"`;
  } else {
    if (State.activeCategory === 'all') {
      renderOverviewResults();
      switchView('results');
    } else {
      renderDrilldownResults(State.activeCategory);
      switchView('drilldown');
    }
    if (typeof NavHistory !== 'undefined') {
      NavHistory.push({ type: 'results', query: query, category: State.activeCategory });
    }
    if (typeof setActiveNav === 'function') setActiveNav('search');
  }
}

// ==========================================================================
// 5. VIEW BUILDERS & NAVIGATION HISTORY ENGINE
// ==========================================================================

const NavHistory = {
  stack: [{ type: 'browse-all' }],
  index: 0,
  isNavigating: false,
  push(entry) {
    if (this.isNavigating) return;
    const current = this.stack[this.index];
    if (current && current.type === entry.type && current.query === entry.query && current.id === entry.id) {
      return;
    }
    this.stack = this.stack.slice(0, this.index + 1);
    this.stack.push(entry);
    this.index = this.stack.length - 1;
    this.updateButtons();
  },
  back() {
    if (this.index > 0) {
      this.index--;
      this.isNavigating = true;
      this.restore(this.stack[this.index]);
      this.isNavigating = false;
      this.updateButtons();
    }
  },
  forward() {
    if (this.index < this.stack.length - 1) {
      this.index++;
      this.isNavigating = true;
      this.restore(this.stack[this.index]);
      this.isNavigating = false;
      this.updateButtons();
    }
  },
  updateButtons() {
    const backBtn = document.getElementById('btn-history-back');
    const fwdBtn = document.getElementById('btn-history-forward');
    if (backBtn) backBtn.disabled = this.index <= 0;
    if (fwdBtn) fwdBtn.disabled = this.index >= this.stack.length - 1;
  },
  restore(entry) {
    if (!entry) return;
    if (entry.type === 'browse-all') {
      const searchInput = document.getElementById('search-input');
      if (searchInput) searchInput.value = '';
      State.query = '';
      switchView('browse-all');
      const chips = document.getElementById('filter-chips-bar');
      if (chips) chips.classList.remove('visible');
      setActiveNav('home');
    } else if (entry.type === 'results') {
      const searchInput = document.getElementById('search-input');
      if (searchInput) searchInput.value = entry.query || '';
      State.query = entry.query || '';
      if (entry.query) executeSearch(entry.query);
      setActiveNav('search');
    } else if (entry.type === 'album') {
      showAlbumDetail(entry.data, false);
    } else if (entry.type === 'artist') {
      showArtistDetail(entry.data, false);
    } else if (entry.type === 'playlist') {
      showPlaylistDetail(entry.data, false);
    } else if (entry.type === 'library') {
      showLibraryDetail(false);
    } else if (entry.type === 'drilldown') {
      setCategoryFilter(entry.category, false);
    }
  }
};

function setActiveNav(navName) {
  const navBtnHome = document.getElementById('nav-btn-home');
  const navBtnSearch = document.getElementById('nav-btn-search');
  const navBtnPlaylists = document.getElementById('nav-btn-playlists');
  const mobileHome = document.getElementById('mobile-nav-home');
  const mobileSearch = document.getElementById('mobile-nav-search');
  const mobileLib = document.getElementById('mobile-nav-library');

  if (navBtnHome) navBtnHome.classList.toggle('active', navName === 'home');
  if (navBtnSearch) navBtnSearch.classList.toggle('active', navName === 'search');
  if (navBtnPlaylists) navBtnPlaylists.classList.toggle('active', navName === 'playlists');
  if (mobileHome) mobileHome.classList.toggle('active', navName === 'home');
  if (mobileSearch) mobileSearch.classList.toggle('active', navName === 'search');
  if (mobileLib) mobileLib.classList.toggle('active', navName === 'library');
}

function switchView(viewName) {
  if (viewName !== 'drilldown') State.activePlaylistContext = null;
  document.getElementById('view-browse-all').style.display = viewName === 'browse-all' ? 'block' : 'none';
  document.getElementById('view-search-results').style.display = viewName === 'results' ? 'block' : 'none';
  document.getElementById('view-category-drilldown').style.display = viewName === 'drilldown' ? 'block' : 'none';
  document.getElementById('empty-search-state').classList.toggle('visible', viewName === 'empty');
}

function renderHomeGreetingAndQuickGrid() {
  const greetingEl = document.getElementById('home-greeting-text');
  if (greetingEl) {
    const h = new Date().getHours();
    const base = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
    const userName = State.currentUser && (State.currentUser.displayName || State.currentUser.username);
    greetingEl.textContent = userName ? `${base}, ${String(userName).split('@')[0]}` : base;
  }

  const grid = document.getElementById('home-quick-grid');
  if (!grid) return;
  grid.innerHTML = '';

  // Tile 1: Liked Songs (always pinned Spotify signature)
  const likedTile = document.createElement('div');
  likedTile.className = 'home-quick-tile';
  likedTile.setAttribute('role', 'button');
  likedTile.setAttribute('tabindex', '0');
  likedTile.innerHTML = `
    <div class="home-quick-thumb liked-gradient" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
    </div>
    <span class="home-quick-label">Liked Songs</span>
    <button type="button" class="home-quick-play-btn" aria-label="Play Liked Songs">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
    </button>
  `;
  likedTile.addEventListener('click', (e) => {
    if (e.target.closest('.home-quick-play-btn')) {
      e.stopPropagation();
      const lib = State.libraryTracks.length > 0 ? State.libraryTracks : CURATED_TRACKS;
      playAllSongs(lib);
      return;
    }
    showLibraryDetail();
  });
  grid.appendChild(likedTile);

  // Add top curated playlists + tracks to fill a balanced 8-tile shortcut grid
  const items = [
    ...CURATED_PLAYLISTS.slice(0, 4).map(p => ({ kind: 'playlist', data: p, title: p.title, art: p.artwork })),
    ...CURATED_TRACKS.slice(0, 3).map(t => ({ kind: 'track', data: t, title: t.name, art: t.artwork }))
  ];
  items.forEach(item => {
    const tile = document.createElement('div');
    tile.className = 'home-quick-tile';
    tile.setAttribute('role', 'button');
    tile.setAttribute('tabindex', '0');
    const isPlaying = State.isPlaying && (
      (item.kind === 'track' && State.currentTrack && State.currentTrack.id === item.data.id) ||
      (item.kind === 'playlist' && State.currentPlayingContext && State.currentPlayingContext.id === item.data.id)
    );
    if (isPlaying) tile.classList.add('is-playing');
    tile.innerHTML = `
      <img class="home-quick-thumb" src="${item.art}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async">
      <span class="home-quick-label">${escapeHtml(item.title)}</span>
      <button type="button" class="home-quick-play-btn" aria-label="Play ${escapeHtml(item.title)}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="${isPlaying ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
      </button>
    `;
    tile.addEventListener('click', (e) => {
      const hitPlay = !!e.target.closest('.home-quick-play-btn');
      if (item.kind === 'playlist') {
        if (hitPlay) playPlaylist(item.data);
        else showPlaylistDetail(item.data);
      } else {
        if (State.currentTrack && State.currentTrack.id === item.data.id) togglePlayPause();
        else playFullTrack(item.data);
      }
    });
    grid.appendChild(tile);
  });
}

function renderBrowseAll() {
  renderHomeGreetingAndQuickGrid();
  const grid = document.getElementById('browse-categories-grid');
  if (!grid) return;
  grid.innerHTML = '';

  BROWSE_CATEGORIES.forEach(cat => {
    const tile = document.createElement('div');
    tile.className = 'category-tile';
    tile.style.backgroundColor = cat.color;
    tile.innerHTML = `
      <div class="category-tile-title">${cat.title}</div>
      <img class="category-tile-artwork" src="${cat.image}" alt="${cat.title}" loading="lazy">
    `;
    tile.addEventListener('click', () => {
      const input = document.getElementById('search-input');
      input.value = cat.title;
      input.focus();
      onSearchInput({ target: input });
      logUbiEvent('hitUiNavigate', `genre/${cat.id}`);
    });
    grid.appendChild(tile);
  });

  renderRecentSearches();
  renderFeaturedSongs();
  renderHomePlaylists();
  if (window.SpotifyParity && typeof window.SpotifyParity.onRenderHome === 'function') {
    window.SpotifyParity.onRenderHome();
  }
}

function renderHomePlaylists() {
  const grid = document.getElementById('home-playlists-grid');
  if (!grid) return;
  grid.innerHTML = '';

  CURATED_PLAYLISTS.forEach((p) => {
    const isPlayingThis = State.currentPlayingContext && State.currentPlayingContext.id === p.id && State.isPlaying;
    const card = document.createElement('div');
    card.className = 'shelf-card';
    card.setAttribute('data-id', p.id);
    card.innerHTML = `
      <div class="shelf-card-art-box">
        <img class="shelf-card-art" src="${p.artwork}" alt="${p.title}" loading="lazy">
      </div>
      <div class="shelf-card-title">${p.title}</div>
      <div class="shelf-card-desc">${p.curator}</div>
      <button class="card-floating-play-btn ${isPlayingThis ? 'is-active' : ''}" title="Play ${p.title}" aria-label="Play ${p.title}">
        <svg viewBox="0 0 24 24"><path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
      </button>
    `;

    const playBtn = card.querySelector('.card-floating-play-btn');
    if (playBtn) {
      playBtn.onclick = (e) => {
        e.stopPropagation();
        playPlaylist(p);
      };
    }

    card.onclick = () => showPlaylistDetail(p);
    grid.appendChild(card);
  });
}

function renderFeaturedSongs() {
  const container = document.getElementById('featured-songs-list');
  if (!container) return;
  container.innerHTML = '';

  CURATED_TRACKS.forEach((track) => {
    const isCurrent = State.currentTrack && State.currentTrack.id === track.id;
    const isLiked = State.likedTracks.has(track.id);
    const row = document.createElement('div');
    row.className = `track-row ${isCurrent ? 'active' : ''}`;
    row.innerHTML = `
      <div class="track-row-col-thumb">
        <img class="track-thumb-img" src="${track.artwork}" alt="${track.name}" loading="lazy" decoding="async">
        <div class="track-thumb-overlay-play">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="${isCurrent && State.isPlaying ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/>
          </svg>
        </div>
      </div>
      <div class="track-row-col-main">
        <div class="track-title">${escapeHtml(track.name)}</div>
        <div class="track-subtitle"><span class="clickable-artist-link" data-artist="${escapeHtml(track.artist)}">${escapeHtml(track.artist)}</span> • <span class="clickable-album-link" data-album="${escapeHtml(track.album || '')}">${escapeHtml(track.album || 'Single')}</span></div>
      </div>
      <div class="track-row-col-end">
        <button type="button" class="track-queue-btn" title="Add to queue" aria-label="Add ${escapeHtml(track.name)} to queue">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M14 10H2v2h12v-2zm0-4H2v2h12V6zm4 8v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zM2 16h8v-2H2v2z"/></svg>
        </button>
        <button type="button" class="track-heart-btn ${isLiked ? 'liked' : ''}" title="Save to Your Library" aria-label="Save ${escapeHtml(track.name)} to Your Library">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
        </button>
        <span class="track-duration-text">${track.durationFormatted}</span>
        <button type="button" class="track-more-btn" title="More options" aria-label="More options for ${escapeHtml(track.name)}">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
        </button>
      </div>
    `;

    row.addEventListener('click', (e) => {
      if (e.target.closest('.track-more-btn')) {
        if (typeof window.openTrackContextMenu === 'function') window.openTrackContextMenu(e, track);
        return;
      }
      if (e.target.closest('.track-queue-btn')) {
        e.stopPropagation();
        addToQueue(track);
        return;
      }
      if (e.target.closest('.track-heart-btn')) {
        toggleLikeTrack(track.id);
        e.currentTarget.querySelector('.track-heart-btn')?.classList.toggle('liked', State.likedTracks.has(track.id));
        return;
      }
      if (e.target.closest('.clickable-artist-link')) {
        e.stopPropagation();
        showArtistDetail({ name: track.artist });
        return;
      }
      if (e.target.closest('.clickable-album-link')) {
        e.stopPropagation();
        showAlbumDetail({ title: track.album, artist: track.artist, artwork: track.artwork });
        return;
      }
      if (State.currentTrack && State.currentTrack.id === track.id) {
        togglePlayPause();
        return;
      }
      playFullTrack(track);
      addRecentItem(track);
    });
    row.addEventListener('contextmenu', (e) => {
      if (typeof window.openTrackContextMenu === 'function') window.openTrackContextMenu(e, track);
    });

    container.appendChild(row);
  });
}

function renderRecentSearches() {
  const container = document.getElementById('recent-searches-container');
  const grid = document.getElementById('recent-searches-grid');
  if (!container || !grid) return;

  if (State.recentSearches.length === 0) {
    container.style.display = 'none';
    return;
  }

  container.style.display = 'block';
  grid.innerHTML = '';

  State.recentSearches.slice(0, 6).forEach(item => {
    const card = document.createElement('div');
    card.className = 'recent-search-card';
    const isArtist = item.type === 'artist' || item.kind === 'Artist' || !!item.genre || !!item.followers;
    const title = item.name || item.title || 'Unknown';
    const sub = isArtist ? 'Artist' : (item.artist || 'Song');
    const rawImg = item.image || item.artwork || '';
    const image = (typeof rawImg === 'string' && !rawImg.startsWith('blob:') && (rawImg.startsWith('https://') || rawImg.startsWith('http://') || rawImg.startsWith('/') || rawImg.startsWith('data:image/')))
      ? rawImg
      : 'https://i.ytimg.com/vi/fHI8X4OXluQ/hqdefault.jpg';

    card.setAttribute('data-id', item.id || '');
    card.innerHTML = `
      <button class="recent-dismiss-btn" title="Remove from recent searches">&times;</button>
      <div class="recent-card-image-box ${isArtist ? 'circle' : ''}">
        <img class="recent-card-image" src="${escapeHtml(image)}" alt="${escapeHtml(title)}" loading="lazy" decoding="async">
      </div>
      <div class="shelf-card-title">${escapeHtml(title)}</div>
      <div class="shelf-card-desc">${escapeHtml(sub)}</div>
      <button class="card-floating-play-btn" title="Play ${escapeHtml(title)}" aria-label="Play ${escapeHtml(title)}">
        <svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
      </button>
    `;

    card.querySelector('.recent-dismiss-btn').addEventListener('click', (e) => {
      removeRecentItem(item.id || item.name, e);
    });

    const recentPlayBtn = card.querySelector('.card-floating-play-btn');
    if (recentPlayBtn) {
      recentPlayBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (item.type === 'album') {
          playAlbum(item);
        } else if (item.type === 'playlist') {
          playPlaylist(item);
        } else if (item.type === 'artist' || isArtist) {
          playArtist(item);
        } else {
          if (State.currentTrack && State.currentTrack.id === item.id) {
            togglePlayPause();
          } else {
            playFullTrack(item);
          }
        }
      });
    }

    card.addEventListener('click', () => {
      if (item.type === 'album') {
        showAlbumDetail(item);
      } else if (item.type === 'playlist') {
        showPlaylistDetail(item);
      } else if (item.type === 'artist' || isArtist) {
        showArtistDetail(item);
      } else {
        if (State.currentTrack && State.currentTrack.id === item.id) {
          togglePlayPause();
        } else {
          playFullTrack(item);
        }
      }
      logUbiEvent('hitUiSelect', `recent_search:${title}`);
    });

    grid.appendChild(card);
  });
}

function renderOverviewResults() {
  const { topResult, tracks, artists, albums, playlists } = State.currentSearchResults;

  // 1. Top Result Card
  const topResultCard = document.getElementById('top-result-card');
  if (topResultCard && topResult) {
    const isArtist = topResult.kind === 'Artist';
    const isAlbum = topResult.kind === 'Album';
    const isPlaylist = topResult.kind === 'Playlist';
    const title = topResult.name || topResult.title;
    const sub = isArtist ? 'Artist' : (topResult.artist || '');
    const image = topResult.image || topResult.artwork;
    const isPlayingThis = (State.currentPlayingContext && State.currentPlayingContext.id === topResult.id && State.isPlaying) ||
                          (State.currentTrack && State.currentTrack.id === topResult.id && State.isPlaying);

    topResultCard.setAttribute('data-id', topResult.id || '');
    topResultCard.innerHTML = `
      <div class="top-result-artwork-box ${isArtist ? 'circle' : ''}">
        <img class="top-result-artwork" src="${image}" alt="${title}" loading="lazy" decoding="async">
      </div>
      <div class="top-result-title">${title}</div>
      <div class="top-result-meta-row">
        <span class="top-result-badge">${topResult.kind || 'Song'}</span>
        ${sub ? `<span class="top-result-artist-name">${sub}</span>` : ''}
      </div>
      <button class="card-floating-play-btn ${isPlayingThis ? 'is-active' : ''}" title="Play ${title}" aria-label="Play ${title}">
        <svg viewBox="0 0 24 24"><path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
      </button>
    `;

    const topPlayBtn = topResultCard.querySelector('.card-floating-play-btn');
    if (topPlayBtn) {
      topPlayBtn.onclick = (e) => {
        e.stopPropagation();
        addRecentItem(topResult);
        if (isAlbum) {
          playAlbum(topResult);
        } else if (isPlaylist) {
          playPlaylist(topResult);
        } else if (isArtist) {
          playArtist(topResult);
        } else {
          if (State.currentTrack && State.currentTrack.id === topResult.id) {
            togglePlayPause();
          } else {
            playFullTrack(topResult);
          }
        }
      };
    }

    topResultCard.onclick = () => {
      addRecentItem(topResult);
      if (isAlbum) {
        showAlbumDetail(topResult);
      } else if (isArtist) {
        showArtistDetail(topResult);
      } else if (isPlaylist) {
        showPlaylistDetail(topResult);
      } else {
        if (State.currentTrack && State.currentTrack.id === topResult.id) {
          togglePlayPause();
        } else {
          playFullTrack(topResult);
        }
      }
      logUbiEvent('hitTopResult', title);
    };
  }

  // 2. Songs Tracklist (Top songs with expand toggle to view all songs)
  const songsList = document.getElementById('top-songs-list');
  if (songsList) {
    songsList.innerHTML = '';
    const songsToRender = State.overviewShowAllSongs ? tracks : tracks.slice(0, 6);
    songsToRender.forEach((track) => {
      const isCurrent = State.currentTrack && State.currentTrack.id === track.id;
      const isLiked = State.likedTracks.has(track.id);
      const row = document.createElement('div');
      row.className = `track-row ${isCurrent ? 'active' : ''}`;
      row.innerHTML = `
        <div class="track-row-col-thumb">
          <img class="track-thumb-img" src="${track.artwork}" alt="${track.name}" loading="lazy" decoding="async">
          <div class="track-thumb-overlay-play">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="${isCurrent && State.isPlaying ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/>
            </svg>
          </div>
        </div>
        <div class="track-row-col-main">
          <div class="track-title">${track.name}</div>
          <div class="track-subtitle">
            <span class="clickable-artist-link">${track.artist}</span> • <span class="clickable-album-link">${track.album}</span>
          </div>
        </div>
        <div class="track-row-col-end">
          <button class="track-queue-btn" title="Add to Queue">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z"/>
            </svg>
          </button>
          <button class="track-heart-btn ${isLiked ? 'liked' : ''}" title="Save to Your Library">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
          </button>
          <span class="track-duration-text">${track.durationFormatted}</span>
          <button class="track-more-btn" title="More options" aria-label="More options">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="2"></circle>
              <circle cx="12" cy="12" r="2"></circle>
              <circle cx="19" cy="12" r="2"></circle>
            </svg>
          </button>
        </div>
      `;

      row.addEventListener('click', (e) => {
        if (e.target.closest('.track-more-btn')) {
          e.stopPropagation();
          openTrackContextMenu(e, track);
          return;
        }
        if (e.target.closest('.track-queue-btn')) {
          e.stopPropagation();
          addToQueue(track);
          return;
        }
        if (e.target.closest('.clickable-artist-link')) {
          e.stopPropagation();
          showArtistDetail({ name: track.artist });
          return;
        }
        if (e.target.closest('.clickable-album-link')) {
          e.stopPropagation();
          showAlbumDetail({ title: track.album, artist: track.artist, artwork: track.artwork });
          return;
        }
        if (e.target.closest('.track-heart-btn')) {
          toggleLikeTrack(track.id);
          return;
        }
        if (State.currentTrack && State.currentTrack.id === track.id) {
          togglePlayPause();
          return;
        }
        playFullTrack(track);
        addRecentItem(track);
      });

      row.addEventListener('pointerenter', () => scheduleHoverPrefetch(track));
      row.addEventListener('contextmenu', (e) => {
        openTrackContextMenu(e, track);
      });

      songsList.appendChild(row);
    });

    if (tracks.length > 6) {
      const toggleRow = document.createElement('div');
      toggleRow.className = 'songs-expand-row';
      toggleRow.style.cssText = 'padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; border-top: 1px solid rgba(255,255,255,0.06); margin-top: 6px;';
      toggleRow.innerHTML = `
        <button class="songs-toggle-all-btn" style="background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.12); color: var(--spotify-white); font-size: 0.82rem; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 500px; transition: background 0.2s ease;">
          <span>${State.overviewShowAllSongs ? 'Show Top 6 Only' : `Show All ${tracks.length} Songs`}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style="transform: ${State.overviewShowAllSongs ? 'rotate(180deg)' : 'rotate(0)'}; transition: transform 0.2s ease;">
            <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6 1.41-1.41z"/>
          </svg>
        </button>
        <button class="songs-view-drilldown-btn" style="background: none; border: none; color: var(--spotify-green); font-size: 0.82rem; font-weight: 700; cursor: pointer; padding: 4px 8px;">
          View Full Table &rarr;
        </button>
      `;
      toggleRow.querySelector('.songs-toggle-all-btn').onclick = (e) => {
        e.stopPropagation();
        State.overviewShowAllSongs = !State.overviewShowAllSongs;
        renderOverviewResults();
      };
      toggleRow.querySelector('.songs-view-drilldown-btn').onclick = (e) => {
        e.stopPropagation();
        setCategoryFilter('tracks');
      };
      songsList.appendChild(toggleRow);
    }
  }

  // 3. Shelves
  renderShelf('shelf-artists-section', 'shelf-artists-grid', artists, true, (a) => {
    addRecentItem(a);
    showArtistDetail(a);
  });

  renderShelf('shelf-albums-section', 'shelf-albums-grid', albums, false, (al) => {
    showAlbumDetail(al);
  });

  renderShelf('shelf-playlists-section', 'shelf-playlists-grid', playlists, false, (p) => {
    showPlaylistDetail(p);
  });
}

function showFloatingToast(message) {
  let toast = document.getElementById('pmusic-floating-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'pmusic-floating-toast';
    toast.style.cssText = `
      position: fixed;
      bottom: 100px;
      left: 50%;
      transform: translateX(-50%) translateY(20px);
      background: #1ed760;
      color: #000;
      font-weight: 700;
      font-size: 0.9rem;
      padding: 10px 24px;
      border-radius: 500px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.5);
      z-index: 9999;
      opacity: 0;
      pointer-events: none;
      transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
    `;
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.style.opacity = '1';
  toast.style.transform = 'translateX(-50%) translateY(0)';
  clearTimeout(toast._hideTimeout);
  toast._hideTimeout = setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(-50%) translateY(20px)';
  }, 2400);
}

function playAllSongs(trackList, startIndex = 0) {
  const list = trackList && trackList.length > 0 ? trackList : CURATED_TRACKS;
  if (!list || list.length === 0) return;
  State.currentPlayingContext = { type: 'queue', id: 'all_songs', title: 'All Songs' };
  State.queue = [...list];
  State.queueIndex = Math.max(0, Math.min(startIndex, list.length - 1));
  renderQueueList();
  playFullTrack(list[State.queueIndex]);
  addRecentItem(list[State.queueIndex]);
  showFloatingToast(`Playing all ${list.length} songs`);
  updatePlayerUI();
}

async function getAlbumTracks(album) {
  if (!album) return [];
  if (album.tracks && album.tracks.length > 0) return album.tracks;

  // 1. Check if matching tracks exist in current search results
  if (State.currentSearchResults && State.currentSearchResults.tracks && State.currentSearchResults.tracks.length > 0) {
    const matching = State.currentSearchResults.tracks.filter(t => 
      t.album && (
        t.album.toLowerCase() === album.title.toLowerCase() ||
        album.title.toLowerCase().includes(t.album.toLowerCase())
      )
    );
    if (matching.length > 0) {
      album.tracks = matching;
      return matching;
    }
  }

  // 2. Extract numeric collection ID if from iTunes collection
  const colId = (album.id || '').replace(/^album-/, '').trim();
  if (/^\d+$/.test(colId)) {
    try {
      const res = await fetch(`https://itunes.apple.com/lookup?id=${colId}&entity=song`);
      if (res.ok) {
        const data = await res.json();
        const rawTracks = (data.results || []).filter(r => r.wrapperType === 'track');
        if (rawTracks.length > 0) {
          const parsed = rawTracks.map(item => ({
            id: `track-${item.trackId}`,
            name: item.trackName,
            artist: item.artistName,
            album: item.collectionName || album.title,
            albumYear: (item.releaseDate || '').substring(0, 4) || album.year,
            duration: Math.round(item.trackTimeMillis / 1000) || 180,
            durationFormatted: formatDuration(Math.round(item.trackTimeMillis / 1000) || 180),
            artwork: (item.artworkUrl100 || album.artwork || '').replace('100x100bb', '400x400bb'),
            previewUrl: item.previewUrl,
            youtubeId: null,
            type: 'track'
          }));
          album.tracks = parsed;
          prefetchTracksBatch(parsed, 12);
          return parsed;
        }
      }
    } catch (e) {
      console.warn('Album lookup failed:', e);
    }
  }

  // 3. Fallback: Search iTunes songs by album title + artist
  try {
    const q = `${album.title} ${album.artist || ''}`.trim();
    const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=25`);
    if (res.ok) {
      const data = await res.json();
      const rawTracks = (data.results || []).filter(r => r.wrapperType === 'track');
      if (rawTracks.length > 0) {
        const parsed = rawTracks.map(item => ({
          id: `track-${item.trackId}`,
          name: item.trackName,
          artist: item.artistName,
          album: item.collectionName || album.title,
          albumYear: (item.releaseDate || '').substring(0, 4) || album.year,
          duration: Math.round(item.trackTimeMillis / 1000) || 180,
          durationFormatted: formatDuration(Math.round(item.trackTimeMillis / 1000) || 180),
          artwork: (item.artworkUrl100 || album.artwork || '').replace('100x100bb', '400x400bb'),
          previewUrl: item.previewUrl,
          youtubeId: null,
          type: 'track'
        }));
        album.tracks = parsed;
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Album search failed:', e);
  }

  // 4. Fallback from curated catalog if matches title
  const curatedMatches = CURATED_TRACKS.filter(t => 
    t.album.toLowerCase().includes(album.title.toLowerCase()) || 
    album.title.toLowerCase().includes(t.album.toLowerCase())
  );
  if (curatedMatches.length > 0) {
    album.tracks = curatedMatches;
    return curatedMatches;
  }

  // 5. Single track fallback representing album title
  const fallback = [{
    id: `track-${album.id}`,
    name: album.title,
    artist: album.artist || 'Artist',
    album: album.title,
    albumYear: album.year || '2025',
    duration: 210,
    durationFormatted: '3:30',
    artwork: album.artwork || album.image,
    previewUrl: null,
    youtubeId: null,
    type: 'track'
  }];
  album.tracks = fallback;
  return fallback;
}

async function getPlaylistTracks(playlist) {
  if (!playlist) return [];
  if (Array.isArray(playlist.tracks)) return playlist.tracks;
  if (Array.isArray(playlist.trackIds) && playlist.trackIds.length > 0) {
    const matched = CURATED_TRACKS.filter(t => playlist.trackIds.includes(t.id));
    if (matched.length > 0) return matched;
  }
  if (State.currentSearchResults && State.currentSearchResults.tracks && State.currentSearchResults.tracks.length > 0) {
    return State.currentSearchResults.tracks;
  }
  return CURATED_TRACKS;
}

async function getArtistTracks(artist) {
  if (!artist) return [];
  if (artist.tracks && artist.tracks.length > 0) return artist.tracks;

  if (State.currentSearchResults && State.currentSearchResults.tracks) {
    const matching = State.currentSearchResults.tracks.filter(t => 
      t.artist.toLowerCase().includes(artist.name.toLowerCase()) || 
      artist.name.toLowerCase().includes(t.artist.toLowerCase())
    );
    if (matching.length > 0) return matching;
  }

  const artistId = (artist.id || '').replace(/^artist-/, '').trim();
  if (/^\d+$/.test(artistId)) {
    try {
      const res = await fetch(`https://itunes.apple.com/lookup?id=${artistId}&entity=song&limit=25`);
      if (res.ok) {
        const data = await res.json();
        const rawTracks = (data.results || []).filter(r => r.wrapperType === 'track');
        if (rawTracks.length > 0) {
          const parsed = rawTracks.map(item => ({
            id: `track-${item.trackId}`,
            name: item.trackName,
            artist: item.artistName,
            album: item.collectionName || 'Single',
            albumYear: (item.releaseDate || '').substring(0, 4),
            duration: Math.round(item.trackTimeMillis / 1000) || 180,
            durationFormatted: formatDuration(Math.round(item.trackTimeMillis / 1000) || 180),
            artwork: (item.artworkUrl100 || '').replace('100x100bb', '400x400bb'),
            previewUrl: item.previewUrl,
            youtubeId: null,
            type: 'track'
          }));
          artist.tracks = parsed;
          prefetchTracksBatch(parsed, 12);
          return parsed;
        }
      }
    } catch (_) {}
  }

  const curatedMatches = CURATED_TRACKS.filter(t => t.artist.toLowerCase().includes(artist.name.toLowerCase()));
  if (curatedMatches.length > 0) return curatedMatches;
  return CURATED_TRACKS;
}

async function playAlbum(album) {
  if (!album) return;
  if (State.currentPlayingContext && State.currentPlayingContext.id === album.id) {
    togglePlayPause();
    return;
  }
  showFloatingToast(`Playing album: ${album.title}`);
  logUbiEvent('hitPlayAlbum', album.title);
  const tracks = await getAlbumTracks(album);
  if (tracks && tracks.length > 0) {
    State.currentPlayingContext = { type: 'album', id: album.id, title: album.title };
    State.queue = [...tracks];
    State.queueIndex = 0;
    renderQueueList();
    playFullTrack(tracks[0]);
    addRecentItem(tracks[0]);
    updatePlayerUI();
  }
}

async function playPlaylist(playlist) {
  if (!playlist) return;
  if (State.currentPlayingContext && State.currentPlayingContext.id === playlist.id) {
    togglePlayPause();
    return;
  }
  showFloatingToast(`Playing playlist: ${playlist.title}`);
  logUbiEvent('hitPlayPlaylist', playlist.title);
  const tracks = await getPlaylistTracks(playlist);
  if (tracks && tracks.length > 0) {
    State.currentPlayingContext = { type: 'playlist', id: playlist.id, title: playlist.title };
    State.queue = [...tracks];
    State.queueIndex = 0;
    renderQueueList();
    playFullTrack(tracks[0]);
    addRecentItem(tracks[0]);
    updatePlayerUI();
  }
}

async function playAllPlaylists() {
  const allTracks = [];
  const seenIds = new Set();
  for (const p of CURATED_PLAYLISTS) {
    const pTracks = await getPlaylistTracks(p);
    pTracks.forEach(t => {
      if (!seenIds.has(t.id)) {
        seenIds.add(t.id);
        allTracks.push(t);
      }
    });
  }
  if (allTracks.length > 0) {
    showFloatingToast(`Playing All Playlists (${allTracks.length} Songs)`);
    logUbiEvent('hitPlayAllPlaylists', `${allTracks.length} tracks`);
    State.currentPlayingContext = { type: 'playlist', id: 'all-playlists', title: 'All Spotify Playlists' };
    State.queue = [...allTracks];
    State.queueIndex = 0;
    renderQueueList();
    playFullTrack(allTracks[0]);
    addRecentItem(allTracks[0]);
    updatePlayerUI();
  }
}

async function playArtist(artist) {
  if (!artist) return;
  if (State.currentPlayingContext && State.currentPlayingContext.id === artist.id) {
    togglePlayPause();
    return;
  }
  showFloatingToast(`Playing artist: ${artist.name}`);
  logUbiEvent('hitPlayArtist', artist.name);
  const tracks = await getArtistTracks(artist);
  if (tracks && tracks.length > 0) {
    State.currentPlayingContext = { type: 'artist', id: artist.id, title: artist.name };
    State.queue = [...tracks];
    State.queueIndex = 0;
    renderQueueList();
    playFullTrack(tracks[0]);
    addRecentItem(tracks[0]);
    updatePlayerUI();
  }
}

async function showAlbumDetail(album, pushHistory = true) {
  if (!album) return;
  if (pushHistory && typeof NavHistory !== 'undefined') {
    NavHistory.push({ type: 'album', data: album });
  }

  addRecentItem(album);
  logUbiEvent('hitAlbumDetail', album.title);

  const container = document.getElementById('drilldown-content-container');
  const titleElem = document.getElementById('drilldown-title');
  if (!container || !titleElem) return;

  titleElem.textContent = album.title;
  container.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:center; padding: 40px;">
      <div class="loader-spinner" style="width:36px; height:36px; border:3px solid rgba(255,255,255,0.15); border-top-color:var(--spotify-green); border-radius:50%; animation:spin 0.8s linear infinite;"></div>
    </div>
  `;
  switchView('drilldown');

  const tracks = await getAlbumTracks(album);
  const isPlayingThis = State.currentPlayingContext && State.currentPlayingContext.id === album.id && State.isPlaying;

  container.innerHTML = `
    <div class="album-detail-header" style="display:flex; gap:24px; align-items:flex-end; padding:24px 0 32px 0; border-bottom:1px solid rgba(255,255,255,0.08); margin-bottom:24px; flex-wrap:wrap;">
      <img src="${album.artwork || album.image}" alt="${album.title}" style="width:200px; height:200px; border-radius:8px; object-fit:cover; box-shadow: 0 8px 24px rgba(0,0,0,0.5);">
      <div style="display:flex; flex-direction:column; gap:8px;">
        <span style="font-size:0.75rem; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:var(--spotify-subdued);">Album</span>
        <h1 style="font-size:clamp(1.8rem, 4vw, 2.6rem); font-weight:800; line-height:1.1; margin:0; color:var(--spotify-white);">${album.title}</h1>
        <div style="font-size:0.9rem; color:var(--spotify-subdued); display:flex; align-items:center; gap:8px; margin-top:4px;">
          <span style="font-weight:700; color:var(--spotify-white);" class="clickable-artist-link" id="album-artist-link">${album.artist}</span>
          <span>•</span>
          <span>${album.year || '2025'}</span>
          <span>•</span>
          <span>${tracks.length} songs</span>
        </div>
        <div style="display:flex; align-items:center; gap:16px; margin-top:16px;">
          <button class="album-header-play-btn" style="width:56px; height:56px; border-radius:50%; background:var(--spotify-green); border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; box-shadow:0 8px 16px rgba(0,0,0,0.3); transition: transform 0.2s, background 0.2s;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#000">
              <path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/>
            </svg>
          </button>
          <button class="album-back-btn" id="btn-album-back" style="background:transparent; border:1px solid rgba(255,255,255,0.2); color:var(--spotify-white); padding:8px 18px; border-radius:20px; font-size:0.85rem; font-weight:600; cursor:pointer;">
            &larr; Back
          </button>
        </div>
      </div>
    </div>
    <table class="full-tracklist-table">
      <thead>
        <tr>
          <th style="width:40px; text-align:center;">#</th>
          <th>Title</th>
          <th>Artist</th>
          <th style="width:50px; text-align:center;">Queue</th>
          <th style="width:80px; text-align:right;">Duration</th>
          <th style="width:40px; text-align:center;"></th>
        </tr>
      </thead>
      <tbody></tbody>
    </table>
  `;

  const headerPlayBtn = container.querySelector('.album-header-play-btn');
  if (headerPlayBtn) {
    headerPlayBtn.onclick = () => playAlbum(album);
  }

  const backBtn = container.querySelector('#btn-album-back');
  if (backBtn) {
    backBtn.onclick = () => NavHistory.back();
  }

  const artistLink = container.querySelector('#album-artist-link');
  if (artistLink) {
    artistLink.onclick = () => showArtistDetail({ name: album.artist });
  }

  const tbody = container.querySelector('tbody');
  tracks.forEach((track, index) => {
    const isCurrent = State.currentTrack && State.currentTrack.id === track.id;
    const row = document.createElement('tr');
    row.className = `full-table-row ${isCurrent ? 'active' : ''}`;
    row.innerHTML = `
      <td style="text-align:center; color:var(--spotify-subdued);">${index + 1}</td>
      <td>
        <div style="display:flex; align-items:center; gap:12px;">
          <img src="${track.artwork || album.artwork}" style="width:40px; height:40px; border-radius:4px; object-fit:cover;" loading="lazy">
          <div>
            <div class="table-song-title" style="font-weight:600; color:${isCurrent ? 'var(--spotify-green)' : 'var(--spotify-white)'};">${track.name}</div>
            <div style="font-size:0.8rem; color:var(--spotify-subdued);" class="clickable-artist-link">${track.artist}</div>
          </div>
        </div>
      </td>
      <td style="color:var(--spotify-subdued);">
        <span class="clickable-artist-link">${track.artist}</span>
      </td>
      <td style="text-align:center;">
        <button class="track-queue-btn" title="Add to Queue">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z"/>
          </svg>
        </button>
      </td>
      <td style="text-align:right; color:var(--spotify-subdued); font-variant-numeric:tabular-nums;">${track.durationFormatted || '3:20'}</td>
      <td style="text-align:center;">
        <button class="track-more-btn" title="More options" aria-label="More options">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="2"></circle>
            <circle cx="12" cy="12" r="2"></circle>
            <circle cx="19" cy="12" r="2"></circle>
          </svg>
        </button>
      </td>
    `;

    row.addEventListener('click', (e) => {
      if (e.target.closest('.track-more-btn')) {
        e.stopPropagation();
        openTrackContextMenu(e, track);
        return;
      }
      if (e.target.closest('.track-queue-btn')) {
        e.stopPropagation();
        addToQueue(track);
        return;
      }
      if (e.target.closest('.clickable-artist-link')) {
        e.stopPropagation();
        showArtistDetail({ name: track.artist });
        return;
      }
      if (State.currentTrack && State.currentTrack.id === track.id) {
        togglePlayPause();
        return;
      }
      State.currentPlayingContext = { type: 'album', id: album.id, title: album.title };
      State.queue = [...tracks];
      State.queueIndex = index;
      renderQueueList();
      playFullTrack(track);
      addRecentItem(track);
    });

    row.addEventListener('contextmenu', (e) => {
      openTrackContextMenu(e, track);
    });

    tbody.appendChild(row);
  });
}

async function showArtistDetail(artist, pushHistory = true) {
  if (!artist) return;
  if (window.SpotifyParity && typeof window.SpotifyParity.showRichArtistDetail === 'function') {
    return window.SpotifyParity.showRichArtistDetail(artist, pushHistory);
  }
  const artistName = typeof artist === 'string' ? artist : (artist.name || artist.title || 'Artist');
  const artistObj = typeof artist === 'object' ? artist : { id: `artist-${artistName.toLowerCase().replace(/\s+/g, '-')}`, name: artistName };

  if (pushHistory && typeof NavHistory !== 'undefined') {
    NavHistory.push({ type: 'artist', data: artistObj });
  }

  logUbiEvent('hitArtistDetail', artistName);

  const container = document.getElementById('drilldown-content-container');
  const titleElem = document.getElementById('drilldown-title');
  if (!container || !titleElem) return;

  titleElem.textContent = artistName;
  container.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:center; padding: 60px 0;">
      <div class="loader-spinner" style="width:38px; height:38px; border:3px solid rgba(255,255,255,0.15); border-top-color:var(--spotify-green); border-radius:50%; animation:spin 0.8s linear infinite;"></div>
    </div>
  `;
  switchView('drilldown');

  const tracks = await getArtistTracks(artistObj);
  const isPlayingThis = State.currentPlayingContext && State.currentPlayingContext.id === artistObj.id && State.isPlaying;
  const isFollowing = State.followingArtists.has(artistName);

  const artistImg = artistObj.image || (tracks[0] ? tracks[0].artwork : 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80');
  addRecentItem({ ...artistObj, type: 'artist', kind: 'Artist', image: artistImg });

  const artistAlbums = (State.currentSearchResults?.albums || []).filter(al => 
    al.artist && al.artist.toLowerCase().includes(artistName.toLowerCase())
  );
  if (artistAlbums.length === 0 && typeof CURATED_ALBUMS !== 'undefined') {
    const cur = CURATED_ALBUMS.filter(al => al.artist && al.artist.toLowerCase().includes(artistName.toLowerCase()));
    if (cur.length > 0) artistAlbums.push(...cur);
  }

  container.innerHTML = `
    <div class="artist-detail-header">
      <img class="artist-avatar-img" src="${artistImg}" alt="${artistName}">
      <div style="display:flex; flex-direction:column; gap:6px;">
        <div class="artist-verified-row">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
          </svg>
          <span>Verified Artist</span>
        </div>
        <h1 class="artist-title-text">${artistName}</h1>
        <div class="artist-listeners-text">
          <span>74,831,020 monthly listeners</span>
        </div>
        <div class="artist-action-bar">
          <button class="album-header-play-btn artist-main-play-btn" style="width:56px; height:56px; border-radius:50%; background:var(--spotify-green); border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; box-shadow:0 8px 16px rgba(0,0,0,0.3); transition: transform 0.2s, background 0.2s;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#000">
              <path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/>
            </svg>
          </button>
          <button class="artist-follow-btn ${isFollowing ? 'following' : ''}" id="btn-artist-follow">
            ${isFollowing ? 'Following' : 'Follow'}
          </button>
          <button class="album-back-btn" id="btn-artist-back" style="background:transparent; border:1px solid rgba(255,255,255,0.2); color:var(--spotify-white); padding:8px 18px; border-radius:20px; font-size:0.85rem; font-weight:600; cursor:pointer;">
            &larr; Back
          </button>
        </div>
      </div>
    </div>

    <h2 class="detail-section-title">Popular</h2>
    <table class="full-tracklist-table" style="margin-bottom: 32px;">
      <thead>
        <tr>
          <th style="width:40px; text-align:center;">#</th>
          <th>Title</th>
          <th>Album</th>
          <th style="width:50px; text-align:center;">Queue</th>
          <th style="width:80px; text-align:right;">Duration</th>
          <th style="width:40px; text-align:center;"></th>
        </tr>
      </thead>
      <tbody id="artist-popular-tbody"></tbody>
    </table>

    ${artistAlbums.length > 0 ? `
      <h2 class="detail-section-title">Discography</h2>
      <div class="shelf-cards-grid" id="artist-albums-grid"></div>
    ` : ''}
  `;

  const playBtn = container.querySelector('.artist-main-play-btn');
  if (playBtn) playBtn.onclick = () => playArtist(artistObj);

  const followBtn = container.querySelector('#btn-artist-follow');
  if (followBtn) {
    followBtn.onclick = () => {
      if (State.followingArtists.has(artistName)) {
        State.followingArtists.delete(artistName);
        followBtn.classList.remove('following');
        followBtn.textContent = 'Follow';
        showFloatingToast(`Unfollowed ${artistName}`);
      } else {
        State.followingArtists.add(artistName);
        followBtn.classList.add('following');
        followBtn.textContent = 'Following';
        showFloatingToast(`Following ${artistName}`);
      }
      persistFollowingArtists();
    };
  }

  const backBtn = container.querySelector('#btn-artist-back');
  if (backBtn) backBtn.onclick = () => NavHistory.back();

  const tbody = container.querySelector('#artist-popular-tbody');
  tracks.slice(0, 10).forEach((track, index) => {
    const isCurrent = State.currentTrack && State.currentTrack.id === track.id;
    const row = document.createElement('tr');
    row.className = `full-table-row ${isCurrent ? 'active' : ''}`;
    row.innerHTML = `
      <td style="text-align:center; color:var(--spotify-subdued);">${index + 1}</td>
      <td>
        <div style="display:flex; align-items:center; gap:12px;">
          <img src="${track.artwork}" style="width:40px; height:40px; border-radius:4px; object-fit:cover;" loading="lazy">
          <div>
            <div class="table-song-title" style="font-weight:600; color:${isCurrent ? 'var(--spotify-green)' : 'var(--spotify-white)'};">${track.name}</div>
            <div style="font-size:0.8rem; color:var(--spotify-subdued);">${track.artist}</div>
          </div>
        </div>
      </td>
      <td style="color:var(--spotify-subdued);">
        <span class="clickable-album-link">${track.album || 'Single'}</span>
      </td>
      <td style="text-align:center;">
        <button class="track-queue-btn" title="Add to Queue">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z"/>
          </svg>
        </button>
      </td>
      <td style="text-align:right; color:var(--spotify-subdued); font-variant-numeric:tabular-nums;">${track.durationFormatted || '3:20'}</td>
      <td style="text-align:center;">
        <button class="track-more-btn" title="More options" aria-label="More options">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="2"></circle>
            <circle cx="12" cy="12" r="2"></circle>
            <circle cx="19" cy="12" r="2"></circle>
          </svg>
        </button>
      </td>
    `;

    row.addEventListener('click', (e) => {
      if (e.target.closest('.track-more-btn')) {
        e.stopPropagation();
        openTrackContextMenu(e, track);
        return;
      }
      if (e.target.closest('.track-queue-btn')) {
        e.stopPropagation();
        addToQueue(track);
        return;
      }
      if (e.target.closest('.clickable-album-link')) {
        e.stopPropagation();
        showAlbumDetail({ title: track.album, artist: track.artist, artwork: track.artwork });
        return;
      }
      if (State.currentTrack && State.currentTrack.id === track.id) {
        togglePlayPause();
        return;
      }
      State.currentPlayingContext = { type: 'artist', id: artistObj.id, title: artistName };
      State.queue = [...tracks];
      State.queueIndex = index;
      renderQueueList();
      playFullTrack(track);
      addRecentItem(track);
    });

    row.addEventListener('contextmenu', (e) => {
      openTrackContextMenu(e, track);
    });

    tbody.appendChild(row);
  });

  const albumsGrid = container.querySelector('#artist-albums-grid');
  if (albumsGrid && artistAlbums.length > 0) {
    artistAlbums.forEach(al => {
      const isPlayingAl = State.currentPlayingContext && State.currentPlayingContext.id === al.id && State.isPlaying;
      const card = document.createElement('div');
      card.className = 'shelf-card';
      card.setAttribute('data-id', al.id);
      card.innerHTML = `
        <div class="shelf-card-art-box">
          <img class="shelf-card-art" src="${al.artwork || al.image}" alt="${al.title}" loading="lazy">
        </div>
        <div class="shelf-card-title">${al.title}</div>
        <div class="shelf-card-desc">${al.year || ''} • Album</div>
        <button class="card-floating-play-btn ${isPlayingAl ? 'is-active' : ''}" title="Play ${al.title}">
          <svg viewBox="0 0 24 24"><path d="${isPlayingAl ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
        </button>
      `;
      const pBtn = card.querySelector('.card-floating-play-btn');
      if (pBtn) {
        pBtn.onclick = (e) => {
          e.stopPropagation();
          playAlbum(al);
        };
      }
      card.onclick = () => showAlbumDetail(al);
      albumsGrid.appendChild(card);
    });
  }
}

async function showPlaylistDetail(playlist, pushHistory = true) {
  if (!playlist) return;
  if (pushHistory && typeof NavHistory !== 'undefined') {
    NavHistory.push({ type: 'playlist', data: playlist });
  }

  addRecentItem(playlist);
  logUbiEvent('hitPlaylistDetail', playlist.title);

  const container = document.getElementById('drilldown-content-container');
  const titleElem = document.getElementById('drilldown-title');
  if (!container || !titleElem) return;

  titleElem.textContent = playlist.title;
  container.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:center; padding: 60px 0;">
      <div class="loader-spinner" style="width:38px; height:38px; border:3px solid rgba(255,255,255,0.15); border-top-color:var(--spotify-green); border-radius:50%; animation:spin 0.8s linear infinite;"></div>
    </div>
  `;
  switchView('drilldown');

  const tracks = await getPlaylistTracks(playlist);
  prefetchTracksBatch(tracks, 12);
  const isPlayingThis = State.currentPlayingContext && State.currentPlayingContext.id === playlist.id && State.isPlaying;

  const isCustom = State.userPlaylists && State.userPlaylists.some(p => p.id === playlist.id);
  State.activePlaylistContext = isCustom ? playlist : null;
  let playlistFilterQuery = '';
  let playlistSortMode = 'custom';

  container.innerHTML = `
    <div class="playlist-detail-header">
      <img class="playlist-cover-img" src="${escapeHtml(playlist.artwork || playlist.image)}" alt="${escapeHtml(playlist.title)}">
      <div style="display:flex; flex-direction:column; gap:6px;">
        <span style="font-size:0.75rem; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:var(--spotify-subdued);">${isCustom ? 'Your Playlist' : 'Public Playlist'}</span>
        <h1 style="font-size:clamp(1.8rem, 4vw, 2.6rem); font-weight:800; line-height:1.1; margin:0; color:var(--spotify-white);">${escapeHtml(playlist.title)}</h1>
        <div style="font-size:0.9rem; color:var(--spotify-subdued); display:flex; align-items:center; gap:8px; margin-top:4px;">
          <span style="font-weight:700; color:var(--spotify-white);">${escapeHtml(playlist.curator || 'Spotify')}</span>
          <span>•</span>
          <span id="playlist-track-count">${tracks.length} songs</span>
        </div>
        <div style="display:flex; align-items:center; gap:12px; margin-top:16px; flex-wrap:wrap;">
          <button class="album-header-play-btn playlist-main-play-btn" style="width:56px; height:56px; border-radius:50%; background:var(--spotify-green); border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; box-shadow:0 8px 16px rgba(0,0,0,0.3); transition: transform 0.2s, background 0.2s;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#000">
              <path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/>
            </svg>
          </button>
          <button class="album-back-btn" id="btn-playlist-back" style="background:transparent; border:1px solid rgba(255,255,255,0.2); color:var(--spotify-white); padding:8px 18px; border-radius:20px; font-size:0.85rem; font-weight:600; cursor:pointer;">
            &larr; Back
          </button>
          ${isCustom ? `
            <button class="album-back-btn" id="btn-playlist-delete" style="background:transparent; border:1px solid rgba(255,100,100,0.4); color:#ff6b6b; padding:8px 18px; border-radius:20px; font-size:0.85rem; font-weight:600; cursor:pointer; transition:all 0.2s;">
              Delete Playlist
            </button>
          ` : ''}
        </div>
      </div>
    </div>

    <div class="playlist-tools-bar">
      <input type="search" id="playlist-filter-input" class="playlist-filter-input" placeholder="Search in playlist..." aria-label="Filter songs in playlist">
      <select id="playlist-sort-select" class="playlist-sort-select" aria-label="Sort playlist tracks">
        <option value="custom">Sort: Custom order</option>
        <option value="title">Sort: Title (A-Z)</option>
        <option value="artist">Sort: Artist (A-Z)</option>
        <option value="duration">Sort: Duration</option>
      </select>
    </div>

    <table class="full-tracklist-table">
      <thead>
        <tr>
          <th style="width:40px; text-align:center;">#</th>
          <th>Title</th>
          <th>Album</th>
          <th style="width:50px; text-align:center;">Queue</th>
          <th style="width:80px; text-align:right;">Duration</th>
          <th style="width:${isCustom ? '76' : '40'}px; text-align:center;"></th>
        </tr>
      </thead>
      <tbody id="playlist-tracks-tbody"></tbody>
    </table>
  `;

  const playBtn = container.querySelector('.playlist-main-play-btn');
  if (playBtn) playBtn.onclick = () => playPlaylist(playlist);

  const backBtn = container.querySelector('#btn-playlist-back');
  if (backBtn) backBtn.onclick = () => NavHistory.back();

  const delBtn = container.querySelector('#btn-playlist-delete');
  if (delBtn) {
    delBtn.onclick = async () => {
      if (!confirm(`Delete playlist "${playlist.title}"?`)) return;
      if (State.authToken) {
        try {
          await fetch(`/api/user/playlists/${encodeURIComponent(playlist.id)}`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${State.authToken}` }
          });
        } catch (_) {}
      }
      State.userPlaylists = State.userPlaylists.filter(p => p.id !== playlist.id);
      saveUserPlaylistsLocal();
      renderSidebarPlaylists();
      showFloatingToast(`Playlist "${playlist.title}" deleted`);
      NavHistory.back();
    };
  }

  const tbody = container.querySelector('#playlist-tracks-tbody');
  const renderPlaylistRows = () => {
    if (!tbody) return;
    tbody.innerHTML = '';
    let filtered = [...tracks];
    if (playlistFilterQuery.trim()) {
      const q = playlistFilterQuery.trim().toLowerCase();
      filtered = filtered.filter(t =>
        (t.name || '').toLowerCase().includes(q) ||
        (t.artist || '').toLowerCase().includes(q) ||
        (t.album || '').toLowerCase().includes(q)
      );
    }
    if (playlistSortMode === 'title') {
      filtered.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } else if (playlistSortMode === 'artist') {
      filtered.sort((a, b) => (a.artist || '').localeCompare(b.artist || ''));
    } else if (playlistSortMode === 'duration') {
      filtered.sort((a, b) => (Number(a.duration) || 0) - (Number(b.duration) || 0));
    }

    const countEl = container.querySelector('#playlist-track-count');
    if (countEl) countEl.textContent = `${tracks.length} songs`;

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:28px; color:var(--spotify-subdued);">No matching songs in this playlist.</td></tr>`;
      return;
    }

    filtered.forEach((track, index) => {
      const isCurrent = State.currentTrack && State.currentTrack.id === track.id;
      const row = document.createElement('tr');
      row.className = `full-table-row ${isCurrent ? 'active' : ''}`;
      row.innerHTML = `
        <td style="text-align:center; color:var(--spotify-subdued);">${index + 1}</td>
        <td>
          <div style="display:flex; align-items:center; gap:12px;">
            <img src="${track.artwork}" style="width:40px; height:40px; border-radius:4px; object-fit:cover;" loading="lazy">
            <div>
              <div class="table-song-title" style="font-weight:600; color:${isCurrent ? 'var(--spotify-green)' : 'var(--spotify-white)'};">${escapeHtml(track.name || '')}</div>
              <div style="font-size:0.8rem; color:var(--spotify-subdued);" class="clickable-artist-link">${escapeHtml(track.artist || '')}</div>
            </div>
          </div>
        </td>
        <td style="color:var(--spotify-subdued);">
          <span class="clickable-album-link">${escapeHtml(track.album || 'Single')}</span>
        </td>
        <td style="text-align:center;">
          <button class="track-queue-btn" title="Add to Queue">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M15 6H3v2h12V6zm0 4H3v2h12v-2zM3 16h8v-2H3v2zM17 6v8.18c-.31-.11-.65-.18-1-.18-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3V8h3V6h-5z"/>
            </svg>
          </button>
        </td>
        <td style="text-align:right; color:var(--spotify-subdued); font-variant-numeric:tabular-nums;">${track.durationFormatted || '3:20'}</td>
        <td style="text-align:center; white-space:nowrap;">
          ${isCustom ? `<button type="button" class="track-remove-pl-btn" title="Remove from playlist" aria-label="Remove from playlist">&times;</button>` : ''}
          <button class="track-more-btn" title="More options" aria-label="More options">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="2"></circle>
              <circle cx="12" cy="12" r="2"></circle>
              <circle cx="19" cy="12" r="2"></circle>
            </svg>
          </button>
        </td>
      `;

      row.addEventListener('pointerenter', () => scheduleHoverPrefetch(track));
      row.addEventListener('click', (e) => {
        if (e.target.closest('.track-remove-pl-btn')) {
          e.stopPropagation();
          if (typeof window.removeTrackFromUserPlaylist === 'function') {
            window.removeTrackFromUserPlaylist(playlist.id, track.id).then(() => {
              const i = tracks.findIndex(t => t.id === track.id);
              if (i >= 0) tracks.splice(i, 1);
              renderPlaylistRows();
            });
          }
          return;
        }
        if (e.target.closest('.track-more-btn')) {
          e.stopPropagation();
          openTrackContextMenu(e, track);
          return;
        }
        if (e.target.closest('.track-queue-btn')) {
          e.stopPropagation();
          addToQueue(track);
          return;
        }
        if (e.target.closest('.clickable-artist-link')) {
          e.stopPropagation();
          showArtistDetail({ name: track.artist });
          return;
        }
        if (e.target.closest('.clickable-album-link')) {
          e.stopPropagation();
          showAlbumDetail({ title: track.album, artist: track.artist, artwork: track.artwork });
          return;
        }
        if (State.currentTrack && State.currentTrack.id === track.id) {
          togglePlayPause();
          return;
        }
        State.currentPlayingContext = { type: 'playlist', id: playlist.id, title: playlist.title };
        State.queue = [...filtered];
        State.queueIndex = index;
        renderQueueList();
        playFullTrack(track);
        addRecentItem(track);
      });

      row.addEventListener('contextmenu', (e) => {
        openTrackContextMenu(e, track);
      });

      tbody.appendChild(row);
    });
  };

  renderPlaylistRows();
  container.querySelector('#playlist-filter-input')?.addEventListener('input', (e) => {
    playlistFilterQuery = e.target.value || '';
    renderPlaylistRows();
  });
  container.querySelector('#playlist-sort-select')?.addEventListener('change', (e) => {
    playlistSortMode = e.target.value || 'custom';
    renderPlaylistRows();
  });
  if (window.SpotifyParity && typeof window.SpotifyParity.enhancePlaylistDetail === 'function') {
    window.SpotifyParity.enhancePlaylistDetail({
      container,
      playlist,
      tracks,
      isCustom,
      renderPlaylistRows,
      getFilter: () => playlistFilterQuery,
      getSort: () => playlistSortMode
    });
  }
}

function showLibraryDetail(pushHistory = true) {
  if (pushHistory && typeof NavHistory !== 'undefined') {
    NavHistory.push({ type: 'library' });
  }

  logUbiEvent('hitLibraryDetail', `tracks=${State.libraryTracks.length}`);

  const container = document.getElementById('drilldown-content-container');
  const titleElem = document.getElementById('drilldown-title');
  if (!container || !titleElem) return;

  const isPlayingThis = State.currentPlayingContext && State.currentPlayingContext.id === 'user_library' && State.isPlaying;
  const userName = State.currentUser ? State.currentUser.username : 'User';

  titleElem.textContent = 'Liked Songs';
  switchView('drilldown');

  container.innerHTML = `
    <div class="library-hero-gradient">
      <div class="library-heart-artwork">
        <svg width="64" height="64" viewBox="0 0 24 24" fill="#ffffff">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
        </svg>
      </div>
      <div style="display:flex; flex-direction:column; gap:6px;">
        <span style="font-size:0.75rem; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:rgba(255,255,255,0.8);">Playlist</span>
        <h1 style="font-size:clamp(2rem, 5vw, 3.2rem); font-weight:900; line-height:1.05; margin:0; color:#fff;">Liked Songs</h1>
        <div style="font-size:0.9rem; color:rgba(255,255,255,0.85); display:flex; align-items:center; gap:8px; margin-top:4px;">
          <span style="font-weight:700; color:#fff;">${userName}</span>
          <span>•</span>
          <span>${State.libraryTracks.length} saved songs</span>
        </div>
        <div style="display:flex; align-items:center; gap:16px; margin-top:16px;">
          <button class="album-header-play-btn library-main-play-btn" style="width:56px; height:56px; border-radius:50%; background:var(--spotify-green); border:none; display:flex; align-items:center; justify-content:center; cursor:pointer; box-shadow:0 8px 16px rgba(0,0,0,0.3); transition: transform 0.2s, background 0.2s;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="#000">
              <path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/>
            </svg>
          </button>
          <button class="chat-action-btn secondary" id="btn-lib-open-chat" style="background:rgba(255,255,255,0.15); border:none; color:#fff; padding:10px 20px; border-radius:500px; font-weight:700; font-size:0.85rem; cursor:pointer;">
            + Add Songs via Chat
          </button>
          <button class="album-back-btn" id="btn-library-back" style="background:transparent; border:1px solid rgba(255,255,255,0.3); color:#fff; padding:8px 18px; border-radius:20px; font-size:0.85rem; font-weight:600; cursor:pointer;">
            &larr; Back
          </button>
        </div>
      </div>
    </div>

    ${State.libraryTracks.length === 0 ? `
      <div style="text-align:center; padding: 48px 20px; color:var(--spotify-subdued);">
        <h3 style="color:#fff; font-size:1.2rem; margin-bottom:8px;">Your library is currently empty</h3>
        <p style="font-size:0.9rem; max-width:420px; margin:0 auto 20px auto;">Save songs using the heart icon on any song, or use our Chat Importer to paste lists of your favorite tracks!</p>
        <button class="feedback-submit-btn" id="btn-empty-lib-chat" style="margin:0 auto; padding:10px 24px;">Import Songs Now</button>
      </div>
    ` : `
      <table class="full-tracklist-table">
        <thead>
          <tr>
            <th style="width:40px; text-align:center;">#</th>
            <th>Title</th>
            <th>Album</th>
            <th style="width:40px; text-align:center;">Like</th>
            <th style="width:80px; text-align:right;">Duration</th>
          </tr>
        </thead>
        <tbody id="library-tracks-tbody"></tbody>
      </table>
    `}
  `;

  const playBtn = container.querySelector('.library-main-play-btn');
  if (playBtn) {
    playBtn.onclick = () => {
      if (State.libraryTracks.length > 0) {
        State.currentPlayingContext = { type: 'library', id: 'user_library', title: 'Liked Songs' };
        playAllSongs(State.libraryTracks);
      } else {
        playAllSongs(CURATED_TRACKS);
      }
    };
  }

  const chatBtn = container.querySelector('#btn-lib-open-chat');
  if (chatBtn) chatBtn.onclick = openChatModal;

  const emptyChatBtn = container.querySelector('#btn-empty-lib-chat');
  if (emptyChatBtn) emptyChatBtn.onclick = openChatModal;

  const backBtn = container.querySelector('#btn-library-back');
  if (backBtn) backBtn.onclick = () => NavHistory.back();

  const tbody = container.querySelector('#library-tracks-tbody');
  if (tbody) {
    State.libraryTracks.forEach((track, index) => {
      const isCurrent = State.currentTrack && State.currentTrack.id === track.id;
      const row = document.createElement('tr');
      row.className = `full-table-row ${isCurrent ? 'active' : ''}`;
      row.innerHTML = `
        <td style="text-align:center; color:var(--spotify-subdued);">${index + 1}</td>
        <td>
          <div style="display:flex; align-items:center; gap:12px;">
            <img src="${track.artwork || ''}" style="width:40px; height:40px; border-radius:4px; object-fit:cover;" loading="lazy">
            <div>
              <div class="table-song-title" style="font-weight:600; color:${isCurrent ? 'var(--spotify-green)' : 'var(--spotify-white)'};">${track.name}</div>
              <div style="font-size:0.8rem; color:var(--spotify-subdued);" class="clickable-artist-link">${track.artist}</div>
            </div>
          </div>
        </td>
        <td style="color:var(--spotify-subdued);">
          <span class="clickable-album-link">${track.album || 'Single'}</span>
        </td>
        <td style="text-align:center;">
          <button class="track-heart-btn liked" title="Remove from Library">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
            </svg>
          </button>
        </td>
        <td style="text-align:right; color:var(--spotify-subdued); font-variant-numeric:tabular-nums;">${track.durationFormatted || '3:20'}</td>
      `;

      row.addEventListener('click', (e) => {
        if (e.target.closest('.track-heart-btn')) {
          e.stopPropagation();
          removeTrackFromLibrary(track.id);
          showLibraryDetail(false);
          return;
        }
        if (e.target.closest('.clickable-artist-link')) {
          e.stopPropagation();
          showArtistDetail({ name: track.artist });
          return;
        }
        if (e.target.closest('.clickable-album-link')) {
          e.stopPropagation();
          showAlbumDetail({ title: track.album, artist: track.artist, artwork: track.artwork });
          return;
        }
        if (State.currentTrack && State.currentTrack.id === track.id) {
          togglePlayPause();
          return;
        }
        State.currentPlayingContext = { type: 'library', id: 'user_library', title: 'Liked Songs' };
        State.queue = [...State.libraryTracks];
        State.queueIndex = index;
        renderQueueList();
        playFullTrack(track);
        addRecentItem(track);
      });

      tbody.appendChild(row);
    });
  }
  if (window.SpotifyParity && typeof window.SpotifyParity.enhanceLibraryDetail === 'function') {
    window.SpotifyParity.enhanceLibraryDetail(container);
  }
}

function renderShelf(sectionId, gridId, items, isCircle, onClick) {
  const section = document.getElementById(sectionId);
  const grid = document.getElementById(gridId);
  if (!section || !grid) return;

  if (items.length === 0) {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'block';
  grid.innerHTML = '';

  items.slice(0, 8).forEach(item => {
    const title = item.name || item.title;
    const sub = item.genre || `${item.year || ''} ${item.artist || item.curator || ''}`;
    const img = item.image || item.artwork;
    const isPlayingThis = (State.currentPlayingContext && State.currentPlayingContext.id === item.id && State.isPlaying) ||
                          (State.currentTrack && State.currentTrack.id === item.id && State.isPlaying);

    const card = document.createElement('div');
    card.className = 'shelf-card';
    card.setAttribute('data-id', item.id || '');
    card.innerHTML = `
      <div class="shelf-card-art-box ${isCircle ? 'circle' : ''}">
        <img class="shelf-card-art" src="${img}" alt="${title}" loading="lazy" decoding="async">
      </div>
      <div class="shelf-card-title">${title}</div>
      <div class="shelf-card-desc">${sub}</div>
      <button class="card-floating-play-btn ${isPlayingThis ? 'is-active' : ''}" title="Play ${title}" aria-label="Play ${title}">
        <svg viewBox="0 0 24 24"><path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
      </button>
    `;

    // Dedicated Green Play Button Click Handler
    const playBtn = card.querySelector('.card-floating-play-btn');
    if (playBtn) {
      playBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        addRecentItem(item);
        if (item.type === 'album' || sectionId === 'shelf-albums-section') {
          playAlbum(item);
        } else if (item.type === 'playlist' || sectionId === 'shelf-playlists-section') {
          playPlaylist(item);
        } else if (item.type === 'artist' || isCircle || sectionId === 'shelf-artists-section') {
          playArtist(item);
        } else {
          onClick(item);
        }
      });
    }

    card.addEventListener('click', () => onClick(item));
    grid.appendChild(card);
  });
}

function renderDrilldownResults(category) {
  const container = document.getElementById('drilldown-content-container');
  const titleElem = document.getElementById('drilldown-title');
  if (!container || !titleElem) return;

  container.innerHTML = '';
  const { tracks, artists, albums, playlists } = State.currentSearchResults;

  if (category === 'tracks' || category === 'youtube' || category === 'hindi') {
    let listToRender = tracks.length > 0 ? tracks : CURATED_TRACKS;
    if (category === 'youtube') {
      const ytList = tracks.filter(t => t.youtubeId);
      listToRender = ytList.length > 0 ? ytList : listToRender;
      titleElem.textContent = `▶️ YouTube Music (${listToRender.length})`;
    } else if (category === 'hindi') {
      const hindiList = tracks.filter(t => {
        const combined = `${t.name} ${t.artist} ${t.album || ''}`.toLowerCase();
        return /[\u0900-\u097F]/.test(combined) || 
          /hindi|bollywood|arijit|shreya|atif|neha|jubin|badshah|sonu|kumarsanu|udit|kishore|lata|sidhu|punjabi|mohit/i.test(combined);
      });
      listToRender = hindiList.length > 0 ? hindiList : listToRender;
      titleElem.textContent = `🇮🇳 Hindi & Bollywood Songs (${listToRender.length})`;
    } else {
      titleElem.textContent = `Songs (${listToRender.length})`;
    }
    const table = document.createElement('table');
    table.className = 'full-tracklist-table';
    table.innerHTML = `
      <thead>
        <tr>
          <th style="width:40px; text-align:center;">#</th>
          <th>Title</th>
          <th>Album</th>
          <th style="width:80px; text-align:right;">Duration</th>
          <th style="width:40px; text-align:center;"></th>
        </tr>
      </thead>
      <tbody></tbody>
    `;
    const tbody = table.querySelector('tbody');

    listToRender.forEach((track, index) => {
      const isCurrent = State.currentTrack && State.currentTrack.id === track.id;
      const row = document.createElement('tr');
      row.className = `full-table-row ${isCurrent ? 'active' : ''}`;
      row.innerHTML = `
        <td style="text-align:center; color:var(--spotify-subdued);">${index + 1}</td>
        <td>
          <div style="display:flex; align-items:center; gap:12px;">
            <img src="${track.artwork}" style="width:40px; height:40px; border-radius:4px; object-fit:cover;" loading="lazy" decoding="async">
            <div>
              <div class="table-song-title" style="font-weight:600; color:${isCurrent ? 'var(--spotify-green)' : 'var(--spotify-white)'};">${track.name}</div>
              <div style="font-size:0.8rem; color:var(--spotify-subdued);" class="clickable-artist-link">${track.artist}</div>
            </div>
          </div>
        </td>
        <td style="color:var(--spotify-subdued);">
          <span class="clickable-album-link">${track.album || 'Single'}</span>
        </td>
        <td style="text-align:right; color:var(--spotify-subdued); font-variant-numeric:tabular-nums;">${track.durationFormatted}</td>
        <td style="text-align:center;">
          <button class="track-more-btn" title="More options" aria-label="More options">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="5" cy="12" r="2"></circle>
              <circle cx="12" cy="12" r="2"></circle>
              <circle cx="19" cy="12" r="2"></circle>
            </svg>
          </button>
        </td>
      `;

      row.addEventListener('click', (e) => {
        if (e.target.closest('.track-more-btn')) {
          e.stopPropagation();
          openTrackContextMenu(e, track);
          return;
        }
        if (e.target.closest('.clickable-artist-link')) {
          e.stopPropagation();
          showArtistDetail({ name: track.artist });
          return;
        }
        if (e.target.closest('.clickable-album-link')) {
          e.stopPropagation();
          showAlbumDetail({ title: track.album, artist: track.artist, artwork: track.artwork });
          return;
        }
        if (State.currentTrack && State.currentTrack.id === track.id) {
          togglePlayPause();
          return;
        }
        playFullTrack(track);
        addRecentItem(track);
      });

      row.addEventListener('pointerenter', () => scheduleHoverPrefetch(track));
      row.addEventListener('contextmenu', (e) => {
        openTrackContextMenu(e, track);
      });

      tbody.appendChild(row);
    });

    container.appendChild(table);
  } else if (category === 'artists') {
    const list = artists.length > 0 ? artists : CURATED_ARTISTS;
    titleElem.textContent = `Artists (${list.length})`;
    const grid = document.createElement('div');
    grid.className = 'shelf-cards-grid';
    list.forEach(a => {
      const isPlayingThis = State.currentPlayingContext && State.currentPlayingContext.id === a.id && State.isPlaying;
      const card = document.createElement('div');
      card.className = 'shelf-card';
      card.setAttribute('data-id', a.id);
      card.innerHTML = `
        <div class="shelf-card-art-box circle">
          <img class="shelf-card-art" src="${a.image}" alt="${a.name}" loading="lazy">
        </div>
        <div class="shelf-card-title">${a.name}</div>
        <div class="shelf-card-desc">${a.genre || 'Artist'}</div>
        <button class="card-floating-play-btn ${isPlayingThis ? 'is-active' : ''}" title="Play ${a.name}" aria-label="Play ${a.name}">
          <svg viewBox="0 0 24 24"><path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
        </button>
      `;

      const playBtn = card.querySelector('.card-floating-play-btn');
      if (playBtn) {
        playBtn.onclick = (e) => {
          e.stopPropagation();
          playArtist(a);
        };
      }

      card.addEventListener('click', () => {
        showArtistDetail(a);
      });
      grid.appendChild(card);
    });
    container.appendChild(grid);
  } else if (category === 'albums') {
    const list = albums.length > 0 ? albums : CURATED_ALBUMS;
    titleElem.textContent = `Albums (${list.length})`;
    const grid = document.createElement('div');
    grid.className = 'shelf-cards-grid';
    list.forEach(al => {
      const isPlayingThis = State.currentPlayingContext && State.currentPlayingContext.id === al.id && State.isPlaying;
      const card = document.createElement('div');
      card.className = 'shelf-card';
      card.setAttribute('data-id', al.id);
      card.innerHTML = `
        <div class="shelf-card-art-box">
          <img class="shelf-card-art" src="${al.artwork || al.image}" alt="${al.title}" loading="lazy">
        </div>
        <div class="shelf-card-title">${al.title}</div>
        <div class="shelf-card-desc">${al.year || ''} • ${al.artist}</div>
        <button class="card-floating-play-btn ${isPlayingThis ? 'is-active' : ''}" title="Play ${al.title}" aria-label="Play ${al.title}">
          <svg viewBox="0 0 24 24"><path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
        </button>
      `;

      const playBtn = card.querySelector('.card-floating-play-btn');
      if (playBtn) {
        playBtn.onclick = (e) => {
          e.stopPropagation();
          playAlbum(al);
        };
      }

      card.onclick = () => showAlbumDetail(al);
      grid.appendChild(card);
    });
    container.appendChild(grid);
  } else if (category === 'playlists') {
    const list = playlists.length > 0 ? playlists : CURATED_PLAYLISTS;
    titleElem.textContent = `Playlists (${list.length})`;
    const grid = document.createElement('div');
    grid.className = 'shelf-cards-grid';
    list.forEach(p => {
      const isPlayingThis = State.currentPlayingContext && State.currentPlayingContext.id === p.id && State.isPlaying;
      const card = document.createElement('div');
      card.className = 'shelf-card';
      card.setAttribute('data-id', p.id);
      card.innerHTML = `
        <div class="shelf-card-art-box">
          <img class="shelf-card-art" src="${p.artwork || p.image}" alt="${p.title}" loading="lazy">
        </div>
        <div class="shelf-card-title">${p.title}</div>
        <div class="shelf-card-desc">${p.curator || 'Playlist'}</div>
        <button class="card-floating-play-btn ${isPlayingThis ? 'is-active' : ''}" title="Play ${p.title}" aria-label="Play ${p.title}">
          <svg viewBox="0 0 24 24"><path d="${isPlayingThis ? 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' : 'M8 5v14l11-7z'}"/></svg>
        </button>
      `;

      const playBtn = card.querySelector('.card-floating-play-btn');
      if (playBtn) {
        playBtn.onclick = (e) => {
          e.stopPropagation();
          playPlaylist(p);
        };
      }

      card.onclick = () => showPlaylistDetail(p);
      grid.appendChild(card);
    });
    container.appendChild(grid);
  } else if (category === 'podcasts') {
    const q = (State.query && State.query.trim()) ? State.query.trim() : 'technology music podcast';
    titleElem.textContent = 'Podcasts & Shows';
    container.innerHTML = `<div style="padding:28px 0; color:var(--spotify-subdued);">Loading podcasts &amp; shows...</div>`;
    fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=podcast&entity=podcast&limit=12`)
      .then(r => r.ok ? r.json() : { results: [] })
      .then(data => {
        const podcasts = (data.results || []).map(p => ({
          id: `pod-${p.collectionId || Math.random()}`,
          title: p.collectionName || p.trackName || 'Podcast Show',
          artist: p.artistName || 'Podcast Host',
          genre: p.primaryGenreName || 'Podcast',
          artwork: (p.artworkUrl600 || p.artworkUrl100 || 'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?w=400&auto=format&fit=crop&q=80'),
          feedUrl: p.feedUrl || ''
        }));
        container.innerHTML = '';
        const grid = document.createElement('div');
        grid.className = 'shelf-cards-grid';
        const items = podcasts.length > 0 ? podcasts : CURATED_PLAYLISTS.slice(0, 4).map(pl => ({
          id: pl.id,
          title: pl.title,
          artist: 'Featured Audio Show',
          genre: 'Show',
          artwork: pl.artwork
        }));
        items.forEach(pod => {
          const card = document.createElement('div');
          card.className = 'shelf-card';
          card.innerHTML = `
            <div class="shelf-card-art-box"><img class="shelf-card-art" src="${escapeHtml(pod.artwork)}" alt="${escapeHtml(pod.title)}" loading="lazy"></div>
            <div class="shelf-card-title">${escapeHtml(pod.title)}</div>
            <div class="shelf-card-desc">${escapeHtml(pod.artist)} • ${escapeHtml(pod.genre)}</div>
          `;
          card.onclick = () => {
            const input = document.getElementById('search-input');
            if (input) input.value = pod.title;
            State.activeCategory = 'all';
            executeSearch(pod.title);
          };
          grid.appendChild(card);
        });
        container.appendChild(grid);
      })
      .catch(() => {
        container.innerHTML = `<div style="padding:28px 0; color:var(--spotify-subdued);">Could not load podcasts right now.</div>`;
      });
  }
}

function setCategoryFilter(category) {
  State.activeCategory = category;
  document.querySelectorAll('.filter-chip').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.category === category);
  });

  if (category === 'youtube' && (!State.query || State.query.trim() === '')) {
    const input = document.getElementById('search-input');
    if (input) {
      input.value = 'Trending Music Hits';
      State.query = 'Trending Music Hits';
      executeSearch('Trending Music Hits');
      return;
    }
  } else if (category === 'hindi' && (!State.query || State.query.trim() === '')) {
    const input = document.getElementById('search-input');
    if (input) {
      input.value = 'Bollywood Hindi Hits';
      State.query = 'Bollywood Hindi Hits';
      executeSearch('Bollywood Hindi Hits');
      return;
    }
  }

  if (category === 'all') {
    renderOverviewResults();
    switchView('results');
  } else {
    renderDrilldownResults(category);
    switchView('drilldown');
  }
  logUbiEvent('hitFilterChip', `category=${category}`);
}

// ==========================================================================
// 6. INITIALIZATION & UI CONTROLS
// ==========================================================================

function initVoiceSearch() {
  const micBtn = document.getElementById('btn-search-mic');
  const searchInput = document.getElementById('search-input');
  if (!micBtn || !searchInput) return;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    micBtn.title = "Voice search not supported in this browser";
    micBtn.addEventListener('click', () => {
      alert("Voice Search (Web Speech API) is not supported in this browser. Please use Google Chrome or Microsoft Edge, or voice search in the Android app!");
    });
    return;
  }

  let recognition = null;
  let isListening = false;

  try {
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'hi-IN'; // Recognizes both Hindi (Devanagari) & English seamlessly
  } catch (err) {
    console.warn("SpeechRecognition initialization failed:", err);
    return;
  }

  recognition.onstart = () => {
    isListening = true;
    micBtn.classList.add('listening');
    micBtn.setAttribute('title', 'Listening... speak Hindi or English');
    searchInput.placeholder = '🎤 Listening... बोलिए (Speak now)';
  };

  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }
    if (transcript.trim()) {
      searchInput.value = transcript;
      const clearBtn = document.getElementById('search-clear-btn');
      if (clearBtn) clearBtn.classList.add('visible');
      const hint = document.getElementById('search-shortcut-hint');
      if (hint) hint.style.display = 'none';

      if (event.results[0].isFinal || event.results[event.results.length - 1].isFinal) {
        onSearchInput({ target: searchInput });
        executeSearch(transcript.trim());
      }
    }
  };

  recognition.onerror = (event) => {
    console.warn("Speech recognition error:", event.error);
    isListening = false;
    micBtn.classList.remove('listening');
    micBtn.setAttribute('title', 'Voice Search (Speak in Hindi or English)');
    searchInput.placeholder = 'What do you want to play?';
    if (event.error === 'not-allowed') {
      alert("Microphone permission was denied. Please allow microphone access in your browser settings to search by voice.");
    }
  };

  recognition.onend = () => {
    isListening = false;
    micBtn.classList.remove('listening');
    micBtn.setAttribute('title', 'Voice Search (Speak in Hindi or English)');
    searchInput.placeholder = 'What do you want to play?';
    if (searchInput.value.trim() && searchInput.value.trim() !== State.query) {
      onSearchInput({ target: searchInput });
      executeSearch(searchInput.value.trim());
    }
  };

  micBtn.addEventListener('click', () => {
    if (isListening) {
      try { recognition.stop(); } catch (e) {}
    } else {
      try {
        recognition.start();
      } catch (err) {
        console.warn("Recognition start failed:", err);
      }
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  renderBrowseAll();
  renderQueueList();
  initVoiceSearch();

  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', onSearchInput);
  }

  const clearBtn = document.getElementById('search-clear-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      onSearchInput({ target: searchInput });
      searchInput.focus();
    });
  }

  const clearRecentsBtn = document.getElementById('btn-clear-recents');
  if (clearRecentsBtn) {
    clearRecentsBtn.addEventListener('click', () => {
      State.recentSearches = [];
      saveRecentSearches();
      renderRecentSearches();
    });
  }

  document.querySelectorAll('.filter-chip').forEach(btn => {
    btn.addEventListener('click', () => setCategoryFilter(btn.dataset.category));
  });

  const seeAllSongs = document.getElementById('btn-see-all-songs');
  if (seeAllSongs) {
    seeAllSongs.addEventListener('click', () => setCategoryFilter('tracks'));
  }

  // PLAY ALL BUTTONS ("listen to all songs" continuously!)
  const btnPlayAllFeatured = document.getElementById('btn-play-all-featured');
  if (btnPlayAllFeatured) {
    btnPlayAllFeatured.addEventListener('click', () => playAllSongs(CURATED_TRACKS));
  }

  const btnPlayAllHomePlaylists = document.getElementById('btn-play-all-home-playlists');
  if (btnPlayAllHomePlaylists) {
    btnPlayAllHomePlaylists.addEventListener('click', () => playAllPlaylists());
  }

  const btnSeeAllHomePlaylists = document.getElementById('btn-see-all-home-playlists');
  if (btnSeeAllHomePlaylists) {
    btnSeeAllHomePlaylists.addEventListener('click', () => {
      setCategoryFilter('playlists');
      const chips = document.getElementById('filter-chips-bar');
      if (chips) chips.classList.add('visible');
    });
  }

  const navBtnPlaylists = document.getElementById('nav-btn-playlists');
  if (navBtnPlaylists) {
    navBtnPlaylists.addEventListener('click', () => {
      setActiveNav('playlists');
      setCategoryFilter('playlists');
      const chips = document.getElementById('filter-chips-bar');
      if (chips) chips.classList.add('visible');
    });
  }

  const btnPlayAllSongs = document.getElementById('btn-play-all-songs');
  if (btnPlayAllSongs) {
    btnPlayAllSongs.addEventListener('click', () => playAllSongs(State.currentSearchResults.tracks));
  }

  const btnPlayAllDrilldown = document.getElementById('btn-play-all-drilldown');
  if (btnPlayAllDrilldown) {
    btnPlayAllDrilldown.addEventListener('click', () => {
      const { tracks, albums, playlists } = State.currentSearchResults;
      if (State.activeCategory === 'tracks') {
        playAllSongs(tracks);
      } else if (State.activeCategory === 'albums') {
        const list = albums.length > 0 ? albums : CURATED_ALBUMS;
        if (list.length > 0) playAlbum(list[0]);
      } else if (State.activeCategory === 'playlists') {
        playAllPlaylists();
      } else {
        playAllSongs(tracks);
      }
    });
  }

  document.querySelectorAll('[data-see-all]').forEach(link => {
    link.addEventListener('click', (e) => {
      const cat = e.currentTarget.getAttribute('data-see-all');
      if (cat) {
        setCategoryFilter(cat);
      }
    });
  });

  // Player controls
  const mainPlayBtn = document.getElementById('btn-main-play');
  if (mainPlayBtn) mainPlayBtn.addEventListener('click', togglePlayPause);

  const prevBtn = document.getElementById('btn-prev-track');
  if (prevBtn) prevBtn.addEventListener('click', playPrevTrack);

  const nextBtn = document.getElementById('btn-next-track');
  if (nextBtn) nextBtn.addEventListener('click', playNextTrack);

  const shuffleBtn = document.getElementById('btn-shuffle');
  if (shuffleBtn) {
    shuffleBtn.addEventListener('click', async () => {
      if (State.shuffleMode === 'off') {
        State.shuffleMode = 'shuffle';
        State.isShuffle = true;
        shuffleBtn.classList.remove('is-smart');
        shuffleBtn.style.color = 'var(--spotify-green)';
        shuffleBtn.title = 'Shuffle On (Click for Smart Shuffle)';
        showFloatingToast('Shuffle On');
      } else if (State.shuffleMode === 'shuffle') {
        State.shuffleMode = 'smart';
        State.isShuffle = true;
        shuffleBtn.classList.add('is-smart');
        shuffleBtn.style.color = 'var(--spotify-green)';
        shuffleBtn.title = 'Smart Shuffle On (Click to turn off)';
        showFloatingToast('Smart Shuffle On • Adding recommendations');
        if (State.currentTrack) {
          const recs = await fetchRadioRecommendations(State.currentTrack, 5);
          const existingIds = new Set(State.queue.map(t => t.id));
          const fresh = recs.filter(r => !existingIds.has(r.id));
          if (fresh.length > 0) {
            fresh.forEach(r => { r._isSmartRec = true; });
            State.queue.splice(Math.min(State.queue.length, State.queueIndex + 1), 0, ...fresh);
            renderQueueList();
          }
        }
      } else {
        State.shuffleMode = 'off';
        State.isShuffle = false;
        shuffleBtn.classList.remove('is-smart');
        shuffleBtn.style.color = 'var(--spotify-subdued)';
        shuffleBtn.title = 'Shuffle Off';
        State.queue = State.queue.filter(t => !t._isSmartRec);
        if (State.queueIndex >= State.queue.length) State.queueIndex = 0;
        renderQueueList();
        showFloatingToast('Shuffle Off');
      }
      logUbiEvent('hitShuffleToggle', `mode=${State.shuffleMode}`);
    });
  }

  const repeatBtn = document.getElementById('btn-repeat');
  if (repeatBtn) {
    repeatBtn.addEventListener('click', () => {
      if (State.repeatMode === 'off') {
        State.repeatMode = 'all';
        repeatBtn.classList.remove('repeat-one');
        repeatBtn.style.color = 'var(--spotify-green)';
        repeatBtn.title = 'Repeat All (click for Repeat One)';
        showFloatingToast('Repeat All');
      } else if (State.repeatMode === 'all') {
        State.repeatMode = 'one';
        repeatBtn.classList.add('repeat-one');
        repeatBtn.style.color = 'var(--spotify-green)';
        repeatBtn.title = 'Repeat One (click to turn off)';
        showFloatingToast('Repeat One');
      } else {
        State.repeatMode = 'off';
        repeatBtn.classList.remove('repeat-one');
        repeatBtn.style.color = 'var(--spotify-subdued)';
        repeatBtn.title = 'Repeat Off';
        showFloatingToast('Repeat Off');
      }
      logUbiEvent('hitRepeatToggle', `mode=${State.repeatMode}`);
    });
  }

  const playerHeart = document.getElementById('player-heart-btn');
  if (playerHeart) {
    playerHeart.addEventListener('click', () => {
      if (State.currentTrack) toggleLikeTrack(State.currentTrack.id);
    });
  }

  const playerArtistEl = document.getElementById('player-track-artist');
  if (playerArtistEl) {
    playerArtistEl.classList.add('clickable-artist-link');
    playerArtistEl.addEventListener('click', () => {
      if (State.currentTrack && State.currentTrack.artist) {
        showArtistDetail({ name: State.currentTrack.artist });
      }
    });
  }

  // Smooth interactive seekbar scrubber (Click + Drag / Touch scrub)
  const timelineBar = document.getElementById('timeline-bar');
  const timelineFill = document.getElementById('timeline-fill');
  const timelineHandle = document.getElementById('timeline-handle');
  const timeCurr = document.getElementById('player-current-time');

  function updateTimelineScrubber(e) {
    if (!timelineBar) return 0;
    const rect = timelineBar.getBoundingClientRect();
    const pos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const pct = pos * 100;
    if (timelineFill) timelineFill.style.width = `${pct}%`;
    if (timelineHandle) timelineHandle.style.left = `${pct}%`;

    const progress = getPlaybackProgress();
    const duration = progress ? progress.duration : (State.currentTrack ? State.currentTrack.duration : 180);
    if (timeCurr) timeCurr.textContent = formatDuration(pos * duration);
    return pos;
  }

  function commitSeek(pos) {
    const progress = getPlaybackProgress();
    const dur = progress ? progress.duration : (State.currentTrack ? State.currentTrack.duration : 180);
    const targetTime = pos * dur;

    if (State.activeEngine === 'youtube' && ytPlayer && ytReady && typeof ytPlayer.seekTo === 'function') {
      ytPlayer.seekTo(targetTime, true);
    } else if (State.activeEngine === 'audio') {
      const audio = document.getElementById('audio-engine');
      if (audio && audio.duration) {
        audio.currentTime = targetTime;
      }
    } else {
      if (ytPlayer && ytReady && typeof ytPlayer.seekTo === 'function') {
        ytPlayer.seekTo(targetTime, true);
      }
      const audio = document.getElementById('audio-engine');
      if (audio && audio.duration) {
        audio.currentTime = targetTime;
      }
    }
    logUbiEvent('hitSeekTrack', `${formatDuration(targetTime)} (${Math.round(pos * 100)}%)`);
  }

  if (timelineBar) {
    timelineBar.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      isSeekingTimeline = true;
      timelineBar.classList.add('is-dragging');
      if (typeof timelineBar.setPointerCapture === 'function') {
        try { timelineBar.setPointerCapture(e.pointerId); } catch (_) {}
      }
      updateTimelineScrubber(e);
    });

    timelineBar.addEventListener('pointermove', (e) => {
      if (!isSeekingTimeline) return;
      e.preventDefault();
      updateTimelineScrubber(e);
    });

    const finishTimelineSeek = (e) => {
      if (!isSeekingTimeline) return;
      const finalPos = updateTimelineScrubber(e);
      commitSeek(finalPos);
      timelineBar.classList.remove('is-dragging');
      if (typeof timelineBar.releasePointerCapture === 'function') {
        try { timelineBar.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      setTimeout(() => { isSeekingTimeline = false; }, 80);
    };

    timelineBar.addEventListener('pointerup', finishTimelineSeek);
    timelineBar.addEventListener('pointercancel', finishTimelineSeek);
  }

  // Smooth interactive volume scrubber & Mute Toggle
  const volumeBar = document.getElementById('volume-bar');
  const volumeFill = document.getElementById('volume-fill');
  const volumeHandle = document.getElementById('volume-handle');
  const muteBtn = document.getElementById('btn-mute');

  let currentVolume = 0.8;
  let lastNonZeroVolume = 0.8;
  let isMuted = false;

  function setPlayerVolume(val) {
    val = Math.max(0, Math.min(1, val));
    currentVolume = val;
    isMuted = val === 0;
    const pct = val * 100;
    if (volumeFill) volumeFill.style.width = `${pct}%`;
    if (volumeHandle) volumeHandle.style.left = `${pct}%`;

    if (ytPlayer && ytReady && typeof ytPlayer.setVolume === 'function') {
      ytPlayer.setVolume(pct);
    }
    const audio = document.getElementById('audio-engine');
    if (audio) {
      audio.volume = val;
    }

    if (muteBtn) {
      const iconPath = muteBtn.querySelector('svg path');
      if (iconPath) {
        if (isMuted) {
          iconPath.setAttribute('d', 'M4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z');
          muteBtn.style.color = 'var(--spotify-subdued)';
          muteBtn.title = 'Unmute';
        } else if (val < 0.5) {
          iconPath.setAttribute('d', 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z');
          muteBtn.style.color = 'var(--spotify-white)';
          muteBtn.title = 'Mute';
        } else {
          iconPath.setAttribute('d', 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z');
          muteBtn.style.color = 'var(--spotify-white)';
          muteBtn.title = 'Mute';
        }
      }
    }
    return val;
  }

  function updateVolumeScrubber(e) {
    if (!volumeBar) return 0.8;
    const rect = volumeBar.getBoundingClientRect();
    const val = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    if (val > 0) lastNonZeroVolume = val;
    setPlayerVolume(val);
    return val;
  }

  if (muteBtn) {
    muteBtn.addEventListener('click', () => {
      if (isMuted || currentVolume === 0) {
        setPlayerVolume(lastNonZeroVolume > 0 ? lastNonZeroVolume : 0.8);
        showFloatingToast('Sound Unmuted');
      } else {
        lastNonZeroVolume = currentVolume > 0 ? currentVolume : 0.8;
        setPlayerVolume(0);
        showFloatingToast('Muted');
      }
    });
  }

  if (volumeBar) {
    volumeBar.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      isSeekingVolume = true;
      volumeBar.classList.add('is-dragging');
      if (typeof volumeBar.setPointerCapture === 'function') {
        try { volumeBar.setPointerCapture(e.pointerId); } catch (_) {}
      }
      updateVolumeScrubber(e);
    });

    volumeBar.addEventListener('pointermove', (e) => {
      if (!isSeekingVolume) return;
      e.preventDefault();
      updateVolumeScrubber(e);
    });

    const finishVolumeSeek = (e) => {
      if (!isSeekingVolume) return;
      isSeekingVolume = false;
      volumeBar.classList.remove('is-dragging');
      if (typeof volumeBar.releasePointerCapture === 'function') {
        try { volumeBar.releasePointerCapture(e.pointerId); } catch (_) {}
      }
      updateVolumeScrubber(e);
    };

    volumeBar.addEventListener('pointerup', finishVolumeSeek);
    volumeBar.addEventListener('pointercancel', finishVolumeSeek);
  }

  // Audio engine fallback listeners for time & queue advancement
  const audioEngineEl = document.getElementById('audio-engine');
  if (audioEngineEl) {
    audioEngineEl.addEventListener('play', () => {
      if (typeof window.initWebAudioEQ === 'function') window.initWebAudioEQ();
      if (typeof window.applyAudioDSPSettings === 'function') window.applyAudioDSPSettings();
      State.activeEngine = 'audio';
      State.isPlaying = true;
      updatePlayerUI();
      startYtProgress();
    });
    audioEngineEl.addEventListener('pause', () => {
      if (State.activeEngine === 'audio') {
        State.isPlaying = false;
        updatePlayerUI();
        stopYtProgress();
      }
    });
    audioEngineEl.addEventListener('ended', () => {
      if (State.activeEngine === 'audio') {
        // If track has full YouTube stream available, seamlessly transition to full song
        if (State.currentTrack && State.currentTrack.youtubeId && ytPlayer && ytReady) {
          State.activeEngine = 'youtube';
          try {
            ytPlayer.loadVideoById(State.currentTrack.youtubeId);
            ytPlayer.playVideo();
            return;
          } catch (_) {}
        }
        console.log('Audio track ended, advancing to next song...');
        logUbiEvent('hitTrackEnded', State.currentTrack ? State.currentTrack.name : 'track');
        playNextTrack({ fromEnded: true });
      }
    });
  }

  // Playback Speed Controller
  const speedBtn = document.getElementById('btn-playback-speed');
  if (speedBtn) {
    speedBtn.addEventListener('click', cyclePlaybackSpeed);
    const savedSpeed = parseFloat(localStorage.getItem('pmusic_playback_speed') || '1.0');
    if (!isNaN(savedSpeed) && savedSpeed > 0) {
      currentSpeedIndex = PLAYBACK_SPEEDS.indexOf(savedSpeed);
      if (currentSpeedIndex === -1) currentSpeedIndex = 0;
      setPlaybackSpeed(PLAYBACK_SPEEDS[currentSpeedIndex]);
    }
  }

  // Toggle Mini-Video Player Dock (PiP)
  const btnTogglePip = document.getElementById('btn-toggle-pip');
  const ytDock = document.getElementById('yt-player-dock');
  const btnCloseYtDock = document.getElementById('btn-close-yt-dock');

  if (btnTogglePip && ytDock) {
    btnTogglePip.addEventListener('click', () => {
      ytDock.classList.toggle('visible');
      btnTogglePip.style.color = ytDock.classList.contains('visible') ? 'var(--spotify-green)' : 'var(--spotify-subdued)';
      logUbiEvent('hitToggleMiniPlayer', ytDock.classList.contains('visible'));
    });
  }

  if (btnCloseYtDock && ytDock) {
    btnCloseYtDock.addEventListener('click', () => {
      ytDock.classList.remove('visible');
      if (btnTogglePip) btnTogglePip.style.color = 'var(--spotify-subdued)';
    });
  }

  // Up Next / Queue Drawer Toggle
  const btnToggleQueue = document.getElementById('btn-toggle-queue');
  const queueDrawer = document.getElementById('queue-drawer');
  const btnCloseQueue = document.getElementById('btn-close-queue');

  if (btnToggleQueue && queueDrawer) {
    btnToggleQueue.addEventListener('click', () => {
      queueDrawer.classList.toggle('open');
      btnToggleQueue.style.color = queueDrawer.classList.contains('open') ? 'var(--spotify-green)' : 'var(--spotify-subdued)';
      renderQueueList();
    });
  }

  if (btnCloseQueue && queueDrawer) {
    btnCloseQueue.addEventListener('click', () => {
      queueDrawer.classList.remove('open');
      if (btnToggleQueue) btnToggleQueue.style.color = 'var(--spotify-subdued)';
    });
  }

  // REA Evidence Drawer Toggle
  const btnEvidence = document.getElementById('btn-toggle-evidence');
  const drawer = document.getElementById('evidence-drawer');
  const btnCloseEvidence = document.getElementById('btn-close-evidence');

  if (btnEvidence && drawer) {
    btnEvidence.addEventListener('click', () => drawer.classList.toggle('open'));
  }
  if (btnCloseEvidence && drawer) {
    btnCloseEvidence.addEventListener('click', () => drawer.classList.remove('open'));
  }

  // Live source toggle button
  const liveToggle = document.getElementById('btn-toggle-live');
  if (liveToggle) {
    liveToggle.addEventListener('click', () => {
      State.useLiveSearch = !State.useLiveSearch;
      liveToggle.classList.toggle('active', State.useLiveSearch);
      liveToggle.querySelector('span:last-child').textContent = State.useLiveSearch ? 'Live Music Engine' : 'Curated Offline';
      if (State.query) executeSearch(State.query);
    });
  }

  // Navigation history buttons (Back & Forward)
  const backBtn = document.getElementById('btn-history-back');
  if (backBtn) {
    backBtn.addEventListener('click', () => NavHistory.back());
  }

  const fwdBtn = document.getElementById('btn-history-forward');
  if (fwdBtn) {
    fwdBtn.addEventListener('click', () => NavHistory.forward());
  }

  // Desktop Sidebar Navigation Handlers
  const navBtnHome = document.getElementById('nav-btn-home');
  if (navBtnHome) {
    navBtnHome.addEventListener('click', () => {
      NavHistory.push({ type: 'browse-all' });
      if (searchInput) searchInput.value = '';
      State.query = '';
      switchView('browse-all');
      const chips = document.getElementById('filter-chips-bar');
      if (chips) chips.classList.remove('visible');
      setActiveNav('home');
      const sv = document.getElementById('search-viewport');
      if (sv) sv.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  const navBtnSearch = document.getElementById('nav-btn-search');
  if (navBtnSearch) {
    navBtnSearch.addEventListener('click', () => {
      setActiveNav('search');
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }
    });
  }

  const libraryTitleNav = document.getElementById('library-title-nav');
  if (libraryTitleNav) {
    libraryTitleNav.addEventListener('click', () => {
      showLibraryDetail();
    });
  }

  // Global Keyboard Shortcuts (Ctrl+K or '/' to focus search, L for lyrics, F for fullscreen, Space for play/pause)
  window.addEventListener('keydown', (e) => {
    const isTyping = document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);

    if ((e.ctrlKey && e.key === 'k') || (e.key === '/' && !isTyping)) {
      e.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
    // Spacebar to toggle play/pause when not typing
    if (e.code === 'Space' && !isTyping) {
      e.preventDefault();
      togglePlayPause();
    }
    // L key for Lyrics
    if ((e.key === 'l' || e.key === 'L') && !isTyping && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      toggleLyricsModal();
    }
    // F key for Fullscreen
    if ((e.key === 'f' || e.key === 'F') && !isTyping && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      toggleFullscreen();
    }
    // M key for Mute
    if ((e.key === 'm' || e.key === 'M') && !isTyping && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const muteBtn = document.getElementById('btn-mute');
      if (muteBtn) muteBtn.click();
    }
    // Left/Right arrows for seek
    if (e.key === 'ArrowLeft' && !isTyping) {
      e.preventDefault();
      const prog = getPlaybackProgress();
      if (prog) seekPlaybackToSeconds(Math.max(0, prog.current - 5));
    }
    if (e.key === 'ArrowRight' && !isTyping) {
      e.preventDefault();
      const prog = getPlaybackProgress();
      if (prog) seekPlaybackToSeconds(Math.min(prog.duration, prog.current + 5));
    }
    // Q key for Play Queue
    if ((e.key === 'q' || e.key === 'Q') && !isTyping && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const qBtn = document.getElementById('btn-toggle-queue');
      if (qBtn) qBtn.click();
    }
    // N key for Right-Side Now Playing View Panel
    if ((e.key === 'n' || e.key === 'N') && !isTyping && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      toggleNpvPanel();
    }
    // D key for Audio Devices popover
    if ((e.key === 'd' || e.key === 'D') && !isTyping && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const devBtn = document.getElementById('btn-toggle-devices');
      if (devBtn) devBtn.click();
    }
    // J / K keys for Skip -15s / +15s
    if ((e.key === 'j' || e.key === 'J') && !isTyping && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      skipSeconds(-15);
    }
    if ((e.key === 'k' || e.key === 'K') && !isTyping && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      skipSeconds(15);
    }
    // '?' key toggles Keyboard Shortcuts Modal
    if (e.key === '?' && !isTyping) {
      e.preventDefault();
      const ov = document.getElementById('shortcuts-modal-overlay');
      if (ov && ov.style.display === 'flex') closeShortcutsModal(e);
      else openShortcutsModal();
    }
    // Escape closes all modals, drawers & overlays
    if (e.key === 'Escape') {
      if (typeof closeLyricsModal === 'function') closeLyricsModal(e);
      if (typeof closeChatModal === 'function') closeChatModal(e);
      if (typeof closeAuthModal === 'function') closeAuthModal(e);
      if (typeof closeFeedbackModal === 'function') closeFeedbackModal(e);
      if (typeof closeProfileModal === 'function') closeProfileModal(e);
      if (typeof closeCreatePlaylistModal === 'function') closeCreatePlaylistModal(e);
      if (typeof closeEqualizerModal === 'function') closeEqualizerModal(e);
      if (typeof closeSecurityModal === 'function') closeSecurityModal(e);
      if (typeof closeCreditsModal === 'function') closeCreditsModal(e);
      if (typeof closeShortcutsModal === 'function') closeShortcutsModal(e);
      if (typeof closeWhatsNewModal === 'function') closeWhatsNewModal(e);
      if (typeof closeEditPlaylistModal === 'function') closeEditPlaylistModal(e);
      closeNowPlayingFullscreen(e);
      const qd = document.getElementById('queue-drawer');
      if (qd) qd.classList.remove('open');
      const ed = document.getElementById('evidence-drawer');
      if (ed) ed.classList.remove('open');
      const dp = document.getElementById('devices-popover');
      if (dp) dp.style.display = 'none';
      const sp = document.getElementById('sleep-timer-popover');
      if (sp) sp.style.display = 'none';
      if (typeof window.closeTrackContextMenu === 'function') window.closeTrackContextMenu();
    }
  });

  // Lyrics Modal Event Bindings
  const btnToggleLyrics = document.getElementById('btn-toggle-lyrics');
  if (btnToggleLyrics) btnToggleLyrics.addEventListener('click', toggleLyricsModal);

  const btnCloseLyrics = document.getElementById('btn-close-lyrics-modal');
  if (btnCloseLyrics) btnCloseLyrics.addEventListener('click', closeLyricsModal);

  const lyricsOverlay = document.getElementById('lyrics-modal-overlay');
  if (lyricsOverlay) {
    lyricsOverlay.addEventListener('click', (e) => {
      if (e.target === lyricsOverlay) closeLyricsModal();
    });
  }

  const btnCopyLyrics = document.getElementById('btn-copy-lyrics');
  if (btnCopyLyrics) {
    btnCopyLyrics.addEventListener('click', () => {
      if (State.currentLyrics && (State.currentLyrics.plainLyrics || State.currentLyrics.syncedLyrics)) {
        const text = State.currentLyrics.plainLyrics || State.currentLyrics.syncedLyrics.replace(/\[\d+:\d+\.\d+\]/g, '').trim();
        navigator.clipboard.writeText(text).then(() => {
          showFloatingToast('Lyrics copied to clipboard!');
        }).catch(() => {
          showFloatingToast('Copied to clipboard');
        });
      } else {
        showFloatingToast('No lyrics available to copy');
      }
    });
  }

  // Fullscreen button -> opens Spotify-style immersive Now Playing overlay
  const btnToggleFullscreen = document.getElementById('btn-toggle-fullscreen');
  if (btnToggleFullscreen) btnToggleFullscreen.addEventListener('click', openNowPlayingFullscreen);

  // Feedback Modal Event Bindings
  const btnHeaderFeedback = document.getElementById('btn-header-feedback');
  if (btnHeaderFeedback) btnHeaderFeedback.addEventListener('click', openFeedbackModal);

  const btnSidebarFeedback = document.getElementById('btn-sidebar-feedback');
  if (btnSidebarFeedback) btnSidebarFeedback.addEventListener('click', openFeedbackModal);

  const btnCloseFeedback = document.getElementById('btn-close-feedback-modal');
  if (btnCloseFeedback) btnCloseFeedback.addEventListener('click', closeFeedbackModal);

  const feedbackOverlay = document.getElementById('feedback-modal-overlay');
  if (feedbackOverlay) {
    feedbackOverlay.addEventListener('click', (e) => {
      if (e.target === feedbackOverlay) closeFeedbackModal();
    });
  }

  document.querySelectorAll('.feedback-cat-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.feedback-cat-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      selectedFeedbackCategory = pill.getAttribute('data-cat') || 'General Feedback';
    });
  });

  const feedbackForm = document.getElementById('feedback-form');
  if (feedbackForm) {
    feedbackForm.addEventListener('submit', handleFeedbackSubmit);
  }

  const btnExportAllFeedback = document.getElementById('btn-export-feedback-all');
  if (btnExportAllFeedback) {
    btnExportAllFeedback.addEventListener('click', handleExportAllFeedbackExcel);
  }

  // Chat Importer Modal Event Bindings
  const btnHeaderChat = document.getElementById('btn-header-open-chat');
  if (btnHeaderChat) btnHeaderChat.addEventListener('click', openChatModal);

  const btnSidebarAdd = document.getElementById('btn-sidebar-add-songs');
  if (btnSidebarAdd) btnSidebarAdd.addEventListener('click', openChatModal);

  const btnCloseChat = document.getElementById('btn-close-chat-modal');
  if (btnCloseChat) btnCloseChat.addEventListener('click', closeChatModal);

  const modalOverlay = document.getElementById('chat-modal-overlay');
  if (modalOverlay) {
    modalOverlay.addEventListener('click', (e) => {
      if (e.target === modalOverlay) closeChatModal();
    });
  }

  // Example Chips
  document.querySelectorAll('.chat-example-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const type = chip.getAttribute('data-example');
      const textarea = document.getElementById('chat-song-textarea');
      if (textarea && SAMPLE_INPUTS[type]) {
        textarea.value = SAMPLE_INPUTS[type];
        updateChatInputCounter();
      }
    });
  });

  const btnFillSample = document.getElementById('btn-chat-fill-sample');
  if (btnFillSample) {
    btnFillSample.addEventListener('click', () => {
      const textarea = document.getElementById('chat-song-textarea');
      if (textarea) {
        textarea.value = SAMPLE_INPUTS.lines;
        updateChatInputCounter();
      }
    });
  }

  const btnClearChat = document.getElementById('btn-chat-clear-input');
  if (btnClearChat) {
    btnClearChat.addEventListener('click', () => {
      const textarea = document.getElementById('chat-song-textarea');
      if (textarea) {
        textarea.value = '';
        updateChatInputCounter();
      }
    });
  }

  const chatTextarea = document.getElementById('chat-song-textarea');
  if (chatTextarea) {
    chatTextarea.addEventListener('input', updateChatInputCounter);
  }

  const btnSubmitImport = document.getElementById('btn-chat-submit-import');
  if (btnSubmitImport) {
    btnSubmitImport.addEventListener('click', executeChatImport);
  }

  // Library Toolbar Action Buttons
  const btnLibPlayAll = document.getElementById('btn-library-play-all');
  if (btnLibPlayAll) {
    btnLibPlayAll.addEventListener('click', () => {
      if (State.libraryTracks.length > 0) {
        playAllSongs(State.libraryTracks);
      }
    });
  }

  const btnLibClearAll = document.getElementById('btn-library-clear-all');
  if (btnLibClearAll) {
    btnLibClearAll.addEventListener('click', clearUserLibrary);
  }

  // ==========================================================================
  // CUSTOM USER PLAYLISTS, CONTEXT MENU, SLEEP TIMER & EQUALIZER ENGINES
  // ==========================================================================

  async function loadUserPlaylists() {
    if (State.authToken) {
      try {
        const res = await fetch('/api/user/playlists', {
          headers: { 'Authorization': `Bearer ${State.authToken}` }
        });
        if (res.ok) {
          const data = await res.json();
          State.userPlaylists = data.playlists || [];
          saveUserPlaylistsLocal();
          renderSidebarPlaylists();
          return;
        }
      } catch (e) {
        console.warn('Failed to fetch user playlists from backend:', e);
      }
    }
    try {
      const local = localStorage.getItem('pmusic_user_playlists');
      State.userPlaylists = local ? JSON.parse(local) : [];
    } catch (_) {
      State.userPlaylists = [];
    }
    renderSidebarPlaylists();
  }

  function saveUserPlaylistsLocal() {
    try {
      localStorage.setItem('pmusic_user_playlists', JSON.stringify(State.userPlaylists));
    } catch (_) {}
  }

  function renderSidebarPlaylists() {
    const scrollContainer = document.getElementById('sidebar-library-scroll');
    if (!scrollContainer) return;

    let container = document.getElementById('sidebar-custom-playlists-shelf');
    if (!container) {
      container = document.createElement('div');
      container.id = 'sidebar-custom-playlists-shelf';
      scrollContainer.insertBefore(container, scrollContainer.firstChild);
    }

    if (!State.userPlaylists || State.userPlaylists.length === 0) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = `
      <div style="font-size:0.75rem; font-weight:700; color:var(--spotify-subdued); text-transform:uppercase; letter-spacing:0.05em; padding:8px 8px 4px 8px;">Custom Playlists (${State.userPlaylists.length})</div>
    `;

    State.userPlaylists.forEach(pl => {
      const row = document.createElement('div');
      row.className = 'sidebar-library-row';
      row.style.cssText = 'display:flex; align-items:center; gap:10px; padding:6px 8px; border-radius:6px; cursor:pointer; transition:background 0.15s ease;';
      row.innerHTML = `
        <img src="${escapeHtml(pl.artwork)}" style="width:36px; height:36px; border-radius:4px; object-fit:cover; flex-shrink:0;">
        <div style="flex:1; min-width:0;">
          <div style="font-size:0.85rem; font-weight:600; color:#fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(pl.title)}</div>
          <div style="font-size:0.74rem; color:var(--spotify-subdued);">${(pl.tracks || []).length} songs</div>
        </div>
      `;
      row.onmouseenter = () => row.style.background = 'rgba(255,255,255,0.08)';
      row.onmouseleave = () => row.style.background = 'transparent';
      row.onclick = () => showPlaylistDetail(pl);
      container.appendChild(row);
    });
  }

  function openCreatePlaylistModal(initialTrack = null) {
    const overlay = document.getElementById('create-playlist-modal-overlay');
    const input = document.getElementById('input-create-playlist-name');
    const desc = document.getElementById('input-create-playlist-desc');
    if (input) input.value = `My Playlist #${State.userPlaylists.length + 1}`;
    if (desc) desc.value = '';
    if (overlay) {
      overlay.style.setProperty('display', 'flex', 'important');
      overlay.classList.add('active');
    }
    if (input) {
      input.focus();
      input.select();
    }
    if (overlay) overlay._initialTrack = initialTrack;
  }

  function closeCreatePlaylistModal(e) {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const overlay = document.getElementById('create-playlist-modal-overlay');
    if (overlay) {
      overlay.style.setProperty('display', 'none', 'important');
      overlay.classList.remove('active');
    }
  }

  window.openCreatePlaylistModal = openCreatePlaylistModal;
  window.closeCreatePlaylistModal = closeCreatePlaylistModal;

  async function submitCreatePlaylist() {
    const overlay = document.getElementById('create-playlist-modal-overlay');
    const input = document.getElementById('input-create-playlist-name');
    const desc = document.getElementById('input-create-playlist-desc');
    const title = (input ? input.value : '').trim() || `My Playlist #${State.userPlaylists.length + 1}`;
    const description = (desc ? desc.value : '').trim() || 'Created by you';
    const artwork = 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=400&auto=format&fit=crop&q=80';
    const initialTrack = overlay ? overlay._initialTrack : null;

    closeCreatePlaylistModal();

    const curatorName = (State.currentUser && (State.currentUser.displayName || State.currentUser.username)) || 'You';
    const newPl = {
      id: 'user-pl-' + Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 5),
      title,
      description,
      artwork,
      curator: curatorName,
      createdAt: Date.now(),
      tracks: initialTrack ? [initialTrack] : []
    };

    if (State.authToken) {
      try {
        const res = await fetch('/api/user/playlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${State.authToken}` },
          body: JSON.stringify({ action: 'create', title, description, artwork, curator: curatorName, tracks: newPl.tracks })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.playlist) {
            State.userPlaylists.unshift(data.playlist);
            saveUserPlaylistsLocal();
            renderSidebarPlaylists();
            showPlaylistDetail(data.playlist);
            showFloatingToast(`Created playlist "${title}"`);
            return;
          }
        }
      } catch (_) {}
    }

    State.userPlaylists.unshift(newPl);
    saveUserPlaylistsLocal();
    renderSidebarPlaylists();
    showPlaylistDetail(newPl);
    showFloatingToast(`Created playlist "${title}"`);
  }

  async function addTrackToUserPlaylist(playlistId, track) {
    const pl = State.userPlaylists.find(p => p.id === playlistId);
    if (!pl) return;
    if (!pl.tracks) pl.tracks = [];
    if (pl.tracks.some(t => t.id === track.id)) {
      showFloatingToast(`"${track.name}" is already in "${pl.title}"`);
      return;
    }
    pl.tracks.push(track);
    saveUserPlaylistsLocal();
    renderSidebarPlaylists();

    if (State.authToken) {
      try {
        await fetch('/api/user/playlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${State.authToken}` },
          body: JSON.stringify({ action: 'addTrack', playlistId, track })
        });
      } catch (_) {}
    }

    showFloatingToast(`Added "${track.name}" to "${pl.title}"`);
  }

  async function removeTrackFromUserPlaylist(playlistId, trackId) {
    const pl = State.userPlaylists.find(p => p.id === playlistId);
    if (!pl || !Array.isArray(pl.tracks)) return;
    pl.tracks = pl.tracks.filter(t => t.id !== trackId);
    saveUserPlaylistsLocal();
    renderSidebarPlaylists();
    if (State.authToken) {
      try {
        await fetch('/api/user/playlists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${State.authToken}` },
          body: JSON.stringify({ action: 'removeTrack', playlistId, trackId })
        });
      } catch (_) {}
    }
    showFloatingToast(`Removed song from "${pl.title}"`);
  }
  window.removeTrackFromUserPlaylist = removeTrackFromUserPlaylist;

  // --- Track Context Menu ---
  function openTrackContextMenu(e, track) {
    e.stopPropagation();
    e.preventDefault();
    State.contextMenuTrack = track;

    const menu = document.getElementById('track-context-menu');
    if (!menu) return;

    const likeLabel = document.getElementById('ctx-like-label');
    if (likeLabel) {
      likeLabel.textContent = State.likedTracks.has(track.id) ? 'Remove from your Liked Songs' : 'Save to your Liked Songs';
    }
    const rmPlItem = document.getElementById('ctx-remove-from-playlist');
    if (rmPlItem) {
      rmPlItem.style.display = State.activePlaylistContext ? 'flex' : 'none';
    }

    const sub = document.getElementById('ctx-playlists-submenu');
    if (sub) {
      sub.innerHTML = `
        <div class="submenu-item" id="ctx-sub-create-new">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
          <span>+ New Playlist</span>
        </div>
        <div style="height:1px; background:rgba(255,255,255,0.08); margin:4px 0;"></div>
      `;

      if (State.userPlaylists.length === 0) {
        sub.innerHTML += `<div style="padding:6px 10px; font-size:0.75rem; color:#888;">No playlists yet</div>`;
      } else {
        State.userPlaylists.forEach(pl => {
          const item = document.createElement('div');
          item.className = 'submenu-item';
          item.innerHTML = `
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>
            <span style="overflow:hidden; text-overflow:ellipsis;">${escapeHtml(pl.title)}</span>
          `;
          item.onclick = (ev) => {
            ev.stopPropagation();
            addTrackToUserPlaylist(pl.id, track);
            closeTrackContextMenu();
          };
          sub.appendChild(item);
        });
      }

      const createBtn = sub.querySelector('#ctx-sub-create-new');
      if (createBtn) {
        createBtn.onclick = (ev) => {
          ev.stopPropagation();
          closeTrackContextMenu();
          openCreatePlaylistModal(track);
        };
      }
    }

    const x = Math.min(e.clientX, window.innerWidth - 220);
    const y = Math.min(e.clientY, window.innerHeight - 280);
    menu.style.left = `${Math.max(10, x)}px`;
    menu.style.top = `${Math.max(10, y)}px`;
    menu.style.display = 'block';
  }

  function closeTrackContextMenu() {
    const menu = document.getElementById('track-context-menu');
    if (menu) menu.style.display = 'none';
    const sub = document.getElementById('ctx-playlists-submenu');
    if (sub) sub.style.display = 'none';
  }

  // Bind context menu items
  const ctxAddToPl = document.getElementById('ctx-add-to-playlist');
  if (ctxAddToPl) {
    ctxAddToPl.addEventListener('mouseenter', () => {
      const sub = document.getElementById('ctx-playlists-submenu');
      if (sub) sub.style.display = 'block';
    });
    ctxAddToPl.addEventListener('mouseleave', (e) => {
      const sub = document.getElementById('ctx-playlists-submenu');
      if (sub && !sub.contains(e.relatedTarget)) sub.style.display = 'none';
    });
  }

  const ctxPlayNext = document.getElementById('ctx-play-next');
  if (ctxPlayNext) {
    ctxPlayNext.addEventListener('click', (e) => {
      e.stopPropagation();
      if (State.contextMenuTrack) playNextInQueue(State.contextMenuTrack);
      closeTrackContextMenu();
    });
  }

  const ctxAddToQueue = document.getElementById('ctx-add-to-queue');
  if (ctxAddToQueue) {
    ctxAddToQueue.addEventListener('click', (e) => {
      e.stopPropagation();
      if (State.contextMenuTrack) addToQueue(State.contextMenuTrack);
      closeTrackContextMenu();
    });
  }

  const ctxRemoveFromPl = document.getElementById('ctx-remove-from-playlist');
  if (ctxRemoveFromPl) {
    ctxRemoveFromPl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (State.contextMenuTrack && State.activePlaylistContext) {
        const pl = State.activePlaylistContext;
        removeTrackFromUserPlaylist(pl.id, State.contextMenuTrack.id).then(() => {
          showPlaylistDetail(pl, false);
        });
      }
      closeTrackContextMenu();
    });
  }

  const ctxStartRadio = document.getElementById('ctx-start-radio');
  if (ctxStartRadio) {
    ctxStartRadio.addEventListener('click', (e) => {
      e.stopPropagation();
      if (State.contextMenuTrack) startRadio(State.contextMenuTrack);
      closeTrackContextMenu();
    });
  }

  const ctxShowCredits = document.getElementById('ctx-show-credits');
  if (ctxShowCredits) {
    ctxShowCredits.addEventListener('click', (e) => {
      e.stopPropagation();
      if (State.contextMenuTrack) openCreditsModal(State.contextMenuTrack);
      closeTrackContextMenu();
    });
  }

  const ctxToggleLike = document.getElementById('ctx-toggle-like');
  if (ctxToggleLike) {
    ctxToggleLike.addEventListener('click', (e) => {
      e.stopPropagation();
      if (State.contextMenuTrack) toggleLikeTrack(State.contextMenuTrack.id);
      closeTrackContextMenu();
    });
  }

  const ctxGoArtist = document.getElementById('ctx-go-artist');
  if (ctxGoArtist) {
    ctxGoArtist.addEventListener('click', (e) => {
      e.stopPropagation();
      if (State.contextMenuTrack) showArtistDetail({ name: State.contextMenuTrack.artist });
      closeTrackContextMenu();
    });
  }

  const ctxGoAlbum = document.getElementById('ctx-go-album');
  if (ctxGoAlbum) {
    ctxGoAlbum.addEventListener('click', (e) => {
      e.stopPropagation();
      if (State.contextMenuTrack) {
        showAlbumDetail({ title: State.contextMenuTrack.album, artist: State.contextMenuTrack.artist, artwork: State.contextMenuTrack.artwork });
      }
      closeTrackContextMenu();
    });
  }

  const ctxCopyLink = document.getElementById('ctx-copy-link');
  if (ctxCopyLink) {
    ctxCopyLink.addEventListener('click', (e) => {
      e.stopPropagation();
      if (State.contextMenuTrack) {
        const link = `${window.location.origin}/?track=${encodeURIComponent(State.contextMenuTrack.id)}`;
        navigator.clipboard.writeText(link).catch(() => {});
        showFloatingToast(`Link copied: ${State.contextMenuTrack.name}`);
      }
      closeTrackContextMenu();
    });
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#track-context-menu')) {
      closeTrackContextMenu();
    }
    if (!e.target.closest('#sleep-timer-popover') && !e.target.closest('#btn-toggle-sleep-timer')) {
      closeSleepTimerPopover();
    }
  });

  // --- Sleep Timer Engine ---
  let sleepTimerIntervalId = null;

  function setSleepTimer(mins) {
    clearInterval(sleepTimerIntervalId);
    const timerBtn = document.getElementById('btn-toggle-sleep-timer');

    document.querySelectorAll('.sleep-timer-opt').forEach(opt => {
      const optMins = opt.getAttribute('data-mins');
      opt.classList.toggle('active', String(optMins) === String(mins));
    });

    if (mins === 0 || mins === '0') {
      State.sleepTimer = null;
      State.sleepTimerEndsAt = null;
      if (timerBtn) {
        timerBtn.classList.remove('is-active');
        timerBtn.title = 'Sleep Timer';
        timerBtn.style.color = '';
      }
      showFloatingToast('Sleep timer turned off');
      return;
    }

    if (mins === 'end') {
      State.sleepTimer = 'end';
      if (timerBtn) {
        timerBtn.classList.add('is-active');
        timerBtn.title = 'Sleep Timer: End of track';
        timerBtn.style.color = '#1ed760';
      }
      showFloatingToast('Sleep timer set: Audio will pause at end of this song');
      return;
    }

    const durationMs = Number(mins) * 60 * 1000;
    State.sleepTimer = Number(mins);
    State.sleepTimerEndsAt = Date.now() + durationMs;

    if (timerBtn) {
      timerBtn.classList.add('is-active');
      timerBtn.style.color = '#1ed760';
    }

    showFloatingToast(`Sleep timer set: Stopping audio in ${mins} minutes`);

    sleepTimerIntervalId = setInterval(() => {
      const remainingSec = Math.max(0, Math.round((State.sleepTimerEndsAt - Date.now()) / 1000));
      if (timerBtn) {
        timerBtn.title = `Sleep Timer: ${Math.floor(remainingSec / 60)}m ${remainingSec % 60}s remaining`;
      }
      if (remainingSec <= 0) {
        clearInterval(sleepTimerIntervalId);
        if (State.isPlaying) {
          togglePlayPause();
          showFloatingToast('🌙 Sleep timer finished: Audio playback paused.');
        }
        setSleepTimer(0);
      }
    }, 1000);
  }

  function openSleepTimerPopover() {
    const popover = document.getElementById('sleep-timer-popover');
    const btn = document.getElementById('btn-toggle-sleep-timer');
    if (!popover || !btn) return;

    if (popover.style.display === 'block') {
      popover.style.display = 'none';
      return;
    }

    const rect = btn.getBoundingClientRect();
    popover.style.bottom = `${window.innerHeight - rect.top + 8}px`;
    popover.style.left = `${Math.min(rect.left - 60, window.innerWidth - 220)}px`;
    popover.style.display = 'block';
  }

  function closeSleepTimerPopover() {
    const popover = document.getElementById('sleep-timer-popover');
    if (popover) popover.style.display = 'none';
  }

  const btnSleepTimer = document.getElementById('btn-toggle-sleep-timer');
  if (btnSleepTimer) {
    btnSleepTimer.addEventListener('click', (e) => {
      e.stopPropagation();
      openSleepTimerPopover();
    });
  }

  document.querySelectorAll('.sleep-timer-opt').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const mins = btn.getAttribute('data-mins');
      setSleepTimer(mins === 'end' ? 'end' : Number(mins));
      closeSleepTimerPopover();
    });
  });

  // --- Equalizer & Crossfade Engine (Web Audio API) ---
  let webAudioCtx = null;
  let eqSource = null;
  let normCompressor = null;
  let normGain = null;
  let monoNode = null;
  const eqBands = {};

  function applyAudioDSPSettings() {
    if (!webAudioCtx) return;
    if (webAudioCtx.state === 'suspended') {
      try { webAudioCtx.resume(); } catch (_) {}
    }
    try {
      if (normCompressor && normGain) {
        if (State.normalizeVolume) {
          normCompressor.threshold.value = -24;
          normCompressor.knee.value = 18;
          normCompressor.ratio.value = 6;
          normGain.gain.value = 1.35;
        } else {
          normCompressor.threshold.value = 0;
          normCompressor.knee.value = 0;
          normCompressor.ratio.value = 1;
          normGain.gain.value = 1.0;
        }
      }
      if (monoNode) {
        if (State.monoAudio) {
          monoNode.channelCount = 1;
          monoNode.channelCountMode = 'explicit';
          monoNode.channelInterpretation = 'speakers';
        } else {
          monoNode.channelCount = 2;
          monoNode.channelCountMode = 'max';
          monoNode.channelInterpretation = 'speakers';
        }
      }
    } catch (_) {}
  }

  function initWebAudioEQ() {
    if (webAudioCtx) {
      if (webAudioCtx.state === 'suspended') {
        try { webAudioCtx.resume(); } catch (_) {}
      }
      return;
    }
    const audioEl = document.getElementById('audio-engine');
    if (!audioEl) return;

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      webAudioCtx = new AudioCtx();
      eqSource = webAudioCtx.createMediaElementSource(audioEl);

      const freqs = [60, 230, 910, 3600, 14000];
      const types = ['lowshelf', 'peaking', 'peaking', 'peaking', 'highshelf'];
      let savedBands = null;
      try { savedBands = JSON.parse(localStorage.getItem('pmusic_eq_bands') || 'null'); } catch (_) {}

      let prevNode = eqSource;
      freqs.forEach((freq, i) => {
        const filter = webAudioCtx.createBiquadFilter();
        filter.type = types[i];
        filter.frequency.value = freq;
        filter.gain.value = (Array.isArray(savedBands) && savedBands.length === 5) ? Number(savedBands[i] || 0) : 0;
        prevNode.connect(filter);
        prevNode = filter;
        eqBands[freq] = filter;
      });

      normCompressor = webAudioCtx.createDynamicsCompressor();
      normGain = webAudioCtx.createGain();
      monoNode = webAudioCtx.createGain();
      prevNode.connect(normCompressor);
      normCompressor.connect(normGain);
      normGain.connect(monoNode);
      monoNode.connect(webAudioCtx.destination);
      applyAudioDSPSettings();
    } catch (e) {
      console.warn('Web Audio EQ initialization:', e.message);
    }
  }
  window.initWebAudioEQ = initWebAudioEQ;
  window.applyAudioDSPSettings = applyAudioDSPSettings;

  function applyEqBandGain(freq, gain) {
    initWebAudioEQ();
    if (webAudioCtx && webAudioCtx.state === 'suspended') {
      webAudioCtx.resume();
    }
    if (eqBands[freq]) {
      eqBands[freq].gain.value = Number(gain);
    }
    const label = document.getElementById(`eq-val-${freq}`);
    if (label) label.textContent = `${gain > 0 ? '+' : ''}${gain}dB`;
  }

  const EQ_PRESETS = {
    flat: [0, 0, 0, 0, 0],
    bass_boost: [6, 4, 1, 0, -1],
    electronic: [4, 2, 0, 2, 4],
    rock: [5, 3, -1, 2, 5],
    acoustic: [3, 2, 1, 2, 3],
    vocal: [-2, 0, 4, 3, 1]
  };

  function applyEqPreset(presetName) {
    const gains = EQ_PRESETS[presetName] || EQ_PRESETS.flat;
    const freqs = [60, 230, 910, 3600, 14000];
    freqs.forEach((freq, i) => {
      const slider = document.getElementById(`eq-band-${freq}`);
      if (slider) slider.value = gains[i];
      applyEqBandGain(freq, gains[i]);
    });
  }

  function openEqualizerModal() {
    const modal = document.getElementById('equalizer-modal-overlay');
    if (modal) {
      modal.style.setProperty('display', 'flex', 'important');
      modal.classList.add('active');
    }
  }

  function closeEqualizerModal(e) {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    const modal = document.getElementById('equalizer-modal-overlay');
    if (modal) {
      modal.style.setProperty('display', 'none', 'important');
      modal.classList.remove('active');
    }
  }

  window.openEqualizerModal = openEqualizerModal;
  window.closeEqualizerModal = closeEqualizerModal;

  const btnToggleEq = document.getElementById('btn-toggle-eq');
  if (btnToggleEq) {
    btnToggleEq.addEventListener('click', () => openEqualizerModal());
  }

  const btnCloseEq = document.getElementById('btn-close-eq-modal');
  if (btnCloseEq) {
    btnCloseEq.addEventListener('click', () => closeEqualizerModal());
  }

  const eqPresetSelect = document.getElementById('eq-preset-select');
  if (eqPresetSelect) {
    eqPresetSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      if (val.startsWith('custom:')) {
        try {
          const customMap = JSON.parse(localStorage.getItem('pmusic_custom_eq_presets') || '{}');
          const gains = customMap[val.slice(7)];
          if (Array.isArray(gains) && gains.length === 5) {
            [60, 230, 910, 3600, 14000].forEach((freq, i) => {
              const slider = document.getElementById(`eq-band-${freq}`);
              if (slider) slider.value = gains[i];
              applyEqBandGain(freq, gains[i]);
            });
          }
        } catch (_) {}
      } else {
        applyEqPreset(val);
      }
      try { localStorage.setItem('pmusic_eq_active_preset', val); } catch (_) {}
    });
  }

  const saveEqBandsLocal = () => {
    try {
      const vals = [60, 230, 910, 3600, 14000].map(f => Number(document.getElementById(`eq-band-${f}`)?.value || 0));
      localStorage.setItem('pmusic_eq_bands', JSON.stringify(vals));
    } catch (_) {}
  };

  [60, 230, 910, 3600, 14000].forEach(freq => {
    const slider = document.getElementById(`eq-band-${freq}`);
    if (slider) {
      slider.addEventListener('input', (e) => {
        applyEqBandGain(freq, e.target.value);
        saveEqBandsLocal();
      });
    }
  });

  // Restore saved custom presets & gains
  try {
    const customMap = JSON.parse(localStorage.getItem('pmusic_custom_eq_presets') || '{}');
    if (eqPresetSelect) {
      Object.keys(customMap).forEach(name => {
        const opt = document.createElement('option');
        opt.value = `custom:${name}`;
        opt.textContent = `Custom: ${name}`;
        eqPresetSelect.appendChild(opt);
      });
    }
    const savedBands = JSON.parse(localStorage.getItem('pmusic_eq_bands') || 'null');
    if (Array.isArray(savedBands) && savedBands.length === 5) {
      [60, 230, 910, 3600, 14000].forEach((freq, i) => {
        const slider = document.getElementById(`eq-band-${freq}`);
        if (slider) slider.value = savedBands[i];
        const lbl = document.getElementById(`eq-val-${freq}`);
        if (lbl) lbl.textContent = `${savedBands[i] > 0 ? '+' : ''}${savedBands[i]}dB`;
      });
    }
  } catch (_) {}

  document.getElementById('btn-eq-save-preset')?.addEventListener('click', () => {
    const name = prompt('Save custom EQ preset name:');
    if (!name || !name.trim()) return;
    const clean = name.trim().slice(0, 32);
    const vals = [60, 230, 910, 3600, 14000].map(f => Number(document.getElementById(`eq-band-${f}`)?.value || 0));
    try {
      const customMap = JSON.parse(localStorage.getItem('pmusic_custom_eq_presets') || '{}');
      customMap[clean] = vals;
      localStorage.setItem('pmusic_custom_eq_presets', JSON.stringify(customMap));
      if (eqPresetSelect && !eqPresetSelect.querySelector(`option[value="custom:${clean}"]`)) {
        const opt = document.createElement('option');
        opt.value = `custom:${clean}`;
        opt.textContent = `Custom: ${clean}`;
        eqPresetSelect.appendChild(opt);
      }
      if (eqPresetSelect) eqPresetSelect.value = `custom:${clean}`;
      showFloatingToast(`Saved EQ preset "${clean}"`);
    } catch (_) {}
  });

  document.getElementById('btn-eq-reset')?.addEventListener('click', () => {
    applyEqPreset('flat');
    if (eqPresetSelect) eqPresetSelect.value = 'flat';
    saveEqBandsLocal();
    showFloatingToast('Equalizer reset to Flat');
  });

  const crossfadeSlider = document.getElementById('crossfade-slider');
  const crossfadeLabel = document.getElementById('crossfade-val-label');
  if (crossfadeSlider && crossfadeLabel) {
    crossfadeSlider.value = String(State.crossfadeSec || 0);
    crossfadeLabel.textContent = `${State.crossfadeSec || 0}s`;
    crossfadeSlider.addEventListener('input', (e) => {
      State.crossfadeSec = Number(e.target.value);
      crossfadeLabel.textContent = `${State.crossfadeSec}s`;
      try { localStorage.setItem('pmusic_crossfade_sec', String(State.crossfadeSec)); } catch (_) {}
    });
  }

  const autoplayToggle = document.getElementById('autoplay-toggle');
  if (autoplayToggle) {
    autoplayToggle.checked = !!State.autoplayEnabled;
    autoplayToggle.addEventListener('change', (e) => {
      State.autoplayEnabled = !!e.target.checked;
      try { localStorage.setItem('pmusic_autoplay', State.autoplayEnabled ? '1' : '0'); } catch (_) {}
      renderQueueList();
      showFloatingToast(State.autoplayEnabled ? 'Autoplay similar songs: On' : 'Autoplay similar songs: Off');
    });
  }

  const fastStartToggle = document.getElementById('fast-start-toggle');
  if (fastStartToggle) {
    fastStartToggle.checked = !!State.fastStartEnabled;
    fastStartToggle.addEventListener('change', (e) => {
      State.fastStartEnabled = !!e.target.checked;
      try { localStorage.setItem('pmusic_fast_start', State.fastStartEnabled ? '1' : '0'); } catch (_) {}
      showFloatingToast(State.fastStartEnabled ? 'Instant Play pre-resolve enabled' : 'Instant Play pre-resolve paused');
    });
  }

  // Playlist Create Modal Buttons
  const btnCreatePlaylist = document.getElementById('btn-create-playlist');
  if (btnCreatePlaylist) {
    btnCreatePlaylist.addEventListener('click', () => openCreatePlaylistModal());
  }

  const btnCloseCreatePl = document.getElementById('btn-close-create-playlist-modal');
  const btnCancelCreatePl = document.getElementById('btn-cancel-create-playlist');
  if (btnCloseCreatePl) btnCloseCreatePl.addEventListener('click', closeCreatePlaylistModal);
  if (btnCancelCreatePl) btnCancelCreatePl.addEventListener('click', closeCreatePlaylistModal);

  const btnSubmitCreatePl = document.getElementById('btn-submit-create-playlist');
  if (btnSubmitCreatePl) {
    btnSubmitCreatePl.addEventListener('click', submitCreatePlaylist);
  }

  // Expose key helpers globally for cross-section UI hooks
  window.renderSidebarPlaylists = renderSidebarPlaylists;
  window.openTrackContextMenu = openTrackContextMenu;
  window.closeTrackContextMenu = closeTrackContextMenu;
  window.setSleepTimer = setSleepTimer;
  window.showFloatingToast = showFloatingToast;
  window.pmusicSearchCache = searchCache;
  window.__PMUSIC_APP__ = {
    State,
    CURATED_TRACKS,
    CURATED_ARTISTS,
    CURATED_ALBUMS,
    CURATED_PLAYLISTS,
    searchCache,
    NavHistory,
    escapeHtml,
    formatDuration,
    showFloatingToast,
    showBannerToast,
    playFullTrack,
    playAllSongs,
    playPlaylist,
    playArtist,
    startRadio,
    addToQueue,
    playNextInQueue,
    togglePlayPause,
    playPrevTrack,
    playNextTrack,
    showAlbumDetail,
    showArtistDetail,
    showPlaylistDetail,
    showLibraryDetail,
    renderQueueList,
    renderBrowseAll,
    renderSidebarLibrary,
    renderSidebarPlaylists,
    saveUserPlaylistsLocal,
    persistFollowingArtists,
    addRecentItem,
    openTrackContextMenu,
    scheduleHoverPrefetch,
    prefetchTracksBatch,
    getArtistTracks,
    getPlaylistTracks,
    updatePlayerUI,
    logUbiEvent,
    switchView,
    setActiveNav
  };

  // Bind Clear Queue button
  const btnClearQueue = document.getElementById('btn-clear-queue');
  if (btnClearQueue) {
    btnClearQueue.addEventListener('click', () => {
      State.queue = State.currentTrack ? [State.currentTrack] : [];
      State.queueIndex = 0;
      renderQueueList();
      showFloatingToast('Upcoming queue cleared');
    });
  }

  // Bind Right-Side Now Playing View Panel controls
  const btnToggleNpv = document.getElementById('btn-toggle-npv');
  const btnCloseNpv = document.getElementById('btn-close-npv');
  if (btnToggleNpv) btnToggleNpv.addEventListener('click', () => toggleNpvPanel());
  if (btnCloseNpv) btnCloseNpv.addEventListener('click', () => toggleNpvPanel(false));

  const btnNpvLike = document.getElementById('btn-npv-like');
  if (btnNpvLike) btnNpvLike.addEventListener('click', () => { if (State.currentTrack) toggleLikeTrack(State.currentTrack.id); });
  const btnNpvMore = document.getElementById('btn-npv-more');
  if (btnNpvMore) btnNpvMore.addEventListener('click', (e) => { if (State.currentTrack) openTrackContextMenu(e, State.currentTrack); });
  const npvArtistBtn = document.getElementById('npv-track-artist');
  if (npvArtistBtn) npvArtistBtn.addEventListener('click', () => { if (State.currentTrack && State.currentTrack.artist) showArtistDetail({ name: State.currentTrack.artist }); });
  const npvArtistCard = document.getElementById('npv-artist-card');
  if (npvArtistCard) npvArtistCard.addEventListener('click', () => { if (State.currentTrack && State.currentTrack.artist) showArtistDetail({ name: State.currentTrack.artist }); });
  const btnNpvOpenLyrics = document.getElementById('btn-npv-open-lyrics');
  if (btnNpvOpenLyrics) btnNpvOpenLyrics.addEventListener('click', openLyricsModal);
  const btnNpvOpenQueue = document.getElementById('btn-npv-open-queue');
  if (btnNpvOpenQueue) btnNpvOpenQueue.addEventListener('click', () => {
    const qd = document.getElementById('queue-drawer');
    if (qd) { qd.classList.add('open'); renderQueueList(); }
  });
  const npvNextRow = document.getElementById('npv-next-row');
  if (npvNextRow) npvNextRow.addEventListener('click', () => playNextTrack());

  // Bind Connect / Devices Popover
  const btnToggleDevices = document.getElementById('btn-toggle-devices');
  const devicesPopover = document.getElementById('devices-popover');
  if (btnToggleDevices && devicesPopover) {
    btnToggleDevices.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = devicesPopover.style.display !== 'block';
      if (willOpen) {
        updateDevicesPopover();
        const rect = btnToggleDevices.getBoundingClientRect();
        devicesPopover.style.bottom = `${window.innerHeight - rect.top + 10}px`;
        devicesPopover.style.right = `${Math.max(12, window.innerWidth - rect.right - 20)}px`;
        devicesPopover.style.display = 'block';
      } else {
        devicesPopover.style.display = 'none';
      }
      btnToggleDevices.classList.toggle('is-active', willOpen);
    });
  }
  const btnDevToggleVideo = document.getElementById('btn-devices-toggle-video');
  if (btnDevToggleVideo) btnDevToggleVideo.addEventListener('click', () => {
    document.getElementById('btn-toggle-pip')?.click();
    if (devicesPopover) devicesPopover.style.display = 'none';
  });
  const btnDevOpenEq = document.getElementById('btn-devices-open-eq');
  if (btnDevOpenEq) btnDevOpenEq.addEventListener('click', () => {
    openEqualizerModal();
    if (devicesPopover) devicesPopover.style.display = 'none';
  });
  document.addEventListener('click', (e) => {
    if (devicesPopover && !e.target.closest('#devices-popover') && !e.target.closest('#btn-toggle-devices')) {
      devicesPopover.style.display = 'none';
      if (btnToggleDevices) btnToggleDevices.classList.remove('is-active');
    }
  });

  // Bind Immersive Fullscreen / Mobile Now Playing Overlay
  const playerTrackInfo = document.querySelector('.player-track-info');
  if (playerTrackInfo) {
    playerTrackInfo.addEventListener('click', (e) => {
      if (e.target.closest('#player-heart-btn') || e.target.closest('#player-track-artist')) return;
      openNowPlayingFullscreen();
    });
  }
  document.getElementById('btn-close-np-fs')?.addEventListener('click', closeNowPlayingFullscreen);
  document.getElementById('btn-np-fs-native-fs')?.addEventListener('click', toggleFullscreen);
  document.getElementById('btn-np-fs-rew15')?.addEventListener('click', () => skipSeconds(-15));
  document.getElementById('btn-np-fs-fwd15')?.addEventListener('click', () => skipSeconds(15));
  document.getElementById('btn-np-fs-play')?.addEventListener('click', togglePlayPause);
  document.getElementById('btn-np-fs-prev')?.addEventListener('click', playPrevTrack);
  document.getElementById('btn-np-fs-next')?.addEventListener('click', () => playNextTrack());
  document.getElementById('btn-np-fs-shuffle')?.addEventListener('click', () => document.getElementById('btn-shuffle')?.click());
  document.getElementById('btn-np-fs-repeat')?.addEventListener('click', () => document.getElementById('btn-repeat')?.click());
  document.getElementById('btn-np-fs-like')?.addEventListener('click', () => { if (State.currentTrack) toggleLikeTrack(State.currentTrack.id); });
  document.getElementById('btn-np-fs-lyrics')?.addEventListener('click', () => { closeNowPlayingFullscreen(); openLyricsModal(); });
  document.getElementById('btn-np-fs-radio')?.addEventListener('click', () => { closeNowPlayingFullscreen(); if (State.currentTrack) startRadio(State.currentTrack); });
  document.getElementById('btn-np-fs-eq')?.addEventListener('click', () => { openEqualizerModal(); });
  document.getElementById('btn-np-fs-credits')?.addEventListener('click', () => { if (State.currentTrack) openCreditsModal(State.currentTrack); });
  document.getElementById('btn-close-credits-modal')?.addEventListener('click', closeCreditsModal);
  document.getElementById('btn-close-shortcuts-modal')?.addEventListener('click', closeShortcutsModal);
  document.getElementById('btn-user-shortcuts')?.addEventListener('click', () => {
    if (userDropdownPopover) userDropdownPopover.style.display = 'none';
    openShortcutsModal();
  });
  document.getElementById('btn-np-fs-queue')?.addEventListener('click', () => {
    closeNowPlayingFullscreen();
    const qd = document.getElementById('queue-drawer');
    if (qd) { qd.classList.add('open'); renderQueueList(); }
  });
  document.getElementById('btn-np-fs-share')?.addEventListener('click', () => {
    if (!State.currentTrack) return;
    const link = `${window.location.origin}/?track=${encodeURIComponent(State.currentTrack.id)}`;
    if (navigator.share) {
      navigator.share({ title: State.currentTrack.name, text: `${State.currentTrack.name} - ${State.currentTrack.artist}`, url: link }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(link).catch(() => {});
      showFloatingToast(`Copied link: ${State.currentTrack.name}`);
    }
  });
  const npFsSeek = document.getElementById('np-fs-timeline-bar');
  if (npFsSeek) {
    let fsSeeking = false;
    const applyFsPos = (ev) => {
      const r = npFsSeek.getBoundingClientRect();
      const pos = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
      const fill = document.getElementById('np-fs-timeline-fill');
      const handle = document.getElementById('np-fs-timeline-handle');
      if (fill) fill.style.width = `${pos * 100}%`;
      if (handle) handle.style.left = `${pos * 100}%`;
      return pos;
    };
    npFsSeek.addEventListener('pointerdown', (ev) => { fsSeeking = true; isSeekingTimeline = true; applyFsPos(ev); });
    npFsSeek.addEventListener('pointermove', (ev) => { if (fsSeeking) applyFsPos(ev); });
    const endFsSeek = (ev) => {
      if (!fsSeeking) return;
      fsSeeking = false;
      const p = applyFsPos(ev);
      const prog = getPlaybackProgress();
      const dur = prog ? prog.duration : (State.currentTrack ? State.currentTrack.duration : 180);
      seekPlaybackToSeconds(p * dur);
      setTimeout(() => { isSeekingTimeline = false; }, 80);
    };
    npFsSeek.addEventListener('pointerup', endFsSeek);
    npFsSeek.addEventListener('pointercancel', endFsSeek);
  }

  // Bind Sidebar Library filter pills, live search & pinned Liked Songs
  document.querySelectorAll('.lib-filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.lib-filter-pill').forEach(p => {
        const isAct = p === pill;
        p.classList.toggle('active', isAct);
        p.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      State.sidebarLibraryFilter = pill.getAttribute('data-lib-filter') || 'all';
      renderSidebarLibrary();
    });
  });
  document.getElementById('sidebar-library-filter')?.addEventListener('input', (e) => {
    State.sidebarLibraryQuery = e.target.value || '';
    renderSidebarLibrary();
  });
  document.getElementById('btn-sidebar-liked-songs')?.addEventListener('click', () => {
    showLibraryDetail();
  });

  // Bind Home Greeting filter pills (All / Music / Playlists)
  document.querySelectorAll('.home-pill[data-home-pill]').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.home-pill[data-home-pill]').forEach(p => p.classList.toggle('active', p === pill));
      const mode = pill.getAttribute('data-home-pill');
      const featured = document.getElementById('featured-songs-section');
      const playlistsSec = document.getElementById('home-playlists-section');
      const madeForYouSec = document.getElementById('home-made-for-you-section');
      const recentsPlayedSec = document.getElementById('home-recently-played-section');
      if (featured) featured.style.display = mode === 'playlists' ? 'none' : 'block';
      if (playlistsSec) playlistsSec.style.display = mode === 'music' ? 'none' : 'block';
      if (madeForYouSec) madeForYouSec.style.display = mode === 'music' ? 'none' : 'block';
      if (recentsPlayedSec) recentsPlayedSec.style.display = mode === 'playlists' ? 'none' : 'block';
    });
  });

  // Close EQ / Create Playlist / Profile / Credits / Shortcuts modals when clicking backdrop
  ['equalizer-modal-overlay', 'create-playlist-modal-overlay', 'profile-modal-overlay', 'credits-modal-overlay', 'shortcuts-modal-overlay'].forEach(id => {
    const ov = document.getElementById(id);
    if (ov) {
      ov.addEventListener('click', (e) => {
        if (e.target === ov) {
          if (id === 'equalizer-modal-overlay') closeEqualizerModal(e);
          else if (id === 'create-playlist-modal-overlay') closeCreatePlaylistModal(e);
          else if (id === 'profile-modal-overlay') closeProfileModal(e);
          else if (id === 'credits-modal-overlay') closeCreditsModal(e);
          else if (id === 'shortcuts-modal-overlay') closeShortcutsModal(e);
        }
      });
    }
  });

  // Restore Desktop NPV panel preference on wide screens
  try {
    if (window.innerWidth >= 1260 && localStorage.getItem('pmusic_npv_open') === '1') {
      toggleNpvPanel(true);
    }
  } catch (_) {}

  // Mobile Sidebar Drawer & Backdrop Handlers
  const btnMobileMenu = document.getElementById('btn-mobile-menu');
  const btnSidebarClose = document.getElementById('btn-sidebar-close');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const appSidebar = document.querySelector('.app-sidebar');

  function openMobileSidebar() {
    if (appSidebar) appSidebar.classList.add('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('open');
  }

  function closeMobileSidebar() {
    if (appSidebar) appSidebar.classList.remove('open');
    if (sidebarBackdrop) sidebarBackdrop.classList.remove('open');
  }

  if (btnMobileMenu) btnMobileMenu.addEventListener('click', openMobileSidebar);
  if (btnSidebarClose) btnSidebarClose.addEventListener('click', closeMobileSidebar);
  if (sidebarBackdrop) sidebarBackdrop.addEventListener('click', closeMobileSidebar);

  // Mobile Bottom Navigation Bar Bindings
  const mobileNavHome = document.getElementById('mobile-nav-home');
  const mobileNavSearch = document.getElementById('mobile-nav-search');
  const mobileNavLibrary = document.getElementById('mobile-nav-library');
  const mobileNavChat = document.getElementById('mobile-nav-chat');

  function setMobileNavActive(activeBtn) {
    document.querySelectorAll('.mobile-nav-btn').forEach(btn => btn.classList.remove('active'));
    if (activeBtn) activeBtn.classList.add('active');
  }

  if (mobileNavHome) {
    mobileNavHome.addEventListener('click', () => {
      setMobileNavActive(mobileNavHome);
      closeMobileSidebar();
      if (searchInput) searchInput.value = '';
      onSearchInput({ target: { value: '' } });
      const viewport = document.getElementById('search-viewport');
      if (viewport) viewport.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  if (mobileNavSearch) {
    mobileNavSearch.addEventListener('click', () => {
      setMobileNavActive(mobileNavSearch);
      closeMobileSidebar();
      if (searchInput) {
        searchInput.focus();
        searchInput.select();
      }
    });
  }

  if (mobileNavLibrary) {
    mobileNavLibrary.addEventListener('click', () => {
      setMobileNavActive(mobileNavLibrary);
      closeMobileSidebar();
      showLibraryDetail();
    });
  }

  if (mobileNavChat) {
    mobileNavChat.addEventListener('click', () => {
      closeMobileSidebar();
      openChatModal();
    });
  }

  // ==========================================================================
  // Authentication & Cloud Sync Event Handlers
  // ==========================================================================
  const btnHeaderLogin = document.getElementById('btn-header-login');
  if (btnHeaderLogin) {
    btnHeaderLogin.addEventListener('click', () => openAuthModal('login'));
  }

  const btnSidebarAuth = document.getElementById('btn-sidebar-auth');
  if (btnSidebarAuth) {
    btnSidebarAuth.addEventListener('click', () => {
      if (State.authToken && State.currentUser) {
        const popover = document.getElementById('user-dropdown-popover');
        if (popover) {
          popover.style.display = popover.style.display === 'block' ? 'none' : 'block';
        }
      } else {
        openAuthModal('login');
      }
    });
  }

  const btnCloseAuth = document.getElementById('btn-close-auth-modal');
  if (btnCloseAuth) {
    btnCloseAuth.addEventListener('click', closeAuthModal);
  }

  const authOverlay = document.getElementById('auth-modal-overlay');
  if (authOverlay) {
    authOverlay.addEventListener('click', (e) => {
      if (e.target === authOverlay) closeAuthModal();
    });
  }

  const authTabLogin = document.getElementById('auth-tab-login');
  if (authTabLogin) {
    authTabLogin.addEventListener('click', () => openAuthModal('login'));
  }

  const authTabRegister = document.getElementById('auth-tab-register');
  if (authTabRegister) {
    authTabRegister.addEventListener('click', () => openAuthModal('register'));
  }

  const btnTogglePwd = document.getElementById('btn-toggle-pwd');
  if (btnTogglePwd) {
    const EYE_OPEN_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/></svg>';
    const EYE_OFF_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46A11.804 11.804 0 0 0 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z"/></svg>';
    btnTogglePwd.addEventListener('click', () => {
      const pwdInput = document.getElementById('auth-password-input');
      const confirmInput = document.getElementById('auth-password-confirm');
      if (pwdInput) {
        const isPwd = pwdInput.type === 'password';
        pwdInput.type = isPwd ? 'text' : 'password';
        if (confirmInput) confirmInput.type = isPwd ? 'text' : 'password';
        btnTogglePwd.innerHTML = isPwd ? EYE_OFF_SVG : EYE_OPEN_SVG;
      }
    });
  }

  const authForm = document.getElementById('auth-form');
  if (authForm) {
    authForm.addEventListener('submit', (e) => {
      e.preventDefault();
      handleAuthSubmit(e);
    });
  }

  const btnAuthSubmit = document.getElementById('btn-auth-submit');
  if (btnAuthSubmit) {
    btnAuthSubmit.addEventListener('click', (e) => {
      if (!authForm) handleAuthSubmit(e);
    });
  }

  const btnAuthDemo = document.getElementById('btn-auth-demo');
  if (btnAuthDemo) {
    btnAuthDemo.addEventListener('click', async (e) => {
      e.preventDefault();
      openAuthModal('login');
      const userInput = document.getElementById('auth-username-input');
      const pwdInput = document.getElementById('auth-password-input');
      if (userInput) userInput.value = 'ben_spotify_premium@spotify.com';
      if (pwdInput) pwdInput.value = 'Spotify2026!';
      const alertEl = document.getElementById('auth-alert');
      if (alertEl) {
        alertEl.className = 'auth-alert';
        alertEl.textContent = 'Demo credentials loaded! Logging in...';
        alertEl.style.setProperty('display', 'block', 'important');
      }
      handleAuthSubmit(e);
    });
  }

  // Clear auth alert when user types in any auth input
  ['auth-username-input', 'auth-password-input', 'auth-password-confirm'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        const alertEl = document.getElementById('auth-alert');
        if (alertEl) {
          alertEl.style.setProperty('display', 'none', 'important');
          alertEl.textContent = '';
        }
      });
    }
  });

  const userAvatarBtn = document.getElementById('user-avatar-btn');
  const userDropdownPopover = document.getElementById('user-dropdown-popover');
  if (userAvatarBtn && userDropdownPopover) {
    userAvatarBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      userDropdownPopover.style.display = userDropdownPopover.style.display === 'block' ? 'none' : 'block';
    });
  }

  document.addEventListener('click', (e) => {
    if (userDropdownPopover && userAvatarBtn) {
      if (!userAvatarBtn.contains(e.target) && !userDropdownPopover.contains(e.target)) {
        userDropdownPopover.style.display = 'none';
      }
    }
  });

  const btnUserSyncCloud = document.getElementById('btn-user-sync-cloud');
  if (btnUserSyncCloud) {
    btnUserSyncCloud.addEventListener('click', async () => {
      if (userDropdownPopover) userDropdownPopover.style.display = 'none';
      showBannerToast('Syncing songs with cloud database...');
      await syncServerLibrary();
      showBannerToast('Library synced with database!');
    });
  }

  const btnUserLogout = document.getElementById('btn-user-logout');
  if (btnUserLogout) {
    btnUserLogout.addEventListener('click', () => {
      if (userDropdownPopover) userDropdownPopover.style.display = 'none';
      handleLogout(true);
    });
  }

  // Profile modal and header guest profile listeners
  const btnHeaderGuestProfile = document.getElementById('btn-header-profile-guest');
  if (btnHeaderGuestProfile) {
    btnHeaderGuestProfile.addEventListener('click', () => openAuthModal('login'));
  }

  const btnUserViewProfile = document.getElementById('btn-user-view-profile');
  if (btnUserViewProfile) {
    btnUserViewProfile.addEventListener('click', () => {
      if (userDropdownPopover) userDropdownPopover.style.display = 'none';
      openProfileModal();
    });
  }

  const btnCloseProfileModal = document.getElementById('btn-close-profile-modal');
  if (btnCloseProfileModal) {
    btnCloseProfileModal.addEventListener('click', closeProfileModal);
  }

  const btnSaveProfileName = document.getElementById('btn-save-profile-name');
  if (btnSaveProfileName) {
    btnSaveProfileName.addEventListener('click', handleSaveProfileName);
  }

  const btnProfileSyncNow = document.getElementById('btn-profile-sync-now');
  if (btnProfileSyncNow) {
    btnProfileSyncNow.addEventListener('click', async () => {
      showBannerToast('Syncing songs with cloud database...');
      await syncServerLibrary();
      openProfileModal();
      showBannerToast('Cloud database sync complete!');
    });
  }

  const sidebarUserAvatarEl = document.getElementById('sidebar-user-avatar');
  if (sidebarUserAvatarEl) {
    sidebarUserAvatarEl.addEventListener('click', () => {
      if (State.authToken && State.currentUser) {
        openProfileModal();
      } else {
        openAuthModal('login');
      }
    });
  }

  // ==========================================================================
  // CLUSTER & SECURITY CONSOLE DASHBOARD EVENT HANDLERS
  // ==========================================================================
  const btnSecurityDashboard = document.getElementById('btn-header-security-dashboard');
  const securityModalOverlay = document.getElementById('security-modal-overlay');
  const btnCloseSecurityModal = document.getElementById('btn-close-security-modal');
  const btnRefreshTelemetry = document.getElementById('btn-refresh-cluster-telemetry');
  const btnSimulateConflict = document.getElementById('btn-simulate-device-conflict');

  async function updateSecurityTelemetry() {
    try {
      const res = await fetch('/api/load-balancer');
      if (res.ok) {
        const data = await res.json();
        const algoEl = document.getElementById('sec-balancer-algo');
        const workerEl = document.getElementById('sec-worker-info');
        const cpuEl = document.getElementById('sec-cpu-info');
        const ipEl = document.getElementById('sec-client-ip');

        if (algoEl) algoEl.textContent = data.balancer || 'SCHED_RR (Round-Robin)';
        if (workerEl) workerEl.textContent = `Worker #${data.workerId || 1} (PID: ${data.workerPid || 'active'})`;
        if (cpuEl) cpuEl.textContent = `${data.totalCPUs || 4} Cores (${data.isClustered ? 'Clustered' : 'Single'})`;
        if (ipEl) ipEl.textContent = data.clientIp || '127.0.0.1';
      }
    } catch (_) {}

    // Check lease
    const devEl = document.getElementById('sec-lease-device');
    const badgeEl = document.getElementById('sec-lease-badge');
    if (State.authToken) {
      try {
        const leaseRes = await fetch('/api/v1/stream/lease', {
          headers: { 'Authorization': `Bearer ${State.authToken}` }
        });
        if (leaseRes.ok) {
          const lData = await leaseRes.json();
          if (lData.active && lData.lease) {
            if (devEl) devEl.textContent = lData.lease.deviceName || 'Web Player';
            if (badgeEl) { badgeEl.textContent = 'ACTIVE'; badgeEl.className = 'sec-pill green'; }
          } else {
            if (devEl) devEl.textContent = State.isPlaying ? 'Web Player (Local)' : 'None (Idle)';
            if (badgeEl) { badgeEl.textContent = State.isPlaying ? 'ACTIVE' : 'IDLE'; badgeEl.className = State.isPlaying ? 'sec-pill green' : 'sec-pill blue'; }
          }
        }
      } catch (_) {}
    } else {
      if (devEl) devEl.textContent = State.isPlaying ? 'Web Player (Local Only)' : 'None (Idle)';
      if (badgeEl) {
        badgeEl.textContent = State.isPlaying ? 'LOCAL (No Lease)' : 'IDLE';
        badgeEl.className = 'sec-pill blue';
      }
    }

    // Update PoW Latency and Risk Score with real telemetry or explicit example label
    const powLatencyEl = document.getElementById('sec-pow-latency');
    const riskScoreEl = document.getElementById('sec-risk-score');
    if (powLatencyEl) {
      powLatencyEl.textContent = latestSecurityTelemetry.powLatencyMs !== null
        ? `${latestSecurityTelemetry.powLatencyMs} ms (Live)`
        : 'Not tested (Example: ~1-5 ms)';
    }
    if (riskScoreEl) {
      riskScoreEl.textContent = latestSecurityTelemetry.riskScore !== null
        ? `${latestSecurityTelemetry.riskScore} / 100 (${latestSecurityTelemetry.riskScore < 30 ? 'Clean' : 'Elevated'})`
        : 'Not evaluated (Example: 0 / 100)';
    }
  }

  function openSecurityModal() {
    if (securityModalOverlay) {
      securityModalOverlay.style.setProperty('display', 'flex', 'important');
      securityModalOverlay.classList.add('active');
    }
    updateSecurityTelemetry();
  }

  function closeSecurityModal(e) {
    if (e) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
    }
    if (securityModalOverlay) {
      securityModalOverlay.style.setProperty('display', 'none', 'important');
      securityModalOverlay.classList.remove('active');
    }
    if (window.location.hash === '#security') {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } else {
        window.location.hash = '';
      }
    }
  }

  window.openSecurityModal = openSecurityModal;
  window.closeSecurityModal = closeSecurityModal;

  if (btnSecurityDashboard) {
    btnSecurityDashboard.addEventListener('click', openSecurityModal);
  }
  if (btnCloseSecurityModal) {
    btnCloseSecurityModal.addEventListener('click', closeSecurityModal);
    btnCloseSecurityModal.addEventListener('touchstart', closeSecurityModal, { passive: true });
  }
  if (securityModalOverlay) {
    securityModalOverlay.addEventListener('click', (e) => {
      if (e.target === securityModalOverlay) closeSecurityModal(e);
    });
  }

  // Keyboard accessibility: ESC key dismisses the security modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && securityModalOverlay && securityModalOverlay.style.display !== 'none') {
      closeSecurityModal(e);
    }
  });

  // Ensure security modal NEVER opens automatically on website load:
  // Clean up any historical #security URL hash so users never get surprised
  if (window.location.hash === '#security') {
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
  closeSecurityModal();

  if (btnRefreshTelemetry) {
    btnRefreshTelemetry.addEventListener('click', () => {
      updateSecurityTelemetry();
      showFloatingToast('Cluster telemetry refreshed');
    });
  }

  if (btnSimulateConflict) {
    btnSimulateConflict.addEventListener('click', async () => {
      if (!State.authToken) {
        showFloatingToast('Please log in first to test stream leasing');
        return;
      }
      try {
        showFloatingToast('Simulating playback from iPhone in Kitchen...');
        const res = await fetch('/api/v1/stream/lease', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${State.authToken}`
          },
          body: JSON.stringify({
            deviceId: 'iphone_kitchen_' + Date.now(),
            deviceName: 'iPhone (Kitchen)'
          })
        });
        if (res.ok) {
          updateSecurityTelemetry();
          showBannerToast('Conflict simulated: iPhone Kitchen claimed the lease! Next web heartbeat will pause.', 5000);
        }
      } catch (_) {}
    });
  }

  // Check and update auth UI on startup
  updateAuthUI();

  // Initialize Library UI immediately from local storage for instant paint
  renderSidebarLibrary();
  loadUserPlaylists();
  updatePlayerUI();
  logUbiEvent('hitSessionStart', 'desktop-find.browseAll');

  // Wire visibilitychange wake-lock & mobile background audio continuity
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      requestWakeLock();
    } else {
      releaseWakeLock();
      const isTouch = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
      if (isTouch && State.isPlaying && State.activeEngine === 'youtube') {
        handleMobileLockScreenSuspension();
      }
    }
  });

  // Handle shared ?track=<id> deep link on startup
  try {
    const trackParam = new URLSearchParams(window.location.search).get('track');
    if (trackParam) {
      const localPool = [...CURATED_TRACKS, ...(State.libraryTracks || [])];
      const match = localPool.find(t => t.id === trackParam);
      if (match) {
        State.currentTrack = match;
        if (!State.queue.some(t => t.id === match.id)) State.queue.unshift(match);
        State.queueIndex = Math.max(0, State.queue.findIndex(t => t.id === match.id));
        updatePlayerUI();
        renderQueueList();
        showBannerToast(`Loaded shared track: ${match.name} by ${match.artist}`, 3000);
      }
    }
  } catch (_) {}

  // Defer non-critical background synchronization & pre-resolution to prevent startup contention
  setTimeout(() => {
    prefetchTracksBatch(CURATED_TRACKS, 8);
    syncServerLibrary();
    if (window.SpotifyParity && typeof window.SpotifyParity.init === 'function') {
      window.SpotifyParity.init();
    }

    if (State.authToken) {
      fetch('/api/auth/me', {
        headers: { 'Authorization': `Bearer ${State.authToken}` }
      })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(data => {
        if (data && data.user) {
          State.currentUser = data.user;
          localStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user));
          updateAuthUI();
        }
      })
      .catch(() => {
        handleLogout(false);
      });
    }
  }, 20);

  // Register Android PWA Service Worker for standalone installability and instant caching
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
});
