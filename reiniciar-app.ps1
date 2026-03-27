param(
  [Parameter(Mandatory = $true)][string]$ProjectDir,
  [Parameter(Mandatory = $true)][int]$AppPort,
  [Parameter(Mandatory = $true)][int]$PreviewPort
)

$ErrorActionPreference = "SilentlyContinue"

function Stop-ListenPortProcesses {
  param([int]$Port)

  $connections = Get-NetTCPConnection -State Listen -LocalPort $Port
  foreach ($conn in $connections) {
    Write-Host ("   Matando PID " + $conn.OwningProcess + " en puerto " + $Port)
    Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
  }
}

function Stop-ProjectProcesses {
  param([string]$TargetDir)

  $escapedDir = [Regex]::Escape($TargetDir)
  $currentPid = $PID

  $targets = Get-CimInstance Win32_Process | Where-Object {
    $_.ProcessId -ne $currentPid -and
    $_.CommandLine -and
    (
      $_.CommandLine -match $escapedDir -or
      (
        $_.Name -match '^(node|npm|cmd|powershell)(\.exe)?$' -and
        $_.CommandLine -match 'vite'
      )
    )
  }

  foreach ($proc in $targets) {
    Write-Host ("   Matando PID " + $proc.ProcessId + " :: " + $proc.Name)
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  }
}

Stop-ProjectProcesses -TargetDir $ProjectDir
Stop-ListenPortProcesses -Port $AppPort
Stop-ListenPortProcesses -Port $PreviewPort

for ($i = 0; $i -lt 10; $i++) {
  $stillBusy = Get-NetTCPConnection -State Listen -LocalPort $AppPort, $PreviewPort
  if (-not $stillBusy) {
    exit 0
  }
  Start-Sleep -Seconds 1
}

Write-Host "   Aviso: algunos puertos seguian ocupados, pero se intentara levantar una instancia nueva."
exit 0
