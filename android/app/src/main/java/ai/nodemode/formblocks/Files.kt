package ai.nodemode.formblocks

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.provider.OpenableColumns
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream

object Files {
    private const val NAME_MAX = 120
    private const val SIZE_MAX = 1L shl 30
    private val unsafe = Regex("[^A-Za-z0-9 ._()-]")
    private val known = listOf(".fblk", ".ldr", ".mpd", ".dat")
    private val byType = mapOf(
        "application/x-formblocks" to ".fblk",
        "application/x-ldraw" to ".ldr",
        "model/vnd.ldraw" to ".ldr",
        "application/x-multi-part-ldraw" to ".mpd",
    )

    fun home(context: Context): File = context.filesDir.canonicalFile

    fun data(context: Context): File = File(home(context), "FormBlocks").canonicalFile

    @Suppress("DEPRECATION")
    fun documents(): File = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), "FormBlocks")

    fun allFiles(): Boolean = Environment.isExternalStorageManager()

    fun inside(context: Context, path: String): File? {
        val file = runCatching { File(path).canonicalFile }.getOrNull() ?: return null
        val root = data(context)
        return file.takeIf { it.isFile && it.path.startsWith(root.path + File.separator) }
    }

    fun safeName(given: String, fallback: String): String =
        unsafe.replace(given, "_").trim('.', ' ').take(NAME_MAX).ifEmpty { fallback }

    fun displayName(context: Context, uri: Uri): String? = runCatching {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/')

    private fun copyCapped(input: InputStream, out: OutputStream): Boolean {
        val buffer = ByteArray(64 * 1024)
        var total = 0L
        while (true) {
            val n = input.read(buffer)
            if (n < 0) return true
            total += n
            if (total > SIZE_MAX) return false
            out.write(buffer, 0, n)
        }
    }

    /** A model handed over by another app or picked in Android's open sheet, copied into the app's Inbox: content:
     * addresses only, never file:, at most 1 GiB, and only FormBlocks' own and LDraw files. */
    fun bringIn(context: Context, uri: Uri): File? = runCatching {
        if (uri.scheme != ContentResolver.SCHEME_CONTENT) return null
        val given = displayName(context, uri)?.let { safeName(it, "") }.orEmpty()
        val type = context.contentResolver.getType(uri)?.lowercase()
        val ending = known.firstOrNull { given.lowercase().endsWith(it) }
        val name = when {
            ending != null -> given
            byType[type] != null -> given.ifEmpty { "Model" } + byType[type]
            else -> return null
        }
        val inbox = File(data(context), "Inbox").apply { mkdirs() }
        val stem = name.substringBeforeLast('.')
        val ext = name.substringAfterLast('.')
        var target = File(inbox, name)
        var n = 2
        while (target.exists()) target = File(inbox, "$stem ($n).$ext").also { n++ }
        val kept = try {
            context.contentResolver.openInputStream(uri)?.use { input -> FileOutputStream(target).use { copyCapped(input, it) } } == true
        } catch (e: Exception) {
            false
        }
        if (!kept) {
            target.delete()
            return null
        }
        target
    }.getOrNull()

    /** A fresh folder in the app's Exports for one save, so the engine writes there and the app copies it out. */
    fun staging(context: Context, name: String): File {
        val base = File(data(context), "Exports").apply { mkdirs() }
        var n = 1
        var folder = File(base, "save-$n")
        while (folder.exists()) folder = File(base, "save-${++n}")
        folder.mkdirs()
        return File(folder, safeName(name, "FormBlocks"))
    }

    fun copyOut(context: Context, file: File, uri: Uri): Boolean = runCatching {
        context.contentResolver.openOutputStream(uri, "wt")?.use { out -> FileInputStream(file).use { it.copyTo(out) } } != null
    }.getOrDefault(false)
}
