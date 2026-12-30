import WebKit
import Foundation

final class PortalViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(PortalPlugin())
    }
}

private let portalHost = "student.srmap.edu.in"
private let portalRoot = "https://student.srmap.edu.in/srmapstudentcorner/"

// An ordinary SRM page without a Capacitor bridge or any injected scripts.
private final class UniversityWindow: UIViewController, WKNavigationDelegate {
    var store: WKWebsiteDataStore!
    var login = true
    var finish: ((Bool) -> Void)?
    private var page: WKWebView!
    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = store
        page = WKWebView(frame: .zero, configuration: config)
        page.navigationDelegate = self
        view = page
        navigationItem.title = login ? "Sign in, then tap Done" : portalHost
        navigationItem.prompt = login ? portalHost : nil
        navigationItem.leftBarButtonItem = UIBarButtonItem(barButtonSystemItem: .cancel, target: self, action: #selector(closeWindow))
        navigationItem.rightBarButtonItem = UIBarButtonItem(barButtonSystemItem: .done, target: self, action: #selector(accept))
        let url = URL(string: portalRoot + (login ? "StudentLoginPage" : "HRDSystem"))!
        page.load(URLRequest(url: url))
    }
    @objc private func accept() { end(true) }
    @objc private func closeWindow() { end(false) }
    private func end(_ accepted: Bool) {
        guard let callback = finish else { return }
        finish = nil
        page.stopLoading()
        dismiss(animated: true) { callback(accepted) }
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, url.scheme == "https", url.host == portalHost,
              (url.port ?? 443) == 443 else { decisionHandler(.cancel); return }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if login && webView.url?.path == "/srmapstudentcorner/HRDSystem" { accept() }
    }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@objc(PortalPlugin)
public final class PortalPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PortalPlugin"
    public let jsName = "Portal"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "report", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise)
    ]
    private lazy var store = WKWebsiteDataStore.nonPersistent()
    private let io = DispatchQueue(label: "in.srmaportal.student.cache")
    private let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpShouldSetCookies = false
        c.httpCookieStorage = nil
        c.urlCache = nil
        c.timeoutIntervalForRequest = 18
        c.timeoutIntervalForResource = 30
        return URLSession(configuration: c, delegate: NoRedirect(), delegateQueue: nil)
    }()

    @objc func open(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController, vc.presentedViewController == nil else {
                call.reject("Cannot present the university portal")
                return
            }
            let screen = UniversityWindow()
            screen.store = self.store
            screen.login = call.getBool("login") ?? true
            screen.finish = { accepted in call.resolve(["done": accepted]) }
            let nav = UINavigationController(rootViewController: screen)
            nav.modalPresentationStyle = .fullScreen
            vc.present(nav, animated: true)
        }
    }

    @objc func report(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        let filter = call.getString("semester") ?? ""
        guard ["1", "2", "3", "4", "5", "6", "10", "22", "23", "33"].contains(id),
              id != "23" || filter.range(of: "^[0-9]{1,6}$", options: .regularExpression) != nil
        else { call.reject("Invalid report"); return }
        let path = id == "33" ? "transaction/studentattendance.jsp" : "report/studentreportresources.jsp"
        let url = URL(string: portalRoot + "students/" + path)!
        DispatchQueue.main.async {
            self.store.httpCookieStore.getAllCookies { cookies in
                let scoped = cookies.filter { cookie in
                    let domain = cookie.domain.trimmingCharacters(in: CharacterSet(charactersIn: "."))
                    return (domain == portalHost || domain == "srmap.edu.in") && url.path.hasPrefix(cookie.path)
                        && (cookie.expiresDate ?? Date.distantFuture) > Date()
                }
                guard !scoped.isEmpty else { call.reject("Please sign in", "AUTH"); return }
                var req = URLRequest(url: url)
                req.httpMethod = "POST"
                req.allHTTPHeaderFields = HTTPCookie.requestHeaderFields(with: scoped)
                req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
                req.setValue(portalRoot + "HRDSystem", forHTTPHeaderField: "Referer")
                let body = "ids=" + id + (id == "23" ? "&filter=" + filter : "")
                req.httpBody = Data(body.utf8)
                self.session.dataTask(with: req) { data, response, error in
                    let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                    if (300...399).contains(status) || status == 401 || status == 403 {
                        call.reject("Please sign in", "AUTH")
                        return
                    }
                    guard error == nil, status == 200, let data = data, data.count <= 4000000,
                          let html = String(data: data, encoding: .utf8)
                    else { call.reject("Unable to reach SRM", "OFFLINE"); return }
                    call.resolve(["html": html])
                }.resume()
            }
        }
    }
    private func snapshot() throws -> URL {
        let base = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                appropriateFor: nil, create: true)
        var dir = base.appendingPathComponent("StudentRecords", isDirectory: true)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var flags = URLResourceValues()
        flags.isExcludedFromBackup = true
        try dir.setResourceValues(flags)
        return dir.appendingPathComponent("academics.json")
    }
    @objc func save(_ call: CAPPluginCall) {
        io.async {
            do {
                let bytes = Data((call.getString("value") ?? "").utf8)
                try bytes.write(to: self.snapshot(), options: [.atomic, .completeFileProtection])
                call.resolve()
            } catch { call.reject("Could not save records") }
        }
    }
    @objc func restore(_ call: CAPPluginCall) {
        io.async {
            do {
                let file = try self.snapshot()
                guard FileManager.default.fileExists(atPath: file.path) else { call.resolve(); return }
                let value = try String(contentsOf: file, encoding: .utf8)
                call.resolve(["value": value])
            } catch { call.reject("Cannot read local records") }
        }
    }
    @objc func clear(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.store = WKWebsiteDataStore.nonPersistent()
            self.io.async {
                do {
                    let file = try self.snapshot()
                    if FileManager.default.fileExists(atPath: file.path) { try FileManager.default.removeItem(at: file) }
                    call.resolve()
                } catch { call.reject("Cannot remove records") }
            }
        }
    }
}
