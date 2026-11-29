using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("S-N听歌数据分析")]
[assembly: System.Reflection.AssemblyVersion("1.2.0.0")]

internal sealed class ListenLensWindow : Form
{
    private const string Host = "listenlens.example";
    private readonly WebView2 browser = new WebView2();

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [STAThread]
    private static void Main()
    {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new ListenLensWindow());
    }

    private ListenLensWindow()
    {
        Text = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "zh" ? "S-N听歌数据分析" : "S-N Listening Analytics";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor = Color.FromArgb(248, 246, 242);
        StartPosition = FormStartPosition.CenterScreen;
        Rectangle area = Screen.FromPoint(Cursor.Position).WorkingArea;
        MinimumSize = new Size(Math.Min(area.Width, 720), Math.Min(area.Height, 480));
        Size = new Size(Math.Min(area.Width, 1360), Math.Min(area.Height, 920));
        browser.Dock = DockStyle.Fill;
        browser.DefaultBackgroundColor = BackColor;
        Controls.Add(browser);
        Shown += StartBrowser;
    }

    private async void StartBrowser(object sender, EventArgs args)
    {
        try
        {
            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ListenLens", "WebView");
            CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, profile);
            await browser.EnsureCoreWebView2Async(env);
            CoreWebView2 core = browser.CoreWebView2;
            core.DocumentTitleChanged += delegate { if (core.DocumentTitle == "S-N Listening Analytics" || core.DocumentTitle == "S-N听歌数据分析") Text = core.DocumentTitle; };
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = false;
            core.SetVirtualHostNameToFolderMapping(Host, Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "web"), CoreWebView2HostResourceAccessKind.Deny);
            core.AddWebResourceRequestedFilter("http*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += delegate(object s, CoreWebView2WebResourceRequestedEventArgs e) {
                Uri resource;
                if (!Uri.TryCreate(e.Request.Uri, UriKind.Absolute, out resource) || resource.Scheme != "https" || resource.Host != Host)
                    e.Response = env.CreateWebResourceResponse(null, 403, "Offline", "Content-Type: text/plain");
            };
            core.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e) {
                Uri uri;
                if (!Uri.TryCreate(e.Uri, UriKind.Absolute, out uri) || uri.Scheme != "https" || uri.Host != Host) e.Cancel = true;
            };
            core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
            core.PermissionRequested += delegate(object s, CoreWebView2PermissionRequestedEventArgs e) { e.State = CoreWebView2PermissionState.Deny; };
            core.Navigate("https://" + Host + "/index.html");
        }
        catch (Exception ex)
        {
            MessageBox.Show(this, "无法打开分析界面，请检查 Microsoft Edge WebView2 运行时。\nCould not open the app. Check that Microsoft Edge WebView2 Runtime is installed.\n\n" + ex.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }
}
