using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using System.Web.Script.Serialization;

namespace RuZhCards
{
    // 主窗口的「菜单 + 自动更新」部分（与 Program.cs 里的 MainForm 是同一个类）
    internal sealed partial class MainForm
    {
        private const string UpdateManifestUrl = "https://879745uhjun.github.io/ru-zh-cards/update.json";

        // GitHub Pages 只支持 TLS 1.2+，.NET 4.x 的 WebClient 默认还是 TLS 1.0，这里显式抬上去
        static MainForm()
        {
            try
            {
                ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072;
            }
            catch (Exception) { }
        }

        private MenuStrip _menu;
        private ToolStripMenuItem _updateItem;
        private bool _updating;

        private void BuildMenu()
        {
            _menu = new MenuStrip();
            _menu.Dock = DockStyle.Top;
            _menu.BackColor = Color.FromArgb(246, 240, 230);
            _menu.Font = new Font("Microsoft YaHei", 9f);
            _menu.Padding = new Padding(8, 2, 8, 2);

            ToolStripMenuItem fileMenu = new ToolStripMenuItem("文件");

            _updateItem = new ToolStripMenuItem("检查更新…");
            _updateItem.Click += async delegate { await CheckUpdateAsync(false); };

            ToolStripMenuItem openData = new ToolStripMenuItem("打开数据目录");
            openData.Click += delegate { OpenFolder(_dataDir); };

            ToolStripMenuItem openWww = new ToolStripMenuItem("打开网页资源目录");
            openWww.Click += delegate { OpenFolder(_wwwDir); };

            ToolStripMenuItem exitItem = new ToolStripMenuItem("退出");
            exitItem.Click += delegate { Close(); };

            fileMenu.DropDownItems.Add(_updateItem);
            fileMenu.DropDownItems.Add(openData);
            fileMenu.DropDownItems.Add(openWww);
            fileMenu.DropDownItems.Add(new ToolStripSeparator());
            fileMenu.DropDownItems.Add(exitItem);

            ToolStripMenuItem helpMenu = new ToolStripMenuItem("帮助");
            ToolStripMenuItem aboutItem = new ToolStripMenuItem("关于");
            aboutItem.Click += delegate
            {
                MessageBox.Show(
                    this,
                    "俄汉记忆卡 " + ReadLocalVersion() + "\r\n\r\n" +
                    "应用目录：" + _baseDir + "\r\n" +
                    "网页资源：" + _wwwDir + "\r\n" +
                    "数据目录：" + _dataDir + "\r\n\r\n" +
                    "内容随线上站点自动更新；也可以点「文件 → 检查更新」手动触发。",
                    "关于",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            };
            helpMenu.DropDownItems.Add(aboutItem);

            _menu.Items.Add(fileMenu);
            _menu.Items.Add(helpMenu);
            MainMenuStrip = _menu;
            Controls.Add(_menu);
            _menu.BringToFront();
        }

        private void OpenFolder(string path)
        {
            try { Process.Start("explorer.exe", "\"" + path + "\""); }
            catch (Exception) { }
        }

        private string ReadLocalVersion()
        {
            try
            {
                string file = Path.Combine(_wwwDir, "data", "versions.js");
                if (!File.Exists(file)) return "0.0.0";
                string text = File.ReadAllText(file, Encoding.UTF8);
                Match m = Regex.Match(text, "\"current\"\\s*:\\s*\"([^\"]+)\"");
                return m.Success ? m.Groups[1].Value : "0.0.0";
            }
            catch (Exception) { return "0.0.0"; }
        }

        private static int[] VersionParts(string version)
        {
            string[] raw = (version == null ? "0" : version).Split('.');
            int[] parts = new int[raw.Length];
            for (int i = 0; i < raw.Length; i++)
            {
                int n;
                int.TryParse(raw[i], out n);
                parts[i] = n;
            }
            return parts;
        }

        private static int CompareVersion(string a, string b)
        {
            int[] x = VersionParts(a);
            int[] y = VersionParts(b);
            int len = Math.Max(x.Length, y.Length);
            for (int i = 0; i < len; i++)
            {
                int xi = i < x.Length ? x[i] : 0;
                int yi = i < y.Length ? y[i] : 0;
                if (xi != yi) return xi > yi ? 1 : -1;
            }
            return 0;
        }

        private static string Sha1File(string path)
        {
            using (SHA1 sha = SHA1.Create())
            using (FileStream stream = File.OpenRead(path))
            {
                byte[] hash = sha.ComputeHash(stream);
                StringBuilder sb = new StringBuilder(hash.Length * 2);
                for (int i = 0; i < hash.Length; i++)
                {
                    sb.Append(hash[i].ToString("x2", CultureInfo.InvariantCulture));
                }
                return sb.ToString();
            }
        }

        private static string FetchText(string url)
        {
            using (WebClient client = new WebClient())
            {
                client.Headers.Add("Cache-Control", "no-cache");
                client.Encoding = Encoding.UTF8;
                return client.DownloadString(url);
            }
        }

        private static void FetchFile(string url, string target)
        {
            using (WebClient client = new WebClient())
            {
                client.Headers.Add("Cache-Control", "no-cache");
                client.DownloadFile(url, target);
            }
        }

        private void Info(string message, bool silent)
        {
            if (silent) return;
            MessageBox.Show(this, message, "俄汉记忆卡", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }

        private async System.Threading.Tasks.Task CheckUpdateAsync(bool silent)
        {
            if (_updating) return;
            _updating = true;
            if (_updateItem != null) _updateItem.Enabled = false;

            try
            {
                Log("update: checking " + UpdateManifestUrl);
                string json = await System.Threading.Tasks.Task.Run(delegate { return FetchText(UpdateManifestUrl); });

                JavaScriptSerializer serializer = new JavaScriptSerializer();
                serializer.MaxJsonLength = 16 * 1024 * 1024;
                Dictionary<string, object> manifest = serializer.Deserialize<Dictionary<string, object>>(json);

                string remote = manifest.ContainsKey("version") ? Convert.ToString(manifest["version"]) : "";
                string local = ReadLocalVersion();
                Log("update: remote=" + remote + " local=" + local);

                if (string.IsNullOrEmpty(remote))
                {
                    Info("检查更新失败：清单里没有版本号。", silent);
                    return;
                }

                if (CompareVersion(remote, local) <= 0)
                {
                    Log("update: up-to-date");
                    Info("已是最新版本：v" + local + "。", silent);
                    return;
                }

                string baseUrl = manifest.ContainsKey("base")
                    ? Convert.ToString(manifest["base"])
                    : "https://879745uhjun.github.io/ru-zh-cards/";
                if (!baseUrl.EndsWith("/")) baseUrl += "/";

                object[] files = manifest.ContainsKey("files") ? (object[])manifest["files"] : new object[0];
                int changed = 0;
                int failed = 0;

                foreach (object raw in files)
                {
                    Dictionary<string, object> entry = raw as Dictionary<string, object>;
                    if (entry == null) continue;

                    string rel = Convert.ToString(entry["path"]);
                    string want = Convert.ToString(entry["sha1"]);
                    if (string.IsNullOrEmpty(rel)) continue;

                    string target = Path.Combine(_wwwDir, rel.Replace('/', Path.DirectorySeparatorChar));
                    if (File.Exists(target) && string.Equals(Sha1File(target), want, StringComparison.OrdinalIgnoreCase))
                    {
                        continue;
                    }

                    string temp = target + ".new";
                    try
                    {
                        Directory.CreateDirectory(Path.GetDirectoryName(target));
                        FetchFile(baseUrl + rel, temp);
                        if (File.Exists(target)) File.Delete(target);
                        File.Move(temp, target);
                        changed++;
                    }
                    catch (Exception ex)
                    {
                        failed++;
                        Log("update: failed " + rel + " :: " + ex.Message);
                        try { if (File.Exists(temp)) File.Delete(temp); } catch (Exception) { }
                    }
                }

                Log("update: changed=" + changed + " failed=" + failed + " -> v" + remote);

                if (changed > 0 && _webView != null && _webView.CoreWebView2 != null)
                {
                    _webView.CoreWebView2.Navigate(StartPage);
                }

                if (!silent)
                {
                    string message;
                    if (changed > 0)
                    {
                        message = "已更新到 v" + remote + "（更新 " + changed + " 个文件" +
                                  (failed > 0 ? "，" + failed + " 个失败" : "") + "）。";
                    }
                    else
                    {
                        message = "v" + remote + " 的文件都已是最新，无需下载" +
                                  (failed > 0 ? "（" + failed + " 个文件下载失败）" : "") + "。";
                    }
                    Info(message, false);
                }
            }
            catch (Exception ex)
            {
                Log("update: FAILED " + ex.Message);
                Info("检查更新失败：\r\n\r\n" + ex.Message + "\r\n\r\n（没联网时可以先跳过，不影响使用。）", silent);
            }
            finally
            {
                _updating = false;
                if (_updateItem != null) _updateItem.Enabled = true;
            }
        }
    }
}
