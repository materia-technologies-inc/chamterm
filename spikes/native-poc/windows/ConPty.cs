//
// Copyright 2026 - 2027 Materia Technologies, Inc.
//
// SPDX-License-Identifier: MIT
//

//  2026-12-28  Mark Stega & Claude
//              Created

// A shell in a Windows pseudo-console (ConPTY), the same mechanism Windows Terminal uses. Output is read on a
// background thread and handed over as UTF-8 text; input and resizes come from the window's thread.
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace ChamTerm;

sealed class ConPty : IDisposable
{
    readonly IntPtr pseudoConsole;
    readonly FileStream input;
    readonly FileStream output;
    readonly SafeProcessHandle process;

    /// <summary>Starts <paramref name="commandLine"/> at <paramref name="cols"/> x <paramref name="rows"/>.
    /// <paramref name="onOutput"/> hears each piece of output, on the reader thread; <paramref name="onExit"/> hears
    /// the shell's exit once, after the last output.</summary>
    public ConPty(string commandLine, string workingDirectory, int cols, int rows, Action<string> onOutput, Action onExit)
    {
        if (!Native.CreatePipe(out var inputRead, out var inputWrite, IntPtr.Zero, 0)) throw new Win32Exception();
        if (!Native.CreatePipe(out var outputRead, out var outputWrite, IntPtr.Zero, 0)) throw new Win32Exception();
        int hr = Native.CreatePseudoConsole(new Native.Coord(cols, rows), inputRead, outputWrite, 0, out pseudoConsole);
        if (hr != 0) throw new Win32Exception(hr);

        // The pseudo-console holds its own copies of its ends of the pipes.
        inputRead.Dispose();
        outputWrite.Dispose();
        input = new FileStream(inputWrite, FileAccess.Write, 0);
        output = new FileStream(outputRead, FileAccess.Read, 0);

        process = Start(commandLine, workingDirectory, pseudoConsole);

        var reader = new Thread(() =>
        {
            var decoder = Encoding.UTF8.GetDecoder();
            var bytes = new byte[64 * 1024];
            var chars = new char[64 * 1024 + 4];
            try
            {
                for (int read; (read = output.Read(bytes, 0, bytes.Length)) > 0;)
                {
                    int count = decoder.GetChars(bytes, 0, read, chars, 0, flush: false);
                    if (count > 0) onOutput(new string(chars, 0, count));
                }
            }
            catch (IOException)
            {
                // The pseudo-console closed.
            }
            onExit();
        }) { IsBackground = true, Name = "ConPTY output" };
        reader.Start();

        // When the shell ends, closing the pseudo-console ends its output, and so the reader.
        var waiter = new Thread(() =>
        {
            using var wait = new ManualResetEvent(false) { SafeWaitHandle = new SafeWaitHandle(process.DangerousGetHandle(), false) };
            wait.WaitOne();
            Native.ClosePseudoConsole(pseudoConsole);
        }) { IsBackground = true, Name = "ConPTY exit" };
        waiter.Start();
    }

    public void Write(byte[] data)
    {
        input.Write(data, 0, data.Length);
        input.Flush();
    }

    /// <summary>The shell's exit code; meaningful once it has ended.</summary>
    public int ExitCode => Native.GetExitCodeProcess(process, out int code) ? code : -1;

    public void Resize(int cols, int rows) => Native.ResizePseudoConsole(pseudoConsole, new Native.Coord(cols, rows));

    public void Dispose()
    {
        Native.TerminateProcess(process, 1);
        input.Dispose();
        process.Dispose();
    }

    static SafeProcessHandle Start(string commandLine, string workingDirectory, IntPtr pseudoConsole)
    {
        IntPtr size = IntPtr.Zero;
        Native.InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref size);
        IntPtr attributes = Marshal.AllocHGlobal(size);
        try
        {
            if (!Native.InitializeProcThreadAttributeList(attributes, 1, 0, ref size)) throw new Win32Exception();
            if (!Native.UpdateProcThreadAttribute(attributes, 0, Native.PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE, pseudoConsole,
                    IntPtr.Size, IntPtr.Zero, IntPtr.Zero))
                throw new Win32Exception();
            var startup = new Native.StartupInfoEx { lpAttributeList = attributes };
            startup.StartupInfo.cb = Marshal.SizeOf<Native.StartupInfoEx>();
            // Without this, a shell inherits ChamTerm's own standard handles (NUL, or a pipe, when ChamTerm was
            // started with them redirected) in place of the pseudo-console's, and sees no input at all.
            startup.StartupInfo.dwFlags = Native.STARTF_USESTDHANDLES;
            if (!Native.CreateProcessW(null, new StringBuilder(commandLine), IntPtr.Zero, IntPtr.Zero, false,
                    Native.EXTENDED_STARTUPINFO_PRESENT, IntPtr.Zero, workingDirectory, ref startup, out var info))
                throw new Win32Exception();
            Native.CloseHandle(info.hThread);
            return new SafeProcessHandle(info.hProcess, true);
        }
        finally
        {
            Native.DeleteProcThreadAttributeList(attributes);
            Marshal.FreeHGlobal(attributes);
        }
    }

    static class Native
    {
        public const uint EXTENDED_STARTUPINFO_PRESENT = 0x00080000;
        public const int STARTF_USESTDHANDLES = 0x00000100;
        public static readonly IntPtr PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE = 0x00020016;

        [StructLayout(LayoutKind.Sequential)]
        public readonly struct Coord(int x, int y)
        {
            public readonly short X = (short)x;
            public readonly short Y = (short)y;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        public struct StartupInfo
        {
            public int cb;
            public string? lpReserved, lpDesktop, lpTitle;
            public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
            public short wShowWindow, cbReserved2;
            public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct StartupInfoEx
        {
            public StartupInfo StartupInfo;
            public IntPtr lpAttributeList;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct ProcessInformation
        {
            public IntPtr hProcess, hThread;
            public int dwProcessId, dwThreadId;
        }

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool CreatePipe(out SafeFileHandle read, out SafeFileHandle write, IntPtr attributes, int size);

        [DllImport("kernel32.dll")]
        public static extern int CreatePseudoConsole(Coord size, SafeFileHandle input, SafeFileHandle output, uint flags, out IntPtr console);

        [DllImport("kernel32.dll")]
        public static extern int ResizePseudoConsole(IntPtr console, Coord size);

        [DllImport("kernel32.dll")]
        public static extern void ClosePseudoConsole(IntPtr console);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previous, IntPtr returnSize);

        [DllImport("kernel32.dll")]
        public static extern void DeleteProcThreadAttributeList(IntPtr list);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        public static extern bool CreateProcessW(string? application, StringBuilder commandLine, IntPtr processAttributes,
            IntPtr threadAttributes, bool inheritHandles, uint flags, IntPtr environment, string currentDirectory,
            ref StartupInfoEx startupInfo, out ProcessInformation information);

        [DllImport("kernel32.dll")]
        public static extern bool CloseHandle(IntPtr handle);

        [DllImport("kernel32.dll")]
        public static extern bool GetExitCodeProcess(SafeProcessHandle process, out int exitCode);

        [DllImport("kernel32.dll")]
        public static extern bool TerminateProcess(SafeProcessHandle process, uint exitCode);
    }
}
