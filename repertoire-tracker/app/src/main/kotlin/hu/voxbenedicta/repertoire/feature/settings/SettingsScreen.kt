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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Palette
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
import androidx.compose.ui.platform.testTag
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
import hu.voxbenedicta.repertoire.domain.settings.FlowTimerMode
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
    // 6.0: everything, with every score and recording, in one file.
    val exportArchive = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/zip")) { uri ->
        if (uri != null) container.appScope.launch {
            runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportArchive(it) } }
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
    var confirmResetLearning by remember { mutableStateOf(false) }
    fun reschedule() = container.appScope.launch { hu.voxbenedicta.repertoire.notify.Invitations.reschedule(context, container) }
    val notifPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        update { it.copy(notifications = it.notifications.copy(enabled = granted)) }
        reschedule()
    }
    val exportJournalCsv = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch {
            runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportJournalCsv(it) } }
                .onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) }
        }
    }
    val exportProgressCsv = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch {
            runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportProgressCsv(it) } }
                .onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) }
        }
    }

    val scroll = rememberScrollState()
    hu.voxbenedicta.repertoire.ui.cosmos.TrackParallax(scroll)
    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.settings), onBack = { navigator.back() })
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(scroll)
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Section(stringResource(R.string.settings_visual), c.gold, Modifier.testTag("section_visual")) {
                VisualExperienceContent(settings, ::update, onWorlds = { navigator.worlds() })
            }

            Section(stringResource(R.string.settings_sound), c.violet, Modifier.testTag("section_sound")) {
                SoundContent(settings, ::update)
            }

            Section(stringResource(R.string.settings_performance), c.teal, Modifier.testTag("section_performance")) {
                PerformanceContent(settings, ::update)
            }

            Section(stringResource(R.string.settings_appearance), c.gold) {
                GhostButton(stringResource(R.string.setting_frames_themes), onClick = { navigator.collection() }, icon = Icons.Rounded.Palette, compact = true)
                SettingLabel(stringResource(R.string.setting_theme))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.theme_dark), settings.themeMode == ThemeMode.DARK, { update { it.copy(themeMode = ThemeMode.DARK) } })
                    RtChip(stringResource(R.string.theme_light), settings.themeMode == ThemeMode.LIGHT, { update { it.copy(themeMode = ThemeMode.LIGHT) } })
                    RtChip(stringResource(R.string.theme_system), settings.themeMode == ThemeMode.SYSTEM, { update { it.copy(themeMode = ThemeMode.SYSTEM) } })
                }
                SettingLabel(stringResource(R.string.setting_language))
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
                SettingLabel(stringResource(R.string.setting_text_size))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppSettings.TEXT_SCALES.forEach { s ->
                        RtChip("${(s * 100).toInt()}%", settings.textScale == s, { update { it.copy(textScale = s) } })
                    }
                }
            }

            Section(stringResource(R.string.settings_map), c.teal) {
                SettingLabel(stringResource(R.string.setting_layout))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.layout_rows), settings.mapLayout == MapLayout.ROWS, { update { it.copy(mapLayout = MapLayout.ROWS) } })
                    RtChip(stringResource(R.string.layout_snake), settings.mapLayout == MapLayout.SNAKE, { update { it.copy(mapLayout = MapLayout.SNAKE) } })
                }
                SettingLabel(stringResource(R.string.setting_tile_size))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.size_small), settings.tileSize == TileSize.SMALL, { update { it.copy(tileSize = TileSize.SMALL) } })
                    RtChip(stringResource(R.string.size_medium), settings.tileSize == TileSize.MEDIUM, { update { it.copy(tileSize = TileSize.MEDIUM) } })
                    RtChip(stringResource(R.string.size_large), settings.tileSize == TileSize.LARGE, { update { it.copy(tileSize = TileSize.LARGE) } })
                }
                SettingToggle(stringResource(R.string.setting_icons), stringResource(R.string.setting_icons_sub), settings.stateIconsEnabled) { v -> update { it.copy(stateIconsEnabled = v) } }
                SettingToggle(stringResource(R.string.setting_bridging), stringResource(R.string.setting_bridging_sub), settings.bridgingEnabled) { v -> update { it.copy(bridgingEnabled = v) } }
            }

            Section(stringResource(R.string.goals_title), c.gold, Modifier.testTag("section_goals")) {
                Text(stringResource(R.string.goals_daily), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.goals_off), settings.dailyGoalMinutes == null, { update { it.copy(dailyGoalMinutes = null) } })
                    listOf(10, 15, 20, 30, 45, 60).forEach { m ->
                        RtChip(stringResource(R.string.goals_minutes_option, m), settings.dailyGoalMinutes == m, { update { it.copy(dailyGoalMinutes = m) } })
                    }
                }
                Text(stringResource(R.string.goals_weekly), style = MaterialTheme.typography.titleSmall, color = c.textPrimary)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.goals_off), settings.weeklyGoalDays == null, { update { it.copy(weeklyGoalDays = null) } })
                    (2..7).forEach { d ->
                        RtChip(stringResource(R.string.goals_days_option, d), settings.weeklyGoalDays == d, { update { it.copy(weeklyGoalDays = d) } })
                    }
                }
                Text(stringResource(R.string.goals_note), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }

            Section(stringResource(R.string.settings_practice), c.violet) {
                SettingToggle(stringResource(R.string.setting_auto_timer), stringResource(R.string.setting_auto_timer_sub), settings.autoStartTimer) { v -> update { it.copy(autoStartTimer = v) } }
                SettingToggle(stringResource(R.string.setting_left_handed), stringResource(R.string.setting_left_handed_sub), settings.leftHanded) { v -> update { it.copy(leftHanded = v) } }
            }

            Section(stringResource(R.string.music_discovery_title), c.teal, Modifier.testTag("section_discovery")) {
                MusicDiscoveryContent(settings, ::update, onOpen = { navigator.musicDiscovery() })
            }

            Section(stringResource(R.string.settings_engine), c.teal) {
                Text(stringResource(R.string.settings_engine_sub), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                SettingToggle(stringResource(R.string.setting_personalized), stringResource(R.string.setting_personalized_sub), settings.personalizedRecs) { v -> update { it.copy(personalizedRecs = v) } }
                SettingToggle(stringResource(R.string.setting_reasons), stringResource(R.string.setting_reasons_sub), settings.showRecReasons) { v -> update { it.copy(showRecReasons = v) } }
                GhostButton(stringResource(R.string.action_reset_learning), onClick = { confirmResetLearning = true }, icon = Icons.Rounded.RestartAlt, compact = true)
                SettingToggle(stringResource(R.string.setting_memories), stringResource(R.string.setting_memories_sub), settings.memoriesEnabled) { v -> update { it.copy(memoriesEnabled = v) } }
                SettingToggle(stringResource(R.string.setting_reflection), stringResource(R.string.setting_reflection_sub), settings.reflectionPrompt) { v -> update { it.copy(reflectionPrompt = v) } }
                SettingToggle(stringResource(R.string.setting_analytics), stringResource(R.string.setting_analytics_sub), settings.analyticsEnabled) { v -> update { it.copy(analyticsEnabled = v) } }
                SettingLabel(stringResource(R.string.setting_flow_clock))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RtChip(stringResource(R.string.flow_mode_elapsed), settings.flowTimerMode == FlowTimerMode.ELAPSED, { update { it.copy(flowTimerMode = FlowTimerMode.ELAPSED) } }, color = c.teal)
                    RtChip(stringResource(R.string.flow_mode_remaining, settings.flowMinutes), settings.flowTimerMode == FlowTimerMode.REMAINING, { update { it.copy(flowTimerMode = FlowTimerMode.REMAINING) } }, color = c.teal)
                    RtChip(stringResource(R.string.flow_mode_hidden), settings.flowTimerMode == FlowTimerMode.HIDDEN, { update { it.copy(flowTimerMode = FlowTimerMode.HIDDEN) } }, color = c.teal)
                }
                if (settings.flowTimerMode == FlowTimerMode.REMAINING) {
                    Stepper(stringResource(R.string.setting_flow_minutes), settings.flowMinutes, 5..120) { v -> update { it.copy(flowMinutes = v) } }
                }
            }

            Section(stringResource(R.string.settings_invitations), c.violet) {
                Text(stringResource(R.string.settings_invitations_sub), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                val n = settings.notifications
                fun setN(t: (hu.voxbenedicta.repertoire.domain.settings.NotificationSettings) -> hu.voxbenedicta.repertoire.domain.settings.NotificationSettings) {
                    update { it.copy(notifications = t(it.notifications).sanitized()) }
                    reschedule()
                }
                SettingToggle(stringResource(R.string.setting_invitations), null, n.enabled) { v ->
                    if (v && android.os.Build.VERSION.SDK_INT >= 33 && !hu.voxbenedicta.repertoire.notify.Invitations.canPost(context)) {
                        notifPermission.launch(android.Manifest.permission.POST_NOTIFICATIONS)
                    } else {
                        setN { it.copy(enabled = v) }
                    }
                }
                if (n.enabled) {
                    SettingLabel(stringResource(R.string.setting_inv_frequency))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        hu.voxbenedicta.repertoire.domain.settings.NotificationSettings.FREQUENCIES.forEach { f ->
                            RtChip(stringResource(R.string.per_week, f), n.maxPerWeek == f, { setN { it.copy(maxPerWeek = f) } }, color = c.violet)
                        }
                    }
                    SettingLabel(stringResource(R.string.setting_inv_time))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(9, 12, 16, 18, 20).forEach { h -> RtChip("%02d:00".format(h), n.minuteOfDay == h * 60, { setN { it.copy(minuteOfDay = h * 60) } }, color = c.violet) }
                    }
                    SettingLabel(stringResource(R.string.setting_inv_quiet, "%02d:00".format(n.quietStart / 60), "%02d:00".format(n.quietEnd / 60)))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(21, 22, 23).forEach { h -> RtChip(stringResource(R.string.quiet_from, "%02d:00".format(h)), n.quietStart == h * 60, { setN { it.copy(quietStart = h * 60) } }, color = c.textSecondary) }
                        listOf(7, 8, 9).forEach { h -> RtChip(stringResource(R.string.quiet_until, "%02d:00".format(h)), n.quietEnd == h * 60, { setN { it.copy(quietEnd = h * 60) } }, color = c.textSecondary) }
                    }
                    SettingToggle(stringResource(R.string.inv_kind_discovery), null, n.discovery) { v -> setN { it.copy(discovery = v) } }
                    SettingToggle(stringResource(R.string.inv_kind_favorite), null, n.favorite) { v -> setN { it.copy(favorite = v) } }
                    SettingToggle(stringResource(R.string.inv_kind_milestone), null, n.milestone) { v -> setN { it.copy(milestone = v) } }
                    SettingToggle(stringResource(R.string.inv_kind_progress), null, n.progress) { v -> setN { it.copy(progress = v) } }
                    SettingToggle(stringResource(R.string.inv_kind_adventure), null, n.adventure) { v -> setN { it.copy(adventure = v) } }
                }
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
                Stepper(stringResource(R.string.xp_rp_minute), xp.practiceMinute, 0..XpRules.MAX_PRACTICE_MINUTE) { v -> setXp { it.copy(practiceMinute = v) } }
                Stepper(stringResource(R.string.xp_rp_block), xp.restPauseBlock, 0..100) { v -> setXp { it.copy(restPauseBlock = v) } }
                Stepper(stringResource(R.string.xp_musicianship), xp.musicianship, 0..100) { v -> setXp { it.copy(musicianship = v) } }
                GhostButton(stringResource(R.string.action_reset_defaults), onClick = { setXp { XpRules() } }, icon = Icons.Rounded.RestartAlt, compact = true)
            }

            Section(stringResource(R.string.settings_data), c.teal) {
                Text(stringResource(R.string.settings_data_sub), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.action_export_archive), onClick = { exportArchive.launch("repertoire-full-$stamp.zip") }, icon = Icons.Rounded.Backup, compact = true)
                    GhostButton(stringResource(R.string.action_export_json), onClick = { exportJson.launch("repertoire-backup-$stamp.json") }, icon = Icons.Rounded.Download, compact = true)
                    GhostButton(stringResource(R.string.action_import_json), onClick = { importJson.launch(arrayOf("application/json", "application/zip", "text/plain", "application/octet-stream")) }, icon = Icons.Rounded.Upload, compact = true)
                }
                Text(stringResource(R.string.export_archive_sub), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                val orphans = androidx.compose.runtime.produceState(0L, backupsVersion) { value = container.irz.orphanSize() }.value
                if (orphans > 0) GhostButton(stringResource(R.string.action_clean_materials, (orphans / 1_048_576).coerceAtLeast(1).toInt()), onClick = { container.appScope.launch { container.irz.deleteOrphans(); backupsVersion++ } }, compact = true)
                SettingLabel(stringResource(R.string.csv_export))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.csv_repertoire), onClick = { exportRepertoireCsv.launch("repertoire-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                    GhostButton(stringResource(R.string.csv_practice), onClick = { exportPracticeCsv.launch("practice-log-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                    GhostButton(stringResource(R.string.csv_progress), onClick = { exportProgressCsv.launch("progress-log-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                    GhostButton(stringResource(R.string.csv_journal), onClick = { exportJournalCsv.launch("musical-journal-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                }
                SettingToggle(stringResource(R.string.setting_auto_backup), stringResource(R.string.setting_auto_backup_sub), settings.autoBackupEnabled) { v -> update { it.copy(autoBackupEnabled = v) } }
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
                    SettingLabel(stringResource(R.string.auto_backups))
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
                Text(stringResource(R.string.about_imslp), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                Text(stringResource(R.string.about_osmd), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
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
    if (confirmResetLearning) {
        AlertDialog(
            onDismissRequest = { confirmResetLearning = false },
            title = { Text(stringResource(R.string.reset_learning_title)) },
            text = { Text(stringResource(R.string.reset_learning_text)) },
            confirmButton = {
                TextButton(onClick = {
                    confirmResetLearning = false
                    container.appScope.launch { container.engage.resetLearning() }
                    toast(R.string.reset_learning_done)
                }) { Text(stringResource(R.string.action_reset)) }
            },
            dismissButton = { TextButton(onClick = { confirmResetLearning = false }) { Text(stringResource(R.string.cancel)) } },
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
private fun Section(title: String, accent: androidx.compose.ui.graphics.Color, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    LayeredCard(modifier.fillMaxWidth(), accent = accent, elevation = 4.dp) {
        hu.voxbenedicta.repertoire.ui.charts.EngravedHeading(title, divider = true)
        Spacer(Modifier.height(10.dp))
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { content() }
    }
}

@Composable
internal fun SettingLabel(text: String) {
    Text(text, style = MaterialTheme.typography.labelMedium, color = Rt.colors.textSecondary)
}

@Composable
internal fun SettingToggle(title: String, subtitle: String?, checked: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    val c = Rt.colors
    // The whole row is the switch: a large touch target, read as one control by TalkBack.
    Row(
        Modifier
            .fillMaxWidth()
            .toggleable(value = checked, enabled = enabled, role = androidx.compose.ui.semantics.Role.Switch, onValueChange = onChange)
            .padding(vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyLarge, color = if (enabled) c.textPrimary else c.textTertiary)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
        }
        Spacer(Modifier.width(12.dp))
        Switch(checked, onCheckedChange = null, enabled = enabled, colors = SwitchDefaults.colors(checkedTrackColor = c.gold, checkedThumbColor = c.onAccent))
    }
}
