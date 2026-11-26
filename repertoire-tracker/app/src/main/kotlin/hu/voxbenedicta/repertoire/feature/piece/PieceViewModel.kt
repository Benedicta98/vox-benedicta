package hu.voxbenedicta.repertoire.feature.piece

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.domain.model.BarState
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.domain.model.TransitionState
import hu.voxbenedicta.repertoire.domain.progress.ProgressCommand
import hu.voxbenedicta.repertoire.domain.progress.ProgressEngine
import hu.voxbenedicta.repertoire.domain.stats.Estimate
import hu.voxbenedicta.repertoire.domain.stats.Estimator
import hu.voxbenedicta.repertoire.ui.barmap.RevealRequest
import hu.voxbenedicta.repertoire.ui.barmap.SelectionTarget
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch

data class PieceUi(
    val selection: Set<Int> = emptySet(),
    val target: SelectionTarget = SelectionTarget.BARS,
    val reveal: RevealRequest? = null,
)

data class PieceEstimates(
    val learn: Estimate?,
    val stabilize: Estimate?,
    val practiceSeconds: Long,
)

class PieceViewModel(private val container: AppContainer, val pieceId: Long) : ViewModel() {

    val piece: StateFlow<Piece?> = container.repertoire.piece(pieceId)
        .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    private val _ui = MutableStateFlow(PieceUi())
    val ui: StateFlow<PieceUi> = _ui.asStateFlow()

    val canUndo: StateFlow<Boolean> = container.repertoire.undoState
        .map { list -> list.any { it.pieceId == pieceId } }
        .stateIn(viewModelScope, SharingStarted.Eagerly, false)

    val estimates: StateFlow<PieceEstimates?> = combine(container.overview, piece) { overview, piece ->
        if (piece == null) return@combine null
        val today = overview.todayDate.toEpochDay()
        val own = overview.activity.filter { it.pieceId == pieceId }
        val all = overview.activity
        val learnRate = Estimator.rate(own, today, Estimator.Metric.LEARNED)
        val globalLearn = Estimator.rate(all, today, Estimator.Metric.LEARNED)
        val stableRate = Estimator.rate(own, today, Estimator.Metric.STABLE)
        val globalStable = Estimator.rate(all, today, Estimator.Metric.STABLE)
        PieceEstimates(
            learn = Estimator.estimate(piece.stats.remainingToLearn, learnRate, globalLearn),
            stabilize = Estimator.estimate(piece.stats.remainingToStabilize, stableRate, globalStable),
            practiceSeconds = own.sumOf { it.practiceSeconds },
        )
    }.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    fun setSelection(selection: Set<Int>) = _ui.update { it.copy(selection = selection) }

    fun clearSelection() = setSelection(emptySet())

    fun selectAll() {
        val n = piece.value?.totalBars ?: return
        setSelection((0 until n).toSet())
    }

    fun setTarget(target: SelectionTarget) = _ui.update { it.copy(target = target) }

    /** Moves the selection window forward by [n] bars (or starts at the first unlearned bar). */
    fun step(n: Int) {
        val p = piece.value ?: return
        val total = p.totalBars
        if (total == 0) return
        val sel = _ui.value.selection
        val start = if (sel.isEmpty()) {
            (0 until total).firstOrNull { p.progress.bars[it] < BarState.LEARNED.level } ?: 0
        } else {
            (sel.max() + 1).let { if (it >= total) 0 else it }
        }
        val end = (start + n - 1).coerceAtMost(total - 1)
        _ui.update { it.copy(selection = (start..end).toSet(), reveal = RevealRequest(end)) }
    }

    /** 1-based, inclusive range as typed by the user. */
    fun selectRange(from: Int, to: Int) {
        val total = piece.value?.totalBars ?: return
        val a = (minOf(from, to) - 1).coerceIn(0, total - 1)
        val b = (maxOf(from, to) - 1).coerceIn(0, total - 1)
        _ui.update { it.copy(selection = (a..b).toSet(), reveal = RevealRequest(b)) }
    }

    fun applyBars(state: BarState) = apply(ProgressCommand.SetBars(_ui.value.selection, state))

    fun promote() = apply(ProgressCommand.PromoteBars(_ui.value.selection))

    fun applyTransitions(state: TransitionState) {
        val total = piece.value?.totalBars ?: return
        val transitions = ProgressEngine.transitionsForSelection(_ui.value.selection, total)
        if (transitions.isNotEmpty()) apply(ProgressCommand.SetTransitions(transitions, state))
    }

    private fun apply(command: ProgressCommand) {
        viewModelScope.launch { container.applyProgress(pieceId, command) }
    }

    fun undo() {
        viewModelScope.launch {
            container.repertoire.undoLast(pieceId)
        }
    }

    // ---- Timer -----------------------------------------------------------------------

    fun startTimer() = viewModelScope.launch { container.sessions.start(pieceId) }
    fun pauseTimer() = viewModelScope.launch { container.sessions.pause() }
    fun resumeTimer() = viewModelScope.launch {
        val s = container.sessions.active.value
        if (s != null && s.currentPieceId != pieceId) container.sessions.switchPiece(pieceId)
        container.sessions.resume()
    }
    fun stopTimer() = viewModelScope.launch { container.finishSession() }

    fun autoStart() {
        if (!container.settings.current.autoStartTimer) return
        viewModelScope.launch {
            val s = container.sessions.active.value
            if (s == null) {
                container.sessions.start(pieceId)
            } else if (s.currentPieceId != pieceId) {
                container.sessions.switchPiece(pieceId)
                container.sessions.resume()
            }
            container.repertoire.touch(pieceId)
        }
    }

    // ---- Piece management -------------------------------------------------------------

    fun setCategory(category: PieceCategory) = viewModelScope.launch { container.repertoire.setCategory(pieceId, category) }

    fun setArchived(archived: Boolean) = viewModelScope.launch { container.repertoire.setArchived(pieceId, archived) }

    fun delete(onDone: () -> Unit) = viewModelScope.launch {
        val s = container.sessions.active.value
        if (s != null && s.accumulatedMs.keys.any { it == pieceId }) container.finishSession(discard = s.accumulatedMs.size == 1)
        val cover = container.repertoire.deletePiece(pieceId)
        container.covers.delete(cover)
        withContext(Dispatchers.Main.immediate) { onDone() }
    }
}
