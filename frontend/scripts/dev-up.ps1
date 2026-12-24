# -Demo uses a separate safqa_demo database and refills it with presentation data on every run.
param([switch]$Demo)

$ErrorActionPreference = 'Stop'
$database = if ($Demo) { 'safqa_demo' } elseif ($env:SAFQA_DB) { $env:SAFQA_DB } else { 'safqa_db' }

# Configure the JDK with SAFQA_JAVA_HOME or JAVA_HOME before running this script.
$javaHome = if ($env:SAFQA_JAVA_HOME) { $env:SAFQA_JAVA_HOME } elseif ($env:JAVA_HOME) { $env:JAVA_HOME } else { '' }
if (-not $javaHome -or -not (Test-Path -LiteralPath $javaHome)) {
  throw 'Set SAFQA_JAVA_HOME (or JAVA_HOME) to a JDK 17 installation before running dev-up.ps1.'
}

$scriptsRoot = $PSScriptRoot
$frontendRoot = Split-Path -Parent $scriptsRoot
$backendRoot = Split-Path -Parent $frontendRoot
$logsDir = Join-Path $frontendRoot '.logs'
$backendLog = Join-Path $logsDir 'backend.log'
$backendErrorLog = Join-Path $logsDir 'backend.err.log'
$frontendLog = Join-Path $logsDir 'frontend.log'
$frontendErrorLog = Join-Path $logsDir 'frontend.err.log'

$apiUrl = 'http://127.0.0.1:8081/api/v1/auctions/active?page=0&size=1'
$containerNames = @('safqa-postgres', 'safqa-redis')
$dockerTimeoutSeconds = 180
$apiTimeoutSeconds = 180
$frontendTimeoutSeconds = 90

New-Item -ItemType Directory -Force -Path $logsDir | Out-Null

function Test-DockerInfo {
  $null = docker info 2>&1
  return $LASTEXITCODE -eq 0
}

function Test-PortListening {
  param([int]$Port)
  return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Test-ContainerExists {
  param([string]$Name)
  $null = docker container inspect $Name 2>&1
  return $LASTEXITCODE -eq 0
}

function Wait-Url {
  param(
    [string]$Url,
    [int]$TimeoutSeconds,
    [string]$Label
  )

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    try {
      $response = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 5
      if ($response.StatusCode -eq 200) {
        Write-Host "  $Label answered 200."
        return $true
      }
    } catch {
      # Keep polling; the service is still starting.
    }
    Write-Host "  waiting for $Label ..."
    Start-Sleep -Seconds 3
  }
  return $false
}

Write-Host '=== Safqa dev-up ==='

# 1. Docker Desktop / docker CLI.
Write-Host 'Checking Docker ...'
if (-not (Test-DockerInfo)) {
  $desktop = Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue
  if (-not $desktop) {
    $candidates = @()
    if ($env:ProgramFiles) { $candidates += Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe' }
    if (${env:ProgramFiles(x86)}) { $candidates += Join-Path ${env:ProgramFiles(x86)} 'Docker\Docker\Docker Desktop.exe' }
    if ($env:LOCALAPPDATA) { $candidates += Join-Path $env:LOCALAPPDATA 'Docker\Docker\Docker Desktop.exe' }
    $desktopExe = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $desktopExe) {
      throw 'Docker Desktop is not running and its executable was not found. Start Docker Desktop manually, then rerun dev-up.ps1.'
    }
    Start-Process -FilePath $desktopExe
    Write-Host "Started Docker Desktop from $desktopExe"
  } else {
    Write-Host 'Docker Desktop process is running; waiting for docker info ...'
  }

  $deadline = (Get-Date).AddSeconds($dockerTimeoutSeconds)
  $dockerReady = $false
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 3
    if (Test-DockerInfo) {
      $dockerReady = $true
      break
    }
    Write-Host '  waiting for docker info ...'
  }
  if (-not $dockerReady) {
    throw "docker info did not succeed within $dockerTimeoutSeconds seconds. Check Docker Desktop and rerun dev-up.ps1."
  }
}
Write-Host 'Docker is available.'

# 2. Required containers.
$missing = @($containerNames | Where-Object { -not (Test-ContainerExists $_) })
if ($missing.Count -gt 0) {
  Write-Host "Missing container(s): $($missing -join ', ')"
  Write-Host 'Create them with these commands, then rerun dev-up.ps1:'
  Write-Host 'docker run -d --name safqa-postgres -e POSTGRES_PASSWORD=qwert12345 -e POSTGRES_DB=safqa_db -p 65432:5432 -v safqa-postgres-data:/var/lib/postgresql/data postgres:16-alpine'
  Write-Host 'docker run -d --name safqa-redis -p 6379:6379 -v safqa-redis-data:/data redis:7-alpine'
  throw 'Required Safqa containers do not exist. No other containers were touched.'
}

docker start @containerNames
if ($LASTEXITCODE -ne 0) {
  throw "docker start failed with exit code $LASTEXITCODE"
}
Write-Host 'Containers are available: safqa-postgres, safqa-redis.'

if ($Demo) {
  $deadline = (Get-Date).AddSeconds(60)
  do {
    docker exec safqa-postgres pg_isready -U postgres -q
    $databaseReady = $LASTEXITCODE -eq 0
    if (-not $databaseReady) { Start-Sleep -Seconds 1 }
  } until ($databaseReady -or (Get-Date) -gt $deadline)
  $exists = docker exec safqa-postgres psql -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$database'"
  if ($exists -ne '1') {
    docker exec safqa-postgres createdb -U postgres $database
    if ($LASTEXITCODE -ne 0) { throw "Could not create database $database." }
    Write-Host "Created database $database."
  }
}

# 3. Backend (session-only environment variables, separate hidden process).
if (Test-PortListening -Port 8081) {
  Write-Host 'Backend is already listening on 8081; skipping start.'
} else {
  $env:JAVA_HOME = $javaHome
  $env:PATH = "$javaHome\bin;$env:PATH"
  $env:SPRING_DATASOURCE_URL = "jdbc:postgresql://localhost:65432/$database"
  $env:SERVER_PORT = '8081'

  $mvnw = Join-Path $backendRoot 'mvnw.cmd'
  $cmdExe = Join-Path $env:SystemRoot 'System32\cmd.exe'
  $backendCommand = '"{0}" spring-boot:run > "{1}" 2> "{2}"' -f $mvnw, $backendLog, $backendErrorLog
  $backendLaunch = '"{0}" /d /c start "Safqa Backend" /min cmd /c "{1}"' -f $cmdExe, $backendCommand
  $backendProcess = Start-Process -FilePath $cmdExe -ArgumentList $backendLaunch -WorkingDirectory $backendRoot -WindowStyle Hidden -PassThru
  Write-Host "Started backend in a minimized background process (launcher PID $($backendProcess.Id))."
}

# 4. Wait for the API.
Write-Host 'Waiting for the backend API ...'
if (-not (Wait-Url -Url $apiUrl -TimeoutSeconds $apiTimeoutSeconds -Label 'backend API')) {
  throw "Backend API did not return 200 within $apiTimeoutSeconds seconds. Check $backendLog and $backendErrorLog."
}

# 5. Seed demo data.
Write-Host 'Seeding demo data ...'
if ($Demo) {
  node (Join-Path $frontendRoot 'scripts\seed-demo.mjs')
  $seeded = $LASTEXITCODE -eq 0
} else {
  & (Join-Path $frontendRoot 'scripts\seed.ps1') -Database $database
  $seeded = $?
}
if (-not $seeded) {
  throw 'Seed failed. See the seed output above and the backend log.'
}

# 6. Frontend dev server in its own window, bound to all interfaces.
if (Test-PortListening -Port 5173) {
  Write-Host 'Frontend dev server is already listening on 5173; skipping start.'
} else {
  $npmCmd = (Get-Command npm.cmd -ErrorAction Stop).Source
  $cmdExe = Join-Path $env:SystemRoot 'System32\cmd.exe'
  $frontendCommand = '"{0}" run dev -- --host > "{1}" 2> "{2}"' -f $npmCmd, $frontendLog, $frontendErrorLog
  $launchCommand = '"{0}" /d /c start "Safqa Frontend" /min cmd /c "{1}"' -f $cmdExe, $frontendCommand
  $launch = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
    CommandLine    = $launchCommand
    CurrentDirectory = $frontendRoot
  }
  if ($launch.ReturnValue -ne 0) {
    throw "Failed to launch the frontend dev server (WMI return code $($launch.ReturnValue))."
  }
  Write-Host "Started frontend dev server in its own window (launcher PID $($launch.ProcessId))."
}

Write-Host 'Checking both frontend hostnames ...'
$localhostOk = Wait-Url -Url 'http://localhost:5173/' -TimeoutSeconds $frontendTimeoutSeconds -Label 'http://localhost:5173'
$loopbackOk = Wait-Url -Url 'http://127.0.0.1:5173/' -TimeoutSeconds $frontendTimeoutSeconds -Label 'http://127.0.0.1:5173'
if (-not ($localhostOk -and $loopbackOk)) {
  throw 'One frontend hostname did not answer 200. Run dev-down.ps1 first so the server can restart with --host.'
}

Write-Host ''
Write-Host '=== Safqa dev environment is up ==='
Write-Host 'Frontend:  http://localhost:5173  and  http://127.0.0.1:5173'
Write-Host 'Backend:   http://127.0.0.1:8081/api/v1'
Write-Host "Database:  $database"
Write-Host 'Test accounts: bidder@safqa.test / Test1234, bidder2@safqa.test / Test1234'
Write-Host '               seller@safqa.test / Test1234, poor@safqa.test / Test1234 (poor: not in -Demo)'
Write-Host '               admin@safqa.test / Test1234 (seeded ADMIN role)'
Write-Host 'Seller UI:     http://localhost:5173/auctions/new and http://localhost:5173/my-auctions'
Write-Host 'Admin UI:      http://localhost:5173/admin'
Write-Host "Backend log:  $backendLog"
Write-Host "Backend err:  $backendErrorLog"
Write-Host "Frontend log: $frontendLog"
Write-Host "Frontend err: $frontendErrorLog"
