const fs = require('fs');
const path = require('path');

const appJs = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const parityJs = fs.existsSync(path.join(__dirname, 'spotify-parity.js'))
  ? fs.readFileSync(path.join(__dirname, 'spotify-parity.js'), 'utf8')
  : '';
const combinedJs = appJs + '\n' + parityJs;

// Verify that all functions referenced by event listeners exist
const checkedFns = [
  'openAuthModal',
  'closeAuthModal',
  'handleAuthSubmit',
  'openProfileModal',
  'closeProfileModal',
  'handleSaveProfileName',
  'openChatModal',
  'closeChatModal',
  'openFeedbackModal',
  'closeFeedbackModal',
  'handleFeedbackSubmit',
  'openLyricsModal',
  'closeLyricsModal',
  'openCreatePlaylistModal',
  'closeCreatePlaylistModal',
  'openEqualizerModal',
  'closeEqualizerModal',
  'openSecurityModal',
  'closeSecurityModal',
  'initVoiceSearch',
  'playAllSongs',
  'playAllPlaylists',
  'renderBrowseAll',
  'renderQueueList',
  'setCategoryFilter',
  'openWhatsNewModal',
  'closeWhatsNewModal',
  'openEditPlaylistModal',
  'closeEditPlaylistModal',
  'showRichArtistDetail',
  'renderQueueDrawer',
  'clearAllAppCaches',
  'togglePopoutMiniplayer',
  'initWebAudioEQ',
  'applyAudioDSPSettings'
];

console.log('=== FUNCTION EXISTENCE CHECK ===');
let missing = 0;
for (const fn of checkedFns) {
  const hasFn = combinedJs.includes(`function ${fn}`) || combinedJs.includes(`${fn} =`);
  if (!hasFn) missing++;
  console.log(`${fn.padEnd(30)}: ${hasFn ? '✅ EXISTS' : '❌ MISSING'}`);
}
process.exit(missing > 0 ? 1 : 0);

