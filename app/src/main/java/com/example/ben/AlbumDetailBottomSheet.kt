package com.example.ben

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.core.content.ContextCompat
import com.example.ben.databinding.DialogAlbumDetailBinding
import com.example.ben.databinding.ItemSongRowBinding
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment
import org.json.JSONArray
import org.json.JSONObject

class AlbumDetailBottomSheet : BottomSheetDialogFragment() {

    private var _binding: DialogAlbumDetailBinding? = null
    private val binding get() = _binding!!

    private var albumTitle: String = ""
    private var artistName: String = ""
    private var artworkUrl: String? = null
    private var year: String = "2024"
    private var tracks: List<Song> = emptyList()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setStyle(STYLE_NORMAL, R.style.SpotifyBottomSheetDialogTheme)
        albumTitle = arguments?.getString(ARG_ALBUM_TITLE).orEmpty().ifBlank { "After Hours" }
        artistName = arguments?.getString(ARG_ARTIST_NAME).orEmpty().ifBlank { "The Weeknd" }
        artworkUrl = arguments?.getString(ARG_ARTWORK_URL)?.takeIf { it.isNotBlank() }
        year = arguments?.getString(ARG_YEAR).orEmpty().ifBlank { "2024" }
        val preloadedJson = arguments?.getString(ARG_TRACKS_JSON).orEmpty()
        if (preloadedJson.isNotBlank()) {
            tracks = try {
                SpotifyParityParsers.parseSongArray(JSONArray(preloadedJson))
            } catch (_: Exception) {
                emptyList()
            }
        }
    }

    override fun onStart() {
        super.onStart()
        (dialog as? BottomSheetDialog)?.findViewById<View>(com.google.android.material.R.id.design_bottom_sheet)?.let { sheet ->
            val behavior = BottomSheetBehavior.from(sheet)
            behavior.state = BottomSheetBehavior.STATE_EXPANDED
            behavior.skipCollapsed = true
        }
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = DialogAlbumDetailBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        binding.btnCloseAlbum.setOnClickListener { dismiss() }
        binding.tvAlbumTitle.text = albumTitle
        binding.tvAlbumArtist.text = "$artistName  ▸"
        binding.tvAlbumArtist.setOnClickListener {
            val fm = parentFragmentManager
            dismiss()
            ArtistDetailBottomSheet.newInstance(artistName).show(fm, ArtistDetailBottomSheet.TAG)
        }
        ImageLoader.load(artworkUrl, binding.imgAlbumCover)

        binding.btnAlbumPlayAll.setOnClickListener {
            if (tracks.isNotEmpty()) {
                PlaybackManager.setQueueAndPlay(tracks, 0)
                Toast.makeText(requireContext(), "Playing $albumTitle", Toast.LENGTH_SHORT).show()
            }
        }

        binding.btnAlbumShuffle.setOnClickListener {
            if (tracks.isNotEmpty()) {
                val shuffled = tracks.shuffled()
                PlaybackManager.setQueueAndPlay(shuffled, 0)
                Toast.makeText(requireContext(), "Shuffling $albumTitle", Toast.LENGTH_SHORT).show()
            }
        }

        if (tracks.isNotEmpty()) {
            binding.progressAlbum.visibility = View.GONE
            renderTracks()
        } else {
            binding.progressAlbum.visibility = View.VISIBLE
        }

        SpotifySearchEngine.fetchAlbumTracks(albumTitle, artistName) { fetched ->
            if (_binding == null) return@fetchAlbumTracks
            binding.progressAlbum.visibility = View.GONE
            if (fetched.isNotEmpty() && (tracks.isEmpty() || fetched.size > tracks.size)) {
                tracks = fetched
                if (artworkUrl.isNullOrBlank()) {
                    artworkUrl = fetched.firstOrNull()?.artworkUrl
                    ImageLoader.load(artworkUrl, binding.imgAlbumCover)
                }
            }
            renderTracks()
        }
    }

    private fun renderTracks() {
        val container = binding.layoutAlbumTracks
        container.removeAllViews()
        val ctx = requireContext()
        val token = SpotifySessionManager(ctx).getAuthToken()
        binding.tvAlbumMeta.text = "$year • ${tracks.size} ${if (tracks.size == 1) "song" else "songs"}"

        tracks.forEachIndexed { idx, song ->
            song.isLiked = UserLibraryManager.isLiked(song.id)
            val row = ItemSongRowBinding.inflate(layoutInflater, container, false)
            row.tvSongTitle.text = "${idx + 1}. ${song.title}"
            row.tvSongArtist.text = song.artist
            row.tvDuration.text = song.durationFormatted
            ImageLoader.load(song.artworkUrl ?: artworkUrl, row.imgSongThumb)

            val isCurrent = PlaybackManager.currentSong?.id == song.id
            row.tvSongTitle.setTextColor(
                ContextCompat.getColor(ctx, if (isCurrent) R.color.spotify_green else R.color.spotify_white)
            )
            row.imgPlayingIndicator.visibility = if (isCurrent) View.VISIBLE else View.GONE

            row.btnLike.setImageResource(if (song.isLiked) R.drawable.ic_heart else R.drawable.ic_heart_outline)
            row.btnLike.setColorFilter(
                ContextCompat.getColor(ctx, if (song.isLiked) R.color.spotify_green else R.color.spotify_subdued)
            )
            row.btnLike.setOnClickListener {
                UserLibraryManager.toggleLike(song, token) {
                    if (_binding != null) renderTracks()
                }
            }

            row.root.setOnClickListener {
                PlaybackManager.setQueueAndPlay(tracks, idx)
                Toast.makeText(ctx, "Playing ${song.title}", Toast.LENGTH_SHORT).show()
            }

            row.btnSongMore.setOnClickListener {
                val actions = arrayOf("Play Next", "Add to Queue", "Go to Artist", "Start Song Radio")
                com.google.android.material.dialog.MaterialAlertDialogBuilder(ctx, R.style.SpotifyAlertDialogTheme)
                    .setTitle(song.title)
                    .setItems(actions) { _, which ->
                        when (which) {
                            0 -> {
                                PlaybackManager.playNextInQueue(song)
                                Toast.makeText(ctx, "\"${song.title}\" will play next", Toast.LENGTH_SHORT).show()
                            }
                            1 -> {
                                PlaybackManager.addToQueue(song)
                                Toast.makeText(ctx, "Added \"${song.title}\" to queue", Toast.LENGTH_SHORT).show()
                            }
                            2 -> {
                                val fm = parentFragmentManager
                                dismiss()
                                ArtistDetailBottomSheet.newInstance(song.artist)
                                    .show(fm, ArtistDetailBottomSheet.TAG)
                            }
                            3 -> PlaybackManager.startRadio(song)
                        }
                    }
                    .setNegativeButton("Cancel", null)
                    .show()
            }

            container.addView(row.root)
        }
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }

    companion object {
        const val TAG = "AlbumDetailBottomSheet"
        private const val ARG_ALBUM_TITLE = "arg_album_title"
        private const val ARG_ARTIST_NAME = "arg_artist_name"
        private const val ARG_ARTWORK_URL = "arg_artwork_url"
        private const val ARG_YEAR = "arg_year"
        private const val ARG_TRACKS_JSON = "arg_tracks_json"

        fun newInstance(
            albumTitle: String,
            artistName: String,
            artworkUrl: String? = null,
            year: String? = null,
            preloadedTracks: List<Song> = emptyList()
        ): AlbumDetailBottomSheet {
            val arr = JSONArray()
            preloadedTracks.forEach { s ->
                arr.put(JSONObject().apply {
                    put("id", s.id)
                    put("title", s.title)
                    put("artist", s.artist)
                    put("album", s.album)
                    put("durationFormatted", s.durationFormatted)
                    put("audioUrl", s.audioUrl)
                    put("artworkUrl", s.artworkUrl ?: "")
                    put("youtubeId", s.youtubeId ?: "")
                    put("durationMs", s.durationMs)
                })
            }
            return AlbumDetailBottomSheet().apply {
                arguments = Bundle().apply {
                    putString(ARG_ALBUM_TITLE, albumTitle)
                    putString(ARG_ARTIST_NAME, artistName)
                    putString(ARG_ARTWORK_URL, artworkUrl ?: "")
                    putString(ARG_YEAR, year ?: "2024")
                    putString(ARG_TRACKS_JSON, if (arr.length() > 0) arr.toString() else "")
                }
            }
        }
    }
}
