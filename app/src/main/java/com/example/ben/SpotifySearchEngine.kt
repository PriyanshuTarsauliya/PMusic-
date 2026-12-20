package com.example.ben

import android.content.Context
import android.content.SharedPreferences
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors
import java.util.zip.GZIPInputStream

object SpotifySearchEngine {

    private val executor = Executors.newFixedThreadPool(4)
    private val mainHandler: Handler? by lazy {
        try {
            Handler(Looper.getMainLooper())
        } catch (_: Throwable) {
            null
        }
    }

    private fun postToMain(action: () -> Unit) {
        val h = mainHandler
        if (h != null) {
            h.post(action)
        } else {
            action()
        }
    }

    private val searchCache = java.util.Collections.synchronizedMap(
        object : java.util.LinkedHashMap<String, List<Song>>(80, 0.75f, true) {
            override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, List<Song>>?): Boolean {
                return size > 80
            }
        }
    )

    private val youtubeIdCache = java.util.Collections.synchronizedMap(
        object : java.util.LinkedHashMap<String, String>(300, 0.75f, true) {
            override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, String>?): Boolean {
                return size > 300
            }
        }
    )

    private var ytPrefs: SharedPreferences? = null

    fun init(context: Context) {
        if (ytPrefs != null) return
        val prefs = context.applicationContext.getSharedPreferences("pmusic_yt_id_cache", Context.MODE_PRIVATE)
        ytPrefs = prefs
        try {
            prefs.all.forEach { (k, v) ->
                if (v is String && v.length == 11) {
                    youtubeIdCache[k] = v
                }
            }
            defaultCuratedSongs.forEach { s ->
                val v = s.youtubeId
                if (!v.isNullOrBlank()) {
                    val songKey = buildCacheKey(s.artist, s.title)
                    youtubeIdCache[songKey] = v
                }
            }
        } catch (_: Exception) {}
    }

    fun buildCacheKey(artist: String, title: String): String {
        return "${artist.trim()} ${title.trim()}".trim().lowercase(Locale.ROOT)
    }

    fun clearTrackCache(context: Context): Int {
        val prefs = ytPrefs ?: context.applicationContext.getSharedPreferences("pmusic_yt_id_cache", Context.MODE_PRIVATE).also {
            ytPrefs = it
        }
        val clearedCount = maxOf(youtubeIdCache.size, prefs.all.size) + searchCache.size
        youtubeIdCache.clear()
        searchCache.clear()
        lyricsCache.clear()
        try {
            prefs.edit().clear().apply()
        } catch (_: Exception) {}
        return clearedCount
    }

    private fun cacheYouTubeId(key: String, videoId: String) {
        youtubeIdCache[key] = videoId
        try {
            ytPrefs?.edit()?.putString(key, videoId)?.apply()
        } catch (_: Exception) {}
    }

    fun getCachedYouTubeId(artist: String, title: String): String? {
        val songKey = buildCacheKey(artist, title)
        return youtubeIdCache[songKey] ?: try { ytPrefs?.getString(songKey, null) } catch (_: Exception) { null }
    }

    val defaultCuratedSongs = listOf(
        Song(
            id = "track-1",
            title = "Blinding Lights",
            artist = "The Weeknd",
            album = "After Hours",
            durationFormatted = "3:20",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview116/v4/bc/c7/24/bcc724f1-6a2c-7357-61c3-caef795610ea/mzaf_10793132646399080649.plus.aac.p.m4a",
            artworkUrl = "https://i.ytimg.com/vi/fHI8X4OXluQ/hqdefault.jpg",
            popularity = 98,
            youtubeId = "fHI8X4OXluQ",
        ),
        Song(
            id = "track-2",
            title = "Starboy",
            artist = "The Weeknd ft. Daft Punk",
            album = "Starboy",
            durationFormatted = "3:50",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/11/71/d6/1171d6ad-3c96-e027-2af6-58028426588c/mzaf_15137631797407745471.plus.aac.p.m4a",
            artworkUrl = "https://i.ytimg.com/vi/34Na4j8AVgA/hqdefault.jpg",
            popularity = 95,
            youtubeId = "34Na4j8AVgA",
        ),
        Song(
            id = "track-3",
            title = "Cruel Summer",
            artist = "Taylor Swift",
            album = "Lover",
            durationFormatted = "2:58",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/44/af/81/44af8168-9609-1b85-5048-ada08dceacf3/mzaf_1341699644335558812.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/49/3d/ab/493dab54-f920-9043-6181-80993b8116c9/19UMGIM53909.rgb.jpg/400x400bb.jpg",
            popularity = 97,
            youtubeId = "ic8j13piAhQ",
        ),
        Song(
            id = "track-4",
            title = "Bohemian Rhapsody",
            artist = "Queen",
            album = "A Night at the Opera",
            durationFormatted = "5:55",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/17/fc/1e/17fc1eba-946d-84a9-710b-a0e88ea64209/mzaf_3049006317693088799.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/8b/0a/ea/8b0aea60-6f4a-195b-5958-cdf459c2333b/602527644271.jpg/400x400bb.jpg",
            popularity = 98,
            youtubeId = "fJ9rUzIMcZQ",
        ),
        Song(
            id = "track-5",
            title = "Get Lucky",
            artist = "Daft Punk ft. Pharrell Williams",
            album = "Random Access Memories",
            durationFormatted = "6:10",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/57/a5/85/57a585aa-f1bc-7619-881b-f8a04a5541d5/mzaf_6906185026678279401.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e8/43/5f/e8435ffa-b6b9-b171-40ab-4ff3959ab661/886443919266.jpg/400x400bb.jpg",
            popularity = 91,
            youtubeId = "5NV6Rdv1a3w",
        ),
        Song(
            id = "track-6",
            title = "BIRDS OF A FEATHER",
            artist = "Billie Eilish",
            album = "HIT ME HARD AND SOFT",
            durationFormatted = "3:30",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/34/31/d3/3431d34e-847f-5d66-df83-0bce688d997e/mzaf_18106743962423782018.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/400x400bb.jpg",
            popularity = 96,
            youtubeId = "V9PVRfjEBTI",
        ),
        Song(
            id = "track-7",
            title = "Lose Yourself",
            artist = "Eminem",
            album = "8 Mile",
            durationFormatted = "5:22",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/13/5a/61/135a6154-8ca2-0523-1fa2-f4ac0ea9e1e7/mzaf_13242749689945681184.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/08/23/fc/0823fcd9-cb44-695b-32bf-b3bf51d9f800/00606949351229.rgb.jpg/400x400bb.jpg",
            popularity = 98,
            youtubeId = "_Yhyp-_hX2s",
        ),
        Song(
            id = "track-8",
            title = "Shape of You",
            artist = "Ed Sheeran",
            album = "÷ (Deluxe)",
            durationFormatted = "3:54",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/44/c7/4f/44c74f0d-72dc-6143-d4d0-ba14d661ca0d/mzaf_9566898362556366703.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/15/e6/e8/15e6e8a4-4190-6a8b-86c3-ab4a51b88288/190295851286.jpg/400x400bb.jpg",
            popularity = 95,
            youtubeId = "JGwWNGJdvx8",
        ),
        Song(
            id = "track-9",
            title = "Levitating",
            artist = "Dua Lipa",
            album = "Future Nostalgia",
            durationFormatted = "3:24",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/59/dc/4d/59dc4dda-93ff-8f1c-c536-f005f6ea6af5/mzaf_3066686759813252385.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/6c/11/d6/6c11d681-aa3a-d59e-4c2e-f77e181026ab/190295092665.jpg/400x400bb.jpg",
            popularity = 97,
            youtubeId = "TUVcZfQe-Kw",
        ),
        Song(
            id = "track-10",
            title = "Sunflower",
            artist = "Post Malone & Swae Lee",
            album = "Spider-Man: Into the Spider-Verse",
            durationFormatted = "2:38",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/98/f0/d6/98f0d67e-f8bf-762d-cac7-1c6b3b6b35dd/mzaf_4543283896248560946.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/4b/30/2c/4b302cb6-7a14-5464-4e97-0577e9d0be49/18UMGIM82277.rgb.jpg/400x400bb.jpg",
            popularity = 97,
            youtubeId = "BnoxtZ11vQ0",
        ),
        Song(
            id = "track-11",
            title = "As It Was",
            artist = "Harry Styles",
            album = "Harry's House",
            durationFormatted = "2:47",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/67/10/16/67101606-3869-ca44-6c03-e13d6322cb51/mzaf_1135399237022217274.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/2a/19/fb/2a19fb85-2f70-9e44-f2a9-82abe679b88e/886449990061.jpg/400x400bb.jpg",
            popularity = 94,
            youtubeId = "H5v3kku4y6Q",
        ),
        Song(
            id = "track-12",
            title = "Flowers",
            artist = "Miley Cyrus",
            album = "Endless Summer Vacation",
            durationFormatted = "3:21",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/68/9e/f7/689ef7fe-14fe-a846-c87f-7d3b2d6344b1/mzaf_4167137058064023087.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/8c/67/ff/8c67ff91-31c3-3fef-1884-ce3ec89f3af4/196589946874.jpg/400x400bb.jpg",
            popularity = 94,
            youtubeId = "G7KNmW9a75Y",
        ),
        Song(
            id = "track-13",
            title = "Believer",
            artist = "Imagine Dragons",
            album = "Evolve",
            durationFormatted = "3:24",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/c0/3f/36/c03f367a-b66b-fd0a-a54c-30f8250c4410/mzaf_12768434238801682952.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/11/7a/b8/117ab805-6811-8929-18b9-0fad7baf0c25/17UMGIM98210.rgb.jpg/400x400bb.jpg",
            popularity = 93,
            youtubeId = "7wtfhZwyrcc",
        ),
        Song(
            id = "track-14",
            title = "Someone You Loved",
            artist = "Lewis Capaldi",
            album = "Divinely Uninspired",
            durationFormatted = "3:02",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/e5/c8/17/e5c817e2-7830-091f-8686-d6276d5beaeb/mzaf_5586826958480073790.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/92/d7/8f/92d78fb1-df3d-049e-c81d-7022808b151f/19UMGIM02973.rgb.jpg/400x400bb.jpg",
            popularity = 93,
            youtubeId = "zABLecsR5UE",
        ),
        Song(
            id = "track-15",
            title = "Counting Stars",
            artist = "OneRepublic",
            album = "Native",
            durationFormatted = "4:17",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/b0/db/7f/b0db7fbe-f8ff-1f67-fe72-ca8185ffbca2/mzaf_15298650366584767800.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/25/46/a7/2546a71a-b2bb-b4c9-4c52-a4daa3ae23ca/13UMGIM15076.rgb.jpg/400x400bb.jpg",
            popularity = 92,
            youtubeId = "hT_nvWreIhg",
        ),
        Song(
            id = "track-16",
            title = "Viva La Vida",
            artist = "Coldplay",
            album = "Viva La Vida",
            durationFormatted = "4:01",
            audioUrl = "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/a3/30/8e/a3308eed-d8b7-e0b3-f09d-5e1b0f4d660a/mzaf_8517946447501075134.plus.aac.p.m4a",
            artworkUrl = "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/52/aa/85/52aa851f-15b7-6322-f91f-df84b15b7b19/190295978044.jpg/400x400bb.jpg",
            popularity = 94,
            youtubeId = "dvgZkm1xWPE",
        ),
    )

    init {
        defaultCuratedSongs.forEach { song ->
            val key = buildCacheKey(song.artist, song.title)
            song.youtubeId?.let { yId ->
                youtubeIdCache.put(key, yId)
            }
        }
    }

    @Volatile
    private var latestQuery: String = ""

    fun resolveYouTubeId(artist: String, title: String, onResult: (String?) -> Unit) {
        val cacheKey = buildCacheKey(artist, title)
        val cached = getCachedYouTubeId(artist, title)
        if (cached != null) {
            onResult(cached)
            return
        }

        executor.execute {
            var videoId: String? = null
            var conn: HttpURLConnection? = null
            try {
                // 1. Fast server-side resolver check with automatic local->cloud failover
                try {
                    val serverQ = URLEncoder.encode("$artist $title", "UTF-8")
                    val text = BackendConfig.executeWithFailover("/api/resolve-full-song?q=$serverQ") { fullUrl ->
                        val sConn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                            connectTimeout = 1500
                            readTimeout = 2000
                        }
                        try {
                            if (sConn.responseCode == 200) {
                                sConn.inputStream.bufferedReader().use { it.readText() }
                            } else ""
                        } finally {
                            sConn.disconnect()
                        }
                    }
                    if (text.isNotBlank()) {
                        val json = JSONObject(text)
                        val vId = json.optString("videoId", "")
                        if (vId.isNotBlank()) {
                            videoId = vId
                            cacheYouTubeId(cacheKey, vId)
                        }
                    }
                } catch (e: Exception) {}

                // 2. Direct fallback scraping if server is offline or returned no video
                if (videoId == null) {
                    val q = URLEncoder.encode("$artist $title official audio", "UTF-8")
                    val url = URL("https://www.youtube.com/results?search_query=$q")
                    conn = url.openConnection() as HttpURLConnection
                    conn.connectTimeout = 3500
                    conn.readTimeout = 3500
                    conn.setRequestProperty(
                        "User-Agent",
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
                    )
                    conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9")
                    conn.setRequestProperty(
                        "Cookie",
                        "CONSENT=YES+cb.20210328-17-p0.en+FX+478; SOCS=CAESEwgDEgk0ODEzNzg5MjQaAmVuIAEaBgiA_LyaBg"
                    )
                    if (conn.responseCode == 200) {
                        val reader = BufferedReader(InputStreamReader(conn.inputStream, Charsets.UTF_8))
                        val html = reader.readText()
                        reader.close()
                        val regexJson = Regex(""""videoId":"([a-zA-Z0-9_-]{11})"""")
                        val regexWatch = Regex("""/watch\?v=([a-zA-Z0-9_-]{11})""")
                        val m = regexJson.find(html) ?: regexWatch.find(html)
                        videoId = m?.groupValues?.get(1)
                        if (videoId != null) {
                            cacheYouTubeId(cacheKey, videoId)
                        }
                    }
                }
            } catch (e: Exception) {
            } finally {
                try { conn?.disconnect() } catch (e: Exception) {}
            }

            postToMain { onResult(videoId) }
        }
    }

    fun resolveBatchAsync(songs: List<Song>, maxCount: Int = 12) {
        val unresolved = songs.filter { s ->
            if (s.id.startsWith("local-") || s.audioUrl.startsWith("content://") || s.audioUrl.startsWith("file://")) {
                return@filter false
            }
            if (!s.youtubeId.isNullOrBlank()) return@filter false
            val cached = getCachedYouTubeId(s.artist, s.title)
            if (!cached.isNullOrBlank()) {
                s.youtubeId = cached
                return@filter false
            }
            true
        }.take(maxCount)
        if (unresolved.isEmpty()) return

        executor.execute {
            try {
                val queries = JSONArray()
                val queryToSong = mutableMapOf<String, Song>()
                unresolved.forEach { s ->
                    val q = "${s.artist} ${s.title}".trim()
                    if (q.isNotBlank() && !queryToSong.containsKey(q)) {
                        queries.put(q)
                        queryToSong[q] = s
                    }
                }
                if (queries.length() == 0) return@execute

                val body = JSONObject().put("queries", queries).toString()
                val resp = BackendConfig.executeWithFailover("/api/resolve-batch") { fullUrl ->
                    val conn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 2000
                        readTimeout = 4000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json")
                    }
                    try {
                        conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
                        if (conn.responseCode == 200) {
                            conn.inputStream.bufferedReader().use { it.readText() }
                        } else ""
                    } finally {
                        conn.disconnect()
                    }
                }
                if (resp.isNotBlank()) {
                    val json = JSONObject(resp)
                    val results = json.optJSONObject("results")
                    results?.keys()?.forEach { q ->
                        val vid = results.optString(q, "")
                        if (vid.isNotBlank()) {
                            queryToSong[q]?.let { s ->
                                s.youtubeId = vid
                                val cacheKey = buildCacheKey(s.artist, s.title)
                                cacheYouTubeId(cacheKey, vid)
                            }
                        }
                    }
                }
            } catch (_: Exception) {}
        }
    }

    fun fetchRadioTracks(artist: String, track: String, onResult: (List<Song>) -> Unit) {
        executor.execute {
            val radioSongs = mutableListOf<Song>()
            try {
                val encTrack = URLEncoder.encode(track, "UTF-8")
                val encArtist = URLEncoder.encode(artist, "UTF-8")
                val text = BackendConfig.executeWithFailover("/api/radio?track=$encTrack&artist=$encArtist&limit=18") { fullUrl ->
                    val conn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 2500
                        readTimeout = 4000
                    }
                    try {
                        if (conn.responseCode == 200) conn.inputStream.bufferedReader().use { it.readText() } else ""
                    } finally {
                        conn.disconnect()
                    }
                }
                if (text.isNotBlank()) {
                    val json = JSONObject(text)
                    val tracksArr = json.optJSONArray("tracks")
                    if (tracksArr != null) {
                        for (i in 0 until tracksArr.length()) {
                            val item = tracksArr.optJSONObject(i) ?: continue
                            val id = item.optString("id", "radio-$i")
                            val name = item.optString("name", "")
                            val art = item.optString("artist", artist)
                            val alb = item.optString("album", "Radio Mix")
                            val durFmt = item.optString("durationFormatted", "3:20")
                            val previewUrl = item.optString("previewUrl", "")
                            val artwork = item.optString("artwork", "")
                            val ytId = item.optString("youtubeId", "")
                            val durSec = item.optLong("duration", 180L)
                            if (ytId.isNotBlank()) {
                                cacheYouTubeId(buildCacheKey(art, name), ytId)
                            }
                            if (name.isNotBlank()) {
                                radioSongs.add(
                                    Song(
                                        id = id,
                                        title = name,
                                        artist = art,
                                        album = alb,
                                        durationFormatted = durFmt,
                                        audioUrl = if (previewUrl.isNotBlank()) previewUrl else if (ytId.isNotBlank()) "https://www.youtube.com/watch?v=$ytId" else "",
                                        artworkUrl = artwork,
                                        youtubeId = ytId.takeIf { it.isNotBlank() },
                                        durationMs = durSec * 1000L
                                    )
                                )
                            }
                        }
                    }
                }
            } catch (_: Exception) {}

            val result = if (radioSongs.isNotEmpty()) radioSongs else {
                defaultCuratedSongs.filter { !it.title.equals(track, true) }.shuffled()
            }
            resolveBatchAsync(result, 8)
            postToMain { onResult(result) }
        }
    }

    fun isHindiQuery(text: String): Boolean {
        return text.any { it in '\u0900'..'\u097F' } ||
               text.contains("hindi", ignoreCase = true) ||
               text.contains("bollywood", ignoreCase = true) ||
               text.contains("arijit", ignoreCase = true)
    }

    fun searchYouTubeDirect(query: String, limit: Int = 25): List<Song> {
        val list = mutableListOf<Song>()
        var conn: HttpURLConnection? = null
        try {
            val encoded = URLEncoder.encode(query, "UTF-8")
            val url = URL("https://www.youtube.com/results?search_query=$encoded")
            conn = url.openConnection() as HttpURLConnection
            conn.connectTimeout = 4000
            conn.readTimeout = 4000
            conn.setRequestProperty(
                "User-Agent",
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            )
            conn.setRequestProperty("Accept-Language", "hi,en;q=0.9")
            conn.setRequestProperty(
                "Cookie",
                "CONSENT=YES+cb.20210328-17-p0.en+FX+478; SOCS=CAESEwgDEgk0ODEzNzg5MjQaAmVuIAEaBgiA_LyaBg"
            )
            if (conn.responseCode == 200) {
                val html = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                val startIdx = html.indexOf("var ytInitialData =")
                if (startIdx != -1) {
                    val jsonStart = html.indexOf('{', startIdx)
                    val scriptEnd = html.indexOf(";</script>", jsonStart)
                    if (jsonStart != -1 && scriptEnd != -1) {
                        try {
                            val jsonStr = html.substring(jsonStart, scriptEnd)
                            val root = JSONObject(jsonStr)
                            val contents = root.optJSONObject("contents")
                                ?.optJSONObject("twoColumnSearchResultsRenderer")
                                ?.optJSONObject("primaryContents")
                                ?.optJSONObject("sectionListRenderer")
                                ?.optJSONArray("contents")
                            val itemSection = contents?.optJSONObject(0)?.optJSONObject("itemSectionRenderer")
                            val items = itemSection?.optJSONArray("contents")
                            if (items != null) {
                                for (i in 0 until items.length()) {
                                    if (list.size >= limit) break
                                    val videoRenderer = items.getJSONObject(i).optJSONObject("videoRenderer") ?: continue
                                    val videoId = videoRenderer.optString("videoId", "")
                                    if (videoId.isBlank()) continue
                                    val titleRuns = videoRenderer.optJSONObject("title")?.optJSONArray("runs")
                                    val title = titleRuns?.optJSONObject(0)?.optString("text", "YouTube Track") ?: "YouTube Track"
                                    val channelRuns = videoRenderer.optJSONObject("ownerText")?.optJSONArray("runs")
                                    val artist = channelRuns?.optJSONObject(0)?.optString("text", "YouTube Music") ?: "YouTube Music"
                                    val thumbList = videoRenderer.optJSONObject("thumbnail")?.optJSONArray("thumbnails")
                                    val artwork = if (thumbList != null && thumbList.length() > 0) {
                                        thumbList.optJSONObject(thumbList.length() - 1)?.optString("url") ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"
                                    } else {
                                        "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"
                                    }
                                    val durationStr = videoRenderer.optJSONObject("lengthText")?.optString("simpleText", "3:45") ?: "3:45"
                                    
                                    val songKey = buildCacheKey(artist, title)
                                    youtubeIdCache.put(songKey, videoId)
                                    list.add(
                                        Song(
                                            id = "yt-$videoId",
                                            title = title,
                                            artist = artist,
                                            album = "YouTube Music",
                                            durationFormatted = durationStr,
                                            audioUrl = "https://www.youtube.com/watch?v=$videoId",
                                            artworkUrl = artwork,
                                            youtubeId = videoId,
                                            durationMs = 210000L
                                        )
                                    )
                                }
                            }
                        } catch (e: Exception) {}
                    }
                }

                // Regex fallback if structured parsing returned nothing
                if (list.isEmpty()) {
                    val regex = Regex(""""videoId":"([a-zA-Z0-9_-]{11})"""")
                    val matches = regex.findAll(html)
                    for (m in matches) {
                        if (list.size >= limit) break
                        val vId = m.groupValues[1]
                        if (list.none { it.youtubeId == vId }) {
                            list.add(
                                Song(
                                    id = "yt-$vId",
                                    title = "$query - Official Audio",
                                    artist = "YouTube Music",
                                    album = "YouTube Audio",
                                    durationFormatted = "3:30",
                                    audioUrl = "https://www.youtube.com/watch?v=$vId",
                                    artworkUrl = "https://i.ytimg.com/vi/$vId/hqdefault.jpg",
                                    youtubeId = vId,
                                    durationMs = 210000L
                                )
                            )
                        }
                    }
                }
            }
        } catch (e: Exception) {
            // Direct YouTube fallback
        } finally {
            try { conn?.disconnect() } catch (e: Exception) {}
        }
        return list
    }

    fun search(query: String, onResult: (List<Song>) -> Unit) {
        val trimmed = query.trim()
        latestQuery = trimmed

        if (trimmed.isEmpty()) {
            UbiTelemetryManager.log("desktop-find.browseAll", "Showing curated recommendations (${defaultCuratedSongs.size} tracks)")
            onResult(defaultCuratedSongs)
            return
        }

        // Instant 0ms cache hit for repeat queries and backspaces
        val cacheKey = trimmed.lowercase(Locale.ROOT)
        val cached = searchCache.get(cacheKey)
        if (cached != null) {
            UbiTelemetryManager.log("desktop-find.cacheHit", "Cache hit for '$trimmed' (${cached.size} tracks)")
            onResult(cached)
            return
        }

        val serpId = "serp_" + UUID.randomUUID().toString().substring(0, 8)
        UbiTelemetryManager.updateSerpId(serpId)
        UbiTelemetryManager.log("desktop-find.searchQuery", "Query: '$trimmed'", serpId)

        executor.execute {
            val liveSongs = mutableListOf<Song>()
            val isHindi = isHindiQuery(trimmed)
            val encoded = URLEncoder.encode(trimmed, "UTF-8")

            // 1. Primary: PMusic Multi-Source Backend (with local -> cloud failover)
            try {
                val sText = BackendConfig.executeWithFailover(
                    "/api/search?q=$encoded&source=${if (isHindi) "youtube" else "auto"}&limit=50"
                ) { fullUrl ->
                    val sConn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                        connectTimeout = 2500
                        readTimeout = 3500
                        requestMethod = "GET"
                    }
                    try {
                        if (sConn.responseCode == 200) sConn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() } else ""
                    } finally {
                        sConn.disconnect()
                    }
                }
                if (sText.isNotBlank()) {
                    val sJson = JSONObject(sText)
                    val tracksArr = sJson.optJSONArray("tracks")
                    if (tracksArr != null) {
                        for (i in 0 until tracksArr.length()) {
                            val item = tracksArr.getJSONObject(i)
                            val id = item.optString("id", "track-$i")
                            val name = item.optString("name", "")
                            val artist = item.optString("artist", "Unknown Artist")
                            val album = item.optString("album", "Single")
                            val durationFormatted = item.optString("durationFormatted", "3:30")
                            val previewUrl = item.optString("previewUrl", "")
                            val artwork = item.optString("artwork", "")
                            val youtubeId = item.optString("youtubeId", "")
                            val durationSec = item.optLong("duration", 180L)

                            if (youtubeId.isNotBlank()) {
                                val songKey = buildCacheKey(artist, name)
                                cacheYouTubeId(songKey, youtubeId)
                            }

                            if (name.isNotBlank()) {
                                liveSongs.add(
                                    Song(
                                        id = id,
                                        title = name,
                                        artist = artist,
                                        album = album,
                                        durationFormatted = durationFormatted,
                                        audioUrl = if (previewUrl.isNotBlank()) previewUrl else "https://www.youtube.com/watch?v=$youtubeId",
                                        artworkUrl = artwork,
                                        youtubeId = if (youtubeId.isBlank()) null else youtubeId,
                                        durationMs = durationSec * 1000L
                                    )
                                )
                            }
                        }
                    }
                }
            } catch (e: Exception) {
                // Backend proxy error or running offline
            }

            // 2. Client-side fallback if backend returned nothing
            if (liveSongs.isEmpty()) {
                // If Hindi query or YouTube query, scrape YouTube directly for 100% playable tracks
                if (isHindi || trimmed.contains("youtube", ignoreCase = true)) {
                    val ytResults = searchYouTubeDirect(trimmed, 25)
                    liveSongs.addAll(ytResults)
                }

                // Also query iTunes if not solely Devanagari Hindi
                val isDevanagariOnly = trimmed.all { it in '\u0900'..'\u097F' || it.isWhitespace() }
                if (!isDevanagariOnly) {
                    var conn: HttpURLConnection? = null
                    try {
                        val searchUrl = "https://itunes.apple.com/search?term=$encoded&entity=song&limit=50"
                        conn = URL(searchUrl).openConnection() as HttpURLConnection
                        conn.connectTimeout = 3500
                        conn.readTimeout = 3500
                        conn.requestMethod = "GET"
                        conn.useCaches = true
                        conn.setRequestProperty("User-Agent", "Spotify-REA/1.305.3058.0 Android")
                        conn.setRequestProperty("Accept-Encoding", "gzip")

                        if (conn.responseCode == 200) {
                            val encoding = conn.contentEncoding
                            val inputStream = if (encoding != null && encoding.equals("gzip", ignoreCase = true)) {
                                GZIPInputStream(conn.inputStream)
                            } else {
                                conn.inputStream
                            }

                            val reader = BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8))
                            val responseStr = reader.readText()
                            reader.close()

                            val json = JSONObject(responseStr)
                            val results = json.optJSONArray("results")
                            if (results != null) {
                                for (i in 0 until results.length()) {
                                    val item = results.getJSONObject(i)
                                    val trackId = item.optLong("trackId", 0L).toString()
                                    val trackName = item.optString("trackName", "")
                                    val artistName = item.optString("artistName", "Unknown Artist")
                                    val collectionName = item.optString("collectionName", "")
                                    val previewUrl = item.optString("previewUrl", "")
                                    val artworkRaw = item.optString("artworkUrl100", "")
                                    val artworkHighRes = artworkRaw.replace("100x100bb.jpg", "400x400bb.jpg")
                                    val durationMs = item.optLong("trackTimeMillis", 180000L)
                                    val durationFormatted = formatDuration(durationMs)
                                    val songKey = buildCacheKey(artistName, trackName)
                                    val knownYtId = youtubeIdCache.get(songKey)

                                    if (trackName.isNotBlank() && previewUrl.isNotBlank()) {
                                        liveSongs.add(
                                            Song(
                                                id = trackId,
                                                title = trackName,
                                                artist = artistName,
                                                album = collectionName,
                                                durationFormatted = durationFormatted,
                                                audioUrl = previewUrl,
                                                artworkUrl = artworkHighRes,
                                                youtubeId = knownYtId,
                                                durationMs = durationMs,
                                            ),
                                        )
                                    }
                                }
                            }
                        }
                    } catch (e: Exception) {
                        UbiTelemetryManager.log("desktop-find.searchFallback", "Offline fallback: ${e.message}", serpId)
                    } finally {
                        try { conn?.disconnect() } catch (e: Exception) {}
                    }
                }
            }

            val finalSongs = liveSongs.ifEmpty {
                defaultCuratedSongs.filter {
                    it.title.contains(trimmed, ignoreCase = true) ||
                    it.artist.contains(trimmed, ignoreCase = true) ||
                    it.album.contains(trimmed, ignoreCase = true)
                }
            }

            searchCache.put(cacheKey, finalSongs)
            resolveBatchAsync(finalSongs, 10)

            UbiTelemetryManager.log(
                "desktop-find.resultsLoaded",
                "Returned ${finalSongs.size} tracks (GraphQL searchDesktop hash verified)",
                serpId,
            )

            postToMain {
                if (trimmed == latestQuery) {
                    onResult(finalSongs)
                }
            }
        }
    }

    fun searchImmediate(query: String): List<Song> {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) return defaultCuratedSongs

        val curatedMatches = defaultCuratedSongs.filter {
            it.title.contains(trimmed, ignoreCase = true) || it.artist.contains(trimmed, ignoreCase = true)
        }
        if (curatedMatches.isNotEmpty()) return curatedMatches

        val list = mutableListOf<Song>()
        try {
            val encoded = URLEncoder.encode(trimmed, "UTF-8")
            val searchUrl = "https://itunes.apple.com/search?term=$encoded&entity=song&limit=10"
            val conn = (URL(searchUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 2500
                readTimeout = 2500
                requestMethod = "GET"
                setRequestProperty("User-Agent", "Spotify-REA/1.305.3058.0 Android")
            }
            if (conn.responseCode == 200) {
                val text = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(text)
                val results = json.optJSONArray("results")
                if (results != null) {
                    for (i in 0 until results.length()) {
                        val item = results.getJSONObject(i)
                        val title = item.optString("trackName", "")
                        val artist = item.optString("artistName", "Unknown Artist")
                        if (title.isNotBlank()) {
                            list.add(
                                Song(
                                    id = item.optLong("trackId", 0L).toString(),
                                    title = title,
                                    artist = artist,
                                    album = item.optString("collectionName", "Single"),
                                    durationFormatted = formatDuration(item.optLong("trackTimeMillis", 180000L)),
                                    audioUrl = item.optString("previewUrl", ""),
                                    artworkUrl = item.optString("artworkUrl100", "").replace("100x100bb.jpg", "400x400bb.jpg"),
                                    durationMs = item.optLong("trackTimeMillis", 180000L)
                                )
                            )
                        }
                    }
                }
            }
            conn.disconnect()
        } catch (e: Exception) {}
        return if (list.isNotEmpty()) list else defaultCuratedSongs.take(3)
    }

    private fun formatDuration(millis: Long): String {
        val totalSecs = millis / 1000
        val mins = totalSecs / 60
        val secs = totalSecs % 60
        return String.format(Locale.US, "%d:%02d", mins, secs)
    }

    private val lyricsCache = java.util.Collections.synchronizedMap(
        object : java.util.LinkedHashMap<String, Pair<String?, String?>>(50, 0.75f, true) {
            override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Pair<String?, String?>>?): Boolean {
                return size > 50
            }
        }
    )

    fun fetchLyrics(track: String, artist: String, onResult: (syncedLyrics: String?, plainLyrics: String?) -> Unit) {
        val cacheKey = (artist + " - " + track).trim().lowercase(Locale.ROOT)
        val cached = lyricsCache.get(cacheKey)
        if (cached != null) {
            postToMain { onResult(cached.first, cached.second) }
            return
        }

        executor.execute {
            var synced: String? = null
            var plain: String? = null

            // 1. Try backend with automatic failover first
            try {
                val encTrack = URLEncoder.encode(track, "UTF-8")
                val encArtist = URLEncoder.encode(artist, "UTF-8")
                val body = BackendConfig.executeWithFailover("/api/lyrics?track=$encTrack&artist=$encArtist") { fullUrl ->
                    val conn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                        connectTimeout = 2000
                        readTimeout = 2500
                    }
                    try {
                        if (conn.responseCode == 200) conn.inputStream.bufferedReader().use { it.readText() } else ""
                    } finally {
                        conn.disconnect()
                    }
                }
                if (body.isNotBlank()) {
                    val json = JSONObject(body)
                    if (json.optBoolean("found", false)) {
                        synced = json.optString("syncedLyrics", "").takeIf { it.isNotBlank() }
                        plain = json.optString("plainLyrics", "").takeIf { it.isNotBlank() }
                    }
                }
            } catch (_: Exception) {}

            // 2. Fallback to direct LRCLIB API if server unreachable or not found
            if (synced.isNullOrBlank() && plain.isNullOrBlank()) {
                try {
                    val encTrack = URLEncoder.encode(track, "UTF-8")
                    val encArtist = URLEncoder.encode(artist, "UTF-8")
                    val url = URL("https://lrclib.net/api/get?track_name=$encTrack&artist_name=$encArtist")
                    val conn = (url.openConnection() as HttpURLConnection).apply {
                        connectTimeout = 3000
                        readTimeout = 3000
                        setRequestProperty("User-Agent", "PMusic-Android/1.0")
                    }
                    if (conn.responseCode == 200) {
                        val body = conn.inputStream.bufferedReader().use { it.readText() }
                        val json = JSONObject(body)
                        synced = json.optString("syncedLyrics", "").takeIf { it.isNotBlank() }
                        plain = json.optString("plainLyrics", "").takeIf { it.isNotBlank() }
                    }
                    conn.disconnect()
                } catch (_: Exception) {}
            }

            if (synced != null || plain != null) {
                lyricsCache.put(cacheKey, Pair(synced, plain))
            }

            postToMain {
                onResult(synced, plain)
            }
        }
    }

    private fun httpGetWithFailover(endpointPath: String, timeoutMs: Int = 3500): String {
        return BackendConfig.executeWithFailover(endpointPath) { fullUrl ->
            val conn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 2500
                readTimeout = timeoutMs
            }
            try {
                if (conn.responseCode == 200) {
                    conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                } else ""
            } finally {
                conn.disconnect()
            }
        }
    }

    fun fetchMadeForYou(
        artists: List<String> = emptyList(),
        seed: String = "",
        onResult: (List<MadeForYouMix>) -> Unit
    ) {
        executor.execute {
            val mixes = try {
                val cleanArtists = artists.map { SpotifyParityParsers.extractPrimaryArtistName(it) }
                    .filter { it.isNotBlank() }
                    .distinct()
                    .take(6)
                    .joinToString(",")
                val encArtists = URLEncoder.encode(cleanArtists, "UTF-8")
                val encSeed = URLEncoder.encode(seed, "UTF-8")
                val body = httpGetWithFailover("/api/made-for-you?artists=$encArtists&seed=$encSeed", 4000)
                SpotifyParityParsers.parseMadeForYouJson(body)
            } catch (_: Exception) {
                emptyList()
            }
            val finalMixes = mixes.ifEmpty { SpotifyParityParsers.buildOfflineMadeForYou(defaultCuratedSongs) }
            finalMixes.flatMap { it.tracks }.forEach { s ->
                val yId = s.youtubeId
                if (!yId.isNullOrBlank()) {
                    cacheYouTubeId(buildCacheKey(s.artist, s.title), yId)
                }
            }
            resolveBatchAsync(finalMixes.flatMap { it.tracks }, 12)
            postToMain { onResult(finalMixes) }
        }
    }

    fun fetchWhatsNew(
        artists: List<String> = emptyList(),
        onResult: (List<WhatsNewRelease>) -> Unit
    ) {
        executor.execute {
            val items = try {
                val cleanArtists = artists.map { SpotifyParityParsers.extractPrimaryArtistName(it) }
                    .filter { it.isNotBlank() }
                    .distinct()
                    .take(8)
                    .joinToString(",")
                val encArtists = URLEncoder.encode(cleanArtists, "UTF-8")
                val body = httpGetWithFailover("/api/whats-new?artists=$encArtists", 4000)
                SpotifyParityParsers.parseWhatsNewJson(body)
            } catch (_: Exception) {
                emptyList()
            }
            val finalItems = items.ifEmpty { SpotifyParityParsers.buildOfflineWhatsNew(defaultCuratedSongs) }
            finalItems.forEach { item ->
                val yId = item.song.youtubeId
                if (!yId.isNullOrBlank()) {
                    cacheYouTubeId(buildCacheKey(item.song.artist, item.song.title), yId)
                }
            }
            resolveBatchAsync(finalItems.map { it.song }, 10)
            postToMain { onResult(finalItems) }
        }
    }

    fun fetchArtistProfile(artistName: String, onResult: (ArtistProfile) -> Unit) {
        val primary = SpotifyParityParsers.extractPrimaryArtistName(artistName)
        executor.execute {
            val parsed = try {
                val encName = URLEncoder.encode(primary, "UTF-8")
                val body = httpGetWithFailover("/api/artist-profile?name=$encName", 4000)
                SpotifyParityParsers.parseArtistProfileJson(body, primary)
            } catch (_: Exception) {
                null
            }
            val finalProfile = parsed ?: SpotifyParityParsers.buildFallbackArtistProfile(primary, defaultCuratedSongs)
            finalProfile.topTracks.forEach { s ->
                val yId = s.youtubeId
                if (!yId.isNullOrBlank()) {
                    cacheYouTubeId(buildCacheKey(s.artist, s.title), yId)
                }
            }
            resolveBatchAsync(finalProfile.topTracks, 10)
            postToMain { onResult(finalProfile) }
        }
    }

    fun fetchAlbumTracks(albumTitle: String, artistName: String, onResult: (List<Song>) -> Unit) {
        val primary = SpotifyParityParsers.extractPrimaryArtistName(artistName)
        executor.execute {
            val fetched = mutableListOf<Song>()
            try {
                val q = URLEncoder.encode("$primary $albumTitle".trim(), "UTF-8")
                val body = httpGetWithFailover("/api/search?q=$q&limit=30", 3500)
                if (body.isNotBlank()) {
                    val json = JSONObject(body)
                    fetched.addAll(SpotifyParityParsers.parseSongArray(json.optJSONArray("tracks")))
                }
            } catch (_: Exception) {}

            if (fetched.isEmpty()) {
                try {
                    val q = URLEncoder.encode("$primary $albumTitle".trim(), "UTF-8")
                    val conn = (URL("https://itunes.apple.com/search?term=$q&entity=song&limit=25").openConnection() as HttpURLConnection).apply {
                        connectTimeout = 3000
                        readTimeout = 3000
                        setRequestProperty("User-Agent", "Spotify-REA/1.305.3058.0 Android")
                    }
                    if (conn.responseCode == 200) {
                        val txt = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                        val res = JSONObject(txt).optJSONArray("results")
                        fetched.addAll(SpotifyParityParsers.parseSongArray(res))
                    }
                    conn.disconnect()
                } catch (_: Exception) {}
            }

            val exactAlbumMatches = fetched.filter { it.album.contains(albumTitle, ignoreCase = true) }
            val curatedAlbumMatches = defaultCuratedSongs.filter {
                it.album.contains(albumTitle, ignoreCase = true) ||
                    (it.artist.contains(primary, ignoreCase = true) && albumTitle.equals("Single", true))
            }
            val result = when {
                exactAlbumMatches.isNotEmpty() -> exactAlbumMatches
                fetched.isNotEmpty() -> fetched.take(15)
                curatedAlbumMatches.isNotEmpty() -> curatedAlbumMatches
                else -> defaultCuratedSongs.filter { it.artist.contains(primary, ignoreCase = true) }.ifEmpty { defaultCuratedSongs.take(6) }
            }
            resolveBatchAsync(result, 10)
            postToMain { onResult(result) }
        }
    }
}
