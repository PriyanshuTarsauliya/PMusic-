package com.example.ben

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

data class MadeForYouMix(
    val id: String,
    val title: String,
    val subtitle: String,
    val artworkUrl: String?,
    val badge: String,
    val tracks: List<Song>
)

data class WhatsNewRelease(
    val id: String,
    val title: String,
    val artist: String,
    val album: String,
    val releaseType: String,
    val releaseDate: String,
    val artworkUrl: String?,
    val song: Song
)

data class ArtistAlbum(
    val id: String,
    val title: String,
    val artist: String,
    val year: String,
    val artworkUrl: String?,
    val type: String = "Album",
    val tracks: List<Song> = emptyList()
)

data class RelatedArtist(
    val name: String,
    val artworkUrl: String?,
    val subtitle: String = "Artist"
)

data class ArtistProfile(
    val name: String,
    val verified: Boolean,
    val monthlyListeners: String,
    val bio: String,
    val artworkUrl: String?,
    val topTracks: List<Song>,
    val albums: List<ArtistAlbum>,
    val singles: List<ArtistAlbum>,
    val appearsOn: List<ArtistAlbum>,
    val relatedArtists: List<RelatedArtist>
)

/**
 * Pure JVM-safe JSON parsers and offline fallback builders for Spotify parity endpoints.
 */
object SpotifyParityParsers {

    fun extractPrimaryArtistName(rawArtist: String): String {
        val cleaned = rawArtist.trim()
        if (cleaned.isBlank()) return "Unknown Artist"
        val split = cleaned.split(Regex("\\s+(?:ft\\.?|feat\\.?|with)\\s+|\\s*[,&]\\s*", RegexOption.IGNORE_CASE))
        return split.firstOrNull { it.isNotBlank() }?.trim() ?: cleaned
    }

    fun formatDurationMs(millis: Long): String {
        val totalSecs = (millis / 1000L).coerceAtLeast(0L)
        val mins = totalSecs / 60L
        val secs = totalSecs % 60L
        return String.format(Locale.US, "%d:%02d", mins, secs)
    }

    fun parseSongObject(obj: JSONObject, fallbackIndex: Int = 0): Song? {
        val title = obj.optString("title", "").ifBlank {
            obj.optString("name", "").ifBlank {
                obj.optString("trackName", "")
            }
        }.trim()
        if (title.isBlank()) return null

        val artist = obj.optString("artist", "").ifBlank {
            obj.optString("artistName", "Unknown Artist")
        }.trim()
        val album = obj.optString("album", "").ifBlank {
            obj.optString("collectionName", "Single")
        }.trim()
        val ytId = obj.optString("youtubeId", "").trim().takeIf { it.isNotBlank() }
        val rawAudio = obj.optString("audioUrl", "").ifBlank {
            obj.optString("previewUrl", "")
        }.trim()
        val audioUrl = if (rawAudio.isNotBlank()) rawAudio else if (!ytId.isNullOrBlank()) {
            "https://www.youtube.com/watch?v=$ytId"
        } else {
            ""
        }
        val rawArt = obj.optString("artworkUrl", "").ifBlank {
            obj.optString("artwork", "").ifBlank {
                obj.optString("image", "").ifBlank {
                    obj.optString("artworkUrl100", "").replace("100x100bb.jpg", "400x400bb.jpg")
                }
            }
        }.trim()
        val artworkUrl = rawArt.takeIf { it.isNotBlank() } ?: ytId?.let { "https://i.ytimg.com/vi/$it/hqdefault.jpg" }

        val durationMsField = obj.optLong("durationMs", 0L)
        val durationSecField = obj.optLong("duration", 0L)
        val trackTimeMillis = obj.optLong("trackTimeMillis", 0L)
        val resolvedMs = when {
            durationMsField > 0L -> durationMsField
            trackTimeMillis > 0L -> trackTimeMillis
            durationSecField > 0L -> durationSecField * 1000L
            else -> 0L
        }

        val durationFormatted = obj.optString("durationFormatted", "").ifBlank {
            if (resolvedMs > 0L) formatDurationMs(resolvedMs) else "3:20"
        }
        val id = obj.optString("id", "").ifBlank {
            if (!ytId.isNullOrBlank()) "yt-$ytId" else "track-${fallbackIndex}-${title.hashCode()}"
        }

        return Song(
            id = id,
            title = title,
            artist = artist,
            album = album,
            durationFormatted = durationFormatted,
            audioUrl = audioUrl,
            artworkUrl = artworkUrl,
            isLiked = obj.optBoolean("isLiked", false),
            popularity = obj.optInt("popularity", 88),
            youtubeId = ytId,
            durationMs = resolvedMs
        )
    }

    fun parseSongArray(arr: JSONArray?): List<Song> {
        if (arr == null) return emptyList()
        val list = mutableListOf<Song>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            parseSongObject(obj, i)?.let { list.add(it) }
        }
        return list
    }

    fun parseMadeForYouJson(jsonStr: String): List<MadeForYouMix> {
        if (jsonStr.isBlank()) return emptyList()
        return try {
            val trimmed = jsonStr.trim()
            val arr = if (trimmed.startsWith("[")) {
                JSONArray(trimmed)
            } else {
                val root = JSONObject(trimmed)
                root.optJSONArray("mixes")
                    ?: root.optJSONArray("madeForYou")
                    ?: root.optJSONArray("playlists")
                    ?: root.optJSONArray("items")
            } ?: return emptyList()

            val result = mutableListOf<MadeForYouMix>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val title = obj.optString("title", "").ifBlank { obj.optString("name", "") }.trim()
                if (title.isBlank()) continue
                val tracks = parseSongArray(obj.optJSONArray("tracks"))
                val rawArt = obj.optString("artworkUrl", "").ifBlank {
                    obj.optString("artwork", "").ifBlank { obj.optString("image", "") }
                }.trim()
                val artwork = rawArt.takeIf { it.isNotBlank() } ?: tracks.firstOrNull()?.artworkUrl
                val subtitle = obj.optString("subtitle", "").ifBlank {
                    obj.optString("description", "").ifBlank {
                        tracks.take(3).map { extractPrimaryArtistName(it.artist) }.distinct().joinToString(", ")
                    }
                }.ifBlank { "Made for you on PMusic" }
                val badge = obj.optString("badge", "").ifBlank {
                    obj.optString("tag", "").ifBlank {
                        val mixNum = obj.optInt("mixNumber", 0)
                        when {
                            title.contains("Discover", true) -> "WEEKLY"
                            title.contains("Radar", true) -> "RADAR"
                            mixNum > 0 -> "MIX $mixNum"
                            else -> "MIX"
                        }
                    }
                }
                val id = obj.optString("id", "mfy-$i").ifBlank { "mfy-$i" }
                result.add(
                    MadeForYouMix(
                        id = id,
                        title = title,
                        subtitle = subtitle,
                        artworkUrl = artwork,
                        badge = badge,
                        tracks = tracks
                    )
                )
            }
            result
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun buildOfflineMadeForYou(seeds: List<Song>): List<MadeForYouMix> {
        val pool = seeds.ifEmpty { SpotifySearchEngine.defaultCuratedSongs }
        val discover = pool.sortedByDescending { it.popularity }.take(8)
        val radar = pool.asReversed().take(8)
        val mix1 = pool.filterIndexed { idx, _ -> idx % 2 == 0 }.ifEmpty { pool }.take(8)
        val mix2 = pool.filterIndexed { idx, _ -> idx % 2 == 1 }.ifEmpty { pool.reversed() }.take(8)

        fun artistsLine(list: List<Song>): String =
            list.map { extractPrimaryArtistName(it.artist) }.distinct().take(3).joinToString(", ")

        return listOf(
            MadeForYouMix(
                id = "discover-weekly",
                title = "Discover Weekly",
                subtitle = "Fresh picks with ${artistsLine(discover)}",
                artworkUrl = discover.firstOrNull()?.artworkUrl,
                badge = "WEEKLY",
                tracks = discover
            ),
            MadeForYouMix(
                id = "release-radar",
                title = "Release Radar",
                subtitle = "Latest drops from ${artistsLine(radar)}",
                artworkUrl = radar.firstOrNull()?.artworkUrl,
                badge = "RADAR",
                tracks = radar
            ),
            MadeForYouMix(
                id = "daily-mix-1",
                title = "Daily Mix 1",
                subtitle = artistsLine(mix1),
                artworkUrl = mix1.firstOrNull()?.artworkUrl,
                badge = "MIX 1",
                tracks = mix1
            ),
            MadeForYouMix(
                id = "daily-mix-2",
                title = "Daily Mix 2",
                subtitle = artistsLine(mix2),
                artworkUrl = mix2.firstOrNull()?.artworkUrl,
                badge = "MIX 2",
                tracks = mix2
            )
        )
    }

    fun parseWhatsNewJson(jsonStr: String): List<WhatsNewRelease> {
        if (jsonStr.isBlank()) return emptyList()
        return try {
            val trimmed = jsonStr.trim()
            val arr = if (trimmed.startsWith("[")) {
                JSONArray(trimmed)
            } else {
                val root = JSONObject(trimmed)
                root.optJSONArray("items")
                    ?: root.optJSONArray("releases")
                    ?: root.optJSONArray("tracks")
                    ?: root.optJSONArray("results")
            } ?: return emptyList()

            val result = mutableListOf<WhatsNewRelease>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val nestedTracks = parseSongArray(obj.optJSONArray("tracks"))
                val directSong = parseSongObject(obj, i)
                val song = directSong ?: nestedTracks.firstOrNull() ?: continue

                val title = obj.optString("title", "").ifBlank {
                    obj.optString("name", "").ifBlank {
                        obj.optString("collectionName", song.title)
                    }
                }.trim()
                val artist = obj.optString("artist", "").ifBlank {
                    obj.optString("artistName", song.artist)
                }.trim()
                val album = obj.optString("album", "").ifBlank {
                    obj.optString("collectionName", song.album)
                }.trim()
                val rawType = obj.optString("releaseType", "").ifBlank {
                    obj.optString("type", "").ifBlank { obj.optString("kind", "Single") }
                }.trim()
                val releaseType = rawType.replaceFirstChar {
                    if (it.isLowerCase()) it.titlecase(Locale.US) else it.toString()
                }
                val rawDate = obj.optString("releaseDate", "").ifBlank {
                    obj.optString("date", "")
                }.trim()
                val releaseDate = if (rawDate.length >= 10 && rawDate[4] == '-' && rawDate[7] == '-') {
                    rawDate.substring(0, 10)
                } else {
                    rawDate.ifBlank { "New Release" }
                }
                val artwork = obj.optString("artworkUrl", "").ifBlank {
                    obj.optString("artwork", "").ifBlank { song.artworkUrl ?: "" }
                }.trim().takeIf { it.isNotBlank() }

                result.add(
                    WhatsNewRelease(
                        id = obj.optString("id", song.id).ifBlank { song.id },
                        title = title,
                        artist = artist,
                        album = album,
                        releaseType = releaseType,
                        releaseDate = releaseDate,
                        artworkUrl = artwork,
                        song = song
                    )
                )
            }
            result
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun buildOfflineWhatsNew(curated: List<Song>): List<WhatsNewRelease> {
        val source = curated.ifEmpty { SpotifySearchEngine.defaultCuratedSongs }
        return source.take(10).mapIndexed { index, s ->
            WhatsNewRelease(
                id = "wn-${s.id}",
                title = s.title,
                artist = s.artist,
                album = s.album,
                releaseType = if (index % 3 == 0) "Album" else "Single",
                releaseDate = "Recent",
                artworkUrl = s.artworkUrl,
                song = s
            )
        }
    }

    fun formatListeners(raw: Any?): String {
        if (raw == null) return "48.2M monthly listeners"
        if (raw is Number) {
            val n = raw.toLong()
            return when {
                n >= 1_000_000L -> String.format(Locale.US, "%.1fM monthly listeners", n / 1_000_000.0)
                n >= 1_000L -> String.format(Locale.US, "%.0fK monthly listeners", n / 1_000.0)
                n > 0L -> "$n monthly listeners"
                else -> "Verified Artist"
            }
        }
        val text = raw.toString().trim()
        if (text.isBlank()) return "48.2M monthly listeners"
        val numeric = text.replace(",", "").toLongOrNull()
        if (numeric != null) return formatListeners(numeric)
        return if (text.contains("listener", ignoreCase = true)) text else "$text monthly listeners"
    }

    private fun parseAlbumArray(arr: JSONArray?, defaultArtist: String, defaultType: String): List<ArtistAlbum> {
        if (arr == null) return emptyList()
        val list = mutableListOf<ArtistAlbum>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            val title = obj.optString("title", "").ifBlank {
                obj.optString("name", "").ifBlank { obj.optString("collectionName", "") }
            }.trim()
            if (title.isBlank()) continue
            val artist = obj.optString("artist", "").ifBlank {
                obj.optString("artistName", defaultArtist)
            }.trim()
            val rawYear = obj.optString("year", "").ifBlank {
                obj.optString("releaseDate", "").take(4)
            }.trim()
            val artwork = obj.optString("artworkUrl", "").ifBlank {
                obj.optString("artwork", "").ifBlank { obj.optString("image", "") }
            }.trim().takeIf { it.isNotBlank() }
            val rawType = obj.optString("type", defaultType).ifBlank {
                obj.optString("releaseType", defaultType)
            }.trim()
            val type = rawType.replaceFirstChar {
                if (it.isLowerCase()) it.titlecase(Locale.US) else it.toString()
            }
            val tracks = parseSongArray(obj.optJSONArray("tracks"))
            list.add(
                ArtistAlbum(
                    id = obj.optString("id", "alb-$i-${title.hashCode()}"),
                    title = title,
                    artist = artist,
                    year = rawYear.ifBlank { "2024" },
                    artworkUrl = artwork,
                    type = type,
                    tracks = tracks
                )
            )
        }
        return list
    }

    private fun parseRelatedArtists(arr: JSONArray?): List<RelatedArtist> {
        if (arr == null) return emptyList()
        val list = mutableListOf<RelatedArtist>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i)
            if (obj != null) {
                val name = obj.optString("name", "").ifBlank { obj.optString("artist", "") }.trim()
                if (name.isBlank()) continue
                val artwork = obj.optString("artworkUrl", "").ifBlank {
                    obj.optString("artwork", "").ifBlank { obj.optString("image", "") }
                }.trim().takeIf { it.isNotBlank() }
                val sub = obj.optString("subtitle", "").ifBlank {
                    obj.optString("genre", "Artist")
                }
                list.add(RelatedArtist(name = name, artworkUrl = artwork, subtitle = sub))
            } else {
                val str = arr.optString(i, "").trim()
                if (str.isNotBlank()) {
                    list.add(RelatedArtist(name = str, artworkUrl = null, subtitle = "Artist"))
                }
            }
        }
        return list
    }

    fun parseArtistProfileJson(jsonStr: String, requestedName: String): ArtistProfile? {
        if (jsonStr.isBlank()) return null
        return try {
            val root = JSONObject(jsonStr)
            val data = root.optJSONObject("profile") ?: root.optJSONObject("artist") ?: root
            val name = data.optString("name", requestedName).ifBlank { requestedName }.trim()
            val verified = data.optBoolean("verified", true)
            val monthlyListeners = formatListeners(data.opt("monthlyListeners"))
            val bio = data.optString("bio", "").ifBlank {
                "$name • Verified artist catalog and curated top tracks on PMusic."
            }
            val topTracks = parseSongArray(data.optJSONArray("topTracks"))
            val albums = parseAlbumArray(data.optJSONArray("albums"), name, "Album")
            val singles = parseAlbumArray(data.optJSONArray("singles"), name, "Single")
            val appearsOn = parseAlbumArray(data.optJSONArray("appearsOn"), name, "Appears On")
            val relatedArtists = parseRelatedArtists(data.optJSONArray("relatedArtists"))

            val artworkUrl = data.optString("artworkUrl", "").ifBlank {
                data.optString("artwork", "").ifBlank {
                    data.optString("image", "").ifBlank {
                        topTracks.firstOrNull()?.artworkUrl ?: albums.firstOrNull()?.artworkUrl ?: ""
                    }
                }
            }.trim().takeIf { it.isNotBlank() }

            if (topTracks.isEmpty() && albums.isEmpty() && singles.isEmpty() && !data.has("name")) {
                return null
            }

            ArtistProfile(
                name = name,
                verified = verified,
                monthlyListeners = monthlyListeners,
                bio = bio,
                artworkUrl = artworkUrl,
                topTracks = topTracks,
                albums = albums,
                singles = singles,
                appearsOn = appearsOn,
                relatedArtists = relatedArtists
            )
        } catch (_: Exception) {
            null
        }
    }

    fun buildFallbackArtistProfile(artistName: String, catalog: List<Song>): ArtistProfile {
        val primary = extractPrimaryArtistName(artistName)
        val matches = catalog.filter {
            it.artist.contains(artistName, ignoreCase = true) || it.artist.contains(primary, ignoreCase = true)
        }.ifEmpty { catalog.take(6) }

        val albums = matches
            .filter { it.album.isNotBlank() }
            .groupBy { it.album }
            .entries
            .mapIndexed { idx, (albumName, songs) ->
                ArtistAlbum(
                    id = "fallback-alb-$idx",
                    title = albumName,
                    artist = primary,
                    year = "2024",
                    artworkUrl = songs.firstOrNull()?.artworkUrl,
                    type = "Album",
                    tracks = songs
                )
            }

        val related = catalog
            .map { extractPrimaryArtistName(it.artist) to it.artworkUrl }
            .distinctBy { it.first.lowercase(Locale.ROOT) }
            .filter { !it.first.equals(primary, ignoreCase = true) }
            .take(6)
            .map { (name, art) -> RelatedArtist(name = name, artworkUrl = art, subtitle = "Fans also like") }

        val listeners = when {
            primary.contains("Weeknd", true) -> "112.4M monthly listeners"
            primary.contains("Billie", true) -> "98.2M monthly listeners"
            primary.contains("Taylor", true) -> "104.7M monthly listeners"
            primary.contains("Dua", true) -> "74.5M monthly listeners"
            else -> "42.8M monthly listeners"
        }

        return ArtistProfile(
            name = primary,
            verified = true,
            monthlyListeners = listeners,
            bio = "$primary is a featured artist on PMusic with top tracks, albums, and radio mixes ready to stream.",
            artworkUrl = matches.firstOrNull()?.artworkUrl,
            topTracks = matches,
            albums = albums,
            singles = emptyList(),
            appearsOn = emptyList(),
            relatedArtists = related
        )
    }

    fun isLocalSong(song: Song): Boolean {
        return song.id.startsWith("local-") ||
            song.audioUrl.startsWith("content://", ignoreCase = true) ||
            song.audioUrl.startsWith("file://", ignoreCase = true)
    }

    fun buildLocalSong(
        uriString: String,
        displayName: String?,
        metaTitle: String?,
        metaArtist: String?,
        metaAlbum: String?,
        durationMs: Long
    ): Song {
        val rawFileTitle = (displayName ?: "Local Audio Track")
            .substringBeforeLast('.')
            .trim()
            .ifBlank { "Local Audio Track" }
        val resolvedTitle = metaTitle?.trim()?.takeIf { it.isNotBlank() } ?: rawFileTitle
        val resolvedArtist = metaArtist?.trim()?.takeIf { it.isNotBlank() } ?: "Local Device Audio"
        val resolvedAlbum = metaAlbum?.trim()?.takeIf { it.isNotBlank() } ?: "Local Files"
        val validDuration = durationMs.coerceAtLeast(0L)
        val formatted = if (validDuration > 0L) formatDurationMs(validDuration) else "3:00"
        return Song(
            id = "local-${uriString.hashCode().toUInt()}",
            title = resolvedTitle,
            artist = resolvedArtist,
            album = resolvedAlbum,
            durationFormatted = formatted,
            audioUrl = uriString,
            artworkUrl = null,
            isLiked = false,
            popularity = 90,
            youtubeId = null,
            durationMs = validDuration
        )
    }
}

/**
 * Pure JVM-safe queue manipulation helper keeping active queueIndex consistent.
 */
object QueueStateHelper {
    fun moveUp(queue: MutableList<Song>, currentIndex: Int, targetIndex: Int): Int {
        if (targetIndex !in 1 until queue.size) return currentIndex
        val tmp = queue[targetIndex - 1]
        queue[targetIndex - 1] = queue[targetIndex]
        queue[targetIndex] = tmp
        return when (currentIndex) {
            targetIndex -> targetIndex - 1
            targetIndex - 1 -> targetIndex
            else -> currentIndex
        }
    }

    fun moveDown(queue: MutableList<Song>, currentIndex: Int, targetIndex: Int): Int {
        if (targetIndex !in 0 until queue.size - 1) return currentIndex
        val tmp = queue[targetIndex + 1]
        queue[targetIndex + 1] = queue[targetIndex]
        queue[targetIndex] = tmp
        return when (currentIndex) {
            targetIndex -> targetIndex + 1
            targetIndex + 1 -> targetIndex
            else -> currentIndex
        }
    }

    fun removeAt(queue: MutableList<Song>, currentIndex: Int, targetIndex: Int): Pair<Song?, Int> {
        if (targetIndex !in queue.indices) return Pair(null, currentIndex)
        val removed = queue.removeAt(targetIndex)
        val newIndex = when {
            queue.isEmpty() -> 0
            targetIndex < currentIndex -> (currentIndex - 1).coerceAtLeast(0)
            currentIndex >= queue.size -> queue.size - 1
            else -> currentIndex
        }
        return Pair(removed, newIndex)
    }
}

object RecentlyPlayedManager {
    private const val PREFS_NAME = "pmusic_history_prefs"
    private const val KEY_RECENT = "recently_played_songs"
    private const val MAX_ITEMS = 30

    fun getHistory(context: Context): List<Song> {
        val raw = context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_RECENT, "[]") ?: "[]"
        val list = mutableListOf<Song>()
        try {
            val jsonArr = JSONArray(raw)
            for (i in 0 until jsonArr.length()) {
                val obj = jsonArr.optJSONObject(i) ?: continue
                SpotifyParityParsers.parseSongObject(obj, i)?.let { list.add(it) }
            }
        } catch (_: Exception) {}
        return list
    }

    fun getHistoryOrFallback(context: Context): List<Song> {
        val history = getHistory(context)
        return history.ifEmpty { SpotifySearchEngine.defaultCuratedSongs }
    }

    fun recordPlay(context: Context, song: Song) {
        val list = getHistory(context)
            .filter { !(it.id == song.id || (it.title.equals(song.title, true) && it.artist.equals(song.artist, true))) }
            .toMutableList()
        list.add(0, song)
        val capped = list.take(MAX_ITEMS)
        val jsonArr = JSONArray()
        capped.forEach { s ->
            val obj = JSONObject().apply {
                put("id", s.id)
                put("title", s.title)
                put("artist", s.artist)
                put("album", s.album)
                put("durationFormatted", s.durationFormatted)
                put("audioUrl", s.audioUrl)
                put("artworkUrl", s.artworkUrl ?: "")
                put("isLiked", s.isLiked)
                put("youtubeId", s.youtubeId ?: "")
                put("durationMs", s.getDurationMs().toLong())
                put("popularity", s.popularity)
            }
            jsonArr.put(obj)
        }
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_RECENT, jsonArr.toString())
            .apply()
    }
}

object ArtistFollowManager {
    private const val PREFS_NAME = "pmusic_artist_prefs"
    private const val KEY_FOLLOWED = "followed_artists_json"
    private val listeners = mutableListOf<() -> Unit>()

    private fun postToMain(action: () -> Unit) {
        try {
            Handler(Looper.getMainLooper()).post(action)
        } catch (_: Throwable) {
            action()
        }
    }

    fun addListener(listener: () -> Unit) {
        if (!listeners.contains(listener)) listeners.add(listener)
    }

    fun removeListener(listener: () -> Unit) {
        listeners.remove(listener)
    }

    fun getFollowedArtists(context: Context): List<String> {
        val raw = context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_FOLLOWED, "[]") ?: "[]"
        val list = mutableListOf<String>()
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val name = arr.optString(i, "").trim()
                if (name.isNotBlank() && list.none { it.equals(name, ignoreCase = true) }) {
                    list.add(name)
                }
            }
        } catch (_: Exception) {}
        return list
    }

    fun isFollowing(context: Context, artistName: String): Boolean {
        val target = SpotifyParityParsers.extractPrimaryArtistName(artistName)
        return getFollowedArtists(context).any {
            it.equals(artistName.trim(), ignoreCase = true) || it.equals(target, ignoreCase = true)
        }
    }

    fun toggleFollow(context: Context, artistName: String): Boolean {
        val display = SpotifyParityParsers.extractPrimaryArtistName(artistName)
        val current = getFollowedArtists(context).toMutableList()
        val already = current.any {
            it.equals(artistName.trim(), ignoreCase = true) || it.equals(display, ignoreCase = true)
        }
        val nowFollowing = if (already) {
            current.removeAll {
                it.equals(artistName.trim(), ignoreCase = true) || it.equals(display, ignoreCase = true)
            }
            false
        } else {
            current.add(0, display)
            true
        }
        val arr = JSONArray()
        current.forEach { arr.put(it) }
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_FOLLOWED, arr.toString())
            .apply()
        postToMain { listeners.forEach { it.invoke() } }
        return nowFollowing
    }
}

object LocalAudioManager {
    private const val PREFS_NAME = "pmusic_local_audio"
    private const val KEY_LOCAL_TRACKS = "local_tracks_json"
    private val listeners = mutableListOf<() -> Unit>()

    private fun postToMain(action: () -> Unit) {
        try {
            Handler(Looper.getMainLooper()).post(action)
        } catch (_: Throwable) {
            action()
        }
    }

    fun addListener(listener: () -> Unit) {
        if (!listeners.contains(listener)) listeners.add(listener)
    }

    fun removeListener(listener: () -> Unit) {
        listeners.remove(listener)
    }

    fun getTracks(context: Context): List<Song> {
        val raw = context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_LOCAL_TRACKS, "[]") ?: "[]"
        val list = mutableListOf<Song>()
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                SpotifyParityParsers.parseSongObject(obj, i)?.let { list.add(it) }
            }
        } catch (_: Exception) {}
        return list
    }

    fun addTrack(context: Context, song: Song): List<Song> {
        val list = getTracks(context)
            .filter { it.audioUrl != song.audioUrl && it.id != song.id }
            .toMutableList()
        list.add(0, song)
        saveTracks(context, list)
        return list
    }

    fun removeTrack(context: Context, songId: String): List<Song> {
        val list = getTracks(context).filter { it.id != songId }
        saveTracks(context, list)
        return list
    }

    private fun saveTracks(context: Context, tracks: List<Song>) {
        val arr = JSONArray()
        tracks.forEach { s ->
            arr.put(JSONObject().apply {
                put("id", s.id)
                put("title", s.title)
                put("artist", s.artist)
                put("album", s.album)
                put("durationFormatted", s.durationFormatted)
                put("audioUrl", s.audioUrl)
                put("artworkUrl", s.artworkUrl ?: "")
                put("durationMs", s.durationMs)
                put("popularity", s.popularity)
            })
        }
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_LOCAL_TRACKS, arr.toString())
            .apply()
        postToMain { listeners.forEach { it.invoke() } }
    }
}
