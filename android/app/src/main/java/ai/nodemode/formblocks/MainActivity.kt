package ai.nodemode.formblocks

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.ContentResolver
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.hardware.input.InputManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.FileObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.InputDevice
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {
    private lateinit var root: FrameLayout
    private var web: WebView? = null
    private var origin: String? = null
    private var shown = false
    private var loaded = false
    private val incoming = mutableListOf<String>()
    private val io = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private var choosing: ValueCallback<Array<Uri>>? = null
    private var opening: String? = null
    private var saving: Pair<String, String>? = null
    private val watching = mutableSetOf<FileObserver>()
    private var form = ""
    private var platform: ScriptHandler? = null
    private var asking: String? = null

    companion object {
        private const val SAVE_WAIT_MS = 24 * 60 * 60 * 1000L
        private const val TELL_AFTER_MS = 5000L
        private const val OLDEST_WEBVIEW = 113
        private const val BRIDGE = "FormblocksAndroid"
    }

    private val allow = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        asking?.let { done(it, if (granted) "yes" else "") }
        asking = null
    }

    private var granting: String? = null

    private val filesAccess = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        granting?.let { done(it, if (Files.allFiles()) "yes" else "") }
        granting = null
    }

    private val devices = object : InputManager.InputDeviceListener {
        override fun onInputDeviceAdded(deviceId: Int) = reform()
        override fun onInputDeviceRemoved(deviceId: Int) = reform()
        override fun onInputDeviceChanged(deviceId: Int) = reform()
    }

    private val chooser = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val callback = choosing ?: return@registerForActivityResult
        choosing = null
        val data = result.data
        val clips = data?.clipData
        val picked = when {
            result.resultCode != RESULT_OK -> null
            clips != null -> Array(clips.itemCount) { clips.getItemAt(it).uri }
            data?.data != null -> arrayOf(data.data!!)
            else -> null
        }
        callback.onReceiveValue(picked)
    }

    private val opener = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val token = opening ?: return@registerForActivityResult
        opening = null
        val uri = result.data?.data
        if (result.resultCode != RESULT_OK || uri == null) {
            done(token, "")
            return@registerForActivityResult
        }
        val writable = (result.data?.flags ?: 0) and Intent.FLAG_GRANT_WRITE_URI_PERMISSION != 0
        io.execute {
            val file = Files.bringIn(this, uri, picked = true)
            runOnUiThread {
                if (file == null) Toast.makeText(this, R.string.open_failed, Toast.LENGTH_LONG).show()
                else if (writable && Files.isModel(file.path)) watch(file, uri)
                done(token, file?.path ?: "")
            }
        }
    }

    private val saver = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val (token, name) = saving ?: return@registerForActivityResult
        saving = null
        val uri = result.data?.data
        if (result.resultCode != RESULT_OK || uri == null) {
            done(token, "")
            return@registerForActivityResult
        }
        val target = Files.staging(this, Files.chosenName(this, uri, name))
        watch(target, uri)
        discardUnused(target)
        done(token, target.path)
    }

    private var foldering: Pair<String, String>? = null
    private val places = ConcurrentHashMap<String, Uri>()
    private val sent = ConcurrentHashMap<String, String>()
    private val answering: MutableSet<String> = ConcurrentHashMap.newKeySet()
    private val watchers = mutableMapOf<String, FileObserver>()

    private val folderer = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val (token, name) = foldering ?: return@registerForActivityResult
        foldering = null
        val uri = result.data?.data
        if (result.resultCode != RESULT_OK || uri == null) {
            done(token, "")
            return@registerForActivityResult
        }
        val both = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        runCatching { contentResolver.takePersistableUriPermission(uri, both) }
        val folder = Files.staging(this, name).apply { mkdirs() }
        places[folder.path] = uri
        done(token, folder.path)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        setContentView(root)
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            WindowInsetsCompat.CONSUMED
        }
        SystemBars.apply(window)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val view = web
                if (view != null && view.canGoBack()) view.goBack() else moveTaskToBack(true)
            }
        })
        take(intent)
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT) || webViewVersion()?.let { it < OLDEST_WEBVIEW } == true) {
            say(getString(R.string.webview_old))
            return
        }
        (application as FormblocksApp).engine.whenReady { result ->
            result.onSuccess { address ->
                (application as FormblocksApp).engine.windowScript { kept -> if (!isDestroyed && web == null) open(address, kept) }
            }.onFailure {
                if (it is SecretKeyError) say(it.message.orEmpty())
                else say(getString(R.string.engine_failed, it.message ?: it.javaClass.simpleName))
            }
        }
    }

    private fun webViewVersion(): Int? = WebViewCompat.getCurrentWebViewPackage(this)?.versionName?.substringBefore('.')?.toIntOrNull()

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        take(intent)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        reform()
    }

    override fun onStart() {
        super.onStart()
        (getSystemService(INPUT_SERVICE) as InputManager).registerInputDeviceListener(devices, null)
        web?.onResume()
        reform()
    }

    override fun onResume() {
        super.onResume()
        web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('form-resume'));", null)
    }

    /** The keyboard, a sheet or another app can bring hidden bars back; they go again when the window has the focus. */
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) SystemBars.apply(window)
    }

    /** The web view pauses only once nothing of the window can be seen, so split screen and permission sheets leave it
     * drawing. WebView.pauseTimers is never called: it stops the page's timers for the whole app. */
    override fun onStop() {
        web?.onPause()
        (getSystemService(INPUT_SERVICE) as InputManager).unregisterInputDeviceListener(devices)
        super.onStop()
    }

    private fun pointer(): Boolean = InputDevice.getDeviceIds().any { id ->
        InputDevice.getDevice(id)?.let { !it.isVirtual && (it.supportsSource(InputDevice.SOURCE_MOUSE) || it.supportsSource(InputDevice.SOURCE_TOUCHPAD)) } == true
    }

    private fun keyboard(): Boolean = resources.configuration.keyboard == Configuration.KEYBOARD_QWERTY &&
        resources.configuration.hardKeyboardHidden != Configuration.HARDKEYBOARDHIDDEN_YES

    private fun formFactor(): String {
        val wide = resources.configuration.screenWidthDp
        return when {
            wide >= 1024 && pointer() -> "desktop"
            wide >= 600 -> "tablet"
            else -> "phone"
        }
    }

    private fun platformScript(): String =
        "window.__FORM_PLATFORM__ = Object.freeze({os: \"android\", form: \"$form\", keyboard: ${keyboard()}});"

    private fun reform() {
        val now = formFactor()
        if (now == form) return
        form = now
        val view = web ?: return
        val here = origin ?: return
        platform?.remove()
        platform = WebViewCompat.addDocumentStartJavaScript(view, platformScript(), setOf(here))
        view.evaluateJavascript("${platformScript()}window.dispatchEvent(new CustomEvent('form-platform'));", null)
    }

    override fun onDestroy() {
        watching.forEach { it.stopWatching() }
        watching.clear()
        web?.let {
            root.removeView(it)
            it.destroy()
        }
        web = null
        if (isFinishing && !isChangingConfigurations) (application as FormblocksApp).engine.stop()
        super.onDestroy()
    }

    private fun say(text: String) {
        root.removeAllViews()
        root.addView(TextView(this).apply {
            setTextColor(Color.rgb(237, 237, 237))
            textSize = 16f
            setPadding(48, 48, 48, 48)
            this.text = text
        })
    }

    private fun take(intent: Intent?) {
        if (intent == null) return
        val uri: Uri = when (intent.action) {
            Intent.ACTION_VIEW -> intent.data
            Intent.ACTION_SEND -> if (Build.VERSION.SDK_INT >= 34) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                else @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM)
            else -> null
        } ?: return
        intent.action = Intent.ACTION_MAIN
        if (uri.scheme != ContentResolver.SCHEME_CONTENT) {
            Toast.makeText(this, R.string.open_failed, Toast.LENGTH_LONG).show()
            return
        }
        io.execute {
            val file = Files.bringIn(this, uri)
            runOnUiThread {
                when {
                    file == null -> Toast.makeText(this, R.string.open_failed, Toast.LENGTH_LONG).show()
                    loaded -> hand(listOf(file.path))
                    else -> incoming.add(file.path)
                }
            }
        }
    }

    private fun hand(paths: List<String>) {
        val list = JSONArray(paths).toString()
        web?.evaluateJavascript("(function f(n){if(window.__formblocksOpen)window.__formblocksOpen($list);else if(n<120)setTimeout(function(){f(n+1)},250)})(0)", null)
    }

    /** Copies the file the engine writes at target to the place the person chose in Android's save sheet each time the
     * engine finishes writing it (closed, or moved into place), so a later Save of the same model reaches it too. */
    private fun watch(target: File, uri: Uri) {
        val folder = target.parentFile ?: return
        runCatching { contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_WRITE_URI_PERMISSION) }
        places[target.path] = uri
        if (Files.isModel(target.path)) Files.link(this, target, uri)
        val mask = FileObserver.CLOSE_WRITE or FileObserver.MOVED_TO
        val observer = object : FileObserver(folder, mask) {
            override fun onEvent(event: Int, path: String?) {
                if (path != target.name) return
                io.execute {
                    if (places[target.path] == null || send(target, uri)) return@execute
                    main.postDelayed({ if (!answering.remove(target.path)) saveFailed(target, uri) }, TELL_AFTER_MS)
                }
            }
        }
        watching.add(observer)
        watchers[target.path] = observer
        observer.startWatching()
    }

    private fun saveFailed(target: File, uri: Uri) =
        Toast.makeText(this, getString(R.string.save_failed, Files.displayName(this, uri) ?: target.name), Toast.LENGTH_LONG).show()

    /** On the io thread: copies a finished file out, unless this same writing of it went out already. */
    private fun send(target: File, uri: Uri): Boolean {
        val stamp = "${target.lastModified()} ${target.length()}"
        if (sent[target.path] == stamp) return true
        val ok = target.isFile && Files.copyOut(this, target, uri)
        if (ok) sent[target.path] = stamp
        return ok
    }

    /** An export is not worked on again, so its working copy and its hold on the document go once it is out. */
    private fun forget(target: File, uri: Uri) {
        places.remove(target.path)
        sent.remove(target.path)
        watchers.remove(target.path)?.let {
            it.stopWatching()
            watching.remove(it)
        }
        runCatching { contentResolver.releasePersistableUriPermission(uri, Intent.FLAG_GRANT_WRITE_URI_PERMISSION) }
        target.parentFile?.deleteRecursively()
    }

    /** A staging folder nothing was written to is removed after a day. */
    private fun discardUnused(target: File) {
        main.postDelayed({ if (!target.exists()) places[target.path]?.let { forget(target, it) } }, SAVE_WAIT_MS)
    }

    private fun fileSent(token: String, path: String) {
        val file = File(path)
        val uri = places[path] ?: Files.linked(this, path)
        if (uri == null) {
            done(token, JSONObject().put("kept", true).toString())
            return
        }
        io.execute {
            val ok = send(file, uri)
            if (ok) answering.remove(path) else answering.add(path)
            val answer = JSONObject().put("files", if (ok) 1 else 0).put("of", 1)
                .put("name", Files.displayName(this, uri) ?: file.name).put("folder", Files.folderOf(uri))
            runOnUiThread {
                if (ok && !Files.isModel(path)) forget(file, uri)
                done(token, answer.toString())
            }
        }
    }

    private fun folderSent(token: String, path: String) {
        val tree = places.remove(path)
        if (tree == null) {
            done(token, "")
            return
        }
        io.execute {
            val folder = File(path)
            val got = Files.copyTree(this, folder, tree)
            folder.parentFile?.deleteRecursively()
            val answer = JSONObject().put("files", got.done).put("of", got.of).put("name", got.name).put("folder", got.folder)
            runOnUiThread { done(token, answer.toString()) }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun open(address: Engine.Address, kept: String) {
        origin = address.origin
        val view = WebView(this)
        web = view
        view.setBackgroundColor(Color.BLACK)
        view.visibility = View.INVISIBLE
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = true
            setSupportMultipleWindows(false)
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            textZoom = 100
            mediaPlaybackRequiresUserGesture = true
            userAgentString = "$userAgentString FormBlocks-Android/${BuildConfig.VERSION_NAME}"
        }
        if (kept.isNotEmpty()) WebViewCompat.addDocumentStartJavaScript(view, kept, setOf(address.origin))
        WebViewCompat.addDocumentStartJavaScript(view, "window.__FORMBLOCKS_TOKEN = ${JSONObject.quote(address.key)};", setOf(address.origin))
        form = formFactor()
        platform = WebViewCompat.addDocumentStartJavaScript(view, platformScript(), setOf(address.origin))
        view.addJavascriptInterface(Bridge(), BRIDGE)
        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (ours(request.url)) return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, request.url).addCategory(Intent.CATEGORY_BROWSABLE)) }
                return true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                if (!ours(Uri.parse(url ?: ""))) return
                loaded = true
                if (!shown) {
                    shown = true
                    view.visibility = View.VISIBLE
                }
                if (incoming.isNotEmpty()) {
                    hand(incoming.toList())
                    incoming.clear()
                }
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                root.removeView(view)
                view.destroy()
                web = null
                loaded = false
                shown = false
                recreate()
                return true
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                choosing?.onReceiveValue(null)
                choosing = callback
                val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).apply {
                    type = "*/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                }
                return try {
                    chooser.launch(pick)
                    true
                } catch (_: ActivityNotFoundException) {
                    choosing = null
                    false
                }
            }
        }
        root.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        view.loadUrl(Uri.parse(address.origin).buildUpon().path("/").build().toString())
    }

    private fun ours(uri: Uri): Boolean {
        val here = origin?.let { Uri.parse(it) } ?: return false
        return uri.scheme == "http" && uri.host == here.host && uri.port == here.port
    }

    private fun done(token: String, text: String) {
        web?.evaluateJavascript("window.__formblocksAndroidDone && window.__formblocksAndroidDone(${JSONObject.quote(token)}, ${JSONObject.quote(text)})", null)
    }

    private fun onOurs(token: String, action: () -> Unit) {
        runOnUiThread {
            val view = web
            if (view == null || !ours(Uri.parse(view.url ?: ""))) {
                done(token, "")
                return@runOnUiThread
            }
            action()
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun pickOpen(token: String) = onOurs(token) {
            opening?.let { done(it, "") }
            opening = token
            val ask = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            try {
                opener.launch(ask)
            } catch (_: ActivityNotFoundException) {
                opening = null
                done(token, "")
            }
        }

        @JavascriptInterface
        fun pickSave(token: String, name: String, mime: String) = onOurs(token) {
            saving?.let { done(it.first, "") }
            val kept = Files.safeName(name, "FormBlocks")
            saving = token to kept
            val ask = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime.ifBlank { "application/octet-stream" })
                .putExtra(Intent.EXTRA_TITLE, kept)
            try {
                saver.launch(ask)
            } catch (_: ActivityNotFoundException) {
                saving = null
                done(token, "")
            }
        }

        @JavascriptInterface
        fun pickFolder(token: String, name: String) = onOurs(token) {
            foldering?.let { done(it.first, "") }
            foldering = token to Files.safeName(name, "FormBlocks")
            try {
                folderer.launch(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE))
            } catch (_: ActivityNotFoundException) {
                foldering = null
                done(token, "")
            }
        }

        @JavascriptInterface
        fun fileDone(token: String, path: String) = onOurs(token) { fileSent(token, path) }

        @JavascriptInterface
        fun folderDone(token: String, folder: String) = onOurs(token) { folderSent(token, folder) }

        @JavascriptInterface
        fun termuxProbe(token: String) = onOurs(token) {
            Termux.probe(this@MainActivity) { state -> done(token, state.json()) }
        }

        @JavascriptInterface
        fun termuxAllow(token: String) = onOurs(token) {
            asking?.let { done(it, "") }
            asking = token
            allow.launch(Termux.PERMISSION)
        }

        @JavascriptInterface
        fun termuxStart(token: String, id: String) = onOurs(token) {
            done(token, if (Termux.start(this@MainActivity, id)) "ok" else "")
        }

        @JavascriptInterface
        fun bars(): String = SystemBars.hidden(this@MainActivity)

        @JavascriptInterface
        fun setBars(token: String, hidden: String) = onOurs(token) {
            SystemBars.keep(this@MainActivity, hidden)
            SystemBars.apply(window)
            done(token, SystemBars.hidden(this@MainActivity))
        }

        @JavascriptInterface
        fun filesAccess(token: String) = onOurs(token) {
            done(token, if (Files.allFiles()) "yes" else "")
        }

        @JavascriptInterface
        fun filesAllow(token: String) = onOurs(token) {
            if (Files.allFiles()) {
                done(token, "yes")
                return@onOurs
            }
            granting?.let { done(it, "") }
            granting = token
            val mine = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.fromParts("package", packageName, null))
            try {
                filesAccess.launch(mine)
            } catch (_: ActivityNotFoundException) {
                try {
                    filesAccess.launch(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
                } catch (_: ActivityNotFoundException) {
                    granting = null
                    done(token, "")
                }
            }
        }
    }
}
