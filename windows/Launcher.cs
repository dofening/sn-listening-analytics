using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("S-N听歌数据分析")]
[assembly: AssemblyProduct("S-N听歌数据分析")]
[assembly: AssemblyVersion("1.2.0.0")]

internal static class Launcher
{
    private static string Hash(Stream input)
    {
        using (SHA256 sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(input)).Replace("-", "").ToLowerInvariant();
    }

    [STAThread]
    private static void Main()
    {
        try
        {
            using (Stream payload = Assembly.GetExecutingAssembly().GetManifestResourceStream("ListenLens.Bundle"))
            {
                string digest = Hash(payload);
                payload.Position = 0;
                string cache = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "ListenLens", "Releases", digest.Substring(0, 24));
                using (Mutex gate = new Mutex(false, @"Local\ListenLens-" + digest))
                {
                    try { if (!gate.WaitOne(30000)) throw new IOException("另一个窗口正在准备文件，请稍后重试。 Another instance is preparing the app. Please try again."); }
                    catch (AbandonedMutexException) { }
                    try { Unpack(payload, cache); }
                    finally { gate.ReleaseMutex(); }
                }
                Process.Start(new ProcessStartInfo(Path.Combine(cache, "ListenLens.exe")) { WorkingDirectory = cache, UseShellExecute = false });
            }
        }
        catch (Exception ex)
        {
            MessageBox.Show("启动程序时遇到问题。\nThe application could not start.\n\n" + ex.Message, "S-N听歌数据分析", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private static void Unpack(Stream input, string root)
    {
        Directory.CreateDirectory(root);
        string prefix = Path.GetFullPath(root) + Path.DirectorySeparatorChar;
        using (ZipArchive bundle = new ZipArchive(input, ZipArchiveMode.Read))
        {
            foreach (ZipArchiveEntry e in bundle.Entries)
            {
                string target = Path.GetFullPath(Path.Combine(root, e.FullName));
                if (!target.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("程序包路径无效。 Invalid application bundle path.");
                if (e.Name.Length == 0) continue;
                if (File.Exists(target) && new FileInfo(target).Length == e.Length)
                {
                    using (Stream a = e.Open())
                    using (Stream b = File.OpenRead(target))
                        if (Hash(a) == Hash(b)) continue;
                }
                Directory.CreateDirectory(Path.GetDirectoryName(target));
                string temp = target + "." + Guid.NewGuid().ToString("N") + ".tmp";
                try
                {
                    using (Stream source = e.Open())
                    using (FileStream dest = new FileStream(temp, FileMode.CreateNew, FileAccess.Write)) source.CopyTo(dest);
                    if (File.Exists(target)) File.Replace(temp, target, null);
                    else File.Move(temp, target);
                }
                finally { if (File.Exists(temp)) File.Delete(temp); }
            }
        }
    }
}
