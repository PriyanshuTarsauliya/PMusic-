package com.example.ben

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Toast
import androidx.core.content.ContextCompat
import com.example.ben.databinding.DialogPlaylistDetailBinding
import com.example.ben.databinding.ItemQueueTrackBinding
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment

class PlaylistDetailBottomSheet : BottomSheetDialogFragment() {

    private var _binding: DialogPlaylistDetailBinding? = null
    private val binding get() = _binding!!
    private var playlistId: String = ""

    private val playlistListener: () -> Unit = {
        if (_binding != null) renderPlaylist()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setStyle(STYLE_NORMAL, R.style.SpotifyBottomSheetDialogTheme)
        playlistId = arguments?.getString(ARG_PLAYLIST_ID).orEmpty()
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
        _binding = DialogPlaylistDetailBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        binding.btnClosePlaylistDetail.setOnClickListener { dismiss() }

        binding.btnPlaylistPlayAll.setOnClickListener {
            val pl = PlaylistManager.getPlaylist(playlistId)
            if (pl != null && pl.tracks.isNotEmpty()) {
                PlaybackManager.setQueueAndPlay(pl.tracks.toList(), 0)
                Toast.makeText(requireContext(), "Playing ${pl.title}", Toast.LENGTH_SHORT).show()
            } else {
                Toast.makeText(requireContext(), "Playlist is empty", Toast.LENGTH_SHORT).show()
            }
        }

        binding.btnPlaylistRename.setOnClickListener {
            val pl = PlaylistManager.getPlaylist(playlistId) ?: return@setOnClickListener
            showRenameDialog(pl)
        }

        binding.btnPlaylistRename.setOnLongClickListener {
            val pl = PlaylistManager.getPlaylist(playlistId) ?: return@setOnLongClickListener true
            showExportDialog(pl)
            true
        }

        binding.btnPlaylistDelete.setOnClickListener {
            val pl = PlaylistManager.getPlaylist(playlistId) ?: return@setOnClickListener
            com.google.android.material.dialog.MaterialAlertDialogBuilder(requireContext(), R.style.SpotifyAlertDialogTheme)
                .setTitle("Delete Playlist")
                .setMessage("Delete \"${pl.title}\"? This cannot be undone.")
                .setPositiveButton("Delete") { _, _ ->
                    PlaylistManager.deletePlaylist(pl.id)
                    Toast.makeText(requireContext(), "Deleted ${pl.title}", Toast.LENGTH_SHORT).show()
                    dismiss()
                }
                .setNegativeButton("Cancel", null)
                .show()
        }

        PlaylistManager.addListener(playlistListener)
        renderPlaylist()
    }

    private fun renderPlaylist() {
        val pl = PlaylistManager.getPlaylist(playlistId)
        if (pl == null) {
            dismissAllowingStateLoss()
            return
        }
        val ctx = requireContext()
        binding.tvPlaylistDetailTitle.text = pl.title
        binding.tvPlaylistDetailDescription.text = pl.description.ifBlank { "Created by you" }
        binding.tvPlaylistDetailMeta.text = "${pl.tracks.size} ${if (pl.tracks.size == 1) "song" else "songs"} • ${pl.curator}"
        ImageLoader.load(pl.artworkUrl, binding.imgPlaylistCover)

        val container = binding.layoutPlaylistTracks
        container.removeAllViews()
        binding.tvPlaylistEmpty.visibility = if (pl.tracks.isEmpty()) View.VISIBLE else View.GONE

        pl.tracks.forEachIndexed { idx, song ->
            val row = ItemQueueTrackBinding.inflate(layoutInflater, container, false)
            val isCurrent = PlaybackManager.currentSong?.id == song.id
            row.tvQueuePos.text = if (isCurrent) "▶" else "${idx + 1}"
            row.tvQueuePos.setTextColor(
                ContextCompat.getColor(ctx, if (isCurrent) R.color.spotify_green else R.color.spotify_subdued)
            )
            row.tvQueueTrackTitle.text = song.title
            row.tvQueueTrackTitle.setTextColor(
                ContextCompat.getColor(ctx, if (isCurrent) R.color.spotify_green else R.color.spotify_white)
            )
            row.tvQueueTrackArtist.text = "${song.artist} • ${song.durationFormatted}"
            ImageLoader.load(song.artworkUrl, row.imgQueueThumb)

            row.btnHistoryAddQueue.visibility = View.GONE
            row.btnQueueMoveUp.visibility = View.VISIBLE
            row.btnQueueMoveDown.visibility = View.VISIBLE
            row.btnQueueRemove.visibility = View.VISIBLE

            row.btnQueueMoveUp.isEnabled = idx > 0
            row.btnQueueMoveUp.alpha = if (idx > 0) 1.0f else 0.3f
            row.btnQueueMoveDown.isEnabled = idx < pl.tracks.lastIndex
            row.btnQueueMoveDown.alpha = if (idx < pl.tracks.lastIndex) 1.0f else 0.3f

            row.btnQueueMoveUp.setOnClickListener {
                PlaylistManager.reorderTrack(pl.id, idx, idx - 1)
            }
            row.btnQueueMoveDown.setOnClickListener {
                PlaylistManager.reorderTrack(pl.id, idx, idx + 1)
            }
            row.btnQueueRemove.setOnClickListener {
                PlaylistManager.removeSongFromPlaylist(pl.id, song.id)
                Toast.makeText(ctx, "Removed \"${song.title}\"", Toast.LENGTH_SHORT).show()
            }
            row.root.setOnClickListener {
                PlaybackManager.setQueueAndPlay(pl.tracks.toList(), idx)
                Toast.makeText(ctx, "Playing ${song.title}", Toast.LENGTH_SHORT).show()
            }
            row.root.setOnLongClickListener {
                val actions = arrayOf("Play Next", "Start Song Radio", "Go to Artist", "Go to Album", "Remove from Playlist")
                com.google.android.material.dialog.MaterialAlertDialogBuilder(ctx, R.style.SpotifyAlertDialogTheme)
                    .setTitle(song.title)
                    .setItems(actions) { _, which ->
                        when (which) {
                            0 -> PlaybackManager.playNextInQueue(song)
                            1 -> PlaybackManager.startRadio(song)
                            2 -> ArtistDetailBottomSheet.newInstance(song.artist)
                                .show(parentFragmentManager, ArtistDetailBottomSheet.TAG)
                            3 -> AlbumDetailBottomSheet.newInstance(song.album, song.artist, song.artworkUrl)
                                .show(parentFragmentManager, AlbumDetailBottomSheet.TAG)
                            4 -> PlaylistManager.removeSongFromPlaylist(pl.id, song.id)
                        }
                    }
                    .setNegativeButton("Cancel", null)
                    .show()
                true
            }
            container.addView(row.root)
        }
    }

    private fun showRenameDialog(pl: Playlist) {
        val ctx = requireContext()
        val layout = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 24, 48, 12)
        }
        val etTitle = EditText(ctx).apply {
            hint = "Playlist name"
            setHintTextColor(ContextCompat.getColor(ctx, R.color.spotify_subdued))
            setTextColor(ContextCompat.getColor(ctx, R.color.spotify_white))
            background = ContextCompat.getDrawable(ctx, R.drawable.bg_edittext)
            setPadding(24, 20, 24, 20)
            setText(pl.title)
            setSelection(pl.title.length)
        }
        val etDesc = EditText(ctx).apply {
            hint = "Description (optional)"
            setHintTextColor(ContextCompat.getColor(ctx, R.color.spotify_subdued))
            setTextColor(ContextCompat.getColor(ctx, R.color.spotify_white))
            background = ContextCompat.getDrawable(ctx, R.drawable.bg_edittext)
            setPadding(24, 20, 24, 20)
            setText(pl.description)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = 20
            }
        }
        layout.addView(etTitle)
        layout.addView(etDesc)

        com.google.android.material.dialog.MaterialAlertDialogBuilder(ctx, R.style.SpotifyAlertDialogTheme)
            .setTitle("Edit Playlist Details")
            .setView(layout)
            .setPositiveButton("Save") { _, _ ->
                val newTitle = etTitle.text.toString().trim()
                val newDesc = etDesc.text.toString().trim()
                if (newTitle.isBlank()) {
                    Toast.makeText(ctx, "Playlist name cannot be blank", Toast.LENGTH_SHORT).show()
                } else {
                    val ok = PlaylistManager.renamePlaylist(pl.id, newTitle, newDesc)
                    if (ok) {
                        Toast.makeText(ctx, "Updated \"$newTitle\"", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun showExportDialog(pl: Playlist) {
        val ctx = requireContext()
        val formats = arrayOf("Export as M3U", "Export as JSON")
        com.google.android.material.dialog.MaterialAlertDialogBuilder(ctx, R.style.SpotifyAlertDialogTheme)
            .setTitle("Export \"${pl.title}\"")
            .setItems(formats) { _, which ->
                val content = if (which == 0) PlaylistManager.exportPlaylistAsM3u(pl) else PlaylistManager.exportPlaylistAsJson(pl)
                val sendIntent = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(android.content.Intent.EXTRA_SUBJECT, pl.title)
                    putExtra(android.content.Intent.EXTRA_TEXT, content)
                }
                startActivity(android.content.Intent.createChooser(sendIntent, "Export ${pl.title}"))
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    override fun onDestroyView() {
        super.onDestroyView()
        PlaylistManager.removeListener(playlistListener)
        _binding = null
    }

    companion object {
        const val TAG = "PlaylistDetailBottomSheet"
        private const val ARG_PLAYLIST_ID = "arg_playlist_id"

        fun newInstance(playlistId: String): PlaylistDetailBottomSheet {
            return PlaylistDetailBottomSheet().apply {
                arguments = Bundle().apply {
                    putString(ARG_PLAYLIST_ID, playlistId)
                }
            }
        }
    }
}
