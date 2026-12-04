package np.schoolsoftware.erp.features.fees

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material3.Icon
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import np.schoolsoftware.erp.core.LocalApp
import np.schoolsoftware.erp.core.model.arr
import np.schoolsoftware.erp.core.model.asObjectOrNull
import np.schoolsoftware.erp.core.model.firstNonBlank
import np.schoolsoftware.erp.core.model.formatMoney
import np.schoolsoftware.erp.core.model.money
import np.schoolsoftware.erp.core.model.NepaliDates
import np.schoolsoftware.erp.core.model.number
import np.schoolsoftware.erp.core.model.str
import np.schoolsoftware.erp.core.ui.AppCard
import np.schoolsoftware.erp.core.ui.AppColors
import np.schoolsoftware.erp.core.ui.AppScaffold
import np.schoolsoftware.erp.core.ui.AppSearchField
import np.schoolsoftware.erp.core.ui.EmptyState
import np.schoolsoftware.erp.core.ui.FormField
import np.schoolsoftware.erp.core.ui.InfoRow
import np.schoolsoftware.erp.core.ui.InlineNotice
import np.schoolsoftware.erp.core.ui.LoadingState
import np.schoolsoftware.erp.core.ui.SelectField
import np.schoolsoftware.erp.core.ui.StatusPill
import np.schoolsoftware.erp.features.common.LookupOption
import np.schoolsoftware.erp.features.common.academicYearOptions
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

private val PAYMENT_MODES = listOf(
    "cash" to "Cash",
    "bank" to "Bank transfer",
    "cheque" to "Cheque",
    "esewa" to "eSewa",
    "khalti" to "Khalti",
    "fonepay" to "FonePay",
    "ime_pay" to "IME Pay",
    "connect_ips" to "ConnectIPS",
    "qr" to "QR payment",
    "other" to "Other",
)

@Composable
fun FeeCollectionScreen(onBack: () -> Unit) {
    val app = LocalApp.current
    val scope = rememberCoroutineScope()

    var academicYears by remember { mutableStateOf<List<LookupOption>>(emptyList()) }
    var academicYear by remember { mutableStateOf<LookupOption?>(null) }
    var search by remember { mutableStateOf("") }
    var results by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var searching by remember { mutableStateOf(false) }

    var student by remember { mutableStateOf<JsonObject?>(null) }
    var invoices by remember { mutableStateOf<List<JsonObject>>(emptyList()) }
    var loadingInvoices by remember { mutableStateOf(false) }

    var amount by remember { mutableStateOf("") }
    var paymentMode by remember { mutableStateOf("cash") }
    var date by remember { mutableStateOf(SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())) }
    var dateBs by remember { mutableStateOf(NepaliDates.fromAd(date)) }
    var transactionId by remember { mutableStateOf("") }
    var discount by remember { mutableStateOf("") }
    var fine by remember { mutableStateOf("") }
    var remarks by remember { mutableStateOf("") }
    var idempotencyKey by remember { mutableStateOf(UUID.randomUUID().toString()) }

    var saving by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var receipt by remember { mutableStateOf<JsonObject?>(null) }

    LaunchedEffect(Unit) {
        try {
            academicYears = app.api.academicYearOptions()
            academicYear = academicYears.firstOrNull { it.isCurrent } ?: academicYears.firstOrNull()
        } catch (t: Throwable) {
            error = t.message ?: "Could not load academic years."
        }
    }

    LaunchedEffect(search, academicYear?.id) {
        if (search.trim().length < 2) {
            results = emptyList()
            return@LaunchedEffect
        }
        searching = true
        delay(350)
        try {
            val query = linkedMapOf("is_active" to "true")
            if (!academicYear?.id.isNullOrBlank()) query["academic_year"] = academicYear?.id.orEmpty()
            results = app.api.getPage("students/", pageSize = 30, search = search.trim(), query = query).items
        } catch (t: Throwable) {
            error = t.message ?: "Could not search students."
        } finally {
            searching = false
        }
    }

    LaunchedEffect(student?.str("id"), academicYear?.id) {
        val studentId = student?.str("id") ?: run {
            invoices = emptyList()
            return@LaunchedEffect
        }
        val yearId = academicYear?.id.orEmpty()
        loadingInvoices = true
        error = null
        receipt = null
        notice = null
        try {
            val query = linkedMapOf("student" to studentId, "page_size" to "100")
            if (yearId.isNotBlank()) query["academic_year"] = yearId
            invoices = app.api.getPage("fees/invoices/", pageSize = 100, query = query).items
                .filter { it.number("balance") > 0 || it.str("status").equals("unpaid", true) }
            amount = formatOutstanding(invoices).takeIf { it > 0 }?.let { trimMoney(it) }.orEmpty()
        } catch (t: Throwable) {
            error = t.message ?: "Could not load the student's invoices."
            invoices = emptyList()
        } finally {
            loadingInvoices = false
        }
    }

    fun selectStudent(item: JsonObject) {
        student = item
        search = item.firstNonBlank("full_name", "first_name")
        results = emptyList()
        notice = null
        receipt = null
    }

    fun clearStudent() {
        student = null
        invoices = emptyList()
        amount = ""
        notice = null
        receipt = null
        search = ""
    }

    fun save() {
        val currentStudent = student ?: return
        val currentYear = academicYear ?: return
        val value = amount.trim().toDoubleOrNull() ?: 0.0
        if (value <= 0) {
            error = "Enter a payment amount greater than zero."
            return
        }
        saving = true
        error = null
        notice = null
        receipt = null
        scope.launch {
            try {
                val invoiceItems = JsonArray(
                    invoices.flatMap { invoice ->
                        invoice.arr("items").mapNotNull { element ->
                            val item = element.asObjectOrNull() ?: return@mapNotNull null
                            if (item.number("balance") <= 0) return@mapNotNull null
                            val invoiceId = invoice.str("id").toIntOrNull() ?: return@mapNotNull null
                            val feeHeadId = item.str("fee_head").toIntOrNull() ?: return@mapNotNull null
                            buildJsonObject {
                                put("invoice_id", invoiceId)
                                put("fee_head_id", feeHeadId)
                                put("month", item.str("month"))
                            }
                        }
                    },
                )
                val body = buildJsonObject {
                    put("student_id", currentStudent.str("id").toIntOrNull() ?: 0)
                    put("academic_year_id", currentYear.id.toIntOrNull() ?: 0)
                    put("date", date)
                    if (dateBs.isNotBlank()) put("date_bs", dateBs)
                    put("amount", value)
                    put("payment_mode", paymentMode)
                    put("transaction_id", transactionId.trim())
                    put("discount", discount.trim().toDoubleOrNull() ?: 0.0)
                    put("fine", fine.trim().toDoubleOrNull() ?: 0.0)
                    put("remarks", remarks.trim())
                    put("idempotency_key", idempotencyKey)
                    put("invoice_items", invoiceItems)
                }
                val response = app.api.post("payments/record/", body).asObjectOrNull()
                receipt = response?.get("receipt").asObjectOrNull()
                notice = "Payment ${response?.str("payment_no").orEmpty()} recorded."
                idempotencyKey = UUID.randomUUID().toString()
                amount = ""
                transactionId = ""
                discount = ""
                fine = ""
                remarks = ""
                // Refresh dues so the cashier sees the reduced balance.
                val query = linkedMapOf(
                    "student" to currentStudent.str("id"),
                    "page_size" to "100",
                )
                currentYear.id.takeIf { it.isNotBlank() }?.let { query["academic_year"] = it }
                invoices = app.api.getPage("fees/invoices/", pageSize = 100, query = query).items
                    .filter { it.number("balance") > 0 || it.str("status").equals("unpaid", true) }
            } catch (t: Throwable) {
                error = t.message ?: "Could not record the payment."
            } finally {
                saving = false
            }
        }
    }

    val outstanding = formatOutstanding(invoices)

    AppScaffold(
        title = "Fee collection",
        subtitle = "Record a student payment",
        onBack = onBack,
        actions = {
            if (student != null) {
                TextButton(onClick = { save() }, enabled = !saving && amount.isNotBlank()) {
                    Text(if (saving) "Saving…" else "Collect")
                }
            }
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item {
                SelectField(
                    label = "Academic year",
                    selectedLabel = academicYear?.label.orEmpty(),
                    options = academicYears.map { it.pair },
                    onSelected = { pair ->
                        academicYear = academicYears.firstOrNull { it.id == pair.first }
                    },
                )
            }

            if (student == null) {
                item {
                    AppSearchField(
                        value = search,
                        onValueChange = { search = it },
                        placeholder = "Search student by name or admission no…",
                    )
                }
                if (searching) item { LoadingState("Searching students…") }
                if (search.trim().length in 1..1 && !searching) {
                    item {
                        Text(
                            text = "Type at least two characters to search.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                if (!searching && results.isEmpty() && search.trim().length >= 2) {
                    item {
                        EmptyState(
                            title = "No matching students",
                            message = "Try another name or admission number.",
                        )
                    }
                }
                items(results, key = { it.str("id") }) { item ->
                    AppCard(
                        onClick = { selectStudent(item) },
                        contentPadding = PaddingValues(13.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = item.firstNonBlank("full_name", "first_name").ifBlank { "Student" },
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = listOfNotNull(
                                        item.str("admission_no").takeIf { it.isNotBlank() }?.let { "Adm $it" },
                                        item.str("class_room_name").takeIf { it.isNotBlank() },
                                        item.str("section_name").takeIf { it.isNotBlank() },
                                    ).joinToString(" · "),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            StatusPill(item.str("status").ifBlank { "Active" })
                        }
                    }
                }
                return@LazyColumn
            }

            item {
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = student?.firstNonBlank("full_name", "first_name").orEmpty(),
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    text = listOfNotNull(
                                        student?.str("admission_no")?.takeIf { it.isNotBlank() }?.let { "Adm $it" },
                                        student?.str("class_room_name")?.takeIf { it.isNotBlank() },
                                        student?.str("section_name")?.takeIf { it.isNotBlank() },
                                    ).joinToString(" · "),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            TextButton(onClick = { clearStudent() }) { Text("Change") }
                        }
                        InfoRow(
                            label = "Outstanding balance",
                            value = formatMoney(outstanding),
                            valueColor = if (outstanding > 0) AppColors.Danger else AppColors.Success,
                        )
                        InfoRow(label = "Open invoices", value = invoices.size.toString())
                    }
                }
            }

            if (error != null) item { InlineNotice(error.orEmpty(), isError = true) }
            if (notice != null) item { InlineNotice(notice.orEmpty()) }

            if (loadingInvoices) {
                item { LoadingState("Loading dues…") }
            }

            if (invoices.isNotEmpty()) {
                item {
                    Text(
                        text = "Outstanding dues",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
                items(invoices, key = { it.str("id") }) { invoice ->
                    val items = invoice.arr("items")
                    AppCard(contentPadding = PaddingValues(13.dp)) {
                        Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = invoice.firstNonBlank("invoice_no", "id").let { "Invoice $it" },
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                    Text(
                                        text = "Due ${NepaliDates.display(invoice.str("due_date"))} · ${items.size} line${if (items.size == 1) "" else "s"}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                StatusPill(invoice.str("status"))
                            }
                            invoice.arr("items").forEach { element ->
                                val item = element.asObjectOrNull() ?: return@forEach
                                val lineBalance = item.number("balance")
                                if (lineBalance <= 0) return@forEach
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                ) {
                                    Text(
                                        text = item.firstNonBlank("fee_head_name", "description").ifBlank { "Fee" } +
                                            item.str("month").takeIf { it.isNotBlank() }?.let { " · $it" }.orEmpty(),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        modifier = Modifier.weight(1f),
                                    )
                                    Text(
                                        text = formatMoney(lineBalance),
                                        style = MaterialTheme.typography.bodySmall,
                                        fontWeight = FontWeight.SemiBold,
                                    )
                                }
                            }
                            InfoRow(
                                label = "Invoice balance",
                                value = invoice.money("balance"),
                                valueColor = AppColors.Danger,
                            )
                        }
                    }
                }
            }

            item {
                AppCard {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                Icons.Outlined.AccountBalanceWallet,
                                contentDescription = null,
                                tint = AppColors.Primary,
                                modifier = Modifier.size(20.dp),
                            )
                            Text(
                                text = "  New payment",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                        FormField(
                            label = "Amount",
                            value = amount,
                            onValueChange = { value ->
                                amount = value.filter { ch -> ch.isDigit() || ch == '.' }
                            },
                            keyboardType = KeyboardType.Decimal,
                            placeholder = "0.00",
                        )
                        SelectField(
                            label = "Payment mode",
                            selectedLabel = PAYMENT_MODES.firstOrNull { it.first == paymentMode }?.second.orEmpty(),
                            options = PAYMENT_MODES,
                            onSelected = { pair -> paymentMode = pair.first },
                        )
                        FormField(
                            label = "Payment date (BS YYYY-MM-DD)",
                            value = dateBs,
                            onValueChange = {
                                dateBs = it.take(10)
                                date = NepaliDates.toApiDate(dateBs)
                            },
                        )
                        FormField(
                            label = "Transaction / cheque no. (optional)",
                            value = transactionId,
                            onValueChange = { transactionId = it },
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            FormField(
                                label = "Discount",
                                value = discount,
                                onValueChange = { value ->
                                    discount = value.filter { ch -> ch.isDigit() || ch == '.' }
                                },
                                keyboardType = KeyboardType.Decimal,
                                placeholder = "0",
                                modifier = Modifier.weight(1f),
                            )
                            FormField(
                                label = "Fine",
                                value = fine,
                                onValueChange = { value ->
                                    fine = value.filter { ch -> ch.isDigit() || ch == '.' }
                                },
                                keyboardType = KeyboardType.Decimal,
                                placeholder = "0",
                                modifier = Modifier.weight(1f),
                            )
                        }
                        FormField(
                            label = "Remarks",
                            value = remarks,
                            onValueChange = { remarks = it },
                            placeholder = "Optional note for the receipt",
                        )
                    }
                }
            }

            if (receipt != null) {
                item {
                    val summary = receipt?.get("summary").asObjectOrNull()
                    AppCard(containerColor = AppColors.Success.copy(alpha = 0.07f)) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = "Receipt",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = AppColors.Success,
                            )
                            InfoRow(label = "Cash received", value = formatMoney(summary?.str("cash_received")))
                            InfoRow(label = "Applied", value = formatMoney(summary?.str("total_applied")))
                            InfoRow(label = "Discount", value = formatMoney(summary?.str("discount")))
                            InfoRow(label = "Fine", value = formatMoney(summary?.str("fine")))
                            InfoRow(label = "Remaining due", value = formatMoney(summary?.str("remaining_due")))
                            InfoRow(label = "New advance", value = formatMoney(summary?.str("new_advance")))
                            val words = receipt?.str("amount_in_words").orEmpty()
                            if (words.isNotBlank()) {
                                Text(
                                    text = words,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun formatOutstanding(invoices: List<JsonObject>): Double =
    invoices.sumOf { it.number("balance") }

private fun trimMoney(value: Double): String {
    val rounded = "%.2f".format(value)
    return rounded.trimEnd('0').trimEnd('.')
}
