using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace RuZhCards
{
    internal static class Program
    {
        private const string MutexName = "RuZhCards_SingleInstance_Mutex";

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr value);

        private static Mutex _mutex;

        [STAThread]
        private static void Main()
        {
            // 高 DPI 感知（manifest 里也声明了，这里再兜一层）：不加的话 150% 缩放下整个界面会被位图放大而发虚
            try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch (Exception) { }
            // app.local 是 .local 域名，Windows 会先做 mDNS 解析并超时约 2 秒，导致每次切页都慢。
            // 直接映射到本机地址，页面内容仍由 WebView2 的虚拟主机映射提供，地址与 localStorage 来源都不变。
            try
            {
                string extra = Environment.GetEnvironmentVariable("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS") ?? "";
                if (extra.IndexOf("host-resolver-rules", StringComparison.OrdinalIgnoreCase) < 0)
                {
                    Environment.SetEnvironmentVariable(
                        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
                        (extra + " --host-resolver-rules=\"MAP app.local 127.0.0.1\"").Trim());
                }
            }
            catch (Exception) { }
            // 高 DPI 感知：manifest 里也声明了，这里再兜一层（150% 缩放下不加会整体发虚）
            // (DPI 感知由 app.manifest 声明)

            bool createdNew;
            _mutex = new Mutex(true, MutexName, out createdNew);
            if (!createdNew)
            {
                ActivateExistingWindow();
                return;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try
            {
                Application.Run(new MainForm());
            }
            catch (Exception ex)
            {
                MessageBox.Show("启动失败：\r\n\r\n" + ex, "俄汉记忆卡", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                GC.KeepAlive(_mutex);
            }
        }

        private static void ActivateExistingWindow()
        {
            try
            {
                int currentId = Process.GetCurrentProcess().Id;
                foreach (Process process in Process.GetProcessesByName("RuZhCards"))
                {
                    if (process.Id == currentId)
                    {
                        continue;
                    }
                    IntPtr handle = process.MainWindowHandle;
                    if (handle == IntPtr.Zero)
                    {
                        continue;
                    }
                    ShowWindow(handle, 9);
                    SetForegroundWindow(handle);
                    return;
                }
            }
            catch (Exception)
            {
                // 找不到已有窗口就安静退出。
            }
        }
    }

    internal sealed partial class MainForm : Form
    {
        private const string AppHost = "app.local";
        private const string StartPage = "https://" + AppHost + "/home.html";
        private const int InitAttempts = 3;

        private readonly string _baseDir;
        private readonly string _dataDir;
        private readonly string _wwwDir;
        private readonly string _stateFile;

        private WebView2 _webView;
        private Panel _host;
        private bool _uiReady;
        private bool _isFullscreen;
        private Rectangle _fsBounds;
        private FormWindowState _fsState;
        private bool _fsMenuWasVisible;
        private string _logFile;
        private bool _updateChecked;

        private void Log(string message)
        {
            try
            {
                if (_logFile == null)
                {
                    _logFile = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app.log");
                }
                File.AppendAllText(
                    _logFile,
                    DateTime.Now.ToString("HH:mm:ss.fff", CultureInfo.InvariantCulture) + "  " + message + Environment.NewLine);
            }
            catch (Exception)
            {
                // 日志写不进去不影响运行。
            }
        }

        public MainForm()
        {
            _baseDir = AppDomain.CurrentDomain.BaseDirectory;
            // 数据放在 exe 旁边的 data 目录（本机对 AppData 写入有策略限制）。
            _dataDir = Path.Combine(_baseDir, "data");
            _wwwDir = Path.Combine(_baseDir, "www");
            _stateFile = Path.Combine(_dataDir, "window.txt");

            Log("=== start ===");
            Log("baseDir=" + _baseDir);
            Log("dataDir=" + _dataDir);
            try
            {
                Directory.CreateDirectory(_dataDir);
                Log("dataDir ok");
            }
            catch (Exception ex)
            {
                Log("dataDir FAILED: " + ex.Message);
            }

            Text = "俄汉记忆卡";
            BackColor = Color.FromArgb(238, 231, 219);
            StartPosition = FormStartPosition.CenterScreen;
            Rectangle area = Screen.PrimaryScreen.WorkingArea;
            MinimumSize = new Size(Math.Max(760, (int)(area.Width * 0.52)), Math.Max(520, (int)(area.Height * 0.55)));
            Size = new Size(
                Math.Min(1500, (int)(area.Width * 0.88)),
                Math.Min(1000, (int)(area.Height * 0.88)));
            KeyPreview = true;

            try
            {
                string iconPath = Path.Combine(_baseDir, "app.ico");
                if (File.Exists(iconPath))
                {
                    Icon = new Icon(iconPath);
                }
            }
            catch (Exception)
            {
                // 图标缺失不影响启动。
            }

            _webView = null;

            // 网页放进 Dock=Fill 的 Panel：面板排在菜单之后加入，
            // 保证菜单先占顶部、网页只吃剩余高度，不会被菜单栏盖住。
            _host = new Panel();
            _host.Dock = DockStyle.Fill;
            Controls.Add(_host);
            BuildMenu();

            Load += OnFormLoad;
            FormClosing += OnFormClosing;
        }

        private void CreateWebViewControl()
        {
            if (_webView != null)
            {
                Controls.Remove(_webView);
                try
                {
                    _webView.Dispose();
                }
                catch (Exception)
                {
                    // 旧的控件释放失败不影响重试。
                }
            }

            WebView2 view = new WebView2();
            view.Dock = DockStyle.Fill;
            view.AllowExternalDrop = false;
            if (_host == null)
            {
                _host = new Panel();
                _host.Dock = DockStyle.Fill;
                Controls.Add(_host);
            }
            _host.Controls.Add(view);
            _webView = view;
        }

        private async System.Threading.Tasks.Task<bool> TryInitCoreAsync()
        {
            for (int attempt = 1; attempt <= InitAttempts; attempt++)
            {
                CreateWebViewControl();
                Exception failure = null;
                try
                {
                    Log("webview init attempt " + attempt);
                    await _webView.EnsureCoreWebView2Async();
                    Log("core ready (attempt " + attempt + ")");
                    return true;
                }
                catch (Exception ex)
                {
                    failure = ex;
                }

                Log("attempt " + attempt + " failed: " + failure.GetType().Name + " " + failure.Message);
                if (attempt == InitAttempts - 1)
                {
                    ResetWebViewProfile();
                }
                if (attempt < InitAttempts)
                {
                    await System.Threading.Tasks.Task.Delay(1200);
                }
            }
            return false;
        }

        private void ResetWebViewProfile()
        {
            // 上一次崩溃可能把浏览器数据目录弄坏了，重试前先挪走。
            try
            {
                string profile = Path.Combine(_baseDir, "RuZhCards.exe.WebView2");
                if (!Directory.Exists(profile))
                {
                    return;
                }
                string backup = profile + ".bak-" + DateTime.Now.ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture);
                Directory.Move(profile, backup);
                Log("profile reset -> " + backup);
            }
            catch (Exception ex)
            {
                Log("profile reset failed: " + ex.Message);
            }
        }

        private async void OnFormLoad(object sender, EventArgs e)
        {
            Log("OnFormLoad");
            LoadWindowState();

            if (!Directory.Exists(_wwwDir))
            {
                MessageBox.Show(
                    "找不到 www 文件夹：\r\n" + _wwwDir + "\r\n\r\n请重新运行 build.cmd 生成应用。",
                    "俄汉记忆卡",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                Close();
                return;
            }

            try
            {
                string runtime = CoreWebView2Environment.GetAvailableBrowserVersionString();
                Log("webview2 runtime=" + runtime);
            }
            catch (Exception ex)
            {
                Log("runtime lookup failed: " + ex.Message);
            }

            try
            {
                bool ready = await TryInitCoreAsync();
                if (!ready)
                {
                    MessageBox.Show(
                        "界面初始化失败（已自动重试 " + InitAttempts + " 次）。\r\n\r\n" +
                        "请关掉应用后重新打开。如果仍然失败，把应用目录里的 app.log 发给我。",
                        "俄汉记忆卡",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    Close();
                    return;
                }

                CoreWebView2 core = _webView.CoreWebView2;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsZoomControlEnabled = true;
                core.Settings.AreDevToolsEnabled = true;
                core.Settings.AreBrowserAcceleratorKeysEnabled = true;

                core.SetVirtualHostNameToFolderMapping(
                    AppHost, _wwwDir, CoreWebView2HostResourceAccessKind.Allow);

                core.NewWindowRequested += OnNewWindowRequested;
                core.WebMessageReceived += OnWebMessageReceived;
                core.NavigationStarting += OnNavigationStarting;
                core.NavigationCompleted += OnNavigationCompleted;

                _uiReady = true;
                Log("navigate " + StartPage);
                core.Navigate(StartPage);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show(
                    "这台电脑缺少 WebView2 运行时。\r\n\r\n请安装 Microsoft Edge WebView2 Runtime 后再打开。",
                    "俄汉记忆卡",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                Close();
            }
            catch (Exception ex)
            {
                Log("init FAILED: " + ex);
                MessageBox.Show(
                    "界面初始化失败：\r\n\r\n" + ex.Message + "\r\n\r\n应用目录里的 app.log 里有详细记录。",
                    "俄汉记忆卡",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                Close();
            }
        }

        private void OnWebMessageReceived(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            try
            {
                string json = e.WebMessageAsJson;
                System.Web.Script.Serialization.JavaScriptSerializer serializer =
                    new System.Web.Script.Serialization.JavaScriptSerializer();
                System.Collections.Generic.Dictionary<string, object> data =
                    serializer.Deserialize<System.Collections.Generic.Dictionary<string, object>>(json);
                if (data == null || !data.ContainsKey("type")) return;
                if (Convert.ToString(data["type"]) != "fullscreen") return;
                bool on = data.ContainsKey("on") && Convert.ToBoolean(data["on"]);
                SetFullscreen(on);
            }
            catch (Exception ex)
            {
                Log("web message failed: " + ex.Message);
            }
        }

        // 全屏：隐藏菜单栏 + 去掉边框 + 铺满所在屏幕，退出时恢复原样
        private void SetFullscreen(bool on)
        {
            if (on == _isFullscreen) return;
            try
            {
                if (on)
                {
                    _fsBounds = Bounds;
                    _fsState = WindowState;
                    _fsMenuWasVisible = _menu != null && _menu.Visible;
                    if (_menu != null) _menu.Visible = false;
                    WindowState = FormWindowState.Normal;
                    FormBorderStyle = FormBorderStyle.None;
                    Bounds = Screen.FromControl(this).Bounds;
                    TopMost = true;
                    Log("fullscreen on " + Bounds.Width + "x" + Bounds.Height);
                }
                else
                {
                    TopMost = false;
                    FormBorderStyle = FormBorderStyle.Sizable;
                    if (_menu != null) _menu.Visible = _fsMenuWasVisible;
                    WindowState = WindowState == FormWindowState.Maximized ? FormWindowState.Normal : WindowState;
                    Bounds = _fsBounds;
                    if (_fsState == FormWindowState.Maximized) WindowState = FormWindowState.Maximized;
                    Log("fullscreen off");
                }
                _isFullscreen = on;
            }
            catch (Exception ex)
            {
                Log("fullscreen failed: " + ex.Message);
            }

            // 回覆网页，让按钮状态跟上
            try
            {
                if (_webView != null && _webView.CoreWebView2 != null)
                {
                    _webView.CoreWebView2.PostWebMessageAsJson("{\"type\":\"fullscreen\",\"on\":" + (on ? "true" : "false") + "}");
                }
            }
            catch (Exception) { }
        }

        private void OnNewWindowRequested(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            e.Handled = true;
            OpenExternal(e.Uri);
        }

        private void OnNavigationCompleted(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            Log("nav completed ok=" + e.IsSuccess);
            if (!e.IsSuccess)
            {
                Log("nav error status=" + e.WebErrorStatus);
                return;
            }
            _webView.CoreWebView2.ExecuteScriptAsync("document.title").ContinueWith(delegate(System.Threading.Tasks.Task<string> t)
            {
                Log("title=" + (t.Exception == null ? t.Result : "ERR " + t.Exception.Message));
            });

            // 首屏加载完成后静默检查一次更新（失败不打扰用户，只写日志）
            if (!_updateChecked)
            {
                _updateChecked = true;
                System.Threading.Tasks.Task.Run(async delegate { await CheckUpdateAsync(true); });
            }
        }

        private void OnNavigationStarting(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            Uri uri;
            if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out uri))
            {
                return;
            }
            if (string.Equals(uri.Host, AppHost, StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
            e.Cancel = true;
            OpenExternal(e.Uri);
        }

        private static void OpenExternal(string url)
        {
            if (string.IsNullOrEmpty(url))
            {
                return;
            }
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch (Exception)
            {
                // 打不开外部程序时静默忽略。
            }
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (!_uiReady)
            {
                return base.ProcessCmdKey(ref msg, keyData);
            }

            if (keyData == Keys.F5)
            {
                _webView.CoreWebView2.Reload();
                return true;
            }
            if (keyData == Keys.F12)
            {
                _webView.CoreWebView2.OpenDevToolsWindow();
                return true;
            }
            if (keyData == Keys.F11)
            {
                SetFullscreen(!_isFullscreen);
                return true;
            }
            if (keyData == (Keys.Control | Keys.D0) || keyData == (Keys.Control | Keys.NumPad0))
            {
                _webView.ZoomFactor = 1.0;
                return true;
            }
            if (keyData == (Keys.Control | Keys.OemMinus) || keyData == (Keys.Control | Keys.Subtract))
            {
                double zoom = _webView.ZoomFactor - 0.1;
                _webView.ZoomFactor = zoom < 0.3 ? 0.3 : zoom;
                return true;
            }
            if (keyData == (Keys.Control | Keys.Oemplus) || keyData == (Keys.Control | Keys.Add))
            {
                double zoom = _webView.ZoomFactor + 0.1;
                _webView.ZoomFactor = zoom > 3.0 ? 3.0 : zoom;
                return true;
            }
            if (keyData == (Keys.Alt | Keys.Left) && _webView.CoreWebView2.CanGoBack)
            {
                _webView.CoreWebView2.GoBack();
                return true;
            }
            if (keyData == (Keys.Alt | Keys.Right) && _webView.CoreWebView2.CanGoForward)
            {
                _webView.CoreWebView2.GoForward();
                return true;
            }

            return base.ProcessCmdKey(ref msg, keyData);
        }

        private void LoadWindowState()
        {
            try
            {
                if (!File.Exists(_stateFile))
                {
                    return;
                }
                string[] parts = File.ReadAllText(_stateFile).Split(',');
                if (parts.Length < 5)
                {
                    return;
                }
                int x = int.Parse(parts[0], CultureInfo.InvariantCulture);
                int y = int.Parse(parts[1], CultureInfo.InvariantCulture);
                int w = int.Parse(parts[2], CultureInfo.InvariantCulture);
                int h = int.Parse(parts[3], CultureInfo.InvariantCulture);

                Rectangle screen = Screen.FromPoint(new Point(x, y)).WorkingArea;
                if (w >= MinimumSize.Width && h >= MinimumSize.Height)
                {
                    Size = new Size(w, h);
                }
                if (screen.Contains(new Point(x + 40, y + 20)))
                {
                    StartPosition = FormStartPosition.Manual;
                    Location = new Point(x, y);
                }
                if (parts[4].Trim() == "1")
                {
                    WindowState = FormWindowState.Maximized;
                }
            }
            catch (Exception)
            {
                // 状态文件损坏时用默认窗口大小。
            }
        }

        private void SaveWindowState()
        {
            try
            {
                Rectangle bounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                bool maximized = WindowState == FormWindowState.Maximized;
                string text = string.Format(
                    CultureInfo.InvariantCulture,
                    "{0},{1},{2},{3},{4}",
                    bounds.X, bounds.Y, bounds.Width, bounds.Height, maximized ? "1" : "0");
                File.WriteAllText(_stateFile, text);
                Log("state saved: " + text);
            }
            catch (Exception ex)
            {
                Log("state save failed: " + ex.Message);
            }
        }

        private void OnFormClosing(object sender, FormClosingEventArgs e)
        {
            Log("closing");
            SaveWindowState();
        }
    }
}
