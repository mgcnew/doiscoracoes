$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\..\.."
try {
    & "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize+ /codepage:65001 /r:System.Management.dll /r:System.Web.Extensions.dll /out:frontend\public\DoisCoracoes-Impressao.exe infra\impressao\Agente.cs
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao compilar' }
    Get-FileHash frontend\public\DoisCoracoes-Impressao.exe
} finally { Pop-Location }
