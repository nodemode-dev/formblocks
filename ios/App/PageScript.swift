import Foundation

/// What the page is given before its own first script runs: shell.js with this run's facts, and the window's settings.
enum PageScript {
    private static let largest = 8 * 1024 * 1024

    static func whole(address: PythonEngine.Address, form: String, keyboard: Bool) -> String {
        let facts: [String: Any] = [
            "origin": address.origin,
            "token": address.key,
            "platform": platform(form: form, keyboard: keyboard),
            "saved": saved()
        ]
        return "\(source)(\(json(facts)));"
    }

    static func changed(form: String, keyboard: Bool) -> String {
        let now = json(platform(form: form, keyboard: keyboard))
        return "window.__FORM_PLATFORM__ = Object.freeze(\(now)); window.dispatchEvent(new CustomEvent('form-platform'));"
    }

    static func answer(token: String, text: String) -> String {
        "window.__formblocksMobileDone && window.__formblocksMobileDone(\(json(token)), \(json(text)));"
    }

    static func open(paths: [String]) -> String {
        "(function f(n) { if (window.__formblocksOpen) window.__formblocksOpen(\(json(paths))); else if (n < 120) setTimeout(function () { f(n + 1); }, 250); })(0);"
    }

    static func keep(_ entries: [String: String]) {
        guard let data = try? JSONEncoder().encode(entries), data.count <= largest else { return }
        try? data.write(to: store, options: .atomic)
    }

    private static func platform(form: String, keyboard: Bool) -> [String: Any] {
        ["os": "ios", "form": form, "keyboard": keyboard]
    }

    private static var store: URL {
        Files.home.appendingPathComponent("window-store.json")
    }

    private static func saved() -> [String: String] {
        guard let data = try? Data(contentsOf: store) else { return [:] }
        return (try? JSONDecoder().decode([String: String].self, from: data)) ?? [:]
    }

    private static let source: String = {
        guard let url = Bundle.main.url(forResource: "shell", withExtension: "js"),
              let text = try? String(contentsOf: url, encoding: .utf8) else { return "(function () {})" }
        return text.trimmingCharacters(in: .whitespacesAndNewlines)
    }()

    private static func json(_ value: Any) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed]) else { return "null" }
        return String(decoding: data, as: UTF8.self)
    }
}
