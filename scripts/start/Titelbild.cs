using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

/// <summary>
/// Titelbild vom Doppelklick bis zum Hauptmenü, gleiche Aufteilung wie das Ladebild im Spiel (index.html).
/// Es liegt über dem Spielfenster, bis dort alles geladen ist, und blendet dann weich aus.
/// </summary>
class Titelbild : Form
{
    [DllImport("dwmapi.dll")] static extern int DwmFlush();
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
#if MESSEN
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string kind, string title);
#endif
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);

    static readonly Color Yellow = Color.FromArgb(255, 212, 0), Dark = Color.FromArgb(20, 21, 22);
    /// <summary>Knapp unter 1: Ein ganz deckendes Fenster darüber ließe den Browser das Zeichnen einstellen.</summary>
    const double Full = 0.996;

    readonly PrivateFontCollection fonts = new PrivateFontCollection();
    readonly FontFamily bold, medium;
    readonly Bitmap back;
    readonly uint me = (uint)Process.GetCurrentProcess().Id;
    readonly Stopwatch clock = Stopwatch.StartNew();
    readonly Rectangle barArea, dialArea, textArea;
    readonly float statusSize;
    readonly int margin;
    double shown, turn;
    volatile float goal = 0.02f, limit = 0.1f;
    volatile string status = "";
    volatile bool leaving;
    /// <summary>Prozess des Spielfensters; dessen Fenster darf vorn sein, ohne dass das Titelbild Platz macht.</summary>
    public volatile int Game;
    /// <summary>Spieler hat das Titelbild selbst geschlossen (Alt+F4).</summary>
    public volatile bool Cancelled;
    /// <summary>Beim Ausblenden ist der Spieler noch bei uns, das Spiel darf also nach vorn.</summary>
    public bool Watched { get; private set; }
    public Action Fading;

    public Titelbild(Stream picture)
    {
        Text = "Vault Protocol";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        Bounds = Screen.PrimaryScreen.Bounds;
        BackColor = Dark;
        TopMost = true;
        Opacity = 0;
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.Opaque, true);
        Watched = true;
        medium = LoadFont("barlow-500.ttf");
        bold = LoadFont("barlow-800.ttf");

        int w = Width, h = Height;
        margin = (int)Clamp(w * 0.042f, 28, 96 * h / 1080f + 60);
        int bar = (int)Clamp(h * 0.0075f, 5, 16), foot = (int)(h * 0.05f + 30 * h / 1080f), dial = (int)Clamp(w * 0.034f, 40, 130);
        barArea = new Rectangle(0, h - bar, w, bar);
        dialArea = new Rectangle(w - margin - dial, h - foot - dial, dial, dial);
        statusSize = Clamp(w * 0.013f, 18, 50);
        int line = (int)(statusSize * 1.5f);
        textArea = new Rectangle(margin, h - foot - line, w / 2, line);
        back = Compose(picture, w, h, foot);
    }

    static float Clamp(float v, float min, float max) { return Math.Max(min, Math.Min(max, v)); }

    FontFamily LoadFont(string name)
    {
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        {
            var data = new byte[s.Length];
            s.Read(data, 0, data.Length);
            // Der Speicher muss bestehen bleiben, solange die Schrift benutzt wird
            IntPtr p = Marshal.AllocCoTaskMem(data.Length);
            Marshal.Copy(data, 0, p, data.Length);
            fonts.AddMemoryFont(p, data.Length);
        }
        foreach (FontFamily f in fonts.Families) if (f.Name.Contains(name.Contains("800") ? "ExtraBold" : "Medium")) return f;
        return FontFamily.GenericSansSerif;
    }

    /// <summary>Alles Unbewegte einmal zeichnen: Bild füllend, Abdunklung unten und links, Schriftzug.</summary>
    Bitmap Compose(Stream picture, int w, int h, int foot)
    {
        var result = new Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
        using (Graphics g = Graphics.FromImage(result))
        {
            g.Clear(Dark);
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            if (picture != null)
                using (Image i = Image.FromStream(picture))
                {
                    float scale = Math.Max(w / (float)i.Width, h / (float)i.Height), iw = i.Width * scale, ih = i.Height * scale;
                    g.DrawImage(i, (w - iw) * 0.72f, (h - ih) * 0.4f, iw, ih);
                }
            Shade(g, new Rectangle(0, h / 2, w, h - h / 2), 90, 0, 255);
            Shade(g, new Rectangle(0, 0, (int)(w * 0.46f), h), 0, 180, 0);
            using (var path = new GraphicsPath())
            using (var white = new SolidBrush(Color.White))
            {
                float size = Clamp(w * 0.056f, 46, 260), step = size * 0.86f, y = textArea.Top - size * 0.2f - step * 2;
                var format = StringFormat.GenericTypographic;
                path.AddString("VAULT", bold, 0, size, new PointF(margin, y), format);
                path.AddString("PROTOCOL", bold, 0, size, new PointF(margin, y + step), format);
                g.FillPath(white, path);
            }
        }
        return result;
    }

    static void Shade(Graphics g, Rectangle r, float angle, int from, int to)
    {
        // Ein Pixel Rand, sonst beginnt der Verlauf an der Kante noch einmal von vorn
        var wide = Rectangle.Inflate(r, 1, 1);
        using (var b = new LinearGradientBrush(wide, Color.FromArgb(from, Dark), Color.FromArgb(to, Dark), angle)) g.FillRectangle(b, r);
    }

    /// <summary>Fortschritt setzen. Bis `until` kriecht der Balken langsam weiter, während nichts Neues gemeldet wird.</summary>
    public void Progress(double part, double until, string text)
    {
        goal = Math.Max(goal, (float)part);
        limit = Math.Max(goal, (float)until);
        if (text != null) status = text;
    }

    public void FadeOut() { leaving = true; }

    protected override bool ShowWithoutActivation { get { return false; } }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!leaving) Cancelled = true;
        base.OnFormClosing(e);
    }

    /// <summary>Zeichnet im Takt des Bildschirms, bis das Bild ausgeblendet ist.</summary>
    public void Run()
    {
        Show();
        Activate();
        Cursor.Hide();
        double last = clock.Elapsed.TotalSeconds, fadeFrom = -1, away = 0, start = last;
        string drawn = null;
        while (!IsDisposed && Visible)
        {
            double now = clock.Elapsed.TotalSeconds, dt = Math.Min(0.1, now - last);
            last = now;
            if (goal < limit) goal = (float)Math.Min(limit, goal + dt * 0.035);
            double target = leaving ? 1 : goal;
            shown += (target - shown) * (1 - Math.Exp(-dt * (leaving ? 14 : 5)));
            turn = (now - start) / 2.4 % 1;
            if (fadeFrom < 0)
            {
                Opacity = Full * Ease(Math.Min(1, (now - start) / 0.35));
                if (leaving && shown > 0.995 && now - start > 0.8) { fadeFrom = now; if (Fading != null) Fading(); }
            }
            else
            {
                double t = (now - fadeFrom) / 0.55;
                if (t >= 1) break;
                Opacity = Full * (1 - Ease(t));
            }
            away = Elsewhere() ? away + dt : 0;
            // Fragt Windows etwas (Firewall) oder wechselt der Spieler das Programm, macht das Titelbild Platz
            if (away > 0.3 && TopMost) { TopMost = false; Watched = false; }
            Invalidate(barArea);
            Invalidate(dialArea);
            if (drawn != status) { drawn = status; Invalidate(textArea); }
            Application.DoEvents();
            if (IsDisposed) return;
            Update();
            if (DwmFlush() != 0) Thread.Sleep(15);
#if MESSEN
            File.AppendAllText(Environment.GetEnvironmentVariable("VAULT_MESSEN"), string.Format(System.Globalization.CultureInfo.InvariantCulture, "{0:0.000} {1:0.0} {2:0.000} {3:0.000} {4}\n", now - start, dt * 1000, shown, Opacity, TopMost));
#endif
        }
        if (!IsDisposed) { leaving = true; Close(); }
        Cursor.Show();
    }

    static double Ease(double t) { return t * t * (3 - 2 * t); }

    bool Elsewhere()
    {
        IntPtr front = GetForegroundWindow();
#if MESSEN
        // Der unsichtbare Prüf-Desktop kennt kein vorderes Fenster
        if (Environment.GetEnvironmentVariable("VAULT_VORN") != null) front = FindWindow(null, Environment.GetEnvironmentVariable("VAULT_VORN"));
#endif
        if (front == IntPtr.Zero || front == Handle) return false;
        uint owner;
        GetWindowThreadProcessId(front, out owner);
        return owner != 0 && owner != me && owner != Game && clock.Elapsed.TotalSeconds > 1.5;
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.CompositingMode = CompositingMode.SourceCopy;
        g.DrawImage(back, e.ClipRectangle, e.ClipRectangle, GraphicsUnit.Pixel);
        g.CompositingMode = CompositingMode.SourceOver;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        if (e.ClipRectangle.IntersectsWith(barArea))
        {
            using (var track = new SolidBrush(Color.FromArgb(36, 255, 255, 255))) g.FillRectangle(track, barArea);
            using (var fill = new SolidBrush(Yellow)) g.FillRectangle(fill, 0, barArea.Top, (float)(barArea.Width * shown), barArea.Height);
        }
        if (e.ClipRectangle.IntersectsWith(textArea))
            using (var path = new GraphicsPath())
            using (var grey = new SolidBrush(Color.FromArgb(201, 204, 208)))
            {
                path.AddString(status, medium, 0, statusSize, new PointF(textArea.X, textArea.Y), StringFormat.GenericTypographic);
                g.FillPath(grey, path);
            }
        if (e.ClipRectangle.IntersectsWith(dialArea)) Dial(g);
    }

    void Dial(Graphics g)
    {
        GraphicsState kept = g.Save();
        float s = dialArea.Width / 100f;
        g.TranslateTransform(dialArea.X + dialArea.Width / 2f, dialArea.Y + dialArea.Height / 2f);
        g.ScaleTransform(s, s);
        using (var ring = new Pen(Color.FromArgb(51, 255, 255, 255), 6)) g.DrawEllipse(ring, -45, -45, 90, 90);
        g.RotateTransform((float)(Ease(turn) * 360));
        using (var arc = new Pen(Yellow, 6)) g.DrawArc(arc, -45, -45, 90, 90, -90, 90);
        using (var white = new SolidBrush(Color.White))
        using (var spoke = new Pen(Color.White, 6))
        {
            for (int i = 0; i < 3; i++) { g.DrawLine(spoke, 0, -26, 0, -10); g.RotateTransform(120); }
            g.FillEllipse(white, -8, -8, 16, 16);
        }
        g.Restore(kept);
    }
}
