package np.schoolsoftware.erp.features.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CloudDone
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Logout
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.outlined.Sync
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.BuildConfig
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.data.AppPreferences
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AccentColors
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.FormField
import np.schoolsoftware.erp.core.ui.InfoRow
import np.schoolsoftware.erp.core.ui.InlineNotice
import np.schoolsoftware.erp.core.ui.SectionTitle

@Composable
fun SettingsScreen(onBack: (() -> Unit)?) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()
    val user = app.session.user

    var serverUrl by remember { mutableStateOf(app.session.serverUrl) }
    var testing by remember { mutableStateOf(false) }
    var testMessage by remember { mutableStateOf<String?>(null) }
    var testFailed by remember { mutableStateOf(false) }

    var fullName by remember(user) { mutableStateOf(user?.firstNonBlank("full_name", "username").orEmpty()) }
    var email by remember(user) { mutableStateOf(user?.str("email").orEmpty()) }
    var phone by remember(user) { mutableStateOf(user?.str("phone").orEmpty()) }
    var address by remember(user) { mutableStateOf(user?.str("address").orEmpty()) }
    var savingProfile by remember { mutableStateOf(false) }
    var profileMessage by remember { mutableStateOf<String?>(null) }
    var profileFailed by remember { mutableStateOf(false) }

    var oldPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var changingPassword by remember { mutableStateOf(false) }
    var passwordMessage by remember { mutableStateOf<String?>(null) }
    var passwordFailed by remember { mutableStateOf(false) }

    var refreshing by remember { mutableStateOf(false) }
    var sessionMessage by remember { mutableStateOf<String?>(null) }
    var confirmLogout by remember { mutableStateOf(false) }

    LaunchedEffect(app.session.serverUrl) {
        serverUrl = app.session.serverUrl
    }

    fun testConnection() {
        if (testing) return
        testing = true
        testMessage = null
        testFailed = false
        scope.launch {
            try {
                val message = app.api.testServer(serverUrl)
                testMessage = message
                testFailed = false
            } catch (t: Throwable) {
                testMessage = t.message ?: "Could not reach the server."
                testFailed = true
            } finally {
                testing = false
            }
        }
    }

    fun saveServerUrl() {
        app.session.updateServerUrl(serverUrl)
        serverUrl = app.session.serverUrl
        testMessage = "Server address saved. Sign in again if the session belongs to another server."
        testFailed = false
    }

    fun saveProfile() {
        if (savingProfile) return
        savingProfile = true
        profileMessage = null
        profileFailed = false
        scope.launch {
            try {
                val parts = fullName.trim().split(" ", limit = 2)
                val body = buildJsonObject {
                    put("first_name", parts.getOrNull(0).orEmpty())
                    put("last_name", parts.getOrNull(1).orEmpty())
                    put("email", email.trim())
                    put("phone", phone.trim())
                    put("address", address.trim())
                }
                val updated = app.api.patch("auth/profile/", body).asObjectOrNull()
                if (updated != null) app.session.updateProfile(updated)
                profileMessage = "Profile updated."
                profileFailed = false
            } catch (t: Throwable) {
                profileMessage = t.message ?: "Could not update the profile."
                profileFailed = true
            } finally {
                savingProfile = false
            }
        }
    }

    fun changePassword() {
        if (changingPassword) return
        if (oldPassword.isBlank() || newPassword.length < 6) {
            passwordMessage = "Enter the current password and a new password of at least 6 characters."
            passwordFailed = true
            return
        }
        changingPassword = true
        passwordMessage = null
        passwordFailed = false
        scope.launch {
            try {
                app.api.post(
                    "auth/change-password/",
                    buildJsonObject {
                        put("old_password", oldPassword)
                        put("new_password", newPassword)
                    },
                )
                passwordMessage = "Password changed. Use the new password next time you sign in."
                passwordFailed = false
                oldPassword = ""
                newPassword = ""
            } catch (t: Throwable) {
                passwordMessage = t.message ?: "Could not change the password."
                passwordFailed = true
            } finally {
                changingPassword = false
            }
        }
    }

    fun refreshSession() {
        if (refreshing) return
        refreshing = true
        sessionMessage = null
        scope.launch {
            try {
                app.session.restoreSession()
                sessionMessage = if (app.session.isAuthenticated) {
                    "Session refreshed."
                } else {
                    "Session expired. Please sign in again."
                }
            } catch (t: Throwable) {
                sessionMessage = t.message ?: "Could not refresh the session."
            } finally {
                refreshing = false
            }
        }
    }

    AppScaffold(
        title = "Settings",
        subtitle = "Profile, server and security",
        onBack = onBack,
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                SectionTitle("Account")
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                Icons.Outlined.Person,
                                contentDescription = null,
                                tint = AppColors.Primary,
                            )
                            Text(
                                text = "  ${app.session.displayName}",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        InfoRow(label = "Username", value = app.session.username)
                        InfoRow(label = "Role", value = app.session.roleLabel)
                        InfoRow(label = "Email", value = app.session.email)
                        InfoRow(label = "Phone", value = app.session.phone)
                    }
                }
            }

            item {
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        SectionTitle("Edit profile")
                        FormField(label = "Full name", value = fullName, onValueChange = { fullName = it })
                        FormField(
                            label = "Email",
                            value = email,
                            onValueChange = { email = it },
                            keyboardType = KeyboardType.Email,
                        )
                        FormField(
                            label = "Phone",
                            value = phone,
                            onValueChange = { phone = it },
                            keyboardType = KeyboardType.Phone,
                        )
                        FormField(label = "Address", value = address, onValueChange = { address = it })
                        if (profileMessage != null) {
                            InlineNotice(profileMessage.orEmpty(), isError = profileFailed)
                        }
                        OutlinedButton(
                            onClick = { saveProfile() },
                            enabled = !savingProfile,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(if (savingProfile) "Saving…" else "Save profile")
                        }
                    }
                }
            }

            item {
                SectionTitle("Server")
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        FormField(
                            label = "Backend API URL",
                            value = serverUrl,
                            onValueChange = { serverUrl = it },
                            keyboardType = KeyboardType.Uri,
                            placeholder = "http://10.0.2.2:8000/api/",
                        )
                        Text(
                            text = "Use 10.0.2.2 for the Android emulator, or the LAN IP of the " +
                                "machine running the backend for a physical device. The address is " +
                                "normalised to end with /api/.",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        if (testMessage != null) {
                            InlineNotice(testMessage.orEmpty(), isError = testFailed)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            OutlinedButton(
                                onClick = { testConnection() },
                                enabled = !testing,
                                modifier = Modifier.weight(1f),
                            ) {
                                Icon(
                                    Icons.Outlined.CloudDone,
                                    contentDescription = null,
                                    modifier = Modifier.padding(end = 6.dp),
                                )
                                Text(if (testing) "Testing…" else "Test")
                            }
                            OutlinedButton(
                                onClick = { saveServerUrl() },
                                modifier = Modifier.weight(1f),
                            ) {
                                Icon(
                                    Icons.Outlined.School,
                                    contentDescription = null,
                                    modifier = Modifier.padding(end = 6.dp),
                                )
                                Text("Save URL")
                            }
                        }
                        Text(
                            text = "Media base: ${app.preferences.mediaBaseUrl()}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }

            item {
                SectionTitle("Appearance")
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            text = "App colour",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                        )
                        // Compact grid of colour chips — tap to apply.
                        // Bounded height: an unbounded LazyVerticalGrid inside
                        // this screen's LazyColumn crashes with infinite-height
                        // constraints (same class of bug as the v27 list fix).
                        LazyVerticalGrid(
                            columns = GridCells.Adaptive(80.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.heightIn(max = 560.dp),
                        ) {
                            items(AccentColors) { option ->
                                val swatch = Color(option.swatch)
                                val isSelected = app.themeNameState.value == option.name
                                Column(
                                    modifier = Modifier
                                        .clickable {
                                            app.themeNameState.value = option.name
                                            app.preferences.themeName = option.name
                                        }
                                        .size(72.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally,
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(32.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(swatch)
                                            .border(
                                                if (isSelected) 2.dp else 0.dp,
                                                MaterialTheme.colorScheme.onSurface,
                                                RoundedCornerShape(10.dp),
                                            ),
                                    )
                                    Text(
                                        text = option.name,
                                        style = MaterialTheme.typography.labelSmall,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        color = if (isSelected) MaterialTheme.colorScheme.primary
                                        else MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                        Text(
                            text = "Applied: ${app.themeNameState.value}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            item {
                SectionTitle("Security")
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                Icons.Outlined.Lock,
                                contentDescription = null,
                                tint = AppColors.Primary,
                            )
                            Text(
                                text = "  Change password",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        FormField(
                            label = "Current password",
                            value = oldPassword,
                            onValueChange = { oldPassword = it },
                            keyboardType = KeyboardType.Password,
                        )
                        FormField(
                            label = "New password",
                            value = newPassword,
                            onValueChange = { newPassword = it },
                            keyboardType = KeyboardType.Password,
                        )
                        if (passwordMessage != null) {
                            InlineNotice(passwordMessage.orEmpty(), isError = passwordFailed)
                        }
                        OutlinedButton(
                            onClick = { changePassword() },
                            enabled = !changingPassword,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(if (changingPassword) "Changing…" else "Change password")
                        }
                    }
                }
            }

            item {
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                Icons.Outlined.Sync,
                                contentDescription = null,
                                tint = AppColors.Primary,
                            )
                            Text(
                                text = "  Session",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        if (sessionMessage != null) {
                            InlineNotice(sessionMessage.orEmpty())
                        }
                        OutlinedButton(
                            onClick = { refreshSession() },
                            enabled = !refreshing,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(if (refreshing) "Refreshing…" else "Refresh session")
                        }
                        OutlinedButton(
                            onClick = { confirmLogout = true },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Icon(
                                Icons.Outlined.Logout,
                                contentDescription = null,
                                modifier = Modifier.padding(end = 6.dp),
                                tint = AppColors.Danger,
                            )
                            Text("Sign out", color = AppColors.Danger)
                        }
                    }
                }
            }

            item {
                SectionTitle("About")
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        InfoRow(label = "Application", value = "SchoolSoftware ERP")
                        InfoRow(label = "Version", value = "${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})")
                        InfoRow(label = "Client platform", value = "Native Android")
                        InfoRow(
                            label = "Default API",
                            value = AppPreferences.normalizeServerUrl(BuildConfig.DEFAULT_SERVER_URL),
                        )
                        val profile: JsonObject? = user
                        if (profile != null) {
                            InfoRow(label = "Account ID", value = profile.str("id"))
                        }
                    }
                }
            }
        }
    }

    if (confirmLogout) {
        AlertDialog(
            onDismissRequest = { confirmLogout = false },
            title = { Text("Sign out?") },
            text = { Text("You will need to sign in again to use the app.") },
            confirmButton = {
                TextButton(onClick = {
                    confirmLogout = false
                    app.session.logout()
                }) {
                    Text("Sign out", color = AppColors.Danger)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmLogout = false }) { Text("Cancel") }
            },
        )
    }
}
