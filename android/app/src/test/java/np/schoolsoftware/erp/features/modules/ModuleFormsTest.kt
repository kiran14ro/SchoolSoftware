package np.schoolsoftware.erp.features.modules

import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

class ModuleFormsTest {

    private val fields = listOf(
        ModuleField("admission_no", "Admission no", "string", false, false, emptyList(), "", 30, null),
        ModuleField("first_name", "First name", "string", true, false, emptyList(), "", 80, null),
        ModuleField("last_name", "Last name", "string", true, false, emptyList(), "", 80, null),
        ModuleField("phone", "Phone", "string", false, false, emptyList(), "", 20, null),
    )

    private val loaded = mapOf(
        "admission_no" to "ADM00001",
        "first_name" to "Sita",
        "last_name" to "Thapa",
        "phone" to "9800000001",
    )

    @Test
    fun editSendsOnlyTheChangedField() {
        val body = buildRecordPayload(fields, loaded + ("phone" to "9811111111"), loaded)

        assertEquals(setOf("phone"), body.keys)
        assertEquals("9811111111", (body["phone"] as JsonPrimitive).content)
    }

    @Test
    fun editWithNoChangesSendsNothing() {
        assertEquals(0, buildRecordPayload(fields, loaded, loaded).size)
    }

    @Test
    fun createStillSendsEveryFilledField() {
        val body = buildRecordPayload(
            fields,
            mapOf("first_name" to "Sita", "last_name" to "Thapa", "phone" to ""),
        )

        assertEquals(setOf("first_name", "last_name"), body.keys)
    }
}
