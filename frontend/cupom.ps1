$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.IO;
using System.Runtime.InteropServices;
public static class Cupom {
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    public class Doc {
        public string name = "Dois Coracoes";
        public string output = null;
        public string type = "RAW";
    }
    [DllImport("winspool.drv", CharSet=CharSet.Unicode)] static extern bool OpenPrinter(string name, out IntPtr h, IntPtr defaults);
    [DllImport("winspool.drv", CharSet=CharSet.Unicode)] static extern int StartDocPrinter(IntPtr h, int level, Doc doc);
    [DllImport("winspool.drv")] static extern bool WritePrinter(IntPtr h, byte[] bytes, int count, out int written);
    [DllImport("winspool.drv")] static extern bool EndDocPrinter(IntPtr h);
    [DllImport("winspool.drv")] static extern bool AbortPrinter(IntPtr h);
    [DllImport("winspool.drv")] static extern bool ClosePrinter(IntPtr h);

    public static void Enviar(byte[] bytes) {
        IntPtr h;
        if (!OpenPrinter("cupom", out h, IntPtr.Zero)) throw new IOException("OpenPrinter");
        try {
            if (StartDocPrinter(h, 1, new Doc()) == 0) throw new IOException("StartDocPrinter");
            int written;
            if (!WritePrinter(h, bytes, bytes.Length, out written) || written != bytes.Length) {
                AbortPrinter(h);
                throw new IOException("WritePrinter");
            }
            if (!EndDocPrinter(h)) throw new IOException("EndDocPrinter");
        } finally { ClosePrinter(h); }
    }
}
'@
$buffer = New-Object System.IO.MemoryStream
[Console]::OpenStandardInput().CopyTo($buffer)
if ($buffer.Length -eq 0) { throw 'Cupom vazio' }
[Cupom]::Enviar($buffer.ToArray())
