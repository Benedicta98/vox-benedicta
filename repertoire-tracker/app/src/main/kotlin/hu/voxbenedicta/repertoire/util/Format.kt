package hu.voxbenedicta.repertoire.util

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import hu.voxbenedicta.repertoire.R
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

@Composable
@ReadOnlyComposable
fun currentLocale(): Locale {
    val config = LocalConfiguration.current
    return if (config.locales.isEmpty) Locale.getDefault() else config.locales[0]
}

/** "1 h 25 min" / "1 ó 25 p"-style compact duration. */
@Composable
@ReadOnlyComposable
fun formatDuration(seconds: Long): String {
    val ctx = LocalContext.current
    return formatDuration(seconds, ctx.getString(R.string.unit_hour), ctx.getString(R.string.unit_minute))
}

fun formatDuration(seconds: Long, hourUnit: String, minuteUnit: String): String {
    val s = seconds.coerceAtLeast(0)
    val h = s / 3600
    val m = (s % 3600) / 60
    return when {
        h > 0 && m > 0 -> "$h $hourUnit $m $minuteUnit"
        h > 0 -> "$h $hourUnit"
        else -> "$m $minuteUnit"
    }
}

/** Stopwatch format: 12:34 or 1:02:03. */
fun formatClock(millis: Long): String {
    val total = (millis / 1000).coerceAtLeast(0)
    val h = total / 3600
    val m = (total % 3600) / 60
    val s = total % 60
    return if (h > 0) "%d:%02d:%02d".format(h, m, s) else "%02d:%02d".format(m, s)
}

@Composable
@ReadOnlyComposable
fun formatDate(epochDay: Long): String =
    LocalDate.ofEpochDay(epochDay).format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(currentLocale()))

@Composable
@ReadOnlyComposable
fun formatDateMillis(millis: Long): String =
    Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()).toLocalDate()
        .format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(currentLocale()))

@Composable
@ReadOnlyComposable
fun formatDayShort(epochDay: Long): String =
    LocalDate.ofEpochDay(epochDay).format(DateTimeFormatter.ofPattern("MMM d", currentLocale()))

@Composable
@ReadOnlyComposable
fun formatWeekday(epochDay: Long): String =
    LocalDate.ofEpochDay(epochDay).format(DateTimeFormatter.ofPattern("EEEEE", currentLocale())).take(1).uppercase(currentLocale())

@Composable
@ReadOnlyComposable
fun formatMonth(epochDay: Long): String =
    LocalDate.ofEpochDay(epochDay).format(DateTimeFormatter.ofPattern("LLL", currentLocale()))

/** "today", "yesterday", "3 days ago" or a date. */
@Composable
@ReadOnlyComposable
fun formatRelativeDay(millis: Long, today: LocalDate): String {
    val ctx = LocalContext.current
    val day = Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()).toLocalDate()
    val diff = today.toEpochDay() - day.toEpochDay()
    return when {
        diff <= 0L -> ctx.getString(R.string.time_today)
        diff == 1L -> ctx.getString(R.string.time_yesterday)
        diff < 7L -> ctx.getString(R.string.time_days_ago, diff.toInt())
        else -> formatDate(day.toEpochDay())
    }
}

fun Double.format1(): String = "%.1f".format(this)
