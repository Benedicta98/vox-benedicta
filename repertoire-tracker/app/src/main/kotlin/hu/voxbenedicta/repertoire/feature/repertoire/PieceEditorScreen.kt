package hu.voxbenedicta.repertoire.feature.repertoire

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import hu.voxbenedicta.repertoire.feature.engage.labelRes
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import hu.voxbenedicta.repertoire.AppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.data.repo.PieceDraft
import hu.voxbenedicta.repertoire.domain.model.Piece
import hu.voxbenedicta.repertoire.domain.model.PieceCategory
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.components.rememberCoverBitmap
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.ui.theme.color
import hu.voxbenedicta.repertoire.ui.theme.icon
import hu.voxbenedicta.repertoire.ui.theme.labelRes
import hu.voxbenedicta.repertoire.util.formatDate
import hu.voxbenedicta.repertoire.util.rtViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

data class EditorForm(
    val loaded: Boolean = false,
    val composer: String = "",
    val title: String = "",
    val movement: String = "",
    val totalBars: String = "",
    val targetTempo: String = "",
    val difficulty: Int? = null,
    val coverPath: String? = null,
    val notes: String = "",
    val category: PieceCategory = PieceCategory.ACTIVE,
    val startEpochDay: Long = LocalDate.now().toEpochDay(),
    val originalBars: Int? = null,
    val learnedBeyond: Int = 0,
    val favorite: Boolean = false,
    /** Null = not chosen; the composer-based suggestion is shown and used. */
    val era: hu.voxbenedicta.repertoire.domain.engage.Era? = null,
) {
    val barsValue: Int? get() = totalBars.toIntOrNull()
    val barsValid: Boolean get() = barsValue != null && barsValue!! in 1..Piece.MAX_BARS
    val valid: Boolean get() = composer.isNotBlank() && title.isNotBlank() && barsValid
}

class PieceEditorViewModel(private val container: AppContainer, private val pieceId: Long?) : ViewModel() {
    private val _form = MutableStateFlow(EditorForm(loaded = pieceId == null, startEpochDay = container.time.today().toEpochDay()))
    val form: StateFlow<EditorForm> = _form.asStateFlow()
    private var original: Piece? = null
    private val newCovers = mutableListOf<String>()

    val composers: List<String> get() = container.overview.value.pieces.map { it.composer }.distinct().sorted()

    init {
        if (pieceId != null) {
            viewModelScope.launch {
                val p = container.repertoire.getPiece(pieceId) ?: return@launch
                original = p
                _form.value = EditorForm(
                    loaded = true, composer = p.composer, title = p.title, movement = p.movement,
                    totalBars = p.totalBars.toString(), targetTempo = p.targetTempo?.toString() ?: "",
                    difficulty = p.difficulty, coverPath = p.coverPath, notes = p.notes, category = p.category,
                    startEpochDay = p.startEpochDay, originalBars = p.totalBars,
                    favorite = p.favorite, era = p.era,
                )
            }
        }
    }

    fun update(transform: (EditorForm) -> EditorForm) {
        _form.update { f ->
            val next = transform(f)
            val o = original
            val bars = next.barsValue
            val lost = if (o != null && bars != null && bars < o.totalBars) {
                (bars until o.totalBars).count { o.progress.bars[it] > 0 }
            } else {
                0
            }
            next.copy(learnedBeyond = lost)
        }
    }

    fun pickCover(uri: android.net.Uri, context: android.content.Context) {
        viewModelScope.launch {
            val path = container.covers.importFromUri(context, uri) ?: return@launch
            newCovers += path
            update { it.copy(coverPath = path) }
        }
    }

    fun save(onSaved: (Long, Boolean) -> Unit) {
        val f = _form.value
        if (!f.valid) return
        viewModelScope.launch {
            val id = container.repertoire.savePiece(
                PieceDraft(
                    id = pieceId, composer = f.composer, title = f.title, movement = f.movement,
                    totalBars = f.barsValue!!, targetTempo = f.targetTempo.toIntOrNull()?.takeIf { it in 1..400 },
                    difficulty = f.difficulty, coverPath = f.coverPath, notes = f.notes.trim(),
                    category = f.category, startEpochDay = f.startEpochDay,
                    favorite = f.favorite, era = f.era ?: hu.voxbenedicta.repertoire.domain.engage.Era.suggestFor(f.composer),
                ),
            )
            // Clean up replaced / abandoned cover files.
            val old = original?.coverPath
            if (old != null && old != f.coverPath) container.covers.delete(old)
            newCovers.filter { it != f.coverPath }.forEach { container.covers.delete(it) }
            newCovers.clear()
            withContext(Dispatchers.Main.immediate) { onSaved(id, pieceId == null) }
        }
    }

    override fun onCleared() {
        // Covers picked but never saved
        newCovers.forEach { container.covers.delete(it) }
    }
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun PieceEditorScreen(pieceId: Long?, navigator: Navigator) {
    val vm = rtViewModel(key = "editor-${pieceId ?: "new"}") { PieceEditorViewModel(it, pieceId) }
    val f by vm.form.collectAsStateWithLifecycle()
    val c = Rt.colors
    val context = LocalContext.current
    var showDate by remember { mutableStateOf(false) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) vm.pickCover(uri, context)
    }
    val fieldColors = OutlinedTextFieldDefaults.colors(focusedBorderColor = c.gold, unfocusedBorderColor = c.outlineStrong, focusedLabelColor = c.gold)

    Column(Modifier.fillMaxSize().imePadding()) {
        DetailTopBar(
            title = stringResource(if (pieceId == null) R.string.editor_new_title else R.string.editor_edit_title),
            onBack = { navigator.back() },
        )
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            if (!f.loaded) return@Column
            LayeredCard(Modifier.fillMaxWidth(), accent = c.gold) {
                hu.voxbenedicta.repertoire.ui.charts.EngravedHeading(stringResource(R.string.editor_section_piece), divider = true, style = MaterialTheme.typography.titleMedium.copy(fontFamily = hu.voxbenedicta.repertoire.ui.theme.Cinzel))
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    f.composer, { v -> vm.update { it.copy(composer = v) } },
                    label = { Text(stringResource(R.string.field_composer) + " *") }, singleLine = true, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Next),
                    modifier = Modifier.fillMaxWidth(),
                )
                val suggestions = remember(f.composer) {
                    vm.composers.filter { it.contains(f.composer, true) && !it.equals(f.composer, true) }.take(4)
                }
                if (suggestions.isNotEmpty()) {
                    Spacer(Modifier.height(6.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        suggestions.forEach { s -> RtChip(s, false, { vm.update { it.copy(composer = s) } }) }
                    }
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    f.title, { v -> vm.update { it.copy(title = v) } },
                    label = { Text(stringResource(R.string.field_title) + " *") }, singleLine = true, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Next),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    f.movement, { v -> vm.update { it.copy(movement = v) } },
                    label = { Text(stringResource(R.string.field_movement)) }, singleLine = true, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Next),
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        f.totalBars, { v -> vm.update { it.copy(totalBars = v.filter(Char::isDigit).take(4)) } },
                        label = { Text(stringResource(R.string.field_total_bars) + " *") }, singleLine = true, colors = fieldColors,
                        isError = f.totalBars.isNotEmpty() && !f.barsValid,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Next),
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        f.targetTempo, { v -> vm.update { it.copy(targetTempo = v.filter(Char::isDigit).take(3)) } },
                        label = { Text(stringResource(R.string.field_tempo)) }, singleLine = true, colors = fieldColors,
                        suffix = { Text("BPM") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Next),
                        modifier = Modifier.weight(1f),
                    )
                }
                if (f.learnedBeyond > 0) {
                    Spacer(Modifier.height(6.dp))
                    Text(pluralStringResource(R.plurals.editor_shrink_warning, f.learnedBeyond, f.learnedBeyond), style = MaterialTheme.typography.bodySmall, color = c.danger)
                }
                Spacer(Modifier.height(12.dp))
                Text(stringResource(R.string.field_difficulty), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val gemLabels = (1..5).map { stringResource(R.string.difficulty_n, it) }
                    hu.voxbenedicta.repertoire.ui.charts.GemRating(
                        f.difficulty, gemSize = 15.dp, color = c.violet, describe = { n -> gemLabels[n - 1] },
                        onSelect = { n -> vm.update { it.copy(difficulty = if (it.difficulty == n) null else n) } },
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        if (f.difficulty == null) stringResource(R.string.optional) else "${f.difficulty}/5",
                        style = MaterialTheme.typography.labelMedium, color = c.textTertiary,
                    )
                }
            }

            LayeredCard(Modifier.fillMaxWidth(), accent = c.teal) {
                hu.voxbenedicta.repertoire.ui.charts.EngravedHeading(stringResource(R.string.field_category), divider = true, style = MaterialTheme.typography.titleMedium.copy(fontFamily = hu.voxbenedicta.repertoire.ui.theme.Cinzel))
                Spacer(Modifier.height(10.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    PieceCategory.entries.forEach { cat ->
                        RtChip(stringResource(cat.labelRes), f.category == cat, { vm.update { it.copy(category = cat) } }, color = cat.color(), icon = cat.icon)
                    }
                }
                Spacer(Modifier.height(14.dp))
                Text(stringResource(R.string.field_era), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                Spacer(Modifier.height(6.dp))
                val suggested = hu.voxbenedicta.repertoire.domain.engage.Era.suggestFor(f.composer)
                val shownEra = f.era ?: suggested
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    hu.voxbenedicta.repertoire.domain.engage.Era.entries.forEach { e ->
                        RtChip(stringResource(e.labelRes), shownEra == e, { vm.update { it.copy(era = e) } }, color = c.violet)
                    }
                }
                if (f.era == null && suggested != null) {
                    Text(stringResource(R.string.era_suggested), style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                }
                Spacer(Modifier.height(14.dp))
                RtChip(
                    stringResource(if (f.favorite) R.string.favorite_on else R.string.favorite_add), f.favorite,
                    { vm.update { it.copy(favorite = !it.favorite) } }, color = c.statePerformance,
                    icon = if (f.favorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                )
                Spacer(Modifier.height(14.dp))
                Text(stringResource(R.string.field_start_date), style = MaterialTheme.typography.labelMedium, color = c.textSecondary)
                Spacer(Modifier.height(6.dp))
                GhostButton(formatDate(f.startEpochDay), onClick = { showDate = true }, icon = Icons.Rounded.CalendarMonth)
            }

            LayeredCard(Modifier.fillMaxWidth(), accent = c.violet) {
                hu.voxbenedicta.repertoire.ui.charts.EngravedHeading(stringResource(R.string.field_cover), divider = true, style = MaterialTheme.typography.titleMedium.copy(fontFamily = hu.voxbenedicta.repertoire.ui.theme.Cinzel))
                Spacer(Modifier.height(10.dp))
                val bmp = rememberCoverBitmap(f.coverPath)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        Modifier
                            .size(84.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(c.surfaceHighest)
                            .border(1.dp, c.outlineStrong, RoundedCornerShape(16.dp))
                            .clickable { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                        contentAlignment = Alignment.Center,
                    ) {
                        if (bmp != null) {
                            Image(bmp, null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxSize())
                        } else {
                            Icon(Icons.Rounded.AddPhotoAlternate, null, tint = c.textTertiary, modifier = Modifier.size(32.dp))
                        }
                    }
                    Spacer(Modifier.width(14.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        GhostButton(
                            stringResource(if (f.coverPath == null) R.string.action_choose_image else R.string.action_change_image),
                            onClick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                            compact = true,
                        )
                        if (f.coverPath != null) {
                            GhostButton(stringResource(R.string.action_remove), onClick = { vm.update { it.copy(coverPath = null) } }, icon = Icons.Rounded.Delete, compact = true)
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    f.notes, { v -> vm.update { it.copy(notes = v) } },
                    label = { Text(stringResource(R.string.field_notes)) }, minLines = 3, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            Spacer(Modifier.height(8.dp))
        }
        Row(
            Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(16.dp),
        ) {
            GlowButton(
                stringResource(R.string.action_save), icon = Icons.Rounded.Check, enabled = f.valid,
                onClick = {
                    vm.save { id, isNew ->
                        navigator.back()
                        if (isNew) navigator.openPiece(id)
                    }
                },
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }

    if (showDate) {
        val state = rememberDatePickerState(
            initialSelectedDateMillis = LocalDate.ofEpochDay(f.startEpochDay).atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli(),
        )
        DatePickerDialog(
            onDismissRequest = { showDate = false },
            confirmButton = {
                TextButton(onClick = {
                    state.selectedDateMillis?.let { ms ->
                        val day = Instant.ofEpochMilli(ms).atZone(ZoneOffset.UTC).toLocalDate().toEpochDay()
                        vm.update { it.copy(startEpochDay = day) }
                    }
                    showDate = false
                }) { Text(stringResource(R.string.ok)) }
            },
            dismissButton = { TextButton(onClick = { showDate = false }) { Text(stringResource(R.string.cancel)) } },
        ) { DatePicker(state) }
    }
    LaunchedEffect(Unit) { }
}
