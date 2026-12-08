using System;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace RuZhCardsSetup
{
    // 卸载窗口：显示安装位置与影响范围，确认后带进度执行
    internal sealed class UninstallForm : Form
    {
        private readonly string _dir;
        private readonly Label _status;
        private readonly Button _runButton;
        private readonly Button _cancelButton;
        private bool _working;

        internal UninstallForm(string dir)
        {
            _dir = dir;
            string version = Installer.ReadVersion(dir);

            Text = Program.AppName + " 卸载程序";
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            ClientSize = new Size(520, 250);
            BackColor = Color.FromArgb(246, 240, 230);
            Font = new Font("Microsoft YaHei", 9f);

            Label title = new Label();
            title.Text = "卸载 " + Program.AppName + (string.IsNullOrEmpty(version) ? "" : "  v" + version);
            title.Font = new Font("Microsoft YaHei", 15f, FontStyle.Bold);
            title.ForeColor = Color.FromArgb(31, 42, 56);
            title.SetBounds(24, 20, 470, 32);

            Label where = new Label();
            where.Text = "安装位置：" + dir;
            where.ForeColor = Color.FromArgb(94, 87, 77);
            where.SetBounds(26, 60, 470, 40);

            Label warn = new Label();
            warn.Text = "会删除程序文件、桌面与开始菜单快捷方式；\r\n学习进度保存在 data 目录里，也会一起删除，需要保留请先备份。";
            warn.ForeColor = Color.FromArgb(125, 115, 103);
            warn.SetBounds(26, 106, 470, 46);

            _status = new Label();
            _status.ForeColor = Color.FromArgb(143, 43, 35);
            _status.SetBounds(26, 158, 300, 20);

            _runButton = new Button();
            _runButton.Text = "卸载";
            _runButton.SetBounds(272, 196, 116, 32);
            _runButton.Click += OnRun;

            _cancelButton = new Button();
            _cancelButton.Text = "取消";
            _cancelButton.SetBounds(396, 196, 100, 32);
            _cancelButton.Click += delegate { Close(); };

            AcceptButton = _cancelButton;
            CancelButton = _cancelButton;

            Controls.Add(title);
            Controls.Add(where);
            Controls.Add(warn);
            Controls.Add(_status);
            Controls.Add(_runButton);
            Controls.Add(_cancelButton);
        }

        private async void OnRun(object sender, EventArgs e)
        {
            if (_working) return;
            _working = true;
            _runButton.Enabled = false;
            _cancelButton.Enabled = false;
            _status.Text = "正在卸载…";

            string error = null;
            try
            {
                await Task.Run(delegate { Installer.Uninstall(_dir, true); });
            }
            catch (Exception ex)
            {
                error = ex.Message;
            }

            if (error != null)
            {
                _working = false;
                _status.Text = "卸载失败";
                MessageBox.Show(this, "卸载失败：\r\n\r\n" + error, Program.AppName, MessageBoxButtons.OK, MessageBoxIcon.Error);
                _runButton.Enabled = true;
                _cancelButton.Enabled = true;
                return;
            }

            Close();
            MessageBox.Show(Program.AppName + " 已卸载。", Program.AppName + " 卸载程序", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }
}
