package ai.nodemode.formblocks

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream

object Files {
    private const val NAME_BYTES = 200
    private const val SIZE_MAX = 1L shl 30
    private val unsafe = Regex("[\\p{Cntrl}/\\\\:*?\"<>|]")
    private val known = listOf(".fblk", ".ldr", ".mpd", ".dat")
    private val choosable = known + listOf(".json", ".io", ".zip")
    private val written = setOf("fblk", "ldr", "mpd", "dat", "glb", "obj", "stl", "png", "webm", "mp4", "csv", "tsv", "json", "html", "pdf")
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

    fun safeName(given: String, fallback: String): String {
        val clean = unsafe.replace(given, "_").trim('.', ' ')
        val ending = clean.substringAfterLast('.', "").let { if (it.length in 1..5) ".$it" else "" }
        var stem = clean.removeSuffix(ending)
        while (stem.toByteArray().size > NAME_BYTES) stem = stem.dropLast(if (stem.last().isLowSurrogate()) 2 else 1)
        return (stem.trimEnd('.', ' ') + ending).ifEmpty { fallback }
    }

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
     * addresses only, never file:, at most 1 GiB, and only FormBlocks' own and LDraw files, with .json lists and
     * .io and .zip archives too when the person picked the file themselves. */
    fun bringIn(context: Context, uri: Uri, picked: Boolean = false): File? = runCatching {
        if (uri.scheme != ContentResolver.SCHEME_CONTENT) return null
        val given = displayName(context, uri)?.let { safeName(it, "") }.orEmpty()
        val type = context.contentResolver.getType(uri)?.lowercase()
        val ending = (if (picked) choosable else known).firstOrNull { given.lowercase().endsWith(it) }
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

    fun isModel(path: String): Boolean = known.any { path.lowercase().endsWith(it) }

    /** The name the person left in the save sheet, with the ending asked for when they took it away. */
    fun chosenName(context: Context, uri: Uri, asked: String): String {
        val shown = displayName(context, uri)?.let { safeName(it, "") }.orEmpty()
        val ending = asked.substringAfterLast('.', "")
        return when {
            shown.isEmpty() -> asked
            shown.substringAfterLast('.', "").lowercase() in written -> shown
            ending.isEmpty() -> shown
            else -> "$shown.$ending"
        }
    }

    fun copyOut(context: Context, file: File, uri: Uri): Boolean = runCatching {
        context.contentResolver.openOutputStream(uri, "wt")?.use { out -> FileInputStream(file).use { it.copyTo(out) } } != null
    }.getOrDefault(false)

    /** The path of a document on the device's storage, as a file manager shows it, or nothing when its provider does
     * not say. */
    private fun shownPath(document: Uri): String {
        val id = runCatching { DocumentsContract.getDocumentId(document) }.getOrNull().orEmpty()
        val inside = id.substringAfter(':', "")
        return when {
            document.authority == "com.android.providers.downloads.documents" -> "Download/"
            document.authority != "com.android.externalstorage.documents" -> ""
            id.startsWith("home:") -> "Documents/$inside"
            else -> inside
        }
    }

    fun folderOf(document: Uri): String = shownPath(document).substringBeforeLast('/', "")

    class Copied(val done: Int, val of: Int, val name: String, val folder: String)

    /** Copies a finished folder into the place the person chose, as a new folder there, through document calls only. */
    fun copyTree(context: Context, from: File, tree: Uri): Copied {
        val of = from.walkTopDown().count { it.isFile }
        val resolver = context.contentResolver
        val root = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
        val name = freeName(from.name, childNames(context, tree))
        val top = runCatching { DocumentsContract.createDocument(resolver, root, DocumentsContract.Document.MIME_TYPE_DIR, name) }.getOrNull()
            ?: return Copied(0, of, name, "")
        var done = 0
        fun into(folder: File, parent: Uri) {
            for (child in folder.listFiles().orEmpty().sortedBy { it.name }) {
                val mime = if (child.isDirectory) DocumentsContract.Document.MIME_TYPE_DIR else mimeOf(child.name)
                val made = runCatching { DocumentsContract.createDocument(resolver, parent, mime, child.name) }.getOrNull() ?: continue
                if (child.isDirectory) into(child, made) else if (copyOut(context, child, made)) done++
            }
        }
        into(from, top)
        return Copied(done, of, displayName(context, top) ?: name, shownPath(top).trimEnd('/'))
    }

    private fun mimeOf(name: String): String =
        MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substringAfterLast('.', "").lowercase()) ?: "application/octet-stream"

    private fun childNames(context: Context, tree: Uri): Set<String> = runCatching {
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
        context.contentResolver.query(children, arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)?.use { cursor ->
            generateSequence { if (cursor.moveToNext()) cursor.getString(0).orEmpty() else null }.map { it.lowercase() }.toSet()
        }
    }.getOrNull().orEmpty()

    private fun freeName(name: String, taken: Set<String>): String {
        var free = name
        var n = 2
        while (free.lowercase() in taken) free = "$name (${n++})"
        return free
    }

    private fun links(context: Context) = context.getSharedPreferences("saved-places", Context.MODE_PRIVATE)

    /** Remembers which document a model's working copy belongs to, so Save still reaches it after the app restarts. */
    fun link(context: Context, file: File, uri: Uri) {
        val kept = links(context)
        val change = kept.edit()
        kept.all.keys.filterNot { File(it).exists() || it == file.path }.forEach { change.remove(it) }
        change.putString(file.path, uri.toString()).apply()
    }

    fun linked(context: Context, path: String): Uri? = links(context).getString(path, null)?.let { Uri.parse(it) }
}
