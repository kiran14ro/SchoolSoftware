package np.schoolsoftware.erp.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class NepaliDatesTest {

    @Test
    fun `bs converts to the same ad the backend uses`() {
        assertEquals("2026-04-15", NepaliDates.toAd("2083-01-02"))
        assertEquals("2026-04-14", NepaliDates.toAd("2083/01/01"))
        assertEquals("2028-04-12", NepaliDates.toAd("2084-12-30"))
    }

    @Test
    fun `ad converts back to bs`() {
        assertEquals("2083-01-02", NepaliDates.fromAd("2026-04-15"))
        assertEquals("2084-12-30", NepaliDates.fromAd("2028-04-12"))
        assertEquals("2083-01-01", NepaliDates.fromAd("2026-04-14"))
    }

    @Test
    fun `slash dates round trip without corrupting the year`() {
        val ad = NepaliDates.toApiDate("2084/12/30")
        assertEquals("2028-04-12", ad)
        assertEquals("2084-12-30", NepaliDates.fromAd(ad))
    }

    @Test
    fun `ad dates are not mistaken for bs`() {
        assertFalse(NepaliDates.isBs("2026-04-15"))
        assertEquals("2026-04-15", NepaliDates.toApiDate("2026-04-15"))
    }

    @Test
    fun `display converts an api date to bs`() {
        assertEquals("2083-01-02", NepaliDates.display("2026-04-15"))
        assertEquals("2083-01-01", NepaliDates.display("2083-01-01"))
    }
}
