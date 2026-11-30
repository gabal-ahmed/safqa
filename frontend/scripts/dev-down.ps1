$ErrorActionPreference = 'Stop'

function Stop-PortOwner {
  param(
    [int]$Port,
    [string]$Label
  )

  $connections = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
  $processIds = @($connections | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 })

  if ($processIds.Count -eq 0) {
    Write-Host "$($Label): nothing listening on $Port."
    return
  }

  foreach ($id in $processIds) {
    $process = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($process) {
      Stop-Process -Id $id -Force
      Write-Host "$($Label): stopped PID $id ($($process.ProcessName)) on port $Port."
    } else {
      Write-Host "$($Label): port owner PID $id no longer exists."
    }
  }

  Start-Sleep -Seconds 2
  $remaining = @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
  if ($remaining.Count -gt 0) {
    Write-Warning "$($Label): port $Port still has a listener."
  } else {
    Write-Host "$($Label): port $Port is now free."
  }
}

Write-Host '=== Safqa dev-down ==='

Stop-PortOwner -Port 5173 -Label 'Frontend dev server'
Stop-PortOwner -Port 8081 -Label 'Backend'

$containers = @('safqa-postgres', 'safqa-redis')
$present = @($containers | Where-Object {
  $null = docker container inspect $_ 2>&1
  $LASTEXITCODE -eq 0
})
if ($present.Count -gt 0) {
  docker stop @present
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "docker stop returned exit code $LASTEXITCODE"
  } else {
    Write-Host "Stopped containers: $($present -join ', ')."
  }
} else {
  Write-Host 'Safqa containers were not present; nothing to stop.'
}

Write-Host 'Docker Desktop was left running.'
Write-Host '=== Safqa dev environment is down ==='
