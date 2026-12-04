package np.schoolsoftware.erp.features.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.BrandMark
import np.schoolsoftware.erp.core.update.AppUpdater

@Composable
fun AppRoot() {
    val app = LocalApp.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val updater = remember { AppUpdater(context.applicationContext) }
    var checking by remember { mutableStateOf(true) }
    var updateInfo by remember { mutableStateOf<AppUpdater.Info?>(null) }
    var updateMessage by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        app.session.restoreSession()
        val info = withContext(Dispatchers.IO) { updater.check(app.session.serverUrl) }
        if (info != null) updateInfo = info
        delay(220)
        checking = false
    }

    when {
        checking -> SplashScreen()
        !app.session.isAuthenticated -> LoginScreen()
        else -> AppShell()
    }

    updateInfo?.let { info ->
        AlertDialog(
            onDismissRequest = { updateInfo = null },
            title = { Text("Update available") },
            text = { Text("Version ${info.versionName} is ready. Download and install it now?") },
            confirmButton = {
                Button(onClick = {
                    updateInfo = null
                    scope.launch {
                        val result = updater.downloadAndInstall(info)
                        if (result.isFailure) {
                            updateMessage = result.exceptionOrNull()?.message ?: "Install failed"
                        }
                    }
                }) { Text("Update") }
            },
            dismissButton = {
                TextButton(onClick = { updateInfo = null }) { Text("Later") }
            },
        )
    }

    updateMessage?.let { message ->
        AlertDialog(
            onDismissRequest = { updateMessage = null },
            title = { Text("Update") },
            text = { Text(message) },
            confirmButton = { TextButton(onClick = { updateMessage = null }) { Text("OK") } },
        )
    }
}

@Composable
private fun SplashScreen() {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(AppColors.PrimaryDark, AppColors.Primary, AppColors.Secondary),
                ),
            ),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(84.dp)
                    .background(Color.White, RoundedCornerShape(26.dp)),
                contentAlignment = Alignment.Center,
            ) {
                BrandMark(size = 62)
            }
            Text(
                text = "SchoolSoftware",
                style = MaterialTheme.typography.headlineMedium,
                color = Color.White,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = "Complete school ERP, in your pocket",
                style = MaterialTheme.typography.bodyMedium,
                color = Color.White.copy(alpha = 0.82f),
            )
            Spacer(Modifier.height(8.dp))
            CircularProgressIndicator(
                color = Color.White,
                strokeWidth = 3.dp,
                modifier = Modifier.size(28.dp),
            )
        }
    }
}
