package ai.nodemode.formblocks

import android.content.Context
import android.view.Window
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/** Which of Android's own bars the person has hidden, as "status", "navigation", both with a space between, or
 * nothing. The app keeps it and not the window, so the bars are already away when the first frame is drawn. A swipe
 * from the edge brings a hidden bar back for a moment, over the window and without moving it. */
object SystemBars {
    private const val STORE = "system-bars"
    private const val HIDDEN = "hidden"
    private val BARS = linkedMapOf(
        "status" to WindowInsetsCompat.Type.statusBars(),
        "navigation" to WindowInsetsCompat.Type.navigationBars(),
    )

    fun hidden(context: Context): String = context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getString(HIDDEN, "").orEmpty()

    fun keep(context: Context, wanted: String) {
        val known = BARS.keys.filter { it in wanted.split(' ') }.joinToString(" ")
        context.getSharedPreferences(STORE, Context.MODE_PRIVATE).edit().putString(HIDDEN, known).apply()
    }

    fun apply(window: Window) {
        val away = hidden(window.context).split(' ')
        val bars = WindowCompat.getInsetsController(window, window.decorView)
        bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        for ((name, type) in BARS) if (name in away) bars.hide(type) else bars.show(type)
    }
}
