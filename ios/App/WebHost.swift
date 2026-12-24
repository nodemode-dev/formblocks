import GameController
import UIKit
import WebKit

/// The one screen: a web view on the engine's own address, with the splash or a plain message over it.
final class WebHost: UIViewController {
    private static let ink = UIColor(red: 10 / 255, green: 10 / 255, blue: 10 / 255, alpha: 1)

    private let cover = CoverView()
    private var web: WKWebView?
    private var address: PythonEngine.Address?
    private var bridge: Bridge?
    private var colour: NSKeyValueObservation?
    /// The engine's script for the page now shown. A reload may run it again; every new load asks for a fresh one.
    private var kept = ""
    private var form = ""
    private var keyboard = false
    private var loaded = false
    private var checking = false
    private var waiting: [String] = []
    private var losses: [Date] = []

    private lazy var probe: URLSession = {
        let settings = URLSessionConfiguration.ephemeral
        settings.timeoutIntervalForRequest = 3
        settings.timeoutIntervalForResource = 3
        settings.waitsForConnectivity = false
        return URLSession(configuration: settings)
    }()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = WebHost.ink
        cover.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(cover)
        NSLayoutConstraint.activate([
            cover.topAnchor.constraint(equalTo: view.topAnchor),
            cover.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            cover.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            cover.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        cover.again = { [weak self] in
            self?.startEngine()
        }
        let centre = NotificationCenter.default
        let devices: [Notification.Name] = [.GCMouseDidConnect, .GCMouseDidDisconnect, .GCKeyboardDidConnect, .GCKeyboardDidDisconnect]
        for name in devices {
            centre.addObserver(self, selector: #selector(devicesChanged), name: name, object: nil)
        }
        centre.addObserver(self, selector: #selector(keyboardShown), name: UIResponder.keyboardDidShowNotification, object: nil)
        centre.addObserver(self, selector: #selector(keyboardGone), name: UIResponder.keyboardDidHideNotification, object: nil)
        startEngine()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        reform()
    }

    override var preferredStatusBarStyle: UIStatusBarStyle {
        var red: CGFloat = 0
        var green: CGFloat = 0
        var blue: CGFloat = 0
        var alpha: CGFloat = 0
        guard let behind = view.backgroundColor, behind.getRed(&red, green: &green, blue: &blue, alpha: &alpha) else { return .lightContent }
        return 0.299 * red + 0.587 * green + 0.114 * blue > 0.6 ? .darkContent : .lightContent
    }

    // MARK: The engine

    private func startEngine() {
        cover.showStarting()
        PythonEngine.shared.start { [weak self] result in
            switch result {
            case .success(let address):
                self?.open(address)
            case .failure(let failure):
                self?.fail(failure.text)
            }
        }
    }

    private func fail(_ text: String) {
        cover.showFailure(text)
        view.bringSubviewToFront(cover)
    }

    func cameBack() {
        guard let address = address, !checking else { return }
        checking = true
        ask(address) { [weak self] alive in
            guard let self = self else { return }
            if alive {
                self.checking = false
                self.announceReturn()
                return
            }
            PythonEngine.shared.resume { [weak self] result in
                guard let self = self else { return }
                self.checking = false
                switch result {
                case .success(let now) where now == address:
                    self.announceReturn()
                case .success(let now):
                    self.open(now)
                case .failure(let failure):
                    self.fail(failure.text)
                }
            }
        }
    }

    private func ask(_ address: PythonEngine.Address, _ done: @escaping (Bool) -> Void) {
        guard let url = URL(string: address.origin + "/api/health") else {
            done(false)
            return
        }
        probe.dataTask(with: url) { _, response, _ in
            let alive = (response as? HTTPURLResponse)?.statusCode == 200
            DispatchQueue.main.async { done(alive) }
        }.resume()
    }

    private func announceReturn() {
        if web?.url == nil, let address = address {
            open(address)
            return
        }
        run("window.dispatchEvent(new CustomEvent('form-resume'));")
        web?.becomeFirstResponder()
    }

    // MARK: The page

    private func open(_ address: PythonEngine.Address) {
        self.address = address
        loaded = false
        PythonEngine.shared.windowScript { [weak self] script in
            guard let self = self, self.address == address else { return }
            self.load(address, script)
        }
    }

    private func load(_ address: PythonEngine.Address, _ script: String) {
        kept = script
        UIApplication.shared.isIdleTimerDisabled = false
        form = formNow()
        keyboard = GCKeyboard.coalesced != nil
        if web == nil {
            web = makeWeb()
        }
        setScripts()
        if let url = URL(string: address.origin + "/") {
            _ = web?.load(URLRequest(url: url))
        }
    }

    private func setScripts() {
        guard let web = web, let address = address else { return }
        let scripts = web.configuration.userContentController
        scripts.removeAllUserScripts()
        if !kept.isEmpty {
            scripts.addUserScript(WKUserScript(source: kept, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let source = PageScript.whole(address: address, form: form, keyboard: keyboard)
        scripts.addUserScript(WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    private func makeWeb() -> WKWebView {
        let settings = WKWebViewConfiguration()
        settings.websiteDataStore = WKWebsiteDataStore.nonPersistent()
        settings.allowsInlineMediaPlayback = true
        settings.applicationNameForUserAgent = "FormBlocks-iOS"
        settings.defaultWebpagePreferences.preferredContentMode = .mobile
        let listener = Bridge(host: self)
        bridge = listener
        settings.userContentController.add(listener, name: "formblocks")

        let made = WKWebView(frame: view.bounds, configuration: settings)
        made.translatesAutoresizingMaskIntoConstraints = false
        made.navigationDelegate = self
        made.uiDelegate = self
        made.isOpaque = false
        made.backgroundColor = WebHost.ink
        made.scrollView.backgroundColor = WebHost.ink
        made.scrollView.bounces = false
        made.scrollView.contentInsetAdjustmentBehavior = .never
        made.allowsLinkPreview = false
        made.allowsBackForwardNavigationGestures = false
        #if DEBUG
        made.isInspectable = true
        #endif
        view.insertSubview(made, belowSubview: cover)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            made.topAnchor.constraint(equalTo: safe.topAnchor),
            made.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            made.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            made.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor)
        ])
        colour = made.observe(\.underPageBackgroundColor, options: [.new]) { [weak self] _, _ in
            DispatchQueue.main.async { self?.matchPage() }
        }
        return made
    }

    private func matchPage() {
        guard loaded, let web = web, let behind = web.underPageBackgroundColor else { return }
        view.backgroundColor = behind
        setNeedsStatusBarAppearanceUpdate()
    }

    func run(_ script: String) {
        web?.evaluateJavaScript(script, completionHandler: nil)
    }

    func isOurs(_ url: URL?) -> Bool {
        guard let url = url, let ours = address.flatMap({ URL(string: $0.origin) }) else { return false }
        return url.scheme == "http" && url.host == ours.host && url.port == ours.port
    }

    func isOurs(_ origin: WKSecurityOrigin) -> Bool {
        guard let ours = address.flatMap({ URL(string: $0.origin) }) else { return false }
        return origin.protocol == "http" && origin.host == ours.host && origin.port == ours.port
    }

    private func openOutside(_ url: URL) {
        guard let scheme = url.scheme?.lowercased(), ["http", "https", "mailto"].contains(scheme) else { return }
        UIApplication.shared.open(url, options: [:], completionHandler: nil)
    }

    // MARK: Models from other apps

    func openFiles(_ files: [URL]) {
        DispatchQueue.global(qos: .userInitiated).async {
            let kept = files.compactMap { Files.bringIn($0) }
            let refused = files.count - kept.count
            DispatchQueue.main.async { [weak self] in
                self?.hand(kept.map { $0.path })
                if refused > 0 {
                    self?.say("FormBlocks could not open that file", "It opens .fblk, .ldr, .mpd and .dat files up to 1 GB.")
                }
            }
        }
    }

    private func hand(_ paths: [String]) {
        guard !paths.isEmpty else { return }
        if loaded {
            run(PageScript.open(paths: paths))
        } else {
            waiting.append(contentsOf: paths)
        }
    }

    func say(_ title: String, _ text: String) {
        let alert = UIAlertController(title: title, message: text, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        showWhenFree(alert) {}
    }

    /// Presents once the sheet before this one has closed: iOS drops a screen presented while another still leaves.
    func showWhenFree(_ screen: UIViewController, tries: Int = 20, refused: @escaping () -> Void) {
        if presentedViewController == nil {
            present(screen, animated: true)
        } else if tries > 0 {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [weak self] in
                self?.showWhenFree(screen, tries: tries - 1, refused: refused)
            }
        } else {
            refused()
        }
    }

    // MARK: Size, mouse and keyboard

    private func formNow() -> String {
        if traitCollection.userInterfaceIdiom == .phone { return "phone" }
        let width = view.bounds.width
        if width >= 1024 && !GCMouse.mice().isEmpty { return "desktop" }
        return width >= 600 ? "tablet" : "phone"
    }

    private func reform() {
        guard web != nil else { return }
        let nowForm = formNow()
        let nowKeyboard = GCKeyboard.coalesced != nil
        guard nowForm != form || nowKeyboard != keyboard else { return }
        form = nowForm
        keyboard = nowKeyboard
        setScripts()
        run(PageScript.changed(form: form, keyboard: keyboard))
    }

    @objc private func devicesChanged() {
        DispatchQueue.main.async { [weak self] in
            self?.reform()
        }
    }

    @objc private func keyboardShown() {
        run("(function () { var at = document.activeElement; if (at && at !== document.body) at.scrollIntoView({ block: 'nearest', inline: 'nearest' }); })();")
    }

    @objc private func keyboardGone() {
        web?.scrollView.setContentOffset(.zero, animated: false)
    }
}

extension WebHost: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        let made = url.scheme == "blob" && url.absoluteString.hasPrefix("blob:" + (address?.origin ?? "none"))
        if navigationAction.shouldPerformDownload {
            return made || isOurs(url) ? .download : .cancel
        }
        let main = navigationAction.targetFrame?.isMainFrame ?? true
        if isOurs(url) || (!main && (made || url.scheme == "about" || url.scheme == "data")) {
            return .allow
        }
        if navigationAction.navigationType == .linkActivated {
            openOutside(url)
        }
        return .cancel
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard isOurs(webView.url) else { return }
        loaded = true
        matchPage()
        cover.hide()
        webView.becomeFirstResponder()
        let paths = waiting
        waiting = []
        hand(paths)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let code = (error as NSError).code
        if code == NSURLErrorCancelled || code == 102 { return }
        fail("The window did not load: \(error.localizedDescription)")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        let now = Date()
        losses = losses.filter { now.timeIntervalSince($0) < 60 } + [now]
        guard losses.count <= 3, let address = address else {
            losses = []
            fail("iOS closed the window several times in a row, most often because memory ran out. Close other apps, or open a smaller model, then try again.")
            return
        }
        open(address)
    }
}

extension WebHost: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url, !isOurs(url) {
            openOutside(url)
        }
        return nil
    }
}

extension WebHost: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String) async -> URL? {
        let folder = Files.documents.appendingPathComponent("Exports")
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return Files.free(Files.safeName(suggestedFilename, fallback: "FormBlocks"), in: folder)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        say("The file was not saved", error.localizedDescription)
    }
}

/// The splash while the engine starts, in the launch screen's colours and with its mark in the same place, and the
/// plain message with a Try Again button when something fails.
private final class CoverView: UIView {
    var again: (() -> Void)?

    private let mark = UIImageView(image: UIImage(named: "LaunchMark"))
    private let title = UILabel()
    private let spinner = UIActivityIndicatorView(style: .medium)
    private let reason = UITextView()
    private let button = UIButton(type: .system)
    private let quiet = UIColor(red: 168 / 255, green: 168 / 255, blue: 184 / 255, alpha: 1)

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = UIColor(red: 10 / 255, green: 10 / 255, blue: 10 / 255, alpha: 1)
        title.font = UIFont.preferredFont(forTextStyle: .subheadline)
        title.adjustsFontForContentSizeCategory = true
        title.textColor = quiet
        title.textAlignment = .center
        title.numberOfLines = 0
        spinner.color = quiet
        reason.isEditable = false
        reason.backgroundColor = .clear
        reason.textColor = UIColor(white: 0.93, alpha: 1)
        reason.font = UIFont.preferredFont(forTextStyle: .body)
        reason.adjustsFontForContentSizeCategory = true
        reason.textAlignment = .center
        var look = UIButton.Configuration.filled()
        look.title = "Try Again"
        look.baseBackgroundColor = UIColor(red: 1, green: 160 / 255, blue: 64 / 255, alpha: 1)
        look.baseForegroundColor = .black
        button.configuration = look
        button.addTarget(self, action: #selector(pressed), for: .touchUpInside)

        for part in [mark, title, spinner, reason, button] as [UIView] {
            part.translatesAutoresizingMaskIntoConstraints = false
            addSubview(part)
        }
        let safe = safeAreaLayoutGuide
        let width = reason.widthAnchor.constraint(equalToConstant: 520)
        width.priority = .defaultHigh
        NSLayoutConstraint.activate([
            mark.centerXAnchor.constraint(equalTo: centerXAnchor),
            mark.centerYAnchor.constraint(equalTo: centerYAnchor),
            mark.widthAnchor.constraint(equalToConstant: 72),
            mark.heightAnchor.constraint(equalToConstant: 72),
            title.topAnchor.constraint(equalTo: mark.bottomAnchor, constant: 18),
            title.centerXAnchor.constraint(equalTo: centerXAnchor),
            title.leadingAnchor.constraint(greaterThanOrEqualTo: safe.leadingAnchor, constant: 24),
            spinner.topAnchor.constraint(equalTo: title.bottomAnchor, constant: 18),
            spinner.centerXAnchor.constraint(equalTo: centerXAnchor),
            reason.topAnchor.constraint(equalTo: title.bottomAnchor, constant: 12),
            reason.centerXAnchor.constraint(equalTo: centerXAnchor),
            reason.leadingAnchor.constraint(greaterThanOrEqualTo: safe.leadingAnchor, constant: 24),
            width,
            button.topAnchor.constraint(equalTo: reason.bottomAnchor, constant: 12),
            button.centerXAnchor.constraint(equalTo: centerXAnchor),
            button.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
            button.bottomAnchor.constraint(equalTo: safe.bottomAnchor, constant: -24)
        ])
        showStarting()
    }

    required init?(coder: NSCoder) {
        return nil
    }

    func showStarting() {
        title.text = "Starting FormBlocks"
        reason.isHidden = true
        button.isHidden = true
        spinner.startAnimating()
        isHidden = false
    }

    func showFailure(_ text: String) {
        title.text = "FormBlocks could not go on"
        reason.text = text
        reason.isHidden = false
        button.isHidden = false
        spinner.stopAnimating()
        isHidden = false
    }

    func hide() {
        spinner.stopAnimating()
        isHidden = true
    }

    @objc private func pressed() {
        again?()
    }
}
