namespace Biblioteczka.Host;

/// <summary>Small append-only local log. Never contains book titles or other collection data.</summary>
internal static class Log
{
    private static readonly object Gate = new();
    private static string? _file;

    /// <summary>Size at which the log is moved to host.old.log and started again.</summary>
    internal static long MaxBytes { get; set; } = 1024 * 1024;

    public static void Open(string file)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(file)!);
        _file = file;
    }

    public static void Info(string message) => Write("INFO", message);

    public static void Error(string message, Exception? error = null) =>
        Write("ERROR", error is null ? message : message + ": " + error.GetType().Name + ": " + error.Message);

    private static void Write(string level, string message)
    {
        if (_file is null) return;
        var line = DateTime.UtcNow.ToString("O") + " " + level + " " + message + Environment.NewLine;
        lock (Gate)
        {
            try
            {
                var info = new FileInfo(_file);
                if (info.Exists && info.Length > MaxBytes)
                    File.Move(_file, Path.ChangeExtension(_file, ".old.log"), overwrite: true);
                File.AppendAllText(_file, line);
            }
            catch (IOException) { }
        }
    }
}
