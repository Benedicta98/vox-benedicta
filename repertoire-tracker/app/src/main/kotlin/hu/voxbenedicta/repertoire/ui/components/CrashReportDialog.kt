package hu.voxbenedicta.repertoire.ui.components

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.ui.theme.Rt
import hu.voxbenedicta.repertoire.util.CrashLog

/**
 * After an unexpected stop: the technical description of the error (the app's own record and
 * Android's), to copy or share with the developer. Shown once per stop; closing it forgets it.
 */
@Composable
fun CrashReportDialog() {
    val context = LocalContext.current
    var pending by remember { mutableStateOf(CrashLog.pending(context, hu.voxbenedicta.repertoire.BuildConfig.VERSION_NAME)) }
    val record = pending ?: return
    val text = record.text
    val c = Rt.colors
    var copied by remember { mutableStateOf(false) }
    fun close() {
        CrashLog.dismiss(context, record)
        pending = null
    }
    AlertDialog(
        onDismissRequest = ::close,
        modifier = Modifier.testTag("crash_report"),
        title = { Text(stringResource(R.string.crash_title)) },
        text = {
            Column {
                Text(stringResource(R.string.crash_body), style = MaterialTheme.typography.bodyMedium, color = c.textSecondary)
                Spacer(Modifier.height(10.dp))
                Text(
                    text,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 10.sp,
                    lineHeight = 13.sp,
                    color = c.textPrimary,
                    softWrap = false,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 260.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(c.backgroundDeep.copy(alpha = 0.6f))
                        .verticalScroll(rememberScrollState())
                        .horizontalScroll(rememberScrollState())
                        .padding(8.dp),
                )
            }
        },
        confirmButton = {
            Row {
                TextButton(
                    onClick = {
                        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                        cm?.setPrimaryClip(ClipData.newPlainText("Repertoire Tracker crash", text))
                        copied = true
                    },
                    modifier = Modifier.testTag("crash_copy"),
                ) { Text(stringResource(if (copied) R.string.crash_copied else R.string.crash_copy)) }
                TextButton(onClick = {
                    val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
                    runCatching { context.startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                }) { Text(stringResource(R.string.crash_share)) }
            }
        },
        dismissButton = { TextButton(onClick = ::close, modifier = Modifier.testTag("crash_close")) { Text(stringResource(R.string.crash_close)) } },
    )
}
