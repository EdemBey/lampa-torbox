// The Lampa server for Windows: a tray icon that runs node (server/alloha.mjs) and TorrServer hidden, with the address
// in its menu. Built by .github/workflows/windows.yml with the C# compiler every Windows has (.NET Framework 4, C# 5):
//   csc /target:winexe /win32icon:lampa.ico /out:LampaServer.exe LampaServer.cs
// LampaServer.exe            start (or, when it already runs, show the address)
// LampaServer.exe /autostart start quietly (start with Windows)
// LampaServer.exe /exit      stop the running one (the uninstaller)
using System;
using System.Diagnostics;
using System.Text;
using System.Text.RegularExpressions;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

static class LampaServer
{
    const int Port = 8790;
    static string dir, data, log;
    static NotifyIcon tray;
    static Process node, ts;
    static StreamWriter logw;
    static readonly object logLock = new object();
    static bool quitting;
    static int restarts;
    static DateTime restartWindow = DateTime.Now;
    static IntPtr job;
    static Control ui;
    static ToolStripMenuItem update; // checks for a newer version; once one is out, downloads it
    static string newer = "";
    static Action clicked = Browse; // what a click on the balloon shown now does

    [STAThread]
    static void Main(string[] args)
    {
        bool auto = args.Any(a => a.Equals("/autostart", StringComparison.OrdinalIgnoreCase));
        bool exit = args.Any(a => a.Equals("/exit", StringComparison.OrdinalIgnoreCase));
        bool mine;
        var mutex = new Mutex(true, "Local\\LampaServer", out mine);
        var show = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\LampaServerShow");
        var stop = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\LampaServerExit");
        if (!mine)
        {
            // one server per user: the running one shows its address or stops
            if (exit) stop.Set(); else if (!auto) show.Set();
            return;
        }
        if (exit) return;

        dir = AppDomain.CurrentDomain.BaseDirectory;
        // Installed (installed.txt from the installer): Program Files is read-only, so what changes lives in the user's profile
        data = File.Exists(Path.Combine(dir, "installed.txt"))
            ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Lampa Server")
            : Path.Combine(dir, "data");
        Directory.CreateDirectory(Path.Combine(data, "torrserver"));
        string settings = Path.Combine(data, "settings.txt");
        string[] opensubtitles = {
                "",
                "# OpenSubtitles.com API consumer key (create one in your OpenSubtitles account):",
                "#OPENSUBTITLES_API_KEY=",
                "#OPENSUBTITLES_USER_AGENT=LampaX OpenSubtitles/1.0",
        };
        string[] torbox = {
                "# Ключ API TorBox (torbox.app → Settings → API Key): его сразу получит Lampa на каждом устройстве, открытая",
                "# с адреса этого сервера (браузер, Media Station X). Ключ, введённый в Lampa вручную, важнее этого.",
                "# Прочитать его может любой, кто открывает сервер: все в домашней сети.",
                "#TORBOX_KEY=",
                "",
        };
        string fresh = string.Join("\r\n", new[] {
                "# Настройки сервера Lampa. Строка с # в начале не действует: уберите #, впишите значение после =,",
                "# сохраните и перезапустите сервер (значок у часов → Выход, затем ярлык Lampa).",
                "",
                "# Свой токен API Alloha: поиск Alloha, когда api.kinobox.tv её не нашёл.",
                "#ALLOHA_TOKEN=",
                "",
                "# Своя ссылка Turbo (obrut): домен и id из ссылки https://<домен>/embed/<id>/...",
                "#TURBO_DOMAIN=",
                "#TURBO_ID=",
                "",
            }.Concat(torbox).Concat(opensubtitles).Concat(new[] {
                "# Вход в HDrezka и токен Filmix вводятся в самой Lampa: Настройки → online_mod.",
                "" }));
        string had = File.Exists(settings) ? File.ReadAllText(settings) : null;
        // the first versions' short English template, untouched: the explained one instead; a file with the owner's own
        // values keeps them and only gets the TorBox key's lines it lacks
        if (had == null || had.Replace("\r", "").Trim() == "# Tokens, if you have them: remove the # and put the value after =\n#ALLOHA_TOKEN=\n#TURBO_DOMAIN=\n#TURBO_ID=")
            File.WriteAllText(settings, fresh);
        else if (!had.Contains("TORBOX_KEY"))
            File.AppendAllText(settings, "\r\n" + string.Join("\r\n", torbox));
        else if (!had.Contains("OPENSUBTITLES_API_KEY"))
            File.AppendAllText(settings, "\r\n" + string.Join("\r\n", opensubtitles));
        log = Path.Combine(data, "server.log");
        // shared: the menu opens it in Notepad while the server writes
        logw = new StreamWriter(new FileStream(log, FileMode.Create, FileAccess.Write, FileShare.ReadWrite | FileShare.Delete)) { AutoFlush = true };

        Application.EnableVisualStyles();
        string ico = Path.Combine(dir, "lampa.ico");
        tray = new NotifyIcon
        {
            Icon = File.Exists(ico) ? new Icon(ico, SystemInformation.SmallIconSize) : Icon.ExtractAssociatedIcon(Application.ExecutablePath),
            Visible = true, Text = "LampaX Server",
        };
        var menu = new ContextMenuStrip();
        var open = new ToolStripMenuItem("Lampa") { Font = new Font(menu.Font, FontStyle.Bold) };
        open.Click += (s, e) => Browse();
        menu.Items.Add(open);
        menu.Items.Add("Скопировать адрес", null, (s, e) => Copy(Url()));
        var msx = new ToolStripMenuItem("Media Station X");
        msx.Click += (s, e) => Copy(Ip() + ":" + Port);
        menu.Items.Add(msx);
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Настройки (токены Alloha и Turbo)", null, (s, e) => Process.Start("notepad.exe", "\"" + settings + "\""));
        update = new ToolStripMenuItem("Проверить обновления");
        update.Click += (s, e) => { if (newer != "") Download(); else CheckUpdate(true); };
        menu.Items.Add(update);
        menu.Items.Add("Журнал сервера", null, (s, e) => Process.Start("notepad.exe", "\"" + log + "\""));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Выход", null, (s, e) => Application.Exit());
        // the address is read when the menu opens: the network may have changed since the start
        menu.Opening += (s, e) =>
        {
            open.Text = "Lampa:  " + Url();
            msx.Text = "Скопировать для Media Station X:  " + Ip() + ":" + Port;
        };
        tray.ContextMenuStrip = menu;
        tray.MouseClick += (s, e) => { if (e.Button == MouseButtons.Left) ShowAddress(); };
        tray.BalloonTipClicked += (s, e) => clicked();

        ui = new Control();
        ui.CreateControl();
        ThreadPool.RegisterWaitForSingleObject(show, (o, t) => ui.BeginInvoke((Action)ShowAddress), null, -1, false);
        ThreadPool.RegisterWaitForSingleObject(stop, (o, t) => ui.BeginInvoke((Action)Application.Exit), null, -1, true);
        Application.ApplicationExit += (s, e) => Stop();

        if (PortBusy())
        {
            tray.Visible = false;
            Log("port " + Port + " is taken, not started");
            // quiet at a Windows start: no box at every sign-in
            if (!auto) MessageBox.Show("Порт " + Port + " уже занят: сервер Lampa запущен где-то ещё.", "LampaX Server", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        job = KillOnCloseJob();
        // what an earlier run left: the smart stream's segments
        string smart = Path.Combine(Path.GetTempPath(), "lampa-smart");
        try { if (Directory.Exists(smart)) Directory.Delete(smart, true); } catch (Exception) { }
        StartTorrServer();
        StartNode();
        Log("Lampa: " + Url() + "   Media Station X: " + Ip() + ":" + Port);
        tray.Text = Trim("LampaX Server: " + Url());
        if (!auto) ShowAddress();
        // the server knows of a newer version (server/update.mjs): asked a minute after the start, then every six hours
        var check = new System.Windows.Forms.Timer { Interval = 60 * 1000 };
        check.Tick += (s, e) => { check.Interval = 6 * 60 * 60 * 1000; CheckUpdate(false); };
        check.Start();
        Application.Run();
        GC.KeepAlive(check);
        GC.KeepAlive(mutex);
    }

    static void StartTorrServer()
    {
        // Only this computer reaches it (127.0.0.1), through the helper's /ts
        ts = Run(Path.Combine(dir, "bin", "TorrServer.exe"),
            "-i 127.0.0.1 -p 8090 -d \"" + Path.Combine(data, "torrserver") + "\" -l \"" + Path.Combine(data, "torrserver.log") + "\"", null);
    }

    static void StartNode()
    {
        var psi = Info(Path.Combine(dir, "bin", "node.exe"),
            "\"--env-file-if-exists=" + Path.Combine(data, "settings.txt") + "\" \"" + Path.Combine(dir, "app", "alloha.mjs") + "\"");
        var env = psi.EnvironmentVariables;
        env["PORT"] = Port.ToString();
        env["LAMPA_DIR"] = Path.Combine(dir, "lampa");
        env["CURL_IMPERSONATE"] = Path.Combine(dir, "bin", "curl-impersonate.exe");
        env["TORRSERVER"] = "http://127.0.0.1:8090";
        env["SMART_DIR"] = Path.Combine(Path.GetTempPath(), "lampa-smart");
        env["TURBO_STATE"] = Path.Combine(data, "turbo.json");
        env["ALLOHA_STATE"] = Path.Combine(data, "alloha_token");
        node = Run(null, null, psi);
        node.EnableRaisingEvents = true;
        node.Exited += (s, e) =>
        {
            if (quitting) return;
            // a crash: started again, but not in a loop
            if ((DateTime.Now - restartWindow).TotalMinutes > 1) { restartWindow = DateTime.Now; restarts = 0; }
            if (++restarts > 3)
            {
                Log("the server keeps stopping, not started again");
                ui.BeginInvoke((Action)(() => tray.ShowBalloonTip(10000, "LampaX Server", "Сервер остановился. Подробности: меню → Журнал сервера.", ToolTipIcon.Error)));
                return;
            }
            Log("the server stopped (code " + node.ExitCode + "), starting it again");
            Thread.Sleep(2000);
            if (quitting) return;
            // its files may be going away (an update, an uninstall): logged, not a crash of this program
            try { StartNode(); }
            catch (Exception ex) { Log("could not start the server: " + ex.Message); }
        };
    }

    static ProcessStartInfo Info(string exe, string args)
    {
        var psi = new ProcessStartInfo(exe, args)
        {
            WorkingDirectory = dir, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
        };
        // ffmpeg and ffprobe for node (smart stream) and TorrServer (its /ffp, which the smart stream asks)
        psi.EnvironmentVariables["PATH"] = Path.Combine(dir, "bin") + ";" + psi.EnvironmentVariables["PATH"];
        return psi;
    }

    static Process Run(string exe, string args, ProcessStartInfo psi)
    {
        psi = psi ?? Info(exe, args);
        var p = new Process { StartInfo = psi };
        p.OutputDataReceived += (s, e) => { if (e.Data != null) Log(e.Data); };
        p.ErrorDataReceived += (s, e) => { if (e.Data != null) Log(e.Data); };
        p.Start();
        // in the job: they and their children (ffmpeg, curl) end with this program, even when it is killed
        if (job != IntPtr.Zero) AssignProcessToJobObject(job, p.Handle);
        p.BeginOutputReadLine();
        p.BeginErrorReadLine();
        return p;
    }

    static void Stop()
    {
        quitting = true;
        foreach (var p in new[] { node, ts })
            try { if (p != null && !p.HasExited) p.Kill(); } catch (Exception) { }
        if (tray != null) tray.Visible = false;
    }

    // asked: from the menu, it says what it found
    static void CheckUpdate(bool asked)
    {
        var web = new WebClient();
        web.DownloadStringCompleted += (s, e) => // on this thread: the timer's
        {
            if (e.Error != null) Log("update: " + e.Error.Message);
            string got = e.Error != null ? "" : e.Result;
            string v = Regex.Match(got, "\"latest\":\"([0-9.]*)\"").Groups[1].Value;
            if (v == "" || v == newer) // nothing new, or said already
            {
                if (!asked) return;
                clicked = () => { };
                if (got.Contains("\"failed\":false"))
                    tray.ShowBalloonTip(5000, "Обновлений нет", "У вас последняя версия " + Regex.Match(got, "\"version\":\"([0-9.]*)\"").Groups[1].Value + ".", ToolTipIcon.Info);
                else tray.ShowBalloonTip(5000, "Не удалось проверить обновления", "Попробуйте позже.", ToolTipIcon.Warning);
                return;
            }
            newer = v;
            update.Text = "Скачать новую версию " + v;
            clicked = Download;
            tray.ShowBalloonTip(15000, "Вышла новая версия " + v, "Нажмите, чтобы скачать. Настройки останутся.", ToolTipIcon.Info);
        };
        web.DownloadStringAsync(new Uri("http://127.0.0.1:" + Port + "/update" + (asked ? "?now=1" : "")));
    }

    static void Download() { try { Process.Start("https://github.com/EdemBey/lampa-torbox/releases/latest"); } catch (Exception) { } }

    static void ShowAddress()
    {
        clicked = Browse;
        tray.ShowBalloonTip(15000, "Lampa работает",
            Url() + "\nMedia Station X: " + Ip() + ":" + Port + "\nНажмите, чтобы открыть.", ToolTipIcon.Info);
    }

    static void Browse() { try { Process.Start(Url()); } catch (Exception) { } }

    static void Copy(string text)
    {
        try { Clipboard.SetText(text); } catch (Exception) { }
        clicked = Browse;
        tray.ShowBalloonTip(3000, "Скопировано", text, ToolTipIcon.None);
    }

    static string Url() { return "http://" + Ip() + ":" + Port; }

    // This PC's address on the home network: the source address of the route to the internet (no packet is sent). A TV
    // reaches it there; CDNVideoHub's video also refuses a page opened as localhost or 127.0.0.1
    static string Ip()
    {
        try
        {
            using (var s = new Socket(AddressFamily.InterNetwork, SocketType.Dgram, ProtocolType.Udp))
            {
                s.Connect("8.8.8.8", 53);
                return ((IPEndPoint)s.LocalEndPoint).Address.ToString();
            }
        }
        catch (Exception) { return "localhost"; }
    }

    static bool PortBusy()
    {
        return IPGlobalProperties.GetIPGlobalProperties().GetActiveTcpListeners().Any(e => e.Port == Port);
    }

    static string Trim(string s) { return s.Length > 63 ? s.Substring(0, 63) : s; }

    static void Log(string line)
    {
        lock (logLock) { try { logw.WriteLine(DateTime.Now.ToString("HH:mm:ss ") + line); } catch (Exception) { } }
    }

    // A job that kills its processes when its last handle closes: this program's exit, however it ends
    static IntPtr KillOnCloseJob()
    {
        IntPtr h = CreateJobObject(IntPtr.Zero, null);
        var info = new JOBOBJECT_EXTENDED_LIMIT_INFORMATION();
        info.BasicLimitInformation.LimitFlags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        int size = Marshal.SizeOf(typeof(JOBOBJECT_EXTENDED_LIMIT_INFORMATION));
        IntPtr ptr = Marshal.AllocHGlobal(size);
        Marshal.StructureToPtr(info, ptr, false);
        SetInformationJobObject(h, 9, ptr, (uint)size); // JobObjectExtendedLimitInformation
        Marshal.FreeHGlobal(ptr);
        return h;
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a, string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int cls, IntPtr info, uint size);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);

    [StructLayout(LayoutKind.Sequential)]
    struct JOBOBJECT_BASIC_LIMIT_INFORMATION
    {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct IO_COUNTERS { public ulong a, b, c, d, e, f; }
    [StructLayout(LayoutKind.Sequential)]
    struct JOBOBJECT_EXTENDED_LIMIT_INFORMATION
    {
        public JOBOBJECT_BASIC_LIMIT_INFORMATION BasicLimitInformation;
        public IO_COUNTERS IoInfo;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
    }
}
