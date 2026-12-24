import Foundation

/// The engine: FormBlocks' own Python, inside this app, answering on 127.0.0.1.
final class PythonEngine: @unchecked Sendable {
    struct Address: Equatable, Sendable {
        let origin: String
        let key: String
    }

    struct Failure: Error, Sendable {
        let text: String
    }

    static let shared = PythonEngine()

    private let worker = PythonThread()

    private init() {}

    func start(_ done: @escaping (Result<Address, Failure>) -> Void) {
        worker.run {
            let result = PythonEngine.begin()
            DispatchQueue.main.async { done(result) }
        }
    }

    func resume(_ done: @escaping (Result<Address, Failure>) -> Void) {
        worker.run {
            let result = PythonEngine.address(from: PythonEngine.call("resume"))
            DispatchQueue.main.async { done(result) }
        }
    }

    /// The engine's script that puts the window's own settings back and keeps them. A page that loads without it still
    /// works and only starts with first values, so a failure is an empty text.
    func windowScript(_ done: @escaping (String) -> Void) {
        worker.run {
            var script = ""
            if case .success(let text) = PythonEngine.call("window_script") {
                script = text
            }
            let ready = script
            DispatchQueue.main.async { done(ready) }
        }
    }

    func stop() {
        worker.run {
            _ = PythonEngine.call("stop")
        }
    }

    private static func begin() -> Result<Address, Failure> {
        var error: UnsafeMutablePointer<CChar>?
        let running = fb_python_start(Bundle.main.bundlePath, &error)
        if running == 0 {
            return .failure(Failure(text: words(error)))
        }
        Places.reopen()
        let home = Files.home
        do {
            try FileManager.default.createDirectory(at: home, withIntermediateDirectories: true)
        } catch {
            return .failure(Failure(text: error.localizedDescription))
        }
        return address(from: call("start", home.path, Files.documents.path))
    }

    private static func call(_ function: String, _ first: String? = nil, _ second: String? = nil, _ third: String? = nil) -> Result<String, Failure> {
        var error: UnsafeMutablePointer<CChar>?
        let answer: UnsafeMutablePointer<CChar>? = fb_python_call(function, first, second, third, &error)
        guard let answer = answer else {
            return .failure(Failure(text: words(error)))
        }
        let text = String(cString: answer)
        fb_python_free(answer)
        return .success(text)
    }

    private static func words(_ error: UnsafeMutablePointer<CChar>?) -> String {
        guard let error = error else { return "The engine gave no reason." }
        let text = String(cString: error)
        fb_python_free(error)
        return text
    }

    private static func address(from said: Result<String, Failure>) -> Result<Address, Failure> {
        switch said {
        case .failure(let failure):
            return .failure(failure)
        case .success(let text):
            let lines = text.split(separator: "\n", omittingEmptySubsequences: true).map { String($0).trimmingCharacters(in: .whitespaces) }
            guard lines.count == 2, lines[0].hasPrefix("http://127.0.0.1:"), let url = URL(string: lines[0]), let port = url.port else {
                return .failure(Failure(text: "The engine gave no address."))
            }
            return .success(Address(origin: "http://127.0.0.1:\(port)", key: lines[1]))
        }
    }
}

/// One thread for the app's life with a deep stack: Python is started on it and every call from Swift runs on it in turn.
private final class PythonThread: @unchecked Sendable {
    private let gate = NSCondition()
    private var jobs: [() -> Void] = []
    private var thread: Thread?

    func run(_ job: @escaping () -> Void) {
        gate.lock()
        jobs.append(job)
        if thread == nil {
            let made = Thread { [self] in
                self.work()
            }
            made.name = "formblocks-python"
            made.stackSize = 16 * 1024 * 1024
            made.qualityOfService = .userInitiated
            thread = made
            made.start()
        }
        gate.signal()
        gate.unlock()
    }

    private func work() {
        while true {
            gate.lock()
            while jobs.isEmpty {
                gate.wait()
            }
            let job = jobs.removeFirst()
            gate.unlock()
            autoreleasepool {
                job()
            }
        }
    }
}
