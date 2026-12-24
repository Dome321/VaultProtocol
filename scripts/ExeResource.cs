// Gibt der Programmdatei von Electron das eigene Symbol und die eigenen Angaben (Name, Version).
// Aufruf: ExeResource.exe <quelle.exe> <ziel.exe> – kopiert Symbol und Versionsangaben von der Quelle ins Ziel.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;

static class ExeResource
{
    delegate bool NameProc(IntPtr module, IntPtr type, IntPtr name, IntPtr param);
    delegate bool LangProc(IntPtr module, IntPtr type, IntPtr name, ushort lang, IntPtr param);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr LoadLibraryEx(string file, IntPtr zero, uint flags);
    [DllImport("kernel32")] static extern bool FreeLibrary(IntPtr module);
    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool EnumResourceNames(IntPtr module, IntPtr type, NameProc fn, IntPtr param);
    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool EnumResourceLanguages(IntPtr module, IntPtr type, IntPtr name, LangProc fn, IntPtr param);
    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern IntPtr FindResourceEx(IntPtr module, IntPtr type, IntPtr name, ushort lang);
    [DllImport("kernel32")] static extern IntPtr LoadResource(IntPtr module, IntPtr res);
    [DllImport("kernel32")] static extern IntPtr LockResource(IntPtr data);
    [DllImport("kernel32")] static extern uint SizeofResource(IntPtr module, IntPtr res);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr BeginUpdateResource(string file, bool clear);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, uint size);
    [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool EndUpdateResource(IntPtr h, bool discard);

    // Symbolbilder, Symbolgruppe, Versionsangaben
    static readonly int[] Types = { 3, 14, 16 };

    class Item { public int Type; public IntPtr Id; public string Name; public ushort Lang; public byte[] Data; }

    static List<Item> Read(string file)
    {
        var list = new List<Item>();
        IntPtr m = LoadLibraryEx(file, IntPtr.Zero, 2);
        if (m == IntPtr.Zero) throw new Win32Exception();
        foreach (int type in Types)
        {
            int t = type;
            EnumResourceNames(m, (IntPtr)t, (a, b, name, d) =>
            {
                EnumResourceLanguages(m, (IntPtr)t, name, (e, f, g, lang, h) =>
                {
                    IntPtr r = FindResourceEx(m, (IntPtr)t, name, lang);
                    var data = new byte[SizeofResource(m, r)];
                    Marshal.Copy(LockResource(LoadResource(m, r)), data, 0, data.Length);
                    bool number = ((ulong)name.ToInt64() >> 16) == 0;
                    list.Add(new Item { Type = t, Id = number ? name : IntPtr.Zero, Name = number ? null : Marshal.PtrToStringUni(name), Lang = lang, Data = data });
                    return true;
                }, IntPtr.Zero);
                return true;
            }, IntPtr.Zero);
        }
        FreeLibrary(m);
        return list;
    }

    static void Put(IntPtr h, Item i, byte[] data)
    {
        IntPtr name = i.Name == null ? i.Id : Marshal.StringToHGlobalUni(i.Name);
        if (!UpdateResource(h, (IntPtr)i.Type, name, i.Lang, data, data == null ? 0 : (uint)data.Length)) throw new Win32Exception();
    }

    static int Main(string[] args)
    {
        var fresh = Read(args[0]);
        var old = Read(args[1]);
        IntPtr h = BeginUpdateResource(args[1], false);
        if (h == IntPtr.Zero) throw new Win32Exception();
        foreach (var i in old) Put(h, i, null);
        foreach (var i in fresh)
        {
            if (i.Type == 14) { i.Name = null; i.Id = (IntPtr)1; }
            Put(h, i, i.Data);
        }
        if (!EndUpdateResource(h, false)) throw new Win32Exception();
        Console.WriteLine("{0} Einträge ersetzt durch {1}", old.Count, fresh.Count);
        return 0;
    }
}
