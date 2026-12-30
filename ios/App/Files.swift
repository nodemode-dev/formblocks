import Foundation

/// Where things are on the iPhone or iPad, and models brought in from other places.
enum Files {
    static let kinds = ["fblk", "ldr", "mpd", "dat"]
    static let archives = ["io", "zip"]
    private static let largest = 1 << 30
    private static let longestName = 120

    static var home: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    }

    static var documents: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    }

    static func safeName(_ given: String, fallback: String) -> String {
        let banned = CharacterSet(charactersIn: "/\\:").union(.controlCharacters)
        let cleaned = given.components(separatedBy: banned).joined(separator: "_").trimmingCharacters(in: CharacterSet(charactersIn: ". "))
        let short = String(cleaned.prefix(longestName))
        return short.isEmpty ? fallback : short
    }

    /// A folder's name as the Files app shows it: the app's own Documents is "FormBlocks" there.
    static func shownName(_ folder: URL) -> String {
        if folder.resolvingSymlinksInPath().path == documents.resolvingSymlinksInPath().path { return "FormBlocks" }
        return FileManager.default.displayName(atPath: folder.path)
    }

    static func exists(_ url: URL) -> Bool {
        FileManager.default.fileExists(atPath: url.path)
    }

    /// The first name in folder that nothing has yet: "House.fblk", then "House 2.fblk".
    static func free(_ name: String, in folder: URL) -> URL {
        let whole = name as NSString
        let stem = whole.deletingPathExtension
        let ending = whole.pathExtension
        var place = folder.appendingPathComponent(name)
        var number = 2
        while exists(place) {
            place = folder.appendingPathComponent(ending.isEmpty ? "\(stem) \(number)" : "\(stem) \(number).\(ending)")
            number += 1
        }
        return place
    }

    static func isInside(_ url: URL, _ folder: URL) -> Bool {
        let base = folder.resolvingSymlinksInPath().path
        return url.resolvingSymlinksInPath().path.hasPrefix(base.hasSuffix("/") ? base : base + "/")
    }

    /// A model the person picked or tapped. One that is already in the app's own folder is opened where it is; any
    /// other is copied into the Opened folder first, so the original is never changed. The window's own open sheet also
    /// takes the .json files FormBlocks saves (presets, workspaces, favourites); they are only read once, so their copy
    /// goes where iOS clears up by itself.
    static func bringIn(_ url: URL, picked: Bool = false) -> URL? {
        let kind = url.pathExtension.lowercased()
        let once = picked && kind == "json"
        guard once || kinds.contains(kind) || (picked && archives.contains(kind)) else { return nil }
        let scoped = url.startAccessingSecurityScopedResource()
        defer {
            if scoped {
                url.stopAccessingSecurityScopedResource()
            }
        }
        let handedOver = isInside(url, documents.appendingPathComponent("Inbox"))
        if isInside(url, documents) && !handedOver {
            return exists(url) ? url : nil
        }
        let opened = once ? FileManager.default.temporaryDirectory.appendingPathComponent("Imports") : documents.appendingPathComponent("Opened")
        var kept: URL?
        var refused: NSError?
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: &refused) { readable in
            do {
                let size = try readable.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
                guard size <= largest else { return }
                try FileManager.default.createDirectory(at: opened, withIntermediateDirectories: true)
                let place = free(safeName(url.lastPathComponent, fallback: "Model.ldr"), in: opened)
                try FileManager.default.copyItem(at: readable, to: place)
                kept = place
            } catch {
                kept = nil
            }
        }
        if handedOver && kept != nil {
            try? FileManager.default.removeItem(at: url)
        }
        return kept
    }
}

/// Folders outside the app that the person chose to save in. iOS lets the app back into them after a restart through a
/// bookmark, so a recent model kept there still opens and saves.
enum Places {
    private static let most = 24
    private static let lock = NSLock()
    private static var held: [String: URL] = [:]

    private static var list: URL {
        Files.home.appendingPathComponent("places.json")
    }

    static func hold(_ folder: URL) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        if held[folder.path] != nil { return true }
        guard folder.startAccessingSecurityScopedResource() else {
            return Files.isInside(folder, Files.documents)
        }
        held[folder.path] = folder
        guard let mark = try? folder.bookmarkData() else { return true }
        var marks = saved()
        marks.append(mark.base64EncodedString())
        keep(Array(marks.suffix(most)))
        return true
    }

    static func reopen() {
        lock.lock()
        defer { lock.unlock() }
        var known: [String] = []
        for text in saved() {
            var stale = false
            guard let mark = Data(base64Encoded: text),
                  let folder = try? URL(resolvingBookmarkData: mark, options: [], relativeTo: nil, bookmarkDataIsStale: &stale) else { continue }
            var renewed: Data?
            if held[folder.path] == nil && folder.startAccessingSecurityScopedResource() {
                held[folder.path] = folder
                renewed = stale ? (try? folder.bookmarkData()) : nil
            }
            known.append(renewed?.base64EncodedString() ?? text)
        }
        keep(known)
    }

    private static func saved() -> [String] {
        guard let data = try? Data(contentsOf: list) else { return [] }
        return (try? JSONDecoder().decode([String].self, from: data)) ?? []
    }

    private static func keep(_ marks: [String]) {
        guard let data = try? JSONEncoder().encode(marks) else { return }
        try? FileManager.default.createDirectory(at: Files.home, withIntermediateDirectories: true)
        try? data.write(to: list, options: .atomic)
    }
}
