package com.example.ben

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Foreground Service for continuous lock-screen & background audio playback
 * (survives screen lock and app swipe-away from Recents) with a full
 * Notification.MediaStyle notification showing album art, seekbar, and controls.
 */
class MediaPlaybackService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var mediaSession: MediaSession? = null
    private val artworkExecutor = Executors.newSingleThreadExecutor()
    @Volatile
    private var cachedArtworkUrl: String? = null
    @Volatile
    private var cachedArtworkBitmap: Bitmap? = null

    private var lastTitle: String = "PMusic"
    private var lastArtist: String = "Streaming"
    private var lastAlbum: String = ""
    private var lastArtworkUrl: String = ""
    private var lastIsPlaying: Boolean = false
    private var lastDurationMs: Long = 0L
    private var lastPositionMs: Long = 0L

    companion object {
        const val CHANNEL_ID = "pmusic_playback_channel"
        const val CHANNEL_NAME = "PMusic Audio Playback"
        const val NOTIFICATION_ID = 1001

        const val ACTION_START = "com.example.ben.action.START"
        const val ACTION_UPDATE = "com.example.ben.action.UPDATE"
        const val ACTION_PLAY = "com.example.ben.action.PLAY"
        const val ACTION_PAUSE = "com.example.ben.action.PAUSE"
        const val ACTION_TOGGLE = "com.example.ben.action.TOGGLE"
        const val ACTION_NEXT = "com.example.ben.action.NEXT"
        const val ACTION_PREV = "com.example.ben.action.PREV"
        const val ACTION_STOP = "com.example.ben.action.STOP"

        fun startService(
            context: Context,
            song: Song?,
            isPlaying: Boolean,
            positionMs: Long = PlaybackManager.lastPositionMs,
            durationMs: Long = song?.getDurationMs()?.toLong() ?: 0L
        ) {
            val intent = Intent(context, MediaPlaybackService::class.java).apply {
                action = ACTION_START
                putExtra("title", song?.title ?: "No Song Playing")
                putExtra("artist", song?.artist ?: "PMusic")
                putExtra("album", song?.album ?: "")
                putExtra("artworkUrl", song?.artworkUrl ?: "")
                putExtra("isPlaying", isPlaying)
                putExtra("positionMs", positionMs.coerceAtLeast(0L))
                putExtra("durationMs", durationMs.coerceAtLeast(0L))
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
            } catch (_: Exception) {}
        }

        fun updateNotification(
            context: Context,
            song: Song?,
            isPlaying: Boolean,
            positionMs: Long = PlaybackManager.lastPositionMs,
            durationMs: Long = song?.getDurationMs()?.toLong() ?: 0L
        ) {
            val intent = Intent(context, MediaPlaybackService::class.java).apply {
                action = ACTION_UPDATE
                putExtra("title", song?.title ?: "No Song Playing")
                putExtra("artist", song?.artist ?: "PMusic")
                putExtra("album", song?.album ?: "")
                putExtra("artworkUrl", song?.artworkUrl ?: "")
                putExtra("isPlaying", isPlaying)
                putExtra("positionMs", positionMs.coerceAtLeast(0L))
                putExtra("durationMs", durationMs.coerceAtLeast(0L))
            }
            try {
                context.startService(intent)
            } catch (_: Exception) {}
        }

        fun stopService(context: Context) {
            val intent = Intent(context, MediaPlaybackService::class.java).apply {
                action = ACTION_STOP
            }
            try {
                context.startService(intent)
            } catch (_: Exception) {}
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()

        mediaSession = MediaSession(this, "PMusicMediaSession").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() { PlaybackManager.resume() }
                override fun onPause() { PlaybackManager.pause() }
                override fun onSkipToNext() { PlaybackManager.playNext() }
                override fun onSkipToPrevious() { PlaybackManager.playPrevious() }
                override fun onSeekTo(pos: Long) {
                    PlaybackManager.seekTo(pos.toInt())
                    lastPositionMs = pos.coerceAtLeast(0L)
                    pushMediaStateAndNotification(false)
                }
            })
            isActive = true
        }

        // Hold CPU WakeLock & WifiLock so lock-screen playback never drops
        val powerManager = getSystemService(Context.POWER_SERVICE) as? PowerManager
        wakeLock = powerManager?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "PMusic::MediaPlaybackWakeLock")?.apply {
            setReferenceCounted(false)
        }

        val wifiManager = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        val wifiMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            WifiManager.WIFI_MODE_FULL_LOW_LATENCY
        } else {
            @Suppress("DEPRECATION")
            WifiManager.WIFI_MODE_FULL_HIGH_PERF
        }
        wifiLock = wifiManager?.createWifiLock(wifiMode, "PMusic::MediaPlaybackWifiLock")?.apply {
            setReferenceCounted(false)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val action = intent?.action ?: return START_STICKY

        when (action) {
            ACTION_START -> {
                captureExtras(intent)
                if (lastIsPlaying) acquireLocks() else releaseLocks()
                startForegroundWithType(buildNotification())
                updateMediaSessionState()
                maybeLoadArtwork(lastArtworkUrl)
            }

            ACTION_UPDATE -> {
                captureExtras(intent)
                if (lastIsPlaying) acquireLocks() else releaseLocks()
                pushMediaStateAndNotification(false)
                maybeLoadArtwork(lastArtworkUrl)
            }

            ACTION_TOGGLE -> PlaybackManager.togglePlayPause()
            ACTION_PLAY -> PlaybackManager.resume()
            ACTION_PAUSE -> PlaybackManager.pause()
            ACTION_NEXT -> PlaybackManager.playNext()
            ACTION_PREV -> PlaybackManager.playPrevious()

            ACTION_STOP -> {
                releaseLocks()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_REMOVE)
                } else {
                    @Suppress("DEPRECATION")
                    stopForeground(true)
                }
                stopSelf()
            }
        }

        return START_STICKY
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        // Keep music playing seamlessly when the user swipes/closes the app from Recents
        if (PlaybackManager.isPlaying && PlaybackManager.currentSong != null) {
            val song = PlaybackManager.currentSong
            startService(
                applicationContext,
                song,
                true,
                PlaybackManager.lastPositionMs,
                PlaybackManager.lastDurationMs.takeIf { it > 0L } ?: (song?.getDurationMs()?.toLong() ?: 0L)
            )
            return
        }
        super.onTaskRemoved(rootIntent)
    }

    private fun captureExtras(intent: Intent) {
        lastTitle = intent.getStringExtra("title") ?: lastTitle
        lastArtist = intent.getStringExtra("artist") ?: lastArtist
        lastAlbum = intent.getStringExtra("album") ?: lastAlbum
        lastArtworkUrl = intent.getStringExtra("artworkUrl") ?: lastArtworkUrl
        lastIsPlaying = intent.getBooleanExtra("isPlaying", lastIsPlaying)
        lastPositionMs = intent.getLongExtra("positionMs", lastPositionMs).coerceAtLeast(0L)
        lastDurationMs = intent.getLongExtra("durationMs", lastDurationMs).coerceAtLeast(0L)
    }

    private fun acquireLocks() {
        try {
            if (wakeLock?.isHeld != true) wakeLock?.acquire(24 * 60 * 60 * 1000L)
        } catch (_: Exception) {}
        try {
            if (wifiLock?.isHeld != true) wifiLock?.acquire()
        } catch (_: Exception) {}
    }

    private fun releaseLocks() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) {}
        try {
            if (wifiLock?.isHeld == true) wifiLock?.release()
        } catch (_: Exception) {}
    }

    private fun startForegroundWithType(notification: Notification) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (_: Exception) {
            try {
                startForeground(NOTIFICATION_ID, notification)
            } catch (_: Exception) {}
        }
    }

    private fun maybeLoadArtwork(url: String) {
        if (url.isBlank() || (!url.startsWith("http://") && !url.startsWith("https://"))) return
        if (url == cachedArtworkUrl && cachedArtworkBitmap != null) return
        artworkExecutor.execute {
            try {
                val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 4000
                    readTimeout = 4000
                    doInput = true
                }
                conn.inputStream.use { stream ->
                    val bmp = BitmapFactory.decodeStream(stream)
                    if (bmp != null) {
                        cachedArtworkUrl = url
                        cachedArtworkBitmap = bmp
                        if (url == lastArtworkUrl) {
                            pushMediaStateAndNotification(false)
                        }
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {}
        }
    }

    private fun pushMediaStateAndNotification(asForeground: Boolean) {
        updateMediaSessionState()
        val notification = buildNotification()
        if (asForeground) {
            startForegroundWithType(notification)
        } else {
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            manager?.notify(NOTIFICATION_ID, notification)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Shows now-playing track info, seekbar, and controls on lock screen"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            manager?.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val openAppIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val contentPendingIntent = PendingIntent.getActivity(
            this,
            0,
            openAppIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val prevPending = PendingIntent.getService(
            this, 1,
            Intent(this, MediaPlaybackService::class.java).apply { action = ACTION_PREV },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val togglePending = PendingIntent.getService(
            this, 2,
            Intent(this, MediaPlaybackService::class.java).apply { action = ACTION_TOGGLE },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val nextPending = PendingIntent.getService(
            this, 3,
            Intent(this, MediaPlaybackService::class.java).apply { action = ACTION_NEXT },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val playPauseIcon = if (lastIsPlaying) R.drawable.ic_pause else R.drawable.ic_play
        val playPauseTitle = if (lastIsPlaying) "Pause" else "Play"

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }

        val mediaStyle = Notification.MediaStyle()
            .setShowActionsInCompactView(0, 1, 2)
        mediaSession?.sessionToken?.let { mediaStyle.setMediaSession(it) }

        builder
            .setSmallIcon(R.drawable.ic_play)
            .setContentTitle(lastTitle)
            .setContentText(lastArtist)
            .setSubText(if (lastAlbum.isNotBlank()) lastAlbum else "PMusic")
            .setContentIntent(contentPendingIntent)
            .setOngoing(lastIsPlaying)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setShowWhen(false)
            .setColorized(false)
            .setStyle(mediaStyle)
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, R.drawable.ic_skip_previous),
                    "Previous",
                    prevPending
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, playPauseIcon),
                    playPauseTitle,
                    togglePending
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, R.drawable.ic_skip_next),
                    "Next",
                    nextPending
                ).build()
            )

        if (lastArtworkUrl == cachedArtworkUrl && cachedArtworkBitmap != null) {
            builder.setLargeIcon(cachedArtworkBitmap)
        }

        return builder.build()
    }

    private fun updateMediaSessionState() {
        try {
            val session = mediaSession ?: return
            val metaBuilder = MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, lastTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, lastArtist)
                .putString(MediaMetadata.METADATA_KEY_ALBUM, lastAlbum.ifBlank { "PMusic" })

            if (lastDurationMs > 0L) {
                metaBuilder.putLong(MediaMetadata.METADATA_KEY_DURATION, lastDurationMs)
            }
            if (lastArtworkUrl == cachedArtworkUrl && cachedArtworkBitmap != null) {
                metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, cachedArtworkBitmap)
                metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ART, cachedArtworkBitmap)
            }
            session.setMetadata(metaBuilder.build())

            val stateCode = if (lastIsPlaying) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
            val actions = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or
                PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SKIP_TO_NEXT or
                PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_SEEK_TO
            val speed = if (lastIsPlaying) PlaybackManager.playbackSpeed else 0f
            session.setPlaybackState(
                PlaybackState.Builder()
                    .setActions(actions)
                    .setState(stateCode, lastPositionMs, speed)
                    .build()
            )
        } catch (_: Exception) {}
    }

    override fun onDestroy() {
        try {
            mediaSession?.isActive = false
            mediaSession?.release()
            mediaSession = null
        } catch (_: Exception) {}
        releaseLocks()
        artworkExecutor.shutdownNow()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
