// swift-tools-version:5.9
// ChamTerm's macOS native client, proof of concept: an AppKit window holding WKWebView, and the shell through a PTY.
import PackageDescription

let package = Package(
    name: "ChamTermPoC",
    platforms: [.macOS(.v14)],
    targets: [
        // Swift cannot fork, so starting a shell in a PTY (forkpty, then execve) is a few lines of C.
        .target(name: "CPty", path: "Sources/CPty"),
        .executableTarget(name: "ChamTermPoC", dependencies: ["CPty"], path: "Sources/ChamTermPoC"),
    ]
)
