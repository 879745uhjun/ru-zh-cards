using System;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using Microsoft.Win32;

namespace RuZhCardsSetup
{
    internal static class Program
    {
        private const string AppName = "俄汉记忆卡";
        private const string ExeName = "RuZhCards.exe";
        private const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\RuZhCards";
        private static string[] GlobalArgs = new string[0];

        [STAThread]
        private static void Main(string[] args)
        {
            GlobalArgs = args;
            bool silent = Has(args, "--silent");
            bool uninstall = Has(args, "--uninstall");
            string dir = GetValue(args, "--dir");

            try
            {
                Log("=== setup start: " + string.Join(" ", args) + " silent=" + silent + " uninstall=" + uninstall);
                if (string.IsNullOrEmpty(dir))
                {
                    // 卸载时没带 --dir：优先用「自己所在目录」（Uninstall.exe 就在安装目录里），
                    // 否则再读注册表的 InstallLocation，最后才退回默认目录。
                    if (uninstall)
                    {
                        string selfPath = Assembly.GetExecutingAssembly().Location;
                        if (string.Equals(Path.GetFileName(selfPath), "Uninstall.exe", StringComparison.OrdinalIgnoreCase))
                        {
                            dir = Path.GetDirectoryName(selfPath);
                        }
                        if (string.IsNullOrEmpty(dir))
                        {
                            try
                            {
                                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(UninstallKey))
                                {
                                    if (key != null) dir = Convert.ToString(key.GetValue("InstallLocation"));
                                }
                            }
                            catch (Exception) { }
                        }
                    }
                    if (string.IsNullOrEmpty(dir)) dir = DefaultDir();
                }
                Log("target dir = " + dir);
                if (uninstall)
                {
                    DoUninstall(dir, silent);
                    return;
                }
                DoInstall(dir, silent);
            }
            catch (Exception ex)
            {
                Log("FAILED: " + ex);
                if (!silent)
                {
                    MessageBox.Show("安装失败：\r\n\r\n" + ex.Message, AppName + " 安装程序", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                Environment.ExitCode = 1;
            }
        }

        private static string LogPath
        {
            get { return Path.Combine(Path.GetTempPath(), "ruzhcards-setup.log"); }
        }

        private static void Log(string message)
        {
            try
            {
                File.AppendAllText(LogPath, DateTime.Now.ToString("HH:mm:ss") + "  " + message + Environment.NewLine);
            }
            catch (Exception) { }
        }

        private static bool Has(string[] args, string flag)
        {
            foreach (string a in args)
            {
                if (string.Equals(a, flag, StringComparison.OrdinalIgnoreCase)) return true;
            }
            return false;
        }

        private static string GetValue(string[] args, string flag)
        {
            string prefix = flag + "=";
            foreach (string a in args)
            {
                if (a.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) return a.Substring(prefix.Length).Trim('"');
            }
            return null;
        }

        private static string DefaultDir()
        {
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            return Path.Combine(Path.Combine(local, "Programs"), "RuZhCards");
        }

        private static void KillRunning(string installDir)
        {
            foreach (Process p in Process.GetProcessesByName("RuZhCards"))
            {
                try { p.Kill(); p.WaitForExit(4000); } catch (Exception) { }
            }
            // WebView2 的子进程（msedgewebview2.exe）会占住 profile 目录，按命令行匹配后杀掉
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
                            finally
                            {
                                mo.Dispose();
                            }
                        }
                    }
                }
                catch (Exception) { }
            }
            System.Threading.Thread.Sleep(300);
        }

        private static void DoInstall(string dir, bool silent)
        {
            KillRunning(dir);
            Directory.CreateDirectory(dir);

            Log("extracting payload");
            string zipPath = Path.Combine(Path.GetTempPath(), "ruzhcards-payload-" + Guid.NewGuid().ToString("N") + ".zip");
            using (Stream res = Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
            {
                if (res == null) throw new InvalidOperationException("安装包内缺少 payload.zip，请重新生成安装程序。");
                using (FileStream fs = File.Create(zipPath)) res.CopyTo(fs);
            }

            try
            {
                // 覆盖安装：先解到临时目录，再整目录替换，避免半截文件
                string staging = Path.Combine(Path.GetTempPath(), "ruzhcards-stage-" + Guid.NewGuid().ToString("N"));
                Log("unzip -> " + staging);
                ZipFile.ExtractToDirectory(zipPath, staging);
                Log("unzip done");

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

            Log("copy done");
            string exePath = Path.Combine(dir, ExeName);
            string version = ReadVersion(dir);

            CreateShortcut(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), AppName + ".lnk"), exePath, dir);
            string startMenu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AppName);
            Directory.CreateDirectory(startMenu);
            CreateShortcut(Path.Combine(startMenu, AppName + ".lnk"), exePath, dir);

            // 卸载程序：把自己复制进去
            string self = Assembly.GetExecutingAssembly().Location;
            string uninstaller = Path.Combine(dir, "Uninstall.exe");
            if (!string.Equals(self, uninstaller, StringComparison.OrdinalIgnoreCase))
            {
                try { File.Copy(self, uninstaller, true); } catch (Exception) { }
            }

            using (RegistryKey key = Registry.CurrentUser.CreateSubKey(UninstallKey))
            {
                if (key != null)
                {
                    key.SetValue("DisplayName", AppName);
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

            if (!silent)
            {
                DialogResult answer = MessageBox.Show(
                    AppName + " " + version + " 已安装到：\r\n" + dir + "\r\n\r\n现在就打开吗？",
                    AppName + " 安装程序",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Information);
                if (answer == DialogResult.Yes)
                {
                    try { Process.Start(exePath); } catch (Exception) { }
                }
            }
        }

        private static void DoUninstall(string dir, bool silent)
        {
            bool fromTemp = Has(GlobalArgs, "--from-temp");
            Log("uninstall: dir=" + dir + " fromTemp=" + fromTemp);
            string self = Assembly.GetExecutingAssembly().Location;
            string installDir = Path.GetFullPath(dir).TrimEnd('\\');
            string selfDir = Path.GetFullPath(Path.GetDirectoryName(self) ?? "").TrimEnd('\\');

            KillRunning(installDir);
            try { Registry.CurrentUser.DeleteSubKeyTree(UninstallKey, false); } catch (Exception) { }

            string desktopLnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), AppName + ".lnk");
            string startMenu = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AppName);
            try { if (File.Exists(desktopLnk)) File.Delete(desktopLnk); } catch (Exception) { }
            try { if (Directory.Exists(startMenu)) Directory.Delete(startMenu, true); } catch (Exception) { }

            // 正从安装目录里跑：先复制到临时目录重启自己，否则自己会挡住自己
            Log("uninstall: self=" + self + " selfDir=" + selfDir + " installDir=" + installDir);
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

            // 从临时目录执行：先改名再删（改名不受文件句柄限制，删不掉也不影响使用）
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
                catch (Exception)
                {
                    System.Threading.Thread.Sleep(400);
                }
            }

            // 还有残留（被 WebView2 占用）：交给系统稍后删
            Log("uninstall: dir exists after delete = " + Directory.Exists(installDir) + " path=" + installDir);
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

            // 删掉临时的自己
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
                MessageBox.Show(AppName + " 已卸载。", AppName + " 安装程序", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
        }

        private static void CopyTree(string from, string to)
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

        private static string ReadVersion(string dir)
        {
            try
            {
                string file = Path.Combine(Path.Combine(Path.Combine(dir, "www"), "data"), "versions.js");
                if (!File.Exists(file)) return "";
                Match m = Regex.Match(File.ReadAllText(file), "\"current\"\\s*:\\s*\"([^\"]+)\"");
                return m.Success ? "v" + m.Groups[1].Value : "";
            }
            catch (Exception) { return ""; }
        }

        private static void CreateShortcut(string lnkPath, string target, string workingDir)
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
                shortcutType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { AppName });
                shortcutType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
            }
            catch (Exception) { }
        }
    }
}
