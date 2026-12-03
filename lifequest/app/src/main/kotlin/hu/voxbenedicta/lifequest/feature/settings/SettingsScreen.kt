package hu.voxbenedicta.lifequest.feature.settings

import android.Manifest
import android.app.Activity
import android.os.Build
import android.os.Handler
import android.os.Looper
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Insights
import androidx.compose.material.icons.rounded.CollectionsBookmark
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Backup
import androidx.compose.material.icons.rounded.DeleteForever
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.LibraryMusic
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import hu.voxbenedicta.lifequest.BuildConfig
import hu.voxbenedicta.lifequest.LocalAppContainer
import hu.voxbenedicta.lifequest.R
import hu.voxbenedicta.lifequest.data.backup.AutoBackupInfo
import hu.voxbenedicta.lifequest.domain.backup.BackupFile
import hu.voxbenedicta.lifequest.domain.backup.BackupFormatException
import hu.voxbenedicta.lifequest.domain.integration.RepertoireImport
import hu.voxbenedicta.lifequest.domain.settings.AppLanguage
import hu.voxbenedicta.lifequest.domain.settings.AppSettings
import hu.voxbenedicta.lifequest.domain.settings.NotificationSettings
import hu.voxbenedicta.lifequest.feature.engage.labelRes
import hu.voxbenedicta.lifequest.domain.settings.ThemeMode
import hu.voxbenedicta.lifequest.domain.xp.XpRules
import hu.voxbenedicta.lifequest.feature.home.DemoData
import hu.voxbenedicta.lifequest.feature.quests.Section
import hu.voxbenedicta.lifequest.navigation.Navigator
import hu.voxbenedicta.lifequest.notify.Reminders
import hu.voxbenedicta.lifequest.ui.components.DetailTopBar
import hu.voxbenedicta.lifequest.ui.components.GhostButton
import hu.voxbenedicta.lifequest.ui.components.IconCircleButton
import hu.voxbenedicta.lifequest.ui.components.RtChip
import hu.voxbenedicta.lifequest.ui.theme.Rt
import hu.voxbenedicta.lifequest.util.formatDateMillis
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(navigator: Navigator) {
    val c = Rt.colors
    val container = LocalAppContainer.current
    val settings by container.settings.settings.collectAsStateWithLifecycle()
    val state by container.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var confirmImport by remember { mutableStateOf<android.net.Uri?>(null) }
    var confirmRestore by remember { mutableStateOf<AutoBackupInfo?>(null) }
    var confirmReset by remember { mutableStateOf(false) }
    var version by remember { mutableIntStateOf(0) }
    val snapshots = remember(version) { container.backups.snapshots().take(5) }
    val stamp = LocalDate.now().toString()
    fun update(t: (AppSettings) -> AppSettings) = container.settings.update(t)
    fun toast(res: Int, vararg args: Any) = Handler(Looper.getMainLooper()).post { Toast.makeText(context, context.getString(res, *args), Toast.LENGTH_SHORT).show() }
    fun reschedule() = scope.launch { Reminders.reschedule(context, container) }

    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        update { it.copy(notifications = it.notifications.copy(enabled = granted)) }
        reschedule()
    }
    val exportJson = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) scope.launch { runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportJson(it) } }.onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) } }
    }
    val importJson = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> confirmImport = uri }
    val csvLog = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch { runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportLogCsv(it) } }.onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) } }
    }
    val csvQuests = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch { runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportQuestCsv(it) } }.onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) } }
    }
    val csvJournal = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch { runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportJournalCsv(it) } }.onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) } }
    }
    var confirmResetLearning by remember { mutableStateOf(false) }
    val csvProjects = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) scope.launch { runCatching { context.contentResolver.openOutputStream(uri)?.use { container.backups.exportProjectCsv(it) } }.onSuccess { toast(R.string.export_done) }.onFailure { toast(R.string.export_failed) } }
    }
    val rtImport = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            try {
                val text = withContext(Dispatchers.IO) { context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } } ?: return@launch
                val r = container.repo.importRepertoire(RepertoireImport.parse(text))
                toast(R.string.rt_import_done, r.imported, r.xp, r.skippedAsDuplicate)
            } catch (e: RepertoireImport.NotARepertoireBackup) {
                toast(R.string.rt_import_invalid)
            } catch (e: Exception) {
                toast(R.string.import_failed)
            }
        }
    }

    Column(Modifier.fillMaxSize()) {
        DetailTopBar(stringResource(R.string.settings), onBack = { navigator.back() })
        Column(Modifier.weight(1f).testTag("settings_list").verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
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
                            when (lang) { AppLanguage.SYSTEM -> stringResource(R.string.language_system); AppLanguage.HUNGARIAN -> "Magyar"; AppLanguage.ENGLISH -> "English" },
                            settings.language == lang,
                            { if (settings.language != lang) { update { it.copy(language = lang) }; (context as? Activity)?.recreate() } },
                        )
                    }
                }
                Label(stringResource(R.string.setting_text_size))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppSettings.TEXT_SCALES.forEach { s -> RtChip("${(s * 100).toInt()}%", settings.textScale == s, { update { it.copy(textScale = s) } }) }
                }
                Label(stringResource(R.string.visual_quality))
                FlowRow(Modifier.testTag("visual_quality"), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    hu.voxbenedicta.lifequest.domain.settings.VisualQuality.entries.forEach { q ->
                        RtChip(stringResource(q.titleRes), settings.visualQuality == q, { update { it.copy(visualQuality = q) } }, modifier = Modifier.testTag("vq_${q.name}"))
                    }
                }
                Text(stringResource(settings.visualQuality.subRes), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                if (Rt.fx.batteryReduced) Text(stringResource(R.string.vq_battery_note), style = MaterialTheme.typography.bodySmall, color = c.teal)
                Toggle(stringResource(R.string.setting_animations), stringResource(R.string.setting_animations_sub), settings.animationsEnabled) { v -> update { it.copy(animationsEnabled = v) } }
                Toggle(stringResource(R.string.setting_particles), null, settings.particlesEnabled, enabled = settings.animationsEnabled) { v -> update { it.copy(particlesEnabled = v) } }
                Toggle(stringResource(R.string.setting_parallax), stringResource(R.string.setting_parallax_sub), settings.parallaxEnabled, enabled = settings.animationsEnabled) { v -> update { it.copy(parallaxEnabled = v) } }
                Toggle(stringResource(R.string.setting_battery), stringResource(R.string.setting_battery_sub), settings.reduceOnBatterySaver) { v -> update { it.copy(reduceOnBatterySaver = v) } }
                Toggle(stringResource(R.string.setting_sounds), stringResource(R.string.setting_sounds_sub), settings.soundsEnabled) { v -> update { it.copy(soundsEnabled = v) } }
                Toggle(stringResource(R.string.setting_haptics), null, settings.hapticsEnabled) { v -> update { it.copy(hapticsEnabled = v) } }
                Toggle(stringResource(R.string.setting_left_handed), stringResource(R.string.setting_left_handed_sub), settings.leftHanded) { v -> update { it.copy(leftHanded = v) } }
            }

            Section(stringResource(R.string.settings_engine), c.violet, Modifier.testTag("settings_engine")) {
                Text(stringResource(R.string.settings_engine_sub), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Toggle(stringResource(R.string.setting_personalized), stringResource(R.string.setting_personalized_sub), settings.personalizedRecs) { v -> update { it.copy(personalizedRecs = v) } }
                Toggle(stringResource(R.string.setting_reasons), stringResource(R.string.setting_reasons_sub), settings.showRecReasons) { v -> update { it.copy(showRecReasons = v) } }
                GhostButton(stringResource(R.string.setting_reset_learning), onClick = { confirmResetLearning = true }, icon = Icons.Rounded.RestartAlt, compact = true)
                Label(stringResource(R.string.setting_flow_clock))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    hu.voxbenedicta.lifequest.domain.settings.FlowTimerMode.entries.forEach { m ->
                        RtChip(stringResource(m.labelRes), settings.flowTimerMode == m, { update { it.copy(flowTimerMode = m) } })
                    }
                }
                if (settings.flowTimerMode == hu.voxbenedicta.lifequest.domain.settings.FlowTimerMode.REMAINING) {
                    Stepper(stringResource(R.string.setting_flow_minutes), settings.flowMinutes, 5..120, step = 5) { v -> update { it.copy(flowMinutes = v) } }
                }
                Toggle(stringResource(R.string.setting_reflection), stringResource(R.string.setting_reflection_sub), settings.reflectionPrompt) { v -> update { it.copy(reflectionPrompt = v) } }
                Toggle(stringResource(R.string.setting_memories), stringResource(R.string.setting_memories_sub), settings.memoriesEnabled) { v -> update { it.copy(memoriesEnabled = v) } }
                Toggle(stringResource(R.string.setting_analytics), stringResource(R.string.setting_analytics_sub), settings.analyticsEnabled) { v -> update { it.copy(analyticsEnabled = v) } }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.analytics_title), onClick = navigator::analytics, icon = Icons.Rounded.Insights, compact = true)
                    GhostButton(stringResource(R.string.collection_title), onClick = navigator::collection, icon = Icons.Rounded.CollectionsBookmark, compact = true)
                }
            }

            Section(stringResource(R.string.settings_notifications), c.teal) {
                Text(stringResource(R.string.settings_notifications_sub), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                val n = settings.notifications
                fun setN(t: (NotificationSettings) -> NotificationSettings) { update { it.copy(notifications = t(it.notifications)) }; reschedule() }
                Toggle(stringResource(R.string.notif_enabled), null, n.enabled) { v ->
                    if (v && Build.VERSION.SDK_INT >= 33 && !Reminders.canPost(context)) permission.launch(Manifest.permission.POST_NOTIFICATIONS) else setN { it.copy(enabled = v) }
                }
                Toggle(stringResource(R.string.notif_habits), stringResource(R.string.notif_habits_sub), n.habitReminders, enabled = n.enabled) { v -> setN { it.copy(habitReminders = v) } }
                Toggle(stringResource(R.string.notif_daily), stringResource(R.string.notif_daily_sub), n.dailyNudge, enabled = n.enabled) { v -> setN { it.copy(dailyNudge = v) } }
                Toggle(stringResource(R.string.notif_active), stringResource(R.string.notif_active_sub), n.activeQuestNudge, enabled = n.enabled) { v -> setN { it.copy(activeQuestNudge = v) } }
                Toggle(stringResource(R.string.notif_milestone), stringResource(R.string.notif_milestone_sub), n.milestoneNudge, enabled = n.enabled) { v -> setN { it.copy(milestoneNudge = v) } }
                Toggle(stringResource(R.string.notif_discovery), stringResource(R.string.notif_discovery_sub), n.discoveryNudge, enabled = n.enabled) { v -> setN { it.copy(discoveryNudge = v) } }
                Label(stringResource(R.string.notif_per_week))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    NotificationSettings.FREQUENCIES.forEach { f -> RtChip(stringResource(R.string.notif_per_week_n, f), n.maxPerWeek == f, { setN { it.copy(maxPerWeek = f) } }) }
                }
                Label(stringResource(R.string.notif_quiet))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(20 * 60 to 7 * 60, 21 * 60 to 8 * 60, 22 * 60 to 8 * 60, 23 * 60 to 9 * 60).forEach { (a, b) ->
                        RtChip("%02d:00–%02d:00".format(a / 60, b / 60), n.quietStart == a && n.quietEnd == b, { setN { it.copy(quietStart = a, quietEnd = b) } })
                    }
                }
                Text(stringResource(R.string.notif_rules), style = MaterialTheme.typography.bodySmall, color = c.textTertiary)
                Label(stringResource(R.string.notif_time))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(9, 12, 15, 18, 20).forEach { h -> RtChip("%02d:00".format(h), n.dailyNudgeMinute == h * 60, { setN { it.copy(dailyNudgeMinute = h * 60) } }) }
                }
            }

            Section(stringResource(R.string.settings_xp), c.gold) {
                Text(stringResource(R.string.settings_xp_sub), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                val xp = settings.xpRules
                fun setXp(t: (XpRules) -> XpRules) = update { it.copy(xpRules = t(it.xpRules)) }
                Stepper(stringResource(R.string.xp_mini), xp.mini, 0..200) { v -> setXp { it.copy(mini = v) } }
                Stepper(stringResource(R.string.xp_normal), xp.normal, 0..300) { v -> setXp { it.copy(normal = v) } }
                Stepper(stringResource(R.string.xp_extended), xp.extended, 0..500) { v -> setXp { it.copy(extended = v) } }
                Stepper(stringResource(R.string.xp_milestone), xp.projectMilestone, 0..2000, step = 10) { v -> setXp { it.copy(projectMilestone = v) } }
                Stepper(stringResource(R.string.xp_project), xp.projectComplete, 0..5000, step = 10) { v -> setXp { it.copy(projectComplete = v) } }
                Stepper(stringResource(R.string.xp_quick_base), xp.quickBase, 0..100) { v -> setXp { it.copy(quickBase = v) } }
                Stepper(stringResource(R.string.xp_quick_time), xp.quickPerTenMinutes, 0..50) { v -> setXp { it.copy(quickPerTenMinutes = v) } }
                Stepper(stringResource(R.string.xp_quick_max), xp.quickMax, 1..300) { v -> setXp { it.copy(quickMax = v) } }
                Toggle(stringResource(R.string.xp_difficulty), stringResource(R.string.xp_difficulty_sub), xp.difficultyBonus) { v -> setXp { it.copy(difficultyBonus = v) } }
                Stepper(stringResource(R.string.xp_cap), xp.quantityCapMultiplier.toInt(), 0..10) { v -> setXp { it.copy(quantityCapMultiplier = v.toDouble()) } }
                GhostButton(stringResource(R.string.action_reset_defaults), onClick = { setXp { XpRules() } }, icon = Icons.Rounded.RestartAlt, compact = true)
            }

            Section(stringResource(R.string.settings_data), c.teal) {
                Text(stringResource(R.string.settings_data_sub), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.action_export_json), onClick = { exportJson.launch("lifequest-$stamp.json") }, icon = Icons.Rounded.Download, compact = true)
                    GhostButton(stringResource(R.string.action_import_json), onClick = { importJson.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) }, icon = Icons.Rounded.Upload, compact = true)
                }
                Label(stringResource(R.string.csv_export))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton(stringResource(R.string.csv_log), onClick = { csvLog.launch("lifequest-journal-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                    GhostButton(stringResource(R.string.csv_quests), onClick = { csvQuests.launch("lifequest-quests-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                    GhostButton(stringResource(R.string.csv_projects), onClick = { csvProjects.launch("lifequest-projects-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                    GhostButton(stringResource(R.string.csv_my_journal), onClick = { csvJournal.launch("lifequest-my-journal-$stamp.csv") }, icon = Icons.Rounded.TableChart, compact = true)
                }
                Toggle(stringResource(R.string.setting_auto_backup), stringResource(R.string.setting_auto_backup_sub), settings.autoBackupEnabled) { v -> update { it.copy(autoBackupEnabled = v) } }
                GhostButton(stringResource(R.string.action_backup_now), icon = Icons.Rounded.Backup, compact = true, onClick = {
                    scope.launch { val f = container.backups.autoBackupIfDue(force = true); version++; toast(if (f != null) R.string.backup_done else R.string.backup_nothing) }
                })
                snapshots.forEach { b ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(formatDateMillis(b.createdAt) + " · " + java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(java.util.Date(b.createdAt)), style = MaterialTheme.typography.bodySmall, color = c.textPrimary)
                            Text("${b.sizeBytes / 1024} KB · ${b.file.name.substringBefore('-')}", style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
                        }
                        TextButton(onClick = { confirmRestore = b }) { Text(stringResource(R.string.action_restore)) }
                    }
                }
                GhostButton(stringResource(R.string.action_load_demo), icon = Icons.Rounded.AutoAwesome, compact = true, onClick = {
                    scope.launch {
                        container.backups.restore(DemoData.build(container.time.today(), container.time.zone(), state.branches, state.subskills, container.defaultNames, { context.getString(it) }), restoreSettings = false)
                        container.repo.reconcileAchievements(); version++
                    }
                })
                GhostButton(stringResource(R.string.action_reset_all), icon = Icons.Rounded.DeleteForever, color = c.danger, compact = true, onClick = { confirmReset = true })
            }

            Section(stringResource(R.string.settings_integration), c.violet) {
                Text(stringResource(R.string.rt_import_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                GhostButton(stringResource(R.string.rt_import_action), icon = Icons.Rounded.LibraryMusic, compact = true, onClick = { rtImport.launch(arrayOf("application/json", "text/plain", "application/octet-stream")) })
            }

            Section(stringResource(R.string.settings_about), c.violet) {
                Text(stringResource(R.string.about_philosophy), style = MaterialTheme.typography.bodyMedium, color = c.textPrimary)
                Text(stringResource(R.string.level_disclaimer), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Text(stringResource(R.string.about_offline), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                Text("LifeQuest ${BuildConfig.VERSION_NAME} · Manrope & Cinzel (SIL OFL 1.1)", style = MaterialTheme.typography.labelSmall, color = c.textTertiary)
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
                            container.repo.reconcileAchievements(); version++
                            toast(R.string.import_done)
                            withContext(Dispatchers.Main.immediate) { (context as? Activity)?.recreate() }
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
    confirmRestore?.let { b ->
        AlertDialog(
            onDismissRequest = { confirmRestore = null },
            title = { Text(stringResource(R.string.import_confirm_title)) },
            text = { Text(stringResource(R.string.restore_auto_text, formatDateMillis(b.createdAt))) },
            confirmButton = {
                TextButton(onClick = {
                    confirmRestore = null
                    scope.launch {
                        runCatching { container.backups.restoreSnapshot(b.file); container.repo.reconcileAchievements() }
                            .onSuccess { version++; toast(R.string.import_done) }.onFailure { toast(R.string.import_failed) }
                    }
                }) { Text(stringResource(R.string.action_restore), color = c.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmRestore = null }) { Text(stringResource(R.string.cancel)) } },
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
                    scope.launch { container.repo.resetLearning(); toast(R.string.reset_learning_done) }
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
                        container.focus.discard()
                        runCatching {
                            container.backups.restore(BackupFile(exportedAt = container.time.now()), restoreSettings = false)
                            container.repo.seedDefaultsIfEmpty(container.defaultNames)
                        }.onSuccess { version++; toast(R.string.reset_done) }.onFailure { toast(R.string.import_failed) }
                    }
                }) { Text(stringResource(R.string.action_delete), color = c.danger) }
            },
            dismissButton = { TextButton(onClick = { confirmReset = false }) { Text(stringResource(R.string.cancel)) } },
        )
    }
}

@Composable
private fun Label(text: String) = Text(text, style = MaterialTheme.typography.labelMedium, color = Rt.colors.textSecondary)

private val hu.voxbenedicta.lifequest.domain.settings.VisualQuality.titleRes: Int
    get() = when (this) {
        hu.voxbenedicta.lifequest.domain.settings.VisualQuality.CINEMATIC -> R.string.vq_cinematic
        hu.voxbenedicta.lifequest.domain.settings.VisualQuality.BALANCED -> R.string.vq_balanced
        hu.voxbenedicta.lifequest.domain.settings.VisualQuality.CALM -> R.string.vq_calm
    }

private val hu.voxbenedicta.lifequest.domain.settings.VisualQuality.subRes: Int
    get() = when (this) {
        hu.voxbenedicta.lifequest.domain.settings.VisualQuality.CINEMATIC -> R.string.vq_cinematic_sub
        hu.voxbenedicta.lifequest.domain.settings.VisualQuality.BALANCED -> R.string.vq_balanced_sub
        hu.voxbenedicta.lifequest.domain.settings.VisualQuality.CALM -> R.string.vq_calm_sub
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

@Composable
private fun Stepper(label: String, value: Int, range: IntRange, step: Int = 1, onChange: (Int) -> Unit) {
    val c = Rt.colors
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = c.textPrimary, modifier = Modifier.weight(1f))
        IconCircleButton(Icons.Rounded.Remove, stringResource(R.string.decrease), { onChange((value - step).coerceIn(range)) }, size = 34.dp, enabled = value > range.first)
        Text("$value", style = MaterialTheme.typography.titleMedium, color = c.gold, modifier = Modifier.padding(horizontal = 12.dp))
        IconCircleButton(Icons.Rounded.Add, stringResource(R.string.increase), { onChange((value + step).coerceIn(range)) }, size = 34.dp, enabled = value < range.last)
    }
}
