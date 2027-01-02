//
// Copyright 2026 - 2027 Materia Technologies, Inc.
//
// SPDX-License-Identifier: MIT
//

//  2026-12-28  Mark Stega & Claude
//              Created

// ChamTerm's macOS native client, proof of concept: one AppKit window per process, holding WKWebView, with one shell
// per window in a PTY. The page (../page) is served from the app bundle on the chamterm:// scheme and reaches the
// shell only through a script message handler.
import AppKit
import CPty
import Darwin
import WebKit

let environment = ProcessInfo.processInfo.environment
let checkFile = environment["CHAMTERM_CHECK"]
let bench = environment["CHAMTERM_BENCH"] ?? ""
let maxMessage = 64 * 1024

func checkLine(_ line: String) {
    guard let checkFile, let handle = FileHandle(forWritingAtPath: checkFile) else { return }
    handle.seekToEndOfFile()
    handle.write(Data((line + "\n").utf8))
    try? handle.close()
}

/// Milliseconds since this process started, from the kernel's record of its start.
func sinceStart() -> Int {
    var info = kinfo_proc()
    var size = MemoryLayout<kinfo_proc>.stride
    var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
    guard sysctl(&mib, 4, &info, &size, nil, 0) == 0 else { return -1 }
    let start = info.kp_proc.p_un.__p_starttime
    let started = Double(start.tv_sec) * 1000 + Double(start.tv_usec) / 1000
    return Int(Date().timeIntervalSince1970 * 1000 - started)
}

/// Only http and https links with a host leave for the browser.
func mayOpen(_ text: String) -> URL? {
    guard let url = URL(string: text), url.scheme == "http" || url.scheme == "https", url.host?.isEmpty == false,
          !text.unicodeScalars.contains(where: { CharacterSet.whitespacesAndNewlines.contains($0) || CharacterSet.controlCharacters.contains($0) })
    else { return nil }
    return url
}

/// A shell in a PTY. Output is read on the main queue as it arrives.
final class Pty {
    let master: Int32
    let pid: pid_t
    private var reader: DispatchSourceRead?
    private var exitWatch: DispatchSourceProcess?
    private var partial = Data() // the start of a UTF-8 sequence that the next read completes

    init(argv: [String], env: [String], cwd: String, rows: Int, cols: Int,
         onOutput: @escaping (String) -> Void, onExit: @escaping (Int32) -> Void) throws {
        var cArgv = argv.map { strdup($0) } + [nil]
        var cEnv = env.map { strdup($0) } + [nil]
        defer {
            cArgv.forEach { free($0) }
            cEnv.forEach { free($0) }
        }
        var fd: Int32 = -1
        let child = cpty_spawn(argv[0], &cArgv, &cEnv, cwd, UInt16(rows), UInt16(cols), &fd)
        guard child > 0 else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
        master = fd
        pid = child
        _ = fcntl(master, F_SETFL, fcntl(master, F_GETFL) | O_NONBLOCK)

        let reader = DispatchSource.makeReadSource(fileDescriptor: master, queue: .main)
        reader.setEventHandler { [weak self] in self?.drain(onOutput) }
        reader.resume()
        self.reader = reader

        // When the shell ends, its last output is read, then the window hears of it.
        let exitWatch = DispatchSource.makeProcessSource(identifier: pid, eventMask: .exit, queue: .main)
        exitWatch.setEventHandler { [weak self] in
            guard let self else { return }
            self.drain(onOutput)
            var status: Int32 = 0
            waitpid(self.pid, &status, 0)
            self.reader?.cancel()
            self.exitWatch?.cancel()
            close(self.master)
            onExit((status >> 8) & 0xff)
        }
        exitWatch.resume()
        self.exitWatch = exitWatch
    }

    private func drain(_ onOutput: (String) -> Void) {
        var buffer = [UInt8](repeating: 0, count: maxMessage)
        while true {
            let count = read(master, &buffer, buffer.count)
            if count <= 0 { return } // EAGAIN: nothing more for now; EIO: the shell has ended
            var data = partial
            data.append(buffer, count: count)
            let whole = Pty.completeLength(data)
            partial = data.subdata(in: whole..<data.count)
            if whole > 0 { onOutput(String(decoding: data.prefix(whole), as: UTF8.self)) }
        }
    }

    /// The length of `data` up to the last complete UTF-8 sequence.
    static func completeLength(_ data: Data) -> Int {
        let bytes = [UInt8](data.suffix(3))
        for back in 1...max(1, bytes.count) where back <= bytes.count {
            let byte = bytes[bytes.count - back]
            if byte & 0x80 == 0 { return data.count } // ASCII: complete
            if byte & 0xC0 == 0xC0 { // a lead byte: complete if its sequence fits
                let needed = byte >= 0xF0 ? 4 : byte >= 0xE0 ? 3 : 2
                return back >= needed ? data.count : data.count - back
            }
        }
        return data.count
    }

    func write(_ data: Data) {
        data.withUnsafeBytes { raw in
            var offset = 0
            while offset < raw.count {
                let written = Darwin.write(master, raw.baseAddress! + offset, raw.count - offset)
                if written < 0 {
                    if errno == EAGAIN || errno == EINTR { continue }
                    return
                }
                offset += written
            }
        }
    }

    func resize(rows: Int, cols: Int) { _ = cpty_resize(master, UInt16(rows), UInt16(cols)) }

    func kill() { Darwin.kill(pid, SIGHUP) }
}

/// Serves the page from the app bundle's Resources/page on chamterm://app/.
final class PageScheme: NSObject, WKURLSchemeHandler {
    let root = Bundle.main.resourceURL!.appendingPathComponent("page")

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "svg": "image/svg+xml", "png": "image/png"]
        let type = types[file.pathExtension] ?? "application/octet-stream"
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                        headerFields: ["Content-Type": type, "Content-Length": "\(data.count)"])!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    var window: NSWindow!
    var webView: WKWebView!
    var shell: Pty?
    let scheme = PageScheme()

    func applicationDidFinishLaunching(_ notification: Notification) {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(scheme, forURLScheme: "chamterm")
        configuration.userContentController.add(self, name: "chamterm")
        // A terminal behind other windows still takes in its program's output at full speed.
        configuration.preferences.inactiveSchedulingPolicy = .none
        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 960, height: 600), configuration: configuration)
        webView.navigationDelegate = self
        webView.setValue(false, forKey: "drawsBackground")

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 960, height: 600),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "ChamTerm"
        window.backgroundColor = NSColor(red: 0x12 / 255.0, green: 0x0b / 255.0, blue: 0x1a / 255.0, alpha: 1)
        window.contentView = webView
        window.center()
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(webView)
        NSApp.activate(ignoringOtherApps: true)
        webView.load(URLRequest(url: URL(string: "chamterm://app/index.html")!))
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationWillTerminate(_ notification: Notification) { shell?.kill() }

    // The page never leaves ChamTerm.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url?.scheme == "chamterm" ? .allow : .cancel)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "start":
            startShell(rows: body["rows"] as? Int ?? 24, cols: body["cols"] as? Int ?? 80)
            send(["type": "started", "check": checkFile == nil ? NSNull() : ["bench": bench]])
        case "write":
            shell?.write(Data(((body["data"] as? String) ?? "").utf8))
        case "writeBytes":
            shell?.write(((body["data"] as? String) ?? "").data(using: .isoLatin1) ?? Data())
        case "resize":
            if let rows = body["rows"] as? Int, let cols = body["cols"] as? Int, rows > 0, cols > 0 {
                shell?.resize(rows: rows, cols: cols)
            }
        case "openLink":
            if let url = mayOpen(body["url"] as? String ?? "") { NSWorkspace.shared.open(url) }
        case "ready":
            checkLine("window     the page painted \(sinceStart()) ms after the process started")
        case "checkResult":
            checkLine(body["line"] as? String ?? "")
        case "front":
            NSApp.activate(ignoringOtherApps: true)
            window.makeKeyAndOrderFront(nil)
        default:
            break
        }
    }

    func startShell(rows: Int, cols: Int) {
        shell?.kill()
        let path = environment["SHELL"].flatMap { $0.isEmpty ? nil : $0 } ?? "/bin/zsh"
        var env = environment
        env["TERM"] = "xterm-256color"
        env["COLORTERM"] = "truecolor"
        env["TERM_PROGRAM"] = "ChamTerm"
        env.removeValue(forKey: "CHAMTERM_CHECK")
        env.removeValue(forKey: "CHAMTERM_BENCH")
        var started: Pty?
        do {
            started = try Pty(argv: [path, "-l"], env: env.map { "\($0.key)=\($0.value)" },
                              cwd: FileManager.default.currentDirectoryPath, rows: rows, cols: cols,
                              onOutput: { [weak self] text in self?.sendOutput(text) },
                              onExit: { [weak self] code in
                                  // The shell's exit closes the window, and the app with it; a replaced shell's exit does not.
                                  guard let self, self.shell === started else { return }
                                  checkLine("exit       the shell ended (code \(code)); closing the window")
                                  self.window.close()
                              })
            shell = started
        } catch {
            checkLine("FAILED: the shell did not start: \(error)")
        }
    }

    func sendOutput(_ text: String) {
        var rest = Substring(text)
        while !rest.isEmpty {
            let piece = rest.prefix(maxMessage)
            send(["type": "data", "data": String(piece)])
            rest = rest.dropFirst(piece.count)
        }
    }

    func send(_ message: [String: Any]) {
        guard let json = try? JSONSerialization.data(withJSONObject: message), let text = String(data: json, encoding: .utf8)
        else { return }
        webView.evaluateJavaScript("chamtermReceive(\(text))", completionHandler: nil)
    }
}

/// The menus a Mac app needs for its keys to work: Quit, and Copy, Paste and Select All for the web view.
func installMenus() {
    let main = NSMenu()
    let appItem = NSMenuItem()
    appItem.submenu = NSMenu()
    appItem.submenu!.addItem(withTitle: "Quit ChamTerm", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    main.addItem(appItem)
    let editItem = NSMenuItem()
    editItem.submenu = NSMenu(title: "Edit")
    editItem.submenu!.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
    editItem.submenu!.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
    editItem.submenu!.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
    main.addItem(editItem)
    NSApp.mainMenu = main
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
installMenus()
app.run()
