package np.schoolsoftware.erp.features.ai

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AddComment
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Send
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.InlineNotice
import np.schoolsoftware.erp.core.ui.rememberApiState

private data class ChatMessage(
    val fromUser: Boolean,
    val text: String,
    val error: Boolean = false,
)

@Composable
fun AiChatScreen(onBack: (() -> Unit)?) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()
    val messages = remember { mutableStateListOf(
        ChatMessage(
            fromUser = false,
            text = "Namaste ${app.session.displayName.firstWord()}! I can help with students, fees, attendance, exams, reports and school operations. What would you like to know?",
        ),
    ) }
    var input by remember { mutableStateOf("") }
    var conversationId by remember { mutableStateOf<String?>(null) }
    var sending by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val listState = rememberLazyListState()

    val promptsState = rememberApiState("ai-prompts-${app.session.role}") {
        val element = app.api.get("ai/conversations/suggested_prompts/")
        ((element as? JsonArray)?.mapNotNull { item ->
            (item as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotBlank() }
        } ?: emptyList()).take(8)
    }

    fun send(message: String = input) {
        val text = message.trim()
        if (text.isBlank() || sending) return
        input = ""
        error = null
        messages.add(ChatMessage(fromUser = true, text = text))
        sending = true
        scope.launch {
            try {
                val body = buildJsonObject {
                    put("message", text)
                    conversationId?.let { put("conversation_id", it) }
                }
                val response = app.api.post("ai/conversations/chat/", body).asObjectOrNull()
                val reply = response?.str("response").orEmpty().ifBlank {
                    "The assistant did not return a response."
                }
                conversationId = response?.str("conversation_id")?.takeIf { it.isNotBlank() }
                val toolCalls = response?.get("tool_calls")?.let { element ->
                    (element as? JsonArray)?.mapNotNull { call ->
                        (call as? JsonObject)?.str("name")?.takeIf { it.isNotBlank() }
                    }.orEmpty()
                }.orEmpty()
                val suffix = if (toolCalls.isNotEmpty()) {
                    "\n\nTools used: ${toolCalls.joinToString(", ")}"
                } else {
                    ""
                }
                messages.add(
                    ChatMessage(
                        fromUser = false,
                        text = reply + suffix,
                        error = response?.get("error")?.toString() == "true",
                    ),
                )
            } catch (t: Throwable) {
                error = t.message ?: "Could not reach the AI assistant."
                messages.add(
                    ChatMessage(
                        fromUser = false,
                        text = error.orEmpty(),
                        error = true,
                    ),
                )
            } finally {
                sending = false
            }
        }
    }

    LaunchedEffect(messages.size, sending) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.lastIndex)
        }
    }

    AppScaffold(
        title = "AI assistant",
        subtitle = "School data, answers and actions",
        onBack = onBack,
        actions = {
            IconButton(onClick = {
                if (!sending) {
                    messages.clear()
                    conversationId = null
                    messages.add(ChatMessage(false, "New conversation started. How can I help?"))
                }
            }) {
                Icon(Icons.Outlined.AddComment, contentDescription = "New conversation")
            }
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .imePadding(),
        ) {
            LazyColumn(
                state = listState,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                items(messages) { message ->
                    ChatBubble(message)
                }
                if (sending) {
                    item {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.padding(start = 6.dp),
                        ) {
                            CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(16.dp))
                            Text(
                                "Thinking…",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }

            if (messages.size <= 2 && promptsState.data?.isNotEmpty() == true) {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(7.dp),
                ) {
                    items(promptsState.data.orEmpty()) { prompt ->
                        Surface(
                            onClick = { send(prompt) },
                            shape = RoundedCornerShape(50),
                            color = MaterialTheme.colorScheme.primary.copy(alpha = 0.09f),
                            contentColor = MaterialTheme.colorScheme.primary,
                        ) {
                            Text(
                                prompt,
                                style = MaterialTheme.typography.labelSmall,
                                modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp),
                                maxLines = 1,
                            )
                        }
                    }
                }
            }

            if (error != null) {
                InlineNotice(error.orEmpty(), isError = true, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalAlignment = Alignment.Bottom,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedTextField(
                    value = input,
                    onValueChange = { input = it },
                    modifier = Modifier.weight(1f),
                    placeholder = { Text("Ask about your school…") },
                    minLines = 1,
                    maxLines = 4,
                    shape = RoundedCornerShape(18.dp),
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                    keyboardActions = KeyboardActions(onSend = { send() }),
                )
                Surface(
                    onClick = { send() },
                    enabled = input.isNotBlank() && !sending,
                    shape = RoundedCornerShape(16.dp),
                    color = if (input.isNotBlank() && !sending) {
                        MaterialTheme.colorScheme.primary
                    } else {
                        MaterialTheme.colorScheme.surfaceVariant
                    },
                    contentColor = if (input.isNotBlank() && !sending) {
                        MaterialTheme.colorScheme.onPrimary
                    } else {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    },
                ) {
                    Box(
                        modifier = Modifier.size(52.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.Outlined.Send, contentDescription = "Send")
                    }
                }
            }
        }
    }
}

@Composable
private fun ChatBubble(message: ChatMessage) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = if (message.fromUser) Arrangement.End else Arrangement.Start,
    ) {
        if (!message.fromUser) {
            Surface(
                modifier = Modifier.padding(top = 3.dp),
                shape = RoundedCornerShape(10.dp),
                color = AppColors.Primary.copy(alpha = 0.12f),
            ) {
                Icon(
                    Icons.Outlined.AutoAwesome,
                    contentDescription = null,
                    tint = AppColors.Primary,
                    modifier = Modifier.padding(7.dp).size(17.dp),
                )
            }
            Spacer(Modifier.size(7.dp))
        }
        Surface(
            modifier = Modifier.widthIn(max = 310.dp),
            shape = RoundedCornerShape(
                topStart = 16.dp,
                topEnd = 16.dp,
                bottomStart = if (message.fromUser) 16.dp else 4.dp,
                bottomEnd = if (message.fromUser) 4.dp else 16.dp,
            ),
            color = when {
                message.error -> MaterialTheme.colorScheme.errorContainer
                message.fromUser -> MaterialTheme.colorScheme.primary
                else -> MaterialTheme.colorScheme.surface
            },
            contentColor = when {
                message.error -> MaterialTheme.colorScheme.onErrorContainer
                message.fromUser -> MaterialTheme.colorScheme.onPrimary
                else -> MaterialTheme.colorScheme.onSurface
            },
            border = if (!message.fromUser && !message.error) {
                androidx.compose.foundation.BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
            } else {
                null
            },
        ) {
            Text(
                text = message.text.cleanAssistantText(),
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.padding(horizontal = 13.dp, vertical = 10.dp),
            )
        }
    }
}

private fun String.firstWord(): String = trim().split(" ").firstOrNull().orEmpty().ifBlank { this }

/**
 * The API returns Markdown-ish text that sometimes carries HTML-escaped
 * newlines. Compose renders plain text, so decode the entities and strip the
 * lightweight markup instead of showing `&#10;` and `**` to the user.
 */
private fun String.cleanAssistantText(): String = this
    .replace("&#10;", "\n")
    .replace("&#13;", "")
    .replace("&#9;", "\t")
    .replace("&quot;", "\"")
    .replace("&#39;", "'")
    .replace("&lt;", "<")
    .replace("&gt;", ">")
    .replace("&amp;", "&")
    .replace(Regex("(?m)^#{1,6}\\s*"), "")
    .replace(Regex("\\*\\*([^*]+)\\*\\*"), "$1")
    .replace(Regex("(?m)^_([^_\\n]+)_$"), "$1")
    .replace(Regex("(?m)^([-*])\\s+"), "• ")
