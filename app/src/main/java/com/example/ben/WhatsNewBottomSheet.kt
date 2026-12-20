package com.example.ben

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.Toast
import androidx.core.content.ContextCompat
import com.example.ben.databinding.DialogWhatsNewBinding
import com.example.ben.databinding.ItemSongRowBinding
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment

class WhatsNewBottomSheet : BottomSheetDialogFragment() {

    private var _binding: DialogWhatsNewBinding? = null
    private val binding get() = _binding!!
    private var allReleases: List<WhatsNewRelease> = emptyList()
    private var activeFilter: String = "All"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setStyle(STYLE_NORMAL, R.style.SpotifyBottomSheetDialogTheme)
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
        _binding = DialogWhatsNewBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        binding.btnCloseWhatsNew.setOnClickListener { dismiss() }

        val chips = listOf(
            binding.chipWhatsNewAll to "All",
            binding.chipWhatsNewSingles to "Singles",
            binding.chipWhatsNewAlbums to "Albums"
        )
        chips.forEach { (btn, filterName) ->
            btn.setOnClickListener {
                activeFilter = filterName
                highlightChips(chips.map { it.first }, btn)
                renderReleases()
            }
        }

        val seedArtists = ArtistFollowManager.getFollowedArtists(requireContext())
            .ifEmpty { listOf("The Weeknd", "Billie Eilish", "Taylor Swift", "Dua Lipa") }

        binding.progressWhatsNew.visibility = View.VISIBLE
        SpotifySearchEngine.fetchWhatsNew(seedArtists) { releases ->
            if (_binding == null) return@fetchWhatsNew
            binding.progressWhatsNew.visibility = View.GONE
            allReleases = releases
            renderReleases()
        }
    }

    private fun highlightChips(allButtons: List<Button>, selected: Button) {
        val ctx = requireContext()
        allButtons.forEach { btn ->
            if (btn == selected) {
                btn.background = ContextCompat.getDrawable(ctx, R.drawable.bg_spotify_button)
                btn.setTextColor(ContextCompat.getColor(ctx, R.color.black))
            } else {
                btn.background = ContextCompat.getDrawable(ctx, R.drawable.bg_spotify_button_outlined)
                btn.setTextColor(ContextCompat.getColor(ctx, R.color.spotify_white))
            }
        }
    }

    private fun renderReleases() {
        val container = binding.layoutWhatsNewList
        container.removeAllViews()
        val ctx = requireContext()

        val filtered = when (activeFilter) {
            "Singles" -> allReleases.filter { !it.releaseType.contains("Album", ignoreCase = true) }
            "Albums" -> allReleases.filter { it.releaseType.contains("Album", ignoreCase = true) }
            else -> allReleases
        }.ifEmpty { allReleases }

        val playableQueue = filtered.map { it.song }
        val token = SpotifySessionManager(ctx).getAuthToken()

        filtered.forEachIndexed { index, release ->
            val rowBinding = ItemSongRowBinding.inflate(layoutInflater, container, false)
            val song = release.song
            song.isLiked = UserLibraryManager.isLiked(song.id)

            rowBinding.tvSongTitle.text = release.title
            rowBinding.tvSongArtist.text = "${release.releaseType} • ${release.artist} • ${release.releaseDate}"
            rowBinding.tvDuration.text = song.durationFormatted
            ImageLoader.load(release.artworkUrl ?: song.artworkUrl, rowBinding.imgSongThumb)

            val isCurrent = PlaybackManager.currentSong?.id == song.id
            rowBinding.tvSongTitle.setTextColor(
                ContextCompat.getColor(ctx, if (isCurrent) R.color.spotify_green else R.color.spotify_white)
            )
            rowBinding.imgPlayingIndicator.visibility = if (isCurrent) View.VISIBLE else View.GONE

            rowBinding.btnLike.setImageResource(if (song.isLiked) R.drawable.ic_heart else R.drawable.ic_heart_outline)
            rowBinding.btnLike.setColorFilter(
                ContextCompat.getColor(ctx, if (song.isLiked) R.color.spotify_green else R.color.spotify_subdued)
            )
            rowBinding.btnLike.setOnClickListener {
                UserLibraryManager.toggleLike(song, token) {
                    if (_binding != null) renderReleases()
                }
            }

            rowBinding.root.setOnClickListener {
                PlaybackManager.setQueueAndPlay(playableQueue, index)
                Toast.makeText(ctx, "Playing ${release.title}", Toast.LENGTH_SHORT).show()
            }

            rowBinding.btnSongMore.setOnClickListener {
                showReleaseOptions(release)
            }

            container.addView(rowBinding.root)
        }
    }

    private fun showReleaseOptions(release: WhatsNewRelease) {
        val ctx = requireContext()
        val song = release.song
        val actions = arrayOf("Play Now", "Play Next", "Add to Queue", "Go to Artist", "Go to Album", "Start Song Radio")
        com.google.android.material.dialog.MaterialAlertDialogBuilder(ctx, R.style.SpotifyAlertDialogTheme)
            .setTitle("${release.title} • ${release.artist}")
            .setItems(actions) { _, which ->
                when (which) {
                    0 -> PlaybackManager.setQueueAndPlay(listOf(song), 0)
                    1 -> {
                        PlaybackManager.playNextInQueue(song)
                        Toast.makeText(ctx, "\"${song.title}\" will play next", Toast.LENGTH_SHORT).show()
                    }
                    2 -> {
                        PlaybackManager.addToQueue(song)
                        Toast.makeText(ctx, "Added \"${song.title}\" to queue", Toast.LENGTH_SHORT).show()
                    }
                    3 -> {
                        ArtistDetailBottomSheet.newInstance(release.artist)
                            .show(parentFragmentManager, ArtistDetailBottomSheet.TAG)
                    }
                    4 -> {
                        AlbumDetailBottomSheet.newInstance(release.album.ifBlank { release.title }, release.artist, release.artworkUrl, release.releaseDate)
                            .show(parentFragmentManager, AlbumDetailBottomSheet.TAG)
                    }
                    5 -> PlaybackManager.startRadio(song)
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }

    companion object {
        const val TAG = "WhatsNewBottomSheet"
        fun newInstance() = WhatsNewBottomSheet()
    }
}
