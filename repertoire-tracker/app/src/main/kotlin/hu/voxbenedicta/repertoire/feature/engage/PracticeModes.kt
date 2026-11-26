package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.SelfImprovement
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.ui.components.AdaptiveRow
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GhostButton
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.HexIcon
import hu.voxbenedicta.repertoire.ui.components.LayeredCard
import hu.voxbenedicta.repertoire.ui.theme.Rt

/** The three ways in: deep Flow practice, curious Discovery, or a single surprise idea. */
@Composable
fun PracticeModesCard(onFlow: () -> Unit, onDiscovery: () -> Unit, onSurprise: () -> Unit, enabled: Boolean, modifier: Modifier = Modifier) {
    val c = Rt.colors
    LayeredCard(modifier.fillMaxWidth(), accent = c.teal) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            HexIcon(Icons.Rounded.SelfImprovement, c.teal, size = 44.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                FitText(stringResource(R.string.flow_title), MaterialTheme.typography.titleMedium, c.textPrimary, maxLines = 1)
                Text(stringResource(R.string.flow_intro), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
            }
        }
        Spacer(Modifier.height(12.dp))
        GlowButton(stringResource(R.string.flow_start), onClick = onFlow, icon = Icons.Rounded.SelfImprovement, color = c.teal, enabled = enabled, modifier = Modifier.fillMaxWidth().testTag("practice_flow"))
        Spacer(Modifier.height(10.dp))
        AdaptiveRow(Modifier.fillMaxWidth(), spacing = 10.dp) {
            GhostButton(stringResource(R.string.discovery_title), onClick = onDiscovery, icon = Icons.Rounded.Explore, enabled = enabled)
            GhostButton(stringResource(R.string.surprise_short), onClick = onSurprise, icon = Icons.Rounded.AutoAwesome, enabled = enabled)
        }
    }
}
