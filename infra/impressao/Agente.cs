using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using System.Diagnostics;
using System.Collections.Generic;
using System.Management;
using System.Web.Script.Serialization;
using Microsoft.Win32;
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

    public static void Enviar(string fila, byte[] bytes) {
        IntPtr h;
        if (!OpenPrinter(fila, out h, IntPtr.Zero)) throw new IOException("OpenPrinter");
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

class Agente {
    const string Site = "https://xn--restaurantepizzaria2coraes-fkc60b.com";
    const string Nome = "Dois Corações - Impressão";
    const string Run = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly string Pasta = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "DoisCoracoes");
    static readonly string Exe = Path.Combine(Pasta, "Impressao-2.exe");
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static TcpListener Servidor;
    static bool teste;
    static DateTime ultimo;
    // A porta precisa pertencer a um dispositivo Bluetooth ou a uma fila RAW já instalada.
    // Nunca aceitar um IP ou uma porta arbitrária enviada pelo site.
    static HashSet<string> PortasExtras() {
        var portas = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        try {
            using (var busca = new ManagementObjectSearcher("SELECT Name, PNPDeviceID FROM Win32_PnPEntity WHERE PNPClass='Ports'"))
            using (var lista = busca.Get()) foreach (ManagementObject p in lista) {
                if (!Convert.ToString(p["PNPDeviceID"]).StartsWith(@"BTHENUM\", StringComparison.OrdinalIgnoreCase)) continue;
                var m = System.Text.RegularExpressions.Regex.Match(Convert.ToString(p["Name"]), @"\((COM[0-9]+)\)$");
                if (m.Success) portas.Add(m.Groups[1].Value);
            }
        } catch (ManagementException) { /* O USB continua disponível. */ }
        try {
            using (var busca = new ManagementObjectSearcher("SELECT Name FROM Win32_TCPIPPrinterPort WHERE Protocol=1 AND PortNumber=9100"))
            using (var lista = busca.Get()) foreach (ManagementObject p in lista) portas.Add((string)p["Name"]);
        } catch (ManagementException) { /* Alguns sistemas não têm o provedor TCP/IP. */ }
        return portas;
    }
    static List<string> Filas() {
        var filas = new List<string>();
        var extras = PortasExtras();
        using (var busca = new ManagementObjectSearcher("SELECT Name, PortName, WorkOffline FROM Win32_Printer")) {
            using (var lista = busca.Get()) foreach (ManagementObject p in lista) {
                string porta = Convert.ToString(p["PortName"]).ToUpperInvariant();
                if (!Convert.ToBoolean(p["WorkOffline"]) && (porta.StartsWith("USB") || porta.StartsWith("DOT4") ||
                    porta.StartsWith("BTH") || extras.Contains(porta.TrimEnd(':'))))
                    filas.Add((string)p["Name"]);
            }
        }
        return filas;
    }
    static void Responder(Stream s, int status, string corpo = "") {
        byte[] dados = Encoding.UTF8.GetBytes(corpo);
        string cab = "HTTP/1.1 " + status + " Response\r\nConnection: close\r\nCache-Control: no-store\r\n" +
            "Access-Control-Allow-Origin: " + Site + "\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\n" +
            "Access-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Private-Network: true\r\n" +
            "Content-Type: application/json\r\nContent-Length: " + dados.Length + "\r\n\r\n";
        byte[] h = Encoding.ASCII.GetBytes(cab);
        s.Write(h,0,h.Length);
        s.Write(dados,0,dados.Length);
    }
    // Um pedido por conexão. Só a origem oficial e filas instaladas no Windows.
    static void Atender(Stream s) {
        var cab = new StringBuilder();
        while (cab.Length < 8192) {
            int b = s.ReadByte();
            if (b < 0) return;
            cab.Append((char)b);
            if (b == 10 && cab.ToString().EndsWith("\r\n\r\n")) break;
        }
        string[] linhas = cab.ToString().Split(new[]{"\r\n"},StringSplitOptions.RemoveEmptyEntries);
        var campos = new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        for (int i=1;i<linhas.Length;i++) {
            int k = linhas[i].IndexOf(':');
            if (k < 1) return;
            campos.Add(linhas[i].Substring(0,k), linhas[i].Substring(k+1).Trim());
        }
        string origem, host;
        if (!campos.TryGetValue("Origin",out origem) || origem != Site ||
            !campos.TryGetValue("Host",out host) || host != Servidor.LocalEndpoint.ToString()) { Responder(s,403); return; }
        if (linhas[0].StartsWith("OPTIONS ")) { Responder(s,204); return; }
        if (linhas[0] == "GET /filas HTTP/1.1") {
            Responder(s,200,Json.Serialize(new { versao=2, filas=Filas() })); return;
        }
        int tamanho;
        if (linhas[0] != "POST /imprimir HTTP/1.1" || campos.ContainsKey("Transfer-Encoding") ||
            campos["Content-Type"] != "application/json" || !int.TryParse(campos["Content-Length"],out tamanho) ||
            tamanho < 1 || tamanho > 200000) { Responder(s,400); return; }
        var corpo = new byte[tamanho];
        for(int pos=0; pos<tamanho;) {
            int n = s.Read(corpo,pos,tamanho-pos);
            if(n==0) return;
            pos+=n;
        }
        var pedido = Json.Deserialize<Dictionary<string,string>>(Encoding.UTF8.GetString(corpo));
        string fila = pedido["fila"];
        if (!Filas().Contains(fila)) { Responder(s,404); return; }
        byte[] bytes = Convert.FromBase64String(pedido["dados"]);
        if (!Valido(bytes)) { Responder(s,422); return; }
        if (teste) { Responder(s,409); return; }
        if ((DateTime.UtcNow-ultimo).TotalMilliseconds<200) Thread.Sleep(200);
        Cupom.Enviar(fila,bytes);
        ultimo=DateTime.UtcNow;
        Responder(s,204);
    }
    // Aceita o subconjunto ESC/POS emitido pelo formatador. Não aceita pulso de gaveta.
    static bool Valido(byte[] b) {
        if (b.Length<8 || b.Length>131072 || b[0]!=27 || b[1]!=64) return false;
        for (int i=2;i<b.Length;) {
            int c=b[i++];
            if (c>=32 || c==10) continue;
            if (i+1>=b.Length) return false;
            int cmd=b[i++], arg=b[i++];
            if (c==27 && (cmd==116 || cmd==97 || cmd==69 || cmd==51 || cmd==74 || cmd==100)) continue;
            if (c!=29) return false;
            if (cmd==33 || cmd==66) continue;
            if (cmd==86 && arg==66 && i+1==b.Length && b[i]==0) return true;
            if (cmd!=40 || arg!=107 || i+2>b.Length) return false;
            int len=b[i]+256*b[i+1]; i+=2;
            if (len<3 || i+len>b.Length || b[i]!=49) return false;
            i+=len;
        }
        return true;
    }
    static void Ouvir() {
        while(true) {
            TcpClient cliente;
            try { cliente=Servidor.AcceptTcpClient(); } catch { return; }
            using(cliente) {
                cliente.ReceiveTimeout=3000; cliente.SendTimeout=3000;
                try { Atender(cliente.GetStream()); }
                catch { try { Responder(cliente.GetStream(),500); } catch {} }
            }
        }
    }
    [STAThread]
    static void Main(string[] args) {
        teste = Array.IndexOf(args,"/teste")>=0;
        try {
            if (!teste && !String.Equals(Application.ExecutablePath,Exe,StringComparison.OrdinalIgnoreCase)) {
                if (MessageBox.Show("Instalar para este usuário e iniciar ao entrar no Windows? O site do restaurante poderá imprimir nas filas USB, Bluetooth e de rede compatíveis.",Nome,MessageBoxButtons.YesNo)!=DialogResult.Yes) return;
                Directory.CreateDirectory(Pasta);
                if(!File.Exists(Exe)) File.Copy(Application.ExecutablePath,Exe);
                using(var chave=Registry.CurrentUser.CreateSubKey(Run)) chave.SetValue("DoisCoracoesImpressao","\""+Exe+"\"");
                Process.Start(Exe);
                return;
            }
            Servidor = new TcpListener(IPAddress.Loopback, teste ? 17842 : 17841);
            Servidor.ExclusiveAddressUse=true;
            Servidor.Start(8);
            if (teste) { Ouvir(); return; }
            var t=new Thread(Ouvir); t.IsBackground=true; t.Start();
            using(var icone=new NotifyIcon()) {
                icone.Icon=System.Drawing.SystemIcons.Application;
                icone.Text=Nome;
                icone.ContextMenu=new ContextMenu();
                icone.ContextMenu.MenuItems.Add("Desativar início automático e sair",delegate {
                    using(var chave=Registry.CurrentUser.CreateSubKey(Run)) chave.DeleteValue("DoisCoracoesImpressao",false);
                    Application.Exit();
                });
                icone.ContextMenu.MenuItems.Add("Sair",delegate { Application.Exit(); });
                icone.Visible=true;
                icone.ShowBalloonTip(4000,Nome,"Serviço ativo. Volte a Configurações > Impressão e clique em Conectar.",ToolTipIcon.Info);
                Application.Run();
                icone.Visible=false;
            }
        } catch(Exception e) {
            if (!teste) MessageBox.Show(e is SocketException ? "A porta 17841 já está em uso. Confira se o serviço já está ativo." : e.Message,Nome);
            Environment.ExitCode=1;
        }
    }
}
