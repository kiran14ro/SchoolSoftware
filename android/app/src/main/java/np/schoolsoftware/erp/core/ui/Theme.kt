package np.schoolsoftware.erp.core.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes

object AppColors {
    val Primary = Color(0xFF2563EB)
    val PrimaryDark = Color(0xFF1E3A8A)
    val Secondary = Color(0xFF3B82F6)
    val Success = Color(0xFF10B981)
    val Warning = Color(0xFFF59E0B)
    val Danger = Color(0xFFEF4444)
    val Info = Color(0xFF0EA5E9)
    val Purple = Color(0xFF8B5CF6)
    val Background = Color(0xFFF8FAFC)
    val Card = Color(0xFFFFFFFF)
    val Border = Color(0xFFE5E7EB)
    val Text = Color(0xFF1F2937)
    val Muted = Color(0xFF64748B)
    val Sidebar = Color(0xFF1E3A8A)
    val DarkBackground = Color(0xFF0B1220)
    val DarkCard = Color(0xFF111C31)
    val DarkBorder = Color(0xFF24324A)
}

private val LightScheme = lightColorScheme(
    primary = AppColors.Primary,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDBEAFE),
    onPrimaryContainer = Color(0xFF172554),
    secondary = AppColors.Secondary,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFE0F2FE),
    onSecondaryContainer = Color(0xFF0C4A6E),
    tertiary = AppColors.Success,
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFD1FAE5),
    onTertiaryContainer = Color(0xFF064E3B),
    background = AppColors.Background,
    onBackground = AppColors.Text,
    surface = AppColors.Card,
    onSurface = AppColors.Text,
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = AppColors.Muted,
    outline = AppColors.Border,
    outlineVariant = Color(0xFFE2E8F0),
    error = AppColors.Danger,
    onError = Color.White,
    errorContainer = Color(0xFFFEE2E2),
    onErrorContainer = Color(0xFF7F1D1D),
)

private val DarkScheme = darkColorScheme(
    primary = Color(0xFF60A5FA),
    onPrimary = Color(0xFF0B1220),
    primaryContainer = Color(0xFF1E3A8A),
    onPrimaryContainer = Color(0xFFDBEAFE),
    secondary = Color(0xFF93C5FD),
    onSecondary = Color(0xFF0B1220),
    secondaryContainer = Color(0xFF1E3A8A),
    onSecondaryContainer = Color(0xFFDBEAFE),
    tertiary = Color(0xFF34D399),
    onTertiary = Color(0xFF052E22),
    background = AppColors.DarkBackground,
    onBackground = Color(0xFFE2E8F0),
    surface = AppColors.DarkCard,
    onSurface = Color(0xFFE2E8F0),
    surfaceVariant = Color(0xFF16233A),
    onSurfaceVariant = Color(0xFF94A3B8),
    outline = AppColors.DarkBorder,
    outlineVariant = Color(0xFF1E2C44),
    error = Color(0xFFF87171),
    onError = Color(0xFF450A0A),
    errorContainer = Color(0xFF7F1D1D),
    onErrorContainer = Color(0xFFFEE2E2),
)

private val AppTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 32.sp,
        lineHeight = 38.sp,
    ),
    headlineLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
        lineHeight = 34.sp,
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 30.sp,
    ),
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 18.sp,
        lineHeight = 24.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    titleSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 17.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 15.sp,
    ),
)

private val AppShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

private val ProfessionalGreenLight = lightColorScheme(
    primary = Color(0xFF0F766E),
    onPrimary = Color(0xFFF0FDFA),
    primaryContainer = Color(0xFF134E4A),
    onPrimaryContainer = Color(0xFFCCFBF1),
    secondary = Color(0xFF14B8A6),
    onSecondary = Color(0xFF042F2E),
    secondaryContainer = Color(0xFF115E59),
    onSecondaryContainer = Color(0xFFCCFBF1),
    tertiary = Color(0xFF10B981),
    onTertiary = Color(0xFF022C22),
    tertiaryContainer = Color(0xFF065F46),
    onTertiaryContainer = Color(0xFFD1FAE5),
    background = Color(0xFFF0FDFA),
    onBackground = Color(0xFF134E4A),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF134E4A),
    surfaceVariant = Color(0xFFE0F2F1),
    onSurfaceVariant = Color(0xFF0F766E),
    outline = Color(0xFFB2DFDB),
    outlineVariant = Color(0xFF99F6E4),
    error = Color(0xFFDC2626),
    onError = Color(0xFFFEE2E2),
    errorContainer = Color(0xFFFECACA),
    onErrorContainer = Color(0xFF7F1D1D),
)

private val ProfessionalNavyLight = lightColorScheme(
    primary = Color(0xFF1E3A8A),
    onPrimary = Color(0xFFE0E7FF),
    primaryContainer = Color(0xFF172554),
    onPrimaryContainer = Color(0xFFDBEAFE),
    secondary = Color(0xFF3B82F6),
    onSecondary = Color(0xFFEFF6FF),
    secondaryContainer = Color(0xFF1D4ED8),
    onSecondaryContainer = Color(0xFFDBEAFE),
    tertiary = Color(0xFF0E7490),
    onTertiary = Color(0xFFECFEFF),
    tertiaryContainer = Color(0xFF155E75),
    onTertiaryContainer = Color(0xFFE0F2FE),
    background = Color(0xFFF8FAFC),
    onBackground = Color(0xFF1E293B),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF1E293B),
    surfaceVariant = Color(0xFFF1F5F9),
    onSurfaceVariant = Color(0xFF475569),
    outline = Color(0xFFCBD5E1),
    outlineVariant = Color(0xFFE2E8F0),
    error = Color(0xFFDC2626),
    onError = Color(0xFFFEE2E2),
    errorContainer = Color(0xFFFECACA),
    onErrorContainer = Color(0xFF7F1D1D),
)

private val ProfessionalGreenDark = darkColorScheme(
    primary = Color(0xFF0D9488),
    onPrimary = Color(0xFF042F2E),
    primaryContainer = Color(0xFF134E4A),
    onPrimaryContainer = Color(0xFFCCFBF1),
    secondary = Color(0xFF2DD4BF),
    onSecondary = Color(0xFF042F2E),
    secondaryContainer = Color(0xFF115E59),
    onSecondaryContainer = Color(0xFFCCFBF1),
    tertiary = Color(0xFF14B8A6),
    onTertiary = Color(0xFF042F2E),
    tertiaryContainer = Color(0xFF134E4A),
    onTertiaryContainer = Color(0xFFCCFBF1),
    background = AppColors.DarkBackground,
    onBackground = Color(0xFFE2E8F0),
    surface = AppColors.DarkCard,
    onSurface = Color(0xFFE2E8F0),
    surfaceVariant = Color(0xFF16233A),
    onSurfaceVariant = Color(0xFF94A3B8),
    outline = AppColors.DarkBorder,
    outlineVariant = Color(0xFF1E2C44),
    error = Color(0xFFF87171),
    onError = Color(0xFF450A0A),
    errorContainer = Color(0xFF7F1D1D),
    onErrorContainer = Color(0xFFFEE2E2),
)

private val ProfessionalNavyDark = darkColorScheme(
    primary = Color(0xFF1E40AF),
    onPrimary = Color(0xFFDBEAFE),
    primaryContainer = Color(0xFF172554),
    onPrimaryContainer = Color(0xFFDBEAFE),
    secondary = Color(0xFF60A5FA),
    onSecondary = Color(0xFF0B1220),
    secondaryContainer = Color(0xFF1E3A8A),
    onSecondaryContainer = Color(0xFFDBEAFE),
    tertiary = Color(0xFF0891B2),
    onTertiary = Color(0xFFECFEFF),
    tertiaryContainer = Color(0xFF155E75),
    onTertiaryContainer = Color(0xFFE0F2FE),
    background = AppColors.DarkBackground,
    onBackground = Color(0xFFE2E8F0),
    surface = AppColors.DarkCard,
    onSurface = Color(0xFFE2E8F0),
    surfaceVariant = Color(0xFF16233A),
    onSurfaceVariant = Color(0xFF94A3B8),
    outline = AppColors.DarkBorder,
    outlineVariant = Color(0xFF1E2C44),
    error = Color(0xFFF87171),
    onError = Color(0xFF450A0A),
    errorContainer = Color(0xFF7F1D1D),
    onErrorContainer = Color(0xFFFEE2E2),
)

/**
 * One selectable accent: the name stored in preferences and the colour the
 * settings swatch shows. The first three are the original hand-tuned themes;
 * the rest are shaded from their single colour at runtime.
 */
data class AccentColor(val name: String, val swatch: Long)

/** Every colour the Appearance section offers. */
val AccentColors: List<AccentColor> = listOf(
    AccentColor("Professional Green", 0xFF0F766E),
    AccentColor("Professional Navy", 0xFF1E3A8A),
    AccentColor("Default Blue", 0xFF2563EB),
    AccentColor("Royal Purple", 0xFF7C3AED),
    AccentColor("Indigo", 0xFF4F46E5),
    AccentColor("Sky Blue", 0xFF0284C7),
    AccentColor("Cyan", 0xFF0891B2),
    AccentColor("Teal", 0xFF0D9488),
    AccentColor("Emerald", 0xFF059669),
    AccentColor("Lime", 0xFF65A30D),
    AccentColor("Amber", 0xFFD97706),
    AccentColor("Orange", 0xFFEA580C),
    AccentColor("Crimson", 0xFFDC2626),
    AccentColor("Rose", 0xFFE11D48),
    AccentColor("Pink", 0xFFEC4899),
    AccentColor("Fuchsia", 0xFFD946EF),
    AccentColor("Gold", 0xFFCA8A04),
    AccentColor("Coffee", 0xFF92400E),
    AccentColor("Slate", 0xFF475569),
    AccentColor("Charcoal", 0xFF334155),
)

/** `base` pulled toward white (t > 0) or black (t < 0), t in 0..1. */
private fun shade(base: Color, t: Float): Color =
    if (t >= 0f) lerp(base, Color.White, t) else lerp(base, Color.Black, -t)

/** Readable text on top of `color`: dark ink on pale fills, white on deep. */
private fun textOn(color: Color): Color =
    if (color.luminance() > 0.45f) Color(0xFF111827) else Color.White

/**
 * A complete light scheme for any accent. Containers and outlines are tints
 * of the one colour so buttons, chips and highlights all agree, while text,
 * backgrounds and error states stay close to the defaults for legibility.
 */
private fun accentLight(base: Color): ColorScheme {
    val primary = base
    val secondary = shade(base, 0.25f)
    val tertiary = shade(base, 0.45f)
    return lightColorScheme(
        primary = primary,
        onPrimary = textOn(primary),
        primaryContainer = shade(base, 0.84f),
        onPrimaryContainer = shade(base, -0.55f),
        secondary = secondary,
        onSecondary = textOn(secondary),
        secondaryContainer = shade(base, 0.88f),
        onSecondaryContainer = shade(base, -0.5f),
        tertiary = tertiary,
        onTertiary = textOn(tertiary),
        tertiaryContainer = shade(base, 0.8f),
        onTertiaryContainer = shade(base, -0.5f),
        background = shade(base, 0.97f),
        onBackground = shade(base, -0.75f),
        surface = Color.White,
        onSurface = shade(base, -0.75f),
        surfaceVariant = shade(base, 0.93f),
        onSurfaceVariant = shade(base, -0.55f),
        outline = shade(base, 0.72f),
        outlineVariant = shade(base, 0.87f),
        error = Color(0xFFDC2626),
        onError = Color.White,
        errorContainer = Color(0xFFFECACA),
        onErrorContainer = Color(0xFF7F1D1D),
    )
}

/** The dark counterpart: the accent brightens to read on near-black surfaces. */
private fun accentDark(base: Color): ColorScheme {
    val primary = shade(base, 0.35f)
    val secondary = shade(base, 0.5f)
    val tertiary = shade(base, 0.2f)
    return darkColorScheme(
        primary = primary,
        onPrimary = textOn(primary),
        primaryContainer = shade(base, -0.45f),
        onPrimaryContainer = shade(base, 0.8f),
        secondary = secondary,
        onSecondary = textOn(secondary),
        secondaryContainer = shade(base, -0.5f),
        onSecondaryContainer = shade(base, 0.8f),
        tertiary = tertiary,
        onTertiary = textOn(tertiary),
        tertiaryContainer = shade(base, -0.45f),
        onTertiaryContainer = shade(base, 0.8f),
        background = AppColors.DarkBackground,
        onBackground = Color(0xFFE2E8F0),
        surface = AppColors.DarkCard,
        onSurface = Color(0xFFE2E8F0),
        surfaceVariant = Color(0xFF16233A),
        onSurfaceVariant = Color(0xFF94A3B8),
        outline = AppColors.DarkBorder,
        outlineVariant = Color(0xFF1E2C44),
        error = Color(0xFFF87171),
        onError = Color(0xFF450A0A),
        errorContainer = Color(0xFF7F1D1D),
        onErrorContainer = Color(0xFFFEE2E2),
    )
}

@Composable
fun SchoolTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    accentName: String = "Professional Green",
    content: @Composable () -> Unit,
) {
    val colorScheme = when (accentName) {
        "Professional Green" -> if (darkTheme) ProfessionalGreenDark else ProfessionalGreenLight
        "Professional Navy" -> if (darkTheme) ProfessionalNavyDark else ProfessionalNavyLight
        "Default Blue" -> if (darkTheme) DarkScheme else LightScheme
        else -> {
            // Any other accent is described by one colour and shaded from it.
            val base = Color(
                AccentColors.firstOrNull { it.name == accentName }?.swatch ?: 0xFF2563EB,
            )
            if (darkTheme) accentDark(base) else accentLight(base)
        }
    }
    MaterialTheme(
        colorScheme = colorScheme,
        typography = AppTypography,
        shapes = AppShapes,
        content = content,
    )
}
