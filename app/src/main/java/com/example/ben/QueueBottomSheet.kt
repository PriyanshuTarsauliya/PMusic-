package com.example.ben

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.example.ben.databinding.DialogQueueBinding
import com.example.ben.databinding.ItemQueueTrackBinding
import com.google.android.material.bottomsheet.BottomSheetBehavior
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.google.android.material.bottomsheet.BottomSheetDialogFragment

class QueueBottomSheet : BottomSheetDialogFragment(), PlaybackManager.PlaybackListener {

    private var _binding: DialogQueueBinding? = null
    private val binding get() = _binding!!
    private var showingHistory = false
    private lateinit var adapter: QueueTrackAdapter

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
        _binding = DialogQueueBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        binding.btnCloseQueue.setOnClickListener { dismiss() }

        binding.tabQueue.setOnClickListener {
            showingHistory = false
            updateTabStyle()
            refreshList()
        }

        binding.tabRecentlyPlayed.setOnClickListener {
            showingHistory = true
            updateTabStyle()
            refreshList()
        }

        binding.btnClearQueue.setOnClickListener {
            PlaybackManager.clearQueue()
            Toast.makeText(requireContext(), "Queue cleared", Toast.LENGTH_SHORT).show()
            refreshList()
        }

        adapter = QueueTrackAdapter()
        binding.rvQueueItems.layoutManager = LinearLayoutManager(requireContext())
        binding.rvQueueItems.adapter = adapter

        updateTabStyle()
        updateNowPlayingBanner()
        refreshList()
        PlaybackManager.addListener(this)
    }

    private fun updateTabStyle() {
        val ctx = requireContext()
        if (showingHistory) {
            binding.tabRecentlyPlayed.background = ContextCompat.getDrawable(ctx, R.drawable.bg_spotify_button)
            binding.tabRecentlyPlayed.setTextColor(ContextCompat.getColor(ctx, R.color.black))
            binding.tabQueue.background = ContextCompat.getDrawable(ctx, R.drawable.bg_spotify_button_outlined)
            binding.tabQueue.setTextColor(ContextCompat.getColor(ctx, R.color.spotify_white))
            binding.btnClearQueue.visibility = View.GONE
        } else {
            binding.tabQueue.background = ContextCompat.getDrawable(ctx, R.drawable.bg_spotify_button)
            binding.tabQueue.setTextColor(ContextCompat.getColor(ctx, R.color.black))
            binding.tabRecentlyPlayed.background = ContextCompat.getDrawable(ctx, R.drawable.bg_spotify_button_outlined)
            binding.tabRecentlyPlayed.setTextColor(ContextCompat.getColor(ctx, R.color.spotify_white))
            binding.btnClearQueue.visibility = View.VISIBLE
        }
    }

    private fun updateNowPlayingBanner() {
        if (_binding == null) return
        val current = PlaybackManager.currentSong
        if (current != null) {
            binding.layoutQueueNowPlaying.visibility = View.VISIBLE
            binding.tvQueueNowTitle.text = current.title
            binding.tvQueueNowArtist.text = current.artist
            ImageLoader.load(current.artworkUrl, binding.imgQueueNowPlaying)
        } else {
            binding.layoutQueueNowPlaying.visibility = View.GONE
        }
    }

    private fun refreshList() {
        if (_binding == null) return
        val items = if (showingHistory) {
            RecentlyPlayedManager.getHistoryOrFallback(requireContext())
        } else {
            PlaybackManager.queue.toList()
        }
        binding.tvQueueSectionSubtitle.text = if (showingHistory) {
            "Recently Played (${items.size})"
        } else {
            "Play Queue (${items.size} tracks)"
        }
        binding.tvQueueEmpty.visibility = if (items.isEmpty()) View.VISIBLE else View.GONE
        binding.tvQueueEmpty.text = if (showingHistory) "No recently played tracks yet" else "Playback queue is empty"
        adapter.submit(items, showingHistory, PlaybackManager.getCurrentQueueIndex())
    }

    override fun onSongChanged(song: Song) {
        updateNowPlayingBanner()
        refreshList()
    }

    override fun onPlaybackStateChanged(isPlaying: Boolean) {}
    override fun onProgressUpdate(currentPositionMs: Int, totalDurationMs: Int) {}
    override fun onQueueChanged() {
        refreshList()
    }

    override fun onDestroyView() {
        super.onDestroyView()
        PlaybackManager.removeListener(this)
        _binding = null
    }

    private inner class QueueTrackAdapter : RecyclerView.Adapter<QueueTrackAdapter.QueueVH>() {
        private var items: List<Song> = emptyList()
        private var isHistoryMode: Boolean = false
        private var activeIndex: Int = -1

        fun submit(list: List<Song>, historyMode: Boolean, currentIdx: Int) {
            items = list
            isHistoryMode = historyMode
            activeIndex = currentIdx
            @Suppress("NotifyDataSetChanged")
            notifyDataSetChanged()
        }

        inner class QueueVH(val row: ItemQueueTrackBinding) : RecyclerView.ViewHolder(row.root)

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): QueueVH {
            val row = ItemQueueTrackBinding.inflate(LayoutInflater.from(parent.context), parent, false)
            return QueueVH(row)
        }

        override fun getItemCount(): Int = items.size

        override fun onBindViewHolder(holder: QueueVH, position: Int) {
            val song = items[position]
            val ctx = holder.itemView.context
            val row = holder.row
            val isActive = !isHistoryMode && (position == activeIndex || PlaybackManager.currentSong?.id == song.id)

            row.tvQueuePos.text = if (isActive) "▶" else "${position + 1}"
            row.tvQueuePos.setTextColor(
                ContextCompat.getColor(ctx, if (isActive) R.color.spotify_green else R.color.spotify_subdued)
            )
            row.tvQueueTrackTitle.text = song.title
            row.tvQueueTrackTitle.setTextColor(
                ContextCompat.getColor(ctx, if (isActive) R.color.spotify_green else R.color.spotify_white)
            )
            row.tvQueueTrackArtist.text = "${song.artist} • ${song.durationFormatted}"
            ImageLoader.load(song.artworkUrl, row.imgQueueThumb)

            if (isHistoryMode) {
                row.btnQueueMoveUp.visibility = View.GONE
                row.btnQueueMoveDown.visibility = View.GONE
                row.btnQueueRemove.visibility = View.GONE
                row.btnHistoryAddQueue.visibility = View.VISIBLE

                row.btnHistoryAddQueue.setOnClickListener {
                    PlaybackManager.addToQueue(song)
                    Toast.makeText(ctx, "Added \"${song.title}\" to queue", Toast.LENGTH_SHORT).show()
                }
                row.root.setOnClickListener {
                    PlaybackManager.setQueueAndPlay(items, position)
                    Toast.makeText(ctx, "Playing ${song.title}", Toast.LENGTH_SHORT).show()
                }
            } else {
                row.btnQueueMoveUp.visibility = View.VISIBLE
                row.btnQueueMoveDown.visibility = View.VISIBLE
                row.btnQueueRemove.visibility = View.VISIBLE
                row.btnHistoryAddQueue.visibility = View.GONE

                row.btnQueueMoveUp.isEnabled = position > 0
                row.btnQueueMoveUp.alpha = if (position > 0) 1.0f else 0.3f
                row.btnQueueMoveDown.isEnabled = position < items.lastIndex
                row.btnQueueMoveDown.alpha = if (position < items.lastIndex) 1.0f else 0.3f

                row.btnQueueMoveUp.setOnClickListener {
                    if (PlaybackManager.moveQueueItemUp(position)) {
                        refreshList()
                    }
                }
                row.btnQueueMoveDown.setOnClickListener {
                    if (PlaybackManager.moveQueueItemDown(position)) {
                        refreshList()
                    }
                }
                row.btnQueueRemove.setOnClickListener {
                    val removed = PlaybackManager.removeFromQueue(position)
                    if (removed != null) {
                        Toast.makeText(ctx, "Removed \"${removed.title}\"", Toast.LENGTH_SHORT).show()
                        refreshList()
                    }
                }
                row.root.setOnClickListener {
                    PlaybackManager.playQueueIndex(position)
                    Toast.makeText(ctx, "Playing ${song.title}", Toast.LENGTH_SHORT).show()
                    refreshList()
                }
            }
        }
    }

    companion object {
        const val TAG = "QueueBottomSheet"
        fun newInstance() = QueueBottomSheet()
    }
}
