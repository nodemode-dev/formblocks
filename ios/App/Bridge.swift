import UIKit
import UniformTypeIdentifiers
import WebKit

/// What the page may ask of iOS. The window's ui/android.ts posts {method, args}, the token first, and
/// each call is answered once through __formblocksMobileDone.
@MainActor
final class Bridge: NSObject, WKScriptMessageHandler {
    private weak var host: WebHost?
    private var chosen: (([URL]) -> Void)?

    init(host: WebHost) {
        self.host = host
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let host = host, message.frameInfo.isMainFrame, host.isOurs(message.frameInfo.securityOrigin),
              let body = message.body as? [String: Any], let method = body["method"] as? String else { return }
        let given = body["args"] as? [String] ?? []
        let token = given.first ?? ""
        let second = given.count > 1 ? given[1] : ""
        switch method {
        case "pickOpen":
            pickOpen(token)
        case "pickSave":
            pickSave(token, second)
        case "pickFolder":
            pickFolder(token, second)
        case "folderDone":
            folderDone(token, second)
        case "fileDone":
            fileDone(token, second)
        case "share":
            share(token, second)
        case "filesAccess", "filesAllow":
            answer(token, "yes")
        case "keepAwake":
            UIApplication.shared.isIdleTimerDisabled = token == "yes"
        case "storeSave":
            host.keepPageSettings(body["entries"] as? [String: String] ?? [:])
        default:
            answer(token, "")
        }
    }

    private func answer(_ token: String, _ text: String) {
        guard !token.isEmpty else { return }
        host?.run(PageScript.answer(token: token, text: text))
    }

    private func show(_ screen: UIViewController, orAnswer token: String) {
        host?.showWhenFree(screen) { [weak self] in
            self?.chosen = nil
            self?.answer(token, "")
        }
    }

    // MARK: Opening

    private func pickOpen(_ token: String) {
        pick([UTType.item], token) { [weak self] picked in
            guard let first = picked.first else {
                self?.answer(token, "")
                return
            }
            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                let kept = Files.bringIn(first)
                DispatchQueue.main.async { [weak self] in
                    self?.answer(token, kept?.path ?? "")
                    if kept == nil {
                        self?.host?.say("FormBlocks could not open that file", "It opens .fblk, .ldr, .mpd and .dat files up to 1 GB.")
                    }
                }
            }
        }
    }

    private func pick(_ types: [UTType], _ token: String, _ done: @escaping ([URL]) -> Void) {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: false)
        picker.delegate = self
        picker.allowsMultipleSelection = false
        chosen = done
        show(picker, orAnswer: token)
    }

    // MARK: Saving

    /// The window asks first whether a file goes into FormBlocks' own folder; this is the other answer, any place that
    /// the Files app knows. iOS gives access to a chosen folder and all it holds, so the engine writes there itself and
    /// every later save of the same model reaches the same file.
    private func pickSave(_ token: String, _ given: String) {
        let first = Files.safeName(given, fallback: "FormBlocks.fblk")
        let stem = (first as NSString).deletingPathExtension
        let ending = (first as NSString).pathExtension
        let alert = UIAlertController(title: "Save As", message: "Type a name, then choose the folder to save in.", preferredStyle: .alert)
        alert.addTextField { field in
            field.text = stem
            field.clearButtonMode = .whileEditing
            field.autocorrectionType = .no
        }
        let field = alert.textFields?.first
        let next = UIAlertAction(title: "Choose a Folder...", style: .default) { [weak self] _ in
            var name = Files.safeName(field?.text ?? "", fallback: stem)
            if !ending.isEmpty && (name as NSString).pathExtension.lowercased() != ending.lowercased() {
                name += "." + ending
            }
            self?.chooseFolder(token) { folder in
                self?.settle(token, folder.appendingPathComponent(name))
            }
        }
        alert.addAction(next)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { [weak self] _ in
            self?.answer(token, "")
        })
        alert.preferredAction = next
        show(alert, orAnswer: token)
    }

    private func chooseFolder(_ token: String, _ done: @escaping (URL) -> Void) {
        pick([UTType.folder], token) { [weak self] picked in
            guard let folder = picked.first else {
                self?.answer(token, "")
                return
            }
            guard Places.hold(folder) else {
                self?.answer(token, "")
                self?.host?.say("FormBlocks may not save there", "Choose another folder, or save in FormBlocks and move the file in the Files app.")
                return
            }
            done(folder)
        }
    }

    private func settle(_ token: String, _ place: URL) {
        guard Files.exists(place) else {
            answer(token, place.path)
            return
        }
        let alert = UIAlertController(title: "Replace \(place.lastPathComponent)?", message: "A file with this name is already there.", preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Replace", style: .destructive) { [weak self] _ in
            self?.answer(token, place.path)
        })
        alert.addAction(UIAlertAction(title: "Keep Both", style: .default) { [weak self] _ in
            self?.answer(token, Files.free(place.lastPathComponent, in: place.deletingLastPathComponent()).path)
        })
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { [weak self] _ in
            self?.answer(token, "")
        })
        show(alert, orAnswer: token)
    }

    private func pickFolder(_ token: String, _ given: String) {
        let name = Files.safeName(given, fallback: "FormBlocks")
        chooseFolder(token) { [weak self] folder in
            self?.makeFolder(token, name, in: folder)
        }
    }

    private func makeFolder(_ token: String, _ name: String, in parent: URL) {
        let place = Files.free(name, in: parent)
        do {
            try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
            answer(token, place.path)
        } catch {
            answer(token, "")
            host?.say("FormBlocks could not save there", error.localizedDescription)
        }
    }

    private func fileDone(_ token: String, _ path: String) {
        let file = URL(fileURLWithPath: path)
        let there = !path.isEmpty && Files.exists(file)
        tell(token, files: there ? 1 : 0, of: 1, file: file)
    }

    /// The engine wrote straight into the folder pickFolder made, so nothing is copied; one that stayed empty goes.
    private func folderDone(_ token: String, _ path: String) {
        let folder = URL(fileURLWithPath: path)
        let inside: [String] = path.isEmpty ? [] : ((try? FileManager.default.subpathsOfDirectory(atPath: path)) ?? [])
        if inside.isEmpty && !path.isEmpty {
            try? FileManager.default.removeItem(at: folder)
        }
        tell(token, files: inside.count, of: inside.count, file: folder.appendingPathComponent(folder.lastPathComponent))
    }

    private func tell(_ token: String, files: Int, of all: Int, file: URL) {
        let facts: [String: Any] = ["files": files, "of": all, "name": file.lastPathComponent, "folder": Files.shownName(file.deletingLastPathComponent())]
        let data = (try? JSONSerialization.data(withJSONObject: facts)) ?? Data()
        answer(token, String(decoding: data, as: UTF8.self))
    }

    // MARK: Sharing

    private func share(_ token: String, _ path: String) {
        let file = URL(fileURLWithPath: path)
        guard let host = host, !path.isEmpty, Files.exists(file) else {
            answer(token, "")
            return
        }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        sheet.completionWithItemsHandler = { [weak self] _, completed, _, _ in
            self?.answer(token, completed ? "yes" : "")
        }
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = host.view
            popover.sourceRect = CGRect(x: host.view.bounds.midX, y: host.view.bounds.midY, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        show(sheet, orAnswer: token)
    }
}

extension Bridge: UIDocumentPickerDelegate {
    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finish(urls)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finish([])
    }

    private func finish(_ urls: [URL]) {
        let done = chosen
        chosen = nil
        done?(urls)
    }
}
