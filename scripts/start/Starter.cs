using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

/// <summary>
/// VaultProtocol.exe: trägt das ganze Spiel in sich, packt es beim ersten Start aus, startet den Server unsichtbar
/// und öffnet das Spiel im Vollbild. Bis das Hauptmenü fertig ist, liegt das Titelbild darüber (`Titelbild.cs`).
/// Schließt man das Fenster, endet auch der Server.
/// </summary>
static class Starter
{
    static readonly string Home = Environment.GetEnvironmentVariable("VAULT_HOME") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VaultProtocol");
    static string T(string de, string en) { return System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "de" ? de : en; }
    static readonly int Port = int.Parse(Environment.GetEnvironmentVariable("VAULT_PORT") ?? "8080");
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int how);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);

    delegate bool Each(IntPtr window, IntPtr extra);
    [StructLayout(LayoutKind.Sequential)] struct Area { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr extra);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr window);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint how);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out Area area);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);

    static Titelbild cover;
    static Process server, game;
    /// <summary>Das Spiel hat gemeldet, dass alles geladen ist. / Der Spieler hat „Beenden“ gewählt.</summary>
    static readonly ManualResetEvent ready = new ManualResetEvent(false), quit = new ManualResetEvent(false);
    /// <summary>Ab hier zählt der Balken das Laden im Spiel, davor das Auspacken und den Server.</summary>
    static double loadFrom = 0.12;

    [STAThread]
    static void Main()
    {
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        bool first;
        using (var mutex = new Mutex(true, "VaultProtocolStarter" + Port, out first))
        {
            if (!first) { if (!ShowRunning()) OpenGame(); return; }
            Exception error = null;
            cover = new Titelbild(Picture());
            cover.Fading = Hand;
            var work = new Thread(() =>
            {
                try
                {
                    string dir = Unpack();
                    cover.Progress(loadFrom * 0.6, loadFrom, T("Spiel wird gestartet", "Starting the game"));
                    if (cover.Cancelled) return;
                    server = StartServer(dir);
                    if (cover.Cancelled) return;
                    game = OpenGame();
                    if (game != null) { cover.Game = game.Id; new Thread(HideHint) { IsBackground = true }.Start(); }
                    cover.Progress(loadFrom, loadFrom + 0.1, null);
                    // Ohne eigenes Fenster (Standardbrowser) oder bei schon laufendem Server kommt keine Meldung
                    int patience = game == null ? 0 : server == null ? 5000 : 45000;
                    for (int t = 0; t < patience && !ready.WaitOne(100) && !cover.Cancelled && !game.HasExited; t += 100) { }
                    if (cover.Cancelled) { if (game != null) EndGame(); return; }
                    cover.FadeOut();
                    if (game != null) while (!game.WaitForExit(200)) if (quit.WaitOne(0)) { EndGame(); break; }
                    if (game == null && server != null) MessageBox.Show(T("Das Spiel läuft in deinem Browser. Mit OK beendest du es.", "The game is running in your browser. OK ends it."), "Vault Protocol");
                }
                catch (OperationCanceledException) { }
                catch (Exception e) { error = e; }
                finally
                {
                    try { if (server != null && !server.HasExited) server.Kill(); } catch { }
                    cover.FadeOut();
                }
            });
            work.SetApartmentState(ApartmentState.STA);
            work.Start();
            cover.Run();
            work.Join();
            if (error != null) MessageBox.Show(error.Message, "Vault Protocol", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    /// <summary>Das Titelbild steckt schon im Spiel (start.jpg), also von dort nehmen statt doppelt mitliefern.</summary>
    static Stream Picture()
    {
        try
        {
            using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("spiel.zip"))
            using (var zip = new ZipArchive(s))
            using (Stream file = zip.Entries.First(e => e.FullName.EndsWith("dist/start.jpg")).Open())
            {
                var copy = new MemoryStream();
                file.CopyTo(copy);
                copy.Position = 0;
                return copy;
            }
        }
        catch { return null; }
    }

    /// <summary>Das Titelbild blendet aus: Das Spiel bekommt Tastatur und Maus, außer der Spieler ist gerade woanders.</summary>
    static void Hand()
    {
        if (game == null || !cover.Watched) return;
        try { game.Refresh(); if (game.MainWindowHandle != IntPtr.Zero) SetForegroundWindow(game.MainWindowHandle); } catch { }
    }

    /// <summary>
    /// Der Browser legt beim Start im Vollbild sekundenlang einen Hinweis („bewegen Sie die Maus nach oben …“) über das Titelbild.
    /// Das kleine Fenster ohne Titel, das ganz oben liegt, rückt aus dem Bild. Beenden steht im Hauptmenü.
    /// </summary>
    static void HideHint()
    {
        uint id = (uint)game.Id;
        for (int i = 0; i < 1300; i++)
        {
            EnumWindows((window, extra) =>
            {
                uint owner;
                GetWindowThreadProcessId(window, out owner);
                if (owner != id || !IsWindowVisible(window) || GetWindowTextLength(window) > 0 || (GetWindowLong(window, -20) & 8) == 0) return true;
                Area a;
                GetWindowRect(window, out a);
                if (a.Right - a.Left < 100 || a.Bottom - a.Top > 200 || a.Bottom < -900) return true;
                // Verschieben statt ausblenden: Ausgeblendet holt ihn der Browser mitten in seiner Bewegung gleich wieder hervor
                SetWindowPos(window, IntPtr.Zero, a.Left, -20000, 0, 0, 0x0001 | 0x0004 | 0x0010);
#if MESSEN
                File.AppendAllText(Environment.GetEnvironmentVariable("VAULT_MESSEN") + ".hinweis", DateTime.Now.ToString("ss.fff") + " " + a.Top + "\n");
#endif
                return false;
            }, IntPtr.Zero);
            Thread.Sleep(15);
        }
    }

    static void EndGame()
    {
        try { game.Refresh(); game.CloseMainWindow(); if (!game.WaitForExit(4000)) game.Kill(); } catch { }
    }

    /// <summary>Zweiter Doppelklick: das laufende Spiel nach vorn holen statt ein zweites zu öffnen.</summary>
    static bool ShowRunning()
    {
        foreach (Process p in Process.GetProcesses())
            try
            {
                if (p.Id == Process.GetCurrentProcess().Id || p.MainWindowTitle != "Vault Protocol") continue;
                if (IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle, 9);
                SetForegroundWindow(p.MainWindowHandle);
                return true;
            }
            catch { }
        return false;
    }

    /// <summary>Zeilen des Servers: „@start 0.42“ ist der Fortschritt im Spiel, „@quit“ der Wunsch aufzuhören.</summary>
    static void Heard(string line)
    {
        if (line == null) return;
        if (line.StartsWith("@quit")) quit.Set();
        double part;
        if (!line.StartsWith("@start ") || !double.TryParse(line.Substring(7), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out part)) return;
        double all = loadFrom + (1 - loadFrom) * part;
        cover.Progress(all, Math.Min(0.97, all + 0.12), null);
        if (part >= 1) ready.Set();
    }

    static string Unpack()
    {
        Assembly me = Assembly.GetExecutingAssembly();
        string version = me.ManifestModule.ModuleVersionId.ToString("N").Substring(0, 12);
        string root = Path.Combine(Home, "spiel"), dir = Path.Combine(root, version), game = Path.Combine(dir, "VaultProtocol");
        string node = Path.Combine(game, "node.exe");
        if (File.Exists(Path.Combine(dir, "fertig"))) return game;
        if (Directory.Exists(dir)) Directory.Delete(dir, true);
        Directory.CreateDirectory(dir);
        // Beim ersten Mal ist das Auspacken die längste Arbeit und bekommt die halbe Balkenlänge
        loadFrom = 0.55;
        string setup = T("Wird eingerichtet, nur beim ersten Start", "Setting up, only on the first start");
        cover.Progress(0.03, 0.05, setup);
        using (Stream s = me.GetManifestResourceStream("spiel.zip"))
        using (var zip = new ZipArchive(s))
        {
            long all = zip.Entries.Sum(e => e.Length), done = 0;
            foreach (ZipArchiveEntry e in zip.Entries)
            {
                string target = Path.GetFullPath(Path.Combine(dir, e.FullName));
                if (e.FullName.EndsWith("/")) { Directory.CreateDirectory(target); continue; }
                Directory.CreateDirectory(Path.GetDirectoryName(target));
                e.ExtractToFile(target, true);
                done += e.Length;
                cover.Progress(0.03 + 0.12 * done / all, 0.16, null);
                if (cover.Cancelled) throw new OperationCanceledException();
            }
        }
        var p = Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "expand.exe"), "\"" + Path.Combine(game, "node.cab") + "\" \"" + node + "\"") { CreateNoWindow = true, UseShellExecute = false });
        // node.exe wird rund 90 MB groß; die wachsende Datei zeigt, wie weit es ist
        while (!p.WaitForExit(60)) try
        {
            if (cover.Cancelled) p.Kill();
            else cover.Progress(0.15 + 0.33 * Math.Min(1, new FileInfo(node).Length / 92e6), 0.5, null);
        }
        catch { }
        if (cover.Cancelled) throw new OperationCanceledException();
        if (!File.Exists(node)) throw new Exception(T("Das Spiel ließ sich nicht auspacken. Ist genug Platz auf der Festplatte?", "The game could not be unpacked. Is there enough space on the drive?"));
        File.Delete(Path.Combine(game, "node.cab"));
        File.WriteAllText(Path.Combine(dir, "fertig"), version);
        // Frühere Fassungen des Spiels aufräumen; der Spielstand liegt daneben im Ordner „profil“
        foreach (string old in Directory.GetDirectories(root).Where(d => d != dir)) try { Directory.Delete(old, true); } catch { }
        return game;
    }

    static bool Answers()
    {
        try { using (var c = new TcpClient()) { return c.ConnectAsync(IPAddress.Loopback, Port).Wait(400) && c.Connected; } }
        catch { return false; }
    }

    static Process StartServer(string dir)
    {
        if (Answers())
        {
            try
            {
                using (var web = new WebClient()) if (web.DownloadString("http://localhost:" + Port + "/").Contains("Vault")) return null;
            }
            catch { }
            throw new Exception(T("Ein anderes Programm benutzt gerade den Anschluss " + Port + ". Schließe es und starte Vault Protocol noch einmal.", "Another program is using port " + Port + ". Close it and start Vault Protocol again."));
        }
        var info = new ProcessStartInfo(Path.Combine(dir, "node.exe"), "\"" + Path.Combine(dir, "server", "relay.mjs") + "\"") { CreateNoWindow = true, UseShellExecute = false, WorkingDirectory = dir, RedirectStandardOutput = true, RedirectStandardInput = true };
        info.EnvironmentVariables["PORT"] = Port.ToString();
        info.EnvironmentVariables["VAULT_START"] = "1";
        Process p = Process.Start(info);
        p.OutputDataReceived += (o, e) => Heard(e.Data);
        p.BeginOutputReadLine();
        for (int i = 0; i < 300; i++)
        {
            if (Answers()) return p;
            if (p.HasExited) break;
            Thread.Sleep(50);
        }
        throw new Exception(T("Das Spiel konnte nicht starten. Starte den PC neu und versuche es noch einmal.", "The game could not start. Restart the PC and try again."));
    }

    static string Browser()
    {
        foreach (string exe in new[] { "msedge.exe", "chrome.exe" })
            foreach (RegistryKey hive in new[] { Registry.LocalMachine, Registry.CurrentUser })
                using (RegistryKey k = hive.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exe))
                {
                    string path = k == null ? null : k.GetValue(null) as string;
                    if (path != null && File.Exists(path.Trim('"'))) return path.Trim('"');
                }
        return null;
    }

    /// <summary>Vollbild ohne Browserleisten (F11 schaltet um), mit Ton ab dem ersten Bild. Ohne Edge und Chrome: Standardbrowser.</summary>
    static Process OpenGame()
    {
        string url = "http://localhost:" + Port + "/", exe = Browser(), more = Environment.GetEnvironmentVariable("VAULT_BROWSER") ?? "";
        if (exe == null) { Process.Start(url); return null; }
        string profile = Path.Combine(Home, "profil");
        return Process.Start(new ProcessStartInfo(exe, "--app=" + url + "?exe --user-data-dir=\"" + profile + "\" --autoplay-policy=no-user-gesture-required --start-fullscreen --window-position=0,0 --no-first-run --no-default-browser-check --disable-background-mode --disable-search-engine-choice-screen --disable-sync --allow-browser-signin=false --disable-features=msStartupBoost,Translate,msForceBrowserSignIn,msImplicitSignin,CalculateNativeWinOcclusion --force-high-performance-gpu " + more) { UseShellExecute = false });
    }
}
