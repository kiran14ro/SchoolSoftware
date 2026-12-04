package np.schoolsoftware.erp.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue

class ApiState<T> {
    var data by mutableStateOf<T?>(null)
        internal set
    var loading by mutableStateOf(true)
        internal set
    var error by mutableStateOf<String?>(null)
        internal set
    var reloadKey by mutableIntStateOf(0)
        private set

    fun reload() {
        reloadKey += 1
    }
}

@Composable
fun <T> rememberApiState(
    key: Any? = Unit,
    load: suspend () -> T,
): ApiState<T> {
    val state = remember(key) { ApiState<T>() }
    LaunchedEffect(key, state.reloadKey) {
        state.loading = true
        state.error = null
        try {
            state.data = load()
        } catch (t: Throwable) {
            state.error = t.message?.takeIf { it.isNotBlank() } ?: "Something went wrong."
        } finally {
            state.loading = false
        }
    }
    return state
}
