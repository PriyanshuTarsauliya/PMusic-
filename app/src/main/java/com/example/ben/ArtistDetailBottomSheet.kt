package com.example.ben

import android.os.Bundle
import android.text.TextUtils
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.cardview.widget.CardView
import androidx.core.content.ContextCompat
import com.example.ben.databinding.DialogArtistDetailBinding
import com.example.ben.databinding.ItemSongRowBinding
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment

class ArtistDetailBottomSheet : BottomSheetDialogFragment() {

    private var _binding: DialogArtistDetailBinding? = null
    private val binding get() = _binding!!
    private var artistName: String = ""
    private var activeProfile: ArtistProfile? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setStyle(STYLE_NORMAL, R.style.SpotifyBottomSheetDialogTheme)
        artistName = arguments?.getString(ARG_ARTIST_NAME).orEmpty().ifBlank { "The Weeknd" }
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
        _binding = DialogArtistDetailBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        binding.btnCloseArtist.setOnClickListener { dismiss() }

        val fallback = SpotifyParityParsers.buildFallbackArtistProfile(
            artistName,
            SpotifySearchEngine.defaultCuratedSongs
        )
        bindProfile(fallback)

        binding.btnFollowArtist.setOnClickListener {
            val targetName = activeProfile?.name ?: artistName
            val nowFollowing = ArtistFollowManager.toggleFollow(requireContext(), targetName)
            updateFollowButton(nowFollowing)
            Toast.makeText(
                requireContext(),
                if (nowFollowing) "Following $targetName" else "Unfollowed $targetName",
                Toast.LENGTH_SHORT
            ).show()
        }

        binding.btnArtistPlayAll.setOnClickListener {
            val tracks = activeProfile?.topTracks.orEmpty()
            if (tracks.isNotEmpty()) {
                PlaybackManager.setQueueAndPlay(tracks, 0)
                Toast.makeText(requireContext(), "Playing ${activeProfile?.name ?: artistName}", Toast.LENGTH_SHORT).show()
            }
        }

        binding.btnArtistRadio.setOnClickListener {
            val seed = activeProfile?.topTracks?.firstOrNull()
                ?: SpotifySearchEngine.defaultCuratedSongs.first()
            Toast.makeText(requireContext(), "Starting ${activeProfile?.name ?: artistName} Radio...", Toast.LENGTH_SHORT).show()
            PlaybackManager.startRadio(seed)
        }

        binding.progressArtistProfile.visibility = View.VISIBLE
        SpotifySearchEngine.fetchArtistProfile(artistName) { profile ->
            if (_binding == null) return@fetchArtistProfile
            binding.progressArtistProfile.visibility = View.GONE
            bindProfile(profile)
        }
    }

    private fun updateFollowButton(isFollowing: Boolean) {
        val ctx = requireContext()
        binding.btnFollowArtist.text = if (isFollowing) "Following" else "Follow"
        if (isFollowing) {
            binding.btnFollowArtist.background = ContextCompat.getDrawable(ctx, R.drawable.bg_spotify_button)
            binding.btnFollowArtist.setTextColor(ContextCompat.getColor(ctx, R.color.black))
        } else {
            binding.btnFollowArtist.background = ContextCompat.getDrawable(ctx, R.drawable.bg_spotify_button_outlined)
            binding.btnFollowArtist.setTextColor(ContextCompat.getColor(ctx, R.color.spotify_white))
        }
    }

    private fun bindProfile(profile: ArtistProfile) {
        activeProfile = profile
        val ctx = requireContext()

        binding.tvArtistName.text = profile.name
        binding.layoutVerifiedBadge.visibility = if (profile.verified) View.VISIBLE else View.GONE
        binding.tvArtistListeners.text = profile.monthlyListeners
        binding.tvArtistBio.text = profile.bio
        ImageLoader.load(profile.artworkUrl, binding.imgArtistAvatar)
        updateFollowButton(ArtistFollowManager.isFollowing(ctx, profile.name))

        renderTopTracks(profile.topTracks)
        renderAlbums(profile.albums + profile.singles + profile.appearsOn)
        renderRelatedArtists(profile.relatedArtists)
    }

    private fun renderTopTracks(tracks: List<Song>) {
        val container = binding.layoutArtistTopTracks
        container.removeAllViews()
        val ctx = requireContext()
        val token = SpotifySessionManager(ctx).getAuthToken()

        tracks.take(10).forEachIndexed { idx, song ->
            song.isLiked = UserLibraryManager.isLiked(song.id)
            val row = ItemSongRowBinding.inflate(layoutInflater, container, false)
            row.tvSongTitle.text = "${idx + 1}. ${song.title}"
            row.tvSongArtist.text = song.album.ifBlank { song.artist }
            row.tvDuration.text = song.durationFormatted
            ImageLoader.load(song.artworkUrl, row.imgSongThumb)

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
                    if (_binding != null) renderTopTracks(tracks)
                }
            }

            row.root.setOnClickListener {
                PlaybackManager.setQueueAndPlay(tracks, idx)
                Toast.makeText(ctx, "Playing ${song.title}", Toast.LENGTH_SHORT).show()
            }

            row.btnSongMore.setOnClickListener {
                val actions = arrayOf("Play Next", "Add to Queue", "Go to Album", "Start Song Radio")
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
                            2 -> AlbumDetailBottomSheet.newInstance(song.album, song.artist, song.artworkUrl)
                                .show(parentFragmentManager, AlbumDetailBottomSheet.TAG)
                            3 -> PlaybackManager.startRadio(song)
                        }
                    }
                    .setNegativeButton("Cancel", null)
                    .show()
            }

            container.addView(row.root)
        }
    }

    private fun renderAlbums(albums: List<ArtistAlbum>) {
        val container = binding.layoutArtistAlbums
        container.removeAllViews()
        val uniqueAlbums = albums.distinctBy { it.title.lowercase() }
        val visible = uniqueAlbums.isNotEmpty()
        binding.tvArtistAlbumsHeader.visibility = if (visible) View.VISIBLE else View.GONE
        binding.scrollArtistAlbums.visibility = if (visible) View.VISIBLE else View.GONE
        if (!visible) return

        val ctx = requireContext()
        val d = resources.displayMetrics.density
        val cardSize = (132 * d).toInt()
        val marginEndPx = (12 * d).toInt()

        uniqueAlbums.forEach { album ->
            val cardCol = LinearLayout(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(cardSize, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    marginEnd = marginEndPx
                }
                orientation = LinearLayout.VERTICAL
                isClickable = true
                isFocusable = true
            }

            val imgCard = CardView(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(cardSize, cardSize)
                radius = 8 * d
                cardElevation = 2 * d
                setCardBackgroundColor(ContextCompat.getColor(ctx, R.color.spotify_card))
            }
            val img = ImageView(ctx).apply {
                layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                scaleType = ImageView.ScaleType.CENTER_CROP
            }
            ImageLoader.load(album.artworkUrl, img)
            imgCard.addView(img)
            cardCol.addView(imgCard)

            val tvTitle = TextView(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    topMargin = (6 * d).toInt()
                }
                text = album.title
                setTextColor(ContextCompat.getColor(ctx, R.color.spotify_white))
                textSize = 13f
                setTypeface(null, android.graphics.Typeface.BOLD)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            }
            val tvMeta = TextView(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
                text = "${album.year} • ${album.type}"
                setTextColor(ContextCompat.getColor(ctx, R.color.spotify_subdued))
                textSize = 11f
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            }
            cardCol.addView(tvTitle)
            cardCol.addView(tvMeta)

            cardCol.setOnClickListener {
                AlbumDetailBottomSheet.newInstance(
                    albumTitle = album.title,
                    artistName = album.artist.ifBlank { activeProfile?.name ?: artistName },
                    artworkUrl = album.artworkUrl,
                    year = album.year,
                    preloadedTracks = album.tracks
                ).show(parentFragmentManager, AlbumDetailBottomSheet.TAG)
            }
            container.addView(cardCol)
        }
    }

    private fun renderRelatedArtists(related: List<RelatedArtist>) {
        val container = binding.layoutRelatedArtists
        container.removeAllViews()
        val visible = related.isNotEmpty()
        binding.tvRelatedArtistsHeader.visibility = if (visible) View.VISIBLE else View.GONE
        binding.scrollRelatedArtists.visibility = if (visible) View.VISIBLE else View.GONE
        if (!visible) return

        val ctx = requireContext()
        val d = resources.displayMetrics.density
        val avatarSize = (92 * d).toInt()
        val colWidth = (104 * d).toInt()
        val marginEndPx = (12 * d).toInt()

        related.forEach { rel ->
            val col = LinearLayout(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(colWidth, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    marginEnd = marginEndPx
                }
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                isClickable = true
                isFocusable = true
            }

            val avatarCard = CardView(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(avatarSize, avatarSize)
                radius = avatarSize / 2f
                cardElevation = 2 * d
                setCardBackgroundColor(ContextCompat.getColor(ctx, R.color.spotify_card))
            }
            val img = ImageView(ctx).apply {
                layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                scaleType = ImageView.ScaleType.CENTER_CROP
            }
            val fallbackArt = rel.artworkUrl
                ?: SpotifySearchEngine.defaultCuratedSongs.find { it.artist.contains(rel.name, true) }?.artworkUrl
            ImageLoader.load(fallbackArt, img)
            avatarCard.addView(img)
            col.addView(avatarCard)

            val tvName = TextView(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                    topMargin = (6 * d).toInt()
                }
                gravity = Gravity.CENTER
                text = rel.name
                setTextColor(ContextCompat.getColor(ctx, R.color.spotify_white))
                textSize = 12f
                setTypeface(null, android.graphics.Typeface.BOLD)
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
            }
            col.addView(tvName)

            col.setOnClickListener {
                val fm = parentFragmentManager
                dismiss()
                newInstance(rel.name).show(fm, TAG)
            }
            container.addView(col)
        }
    }

    override fun onDestroyView() {
        super.onDestroyView()
        _binding = null
    }

    companion object {
        const val TAG = "ArtistDetailBottomSheet"
        private const val ARG_ARTIST_NAME = "arg_artist_name"

        fun newInstance(artistName: String): ArtistDetailBottomSheet {
            return ArtistDetailBottomSheet().apply {
                arguments = Bundle().apply {
                    putString(ARG_ARTIST_NAME, artistName)
                }
            }
        }
    }
}
