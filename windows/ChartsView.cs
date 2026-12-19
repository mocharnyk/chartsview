// ChartsView для Windows: власне вікно з терміналом, значок біля годинника й системні сповіщення.
// Сторінку показує WebView2 (він уже є у Windows 10 і 11). Збирається командою build.ps1, мова C# 5.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Win32;
using Windows.Data.Xml.Dom;
using Windows.UI.Notifications;

[assembly: AssemblyTitle("ChartsView")]
[assembly: AssemblyProduct("ChartsView")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]

static class Program
{
    public static string Data, Site; // адреса термінала: вшивається під час збирання з файла site.txt

    [STAThread]
    static void Main(string[] args)
    {
        // Для перевірок: інша тека даних і термінал на цьому ж комп'ютері
        Data = Environment.GetEnvironmentVariable("CHARTSVIEW_DATA") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ChartsView");
        byte[] addr = Resource("site.txt");
        Site = addr == null ? "" : System.Text.Encoding.UTF8.GetString(addr).Trim('\uFEFF', ' ', '\r', '\n').Split('\n')[0].Trim().TrimEnd('/');
        string site = Environment.GetEnvironmentVariable("CHARTSVIEW_URL") ?? "";
        if (Regex.IsMatch(site, @"^http://localhost:\d+$")) Site = site;

        bool first;
        string id = "ChartsView-" + Data.ToLowerInvariant().GetHashCode().ToString("x");
        using (Mutex one = new Mutex(true, id, out first))
        using (EventWaitHandle show = new EventWaitHandle(false, EventResetMode.AutoReset, id + "-show"))
        {
            if (!first) { show.Set(); return; } // уже запущений: просто показуємо його вікно
            Directory.CreateDirectory(Data);
            AppDomain.CurrentDomain.AssemblyResolve += delegate(object s, ResolveEventArgs e)
            {
                byte[] dll = Resource(new AssemblyName(e.Name).Name + ".dll");
                return dll == null ? null : Assembly.Load(dll);
            };
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Start(Array.IndexOf(args, "--tray") >= 0, show);
        }
    }
    static void Start(bool tray, EventWaitHandle show) { Application.Run(new Window(tray, show)); }

    public static byte[] Resource(string name)
    {
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        {
            if (s == null) return null;
            byte[] b = new byte[s.Length];
            for (int n = 0; n < b.Length; ) n += s.Read(b, n, b.Length - n);
            return b;
        }
    }
}

class Window : Form
{
    const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly Color Back = Color.FromArgb(0x0e, 0x0f, 0x11);
    readonly WebView2 web = new WebView2();
    readonly NotifyIcon tray = new NotifyIcon();
    readonly System.Windows.Forms.Timer retry = new System.Windows.Forms.Timer();
    readonly string place = Path.Combine(Program.Data, "window.txt");
    bool visible, leaving, ready; // visible: чи дозволено показати вікно (запуск разом із Windows іде у фон)
    string asset; // актив з останнього сповіщення

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int what, ref int value, int size);
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int L, T, R, B; }

    public Window(bool hidden, EventWaitHandle show)
    {
        visible = !hidden;
        Text = "ChartsView"; BackColor = Back; MinimumSize = new Size(420, 500);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.ico")) if (s != null) Icon = new Icon(s);
        Restore();
        web.Dock = DockStyle.Fill; web.DefaultBackgroundColor = Back; Controls.Add(web);

        tray.Icon = new Icon(Icon, SystemInformation.SmallIconSize); tray.Text = "ChartsView"; tray.Visible = true;
        tray.MouseClick += delegate(object s, MouseEventArgs e) { if (e.Button == MouseButtons.Left) Reveal(); };
        tray.BalloonTipClicked += delegate { Open(asset); };
        MenuItem auto = new MenuItem("Запускати разом з Windows");
        auto.Click += delegate { SetAuto(!IsAuto()); };
        ContextMenu menu = new ContextMenu(new[] { new MenuItem("Відкрити", delegate { Reveal(); }), auto, new MenuItem("-"), new MenuItem("Вийти", delegate { leaving = true; Close(); }) });
        menu.MenuItems[0].DefaultItem = true;
        menu.Popup += delegate { auto.Checked = IsAuto(); };
        tray.ContextMenu = menu;
        if (IsAuto()) SetAuto(true); // файл могли перенести в іншу теку

        retry.Interval = 5000; retry.Tick += delegate { retry.Stop(); web.CoreWebView2.Navigate(Program.Site); };
        IntPtr own = Handle, inner = web.Handle; // вікна потрібні, навіть коли запускаємось у фоні
        int on = 1, caption = 0x110f0e; // темний заголовок у колір термінала
        DwmSetWindowAttribute(own, 20, ref on, 4); DwmSetWindowAttribute(own, 35, ref caption, 4);

        Thread wait = new Thread(delegate() { while (show.WaitOne()) try { BeginInvoke((MethodInvoker)Reveal); } catch (InvalidOperationException) { return; } });
        wait.IsBackground = true; wait.Start();
        Load2();
    }

    async void Load2()
    {
        try
        {
            string loader = Path.Combine(Program.Data, "WebView2Loader.dll");
            byte[] dll = Program.Resource("WebView2Loader.dll");
            if (!File.Exists(loader) || new FileInfo(loader).Length != dll.Length) File.WriteAllBytes(loader, dll);
            CoreWebView2Environment.SetLoaderDllFolderPath(Program.Data);
            CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data, "web"), new CoreWebView2EnvironmentOptions("", "uk"));
            await web.EnsureCoreWebView2Async(env);
        }
        catch (WebView2RuntimeNotFoundException)
        {
            if (MessageBox.Show("Бракує компонента Windows «WebView2 Runtime». Відкрити сторінку Microsoft, щоб його встановити?", "ChartsView", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes) Browse("https://developer.microsoft.com/microsoft-edge/webview2/");
            leaving = true; Close(); return;
        }
        catch (Exception e)
        {
            if (leaving || IsDisposed) return;
            MessageBox.Show("Не вдалося запустити ChartsView: " + e.Message, "ChartsView", MessageBoxButtons.OK, MessageBoxIcon.Error);
            leaving = true; Close(); return;
        }
        CoreWebView2 core = web.CoreWebView2;
        core.Settings.AreDevToolsEnabled = false; core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false; core.Settings.IsGeneralAutofillEnabled = false;
        core.ContextMenuRequested += delegate(object s, CoreWebView2ContextMenuRequestedEventArgs e) { if (!e.ContextMenuTarget.IsEditable) e.Handled = true; };
        core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; Browse(e.Uri); };
        // У вікні живе лише термінал, решта посилань відкривається у звичайному браузері
        core.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e) { if (e.Uri.StartsWith("http") && !Ours(e.Uri)) { e.Cancel = true; Browse(e.Uri); } };
        core.NavigationCompleted += Done;
        core.DocumentTitleChanged += delegate { Text = Ours(core.Source) && core.DocumentTitle != "" ? core.DocumentTitle : "ChartsView"; };
        core.ProcessFailed += delegate(object s, CoreWebView2ProcessFailedEventArgs e) { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) retry.Start(); };
        core.WebMessageReceived += Message;
        core.Navigate(Program.Site);
    }

    static bool Ours(string uri) { return uri == Program.Site || uri.StartsWith(Program.Site + "/"); }
    static void Browse(string uri) { if (Regex.IsMatch(uri, "^https?://")) try { Process.Start(uri); } catch (Exception) { } }

    void Done(object sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        if (!Ours(web.CoreWebView2.Source)) return; // наша власна сторінка входу
        ready = e.IsSuccess;
        if (e.IsSuccess || e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled) return;
        if (e.HttpStatusCode == 404) { Page("<h1>Вхід у ChartsView</h1><p>Вставте своє посилання для входу. Це потрібно лише один раз.</p><form><input autofocus spellcheck=false autocomplete=off placeholder='" + Program.Site + "/enter/…'><button>Увійти</button></form><p id=bad></p>"); return; }
        Page("<h1>Немає зв’язку</h1><p>Сервер не відповідає. Пробую знову кожні 5 секунд.</p>"); retry.Start();
    }
    void Page(string body)
    {
        web.CoreWebView2.NavigateToString("<!doctype html><meta charset=utf-8><style>body{margin:0;height:100vh;display:grid;place-content:center;background:#0e0f11;color:#e8eaed;font:15px 'Segoe UI',sans-serif;user-select:none}h1{font-size:22px;margin:0}p{color:#9aa0a8}form{display:flex;gap:8px}input{width:min(420px,60vw);padding:11px 14px;border:1px solid #33363c;border-radius:10px;background:#1b1d21;color:inherit;font:inherit;outline:none}input:focus{border-color:#6ea8fe}button{padding:0 18px;border:0;border-radius:10px;background:#eceef1;color:#17181a;font:600 15px 'Segoe UI'}#bad{color:#f0616d;min-height:20px}</style><main>" + body
            + "</main><script>const f=document.forms[0];if(f)f.onsubmit=e=>{e.preventDefault();chrome.webview.postMessage({link:f[0].value})};chrome.webview.addEventListener('message',e=>{bad.textContent=e.data.bad})</script>");
    }

    void Message(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        Dictionary<string, object> m;
        try { m = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(e.WebMessageAsJson); } catch (Exception) { return; }
        object x;
        if (m == null) return;
        if (!Ours(e.Source))
        {
            if (!m.TryGetValue("link", out x)) return;
            Match k = Regex.Match(Convert.ToString(x).Trim(), "^(?:" + Regex.Escape(Program.Site) + @"/enter/)?([A-Za-z0-9_-]{6,})/?$");
            if (k.Success) web.CoreWebView2.Navigate(Program.Site + "/enter/" + k.Groups[1].Value);
            else web.CoreWebView2.PostWebMessageAsJson("{\"bad\":\"Це не схоже на посилання для входу\"}");
            return;
        }
        Dictionary<string, object> a = m.TryGetValue("alert", out x) ? x as Dictionary<string, object> : null;
        if (a == null) return;
        if (Visible && ActiveForm == this) { web.CoreWebView2.PostWebMessageAsJson("{\"beep\":true}"); return; } // вікно перед очима: сторінка показує сама
        object title, text, id;
        a.TryGetValue("title", out title); a.TryGetValue("body", out text); a.TryGetValue("asset", out id);
        Tell(Convert.ToString(title), Convert.ToString(text), id as string);
    }

    // ---- сповіщення Windows ----
    const string AppId = "ChartsView";
    readonly List<ToastNotification> shown = new List<ToastNotification>(); // поки тримаємо, натискання доходить до нас
    void Tell(string title, string text, string open)
    {
        try
        {
            string icon = Path.Combine(Program.Data, "icon.png");
            if (!File.Exists(icon)) File.WriteAllBytes(icon, Program.Resource("icon.png"));
            using (RegistryKey k = Registry.CurrentUser.CreateSubKey(@"Software\Classes\AppUserModelId\" + AppId)) { k.SetValue("DisplayName", "ChartsView"); k.SetValue("IconUri", icon); }
            XmlDocument x = ToastNotificationManager.GetTemplateContent(ToastTemplateType.ToastText02);
            XmlNodeList t = x.GetElementsByTagName("text");
            t[0].InnerText = title; t[1].InnerText = text;
            ToastNotification n = new ToastNotification(x);
            n.Activated += delegate { try { BeginInvoke((MethodInvoker)delegate { Open(open); }); } catch (InvalidOperationException) { } };
            shown.Add(n); if (shown.Count > 50) shown.RemoveAt(0);
            ToastNotificationManager.CreateToastNotifier(AppId).Show(n);
        }
        catch (Exception) { asset = open; tray.ShowBalloonTip(10000, title, text + " ", ToolTipIcon.None); } // старіша Windows
    }
    void Open(string id)
    {
        Reveal();
        if (id != null && ready) web.CoreWebView2.PostWebMessageAsJson(new JavaScriptSerializer().Serialize(new { open = id }));
    }

    // ---- вікно ----
    protected override void SetVisibleCore(bool value) { base.SetVisibleCore(value && visible); }
    void Reveal()
    {
        visible = true; Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate(); web.Focus();
    }
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        Save();
        if (!leaving && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true; Hide();
            string told = Path.Combine(Program.Data, "tray.txt");
            if (!File.Exists(told)) { File.WriteAllText(told, ""); Tell("ChartsView працює далі", "Сповіщення про ціну приходитимуть. Вийти можна правою кнопкою на значку біля годинника.", null); }
            return;
        }
        tray.Visible = false;
        base.OnFormClosing(e);
    }
    protected override void WndProc(ref Message m)
    {
        if (m.Msg == 0x02E0) { Rect r = (Rect)Marshal.PtrToStructure(m.LParam, typeof(Rect)); SetBounds(r.L, r.T, r.R - r.L, r.B - r.T); return; } // перенесли на монітор з іншим масштабом
        base.WndProc(ref m);
    }
    void Save()
    {
        Rectangle b = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        if (b.Width < 100) return;
        try { File.WriteAllText(place, string.Join(" ", new[] { b.X, b.Y, b.Width, b.Height, WindowState == FormWindowState.Maximized ? 1 : 0 })); } catch (IOException) { }
    }
    void Restore()
    {
        Rectangle area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(area.Width * 4 / 5, area.Height * 4 / 5); StartPosition = FormStartPosition.CenterScreen;
        try
        {
            int[] n = Array.ConvertAll(File.ReadAllText(place).Split(' '), int.Parse);
            Rectangle b = new Rectangle(n[0], n[1], n[2], n[3]), seen = Rectangle.Intersect(b, Screen.FromRectangle(b).WorkingArea);
            if (seen.Width > 100 && seen.Height > 100) { StartPosition = FormStartPosition.Manual; Bounds = b; }
            if (n[4] == 1) WindowState = FormWindowState.Maximized;
        }
        catch (Exception) { } // перший запуск
    }

    static bool IsAuto() { using (RegistryKey k = Registry.CurrentUser.OpenSubKey(RunKey)) return k != null && k.GetValue("ChartsView") != null; }
    static void SetAuto(bool on)
    {
        using (RegistryKey k = Registry.CurrentUser.CreateSubKey(RunKey))
            if (on) k.SetValue("ChartsView", "\"" + Application.ExecutablePath + "\" --tray"); else k.DeleteValue("ChartsView", false);
    }
}
