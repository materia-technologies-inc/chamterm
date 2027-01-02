//
// Copyright 2026 - 2027 Materia Technologies, Inc.
//
// SPDX-License-Identifier: MIT
//

//  2026-12-28  Mark Stega & Claude
//              Created

// ChamTerm's Windows native client, proof of concept: one Win32 window per process, holding WebView2, with one shell
// per window through ConPTY. The page (../page) reaches the shell only through WebView2's web messages.
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;

namespace ChamTerm;

static class Program
{
    const string Host = "chamterm.example";
    const int MaxMessage = 64 * 1024;
    static readonly string? CheckFile = Environment.GetEnvironmentVariable("CHAMTERM_CHECK");
    static readonly string Bench = Environment.GetEnvironmentVariable("CHAMTERM_BENCH") ?? "";

    static IntPtr window;
    static CoreWebView2Controller? controller;
    static CoreWebView2? webView;
    static ConPty? shell;
    static readonly Win32.WndProc wndProc = WindowProc; // kept alive: Windows calls it for the window's lifetime
    static readonly WindowContext context = new();

    // Output waiting to go to the page, joined into messages of up to 64 KiB.
    static readonly StringBuilder pending = new();
    static bool flushing;
    static string lastOutput = ""; // the end of the shell's output, reported when the shell ends

    [STAThread]
    static void Main()
    {
        SynchronizationContext.SetSynchronizationContext(context);
        window = Win32.CreateMainWindow("ChamTerm", 960, 600, wndProc);
        Log($"ChamTerm: window created {SinceStart()} ms after the process started");
        _ = StartWebView();
        Win32.RunMessageLoop();
    }

    static async Task StartWebView()
    {
        try
        {
            // A terminal behind other windows still takes in its program's output at full speed.
            var options = new CoreWebView2EnvironmentOptions(
                "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows");
            string data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "tech.materia.chamterm.poc", "WebView2");
            var environment = await CoreWebView2Environment.CreateAsync(null, data, options);
            controller = await environment.CreateCoreWebView2ControllerAsync(window);
            controller.DefaultBackgroundColor = System.Drawing.Color.FromArgb(255, 0x12, 0x0b, 0x1a);
            Resize();
            webView = controller.CoreWebView2;
            webView.SetVirtualHostNameToFolderMapping(Host, Path.Combine(AppContext.BaseDirectory, "page"), CoreWebView2HostResourceAccessKind.Deny);
            // The page never leaves ChamTerm, and never opens a window of its own.
            webView.NavigationStarting += (_, e) => e.Cancel = !e.Uri.StartsWith($"https://{Host}/", StringComparison.Ordinal);
            webView.NewWindowRequested += (_, e) => e.Handled = true;
            webView.WebMessageReceived += (_, e) => OnMessage(e.WebMessageAsJson);
            webView.Navigate($"https://{Host}/index.html");
            controller.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
        }
        catch (Exception error)
        {
            CheckLine($"FAILED: WebView2 did not start: {error.Message}");
            Win32.DestroyWindow(window);
        }
    }

    static void OnMessage(string json)
    {
        using var document = JsonDocument.Parse(json);
        var message = document.RootElement;
        switch (message.GetProperty("type").GetString())
        {
            case "start":
                StartShell(message.GetProperty("rows").GetInt32(), message.GetProperty("cols").GetInt32());
                Post(writer =>
                {
                    writer.WriteString("type", "started");
                    if (CheckFile is null) writer.WriteNull("check");
                    else
                    {
                        writer.WriteStartObject("check");
                        writer.WriteString("bench", Bench);
                        writer.WriteEndObject();
                    }
                });
                break;
            case "write":
                shell?.Write(Encoding.UTF8.GetBytes(message.GetProperty("data").GetString()!));
                break;
            case "writeBytes":
                shell?.Write(Encoding.Latin1.GetBytes(message.GetProperty("data").GetString()!));
                break;
            case "resize":
                int rows = message.GetProperty("rows").GetInt32(), cols = message.GetProperty("cols").GetInt32();
                if (rows > 0 && cols > 0) shell?.Resize(cols, rows);
                break;
            case "openLink":
                string url = message.GetProperty("url").GetString()!;
                if (MayOpen(url)) Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
                break;
            case "ready":
                CheckLine($"window     the page painted {SinceStart()} ms after the process started");
                break;
            case "checkResult":
                CheckLine(message.GetProperty("line").GetString()!);
                break;
            case "front":
                Win32.SetForegroundWindow(window);
                break;
        }
    }

    static void StartShell(int rows, int cols)
    {
        shell?.Dispose();
        Environment.SetEnvironmentVariable("TERM", "xterm-256color");
        Environment.SetEnvironmentVariable("COLORTERM", "truecolor");
        Environment.SetEnvironmentVariable("TERM_PROGRAM", "ChamTerm");
        ConPty? started = null;
        started = new ConPty(UserShell(), Environment.CurrentDirectory, cols, rows,
            onOutput: text =>
            {
                lock (pending)
                {
                    lastOutput = (lastOutput + text)[Math.Max(0, lastOutput.Length + text.Length - 400)..];
                    pending.Append(text);
                    if (flushing) return;
                    flushing = true;
                }
                context.Post(_ => Flush(), null);
            },
            // The shell's exit closes the window, and the app with it; a replaced shell's exit does not.
            onExit: () => context.Post(_ =>
            {
                if (shell != started) return;
                Flush();
                string tail;
                lock (pending) tail = System.Text.RegularExpressions.Regex.Replace(lastOutput, @"\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07", "");
                CheckLine($"exit       the shell ended (code {started.ExitCode}); closing the window. Its last output: {JsonSerializer.Serialize(tail.Trim())}");
                Win32.DestroyWindow(window);
            }, null));
        shell = started;
    }

    static void Flush()
    {
        for (;;)
        {
            string text;
            lock (pending)
            {
                if (pending.Length == 0)
                {
                    flushing = false;
                    return;
                }
                int take = Math.Min(pending.Length, MaxMessage);
                // Never split a surrogate pair between two messages.
                if (take < pending.Length && char.IsHighSurrogate(pending[take - 1])) take--;
                text = pending.ToString(0, take);
                pending.Remove(0, take);
            }
            Post(writer =>
            {
                writer.WriteString("type", "data");
                writer.WriteString("data", text);
            });
        }
    }

    static void Post(Action<Utf8JsonWriter> write)
    {
        var buffer = new MemoryStream();
        using (var writer = new Utf8JsonWriter(buffer))
        {
            writer.WriteStartObject();
            write(writer);
            writer.WriteEndObject();
        }
        webView?.PostWebMessageAsJson(Encoding.UTF8.GetString(buffer.GetBuffer(), 0, (int)buffer.Length));
    }

    /// <summary>pwsh, else Windows PowerShell.</summary>
    static string UserShell()
    {
        foreach (var dir in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator))
        {
            if (dir != "" && File.Exists(Path.Combine(dir, "pwsh.exe"))) return $"\"{Path.Combine(dir, "pwsh.exe")}\" -NoLogo";
        }
        return "powershell.exe -NoLogo";
    }

    /// <summary>Only http and https links with a host leave for the browser.</summary>
    static bool MayOpen(string url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri) && (uri.Scheme == "http" || uri.Scheme == "https") && uri.Host != "" &&
        !url.Any(c => char.IsWhiteSpace(c) || char.IsControl(c));

    static void Resize()
    {
        if (controller is null) return;
        Win32.GetClientRect(window, out var rect);
        controller.Bounds = new System.Drawing.Rectangle(0, 0, rect.Right - rect.Left, rect.Bottom - rect.Top);
    }

    static long SinceStart() => (long)(DateTime.Now - Process.GetCurrentProcess().StartTime).TotalMilliseconds;

    static void CheckLine(string line)
    {
        if (CheckFile is not null) File.AppendAllText(CheckFile, line + "\n");
    }

    static void Log(string line) => Debug.WriteLine(line);

    static IntPtr WindowProc(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam)
    {
        switch (message)
        {
            case Win32.WM_SIZE:
                Resize();
                return IntPtr.Zero;
            case Win32.WM_SETFOCUS:
                controller?.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
                return IntPtr.Zero;
            case WindowContext.WM_RUN:
                context.RunPending();
                return IntPtr.Zero;
            case Win32.WM_DESTROY:
                shell?.Dispose();
                controller?.Close();
                Win32.PostQuitMessage(0);
                return IntPtr.Zero;
        }
        return Win32.DefWindowProcW(hwnd, message, wParam, lParam);
    }

    /// <summary>Runs posted work on the window's thread, which WebView2 requires, by way of a window message.</summary>
    sealed class WindowContext : SynchronizationContext
    {
        public const uint WM_RUN = 0x8001; // WM_APP + 1
        readonly Queue<(SendOrPostCallback, object?)> queue = new();

        public override void Post(SendOrPostCallback callback, object? state)
        {
            lock (queue) queue.Enqueue((callback, state));
            Win32.PostMessageW(window, WM_RUN, IntPtr.Zero, IntPtr.Zero);
        }

        public override void Send(SendOrPostCallback callback, object? state) => throw new NotSupportedException();

        public void RunPending()
        {
            for (;;)
            {
                (SendOrPostCallback callback, object? state) work;
                lock (queue)
                {
                    if (queue.Count == 0) return;
                    work = queue.Dequeue();
                }
                work.callback(work.state);
            }
        }
    }
}

static class Win32
{
    public const uint WM_DESTROY = 0x0002, WM_SIZE = 0x0005, WM_SETFOCUS = 0x0007;
    const uint WS_OVERLAPPEDWINDOW = 0x00CF0000;
    const int CW_USEDEFAULT = unchecked((int)0x80000000);

    public delegate IntPtr WndProc(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct WndClassEx
    {
        public int cbSize;
        public uint style;
        public IntPtr lpfnWndProc;
        public int cbClsExtra, cbWndExtra;
        public IntPtr hInstance, hIcon, hCursor, hbrBackground;
        public string? lpszMenuName;
        public string lpszClassName;
        public IntPtr hIconSm;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct Rect
    {
        public int Left, Top, Right, Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct Msg
    {
        public IntPtr hwnd;
        public uint message;
        public IntPtr wParam, lParam;
        public uint time;
        public int x, y;
    }

    public static IntPtr CreateMainWindow(string title, int width, int height, WndProc proc)
    {
        IntPtr instance = GetModuleHandleW(null);
        var windowClass = new WndClassEx
        {
            cbSize = Marshal.SizeOf<WndClassEx>(),
            lpfnWndProc = Marshal.GetFunctionPointerForDelegate(proc),
            hInstance = instance,
            hCursor = LoadCursorW(IntPtr.Zero, 32512), // IDC_ARROW
            hbrBackground = CreateSolidBrush(0x001a0b12), // the dark theme's background, as BGR
            lpszClassName = "ChamTermPoC",
        };
        if (RegisterClassExW(ref windowClass) == 0) throw new System.ComponentModel.Win32Exception();
        uint dpi = GetDpiForSystem();
        IntPtr hwnd = CreateWindowExW(0, "ChamTermPoC", title, WS_OVERLAPPEDWINDOW, CW_USEDEFAULT, CW_USEDEFAULT,
            (int)(width * dpi / 96), (int)(height * dpi / 96), IntPtr.Zero, IntPtr.Zero, instance, IntPtr.Zero);
        if (hwnd == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
        ShowWindow(hwnd, 5); // SW_SHOW
        return hwnd;
    }

    public static void RunMessageLoop()
    {
        while (GetMessageW(out var msg, IntPtr.Zero, 0, 0) > 0)
        {
            TranslateMessage(ref msg);
            DispatchMessageW(ref msg);
        }
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetModuleHandleW(string? name);
    [DllImport("user32.dll", SetLastError = true)] static extern ushort RegisterClassExW(ref WndClassEx windowClass);
    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern IntPtr CreateWindowExW(uint exStyle, string className, string title, uint style, int x, int y, int width,
        int height, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr param);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd, int command);
    [DllImport("user32.dll")] static extern IntPtr LoadCursorW(IntPtr instance, int cursor);
    [DllImport("gdi32.dll")] static extern IntPtr CreateSolidBrush(uint color);
    [DllImport("user32.dll")] static extern uint GetDpiForSystem();
    [DllImport("user32.dll")] static extern int GetMessageW(out Msg msg, IntPtr hwnd, uint min, uint max);
    [DllImport("user32.dll")] static extern bool TranslateMessage(ref Msg msg);
    [DllImport("user32.dll")] static extern IntPtr DispatchMessageW(ref Msg msg);
    [DllImport("user32.dll")] public static extern IntPtr DefWindowProcW(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr hwnd, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] public static extern void PostQuitMessage(int code);
    [DllImport("user32.dll")] public static extern bool DestroyWindow(IntPtr hwnd);
    [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr hwnd, out Rect rect);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
}
