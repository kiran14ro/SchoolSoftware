package np.schoolsoftware.erp.core.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import kotlin.math.max

@Composable
fun GroupedBarChart(
    values: List<Triple<String, Double, Double>>,
    modifier: Modifier = Modifier,
    firstColor: Color = AppColors.Success,
    secondColor: Color = AppColors.Danger,
    firstLabel: String = "Income",
    secondLabel: String = "Expense",
) {
    if (values.isEmpty()) return
    val maxValue = max(
        values.maxOfOrNull { max(it.second, it.third) } ?: 0.0,
        1.0,
    )
    // Every bar would be zero-height, which renders as an empty white box.
    val hasAnyValue = values.any { it.second > 0.0 || it.third > 0.0 }
    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.padding(bottom = 10.dp),
        ) {
            LegendDot(firstLabel, firstColor)
            LegendDot(secondLabel, secondColor)
        }
        if (!hasAnyValue) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(150.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = "No income or expense recorded yet",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(150.dp),
        ) {
            val groupWidth = size.width / values.size.coerceAtLeast(1)
            val barWidth = (groupWidth * 0.24f).coerceAtMost(14.dp.toPx())
            val gap = 3.dp.toPx()
            values.forEachIndexed { index, item ->
                val centerX = groupWidth * index + groupWidth / 2
                val height1 = (item.second / maxValue * size.height * 0.92).toFloat()
                val height2 = (item.third / maxValue * size.height * 0.92).toFloat()
                drawRoundRect(
                    color = firstColor,
                    topLeft = androidx.compose.ui.geometry.Offset(
                        centerX - barWidth - gap / 2,
                        size.height - height1,
                    ),
                    size = Size(barWidth, height1),
                    cornerRadius = CornerRadius(barWidth / 2, barWidth / 2),
                )
                drawRoundRect(
                    color = secondColor,
                    topLeft = androidx.compose.ui.geometry.Offset(
                        centerX + gap / 2,
                        size.height - height2,
                    ),
                    size = Size(barWidth, height2),
                    cornerRadius = CornerRadius(barWidth / 2, barWidth / 2),
                )
            }
        }
        Row(modifier = Modifier.fillMaxWidth()) {
            values.forEach { item ->
                Text(
                    text = item.first.take(3),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                    modifier = Modifier.weight(1f),
                    maxLines = 1,
                )
            }
        }
        }
    }
}

@Composable
private fun LegendDot(label: String, color: Color) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(
            Modifier
                .size(9.dp)
                .clip(CircleShape)
                .background(color),
        )
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
fun ProgressRing(
    percent: Float,
    modifier: Modifier = Modifier,
    color: Color = AppColors.Success,
    trackColor: Color = MaterialTheme.colorScheme.surfaceVariant,
    strokeWidth: Float = 9f,
    center: @Composable () -> Unit = {},
) {
    Box(modifier = modifier, contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.fillMaxWidth().height(120.dp)) {
            val stroke = strokeWidth.dp.toPx()
            val diameter = size.minDimension - stroke
            val topLeft = androidx.compose.ui.geometry.Offset(
                (size.width - diameter) / 2,
                (size.height - diameter) / 2,
            )
            drawArc(
                color = trackColor,
                startAngle = -90f,
                sweepAngle = 360f,
                useCenter = false,
                topLeft = topLeft,
                size = Size(diameter, diameter),
                style = Stroke(stroke),
            )
            drawArc(
                color = color,
                startAngle = -90f,
                sweepAngle = 360f * percent.coerceIn(0f, 1f),
                useCenter = false,
                topLeft = topLeft,
                size = Size(diameter, diameter),
                style = Stroke(stroke, cap = androidx.compose.ui.graphics.StrokeCap.Round),
            )
        }
        center()
    }
}
