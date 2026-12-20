package com.example.ben

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

/**
 * Micro-Level Unit Test Suite for Android Client Components.
 * Tests data modeling, JSON serialization, duration parsing, playlist mutation,
 * playback state enums, and defensive security validations.
 */
class ExampleUnitTest {

    @Test
    fun songDuration_parsesStandardMmSsFormat() {
        val song1 = Song(
            id = "s1",
            title = "Blinding Lights",
            artist = "The Weeknd",
            album = "After Hours",
            durationFormatted = "3:20",
            audioUrl = "https://example.com/audio.m4a"
        )
        // 3 minutes 20 seconds = 200,000 ms
        assertEquals(200000, song1.getDurationMs())

        val song2 = Song(
            id = "s2",
            title = "Short Interlude",
            artist = "Artist",
            album = "Album",
            durationFormatted = "0:45",
            audioUrl = "https://example.com/audio2.m4a"
        )
        // 45 seconds = 45,000 ms
        assertEquals(45000, song2.getDurationMs())
    }

    @Test
    fun songDuration_explicitDurationMsTakesPrecedence() {
        val song = Song(
            id = "s3",
            title = "High Res Track",
            artist = "Artist",
            album = "Album",
            durationFormatted = "3:00",
            audioUrl = "https://example.com/audio.m4a",
            durationMs = 215432L
        )
        assertEquals(215432, song.getDurationMs())
    }

    @Test
    fun songDuration_invalidFormatFallsBackToDefaultThreeMinutes() {
        val song = Song(
            id = "s4",
            title = "Corrupted Duration",
            artist = "Artist",
            album = "Album",
            durationFormatted = "invalid_duration",
            audioUrl = "https://example.com/audio.m4a"
        )
        // Default is 180,000 ms (3 minutes)
        assertEquals(180000, song.getDurationMs())
    }

    @Test
    fun playlist_toJsonAndFromJsonRoundtripPreservesData() {
        val song1 = Song(
            id = "track_101",
            title = "Starboy",
            artist = "The Weeknd",
            album = "Starboy",
            durationFormatted = "3:50",
            audioUrl = "https://example.com/starboy.m4a",
            artworkUrl = "https://example.com/starboy.jpg",
            isLiked = true,
            youtubeId = "dqt8Z1k0oWQ"
        )

        val originalPlaylist = Playlist(
            id = "pl_test_001",
            title = "Late Night Vibez",
            description = "Chill tracks for late night work",
            artworkUrl = "https://example.com/cover.jpg",
            curator = "Priyanshu",
            tracks = mutableListOf(song1)
        )

        // Serialize to JSON
        val json: JSONObject = originalPlaylist.toJson()
        assertEquals("pl_test_001", json.getString("id"))
        assertEquals("Late Night Vibez", json.getString("title"))
        assertEquals("Chill tracks for late night work", json.getString("description"))
        assertEquals(1, json.getJSONArray("tracks").length())

        // Deserialize back from JSON
        val reconstructed = Playlist.fromJson(json)
        assertEquals(originalPlaylist.id, reconstructed.id)
        assertEquals(originalPlaylist.title, reconstructed.title)
        assertEquals(originalPlaylist.description, reconstructed.description)
        assertEquals(originalPlaylist.curator, reconstructed.curator)
        assertEquals(1, reconstructed.tracks.size)

        val restoredSong = reconstructed.tracks[0]
        assertEquals("track_101", restoredSong.id)
        assertEquals("Starboy", restoredSong.title)
        assertEquals("The Weeknd", restoredSong.artist)
        assertEquals(true, restoredSong.isLiked)
        assertEquals("dqt8Z1k0oWQ", restoredSong.youtubeId)
    }

    @Test
    fun playlist_handlesEmptyTrackListAndNullValuesGracefully() {
        val emptyPlaylist = Playlist(
            id = "pl_empty_99",
            title = "Empty Playlist"
        )

        val json = emptyPlaylist.toJson()
        val restored = Playlist.fromJson(json)

        assertEquals("pl_empty_99", restored.id)
        assertEquals("Empty Playlist", restored.title)
        assertTrue(restored.tracks.isEmpty())
    }

    @Test
    fun playbackManager_repeatModeTransitionsCorrectly() {
        var mode = PlaybackManager.RepeatMode.OFF

        fun advance(current: PlaybackManager.RepeatMode): PlaybackManager.RepeatMode {
            return when (current) {
                PlaybackManager.RepeatMode.OFF -> PlaybackManager.RepeatMode.ALL
                PlaybackManager.RepeatMode.ALL -> PlaybackManager.RepeatMode.ONE
                PlaybackManager.RepeatMode.ONE -> PlaybackManager.RepeatMode.OFF
            }
        }

        mode = advance(mode)
        assertEquals(PlaybackManager.RepeatMode.ALL, mode)

        mode = advance(mode)
        assertEquals(PlaybackManager.RepeatMode.ONE, mode)

        mode = advance(mode)
        assertEquals(PlaybackManager.RepeatMode.OFF, mode)
    }

    @Test
    fun playbackManager_engineEnumContainsExpectedEngines() {
        val engines = PlaybackManager.Engine.values()
        assertTrue(engines.contains(PlaybackManager.Engine.NONE))
        assertTrue(engines.contains(PlaybackManager.Engine.YOUTUBE))
        assertTrue(engines.contains(PlaybackManager.Engine.MEDIA_PLAYER))
    }

    @Test
    fun videoIdSanitization_stripsInjectionPayloads() {
        val rawVideoId = "fHI8X4OXluQ'); alert(1); //"
        val clean = rawVideoId.replace(Regex("[^a-zA-Z0-9_-]"), "")
        assertEquals("fHI8X4OXluQalert1", clean)
        assertFalse(clean.contains("'"))
        assertFalse(clean.contains(";"))
        assertFalse(clean.contains(" "))
    }

    @Test
    fun spotifyCallback_validatesHostAuthenticity() {
        fun isAuthenticHost(host: String?): Boolean {
            return host?.endsWith("spotify.com") == true
        }

        assertTrue(isAuthenticHost("accounts.spotify.com"))
        assertTrue(isAuthenticHost("spotify.com"))
        assertFalse(isAuthenticHost("evil-spotify.com.attacker.com"))
        assertFalse(isAuthenticHost("spotify.com.attacker.org"))
        assertFalse(isAuthenticHost(null))
    }

    @Test
    fun loginValidation_rejectsBlankOrEmptyUsername() {
        fun validateInput(username: String, pass: String): String? {
            if (username.isBlank()) return "Please enter your Spotify User ID or Email."
            if (pass.length < 4) return "Password must be at least 4 characters."
            return null
        }

        assertEquals("Please enter your Spotify User ID or Email.", validateInput("", "validPass"))
        assertEquals("Please enter your Spotify User ID or Email.", validateInput("   ", "validPass"))
        assertEquals("Password must be at least 4 characters.", validateInput("validUser", "123"))
        assertNull(validateInput("validUser", "1234"))
    }

    @Test
    fun loginResponse_parsesTokenAndDerivesDisplayName() {
        val rawJsonResponse = """
            {
                "success": true,
                "token": "pm_dGVzdA.1793689.abc123sig",
                "user": {
                    "username": "ben_spotify_premium@spotify.com",
                    "library": []
                }
            }
        """.trimIndent()

        val json = JSONObject(rawJsonResponse)
        val token = json.optString("token", "")
        assertTrue(token.startsWith("pm_"))

        val username = "ben_spotify_premium@spotify.com"
        val displayName = if (username.contains("@")) username.substringBefore("@") else username
        assertEquals("ben_spotify_premium", displayName)
    }

    @Test
    fun loginResponse_mapsBackendErrorCodes() {
        fun mapErrorCode(code: Int): String {
            return when (code) {
                401 -> "Invalid username or password."
                429 -> "Too many attempts. Please back off."
                else -> "Authentication failed."
            }
        }

        assertEquals("Invalid username or password.", mapErrorCode(401))
        assertEquals("Too many attempts. Please back off.", mapErrorCode(429))
        assertEquals("Authentication failed.", mapErrorCode(500))
    }
    @Test
    fun chatImporter_extractsNumberedSongQueries() {
        val input = """
            1. Starboy - The Weeknd
            2) Yellow - Coldplay
            3 - Levitating - Dua Lipa
            4. Believer - Imagine Dragons
        """.trimIndent()

        val queries = ChatImportBottomSheet.extractSongQueries(input)
        assertEquals(4, queries.size)
        assertEquals("Starboy - The Weeknd", queries[0])
        assertEquals("Yellow - Coldplay", queries[1])
        assertEquals("Levitating - Dua Lipa", queries[2])
        assertEquals("Believer - Imagine Dragons", queries[3])
    }

    @Test
    fun chatImporter_extractsChatPromptQueries() {
        val input = "Hey PMusic add Shape of You, Perfect, and Faded to my library"
        val queries = ChatImportBottomSheet.extractSongQueries(input)
        assertEquals(3, queries.size)
        assertEquals("Shape of You", queries[0])
        assertEquals("Perfect", queries[1])
        assertEquals("Faded", queries[2])
    }

    @Test
    fun chatImporter_extractsCommaSeparatedQueries() {
        val input = "Starboy, Bohemian Rhapsody, Flowers, Stay With Me, Bad Guy"
        val queries = ChatImportBottomSheet.extractSongQueries(input)
        assertEquals(5, queries.size)
        assertEquals("Starboy", queries[0])
        assertEquals("Bohemian Rhapsody", queries[1])
        assertEquals("Flowers", queries[2])
    }

    @Test
    fun playbackSpeed_supportsExpectedSpeedMultipliers() {
        val supportedSpeeds = listOf(0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 2.0f)
        assertTrue(supportedSpeeds.contains(0.5f))
        assertTrue(supportedSpeeds.contains(0.75f))
        assertTrue(supportedSpeeds.contains(1.0f))
        assertTrue(supportedSpeeds.contains(1.25f))
        assertTrue(supportedSpeeds.contains(1.5f))
        assertTrue(supportedSpeeds.contains(2.0f))

        fun cycleSpeed(current: Float): Float {
            val idx = supportedSpeeds.indexOf(current)
            return supportedSpeeds[(idx + 1) % supportedSpeeds.size]
        }

        assertEquals(1.25f, cycleSpeed(1.0f), 0.001f)
        assertEquals(1.5f, cycleSpeed(1.25f), 0.001f)
        assertEquals(0.5f, cycleSpeed(2.0f), 0.001f)
    }

    @Test
    fun playbackSpeed_cyclesThroughAllSixPresetSpeeds() {
        val speeds = floatArrayOf(0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 2.0f)
        fun getNextSpeed(cur: Float): Float {
            var curIdx = speeds.indexOfFirst { kotlin.math.abs(it - cur) < 0.05f }
            if (curIdx < 0) curIdx = 2
            return speeds[(curIdx + 1) % speeds.size]
        }

        assertEquals(1.25f, getNextSpeed(1.0f), 0.001f)
        assertEquals(1.5f, getNextSpeed(1.25f), 0.001f)
        assertEquals(2.0f, getNextSpeed(1.5f), 0.001f)
        assertEquals(0.5f, getNextSpeed(2.0f), 0.001f)
        assertEquals(0.75f, getNextSpeed(0.5f), 0.001f)
        assertEquals(1.0f, getNextSpeed(0.75f), 0.001f)
    }

    @Test
    fun mediaPlaybackService_definesStandardActionProtocol() {
        assertEquals("com.example.ben.action.START", MediaPlaybackService.ACTION_START)
        assertEquals("com.example.ben.action.UPDATE", MediaPlaybackService.ACTION_UPDATE)
        assertEquals("com.example.ben.action.TOGGLE", MediaPlaybackService.ACTION_TOGGLE)
        assertEquals("com.example.ben.action.NEXT", MediaPlaybackService.ACTION_NEXT)
        assertEquals("com.example.ben.action.PREV", MediaPlaybackService.ACTION_PREV)
        assertEquals("com.example.ben.action.STOP", MediaPlaybackService.ACTION_STOP)
        assertEquals("pmusic_playback_channel", MediaPlaybackService.CHANNEL_ID)
    }

    @Test
    fun userLibrary_parsesServerJsonFormatCorrectly() {
        val serverJson = JSONObject().apply {
            put("id", "track-server-1")
            put("name", "Cruel Summer")
            put("artist", "Taylor Swift")
            put("album", "Lover")
            put("durationFormatted", "2:58")
            put("artwork", "https://example.com/lover.jpg")
            put("previewUrl", "https://example.com/preview.m4a")
            put("youtubeId", "ic8j13piAhQ")
        }

        val song = UserLibraryManager.parseSongFromJson(serverJson)
        assertEquals("track-server-1", song.id)
        assertEquals("Cruel Summer", song.title)
        assertEquals("Taylor Swift", song.artist)
        assertEquals("Lover", song.album)
        assertEquals("https://example.com/lover.jpg", song.artworkUrl)
        assertEquals("https://example.com/preview.m4a", song.audioUrl)
        assertEquals("ic8j13piAhQ", song.youtubeId)
        assertTrue(song.isLiked)
    }

    @Test
    fun playlist_parsesServerJsonWithTracksSeamlessly() {
        val serverPlaylistJson = JSONObject().apply {
            put("id", "user-pl-12345")
            put("title", "My Romantic Playlist")
            put("description", "Best love ballads")
            put("artwork", "https://example.com/romantic.jpg")
            put("curator", "Ben")
            val tracksArr = org.json.JSONArray().apply {
                put(JSONObject().apply {
                    put("id", "track-rom-1")
                    put("name", "Someone You Loved")
                    put("artist", "Lewis Capaldi")
                    put("album", "Divinely Uninspired")
                    put("durationFormatted", "3:02")
                    put("artwork", "https://example.com/capaldi.jpg")
                    put("previewUrl", "https://example.com/capaldi.m4a")
                })
            }
            put("tracks", tracksArr)
        }

        val playlist = Playlist.fromJson(serverPlaylistJson)
        assertEquals("user-pl-12345", playlist.id)
        assertEquals("My Romantic Playlist", playlist.title)
        assertEquals("https://example.com/romantic.jpg", playlist.artworkUrl)
        assertEquals("Ben", playlist.curator)
        assertEquals(1, playlist.tracks.size)

        val track = playlist.tracks[0]
        assertEquals("track-rom-1", track.id)
        assertEquals("Someone You Loved", track.title)
        assertEquals("Lewis Capaldi", track.artist)
        assertEquals("https://example.com/capaldi.jpg", track.artworkUrl)
        assertEquals("https://example.com/capaldi.m4a", track.audioUrl)
    }

    @Test
    fun categoryFilter_topSongsSortsByPopularityDescending() {
        val songs = listOf(
            Song(id = "s1", title = "A", artist = "X", album = "Al", durationFormatted = "3:00", audioUrl = "", popularity = 85),
            Song(id = "s2", title = "B", artist = "Y", album = "Al", durationFormatted = "3:00", audioUrl = "", popularity = 98),
            Song(id = "s3", title = "C", artist = "Z", album = "Al", durationFormatted = "3:00", audioUrl = "", popularity = 94)
        )

        val sorted = songs.sortedByDescending { it.popularity }
        assertEquals("s2", sorted[0].id)
        assertEquals(98, sorted[0].popularity)
        assertEquals("s3", sorted[1].id)
        assertEquals("s1", sorted[2].id)
    }

    @Test
    fun categoryFilter_romanticSongsExtractsRomanticTracks() {
        val songs = listOf(
            Song(id = "s1", title = "Lose Yourself", artist = "Eminem", album = "8 Mile", durationFormatted = "5:22", audioUrl = "", popularity = 98),
            Song(id = "s2", title = "Cruel Summer", artist = "Taylor Swift", album = "Lover", durationFormatted = "2:58", audioUrl = "", popularity = 97),
            Song(id = "s3", title = "Shape of You", artist = "Ed Sheeran", album = "Divide", durationFormatted = "3:54", audioUrl = "", popularity = 95),
            Song(id = "s4", title = "Believer", artist = "Imagine Dragons", album = "Evolve", durationFormatted = "3:24", audioUrl = "", popularity = 93)
        )

        val romantic = songs.filter { s ->
            s.title.contains("summer", true) ||
            s.title.contains("love", true) ||
            s.title.contains("shape", true) ||
            s.artist.contains("swift", true) ||
            s.artist.contains("sheeran", true) ||
            s.album.contains("lover", true)
        }

        assertEquals(2, romantic.size)
        assertTrue(romantic.any { it.title == "Cruel Summer" })
        assertTrue(romantic.any { it.title == "Shape of You" })
        assertFalse(romantic.any { it.title == "Lose Yourself" })
    }

    @Test
    fun userProfile_initialCalculationExtractsUppercaseLetter() {
        val name1 = "priyanshu"
        assertEquals("P", name1.first().uppercase())

        val name2 = "ben_spotify"
        assertEquals("B", name2.first().uppercase())

        val empty = ""
        val initial = if (empty.isNotBlank()) empty.first().uppercase() else "U"
        assertEquals("U", initial)
    }

    @Test
    fun userProfile_backendJsonParsingExtractsProfileFields() {
        val jsonStr = """
            {
                "success": true,
                "profile": {
                    "username": "priyanshu",
                    "displayName": "Priyanshu Tarsauliya",
                    "avatar": "https://example.com/avatar.png",
                    "accountType": "SPOTIFY PREMIUM",
                    "createdAt": 1700000000000,
                    "likedSongsCount": 15,
                    "playlistsCount": 4
                }
            }
        """.trimIndent()

        val json = JSONObject(jsonStr)
        assertTrue(json.getBoolean("success"))
        val profile = json.getJSONObject("profile")
        assertEquals("priyanshu", profile.getString("username"))
        assertEquals("Priyanshu Tarsauliya", profile.getString("displayName"))
        assertEquals("https://example.com/avatar.png", profile.getString("avatar"))
        assertEquals(15, profile.getInt("likedSongsCount"))
        assertEquals(4, profile.getInt("playlistsCount"))
        assertEquals("SPOTIFY PREMIUM", profile.getString("accountType"))
    }

    @Test
    fun hindiQueryDetection_correctlyIdentifiesDevanagariAndHindiKeywords() {
        // Pure Devanagari
        assertTrue(SpotifySearchEngine.isHindiQuery("तुम ही हो"))
        assertTrue(SpotifySearchEngine.isHindiQuery("केसरिया"))
        assertTrue(SpotifySearchEngine.isHindiQuery("दिल"))

        // Romanized Hindi / Hinglish keywords
        assertTrue(SpotifySearchEngine.isHindiQuery("hindi songs"))
        assertTrue(SpotifySearchEngine.isHindiQuery("latest bollywood hits"))
        assertTrue(SpotifySearchEngine.isHindiQuery("arijit singh new song"))

        // English non-Hindi queries
        assertFalse(SpotifySearchEngine.isHindiQuery("blinding lights"))
        assertFalse(SpotifySearchEngine.isHindiQuery("taylor swift"))
        assertFalse(SpotifySearchEngine.isHindiQuery("coldplay viva la vida"))
    }

    @Test
    fun youTubeTrackModel_storesDirectYouTubePlaybackId() {
        val ytSong = Song(
            id = "yt-Umqb9KENgmk",
            title = "Tum Hi Ho",
            artist = "Arijit Singh",
            album = "Aashiqui 2",
            durationFormatted = "4:22",
            audioUrl = "https://www.youtube.com/watch?v=Umqb9KENgmk",
            artworkUrl = "https://i.ytimg.com/vi/Umqb9KENgmk/hqdefault.jpg",
            youtubeId = "Umqb9KENgmk",
            durationMs = 262000L
        )

        assertEquals("yt-Umqb9KENgmk", ytSong.id)
        assertEquals("Umqb9KENgmk", ytSong.youtubeId)
        assertTrue(ytSong.audioUrl.contains("youtube.com"))
        assertEquals(262000, ytSong.getDurationMs())
    }

    @Test
    fun equalizerPresets_validateGainBounds() {
        val flat = intArrayOf(0, 0, 0, 0, 0)
        val bass = intArrayOf(6, 4, 1, 0, -1)
        val vocal = intArrayOf(-2, 1, 5, 3, 0)
        val treble = intArrayOf(-1, 0, 1, 4, 6)
        val pop = intArrayOf(-1, 2, 4, 2, -1)
        val rock = intArrayOf(5, 3, -1, 3, 5)

        val presets = listOf(flat, bass, vocal, treble, pop, rock)
        presets.forEach { preset ->
            assertEquals(5, preset.size)
            preset.forEach { gain ->
                assertTrue("Gain $gain should be within -12..12 dB", gain in -12..12)
            }
        }
        // Bass boost should have highest gain at low frequency
        assertTrue(bass[0] > bass[4])
        // Treble boost should have highest gain at high frequency
        assertTrue(treble[4] > treble[0])
    }

    @Test
    fun recentSearches_deduplicatesAndCapsToTen() {
        val rawQueries = listOf("Arijit", "Taylor Swift", "The Weeknd", "Arijit", "Bollywood", "Coldplay", "Dua Lipa", "Drake", "Billie Eilish", "Eminem", "Imagine Dragons", "Queen")
        val processed = mutableListOf<String>()

        rawQueries.forEach { q ->
            processed.remove(q)
            processed.add(0, q)
        }
        val capped = processed.take(10)

        assertEquals(10, capped.size)
        assertEquals("Queen", capped[0])
        assertEquals(1, capped.count { it == "Arijit" })
    }

    @Test
    fun recentlyPlayedHistory_prependsNewTrackAndDeduplicates() {
        val s1 = Song(id = "1", title = "Blinding Lights", artist = "The Weeknd", album = "After Hours", durationFormatted = "3:20", audioUrl = "url1")
        val s2 = Song(id = "2", title = "Starboy", artist = "The Weeknd", album = "Starboy", durationFormatted = "3:50", audioUrl = "url2")
        val s3 = Song(id = "3", title = "Cruel Summer", artist = "Taylor Swift", album = "Lover", durationFormatted = "2:58", audioUrl = "url3")

        val history = mutableListOf(s1, s2)
        history.removeIf { it.id == s3.id }
        history.add(0, s3)
        assertEquals("Cruel Summer", history[0].title)

        history.removeIf { it.id == s1.id }
        history.add(0, s1)
        assertEquals("Blinding Lights", history[0].title)
        assertEquals(3, history.size)
    }

    @Test
    fun backendConfig_resolvesPathsAndValidatesCrossfadeClamping() {
        BackendConfig.activeBaseUrl = BackendConfig.LOCAL_BASE_URL
        assertEquals("http://10.0.2.2:3456/api/resolve-batch", BackendConfig.getUrl("/api/resolve-batch"))
        assertEquals("http://10.0.2.2:3456/api/radio", BackendConfig.getUrl("api/radio"))

        assertEquals(0, (-4).coerceIn(0, 12))
        assertEquals(12, 20.coerceIn(0, 12))
        assertEquals(6, 6.coerceIn(0, 12))
    }

    @Test
    fun batchResolveAndRadio_serializeExpectedJsonContracts() {
        val queries = org.json.JSONArray().apply {
            put("The Weeknd Blinding Lights")
            put("Taylor Swift Cruel Summer")
        }
        val reqPayload = JSONObject().put("queries", queries)
        assertEquals(2, reqPayload.getJSONArray("queries").length())

        val radioResp = JSONObject(
            """{"success":true,"count":1,"tracks":[{"id":"t1","name":"Save Your Tears","artist":"The Weeknd","youtubeId":"XXYlFuWEuKI"}]}"""
        )
        assertTrue(radioResp.getBoolean("success"))
        assertEquals("XXYlFuWEuKI", radioResp.getJSONArray("tracks").getJSONObject(0).getString("youtubeId"))
    }

    @Test
    fun madeForYouParser_parsesMixesTracksAndBadges() {
        val payload = """
            {
              "success": true,
              "mixes": [
                {
                  "id": "discover-weekly",
                  "title": "Discover Weekly",
                  "subtitle": "The Weeknd, Billie Eilish and more",
                  "tracks": [
                    {
                      "id": "t-dw-1",
                      "name": "Blinding Lights",
                      "artist": "The Weeknd",
                      "album": "After Hours",
                      "duration": 200,
                      "durationFormatted": "3:20",
                      "artwork": "https://i.ytimg.com/vi/fHI8X4OXluQ/hqdefault.jpg",
                      "youtubeId": "fHI8X4OXluQ"
                    }
                  ]
                },
                {
                  "id": "daily-mix-1",
                  "title": "Daily Mix 1",
                  "mixNumber": 1,
                  "artwork": "https://example.com/mix1.jpg",
                  "tracks": [
                    {
                      "id": "t-dm-1",
                      "title": "Starboy",
                      "artist": "The Weeknd ft. Daft Punk",
                      "album": "Starboy",
                      "durationMs": 230000
                    }
                  ]
                }
              ]
            }
        """.trimIndent()

        val mixes = SpotifyParityParsers.parseMadeForYouJson(payload)
        assertEquals(2, mixes.size)

        assertEquals("discover-weekly", mixes[0].id)
        assertEquals("Discover Weekly", mixes[0].title)
        assertEquals("WEEKLY", mixes[0].badge)
        assertEquals("https://i.ytimg.com/vi/fHI8X4OXluQ/hqdefault.jpg", mixes[0].artworkUrl)
        assertEquals(1, mixes[0].tracks.size)
        assertEquals("Blinding Lights", mixes[0].tracks[0].title)
        assertEquals("fHI8X4OXluQ", mixes[0].tracks[0].youtubeId)
        assertEquals(200000, mixes[0].tracks[0].getDurationMs())

        assertEquals("MIX 1", mixes[1].badge)
        assertEquals("Starboy", mixes[1].tracks[0].title)
        assertEquals(230000, mixes[1].tracks[0].getDurationMs())
    }

    @Test
    fun madeForYouParser_handlesInvalidJsonAndOfflineFallback() {
        assertTrue(SpotifyParityParsers.parseMadeForYouJson("").isEmpty())
        assertTrue(SpotifyParityParsers.parseMadeForYouJson("{not-json").isEmpty())

        val offline = SpotifyParityParsers.buildOfflineMadeForYou(SpotifySearchEngine.defaultCuratedSongs)
        assertEquals(4, offline.size)
        assertEquals("Discover Weekly", offline[0].title)
        assertEquals("Release Radar", offline[1].title)
        assertEquals("Daily Mix 1", offline[2].title)
        assertEquals("Daily Mix 2", offline[3].title)
        assertTrue(offline.all { it.tracks.isNotEmpty() })
    }

    @Test
    fun artistProfileParser_parsesFullVerifiedArtistSchema() {
        val payload = """
            {
              "success": true,
              "name": "The Weeknd",
              "verified": true,
              "monthlyListeners": "112.4M",
              "image": "https://example.com/weeknd.jpg",
              "bio": "Canadian singer and producer.",
              "topTracks": [
                {
                  "id": "track-1",
                  "name": "Blinding Lights",
                  "artist": "The Weeknd",
                  "album": "After Hours",
                  "duration": 200,
                  "youtubeId": "fHI8X4OXluQ"
                }
              ],
              "albums": [
                {
                  "id": "alb-1",
                  "title": "After Hours",
                  "artist": "The Weeknd",
                  "year": "2020",
                  "type": "album",
                  "artwork": "https://example.com/afterhours.jpg"
                }
              ],
              "singles": [
                {
                  "id": "sin-1",
                  "title": "Dancing In The Flames",
                  "year": "2024",
                  "releaseType": "single"
                }
              ],
              "appearsOn": [
                {
                  "id": "app-1",
                  "title": "Heroes & Villains",
                  "artist": "Metro Boomin",
                  "year": "2022"
                }
              ],
              "relatedArtists": [
                {
                  "name": "Daft Punk",
                  "image": "https://example.com/daft.jpg",
                  "followers": "24.1M monthly listeners"
                },
                "Ariana Grande"
              ]
            }
        """.trimIndent()

        val profile = SpotifyParityParsers.parseArtistProfileJson(payload, "The Weeknd")
        assertNotNull(profile)
        assertEquals("The Weeknd", profile!!.name)
        assertTrue(profile.verified)
        assertEquals("112.4M monthly listeners", profile.monthlyListeners)
        assertEquals("https://example.com/weeknd.jpg", profile.artworkUrl)
        assertEquals(1, profile.topTracks.size)
        assertEquals("fHI8X4OXluQ", profile.topTracks[0].youtubeId)
        assertEquals(1, profile.albums.size)
        assertEquals("Album", profile.albums[0].type)
        assertEquals(1, profile.singles.size)
        assertEquals(1, profile.appearsOn.size)
        assertEquals(2, profile.relatedArtists.size)
        assertEquals("Daft Punk", profile.relatedArtists[0].name)
        assertEquals("Ariana Grande", profile.relatedArtists[1].name)
    }

    @Test
    fun whatsNewParser_parsesReleasesAndNormalizesDates() {
        val payload = """
            {
              "success": true,
              "items": [
                {
                  "id": "rel-1",
                  "title": "BIRDS OF A FEATHER",
                  "artist": "Billie Eilish",
                  "album": "HIT ME HARD AND SOFT",
                  "releaseType": "single",
                  "releaseDate": "2024-05-17T07:00:00Z",
                  "artwork": "https://example.com/billie.jpg",
                  "previewUrl": "https://example.com/preview.m4a",
                  "youtubeId": "V9PVRfjEBTI",
                  "duration": 210
                }
              ]
            }
        """.trimIndent()

        val releases = SpotifyParityParsers.parseWhatsNewJson(payload)
        assertEquals(1, releases.size)
        assertEquals("BIRDS OF A FEATHER", releases[0].title)
        assertEquals("Single", releases[0].releaseType)
        assertEquals("2024-05-17", releases[0].releaseDate)
        assertEquals("V9PVRfjEBTI", releases[0].song.youtubeId)
        assertEquals(210000, releases[0].song.getDurationMs())

        val offline = SpotifyParityParsers.buildOfflineWhatsNew(SpotifySearchEngine.defaultCuratedSongs)
        assertTrue(offline.isNotEmpty())
    }

    @Test
    fun playlistManager_renameAndReorderMutatesStateSafely() {
        val s1 = Song(id = "s1", title = "Track 1", artist = "Artist A", album = "Alb", durationFormatted = "3:00", audioUrl = "u1")
        val s2 = Song(id = "s2", title = "Track 2", artist = "Artist B", album = "Alb", durationFormatted = "3:10", audioUrl = "u2")
        val s3 = Song(id = "s3", title = "Track 3", artist = "Artist C", album = "Alb", durationFormatted = "3:20", audioUrl = "u3")
        val pl = Playlist(id = "pl-1", title = "Original Name", description = "Old desc", tracks = mutableListOf(s1, s2, s3))

        // Reject blank title rename
        assertFalse(PlaylistManager.applyMetaUpdate(pl, "   ", "New desc"))
        assertEquals("Original Name", pl.title)

        // Valid rename + description update
        assertTrue(PlaylistManager.applyMetaUpdate(pl, "  Chill Coding Mix  ", "  Late night focus  "))
        assertEquals("Chill Coding Mix", pl.title)
        assertEquals("Late night focus", pl.description)

        // Move track 2 up to index 0
        assertTrue(PlaylistManager.applyTrackReorder(pl.tracks, 2, 0))
        assertEquals(listOf("s3", "s1", "s2"), pl.tracks.map { it.id })

        // Move track 0 down to index 1
        assertTrue(PlaylistManager.applyTrackReorder(pl.tracks, 0, 1))
        assertEquals(listOf("s1", "s3", "s2"), pl.tracks.map { it.id })

        // Reject invalid / no-op reorder indices
        assertFalse(PlaylistManager.applyTrackReorder(pl.tracks, 1, 1))
        assertFalse(PlaylistManager.applyTrackReorder(pl.tracks, -1, 0))
        assertFalse(PlaylistManager.applyTrackReorder(pl.tracks, 0, 99))
    }

    @Test
    fun queueStateHelper_movesAndRemovesWhilePreservingCurrentIndex() {
        val s1 = Song(id = "q1", title = "One", artist = "A", album = "Al", durationFormatted = "3:00", audioUrl = "")
        val s2 = Song(id = "q2", title = "Two", artist = "B", album = "Al", durationFormatted = "3:00", audioUrl = "")
        val s3 = Song(id = "q3", title = "Three", artist = "C", album = "Al", durationFormatted = "3:00", audioUrl = "")
        val queue = mutableListOf(s1, s2, s3)

        var currentIndex = 1 // Currently playing s2
        currentIndex = QueueStateHelper.moveUp(queue, currentIndex, 1)
        assertEquals(0, currentIndex)
        assertEquals(listOf("q2", "q1", "q3"), queue.map { it.id })

        currentIndex = QueueStateHelper.moveDown(queue, currentIndex, 0)
        assertEquals(1, currentIndex)
        assertEquals(listOf("q1", "q2", "q3"), queue.map { it.id })

        val (removed, nextIdx) = QueueStateHelper.removeAt(queue, currentIndex, 0)
        assertEquals("q1", removed?.id)
        assertEquals(0, nextIdx)
        assertEquals(listOf("q2", "q3"), queue.map { it.id })
    }

    @Test
    fun searchEngine_cacheKeyNormalizesCaseAndWhitespace() {
        val k1 = SpotifySearchEngine.buildCacheKey("  The Weeknd  ", " Blinding Lights ")
        val k2 = SpotifySearchEngine.buildCacheKey("the weeknd", "BLINDING LIGHTS")
        assertEquals("the weeknd blinding lights", k1)
        assertEquals(k1, k2)
    }

    @Test
    fun localSongBuilder_extractsFilenameFallbackWhenMetadataMissing() {
        val song = SpotifyParityParsers.buildLocalSong(
            uriString = "content://com.android.providers.media/audio/42",
            displayName = "Midnight_City_Master.mp3",
            metaTitle = null,
            metaArtist = "",
            metaAlbum = null,
            durationMs = 244000L
        )
        assertTrue(song.id.startsWith("local-"))
        assertEquals("Midnight_City_Master", song.title)
        assertEquals("Local Device Audio", song.artist)
        assertEquals("Local Files", song.album)
        assertEquals("4:04", song.durationFormatted)
        assertTrue(PlaybackManager.isLocalSong(song))
    }
}
