using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

namespace RuZhCardsSetup
{
    internal static class Program
    {
        internal const string AppName = "俄汉记忆卡";
        internal const string ExeName = "RuZhCards.exe";
        internal const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\RuZhCards";

        private static string[] GlobalArgs = new string[0];

        [STAThread]
        private static void Main(string[] args)
        {
            GlobalArgs = args;
            bool silent = Has(args, "--silent");
            bool uninstall = Has(args, "--uninstall");
            string dir = GetValue(args, "--dir");

            // 安装目录里那份是复制过去的 Uninstall.exe：双击它就该卸载，
            // 而不是又跑一遍安装流程（之前就是这个坑）。
            try
            {
                string selfName = Path.GetFileName(Assembly.GetExecutingAssembly().Location);
                if (!uninstall && string.Equals(selfName, "Uninstall.exe", StringComparison.OrdinalIgnoreCase))
                {
                    uninstall = true;
                }
            }
            catch (Exception) { }

            try
            {
                Installer.Log("=== setup start: " + string.Join(" ", args) + " silent=" + silent + " uninstall=" + uninstall);

                if (uninstall)
                {
                    if (string.IsNullOrEmpty(dir)) dir = ResolveInstalledDir();
                    Installer.Log("uninstall target = " + dir);

                    string exeInDir = Path.Combine(dir, ExeName);
                    if (!File.Exists(exeInDir))
                    {
                        Installer.Log("uninstall aborted: " + exeInDir + " not found");
                        if (!silent)
                        {
                            MessageBox.Show(
                                "这个目录里找不到 " + ExeName + "，可能已经卸载过了：\r\n" + dir,
                                AppName + " 卸载程序",
                                MessageBoxButtons.OK,
                                MessageBoxIcon.Warning);
                        }
                        return;
                    }

                    if (!silent)
                    {
                        Application.EnableVisualStyles();
                        Application.SetCompatibleTextRenderingDefault(false);
                        Application.Run(new UninstallForm(dir));
                        return;
                    }

                    Installer.Uninstall(dir, silent);
                    return;
                }

                if (silent)
                {
                    if (string.IsNullOrEmpty(dir)) dir = ResolveInstalledDir();
                    Installer.Log("silent install target = " + dir);
                    Installer.Install(dir, true, true, null);
                    return;
                }

                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                if (string.IsNullOrEmpty(dir)) dir = ResolveInstalledDir();
                Application.Run(new InstallerForm(dir));
            }
            catch (Exception ex)
            {
                Installer.Log("FAILED: " + ex);
                if (!silent)
                {
                    MessageBox.Show("安装失败：\r\n\r\n" + ex.Message, AppName + " 安装程序", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                Environment.ExitCode = 1;
            }
        }

        internal static bool Has(string[] args, string flag)
        {
            foreach (string a in args)
            {
                if (string.Equals(a, flag, StringComparison.OrdinalIgnoreCase)) return true;
            }
            return false;
        }

        internal static string GetValue(string[] args, string flag)
        {
            string prefix = flag + "=";
            foreach (string a in args)
            {
                if (a.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) return a.Substring(prefix.Length).Trim('"');
            }
            return null;
        }

        internal static string[] Args { get { return GlobalArgs; } }

        // 卸载/静默安装时没带 --dir：优先用自己所在目录，其次注册表
        private static string ResolveInstalledDir()
        {
            try
            {
                string self = Assembly.GetExecutingAssembly().Location;
                if (string.Equals(Path.GetFileName(self), "Uninstall.exe", StringComparison.OrdinalIgnoreCase))
                {
                    return Path.GetDirectoryName(self);
                }
            }
            catch (Exception) { }

            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(UninstallKey))
                {
                    if (key != null)
                    {
                        string loc = Convert.ToString(key.GetValue("InstallLocation"));
                        if (!string.IsNullOrEmpty(loc)) return loc;
                    }
                }
            }
            catch (Exception) { }

            return Installer.DefaultDir();
        }
    }

    internal static class Installer
    {
        private static string LogPath
        {
            get { return Path.Combine(Path.GetTempPath(), "ruzhcards-setup.log"); }
        }

        internal static void Log(string message)
        {
            try
            {
                File.AppendAllText(LogPath, DateTime.Now.ToString("HH:mm:ss") + "  " + message + Environment.NewLine);
            }
            catch (Exception) { }
        }

        internal static string DefaultDir()
        {
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            return Path.Combine(Path.Combine(local, "Programs"), "RuZhCards");
        }

        internal static string ReadVersion(string dir)
        {
            try
            {
                string file = Path.Combine(Path.Combine(Path.Combine(dir, "www"), "data"), "versions.js");
                if (!File.Exists(file)) return "";
                Match m = Regex.Match(File.ReadAllText(file), "\"current\"\\s*:\\s*\"([^\"]+)\"");
                return m.Success ? m.Groups[1].Value : "";
            }
            catch (Exception) { return ""; }
        }

        // 包里自带的版本（还没解开时读不到 www，就从资源里读一次清单）
        internal static string PayloadVersion()
        {
            try
            {
                using (Stream res = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
                {
                    if (res == null) return "";
                    string temp = Path.Combine(Path.GetTempPath(), "ruzhcards-ver-" + Guid.NewGuid().ToString("N") + ".zip");
                    using (FileStream fs = File.Create(temp)) res.CopyTo(fs);
                    try
                    {
                        using (ZipArchive zip = ZipFile.OpenRead(temp))
                        {
                            foreach (ZipArchiveEntry entry in zip.Entries)
                            {
                                if (!entry.FullName.Replace('\\', '/').EndsWith("www/data/versions.js", StringComparison.OrdinalIgnoreCase)) continue;
                                using (StreamReader reader = new StreamReader(entry.Open()))
                                {
                                    Match m = Regex.Match(reader.ReadToEnd(), "\"current\"\\s*:\\s*\"([^\"]+)\"");
                                    return m.Success ? m.Groups[1].Value : "";
                                }
                            }
                        }
                    }
                    finally
                    {
                        try { File.Delete(temp); } catch (Exception) { }
                    }
                }
            }
            catch (Exception) { }
            return "";
        }

        internal static void KillRunning(string installDir)
        {
            foreach (Process p in Process.GetProcessesByName("RuZhCards"))
            {
                try { p.Kill(); p.WaitForExit(4000); } catch (Exception) { }
            }
            if (installDir != null)
            {
                try
                {
                    using (System.Management.ManagementObjectSearcher searcher =
                        new System.Management.ManagementObjectSearcher(
                            "SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name='msedgewebview2.exe'"))
                    {
                        foreach (System.Management.ManagementObject mo in searcher.Get())
                        {
                            try
                            {
                                string cmd = Convert.ToString(mo["CommandLine"]);
                                if (cmd == null || cmd.IndexOf(installDir, StringComparison.OrdinalIgnoreCase) < 0) continue;
                                int pid = Convert.ToInt32(mo["ProcessId"]);
                                try { Process.GetProcessById(pid).Kill(); } catch (Exception) { }
                            }
                            catch (Exception) { }
                            finally { mo.Dispose(); }
                        }
                    }
                }
                catch (Exception) { }
            }
            System.Threading.Thread.Sleep(300);
        }

        internal static void Install(string dir, bool createShortcut, bool keepStartMenu, Action<string> progress)
        {
            if (string.IsNullOrEmpty(dir)) dir = DefaultDir();
            Report(progress, "正在准备…");
            KillRunning(dir);
            Directory.CreateDirectory(dir);

            string zipPath = Path.Combine(Path.GetTempPath(), "ruzhcards-payload-" + Guid.NewGuid().ToString("N") + ".zip");
            Report(progress, "正在解开安装包…");
            using (Stream res = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
            {
                if (res == null) throw new InvalidOperationException("安装包内缺少 payload.zip，请重新生成安装程序。");
                using (FileStream fs = File.Create(zipPath)) res.CopyTo(fs);
            }

            try
            {
                string staging = Path.Combine(Path.GetTempPath(), "ruzhcards-stage-" + Guid.NewGuid().ToString("N"));
                ZipFile.ExtractToDirectory(zipPath, staging);

                Report(progress, "正在写入文件…");
                string dataDir = Path.Combine(dir, "data");
                if (Directory.Exists(dataDir))
                {
                    try { Directory.Delete(dataDir, true); } catch (Exception) { }
                }
                CopyTree(staging, dir);
                try { Directory.Delete(staging, true); } catch (Exception) { }
            }
            finally
            {
                try { File.Delete(zipPath); } catch (Exception) { }
            }

            string exePath = Path.Combine(dir, Program.ExeName);
            string version = ReadVersion(dir);

            Report(progress, "正在创建快捷方式…");
            if (createShortcut)
            {
                CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Program.AppName + ".lnk"), exePath, dir);
            }
            if (keepStartMenu)
            {
                string startMenu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Program.AppName);
                Directory.CreateDirectory(startMenu);
                CreateShortcut(Path.Combine(startMenu, Program.AppName + ".lnk"), exePath, dir);
            }

            string self = Assembly.GetExecutingAssembly().Location;
            string uninstaller = Path.Combine(dir, "Uninstall.exe");
            if (!string.Equals(self, uninstaller, StringComparison.OrdinalIgnoreCase))
            {
                try { File.Copy(self, uninstaller, true); } catch (Exception) { }
            }

            Report(progress, "正在登记卸载信息…");
            using (RegistryKey key = Registry.CurrentUser.CreateSubKey(Program.UninstallKey))
            {
                if (key != null)
                {
                    key.SetValue("DisplayName", Program.AppName);
                    key.SetValue("DisplayVersion", version);
                    key.SetValue("Publisher", "ApaOS");
                    key.SetValue("InstallLocation", dir);
                    key.SetValue("DisplayIcon", exePath);
                    key.SetValue("UninstallString", "\"" + uninstaller + "\" --uninstall");
                    key.SetValue("QuietUninstallString", "\"" + uninstaller + "\" --uninstall --silent");
                    key.SetValue("NoModify", 1, RegistryValueKind.DWord);
                    key.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                }
            }

            Log("install done: " + dir + " version=" + version);
            Report(progress, "安装完成");
        }

        internal static void Uninstall(string dir, bool silent)
        {
            // 二次保险：目标目录里没有主程序就不动（防止把别的东西当安装目录删掉）
            if (!File.Exists(Path.Combine(dir, Program.ExeName)))
            {
                Log("uninstall aborted (no exe in " + dir + ")");
                return;
            }

            bool fromTemp = Program.Has(Program.Args, "--from-temp");
            string self = Assembly.GetExecutingAssembly().Location;
            string installDir = Path.GetFullPath(dir).TrimEnd('\\');
            string selfDir = Path.GetFullPath(Path.GetDirectoryName(self) ?? "").TrimEnd('\\');

            KillRunning(installDir);
            try { Registry.CurrentUser.DeleteSubKeyTree(Program.UninstallKey, false); } catch (Exception) { }

            // 只删指向「这个安装目录」的快捷方式，避免误删另一个副本的快捷方式
            string exeInDir = Path.Combine(installDir, Program.ExeName);
            string desktopLnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Program.AppName + ".lnk");
            if (File.Exists(desktopLnk))
            {
                string target = ShortcutTarget(desktopLnk);
                bool mine = string.IsNullOrEmpty(target) ||
                    string.Equals(Path.GetFullPath(target), Path.GetFullPath(exeInDir), StringComparison.OrdinalIgnoreCase);
                if (mine) { try { File.Delete(desktopLnk); } catch (Exception) { } }
                else { Log("uninstall: keep desktop shortcut -> " + target); }
            }

            string startMenu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), Program.AppName);
            if (Directory.Exists(startMenu))
            {
                string menuLnk = Path.Combine(startMenu, Program.AppName + ".lnk");
                string menuTarget = File.Exists(menuLnk) ? ShortcutTarget(menuLnk) : null;
                bool menuMine = string.IsNullOrEmpty(menuTarget) ||
                    string.Equals(Path.GetFullPath(menuTarget), Path.GetFullPath(exeInDir), StringComparison.OrdinalIgnoreCase);
                if (menuMine) { try { Directory.Delete(startMenu, true); } catch (Exception) { } }
            }

            if (!fromTemp && string.Equals(selfDir, installDir, StringComparison.OrdinalIgnoreCase))
            {
                string tempExe = Path.Combine(Path.GetTempPath(), "ruzhcards-uninstall-" + Guid.NewGuid().ToString("N") + ".exe");
                File.Copy(self, tempExe, true);
                Process.Start(new ProcessStartInfo
                {
                    FileName = tempExe,
                    Arguments = "--uninstall --silent --from-temp --dir=\"" + installDir + "\"",
                    UseShellExecute = false,
                    CreateNoWindow = true
                });
                return;
            }

            string trash = installDir + ".deleting-" + DateTime.Now.ToString("yyyyMMddHHmmss", CultureInfo.InvariantCulture);
            try
            {
                if (Directory.Exists(installDir)) Directory.Move(installDir, trash);
                installDir = trash;
            }
            catch (Exception ex) { Log("uninstall: rename failed " + ex.Message); }

            for (int i = 0; i < 10; i++)
            {
                try
                {
                    if (!Directory.Exists(installDir)) break;
                    Directory.Delete(installDir, true);
                    break;
                }
                catch (Exception) { System.Threading.Thread.Sleep(400); }
            }

            if (Directory.Exists(installDir))
            {
                try
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = "cmd.exe",
                        Arguments = "/c ping -n 4 127.0.0.1 >nul & rmdir /s /q \"" + installDir + "\"",
                        UseShellExecute = false,
                        CreateNoWindow = true
                    });
                }
                catch (Exception) { }
            }

            if (fromTemp)
            {
                try
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName = "cmd.exe",
                        Arguments = "/c ping -n 3 127.0.0.1 >nul & del /f /q \"" + self + "\"",
                        UseShellExecute = false,
                        CreateNoWindow = true
                    });
                }
                catch (Exception) { }
            }

            if (!silent)
            {
                MessageBox.Show(Program.AppName + " 已卸载。", Program.AppName + " 安装程序", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
        }

        private static void Report(Action<string> progress, string message)
        {
            Log(message);
            if (progress != null) progress(message);
        }

        internal static void CopyTree(string from, string to)
        {
            Directory.CreateDirectory(to);
            foreach (string file in Directory.GetFiles(from))
            {
                File.Copy(file, Path.Combine(to, Path.GetFileName(file)), true);
            }
            foreach (string dir in Directory.GetDirectories(from))
            {
                CopyTree(dir, Path.Combine(to, Path.GetFileName(dir)));
            }
        }

        internal static string ShortcutTarget(string lnkPath)
        {
            try
            {
                Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                if (shellType == null) return null;
                object shell = Activator.CreateInstance(shellType);
                object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { lnkPath });
                object target = shortcut.GetType().InvokeMember("TargetPath", BindingFlags.GetProperty, null, shortcut, null);
                return Convert.ToString(target);
            }
            catch (Exception) { return null; }
        }

        internal static void CreateShortcut(string lnkPath, string target, string workingDir)
        {
            try
            {
                Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                if (shellType == null) return;
                object shell = Activator.CreateInstance(shellType);
                object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { lnkPath });
                Type shortcutType = shortcut.GetType();
                shortcutType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { target });
                shortcutType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workingDir });
                shortcutType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { target });
                shortcutType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { Program.AppName });
                shortcutType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
            }
            catch (Exception) { }
        }
    }

    internal sealed class InstallerForm : Form
    {
        private readonly TextBox _pathBox;
        private readonly CheckBox _desktopBox;
        private readonly CheckBox _startMenuBox;
        private readonly CheckBox _launchBox;
        private readonly Label _status;
        private readonly Button _installButton;
        private readonly Button _cancelButton;
        private readonly Button _browseButton;
        private bool _installing;

        internal InstallerForm(string initialDir)
        {
            string version = Installer.PayloadVersion();
            Text = Program.AppName + " 安装程序" + (string.IsNullOrEmpty(version) ? "" : " · v" + version);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(560, 330);
            BackColor = Color.FromArgb(246, 240, 230);
            Font = new Font("Microsoft YaHei", 9f);

            Label title = new Label();
            title.Text = Program.AppName + (string.IsNullOrEmpty(version) ? "" : "  v" + version);
            title.Font = new Font("Microsoft YaHei", 15f, FontStyle.Bold);
            title.ForeColor = Color.FromArgb(31, 42, 56);
            title.SetBounds(24, 20, 500, 32);

            Label subtitle = new Label();
            subtitle.Text = "俄汉对照记忆卡 · 逐词重音与语法";
            subtitle.ForeColor = Color.FromArgb(125, 115, 103);
            subtitle.SetBounds(26, 54, 500, 20);

            Label pathLabel = new Label();
            pathLabel.Text = "安装位置";
            pathLabel.SetBounds(26, 96, 80, 20);

            _pathBox = new TextBox();
            _pathBox.SetBounds(26, 120, 424, 26);
            _pathBox.Text = initialDir;

            _browseButton = new Button();
            _browseButton.Text = "浏览…";
            _browseButton.SetBounds(458, 119, 78, 28);
            _browseButton.Click += OnBrowse;

            _desktopBox = new CheckBox();
            _desktopBox.Text = "创建桌面快捷方式";
            _desktopBox.Checked = true;
            _desktopBox.SetBounds(26, 164, 260, 22);

            _startMenuBox = new CheckBox();
            _startMenuBox.Text = "添加到开始菜单";
            _startMenuBox.Checked = true;
            _startMenuBox.SetBounds(26, 190, 260, 22);

            _launchBox = new CheckBox();
            _launchBox.Text = "安装完成后立即打开";
            _launchBox.Checked = true;
            _launchBox.SetBounds(26, 216, 260, 22);

            Label hint = new Label();
            hint.Text = "安装到当前用户，不需要管理员权限。卸载可在「设置 → 应用」里找到。";
            hint.ForeColor = Color.FromArgb(125, 115, 103);
            hint.SetBounds(26, 246, 510, 20);

            _status = new Label();
            _status.ForeColor = Color.FromArgb(143, 43, 35);
            _status.SetBounds(26, 268, 300, 20);

            _installButton = new Button();
            _installButton.Text = "安装";
            _installButton.SetBounds(300, 288, 116, 32);
            _installButton.Click += OnInstall;

            _cancelButton = new Button();
            _cancelButton.Text = "取消";
            _cancelButton.SetBounds(424, 288, 112, 32);
            _cancelButton.Click += delegate { Close(); };

            AcceptButton = _installButton;
            CancelButton = _cancelButton;

            Controls.Add(title);
            Controls.Add(subtitle);
            Controls.Add(pathLabel);
            Controls.Add(_pathBox);
            Controls.Add(_browseButton);
            Controls.Add(_desktopBox);
            Controls.Add(_startMenuBox);
            Controls.Add(_launchBox);
            Controls.Add(hint);
            Controls.Add(_status);
            Controls.Add(_installButton);
            Controls.Add(_cancelButton);
        }

        private void OnBrowse(object sender, EventArgs e)
        {
            using (FolderBrowserDialog dialog = new FolderBrowserDialog())
            {
                dialog.Description = "选择安装位置";
                dialog.ShowNewFolderButton = true;
                try
                {
                    if (Directory.Exists(_pathBox.Text)) dialog.SelectedPath = _pathBox.Text;
                }
                catch (Exception) { }
                if (dialog.ShowDialog(this) == DialogResult.OK)
                {
                    // 选的是父目录时，自动补一层程序目录
                    _pathBox.Text = Path.Combine(dialog.SelectedPath, "RuZhCards");
                }
            }
        }

        private async void OnInstall(object sender, EventArgs e)
        {
            if (_installing) return;
            string dir = (_pathBox.Text ?? "").Trim().Trim('"');
            if (string.IsNullOrEmpty(dir))
            {
                MessageBox.Show(this, "请先选择安装位置。", Program.AppName, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }
            if (Directory.Exists(dir) && Directory.GetFileSystemEntries(dir).Length > 0)
            {
                DialogResult answer = MessageBox.Show(
                    this,
                    "这个文件夹不是空的：\r\n" + dir + "\r\n\r\n继续安装会覆盖同名文件，确定继续吗？",
                    Program.AppName,
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Warning);
                if (answer != DialogResult.Yes) return;
            }

            _installing = true;
            _installButton.Enabled = false;
            _cancelButton.Enabled = false;
            _browseButton.Enabled = false;
            _pathBox.Enabled = false;
            _desktopBox.Enabled = false;
            _startMenuBox.Enabled = false;
            _launchBox.Enabled = false;

            bool launch = _launchBox.Checked;
            bool desktop = _desktopBox.Checked;
            bool startMenu = _startMenuBox.Checked;
            string error = null;

            try
            {
                await Task.Run(delegate
                {
                    Installer.Install(dir, desktop, startMenu, delegate (string msg)
                    {
                        try { BeginInvoke(new Action(delegate { _status.Text = msg; })); }
                        catch (Exception) { }
                    });
                });
            }
            catch (Exception ex)
            {
                error = ex.Message;
            }

            _installing = false;
            if (error != null)
            {
                _status.Text = "安装失败";
                MessageBox.Show(this, "安装失败：\r\n\r\n" + error, Program.AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
                _installButton.Enabled = true;
                _cancelButton.Enabled = true;
                _browseButton.Enabled = true;
                _pathBox.Enabled = true;
                _desktopBox.Enabled = true;
                _startMenuBox.Enabled = true;
                _launchBox.Enabled = true;
                return;
            }

            DialogResult done = MessageBox.Show(
                this,
                Program.AppName + " 已安装到：\r\n" + dir + "\r\n\r\n现在就打开吗？",
                Program.AppName,
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Information);

            Close();
            if (launch || done == DialogResult.Yes)
            {
                try { Process.Start(Path.Combine(dir, Program.ExeName)); } catch (Exception) { }
            }
        }
    }
}
