// The Lampa server for a Mac: a menu bar icon that runs node (server/alloha.mjs) and TorrServer hidden, with the address in
// its menu; the Mac's counterpart of server/windows/LampaServer.cs. Built by tools/build-mac.sh with swiftc.
// Its settings, torrents and log are in ~/Library/Application Support/LampaX Server.
// --quiet: started without the window with the address (CI)
import AppKit
import ServiceManagement

let port = 8790
let torrPort = 18790 // not TorrServer's own 8090: the owner may run another one there

final class Server: NSObject, NSApplicationDelegate, NSMenuDelegate {
    let res = Bundle.main.resourceURL!
    let data = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("LampaX Server")
    var bin: URL { res.appendingPathComponent("bin") }
    var smart: URL { data.appendingPathComponent("smart") }
    var settings: URL { data.appendingPathComponent("settings.txt") }
    var logFile: URL { data.appendingPathComponent("server.log") }
    var logHandle: FileHandle!
    var children: [String: Process] = [:]
    var starts: [String: [Date]] = [:]
    var quitting = false
    var item: NSStatusItem!
    var term: DispatchSourceSignal!
    var shown: NSAlert?
    var update = "" // the newer version, when one is out
    var checks: Timer!
    var failure: (String, String)? // shown instead of the address when a start was given up

    func applicationDidFinishLaunching(_ n: Notification) {
        let fm = FileManager.default
        do {
            try fm.createDirectory(at: data.appendingPathComponent("torrserver"), withIntermediateDirectories: true)
            if !fm.fileExists(atPath: settings.path) { try template.write(to: settings, atomically: true, encoding: .utf8) }
            // 0600: the log and what is beside it are the owner's
            guard fm.createFile(atPath: logFile.path, contents: nil, attributes: [.posixPermissions: 0o600]) else { throw CocoaError(.fileWriteUnknown) }
            logHandle = try FileHandle(forWritingTo: logFile)
        } catch {
            alert("Не удалось создать папку сервера", error.localizedDescription + "\n" + data.path, fatal: true)
            NSApp.terminate(nil)
            return
        }
        // what a killed earlier run left: its processes and the smart stream's segments
        sweep()
        try? fm.removeItem(at: smart)
        for _ in 0..<10 where busy(port) || busy(torrPort) { usleep(100_000) } // a swept process lets its port go a moment later
        if busy(port) || busy(torrPort) {
            alert("Порт \(busy(port) ? port : torrPort) уже занят", "Сервер Lampa уже запущен где-то ещё: в Терминале, в Docker или у другого пользователя этого Mac. Остановите его и откройте приложение снова.", fatal: true)
            NSApp.terminate(nil)
            return
        }

        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        let icon = NSImage(contentsOf: res.appendingPathComponent("lampa.icns"))
        icon?.size = NSSize(width: 18, height: 18)
        item.button?.image = icon
        item.button?.toolTip = "LampaX Server"
        item.menu = NSMenu()
        item.menu!.delegate = self

        // kill, or a sign-out: the children end too
        signal(SIGTERM, SIG_IGN)
        term = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
        term.setEventHandler { NSApp.terminate(nil) }
        term.resume()

        // only this Mac reaches TorrServer (127.0.0.1), through the helper's /ts
        start("TorrServer", ["-i", "127.0.0.1", "-p", "\(torrPort)", "-d", data.appendingPathComponent("torrserver").path])
        start("node", ["--env-file-if-exists=" + settings.path, res.appendingPathComponent("app/alloha.mjs").path])
        // a Mac on mains power does not fall asleep under a film on the TV
        let awake = Process()
        awake.executableURL = URL(fileURLWithPath: "/usr/bin/caffeinate")
        awake.arguments = ["-s", "-w", "\(getpid())"]
        try? awake.run()

        // the server knows of a newer version (server/update.mjs): asked a minute after the start, then every six hours
        DispatchQueue.main.asyncAfter(deadline: .now() + 60) { self.checkUpdate() }
        checks = Timer.scheduledTimer(withTimeInterval: 6 * 60 * 60, repeats: true) { _ in self.checkUpdate() }

        let event = NSAppleEventManager.shared().currentAppleEvent
        let atLogin = event?.paramDescriptor(forKeyword: keyAEPropData)?.enumCodeValue == keyAELaunchedAsLogInItem
        if !atLogin && !CommandLine.arguments.contains("--quiet") { DispatchQueue.main.async { self.showAddress() } }
    }

    // opened again while it runs
    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if item != nil { showAddress() }
        return false
    }

    func applicationWillTerminate(_ n: Notification) {
        quitting = true
        guard item != nil else { return } // never started: the processes on the port are not ours
        for p in children.values where p.isRunning { p.terminate() }
        for _ in 0..<20 where children.values.contains(where: { $0.isRunning }) { usleep(100_000) }
        sweep() // TorrServer can take long to leave its peers
        try? FileManager.default.removeItem(at: smart)
    }

    func start(_ name: String, _ args: [String]) {
        let p = Process()
        p.executableURL = bin.appendingPathComponent(name)
        p.arguments = args
        p.currentDirectoryURL = data
        var env = ProcessInfo.processInfo.environment
        env["PATH"] = bin.path + ":/usr/bin:/bin:/usr/sbin:/sbin" // ffmpeg and ffprobe for the helper and TorrServer's /ffp
        env["PORT"] = "\(port)"
        env["LAMPA_DIR"] = res.appendingPathComponent("lampa").path
        env["CURL_IMPERSONATE"] = bin.appendingPathComponent("curl-impersonate").path
        env["TORRSERVER"] = "http://127.0.0.1:\(torrPort)"
        env["SMART_DIR"] = smart.path
        env["TURBO_STATE"] = data.appendingPathComponent("turbo.json").path
        env["ALLOHA_STATE"] = data.appendingPathComponent("alloha_token").path
        p.environment = env
        p.standardInput = FileHandle.nullDevice
        p.standardOutput = logHandle
        p.standardError = logHandle
        p.terminationHandler = { p in
            DispatchQueue.main.async {
                if self.quitting { return }
                // a crash: started again, but not in a loop
                let recent = (self.starts[name] ?? []).filter { $0.timeIntervalSinceNow > -60 }
                self.log("\(name) stopped (code \(p.terminationStatus))")
                if recent.count > 3 {
                    self.log("\(name) keeps stopping, not started again")
                    self.fail("Сервер остановился", "Подробности: значок Lampa → Журнал сервера. Чтобы запустить снова, выйдите и откройте приложение ещё раз.")
                    return
                }
                if name == "node" { self.sweep(ffmpegOnly: true) }
                DispatchQueue.main.asyncAfter(deadline: .now() + 2) { if !self.quitting { self.start(name, args) } }
            }
        }
        starts[name, default: []].append(Date())
        do { try p.run(); children[name] = p } catch {
            log("could not start \(name): \(error.localizedDescription)")
            fail("Не удалось запустить \(name)", error.localizedDescription)
        }
    }

    // ours that outlived their parent: by the folder they run from, ffmpeg by the folder it writes to
    func sweep(ffmpegOnly: Bool = false) {
        for dir in ffmpegOnly ? [smart] : [smart, bin] {
            // not NSRegularExpression.escapedPattern: it writes / as \/, which pkill does not match
            let path = dir.path.hasPrefix("/private/") ? String(dir.path.dropFirst(8)) : dir.path // Process starts /private/tmp/… as /tmp/…
            let pattern = (path + "/").replacingOccurrences(of: "[\\]\\[\\\\.*^$+?(){}|]", with: "\\\\$0", options: .regularExpression)
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/usr/bin/pkill")
            p.arguments = ["-9", "-U", "\(getuid())", "-f", "--", pattern]
            try? p.run()
            p.waitUntilExit()
        }
    }

    func menuNeedsUpdate(_ menu: NSMenu) { // built as it opens: the network may have changed
        menu.removeAllItems()
        func add(_ title: String, _ action: Selector, _ key: String = "") { menu.addItem(withTitle: title, action: action, keyEquivalent: key).target = self }
        add("Открыть Lampa:  \(url)", #selector(browse))
        add("Скопировать адрес", #selector(copyURL))
        add("Скопировать для Media Station X:  \(ip):\(port)", #selector(copyMSX))
        menu.addItem(.separator())
        add("Запускать при входе в систему", #selector(toggleLogin))
        menu.items.last!.state = SMAppService.mainApp.status == .enabled ? .on : .off
        add("Настройки (ключ TorBox, токены)", #selector(openSettings))
        if update.isEmpty { add("Проверить обновления", #selector(askUpdate)) } else { add("Скачать новую версию \(update)", #selector(download)) }
        add("Журнал сервера", #selector(openLog))
        menu.addItem(.separator())
        add("Выход", #selector(quit), "q")
    }

    // told in a window once a version, then only in the menu; asked: from the menu, it says what it found
    @objc func askUpdate() { checkUpdate(asked: true) }
    func checkUpdate(asked: Bool = false) {
        URLSession.shared.dataTask(with: URL(string: "http://127.0.0.1:\(port)/update" + (asked ? "?now=1" : ""))!) { d, _, _ in
            let j = d.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any] ?? [:]
            let v = j["latest"] as? String ?? ""
            DispatchQueue.main.async {
                if self.quitting { return }
                if v.isEmpty {
                    if !asked { return }
                    if j["failed"] as? Bool == false { self.alert("Обновлений нет", "У вас последняя версия \(j["version"] ?? "").") }
                    else { self.alert("Не удалось проверить обновления", "Попробуйте позже.") }
                    return
                }
                self.update = v
                if !asked && (self.shown != nil || UserDefaults.standard.string(forKey: "told") == v) { return }
                UserDefaults.standard.set(v, forKey: "told")
                let a = NSAlert()
                a.messageText = "Вышла новая версия \(v)"
                a.informativeText = "Скачайте файл и перетащите LampaX Server в «Программы» с заменой, сначала выйдя из него. Настройки и торренты останутся."
                let get = a.addButton(withTitle: "Скачать")
                a.addButton(withTitle: "Позже")
                self.show(a)
                get.action = #selector(self.download)
            }
        }.resume()
    }
    @objc func download() { closeWindow(); NSWorkspace.shared.open(URL(string: "https://github.com/EdemBey/lampa-torbox/releases/latest")!) }

    @objc func browse() { NSWorkspace.shared.open(URL(string: url)!) }
    @objc func copyURL() { copy(url) }
    @objc func copyMSX() { copy("\(ip):\(port)") }
    @objc func openSettings() { text(settings) }
    @objc func openLog() { text(logFile) }
    @objc func quit() { NSApp.terminate(nil) }
    @objc func toggleLogin() {
        // switched off in System Settings: only there can it be switched on again
        if SMAppService.mainApp.status == .requiresApproval { SMAppService.openSystemSettingsLoginItems(); return }
        do { if SMAppService.mainApp.status == .enabled { try SMAppService.mainApp.unregister() } else { try SMAppService.mainApp.register() } } catch {
            alert("Не удалось изменить автозапуск", "Перенесите приложение в папку «Программы» и попробуйте снова.\n" + error.localizedDescription)
        }
    }

    func copy(_ s: String) { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(s, forType: .string) }
    func text(_ f: URL) {
        NSWorkspace.shared.open([f], withApplicationAt: URL(fileURLWithPath: "/System/Applications/TextEdit.app"), configuration: NSWorkspace.OpenConfiguration())
    }
    func log(_ s: String) { logHandle.write(Data((s + "\n").utf8)) }

    func fail(_ title: String, _ info: String) { failure = (title, info); alert(title, info) }
    func showAddress() {
        if let f = failure { alert(f.0, f.1); return }
        let a = NSAlert()
        a.messageText = "Lampa работает"
        a.informativeText = "В браузере на любом устройстве домашней сети:\n\(url)\n\nВ Media Station X на телевизоре:\n\(ip):\(port)\n\nСервер работает, пока значок Lampa есть в строке меню вверху экрана: там же адрес, настройки и выход."
        let open = a.addButton(withTitle: "Открыть Lampa")
        a.addButton(withTitle: "Закрыть")
        show(a)
        open.action = #selector(browseAndClose)
    }
    // fatal: waits for the button, for a start that is given up
    func alert(_ title: String, _ info: String, fatal: Bool = false) {
        let a = NSAlert()
        a.alertStyle = .warning
        a.messageText = title
        a.informativeText = info
        a.addButton(withTitle: "Закрыть")
        if fatal { NSApp.activate(ignoringOtherApps: true); a.runModal() } else { show(a) }
    }
    // An alert as a plain window: a modal one keeps the app from quitting, and with it the Mac from shutting down
    func show(_ a: NSAlert) {
        closeWindow()
        shown = a
        a.layout()
        for b in a.buttons { b.target = self; b.action = #selector(closeWindow) }
        a.window.center()
        NSApp.activate(ignoringOtherApps: true)
        a.window.makeKeyAndOrderFront(nil)
    }
    @objc func closeWindow() { shown?.window.orderOut(nil); shown = nil }
    @objc func browseAndClose() { closeWindow(); browse() }

    var url: String { "http://\(ip):\(port)" }
    // This Mac's address on the home network: the source address of the route to the internet (no packet is sent). A TV
    // reaches it there; CDNVideoHub's video also refuses a page opened as localhost
    var ip: String {
        let s = socket(AF_INET, SOCK_DGRAM, 0)
        defer { close(s) }
        var a = address("8.8.8.8", 53)
        var len = socklen_t(MemoryLayout<sockaddr_in>.size)
        let ok = withUnsafeMutablePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(s, $0, len) == 0 && getsockname(s, $0, &len) == 0 } }
        return ok ? String(cString: inet_ntoa(a.sin_addr)) : "localhost"
    }
    func busy(_ port: Int) -> Bool {
        let s = socket(AF_INET, SOCK_STREAM, 0)
        defer { close(s) }
        var a = address("127.0.0.1", port)
        return withUnsafeMutablePointer(to: &a) { $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { connect(s, $0, socklen_t(MemoryLayout<sockaddr_in>.size)) == 0 } }
    }
    func address(_ ip: String, _ port: Int) -> sockaddr_in {
        var a = sockaddr_in()
        a.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
        a.sin_family = sa_family_t(AF_INET)
        a.sin_port = in_port_t(port).bigEndian
        a.sin_addr.s_addr = inet_addr(ip)
        return a
    }

    let template = """
    # Настройки сервера Lampa. Строка с # в начале не действует: уберите #, впишите значение после =,
    # сохраните и перезапустите сервер (значок Lampa в строке меню → Выход, затем откройте приложение снова).

    # Свой токен API Alloha: поиск Alloha, когда api.kinobox.tv её не нашёл.
    #ALLOHA_TOKEN=

    # Своя ссылка Turbo (obrut): домен и id из ссылки https://<домен>/embed/<id>/...
    #TURBO_DOMAIN=
    #TURBO_ID=

    # Ключ API TorBox (torbox.app → Settings → API Key): его сразу получит Lampa на каждом устройстве, открытая
    # с адреса этого сервера (браузер, Media Station X). Ключ, введённый в Lampa вручную, важнее этого.
    # Прочитать его может любой, кто открывает сервер: все в домашней сети.
    #TORBOX_KEY=

    # OpenSubtitles.com API consumer key (create one in your OpenSubtitles account).
    #OPENSUBTITLES_API_KEY=
    #OPENSUBTITLES_USER_AGENT=LampaX OpenSubtitles/1.0

    # Вход в HDrezka и токен Filmix вводятся в самой Lampa: Настройки → online_mod.

    """
}

let app = NSApplication.shared
let server = Server()
app.delegate = server
app.setActivationPolicy(.accessory) // an icon in the menu bar, none in the Dock
app.run()
