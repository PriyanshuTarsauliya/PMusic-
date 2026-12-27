package com.example.ben

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.Executors

object PlaybackManager {
    private const val TAG = "PlaybackManager"

    enum class Engine {
        NONE, YOUTUBE, MEDIA_PLAYER
    }

    private var activeEngine: Engine = Engine.NONE
    private var mediaPlayer: MediaPlayer? = null
    @SuppressLint("StaticFieldLeak")
    private var webView: WebView? = null
    @SuppressLint("StaticFieldLeak")
    private var appContext: Context? = null
    private var isYtReady: Boolean = false
    private var pendingVideoId: String? = null
    private var audioManager: AudioManager? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private val handler: Handler? by lazy {
        try {
            Handler(Looper.getMainLooper())
        } catch (_: Throwable) {
            null
        }
    }

    private fun postMain(action: () -> Unit) {
        val h = handler
        if (h != null) h.post(action) else action()
    }
    private val leaseExecutor = Executors.newSingleThreadExecutor()
    private val deviceId: String = "android_" + UUID.randomUUID().toString().take(8)
    private val deviceName: String = "Android Client"
    var onStreamDisplaced: ((deviceName: String) -> Unit)? = null
    var authToken: String? = null

    private val leaseHeartbeatRunnable = object : Runnable {
        override fun run() {
            if (isPlaying) {
                heartbeatStreamLease()
                handler?.postDelayed(this, 15000)
            }
        }
    }

    var currentSong: Song? = null
        private set

    var isPlaying: Boolean = false
        private set

    var queue: MutableList<Song> = mutableListOf()
        private set

    private var queueIndex: Int = 0

    enum class RepeatMode {
        OFF, ALL, ONE
    }

    var isShuffleEnabled: Boolean = false
        private set

    var repeatMode: RepeatMode = RepeatMode.OFF
        private set

    var crossfadeSec: Int = 0
    var autoPlayEnabled: Boolean = true
    var fastStartMode: Boolean = true
    var smartShuffleEnabled: Boolean = false
    var normalizeVolume: Boolean = false
    var monoAudio: Boolean = false
    @Volatile var lastPositionMs: Long = 0L
    @Volatile var lastDurationMs: Long = 0L
    private var lastNotifSyncAtMs: Long = 0L
    private var consecutiveYtErrors: Int = 0
    private var crossfadeTriggeredSongId: String? = null
    private var activeNativeEqualizer: Equalizer? = null
    private var activeLoudnessEnhancer: LoudnessEnhancer? = null
    private var activeLocalDurationMs: Int = 0

    fun isLocalSong(song: Song): Boolean {
        return SpotifyParityParsers.isLocalSong(song)
    }

    fun initSettings(context: Context) {
        appContext = context.applicationContext
        SpotifySearchEngine.init(context)
        val prefs = context.applicationContext.getSharedPreferences("pmusic_equalizer_prefs", Context.MODE_PRIVATE)
        crossfadeSec = prefs.getInt("eq_crossfade_sec", 0).coerceIn(0, 12)
        autoPlayEnabled = prefs.getBoolean("eq_autoplay", true)
        fastStartMode = prefs.getBoolean("eq_fast_start", true)
        normalizeVolume = prefs.getBoolean("eq_normalize_volume", false)
        monoAudio = prefs.getBoolean("eq_mono_audio", false)
    }

    fun updatePlaybackPreferences(
        context: Context,
        crossfade: Int,
        autoplay: Boolean,
        fastStart: Boolean,
        normalize: Boolean = normalizeVolume,
        mono: Boolean = monoAudio
    ) {
        appContext = context.applicationContext
        crossfadeSec = crossfade.coerceIn(0, 12)
        autoPlayEnabled = autoplay
        fastStartMode = fastStart
        normalizeVolume = normalize
        monoAudio = mono
        context.applicationContext.getSharedPreferences("pmusic_equalizer_prefs", Context.MODE_PRIVATE)
            .edit()
            .putInt("eq_crossfade_sec", crossfadeSec)
            .putBoolean("eq_autoplay", autoPlayEnabled)
            .putBoolean("eq_fast_start", fastStartMode)
            .putBoolean("eq_normalize_volume", normalizeVolume)
            .putBoolean("eq_mono_audio", monoAudio)
            .apply()
        val quality = if (fastStartMode) "medium" else "hd720"
        val ytVol = if (normalizeVolume) 100 else 90
        webView?.post {
            webView?.evaluateJavascript("if(typeof setTargetQuality==='function')setTargetQuality('$quality');if(player && typeof player.setVolume==='function')player.setVolume($ytVol);", null)
        }
        applySavedEqualizer(context, getAudioSessionId())
    }

    fun applySavedEqualizer(context: Context, audioSessionId: Int?) {
        val prefs = context.applicationContext.getSharedPreferences("pmusic_equalizer_prefs", Context.MODE_PRIVATE)
        val enabled = prefs.getBoolean("eq_enabled", true)
        val normalize = prefs.getBoolean("eq_normalize_volume", normalizeVolume)
        val gains = IntArray(5) { idx -> prefs.getInt("eq_band_$idx", 0) }
        try {
            if (audioSessionId == null || audioSessionId <= 0) return
            activeNativeEqualizer?.release()
            activeNativeEqualizer = Equalizer(0, audioSessionId).apply {
                this.enabled = enabled
                if (enabled) {
                    val bands = numberOfBands.toInt().coerceAtMost(5)
                    val minLvl = bandLevelRange[0]
                    val maxLvl = bandLevelRange[1]
                    for (i in 0 until bands) {
                        val level = ((gains[i] / 12f) * maxLvl).toInt().coerceIn(minLvl.toInt(), maxLvl.toInt())
                        setBandLevel(i.toShort(), level.toShort())
                    }
                }
            }
            activeLoudnessEnhancer?.release()
            activeLoudnessEnhancer = LoudnessEnhancer(audioSessionId).apply {
                setTargetGain(if (normalize) 350 else 0)
                this.enabled = normalize
            }
        } catch (_: Exception) {}
    }

    fun seekByMs(deltaMs: Int) {
        val dur = currentSong?.getDurationMs() ?: 180000
        if (activeEngine == Engine.YOUTUBE) {
            val deltaSec = deltaMs / 1000f
            webView?.post {
                webView?.evaluateJavascript(
                    "if(player && typeof player.getCurrentTime==='function'){ var t=Math.max(0, (player.getCurrentTime()||0) + ($deltaSec)); player.seekTo(t, true); }",
                    null
                )
            }
        } else {
            val target = (mediaPlayerProgressMs.toInt() + deltaMs).coerceIn(0, dur)
            seekTo(target)
        }
    }

    fun startRadio(song: Song, onStarted: ((List<Song>) -> Unit)? = null) {
        SpotifySearchEngine.fetchRadioTracks(song.artist, song.title) { tracks ->
            val combined = listOf(song) + tracks.filter { it.id != song.id }
            setQueueAndPlay(combined, 0)
            onStarted?.invoke(combined)
        }
    }

    fun toggleShuffle(): Boolean {
        isShuffleEnabled = !isShuffleEnabled
        if (!isShuffleEnabled) smartShuffleEnabled = false
        notifyPlaybackModes()
        return isShuffleEnabled
    }

    fun toggleRepeat(): RepeatMode {
        repeatMode = when (repeatMode) {
            RepeatMode.OFF -> RepeatMode.ALL
            RepeatMode.ALL -> RepeatMode.ONE
            RepeatMode.ONE -> RepeatMode.OFF
        }
        notifyPlaybackModes()
        return repeatMode
    }

    var playbackSpeed: Float = 1.0f
        private set

    fun cyclePlaybackSpeed(): Float {
        val speeds = floatArrayOf(0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 2.0f)
        val cur = playbackSpeed
        var curIdx = speeds.indexOfFirst { kotlin.math.abs(it - cur) < 0.05f }
        if (curIdx < 0) curIdx = 2
        val nextIdx = (curIdx + 1) % speeds.size
        val newSpeed = speeds[nextIdx]
        setPlaybackSpeed(newSpeed)
        return newSpeed
    }

    fun setPlaybackSpeed(speed: Float) {
        playbackSpeed = speed
        if (activeEngine == Engine.MEDIA_PLAYER) {
            applySpeedToMediaPlayer(speed)
        } else if (activeEngine == Engine.YOUTUBE) {
            applySpeedToYouTube(speed)
        }
        listeners.forEach { it.onPlaybackSpeedChanged(speed) }
    }

    private fun applySpeedToYouTube(speed: Float) {
        webView?.post {
            webView?.evaluateJavascript(
                "if (typeof setPlaybackSpeed === 'function') { setPlaybackSpeed($speed); } else if (window.player && typeof window.player.setPlaybackRate === 'function') { window.player.setPlaybackRate($speed); }",
                null
            )
        }
    }

    private fun applySpeedToMediaPlayer(speed: Float) {
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
            try {
                val mp = mediaPlayer ?: return
                val wasPlaying = mp.isPlaying
                val params = mp.playbackParams
                params.speed = speed
                // Lock pitch to 1.0f to prevent pitch-shifting (chipmunk at high speed / deep monster at slow speed)
                params.pitch = 1.0f
                params.audioFallbackMode = android.media.PlaybackParams.AUDIO_FALLBACK_MODE_DEFAULT
                mp.playbackParams = params
                if (!wasPlaying && mp.isPlaying) {
                    mp.pause()
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed to set media player speed: ${e.message}")
            }
        }
    }

    fun resume() {
        if (!isPlaying) togglePlayPause()
    }

    fun updateMediaNotification() {
        val ctx = appContext ?: webView?.context?.applicationContext ?: return
        val song = currentSong ?: return
        MediaPlaybackService.updateNotification(
            ctx,
            song,
            isPlaying,
            lastPositionMs,
            lastDurationMs.takeIf { it > 0L } ?: song.getDurationMs().toLong()
        )
    }

    private fun ensureAudioFocus(context: Context) {
        if (audioManager == null) {
            audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        }
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (audioFocusRequest == null) {
                val attr = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
                audioFocusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attr)
                    .setAcceptsDelayedFocusGain(true)
                    .setOnAudioFocusChangeListener { focus ->
                        when (focus) {
                            AudioManager.AUDIOFOCUS_LOSS,
                            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                                if (isPlaying) pause()
                            }
                            AudioManager.AUDIOFOCUS_GAIN -> {
                                if (!isPlaying && currentSong != null) resume()
                            }
                        }
                    }
                    .build()
            }
            audioFocusRequest?.let { am.requestAudioFocus(it) }
        } else {
            @Suppress("DEPRECATION")
            am.requestAudioFocus(
                { focus ->
                    when (focus) {
                        AudioManager.AUDIOFOCUS_LOSS,
                        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                            if (isPlaying) pause()
                        }
                        AudioManager.AUDIOFOCUS_GAIN -> {
                            if (!isPlaying && currentSong != null) resume()
                        }
                    }
                },
                AudioManager.STREAM_MUSIC,
                AudioManager.AUDIOFOCUS_GAIN
            )
        }
    }

    private fun abandonAudioFocus() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
        } else {
            @Suppress("DEPRECATION")
            am.abandonAudioFocus(null)
        }
    }

    private fun notifyPlaybackModes() {
        listeners.forEach {
            it.onPlaybackModeChanged(isShuffleEnabled, repeatMode)
        }
    }

    interface PlaybackListener {
        fun onSongChanged(song: Song)
        fun onPlaybackStateChanged(isPlaying: Boolean)
        fun onProgressUpdate(currentPositionMs: Int, totalDurationMs: Int)
        fun onPlaybackModeChanged(isShuffle: Boolean, repeatMode: RepeatMode) {}
        fun onPlaybackSpeedChanged(speed: Float) {}
        fun onQueueChanged() {}
    }

    private val listeners = mutableListOf<PlaybackListener>()

    fun addListener(listener: PlaybackListener) {
        if (!listeners.contains(listener)) {
            listeners.add(listener)
            currentSong?.let {
                listener.onSongChanged(it)
                listener.onPlaybackStateChanged(isPlaying)
            }
            listener.onPlaybackModeChanged(isShuffleEnabled, repeatMode)
        }
    }

    fun removeListener(listener: PlaybackListener) {
        listeners.remove(listener)
    }

    // Progress runnable for MediaPlayer fallback (tracks 100% full song duration)
    private var mediaPlayerProgressMs: Double = 0.0
    private var mediaPlayerLastTickTime: Long = 0L

    private val progressRunnable = object : Runnable {
        override fun run() {
            if (activeEngine == Engine.MEDIA_PLAYER && isPlaying) {
                val song = currentSong
                if (song != null) {
                    if (isLocalSong(song)) {
                        try {
                            val mp = mediaPlayer
                            if (mp != null) {
                                val currentPos = mp.currentPosition.coerceAtLeast(0)
                                val totalDuration = (if (activeLocalDurationMs > 0) activeLocalDurationMs else mp.duration)
                                    .takeIf { it > 0 } ?: song.getDurationMs()
                                listeners.forEach { it.onProgressUpdate(currentPos, totalDuration) }
                            }
                        } catch (_: Exception) {}
                    } else {
                        val now = System.currentTimeMillis()
                        if (mediaPlayerLastTickTime > 0) {
                            val delta = (now - mediaPlayerLastTickTime) * playbackSpeed
                            mediaPlayerProgressMs += delta
                        }
                        mediaPlayerLastTickTime = now

                        val totalDuration = song.getDurationMs()
                        val currentPos = mediaPlayerProgressMs.toInt()
                        lastPositionMs = currentPos.toLong().coerceAtLeast(0L)
                        lastDurationMs = totalDuration.toLong().coerceAtLeast(0L)
                        if (currentPos >= totalDuration) {
                            Log.d(TAG, "MediaPlayer reached full song duration: ${totalDuration}ms. Auto-advancing...")
                            playNext(fromEnded = true)
                            return
                        }
                        listeners.forEach { it.onProgressUpdate(currentPos, totalDuration) }
                        if (now - lastNotifSyncAtMs >= 3000L) {
                            lastNotifSyncAtMs = now
                            updateMediaNotification()
                        }
                    }
                }
            }
            if (isPlaying) {
                handler?.postDelayed(this, 150)
            }
        }
    }

    class AndroidBridge {
        @JavascriptInterface
        fun onPlayerReady() {
            Log.d(TAG, "YouTube Player Ready on Android")
            isYtReady = true
            val pending = pendingVideoId
            if (!pending.isNullOrBlank()) {
                pendingVideoId = null
                val cleanPending = pending.replace(Regex("[^a-zA-Z0-9_-]"), "")
                postMain {
                    webView?.evaluateJavascript("loadAndPlay('$cleanPending');", null)
                }
            }
        }

        @JavascriptInterface
        fun onStateChange(state: Int) {
            // YT.PlayerState: -1 (unstarted), 0 (ended), 1 (playing), 2 (paused), 3 (buffering), 5 (cued)
            postMain {
                when (state) {
                    1 -> {
                        activeEngine = Engine.YOUTUBE
                        isPlaying = true
                        consecutiveYtErrors = 0
                        currentSong?.let { song ->
                            listeners.forEach {
                                it.onSongChanged(song)
                                it.onPlaybackStateChanged(true)
                            }
                        }
                        updateMediaNotification()
                    }
                    2 -> {
                        if (activeEngine == Engine.YOUTUBE) {
                            isPlaying = false
                            listeners.forEach { it.onPlaybackStateChanged(false) }
                updateMediaNotification()
                        }
                    }
                    0 -> {
                        if (activeEngine == Engine.YOUTUBE) {
                            Log.d(TAG, "Full YouTube song completed, auto-advancing to next track...")
                            playNext(fromEnded = true)
                        }
                    }
                }
            }
        }

        @JavascriptInterface
        fun onProgressUpdate(currentMs: Int, durationMs: Int) {
            if (activeEngine == Engine.YOUTUBE && isPlaying) {
                postMain {
                    val song = currentSong
                    val actualTotal = if (durationMs > 30000) durationMs else (song?.getDurationMs() ?: durationMs)
                    lastPositionMs = currentMs.toLong().coerceAtLeast(0L)
                    lastDurationMs = actualTotal.toLong().coerceAtLeast(0L)
                    listeners.forEach { it.onProgressUpdate(currentMs, actualTotal) }
                    val now = System.currentTimeMillis()
                    if (now - lastNotifSyncAtMs >= 3000L) {
                        lastNotifSyncAtMs = now
                        updateMediaNotification()
                    }

                    // Smooth volume fade-out & advance when Crossfade > 0
                    val cfMs = crossfadeSec * 1000
                    if (cfMs > 0 && actualTotal > cfMs + 4000 && (actualTotal - currentMs) <= cfMs && song != null) {
                        val remRatio = ((actualTotal - currentMs).toFloat() / cfMs.toFloat()).coerceIn(0.05f, 1f)
                        val volPct = (remRatio * 100f).toInt()
                        webView?.evaluateJavascript("if(player && typeof player.setVolume==='function')player.setVolume($volPct);", null)
                        if ((actualTotal - currentMs) <= 450 && crossfadeTriggeredSongId != song.id) {
                            crossfadeTriggeredSongId = song.id
                            playNext(fromEnded = true)
                        }
                    }
                }
            }
        }

        @JavascriptInterface
        fun onError(code: Int) {
            Log.w(TAG, "YouTube player error code=$code")
            postMain {
                val song = currentSong
                if (song != null && song.audioUrl.isNotBlank() && !song.audioUrl.contains("youtube.com/watch")) {
                    consecutiveYtErrors = 0
                    playViaMediaPlayer(song)
                } else if (consecutiveYtErrors < 2) {
                    consecutiveYtErrors += 1
                    playNext(fromEnded = true)
                } else {
                    consecutiveYtErrors = 0
                    isPlaying = false
                    listeners.forEach { it.onPlaybackStateChanged(false) }
                    updateMediaNotification()
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    fun ensurePersistentWebView(context: Context) {
        val appCtx = context.applicationContext
        appContext = appCtx
        if (this.webView != null) {
            this.webView?.resumeTimers()
            return
        }
        val persistentView = WebView(appCtx)
        attachWebView(persistentView)
    }

    @SuppressLint("SetJavaScriptEnabled")
    fun attachWebView(view: WebView) {
        this.webView = view
        if (appContext == null) appContext = view.context.applicationContext
        view.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        view.resumeTimers()
        view.settings.apply {
            javaScriptEnabled = true
            mediaPlaybackRequiresUserGesture = false
            domStorageEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            loadWithOverviewMode = true
            useWideViewPort = true
            // Modern Chrome User-Agent prevents YouTube error 150 on mobile webview
            userAgentString = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"
        }
        view.webChromeClient = WebChromeClient()
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean = false
        }
        view.addJavascriptInterface(AndroidBridge(), "AndroidBridge")

        val html = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
              <style>
                * { margin:0; padding:0; box-sizing:border-box; }
                html, body { width:100%; height:100%; background:#000; overflow:hidden; }
                #player { width:100%; height:100%; }
              </style>
            </head>
            <body>
              <div id="player"></div>
              <script>
                var tag = document.createElement('script');
                tag.src = "https://www.youtube.com/iframe_api";
                var firstScript = document.getElementsByTagName('script')[0];
                firstScript.parentNode.insertBefore(tag, firstScript);

                var player = null;
                var isReady = false;
                var pendingVideoId = null;
                var currentPlaybackRate = 1.0;
                var targetQuality = '${if (fastStartMode) "medium" else "hd720"}';

                function setTargetQuality(q) {
                  targetQuality = q || 'medium';
                  if (player && typeof player.setPlaybackQuality === 'function') {
                    try { player.setPlaybackQuality(targetQuality); } catch(e) {}
                  }
                }
                window.setTargetQuality = setTargetQuality;

                function enforceSpeed() {
                  if (!player || typeof player.setPlaybackRate !== 'function') return;
                  var target = currentPlaybackRate || 1.0;
                  try {
                    player.setPlaybackRate(target);
                  } catch(e) {}
                }

                function setPlaybackSpeed(rate) {
                  var numRate = parseFloat(rate);
                  if (isNaN(numRate)) numRate = 1.0;
                  currentPlaybackRate = numRate;
                  enforceSpeed();
                }
                window.setPlaybackSpeed = setPlaybackSpeed;

                function onYouTubeIframeAPIReady() {
                  player = new YT.Player('player', {
                    height: '100%',
                    width: '100%',
                    videoId: 'fHI8X4OXluQ',
                    playerVars: {
                      autoplay: 0,
                      controls: 0,
                      playsinline: 1,
                      rel: 0,
                      fs: 0,
                      modestbranding: 1,
                      iv_load_policy: 3,
                      enablejsapi: 1,
                      origin: 'https://www.youtube-nocookie.com'
                    },
                    events: {
                      onReady: function(e) {
                        isReady = true;
                        window.player = player;
                        window.ytPlayer = player;
                        setTargetQuality(targetQuality);
                        enforceSpeed();
                        AndroidBridge.onPlayerReady();
                        if (pendingVideoId) {
                          loadAndPlay(pendingVideoId, pendingStartSec || 0);
                          pendingVideoId = null;
                          pendingStartSec = 0;
                        }
                      },
                      onStateChange: function(e) {
                        if (e.data === 1) {
                          enforceSpeed();
                          setTargetQuality(targetQuality);
                        }
                        AndroidBridge.onStateChange(e.data);
                      },
                      onError: function(e) {
                        AndroidBridge.onError(e.data);
                      }
                    }
                  });

                  setInterval(function() {
                    if (player && typeof player.getCurrentTime === 'function' && typeof player.getDuration === 'function') {
                      var cur = player.getCurrentTime();
                      var dur = player.getDuration();
                      if (dur > 0) {
                        AndroidBridge.onProgressUpdate(Math.round(cur * 1000), Math.round(dur * 1000));
                      }
                    }
                  }, 150);
                }

                var pendingStartSec = 0;
                function loadAndPlay(vId, startSec) {
                  var s = parseFloat(startSec) || 0;
                  if (!isReady || !player || typeof player.loadVideoById !== 'function') {
                    pendingVideoId = vId;
                    pendingStartSec = s;
                    return;
                  }
                  try {
                    if (typeof player.setVolume === 'function') player.setVolume(100);
                    player.loadVideoById({
                      videoId: vId,
                      startSeconds: s,
                      suggestedQuality: targetQuality
                    });
                    player.playVideo();
                  } catch(e) {
                    player.loadVideoById(vId, s);
                    player.playVideo();
                  }
                  setTimeout(function() {
                    enforceSpeed();
                  }, 80);
                }

                function pauseVideo() {
                  if (player && typeof player.pauseVideo === 'function') {
                    player.pauseVideo();
                  }
                }

                function playVideo() {
                  if (player && typeof player.playVideo === 'function') {
                    player.playVideo();
                  }
                }

                function stopVideo() {
                  if (player && typeof player.stopVideo === 'function') {
                    player.stopVideo();
                  }
                }

                function seekTo(sec) {
                  if (player && typeof player.seekTo === 'function') {
                    player.seekTo(sec, true);
                  }
                }
              </script>
            </body>
            </html>
        """.trimIndent()

        view.loadDataWithBaseURL("https://www.youtube-nocookie.com", html, "text/html", "UTF-8", null)
    }

    fun setQueueAndPlay(songs: List<Song>, startIndex: Int = 0) {
        queue.clear()
        queue.addAll(songs)
        if (queue.isNotEmpty() && (startIndex in queue.indices)) {
            queueIndex = startIndex
            SpotifySearchEngine.resolveBatchAsync(songs.drop(startIndex), 10)
            listeners.forEach { it.onQueueChanged() }
            playSong(queue[queueIndex])
        } else {
            listeners.forEach { it.onQueueChanged() }
        }
    }

    fun getCurrentQueueIndex(): Int = queueIndex

    fun playQueueIndex(index: Int): Boolean {
        if (index !in queue.indices) return false
        queueIndex = index
        playSong(queue[index])
        listeners.forEach { it.onQueueChanged() }
        return true
    }

    fun moveQueueItemUp(index: Int): Boolean {
        if (index !in 1 until queue.size) return false
        queueIndex = QueueStateHelper.moveUp(queue, queueIndex, index)
        listeners.forEach { it.onQueueChanged() }
        return true
    }

    fun moveQueueItemDown(index: Int): Boolean {
        if (index !in 0 until queue.size - 1) return false
        queueIndex = QueueStateHelper.moveDown(queue, queueIndex, index)
        listeners.forEach { it.onQueueChanged() }
        return true
    }

    fun removeFromQueue(index: Int): Song? {
        val (removed, newIndex) = QueueStateHelper.removeAt(queue, queueIndex, index)
        queueIndex = newIndex
        if (removed != null) {
            listeners.forEach { it.onQueueChanged() }
        }
        return removed
    }

    private fun prefetchUpcomingInQueue() {
        if (queue.isEmpty()) return
        val upcoming = (1..3).mapNotNull { offset -> queue.getOrNull(queueIndex + offset) }
        if (upcoming.isNotEmpty()) {
            SpotifySearchEngine.resolveBatchAsync(upcoming, 3)
        }
    }

    fun playSong(song: Song) {
        if (queue.getOrNull(queueIndex)?.id != song.id) {
            val foundIdx = queue.indexOfFirst { it.id == song.id }
            if (foundIdx >= 0) queueIndex = foundIdx
        }
        currentSong = song
        crossfadeTriggeredSongId = null
        listeners.forEach { it.onSongChanged(song) }
        val ctx = appContext ?: webView?.context?.applicationContext
        if (ctx != null) {
            ensureAudioFocus(ctx)
            lastPositionMs = 0L
            lastDurationMs = song.getDurationMs().toLong()
            MediaPlaybackService.startService(ctx, song, true, 0L, lastDurationMs)
        }

        if (isLocalSong(song)) {
            playViaMediaPlayer(song)
            return
        }

        // 1. Check in-memory + disk-persisted YouTube ID cache for 0ms startup
        val yId = song.youtubeId ?: SpotifySearchEngine.getCachedYouTubeId(song.artist, song.title)?.also { song.youtubeId = it }
        if (!yId.isNullOrBlank()) {
            playViaYouTube(yId, song, 0f)
            prefetchUpcomingInQueue()
            return
        }

        // 2. Start preview immediately ONLY if available & valid, AND continue from elapsed offset once YouTube resolves
        val startedPreview = song.audioUrl.isNotBlank() && !song.audioUrl.contains("youtube.com/watch")
        if (startedPreview) {
            playViaMediaPlayer(song)
        }

        // 3. Resolve YouTube full song ID in background and resume seamlessly from current elapsed second (no 0:00 restart!)
        SpotifySearchEngine.resolveYouTubeId(song.artist, song.title) { resolvedId ->
            if (!resolvedId.isNullOrBlank()) {
                song.youtubeId = resolvedId
                if (currentSong?.id == song.id) {
                    val elapsedSec = if (activeEngine == Engine.MEDIA_PLAYER) (mediaPlayerProgressMs / 1000.0).toFloat() else 0f
                    playViaYouTube(resolvedId, song, elapsedSec)
                    prefetchUpcomingInQueue()
                }
            }
        }
    }

    private fun playViaYouTube(videoId: String, song: Song, startSec: Float = 0f) {
        claimStreamLease()
        stopMediaPlayer()
        activeEngine = Engine.YOUTUBE
        isPlaying = true
        listeners.forEach {
            it.onSongChanged(song)
            it.onPlaybackStateChanged(true)
        }

        val cleanVideoId = videoId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        if (!isYtReady) {
            pendingVideoId = cleanVideoId
        }

        webView?.post {
            webView?.evaluateJavascript("loadAndPlay('$cleanVideoId', $startSec);", null)
            if (playbackSpeed != 1.0f) {
                applySpeedToYouTube(playbackSpeed)
            }
        }
    }

    private fun playViaMediaPlayer(song: Song) {
        claimStreamLease()
        if (song.audioUrl.isBlank()) {
            Log.w(TAG, "Cannot play song with blank audioUrl: ${song.title}")
            isPlaying = false
            listeners.forEach { it.onPlaybackStateChanged(false) }
                updateMediaNotification()
            return
        }

        stopYouTube()
        activeEngine = Engine.MEDIA_PLAYER
        val isLocal = isLocalSong(song)
        activeLocalDurationMs = 0

        try {
            handler?.removeCallbacks(progressRunnable)
            mediaPlayer?.stop()
            mediaPlayer?.release()
            mediaPlayer = null

            val ctx = appContext ?: webView?.context?.applicationContext
            mediaPlayer = MediaPlayer().apply {
                setAudioAttributes(
                    AudioAttributes.Builder()
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .build(),
                )
                if ((song.audioUrl.startsWith("content://", true) || song.audioUrl.startsWith("file://", true)) && ctx != null) {
                    setDataSource(ctx, Uri.parse(song.audioUrl))
                } else {
                    setDataSource(song.audioUrl)
                }
                isLooping = !isLocal
                if (isLocal) {
                    setOnCompletionListener {
                        postMain { playNext(fromEnded = true) }
                    }
                }
                setOnPreparedListener { mp ->
                    mediaPlayerProgressMs = 0.0
                    mediaPlayerLastTickTime = System.currentTimeMillis()
                    if (isLocal && mp.duration > 0) {
                        activeLocalDurationMs = mp.duration
                    }
                    (appContext ?: webView?.context)?.let { applySavedEqualizer(it, mp.audioSessionId) }
                    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M && playbackSpeed != 1.0f) {
                        applySpeedToMediaPlayer(playbackSpeed)
                    }
                    mp.start()
                    this@PlaybackManager.isPlaying = true
                    listeners.forEach {
                        it.onSongChanged(song)
                        it.onPlaybackStateChanged(true)
                    }
                    handler?.post(progressRunnable)
                }
                setOnErrorListener { _, what, extra ->
                    Log.e(TAG, "MediaPlayer error what=$what extra=$extra on ${song.title}")
                    this@PlaybackManager.isPlaying = false
                    handler?.removeCallbacks(progressRunnable)
                    listeners.forEach { it.onPlaybackStateChanged(false) }
                updateMediaNotification()
                    true
                }
                prepareAsync()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error playing song: ${e.message}")
            isPlaying = false
            listeners.forEach { it.onPlaybackStateChanged(false) }
                updateMediaNotification()
        }
    }

    private fun stopMediaPlayer() {
        handler?.removeCallbacks(progressRunnable)
        try {
            mediaPlayer?.stop()
            mediaPlayer?.release()
        } catch (_: Exception) {}
        mediaPlayer = null
    }

    private fun stopYouTube() {
        webView?.post {
            webView?.evaluateJavascript("stopVideo();", null)
        }
    }

    fun pause() {
        if (isPlaying) {
            togglePlayPause()
        }
    }

    fun addToQueue(song: Song) {
        queue.add(song)
        listeners.forEach {
            it.onSongChanged(currentSong ?: song)
            it.onQueueChanged()
        }
    }

    fun playNextInQueue(song: Song) {
        if (queue.isEmpty()) {
            queue.add(song)
            playSong(song)
            listeners.forEach { it.onQueueChanged() }
            return
        }
        val insertIndex = queueIndex + 1
        if (insertIndex <= queue.size) {
            queue.add(insertIndex, song)
        } else {
            queue.add(song)
        }
        listeners.forEach { it.onQueueChanged() }
    }

    fun clearQueue() {
        queue.clear()
        queueIndex = 0
        listeners.forEach { it.onQueueChanged() }
    }

    private fun claimStreamLease() {
        val token = authToken
        if (token.isNullOrBlank()) return
        leaseExecutor.execute {
            try {
                val url = URL(BackendConfig.getUrl("/api/v1/stream/lease/claim"))
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 2500
                    readTimeout = 2500
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("Authorization", "Bearer $token")
                }
                val payload = JSONObject().apply {
                    put("deviceId", deviceId)
                    put("deviceName", deviceName)
                }
                conn.outputStream.use { it.write(payload.toString().toByteArray()) }
                val code = conn.responseCode
                if (code == 409) {
                    val res = conn.errorStream?.bufferedReader()?.use { it.readText() } ?: ""
                    val json = JSONObject(res)
                    val playingOn = json.optString("playingOn", "another device")
                    postMain {
                        pause()
                        onStreamDisplaced?.invoke(playingOn)
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {}
        }
        handler?.removeCallbacks(leaseHeartbeatRunnable)
        handler?.postDelayed(leaseHeartbeatRunnable, 15000)
    }

    private fun heartbeatStreamLease() {
        val token = authToken
        if (token.isNullOrBlank()) return
        leaseExecutor.execute {
            try {
                val url = URL(BackendConfig.getUrl("/api/v1/stream/lease/heartbeat"))
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 2500
                    readTimeout = 2500
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("Authorization", "Bearer $token")
                }
                val payload = JSONObject().apply {
                    put("deviceId", deviceId)
                }
                conn.outputStream.use { it.write(payload.toString().toByteArray()) }
                val code = conn.responseCode
                if (code == 409) {
                    val res = conn.errorStream?.bufferedReader()?.use { it.readText() } ?: ""
                    val json = JSONObject(res)
                    val playingOn = json.optString("playingOn", "another device")
                    postMain {
                        pause()
                        onStreamDisplaced?.invoke(playingOn)
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {}
        }
    }

    private fun releaseStreamLease() {
        handler?.removeCallbacks(leaseHeartbeatRunnable)
        val token = authToken
        if (token.isNullOrBlank()) return
        leaseExecutor.execute {
            try {
                val url = URL(BackendConfig.getUrl("/api/v1/stream/lease/release"))
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 2000
                    readTimeout = 2000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("Authorization", "Bearer $token")
                }
                val payload = JSONObject().apply {
                    put("deviceId", deviceId)
                }
                conn.outputStream.use { it.write(payload.toString().toByteArray()) }
                conn.responseCode
                conn.disconnect()
            } catch (_: Exception) {}
        }
    }

    fun togglePlayPause() {
        if (currentSong == null) {
            val songToPlay = queue.getOrNull(queueIndex)
                ?: SpotifySearchEngine.defaultCuratedSongs.firstOrNull()
            if (songToPlay != null) {
                if (queue.isEmpty()) {
                    queue.addAll(SpotifySearchEngine.defaultCuratedSongs)
                }
                playSong(songToPlay)
            }
            return
        }

        if (activeEngine == Engine.YOUTUBE) {
            if (isPlaying) {
                isPlaying = false
                listeners.forEach { it.onPlaybackStateChanged(false) }
                updateMediaNotification()
                webView?.post {
                    webView?.evaluateJavascript("pauseVideo();", null)
                }
            } else {
                isPlaying = true
                listeners.forEach { it.onPlaybackStateChanged(true) }
                updateMediaNotification()
                webView?.post {
                    webView?.evaluateJavascript("playVideo();", null)
                }
            }
            return
        }

        // Fallback for MediaPlayer
        val mp = mediaPlayer
        if (mp != null) {
            try {
                if (mp.isPlaying) {
                    mp.pause()
                    isPlaying = false
                    mediaPlayerLastTickTime = 0L
                    listeners.forEach { it.onPlaybackStateChanged(false) }
                    updateMediaNotification()
                } else {
                    mediaPlayerLastTickTime = System.currentTimeMillis()
                    mp.start()
                    isPlaying = true
                    handler?.post(progressRunnable)
                    listeners.forEach { it.onPlaybackStateChanged(true) }
                    updateMediaNotification()
                }
            } catch (e: Exception) {
                currentSong?.let { playSong(it) }
            }
        } else {
            currentSong?.let { playSong(it) }
        }
    }

    fun playNext(fromEnded: Boolean = false) {
        if (queue.isEmpty()) {
            queue.addAll(SpotifySearchEngine.defaultCuratedSongs)
        }
        if (queue.isEmpty()) return

        if (repeatMode == RepeatMode.ONE && currentSong != null) {
            seekTo(0)
            playSong(currentSong!!)
            return
        }

        if (isShuffleEnabled && queue.size > 1) {
            var nextIndex = queueIndex
            while (nextIndex == queueIndex) {
                nextIndex = (0 until queue.size).random()
            }
            queueIndex = nextIndex
            playSong(queue[queueIndex])
        } else if (queueIndex + 1 < queue.size) {
            queueIndex += 1
            playSong(queue[queueIndex])
        } else if (repeatMode == RepeatMode.ALL || !fromEnded) {
            queueIndex = 0
            playSong(queue[queueIndex])
        } else if (autoPlayEnabled && currentSong != null) {
            // Autoplay similar tracks via Spotify-style Radio when queue ends
            val seed = currentSong!!
            SpotifySearchEngine.fetchRadioTracks(seed.artist, seed.title) { recs ->
                val fresh = recs.filter { r -> queue.none { it.id == r.id } }
                val append = if (fresh.isNotEmpty()) fresh else recs
                if (append.isNotEmpty()) {
                    queue.addAll(append)
                    queueIndex += 1
                    playSong(queue[queueIndex])
                }
            }
        } else {
            isPlaying = false
            listeners.forEach { it.onPlaybackStateChanged(false) }
            updateMediaNotification()
        }
    }

    fun playPrevious() {
        if (queue.isEmpty()) {
            queue.addAll(SpotifySearchEngine.defaultCuratedSongs)
        }
        if (queue.isEmpty()) return
        queueIndex = ((queueIndex - 1) + queue.size) % queue.size
        playSong(queue[queueIndex])
    }

    fun seekTo(positionMs: Int) {
        lastPositionMs = positionMs.toLong().coerceAtLeast(0L)
        if (activeEngine == Engine.YOUTUBE) {
            val sec = positionMs / 1000f
            webView?.post {
                webView?.evaluateJavascript("seekTo($sec);", null)
            }
        } else {
            mediaPlayerProgressMs = positionMs.toDouble()
            mediaPlayerLastTickTime = System.currentTimeMillis()
            val isLocal = currentSong?.let { isLocalSong(it) } == true
            mediaPlayer?.seekTo(if (isLocal) positionMs.coerceAtLeast(0) else (positionMs % 30000))
        }
        updateMediaNotification()
    }

    fun getAudioSessionId(): Int? {
        return mediaPlayer?.audioSessionId
    }

    fun release() {
        abandonAudioFocus()
        try {
            activeNativeEqualizer?.release()
            activeNativeEqualizer = null
        } catch (_: Exception) {}
        try {
            activeLoudnessEnhancer?.release()
            activeLoudnessEnhancer = null
        } catch (_: Exception) {}
        val ctx = appContext ?: webView?.context?.applicationContext
        if (ctx != null) {
            MediaPlaybackService.stopService(ctx)
        }
        stopMediaPlayer()
        stopYouTube()
        webView = null
        isPlaying = false
    }
}
