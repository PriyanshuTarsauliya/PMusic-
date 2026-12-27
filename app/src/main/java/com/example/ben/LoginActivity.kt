package com.example.ben

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import com.example.ben.databinding.ActivityLoginBinding

class LoginActivity : AppCompatActivity() {

    private lateinit var binding: ActivityLoginBinding
    private lateinit var sessionManager: SpotifySessionManager
    private var isSignUpMode: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        sessionManager = SpotifySessionManager(this)

        // Check if already logged in
        if (sessionManager.isLoggedIn()) {
            launchMainActivity()
            return
        }

        binding = ActivityLoginBinding.inflate(layoutInflater)
        setContentView(binding.root)

        fun applyAuthModeUi() {
            hideError()
            if (isSignUpMode) {
                binding.tvLoginTitle.text = "Sign up for PMusic"
                binding.btnLogin.text = "Create Account"
                binding.btnModeSignup.setBackgroundResource(R.drawable.bg_spotify_button)
                binding.btnModeSignup.setTextColor(getColor(R.color.black))
                binding.btnModeLogin.background = null
                binding.btnModeLogin.setTextColor(getColor(R.color.spotify_subdued))
            } else {
                binding.tvLoginTitle.text = getString(R.string.login_title)
                binding.btnLogin.text = getString(R.string.btn_login)
                binding.btnModeLogin.setBackgroundResource(R.drawable.bg_spotify_button)
                binding.btnModeLogin.setTextColor(getColor(R.color.black))
                binding.btnModeSignup.background = null
                binding.btnModeSignup.setTextColor(getColor(R.color.spotify_subdued))
            }
        }
        binding.btnModeLogin.setOnClickListener {
            isSignUpMode = false
            applyAuthModeUi()
        }
        binding.btnModeSignup.setOnClickListener {
            isSignUpMode = true
            applyAuthModeUi()
        }
        applyAuthModeUi()

        // Log In / Sign Up with User ID & Password
        binding.btnLogin.setOnClickListener {
            val username = binding.etUsername.text?.toString()?.trim().orEmpty()
            val password = binding.etPassword.text?.toString()?.trim().orEmpty()
            val signUp = isSignUpMode

            if (username.isBlank()) {
                showError("Please enter your User ID or Email.")
                return@setOnClickListener
            }

            if (password.length < 6) {
                showError("Password must be at least 6 characters.")
                return@setOnClickListener
            }

            hideError()
            binding.progressBar.visibility = View.VISIBLE
            binding.btnLogin.isEnabled = false

            java.util.concurrent.Executors.newSingleThreadExecutor().execute {
                var token = ""
                var success = false
                var errorMsg = ""
                val isNewAccount = signUp
                var serverUserObj: org.json.JSONObject? = null
                val endpoint = if (signUp) "/api/auth/register" else "/api/auth/login"

                try {
                    BackendConfig.executeWithFailover(endpoint) { targetUrl ->
                        val url = java.net.URL(targetUrl)
                        val conn = (url.openConnection() as java.net.HttpURLConnection).apply {
                            requestMethod = "POST"
                            connectTimeout = 15000
                            readTimeout = 15000
                            doOutput = true
                            setRequestProperty("Content-Type", "application/json")
                        }
                        val payload = org.json.JSONObject().apply {
                            put("username", username)
                            put("password", password)
                        }
                        conn.outputStream.use { os ->
                            os.write(payload.toString().toByteArray(Charsets.UTF_8))
                        }
                        val code = conn.responseCode
                        if (code == 200) {
                            val resText = conn.inputStream.bufferedReader().use { it.readText() }
                            val json = org.json.JSONObject(resText)
                            token = json.optString("token", "")
                            serverUserObj = json.optJSONObject("user")
                            success = true
                        } else if (code == 400 || code == 401) {
                            val errBody = try {
                                conn.errorStream?.bufferedReader()?.use { it.readText() } ?: ""
                            } catch (_: Exception) { "" }
                            val errJson = try { org.json.JSONObject(errBody) } catch (_: Exception) { null }
                            val errCode = errJson?.optString("code", "") ?: ""
                            errorMsg = when {
                                errCode == "USER_NOT_FOUND" -> "Account not found. Switch to Sign Up to create an account."
                                errCode == "INVALID_PASSWORD" -> "Incorrect password. Please try again."
                                else -> errJson?.optString("error", "Invalid username or password.") ?: "Invalid username or password."
                            }
                        } else if (code == 429) {
                            errorMsg = "Too many attempts. Please back off."
                        } else {
                            errorMsg = "Authentication failed (HTTP $code)."
                        }
                        conn.disconnect()
                    }
                } catch (e: Exception) {
                    errorMsg = "Unable to connect to authentication server. Please check your network connection."
                    success = false
                }

                if (success) {
                    PlaybackManager.authToken = token
                    val userObj = serverUserObj
                    if (userObj != null) {
                        UserLibraryManager.init(this@LoginActivity)
                        UserLibraryManager.importFromLogin(userObj, token)
                    }
                    PlaylistManager.init(this@LoginActivity)
                    PlaylistManager.syncFromBackend()
                }

                runOnUiThread {
                    binding.progressBar.visibility = View.GONE
                    binding.btnLogin.isEnabled = true

                    if (success) {
                        val dName = serverUserObj?.optString("displayName", "")
                        val resolvedName = if (!dName.isNullOrBlank()) dName else if (username.contains("@")) username.substringBefore("@") else username
                        val avatar = serverUserObj?.optString("avatar", "") ?: ""
                        sessionManager.saveLogin(
                            userId = username,
                            displayName = resolvedName,
                            accountType = "SPOTIFY PREMIUM",
                            token = token,
                            avatar = avatar
                        )
                        val welcomeMsg = if (isNewAccount) "Account created! Welcome, $resolvedName" else "Logged in as $resolvedName"
                        Toast.makeText(this, welcomeMsg, Toast.LENGTH_SHORT).show()
                        launchMainActivity()
                    } else {
                        showError(if (errorMsg.isNotBlank()) errorMsg else "Authentication failed.")
                    }
                }
            }
        }

        // Web Login with Spotify Accounts
        binding.btnSpotifyWebAuth.setOnClickListener {
            startActivity(Intent(this, SpotifyWebAuthActivity::class.java))
        }

        // Quick Test Credentials
        binding.btnDemoLogin.setOnClickListener {
            @Suppress("SetTextI18n")
            binding.etUsername.setText("ben_spotify_premium@spotify.com")
            @Suppress("SetTextI18n")
            binding.etPassword.setText("Spotify2026!")
            hideError()
            Toast.makeText(this, "Test credentials loaded", Toast.LENGTH_SHORT).show()
        }
    }

    private fun showError(msg: String) {
        binding.tvError.text = msg
        binding.tvError.visibility = View.VISIBLE
    }

    private fun hideError() {
        binding.tvError.visibility = View.GONE
    }

    private fun launchMainActivity() {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
        }
        startActivity(intent)
        finish()
    }
}
