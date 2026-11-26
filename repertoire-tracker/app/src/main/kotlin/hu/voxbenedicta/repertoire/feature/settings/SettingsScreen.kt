package hu.voxbenedicta.repertoire.feature.settings

import android.app.Activity
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Backup
import androidx.compose.material.icons.rounded.DeleteForever
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.RestartAlt
import androidx.compose.material.icons.rounded.TableChart
import androidx.compose.material.icons.rounded.Upload
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.repertoire.BuildConfig
import hu.voxbenedicta.repertoire.LocalAppContainer
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.data.backup.AutoBackupInfo
import hu.voxbenedicta.repertoire.domain.backup.BackupFormatException
import hu.voxbenedicta.repertoire.domain.settings.AppLanguage
import hu.voxbenedicta.repertoire.domain.settings.AppSettings
import hu.voxbenedicta.repertoire.domain.settings.MapLayout
import hu.voxbenedicta.repertoire.domain.settings.ThemeMode
import hu.voxbenedicta.repertoire.domain.settings.TileSize
import hu.voxbenedicta.repertoire.domain.xp.XpRules
import hu.voxbenedicta.repertoire.feature.practice.Stepper
import hu.voxbenedicta.repertoire.navigation.Navigator
import hu.voxbenedicta.repertoire.ui.components.DetailTopBar
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.components.RtChip
import hu.voxbenedicta.repertoire.ui.theme.EyebrowStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.formatDateMillis
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch
import java.time.LocalDate

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var confirmImport by remember { mutableStateOf<android.net.Uri?>(null) }
    var confirmRestore by remember { mutableStateOf<AutoBackupInfo?>(null) }
    var confirmReset by remember { mutableStateOf(false) }
    var backupsVersion by remember { mutableIntStateOf(0) }
    val autoBackups = remember(backupsVersion) { container.backups.listAutoBackups().take(5) }
    fun update(t: (AppSettings) -> AppSettings) = container.settings.update(t)
    fun toast(res: Int) {
        android.os.Handler(android.os.Looper.getMainLooper()).post { Toast.makeText(context, context.getString(res), Toast.LENGTH_SHORT).show() }
    }
    val stamp = LocalDate.now().toString()

    val exportJson = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) scope.launch {
            runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportJson(it) } }
                .onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) }
        }
    }
    val importJson = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> confirmImport = uri }
    val exportRepertoireCsv = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch {
            runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportRepertoireCsv(it) } }
                .onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) }
        }
    }
    val exportPracticeCsv = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch {
            runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportPracticeCsv(it) } }
                .onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) }
        }
    }
    val exportProgressCsv = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch {
            runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportProgressCsv(it) } }
                .onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) }
        }
    }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.settings), onBack = { navigator.back() })
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Section(stringResource(R.string.settings_appearance), c.gold) {
                Label(stringResource(R.string.setting_theme))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.theme_dark), settings.themeMode == ThemeMode.DARK, { update { it.copy(themeMode = ThemeMode.DARK) } })
                    RtChip(stringResource(R.string.theme_light), settings.themeMode == ThemeMode.LIGHT, { update { it.copy(themeMode = ThemeMode.LIGHT) } })
                    RtChip(stringResource(R.string.theme_system), settings.themeMode == ThemeMode.SYSTEM, { update { it.copy(themeMode = ThemeMode.SYSTEM) } })
                }
                Label(stringResource(R.string.setting_language))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppLanguage.entries.forEach { lang ->
                        RtChip(
                            when (lang) {
                                AppLanguage.SYSTEM -> stringResource(R.string.language_system)
                                AppLanguage.HUNGARIAN -> "Magyar"
                                AppLanguage.ENGLISH -> "English"
                            },
                            settings.language == lang,
                            {
                                if (settings.language != lang) {
                                    update { it.copy(language = lang) }
                                    (context as? Activity)?.recreate()
                                }
                            },
                        )
                    }
                }
                Label(stringResource(R.string.setting_text_size))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppSettings.TEXT_SCALES.forEach { s ->
                        RtChip("${(s * 100).toInt()}%", settings.textScale == s, { update { it.copy(textScale = s) } })
                    }
                }
                Toggle(stringResource(R.string.setting_animations), stringResource(R.string.setting_animations_sub), settings.animationsEnabled) { v -> update { it.copy(animationsEnabled = v) } }
                Toggle(stringResource(R.string.setting_particles), null, settings.particlesEnabled, enabled = settings.animationsEnabled) { v -> update { it.copy(particlesEnabled = v) } }
                Toggle(stringResource(R.string.setting_haptics), null, settings.hapticsEnabled) { v -> update { it.copy(hapticsEnabled = v) } }
            }

            Section(stringResource(R.string.settings_map), c.teal) {
                Label(stringResource(R.string.setting_layout))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.layout_rows), settings.mapLayout == MapLayout.ROWS, { update { it.copy(mapLayout = MapLayout.ROWS) } })
                    RtChip(stringResource(R.string.layout_snake), settings.mapLayout == MapLayout.SNAKE, { update { it.copy(mapLayout = MapLayout.SNAKE) } })
                }
                Label(stringResource(R.string.setting_tile_size))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.size_small), settings.tileSize == TileSize.SMALL, { update { it.copy(tileSize = TileSize.SMALL) } })
                    RtChip(stringResource(R.string.size_medium), settings.tileSize == TileSize.MEDIUM, { update { it.copy(tileSize = TileSize.MEDIUM) } })
                    RtChip(stringResource(R.string.size_large), settings.tileSize == TileSize.LARGE, { update { it.copy(tileSize = TileSize.LARGE) } })
                }
                Toggle(stringResource(R.string.setting_icons), stringResource(R.string.setting_icons_sub), settings.stateIconsEnabled) { v -> update { it.copy(stateIconsEnabled = v) } }
                Toggle(stringResource(R.string.setting_bridging), stringResource(R.string.setting_bridging_sub), settings.bridgingEnabled) { v -> update { it.copy(bridgingEnabled = v) } }
            }

            Section(stringResource(R.string.settings_practice), c.violet) {
                Toggle(stringResource(R.string.setting_auto_timer), stringResource(R.string.setting_auto_timer_sub), settings.autoStartTimer) { v -> update { it.copy(autoStartTimer = v) } }
                Toggle(stringResource(R.string.setting_left_handed), stringResource(R.string.setting_left_handed_sub), settings.leftHanded) { v -> update { it.copy(leftHanded = v) } }
            }

            Section(stringResource(R.string.settings_xp), c.gold) {
                Text(stringResource(R.string.settings_xp_sub), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                val xp = settings.xpRules
                fun setXp(t: (XpRules) -> XpRules) = update { it.copy(xpRules = t(it.xpRules)) }
                Stepper(stringResource(R.string.xp_learning_started), xp.learningStarted, 0..100) { v -> setXp { it.copy(learningStarted = v) } }
                Stepper(stringResource(R.string.xp_learned), xp.learned, 0..200) { v -> setXp { it.copy(learned = v) } }
                Stepper(stringResource(R.string.xp_stable), xp.stable, 0..200) { v -> setXp { it.copy(stable = v) } }
                Stepper(stringResource(R.string.xp_transition), xp.transitionStable, 0..100) { v -> setXp { it.copy(transitionStable = v) } }
                Stepper(stringResource(R.string.xp_performance), xp.performanceReady, 0..200) { v -> setXp { it.copy(performanceReady = v) } }
                GhostButton(stringResource(R.string.action_reset_defaults), onClick = { setXp { XpRules() } }, icon = Icons.Rounded.RestartAlt, compact = true)
            }

            Section(stringResource(R.string.settings_data), c.teal) {
                Text(stringResource(R.string.settings_data_sub), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.action_export_json), onClick = { exportJson.launch("repertoire-backup-$stamp.json") }, icon = Icons.Rounded.Download, compact = true)
                    GhostButton(stringResource(R.string.action_import_json), onClick = { importJson.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }, icon = Icons.Rounded.Upload, compact = true)
                }
                Label(stringResource(R.string.csv_export))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.csv_repertoire), onClick = { exportRepertoireCsv.launch("repertoire-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                    GhostButton(stringResource(R.string.csv_practice), onClick = { exportPracticeCsv.launch("practice-log-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                    GhostButton(stringResource(R.string.csv_progress), onClick = { exportProgressCsv.launch("progress-log-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                }
                Toggle(stringResource(R.string.setting_auto_backup), stringResource(R.string.setting_auto_backup_sub), settings.autoBackupEnabled) { v -> update { it.copy(autoBackupEnabled = v) } }
                GhostButton(
                    stringResource(R.string.action_backup_now),
                    onClick = {
                        scope.launch {
                            val f = container.backups.autoBackupIfDue(force = true)
                            backupsVersion++
                            toast(if (f != null) R.string.backup_done else R.string.backup_nothing)
                        }
                    },
                    icon = Icons.Rounded.Backup, compact = true,
                )
                GhostButton(
                    stringResource(R.string.action_reset_all), onClick = { confirmReset = true },
                    icon = Icons.Rounded.DeleteForever, color = c.danger, compact = true,
                )
                if (autoBackups.isNotEmpty()) {
                    Label(stringResource(R.string.auto_backups))
                    autoBackups.forEach { b ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(formatDateMillis(b.createdAt) + " · " + java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(java.util.Date(b.createdAt)), style = MaterialTheme.typography.bodySmall, color = c.textPrimary)
                                Text("${b.sizeBytes / 1024} KB · ${b.file.name.substringBefore('-')}", style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                            }
                            TextButton(onClick = { confirmRestore = b }) { Text(stringResource(R.string.action_restore)) }
                        }
                    }
                }
            }

            Section(stringResource(R.string.settings_about), c.violet) {
                Text(stringResource(R.string.about_philosophy), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                Text(stringResource(R.string.level_info_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Text(stringResource(R.string.about_offline), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Text("Repertoire Tracker ${BuildConfig.VERSION_NAME} · Manrope & Cinzel (SIL OFL 1.1)", style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
            }
            Spacer(Modifier.height(24.dp))
        }
    }

    confirmImport?.let { uri ->
        AlertDialog(
            onDismissRequest = { confirmImport = null },
            title = { Text(stringResource(R.string.import_confirm_title)) },
            text = { Text(stringResource(R.string.import_confirm_text)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmImport = null
                    scope.launch {
                        try {
                            context.contentResolver.openInputStream(uri)?.use { container.backups.importJson(it) }
                            container.repertoire.reconcileAchievements()
                            backupsVersion++
                            withContext(Dispatchers.Main.immediate) {
                                toast(R.string.import_done)
                                (context as? Activity)?.recreate()
                            }
                        } catch (e: BackupFormatException) {
                            toast(R.string.import_invalid)
                        } catch (e: Exception) {
                            toast(R.string.import_failed)
                        }
                    }
                }) { Text(stringResource(R.string.action_restore), color = c.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmImport = null }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    if (confirmReset) {
        AlertDialog(
            onDismissRequest = { confirmReset = false },
            title = { Text(stringResource(R.string.reset_confirm_title)) },
            text = { Text(stringResource(R.string.reset_confirm_text)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmReset = false
                    scope.launch {
                        container.finishSession(discard = true)
                        runCatching {
                            container.backups.restore(
                                hu.voxbenedicta.repertoire.domain.backup.BackupFile(exportedAt = container.time.now()),
                                restoreSettings = false,
                            )
                        }.onSuccess { backupsVersion++; toast(R.string.reset_done) }.onFailure { toast(R.string.import_failed) }
                    }
                }) { Text(stringResource(R.string.action_delete), color = c.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmReset = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
    confirmRestore?.let { b ->
        AlertDialog(
            onDismissRequest = { confirmRestore = null },
            title = { Text(stringResource(R.string.import_confirm_title)) },
            text = { Text(stringResource(R.string.restore_auto_text, formatDateMillis(b.createdAt))) },
            confirmButton = {
                TextButton(onClick = {
                    confirmRestore = null
                    scope.launch {
                        runCatching { container.backups.restoreAutoBackup(b.file); container.repertoire.reconcileAchievements() }
                            .onSuccess { backupsVersion++; toast(R.string.import_done) }
                            .onFailure { toast(R.string.import_failed) }
                    }
                }) { Text(stringResource(R.string.action_restore), color = c.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmRestore = null }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

@Composable
private fun Section(title: String, accent: androidx.compose.ui.graphics.Color, content: @Composable () -> Unit) {
    LayeredCard(Modifier.fillMaxWidth(), accent = accent, elevation = 4.dp) {
        Text(title.uppercase(), style = EyebrowStyle, color = accent)
        Spacer(Modifier.height(8.dp))
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { content() }
    }
}

@Composable
private fun Label(text: String) {
    Text(text, style = MaterialTheme.typography.labelMedium, color = Rt.colors.textSecondary)
}

@Composable
private fun Toggle(title: String, subtitle: String?, checked: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    val c = Rt.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, color = if (enabled) c.textPrimary else c.textTertiary)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        }
        Switch(checked, onChange, enabled = enabled, colors = SwitchDefaults.colors(checkedTrackColor = c.gold, checkedThumbColor = c.onAccent))
    }
}
