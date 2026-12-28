// A small window around the pages of 暴雨档案, drawn by the WebView2 that comes with Windows.
// It does what electron/main.cjs does on the other systems.
// Built with the C# compiler inside Windows, which knows C# 5: see scripts/build-windows.mjs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

static class Program
{
    internal static readonly int ShowMessage = Native.RegisterWindowMessage("StormArchive.Show");

    [STAThread]
    static void Main(string[] args)
    {
        // The same option as Chromium's, for tests with a folder of their own.
        const string option = "--user-data-dir=";
        var given = args.FirstOrDefault(arg => arg.StartsWith(option));
        var root = given != null ? Path.GetFullPath(given.Substring(option.Length)) : Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "StormArchive");

        bool first;
        using (new Mutex(true, "StormArchive." + root.ToLowerInvariant().GetHashCode(), out first))
        {
            if (!first)
            {
                Native.AllowSetForegroundWindow(-1);
                Native.PostMessage((IntPtr)0xffff, ShowMessage, IntPtr.Zero, IntPtr.Zero);
                return;
            }
            Application.EnableVisualStyles();
            Application.Run(new MainWindow(root));
        }
    }
}

sealed class MainWindow : Form
{
    const string Home = "storm://bundle/index.html";
    static readonly Color Desk = Color.FromArgb(0x15, 0x14, 0x12);
    static readonly Color Ink = Color.FromArgb(0xde, 0xd8, 0xca);

    /// <summary>Holds the data of the Electron version (builds 1 to 5), and ours in a folder of its own.</summary>
    readonly string root;
    readonly string data;
    readonly string pages = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
    CoreWebView2Environment environment;
    CoreWebView2Controller view;
    string notice;
    int hot;
    int pressed;
    int dpi;
    bool fullScreen;
    FormWindowState shape;
    bool closing;
    readonly TaskCompletionSource<bool> shown = new TaskCompletionSource<bool>();
    Native.WindowPlacement beforeFullScreen;

    public MainWindow(string root)
    {
        this.root = root;
        data = Path.Combine(root, "WebView2");
        dpi = Native.GetDpiForSystem();
        Text = "暴雨档案 · STORM ARCHIVE";
        BackColor = Desk;
        ForeColor = Ink;
        AutoScaleMode = AutoScaleMode.None;
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.Manual;
        var area = Screen.PrimaryScreen.WorkingArea;
        var full = WithBorders(1440, 920);
        var size = new Size(Math.Min(full.Width, area.Width), Math.Min(full.Height, area.Height));
        MinimumSize = WithBorders(1040, 700);
        Bounds = new Rectangle(area.X + (area.Width - size.Width) / 2, area.Y + (area.Height - size.Height) / 2, size.Width, size.Height);
    }

    int Scaled(int value)
    {
        return value * dpi / 96;
    }

    /// <summary>The invisible borders at the left, right and bottom come on top of the size of the content.</summary>
    Size WithBorders(int width, int height)
    {
        return new Size(Scaled(width) + 2 * Border, Scaled(height) + Border);
    }

    int Border
    {
        get { return Native.GetSystemMetricsForDpi(Native.SM_CYSIZEFRAME, dpi) + Native.GetSystemMetricsForDpi(Native.SM_CXPADDEDBORDER, dpi); }
    }

    int BarHeight
    {
        get { return fullScreen ? 0 : Scaled(38); }
    }

    /* Start ------------------------------------------------------------- */

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        dpi = Native.GetDpiForWindow(Handle);
        // A new window is white until it has drawn itself, so it stays out of sight for that long.
        Native.Cloak(Handle, true);
        if (environment == null) Open();
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        Update();
        Native.Cloak(Handle, false);
        shown.TrySetResult(true);
    }

    async void Open()
    {
        var missing = false;
        string problem = null;
        try
        {
            if (await CopyOldData())
            {
                await OpenPages();
                return;
            }
        }
        catch (WebView2RuntimeNotFoundException) { missing = true; }
        catch (Exception error) { problem = error.Message; }
        if (closing) return;
        await shown.Task;
        if (missing && MessageBox.Show(this, "这台电脑缺少 WebView2 运行库，要打开微软的下载页吗？\n装好后再打开暴雨档案即可。",
            Text, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes) OpenOutside("https://go.microsoft.com/fwlink/p/?LinkId=2124703");
        if (problem != null) MessageBox.Show(this, "没能打开：" + problem, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
        Close();
    }

    /// <summary>The first start takes a copy of the shelf and the progress of the Electron version, which is only read.</summary>
    /// <returns>False when the user gave up; an empty shelf must not take the place of the old one.</returns>
    async Task<bool> CopyOldData()
    {
        var profile = Path.Combine(data, "EBWebView", "Default");
        var parts = new[] { "IndexedDB", "Local Storage" };
        if (Directory.Exists(profile) || !Directory.Exists(Path.Combine(root, parts[0]))) return true;
        while (parts.Any(part => InUse(Path.Combine(root, part))))
        {
            await shown.Task;
            var answer = MessageBox.Show(this,
                "第一次打开新版，要先复制旧版的书架和进度。\n请关掉还开着的旧版暴雨档案，再点“重试”。",
                Text, MessageBoxButtons.RetryCancel, MessageBoxIcon.Information);
            if (answer == DialogResult.Cancel) return false;
        }
        SetNotice("正在复制旧版的书架和进度……");
        var half = profile + ".copying";
        await Task.Run(() =>
        {
            if (Directory.Exists(half)) Directory.Delete(half, true);
            foreach (var part in parts) CopyFolder(Path.Combine(root, part), Path.Combine(half, part));
            Directory.Move(half, profile);
        });
        SetNotice(null);
        return true;
    }

    /// <summary>A running Chromium keeps the LOCK file of each of its databases open.</summary>
    static bool InUse(string folder)
    {
        if (!Directory.Exists(folder)) return false;
        foreach (var file in Directory.GetFiles(folder, "LOCK", SearchOption.AllDirectories))
        {
            try { new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.None).Dispose(); }
            catch (IOException) { return true; }
        }
        return false;
    }

    static void CopyFolder(string from, string to)
    {
        if (!Directory.Exists(from)) return;
        Directory.CreateDirectory(to);
        foreach (var file in Directory.GetFiles(from))
        {
            if (Path.GetFileName(file) == "LOCK") continue;
            using (var input = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            using (var output = File.Create(Path.Combine(to, Path.GetFileName(file)))) input.CopyTo(output);
        }
        foreach (var folder in Directory.GetDirectories(from)) CopyFolder(folder, Path.Combine(to, Path.GetFileName(folder)));
    }

    async Task OpenPages()
    {
        Environment.SetEnvironmentVariable("WEBVIEW2_DEFAULT_BACKGROUND_COLOR", "FF151412");
        // The same address as before, so that the stored data belongs to the pages.
        var scheme = new CoreWebView2CustomSchemeRegistration("storm") { TreatAsSecure = true, HasAuthorityComponent = true };
        var arguments = "--autoplay-policy=no-user-gesture-required --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";
        var port = Environment.GetEnvironmentVariable("STORM_DEBUG_PORT");
        if (!string.IsNullOrEmpty(port)) arguments += " --remote-debugging-port=" + port;
        var options = new CoreWebView2EnvironmentOptions(arguments, "zh-CN", null, false, new List<CoreWebView2CustomSchemeRegistration> { scheme })
        {
            EnableTrackingPrevention = false,
        };
        environment = await CoreWebView2Environment.CreateAsync(null, data, options);
        view = await environment.CreateCoreWebView2ControllerAsync(Handle);
        if (closing) return;
        PlaceView();

        var core = view.CoreWebView2;
        var settings = core.Settings;
        settings.AreDevToolsEnabled = false;
        settings.AreDefaultContextMenusEnabled = false;
        settings.AreBrowserAcceleratorKeysEnabled = false;
        settings.IsStatusBarEnabled = false;
        settings.IsZoomControlEnabled = false;
        settings.IsPinchZoomEnabled = false;
        settings.IsSwipeNavigationEnabled = false;
        settings.IsGeneralAutofillEnabled = false;
        settings.IsPasswordAutosaveEnabled = false;
        settings.IsReputationCheckingRequired = false;

        core.AddWebResourceRequestedFilter("storm://*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
        core.WebResourceRequested += OnFileRequested;
        core.NewWindowRequested += (s, e) => { e.Handled = true; OpenOutside(e.Uri); };
        core.NavigationStarting += (s, e) =>
        {
            if (!e.Uri.StartsWith("http", StringComparison.OrdinalIgnoreCase)) return;
            e.Cancel = true;
            OpenOutside(e.Uri);
        };
        core.DownloadStarting += OnDownload;
        core.ContainsFullScreenElementChanged += (s, e) => SetFullScreen(core.ContainsFullScreenElement);
        core.ProcessFailed += (s, e) =>
        {
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload();
            if (e.ProcessFailedKind != CoreWebView2ProcessFailedKind.BrowserProcessExited || closing) return;
            view = null;
            SetNotice("页面意外停止了，请关掉窗口重新打开。");
        };
        core.WebMessageReceived += (s, e) => OpenOutside(e.TryGetWebMessageAsString());
        view.AcceleratorKeyPressed += OnKey;
        await core.AddScriptToExecuteOnDocumentCreatedAsync(PageScript.Replace("{version}", Application.ProductVersion));
        core.Navigate(Home);
        view.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }

    const string PageScript = @"
if (location.protocol === 'storm:' && window === top) {
  window.stormDesktop = {
    isDesktop: true, platform: 'win32', version: '{version}', customTitlebar: false,
    openExternal: async (url) => chrome.webview.postMessage(String(url)),
  };
}";

    /* Files of the pages ------------------------------------------------- */

    static readonly Dictionary<string, string> Types = new Dictionary<string, string>
    {
        { ".html", "text/html; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".css", "text/css; charset=utf-8" },
        { ".json", "application/json; charset=utf-8" }, { ".webmanifest", "application/manifest+json" }, { ".svg", "image/svg+xml" },
        { ".png", "image/png" }, { ".jpg", "image/jpeg" }, { ".webp", "image/webp" }, { ".ico", "image/x-icon" }, { ".woff2", "font/woff2" }, { ".woff", "font/woff" },
    };

    void OnFileRequested(object sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        var name = Uri.UnescapeDataString(new Uri(e.Request.Uri).AbsolutePath).TrimStart('/', '\\');
        try
        {
            var file = Path.GetFullPath(Path.Combine(pages, name.Length == 0 ? "index.html" : name));
            if (!file.StartsWith(pages + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) || !File.Exists(file))
            {
                e.Response = environment.CreateWebResourceResponse(null, 404, "Not Found", "");
                return;
            }
            string type;
            if (!Types.TryGetValue(Path.GetExtension(file).ToLowerInvariant(), out type)) type = "application/octet-stream";
            e.Response = environment.CreateWebResourceResponse(new MemoryStream(File.ReadAllBytes(file)), 200, "OK", "Content-Type: " + type);
        }
        catch (Exception)
        {
            e.Response = environment.CreateWebResourceResponse(null, 400, "Bad Request", "");
        }
    }

    void OnDownload(object sender, CoreWebView2DownloadStartingEventArgs e)
    {
        var deferral = e.GetDeferral();
        e.Handled = true;
        BeginInvoke((Action)(() =>
        {
            using (deferral)
            using (var dialog = new SaveFileDialog { FileName = Path.GetFileName(e.ResultFilePath), OverwritePrompt = true })
            {
                var type = Path.GetExtension(e.ResultFilePath);
                dialog.Filter = (type.Length > 1 ? "*" + type + "|*" + type + "|" : "") + "所有文件|*.*";
                if (dialog.ShowDialog(this) == DialogResult.OK) e.ResultFilePath = dialog.FileName;
                else e.Cancel = true;
            }
        }));
    }

    static void OpenOutside(string url)
    {
        Uri target;
        if (Uri.TryCreate(url, UriKind.Absolute, out target) && (target.Scheme == "http" || target.Scheme == "https")) Process.Start(target.AbsoluteUri);
    }

    /* Window ------------------------------------------------------------- */

    void OnKey(object sender, CoreWebView2AcceleratorKeyPressedEventArgs e)
    {
        var down = e.KeyEventKind == CoreWebView2KeyEventKind.KeyDown || e.KeyEventKind == CoreWebView2KeyEventKind.SystemKeyDown;
        if (!down || e.PhysicalKeyStatus.WasKeyDown != 0) return;
        if (e.VirtualKey == (uint)Keys.F11)
        {
            e.Handled = true;
            BeginInvoke((Action)(() => SetFullScreen(!fullScreen)));
        }
        else if (e.VirtualKey == (uint)Keys.F4 && e.KeyEventKind == CoreWebView2KeyEventKind.SystemKeyDown)
        {
            e.Handled = true;
            BeginInvoke((Action)Close);
        }
    }

    void SetFullScreen(bool on)
    {
        if (on == fullScreen) return;
        fullScreen = on;
        var style = Native.GetWindowLong(Handle, Native.GWL_STYLE);
        const int frame = Native.WS_CAPTION | Native.WS_THICKFRAME;
        if (on)
        {
            beforeFullScreen.Length = Marshal.SizeOf(typeof(Native.WindowPlacement));
            Native.GetWindowPlacement(Handle, ref beforeFullScreen);
            Native.SetWindowLong(Handle, Native.GWL_STYLE, style & ~frame);
            var screen = Screen.FromHandle(Handle).Bounds;
            Native.SetWindowPos(Handle, IntPtr.Zero, screen.X, screen.Y, screen.Width, screen.Height, Native.SWP_NOZORDER | Native.SWP_FRAMECHANGED);
        }
        else
        {
            Native.SetWindowLong(Handle, Native.GWL_STYLE, style | frame);
            Native.SetWindowPlacement(Handle, ref beforeFullScreen);
            Native.SetWindowPos(Handle, IntPtr.Zero, 0, 0, 0, 0, Native.SWP_NOZORDER | Native.SWP_FRAMECHANGED | Native.SWP_NOMOVE | Native.SWP_NOSIZE);
        }
        PlaceView();
        Invalidate();
    }

    void PlaceView()
    {
        if (view == null) return;
        var shown = WindowState != FormWindowState.Minimized;
        if (view.IsVisible != shown) view.IsVisible = shown;
        if (shown) view.Bounds = new Rectangle(0, BarHeight, ClientSize.Width, Math.Max(0, ClientSize.Height - BarHeight));
    }

    protected override void OnResize(EventArgs e)
    {
        base.OnResize(e);
        PlaceView();
    }

    protected override void OnActivated(EventArgs e)
    {
        base.OnActivated(e);
        if (view != null && !closing) view.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }

    /// <summary>The page is told that it is hidden and gets a moment to store the reading position.</summary>
    protected override async void OnFormClosing(FormClosingEventArgs e)
    {
        base.OnFormClosing(e);
        var again = closing;
        closing = true;
        if (view == null || e.CloseReason == CloseReason.WindowsShutDown) return;
        e.Cancel = true;
        if (again) return;
        Hide();
        view.IsVisible = false;
        await Task.Delay(250);
        view.Close();
        view = null;
        Close();
    }

    void SetNotice(string text)
    {
        notice = text;
        Invalidate();
        Update();
    }

    int ButtonLeft(int button)
    {
        return ClientSize.Width - Scaled(46) * (3 - (button - 1));
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.Clear(Desk);
        if (notice != null)
            using (var font = new Font("Microsoft YaHei UI", Scaled(15), GraphicsUnit.Pixel))
                TextRenderer.DrawText(g, notice, font, ClientRectangle, Ink);
        if (fullScreen) return;
        using (var font = new Font("Segoe MDL2 Assets", Scaled(10), GraphicsUnit.Pixel))
            for (var button = 1; button <= 3; button += 1)
            {
                var box = new Rectangle(ButtonLeft(button), 0, Scaled(46), BarHeight);
                var lit = hot == button && (pressed == 0 || pressed == button);
                if (lit)
                    using (var fill = new SolidBrush(button == 3 ? Color.FromArgb(pressed == 3 ? 0xa0 : 0xe8, 0x11, 0x23) : Color.FromArgb(pressed == button ? 0x3a : 0x2a, 0x29, 0x26)))
                        g.FillRectangle(fill, box);
                var glyph = button == 1 ? "\uE921" : button == 3 ? "\uE8BB" : WindowState == FormWindowState.Maximized ? "\uE923" : "\uE922";
                TextRenderer.DrawText(g, glyph, font, box, lit && button == 3 ? Color.White : Ink,
                    TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
            }
    }

    int ButtonAt(IntPtr position)
    {
        var point = PointToClient(new Point((short)(position.ToInt64() & 0xffff), (short)((position.ToInt64() >> 16) & 0xffff)));
        if (point.Y < 0 || point.Y >= BarHeight || point.X < ButtonLeft(1) || point.X >= ClientSize.Width) return 0;
        return (point.X - ButtonLeft(1)) / Scaled(46) + 1;
    }

    static readonly int[] ButtonCodes = { 0, Native.HTMINBUTTON, Native.HTMAXBUTTON, Native.HTCLOSE };

    protected override void WndProc(ref Message m)
    {
        if (m.Msg == Program.ShowMessage)
        {
            if (WindowState == FormWindowState.Minimized) Native.ShowWindow(Handle, 9);
            Native.SetForegroundWindow(Handle);
            return;
        }
        switch (m.Msg)
        {
            case Native.WM_NCCALCSIZE:
                // The pages and our own bar reach up to the top edge; the other three keep their invisible borders.
                if (m.WParam == IntPtr.Zero) break;
                m.Result = IntPtr.Zero;
                if (fullScreen) return;
                var top = Marshal.ReadInt32(m.LParam, 4);
                base.WndProc(ref m);
                if (Native.IsZoomed(Handle)) top += Border;
                Marshal.WriteInt32(m.LParam, 4, top);
                m.Result = IntPtr.Zero;
                return;
            case Native.WM_NCHITTEST:
                base.WndProc(ref m);
                if ((int)m.Result != Native.HTCLIENT || fullScreen) return;
                var y = PointToClient(new Point(0, (short)((m.LParam.ToInt64() >> 16) & 0xffff))).Y;
                var button = ButtonAt(m.LParam);
                if (WindowState == FormWindowState.Normal && y < Scaled(5)) m.Result = (IntPtr)Native.HTTOP;
                else if (button > 0) m.Result = (IntPtr)ButtonCodes[button];
                else if (y < BarHeight) m.Result = (IntPtr)Native.HTCAPTION;
                return;
            case Native.WM_NCMOUSEMOVE:
                SetHot(ButtonAt(m.LParam));
                break;
            case Native.WM_NCMOUSELEAVE:
                pressed = 0;
                SetHot(0);
                break;
            case Native.WM_NCLBUTTONDOWN:
            case Native.WM_NCLBUTTONDBLCLK:
                if (ButtonAt(m.LParam) == 0) break;
                pressed = ButtonAt(m.LParam);
                Invalidate();
                return;
            case Native.WM_NCLBUTTONUP:
                var chosen = pressed;
                pressed = 0;
                Invalidate();
                if (chosen == 0 || chosen != ButtonAt(m.LParam)) break;
                if (chosen == 1) WindowState = FormWindowState.Minimized;
                else if (chosen == 2) WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : FormWindowState.Maximized;
                else Close();
                return;
            case Native.WM_WINDOWPOSCHANGED:
                // Coming back from the taskbar or from full size, Windows Forms adds the title bar we do not have.
                var before = shape;
                shape = Native.IsIconic(Handle) ? FormWindowState.Minimized : Native.IsZoomed(Handle) ? FormWindowState.Maximized : FormWindowState.Normal;
                var returning = before != FormWindowState.Normal && shape == FormWindowState.Normal && !fullScreen;
                Native.Rect real;
                Native.GetWindowRect(Handle, out real);
                base.WndProc(ref m);
                if (returning) Native.SetWindowPos(Handle, IntPtr.Zero, real.Left, real.Top, real.Right - real.Left, real.Bottom - real.Top, Native.SWP_NOZORDER);
                return;
            case Native.WM_MOVE:
                if (view != null) view.NotifyParentWindowPositionChanged();
                break;
            case Native.WM_DPICHANGED:
                dpi = (int)(m.WParam.ToInt64() & 0xffff);
                MinimumSize = WithBorders(1040, 700);
                var wanted = (Native.Rect)Marshal.PtrToStructure(m.LParam, typeof(Native.Rect));
                Native.SetWindowPos(Handle, IntPtr.Zero, wanted.Left, wanted.Top, wanted.Right - wanted.Left, wanted.Bottom - wanted.Top, Native.SWP_NOZORDER);
                PlaceView();
                Invalidate();
                return;
        }
        base.WndProc(ref m);
    }

    void SetHot(int button)
    {
        if (button > 0) Native.TrackLeave(Handle);
        if (hot == button) return;
        hot = button;
        Invalidate(new Rectangle(ButtonLeft(1), 0, Scaled(46) * 3, BarHeight));
    }
}

static class Native
{
    public const int WM_MOVE = 0x3, WM_WINDOWPOSCHANGED = 0x47, WM_NCCALCSIZE = 0x83, WM_NCHITTEST = 0x84, WM_NCMOUSEMOVE = 0xa0, WM_NCLBUTTONDOWN = 0xa1,
        WM_NCLBUTTONUP = 0xa2, WM_NCLBUTTONDBLCLK = 0xa3, WM_NCMOUSELEAVE = 0x2a2, WM_DPICHANGED = 0x2e0;
    public const int HTCLIENT = 1, HTCAPTION = 2, HTMINBUTTON = 8, HTMAXBUTTON = 9, HTTOP = 12, HTCLOSE = 20;
    public const int GWL_STYLE = -16, WS_CAPTION = 0xc00000, WS_THICKFRAME = 0x40000;
    public const int SWP_NOSIZE = 1, SWP_NOMOVE = 2, SWP_NOZORDER = 4, SWP_FRAMECHANGED = 0x20;
    public const int SM_CYSIZEFRAME = 33, SM_CXPADDEDBORDER = 92;

    [StructLayout(LayoutKind.Sequential)]
    public struct WindowPlacement { public int Length, Flags, Show; public Point Min, Max; public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    public struct Rect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    struct TrackMouse { public int Size, Flags; public IntPtr Window; public int Hover; }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int RegisterWindowMessage(string name);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, int message, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int process);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int how);
    [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr window);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] public static extern int GetSystemMetricsForDpi(int index, int dpi);
    [DllImport("user32.dll")] public static extern int GetDpiForSystem();
    [DllImport("user32.dll")] public static extern int GetDpiForWindow(IntPtr window);
    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr window, int index, int value);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, int flags);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr window, out Rect rect);
    [DllImport("user32.dll")] public static extern bool GetWindowPlacement(IntPtr window, ref WindowPlacement placement);
    [DllImport("user32.dll")] public static extern bool SetWindowPlacement(IntPtr window, ref WindowPlacement placement);
    [DllImport("user32.dll")] static extern bool TrackMouseEvent(ref TrackMouse track);
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);

    public static void Cloak(IntPtr window, bool on)
    {
        var value = on ? 1 : 0;
        DwmSetWindowAttribute(window, 13, ref value, 4);
    }

    public static void TrackLeave(IntPtr window)
    {
        var track = new TrackMouse { Size = Marshal.SizeOf(typeof(TrackMouse)), Flags = 0x12, Window = window };
        TrackMouseEvent(ref track);
    }
}
