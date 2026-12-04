package hu.voxbenedicta.repertoire.feature.engage

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import hu.voxbenedicta.repertoire.R
import hu.voxbenedicta.repertoire.ui.components.EyebrowLine
import hu.voxbenedicta.repertoire.ui.components.FitText
import hu.voxbenedicta.repertoire.ui.components.GlowButton
import hu.voxbenedicta.repertoire.ui.components.MedallionIcon
import hu.voxbenedicta.repertoire.ui.components.RelicPanel
import hu.voxbenedicta.repertoire.ui.components.glowPulse
import hu.voxbenedicta.repertoire.ui.cosmos.CrestShape
import hu.voxbenedicta.repertoire.ui.cosmos.RtIcons
import hu.voxbenedicta.repertoire.ui.cosmos.metalColor
import hu.voxbenedicta.repertoire.ui.theme.DetailTitleStyle
import hu.voxbenedicta.repertoire.ui.theme.Rt

/**
 * The ways in, as the crests of the practice hall: deep Flow practice (the hero crest),
 * curious Discovery and a single Surprise idea side by side, and the interleaving round.
 * [starters] hides Flow, Discovery and Surprise while a session is already running.
 */
@Composable
fun PracticeModesCard(
    onFlow: () -> Unit,
    onDiscovery: () -> Unit,
    onSurprise: () -> Unit,
    onInterleave: () -> Unit,
    enabled: Boolean,
    interleaveEnabled: Boolean,
    modifier: Modifier = Modifier,
    starters: Boolean = true,
    /** 4.0: guided chaining; shown first when present. */
    onChain: (() -> Unit)? = null,
    /** 5.1: Rest-Pause cycles over the repertoire. */
    onRestPause: (() -> Unit)? = null,
) {
    val c = Rt.colors
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        EyebrowLine(stringResource(R.string.practice_modes_eyebrow), Modifier.padding(start = 4.dp))
        if (starters && onChain != null) {
            RelicPanel(Modifier.fillMaxWidth(), accent = c.gold, emphasis = 1.3f) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    ModeMedallion(RtIcons.Constellation, c.gold, 62.dp)
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        FitText(stringResource(R.string.practice_mode_chain_title), DetailTitleStyle, c.textPrimary, maxLines = 2, minScale = 0.75f)
                        Spacer(Modifier.height(2.dp))
                        Text(stringResource(R.string.practice_mode_chain_body), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                }
                Spacer(Modifier.height(14.dp))
                GlowButton(
                    stringResource(R.string.practice_mode_chain_start), onClick = onChain, icon = RtIcons.Constellation, enabled = enabled,
                    modifier = Modifier.fillMaxWidth().testTag("practice_chain"),
                )
            }
        }
        if (starters && onRestPause != null) {
            RelicPanel(Modifier.fillMaxWidth(), accent = c.gold, emphasis = 1.2f) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    ModeMedallion(RtIcons.RestPause, c.gold, 62.dp)
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        FitText(stringResource(R.string.rp_title), DetailTitleStyle, c.textPrimary, maxLines = 2, minScale = 0.75f)
                        Spacer(Modifier.height(2.dp))
                        Text(stringResource(R.string.rp_mode_body), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                }
                Spacer(Modifier.height(14.dp))
                GlowButton(
                    stringResource(R.string.rp_mode_open), onClick = onRestPause, icon = RtIcons.RestPause, enabled = enabled,
                    modifier = Modifier.fillMaxWidth().testTag("practice_rest_pause"),
                )
            }
        }
        if (starters) {
            RelicPanel(Modifier.fillMaxWidth(), accent = c.teal, emphasis = 1.1f) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    ModeMedallion(RtIcons.Aura, c.teal, 62.dp)
                    Spacer(Modifier.width(14.dp))
                    Column(Modifier.weight(1f)) {
                        FitText(stringResource(R.string.flow_title), DetailTitleStyle, c.textPrimary, maxLines = 2, minScale = 0.75f)
                        Spacer(Modifier.height(2.dp))
                        Text(stringResource(R.string.flow_intro), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                    }
                }
                Spacer(Modifier.height(14.dp))
                GlowButton(
                    stringResource(R.string.flow_start), onClick = onFlow, icon = RtIcons.Aura, color = c.teal, enabled = enabled,
                    modifier = Modifier.fillMaxWidth().testTag("practice_flow"),
                )
            }
            Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                ModeCrest(RtIcons.Compass, stringResource(R.string.discovery_title), c.gold, enabled, onDiscovery, Modifier.weight(1f).fillMaxHeight())
                ModeCrest(RtIcons.Sparkle, stringResource(R.string.surprise_short), c.violet, enabled, onSurprise, Modifier.weight(1f).fillMaxHeight())
            }
        }
        RelicPanel(Modifier.fillMaxWidth(), accent = c.violet) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                ModeMedallion(RtIcons.Constellation, c.violet, 54.dp)
                Spacer(Modifier.width(14.dp))
                Column(Modifier.weight(1f)) {
                    FitText(stringResource(R.string.interleave_title), DetailTitleStyle, c.textPrimary, maxLines = 2, minScale = 0.75f)
                    Spacer(Modifier.height(2.dp))
                    Text(stringResource(R.string.interleave_text), style = MaterialTheme.typography.bodySmall, color = c.textSecondary)
                }
            }
            Spacer(Modifier.height(14.dp))
            GlowButton(
                stringResource(R.string.action_setup_interleave), onClick = onInterleave, color = c.violet, icon = RtIcons.Constellation,
                modifier = Modifier.fillMaxWidth(), enabled = interleaveEnabled,
            )
        }
    }
}

/** A medallion with a slow breath of its colour behind it (static without motion). */
@Composable
private fun ModeMedallion(icon: ImageVector, color: Color, size: Dp) {
    Box(Modifier.glowPulse(color, radius = size * 0.85f, periodSec = 6f, strength = 0.7f), contentAlignment = Alignment.Center) {
        MedallionIcon(icon, color, size = size)
    }
}

/** A small crest: a medallion over an engraved plaque — one tap opens that way of practising. */
@Composable
private fun ModeCrest(icon: ImageVector, label: String, color: Color, enabled: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val c = Rt.colors
    val world = Rt.world
    val plaque = remember { CrestShape(10.dp) }
    RelicPanel(
        modifier.alpha(if (enabled) 1f else 0.45f),
        accent = color,
        emphasis = 0.85f,
        ornaments = false,
        onClick = if (enabled) onClick else null,
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 14.dp),
        elevation = 6.dp,
    ) {
        Column(Modifier.fillMaxWidth().weight(1f), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.SpaceBetween) {
            ModeMedallion(icon, color, 48.dp)
            Spacer(Modifier.height(10.dp))
            Box(
                Modifier.fillMaxWidth()
                    .clip(plaque)
                    .background(color.copy(alpha = if (c.isDark) 0.12f else 0.10f))
                    .border(1.dp, metalColor(world, c.isDark).copy(alpha = 0.55f), plaque)
                    .padding(horizontal = 14.dp, vertical = 7.dp),
                contentAlignment = Alignment.Center,
            ) {
                FitText(label, MaterialTheme.typography.titleSmall, c.textPrimary, maxLines = 2, minScale = 0.75f, textAlign = TextAlign.Center)
            }
        }
    }
}
