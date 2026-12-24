using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

/// <summary>
/// VaultProtocol.exe: trägt das ganze Spiel in sich, packt es beim ersten Start aus, startet den Server unsichtbar
/// und öffnet das Spiel als eigenes Fenster. Schließt man das Fenster, endet auch der Server.
/// </summary>
static class Starter
{
    static readonly string Home = Environment.GetEnvironmentVariable("VAULT_HOME") ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "VaultProtocol");
    static string T(string de, string en) { return System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "de" ? de : en; }
    static readonly int Port = int.Parse(Environment.GetEnvironmentVariable("VAULT_PORT") ?? "8080");
    static Form splash;

    [STAThread]
    static void Main()
    {
        Application.EnableVisualStyles();
        bool first;
        using (var mutex = new Mutex(true, "VaultProtocolStarter" + Port, out first))
        {
            if (!first) { OpenGame(); return; }
            Exception error = null;
            Process server = null;
            ShowSplash();
            var work = new Thread(() =>
            {
                try
                {
                    string dir = Unpack();
                    server = StartServer(dir);
                    Process game = OpenGame();
                    Thread.Sleep(2500);
                    CloseSplash();
                    if (game != null) game.WaitForExit();
                    else if (server != null) MessageBox.Show(T("Das Spiel läuft in deinem Browser. Mit OK beendest du es.", "The game is running in your browser. OK ends it."), "Vault Protocol");
                }
                catch (Exception e) { error = e; }
                finally
                {
                    try { if (server != null && !server.HasExited) server.Kill(); } catch { }
                    CloseSplash();
                }
            });
            work.SetApartmentState(ApartmentState.STA);
            work.Start();
            Application.Run(splash);
            work.Join();
            if (error != null) MessageBox.Show(error.Message, "Vault Protocol", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    static void ShowSplash()
    {
        splash = new Form { FormBorderStyle = FormBorderStyle.None, StartPosition = FormStartPosition.CenterScreen, Size = new Size(460, 170), BackColor = Color.FromArgb(20, 21, 22), ShowInTaskbar = true, Text = "Vault Protocol", Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) };
        splash.Controls.Add(new Label { Text = "VAULT PROTOCOL", ForeColor = Color.FromArgb(255, 212, 0), Font = new Font("Arial Narrow", 30, FontStyle.Bold), AutoSize = true, Location = new Point(22, 34) });
        splash.Controls.Add(new Label { Text = T("Spiel wird vorbereitet …", "Preparing the game …"), ForeColor = Color.White, Font = new Font("Arial Narrow", 14), AutoSize = true, Location = new Point(27, 96) });
        splash.Controls.Add(new Panel { BackColor = Color.FromArgb(255, 212, 0), Dock = DockStyle.Top, Height = 10 });
        splash.CreateControl();
        IntPtr handle = splash.Handle;
    }

    static void CloseSplash()
    {
        try { splash.BeginInvoke((Action)(() => splash.Close())); } catch { }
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
        using (Stream s = me.GetManifestResourceStream("spiel.zip"))
        using (var zip = new ZipArchive(s)) zip.ExtractToDirectory(dir);
        var p = Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, "expand.exe"), "\"" + Path.Combine(game, "node.cab") + "\" \"" + node + "\"") { CreateNoWindow = true, UseShellExecute = false });
        p.WaitForExit();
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
        var info = new ProcessStartInfo(Path.Combine(dir, "node.exe"), "\"" + Path.Combine(dir, "server", "relay.mjs") + "\"") { CreateNoWindow = true, UseShellExecute = false, WorkingDirectory = dir };
        info.EnvironmentVariables["PORT"] = Port.ToString();
        Process p = Process.Start(info);
        for (int i = 0; i < 60; i++)
        {
            if (Answers()) return p;
            if (p.HasExited) break;
            Thread.Sleep(250);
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

    /// <summary>Eigenes Fenster ohne Adressleiste, mit Ton ab dem ersten Bild. Ohne Edge und Chrome: Standardbrowser.</summary>
    static Process OpenGame()
    {
        string url = "http://localhost:" + Port + "/", exe = Browser();
        if (exe == null) { Process.Start(url); return null; }
        string profile = Path.Combine(Home, "profil");
        return Process.Start(new ProcessStartInfo(exe, "--app=" + url + " --user-data-dir=\"" + profile + "\" --autoplay-policy=no-user-gesture-required --start-maximized --no-first-run --no-default-browser-check --disable-background-mode --disable-search-engine-choice-screen --disable-sync --allow-browser-signin=false --disable-features=msStartupBoost,Translate,msForceBrowserSignIn,msImplicitSignin --force-high-performance-gpu") { UseShellExecute = false });
    }
}
