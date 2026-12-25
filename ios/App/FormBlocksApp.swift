import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        return true
    }

    func applicationWillTerminate(_ application: UIApplication) {
        PythonEngine.shared.stop()
    }

    override func buildMenu(with builder: UIMenuBuilder) {
        super.buildMenu(with: builder)
        guard builder.system == UIMenuSystem.main else { return }
        let taken: [UIMenu.Identifier] = [.file, .undoRedo, .find, .format, .view]
        for menu in taken {
            builder.remove(menu: menu)
        }
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var host: WebHost?
    private var extra: UIBackgroundTaskIdentifier = .invalid

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let made = WebHost()
        let shown = UIWindow(windowScene: windowScene)
        shown.rootViewController = made
        shown.makeKeyAndVisible()
        host = made
        window = shown
        take(connectionOptions.urlContexts)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        take(URLContexts)
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        endExtraTime()
        extra = UIApplication.shared.beginBackgroundTask(withName: "FormBlocks finishes saving") { [weak self] in
            self?.endExtraTime()
        }
    }

    func sceneWillEnterForeground(_ scene: UIScene) {
        endExtraTime()
        host?.cameBack()
    }

    func sceneDidDisconnect(_ scene: UIScene) {
        endExtraTime()
    }

    private func take(_ contexts: Set<UIOpenURLContext>) {
        let files = contexts.map { $0.url }.filter { $0.isFileURL }
        if !files.isEmpty {
            host?.openFiles(files)
        }
    }

    private func endExtraTime() {
        guard extra != .invalid else { return }
        let ending = extra
        extra = .invalid
        UIApplication.shared.endBackgroundTask(ending)
    }
}
