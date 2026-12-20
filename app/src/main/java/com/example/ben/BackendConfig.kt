package com.example.ben

import android.os.Build
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

object BackendConfig {
    const val LOCAL_BASE_URL = "http://10.0.2.2:3456"
    const val CLOUD_BASE_URL = "https://pmusic-60iq.onrender.com"

    private val probeExecutor = Executors.newSingleThreadExecutor()

    fun isLikelyEmulator(): Boolean {
        return try {
            val fp = (Build.FINGERPRINT ?: "").lowercase()
            val model = (Build.MODEL ?: "").lowercase()
            val product = (Build.PRODUCT ?: "").lowercase()
            val brand = (Build.BRAND ?: "").lowercase()
            val hw = (Build.HARDWARE ?: "").lowercase()
            fp.contains("generic") || fp.contains("emulator") ||
                model.contains("sdk_gphone") || model.contains("emulator") ||
                product.contains("sdk") || product.contains("emulator") ||
                (brand.startsWith("generic") && Build.DEVICE?.startsWith("generic") == true) ||
                hw.contains("goldfish") || hw.contains("ranchu")
        } catch (_: Throwable) {
            true
        }
    }

    @Volatile
    var activeBaseUrl: String = if (isLikelyEmulator()) LOCAL_BASE_URL else CLOUD_BASE_URL

    /**
     * Resolves the full URL for a given relative endpoint path.
     */
    fun getUrl(endpointPath: String): String {
        val path = if (endpointPath.startsWith("/")) endpointPath else "/$endpointPath"
        return "$activeBaseUrl$path"
    }

    /**
     * Quickly probes the active backend on app launch so real phones or offline-local emulators
     * switch immediately to the responsive node instead of hitting 3s dead-socket timeouts.
     */
    fun probeFastestBackend(onReady: (() -> Unit)? = null) {
        if (!isLikelyEmulator()) {
            activeBaseUrl = CLOUD_BASE_URL
            onReady?.invoke()
            return
        }
        probeExecutor.execute {
            try {
                val conn = (URL("$LOCAL_BASE_URL/healthz").openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 500
                    readTimeout = 500
                }
                val ok = conn.responseCode == 200
                conn.disconnect()
                activeBaseUrl = if (ok) LOCAL_BASE_URL else CLOUD_BASE_URL
            } catch (_: Exception) {
                activeBaseUrl = CLOUD_BASE_URL
            }
            onReady?.invoke()
        }
    }

    /**
     * Executes an HTTP network action with automatic failover between local emulator URL and
     * live cloud Render URL. If local fails with IOException, it switches to cloud and retries.
     */
    fun <T> executeWithFailover(
        endpointPath: String,
        action: (fullUrl: String) -> T
    ): T {
        val path = if (endpointPath.startsWith("/")) endpointPath else "/$endpointPath"
        val primary = activeBaseUrl
        val secondary = if (primary == LOCAL_BASE_URL) CLOUD_BASE_URL else LOCAL_BASE_URL

        return try {
            action("$primary$path")
        } catch (e: IOException) {
            try {
                activeBaseUrl = secondary
                action("$secondary$path")
            } catch (fallbackEx: Exception) {
                throw fallbackEx
            }
        }
    }
}

