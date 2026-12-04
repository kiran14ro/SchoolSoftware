package np.schoolsoftware.erp.core.model

/** Gregorian (AD) <-> Bikram Sambat (BS) date conversion, offline. */
object NepaliDates {
    private const val REF_AD_YEAR = 1918
    private const val REF_AD_MONTH = 4
    private const val REF_AD_DAY = 13
    private const val REF_BS_YEAR = 1975
    private val BS_YEARS = intArrayOf(1975,1976,1977,1978,1979,1980,1981,1982,1983,1984,1985,1986,1987,1988,1989,1990,1991,1992,1993,1994,1995,1996,1997,1998,1999,2000,2001,2002,2003,2004,2005,2006,2007,2008,2009,2010,2011,2012,2013,2014,2015,2016,2017,2018,2019,2020,2021,2022,2023,2024,2025,2026,2027,2028,2029,2030,2031,2032,2033,2034,2035,2036,2037,2038,2039,2040,2041,2042,2043,2044,2045,2046,2047,2048,2049,2050,2051,2052,2053,2054,2055,2056,2057,2058,2059,2060,2061,2062,2063,2064,2065,2066,2067,2068,2069,2070,2071,2072,2073,2074,2075,2076,2077,2078,2079,2080,2081,2082,2083,2084,2085,2086,2087,2088,2089,2090,2091,2092,2093,2094,2095,2096,2097,2098,2099,2100)
    private val BS_MONTH_DAYS = intArrayOf(31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,30,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,30,31,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,30,31,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,30,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,30,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,30,29,31,31,31,31,32,31,31,30,29,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,30,31,32,31,32,31,30,30,30,29,30,29,31,31,31,31,32,31,31,30,29,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,30,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,31,32,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,30,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,30,32,31,32,31,31,29,30,30,29,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,30,29,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,30,31,32,31,32,31,30,30,30,29,30,29,31,31,31,31,32,31,31,30,29,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,30,31,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,31,32,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,30,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,29,30,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,31,31,31,31,32,31,31,30,29,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,30,31,32,31,32,31,30,30,30,29,30,29,31,31,31,31,32,31,31,30,29,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,29,30,30,31,32,31,32,31,30,30,30,29,30,29,31,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,31,31,31,30,29,30,29,30,30,31,31,32,31,31,30,30,30,29,30,30,30,31,32,31,32,30,31,30,30,29,30,30,30,30,32,31,32,31,30,30,30,29,30,30,30,31,31,32,31,31,31,30,29,30,30,30,30,30,31,32,32,30,31,30,30,29,30,30,30,30,32,31,32,31,30,30,30,29,30,30,30,30,32,31,32,31,30,30,30,29,30,30,30,31,31,32,31,31,31,30,30,29,30,30,30,30,31,32,32,31,30,30,30,29,30,30,30,30,32,31,32,31,30,30,30,29,30,30,30,31,31,32,31,31,30,30,30,29,30,30,30,31,31,32,31,31,31,30,29,30,30,30,30,30,31,32,32,31,30,30,29,30,29,30,30,31,32,31,32,31,30,30,30,29,30,30,30,31,31,32,31,31,31,29,30,29,30,29,31,31,31,32,31,31,31,30,29,29,30,30,30,31,32,31,32,30,31,30,29,30,29,30,30)

    private fun daysFromCivil(year: Int, month: Int, day: Int): Long {
        var y = year
        if (month <= 2) y--
        val era = (if (y >= 0) y else y - 399) / 400
        val yoe = y - era * 400
        val mp = month + if (month > 2) -3 else 9
        val doy = (153 * mp + 2) / 5 + day - 1
        val doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097L + doe - 719468L
    }

    private fun parts(value: String?): Triple<Int, Int, Int>? {
        if (value.isNullOrBlank()) return null
        val clean = value.trim()
            .replace('/', '-')
            .replace('.', '-')
            .take(10)
        val bits = clean.split('-')
        if (bits.size != 3) return null
        val y = bits[0].toIntOrNull() ?: return null
        val m = bits[1].toIntOrNull() ?: return null
        val d = bits[2].toIntOrNull() ?: return null
        if (m !in 1..12 || d !in 1..31) return null
        return Triple(y, m, d)
    }

    /** Converts an AD date (YYYY-MM-DD) to BS (YYYY-MM-DD). */
    fun fromAd(value: String?): String {
        val (y, m, d) = parts(value) ?: return value.orEmpty()
        var remaining = daysFromCivil(y, m, d) - daysFromCivil(REF_AD_YEAR, REF_AD_MONTH, REF_AD_DAY)
        if (remaining < 0) return value.orEmpty()
        var i = 0
        var by = REF_BS_YEAR
        while (i < BS_YEARS.size && by == BS_YEARS[i]) {
            val yearDays = (0 until 12).sumOf { BS_MONTH_DAYS[i * 12 + it] }
            if (remaining < yearDays) break
            remaining -= yearDays
            by++
            i++
        }
        if (i >= BS_YEARS.size) return value.orEmpty()
        var bm = 1
        while (bm <= 12) {
            val md = BS_MONTH_DAYS[i * 12 + (bm - 1)]
            if (remaining < md) break
            remaining -= md
            bm++
        }
        if (bm > 12) return value.orEmpty()
        return "%04d-%02d-%02d".format(by, bm, remaining + 1)
    }

    /** Converts a BS date (YYYY-MM-DD) back to AD (YYYY-MM-DD). */
    fun toAd(value: String?): String {
        val (y, m, d) = parts(value) ?: return value.orEmpty()
        val index = BS_YEARS.indexOf(y)
        if (index < 0 || m !in 1..12) return value.orEmpty()
        val dayLimit = BS_MONTH_DAYS[index * 12 + (m - 1)]
        if (d !in 1..dayLimit) return value.orEmpty()
        var count = 0L
        for (i in 0 until index) count += (0 until 12).sumOf { BS_MONTH_DAYS[i * 12 + it] }
        for (mm in 1 until m) count += BS_MONTH_DAYS[index * 12 + (mm - 1)]
        count += d - 1
        val base = daysFromCivil(REF_AD_YEAR, REF_AD_MONTH, REF_AD_DAY) + count
        return civilFromDays(base)
    }

    private fun civilFromDays(days: Long): String {
        val z = days + 719468L
        val era = (if (z >= 0) z else z - 146096L) / 146097L
        val doe = z - era * 146097L
        val yoe = (doe - doe / 1460L + doe / 36524L - doe / 146096L) / 365L
        var y = yoe + era * 400L
        val doy = doe - (365L * yoe + yoe / 4L - yoe / 100L)
        val mp = (5L * doy + 2L) / 153L
        val d = doy - (153L * mp + 2L) / 5L + 1L
        val m = mp + if (mp < 10L) 3L else -9L
        if (m <= 2L) y++
        return "%04d-%02d-%02d".format(y, m, d)
    }

    /** True when the value looks like a BS date the user typed in a form. */
    fun isBs(value: String?): Boolean {
        val (y, _, _) = parts(value) ?: return false
        // Current Bikram Sambat years are 2070+; a Gregorian year such as 2026
        // must not be mistaken for BS or typing an AD date saves a 1969 date.
        return y in 2070..2100
    }

    /**
     * True when a value coming from the API is already Bikram Sambat.
     *
     * API date columns are Gregorian, so anything up to the latest AD year must
     * be converted for display. Bikram Sambat years today sit above 2070, which
     * lets us tell an already-BS value apart from a normal AD one.
     */
    private fun looksLikeBs(value: String?): Boolean {
        val (y, _, _) = parts(value) ?: return false
        return y in 2070..2100
    }

    /** Convert a form value to the AD value the API expects. */
    fun toApiDate(value: String?): String {
        if (value.isNullOrBlank()) return value.orEmpty()
        val raw = value.trim()
        // The API takes a date, not a timestamp, so drop any time component.
        val datePart = raw.take(10)
        return if (isBs(datePart)) toAd(datePart) else datePart
    }

    /** Display any date-like value as a BS date. */
    fun display(value: String?): String {
        if (value.isNullOrBlank()) return ""
        val raw = value.trim()
        // Values that already look like BS (e.g. the *_bs columns) are shown as
        // they are; Gregorian API values are converted to BS for the reader.
        if (looksLikeBs(raw)) return raw
        return fromAd(raw.take(10)).ifBlank { raw }
    }
}
