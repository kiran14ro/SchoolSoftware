package np.schoolsoftware.erp.core.update

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import np.schoolsoftware.erp.BuildConfig
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

/**
 * Checks a version manifest served by the SchoolSoftware backend and, when a
 * newer APK is published, downloads it and hands it to the system installer.
 * Play Store is not involved, so the user must allow "install unknown apps"
 * once for this app (the updater opens that setting automatically).
 */
class AppUpdater(private val context: Context) {

    data class Info(val versionCode: Int, val versionName: String, val apkUrl: String)

    private val client = OkHttpClient.Builder()
        .connectTimeout(60, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .build()
    private val json = Json { ignoreUnknownKeys = true }

    suspend fun check(serverUrl: String): Info? = withContext(Dispatchers.IO) {
        try {
            val base = serverUrl.substringBefore("/api/").trimEnd('/')
            val request = Request.Builder().url("$base/static/app_version.json").build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@withContext null
                val body = response.body?.string() ?: return@withContext null
                val obj = json.parseToJsonElement(body).jsonObject
                val code = obj["versionCode"]?.jsonPrimitive?.intOrNull ?: return@withContext null
                if (code <= BuildConfig.VERSION_CODE) return@withContext null
                val name = obj["versionName"]?.jsonPrimitive?.content ?: "New version"
                val apk = obj["apkUrl"]?.jsonPrimitive?.content ?: "/static/SchoolSoftware.apk"
                val url = if (apk.startsWith("http", true)) apk else "$base$apk"
                Info(code, name, url)
            }
        } catch (t: Throwable) {
            Log.w("AppUpdater", "Version check failed", t)
            null
        }
    }

    suspend fun downloadAndInstall(info: Info): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val file = File(context.cacheDir, "SchoolSoftware-update.apk")
            val request = Request.Builder().url(info.apkUrl).build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    return@withContext Result.failure(Exception("Download failed (${response.code})"))
                }
                val source = response.body?.byteStream()
                    ?: return@withContext Result.failure(Exception("Empty download"))
                FileOutputStream(file).use { output -> source.copyTo(output) }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                !context.packageManager.canRequestPackageInstalls()
            ) {
                val settings = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${context.packageName}"),
                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(settings)
                return@withContext Result.success(Unit)
            }
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                file,
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            Result.success(Unit)
        } catch (t: Throwable) {
            Log.w("AppUpdater", "Install failed", t)
            Result.failure(t)
        }
    }
}
