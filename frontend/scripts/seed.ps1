param(
  [string]$ApiBase = 'http://127.0.0.1:8081/api/v1',
  [string]$Container = 'safqa-postgres',
  [string]$Database = $(if ($env:SAFQA_DB) { $env:SAFQA_DB } else { 'safqa_db' }),
  [string]$DbUser = 'postgres'
)

$ErrorActionPreference = 'Stop'
$invariant = [Globalization.CultureInfo]::InvariantCulture

$sellerEmail = 'seller@safqa.test'
$bidderEmail = 'bidder@safqa.test'
$bidder2Email = 'bidder2@safqa.test'
$poorEmail = 'poor@safqa.test'
$adminEmail = 'admin@safqa.test'
$password = 'Test1234'
$targetBalance = [decimal]20000
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$sqlPath = Join-Path $scriptDir 'seed-data.sql'

function Get-Status($errorRecord) {
  $response = $errorRecord.Exception.Response
  if ($null -eq $response) { return 0 }
  return [int]$response.StatusCode
}

function Register-DemoUser {
  param([string]$Email, [string]$FullName, [string]$Phone)

  $body = @{
    fullName    = $FullName
    email       = $Email
    password    = $password
    phoneNumber = $Phone
    address     = 'Safqa demo address'
  } | ConvertTo-Json

  try {
    $result = Invoke-RestMethod -Method Post -Uri "$ApiBase/auth/register" -ContentType 'application/json' -Body $body
    Write-Host "Registered $Email (id=$($result.userId))"
  } catch {
    if ((Get-Status $_) -eq 409) {
      Write-Host "Already registered: $Email"
    } else {
      throw
    }
  }
}

function Get-ApiToken {
  param([string]$Email)

  $body = @{ email = $Email; password = $password } | ConvertTo-Json
  $result = Invoke-RestMethod -Method Post -Uri "$ApiBase/auth/login" -ContentType 'application/json' -Body $body
  return $result.token
}

function Ensure-WalletBalance {
  param([string]$Email, [decimal]$Target)

  $token = Get-ApiToken -Email $Email
  $headers = @{ Authorization = "Bearer $token" }
  $wallet = Invoke-RestMethod -Uri "$ApiBase/wallet" -Headers $headers -TimeoutSec 15
  $available = [Convert]::ToDecimal($wallet.availableBalance, $invariant)

  if ($available -ge $Target) {
    Write-Host ("Wallet already sufficient for {0}: {1} EGP" -f $Email, $available)
    return
  }

  $amount = $Target - $available
  $body = @{ amount = $amount } | ConvertTo-Json
  $updated = Invoke-RestMethod -Method Post -Uri "$ApiBase/wallet/topup" -Headers $headers -ContentType 'application/json' -Body $body
  Write-Host ("Topped up {0} by {1} EGP via API (available now: {2} EGP)" -f $Email, $amount, $updated.availableBalance)
}

Write-Host "Checking backend at $ApiBase ..."
$null = Invoke-RestMethod -Uri "$ApiBase/auctions/active?page=0&size=1" -TimeoutSec 15

Register-DemoUser -Email $sellerEmail -FullName 'Safqa Demo Seller' -Phone '0500000001'
Register-DemoUser -Email $bidderEmail -FullName 'Safqa Demo Bidder' -Phone '0500000002'
Register-DemoUser -Email $bidder2Email -FullName 'Safqa Demo Bidder Two' -Phone '0500000003'
Register-DemoUser -Email $poorEmail -FullName 'Safqa Demo Poor Bidder' -Phone '0500000004'
Register-DemoUser -Email $adminEmail -FullName 'Safqa Demo Admin' -Phone '0500000005'

Ensure-WalletBalance -Email $bidderEmail -Target $targetBalance
Ensure-WalletBalance -Email $bidder2Email -Target $targetBalance

# All values are wall-clock local time. The backend treats LocalDateTime as local time,
# while the Postgres container runs in UTC, so NOW() would shift the demo by the UTC offset.
$now = Get-Date
$fmt = 'yyyy-MM-dd HH:mm:ss'
$values = @{
  seller_email         = $sellerEmail
  bidder_email         = $bidderEmail
  admin_email          = $adminEmail
  t_start              = $now.AddHours(-1).ToString($fmt, $invariant)
  t_end_30m            = $now.AddMinutes(30).ToString($fmt, $invariant)
  t_end_3h             = $now.AddHours(3).ToString($fmt, $invariant)
  t_end_6h             = $now.AddHours(6).ToString($fmt, $invariant)
  t_end_1d             = $now.AddDays(1).ToString($fmt, $invariant)
  t_end_2d             = $now.AddDays(2).ToString($fmt, $invariant)
  t_end_bidtest_3d     = $now.AddDays(3).ToString($fmt, $invariant)
  t_end_bidtest_3m     = $now.AddMinutes(3).ToString($fmt, $invariant)
  t_scheduled_start    = $now.AddDays(1).ToString($fmt, $invariant)
  t_scheduled_end      = $now.AddDays(1).AddHours(6).ToString($fmt, $invariant)
  t_bid_1              = $now.AddMinutes(-3).ToString($fmt, $invariant)
  t_bid_2              = $now.AddMinutes(-2).ToString($fmt, $invariant)
  t_bid_3              = $now.AddMinutes(-1).ToString($fmt, $invariant)
}

$psqlArgs = @(
  'exec', '-i', $Container, 'psql',
  '-U', $DbUser, '-d', $Database,
  '-v', 'ON_ERROR_STOP=1'
)
foreach ($key in $values.Keys | Sort-Object) {
  $psqlArgs += @('-v', "$key=$($values[$key])")
}
$psqlArgs += @('-f', '-')

Write-Host "Applying seed SQL to container $Container ..."
Get-Content -Path $sqlPath -Raw | & docker @psqlArgs
if ($LASTEXITCODE -ne 0) {
  throw "psql failed with exit code $LASTEXITCODE"
}

$page = Invoke-RestMethod -Uri "$ApiBase/auctions/active?page=0&size=20" -TimeoutSec 15
Write-Host "`nActive auctions via API: $($page.totalElements)"
foreach ($auction in $page.content) {
  Write-Host ("  #{0}  {1}  current={2}  ends={3}" -f $auction.id, $auction.productTitle, $auction.currentPrice, $auction.endTime)
}

$testAuctions = @($page.content | Where-Object { $_.productTitle -like 'Safqa Bid Test - *' })
if ($testAuctions.Count -lt 3) {
  throw "Expected at least 3 bidding-test auctions, got $($testAuctions.Count)"
}
Write-Host "`nBidding-test auctions:"
foreach ($auction in $testAuctions) {
  Write-Host ("  #{0}  {1}  deposit={2}  current={3}  ends={4}" -f $auction.id, $auction.productTitle, $auction.depositAmount, $auction.currentPrice, $auction.endTime)
}
$poorToken = Get-ApiToken -Email $poorEmail
$poorWallet = Invoke-RestMethod -Uri "$ApiBase/wallet" -Headers @{ Authorization = "Bearer $poorToken" } -TimeoutSec 15
Write-Host ("`nPoor-user wallet for insufficient-balance test: {0} EGP available" -f $poorWallet.availableBalance)
$adminLogin = Invoke-RestMethod -Method Post -Uri "$ApiBase/auth/login" -ContentType 'application/json' -Body (@{ email = $adminEmail; password = $password } | ConvertTo-Json)
Write-Host "Admin account role: $($adminLogin.role)"
if ($adminLogin.role -ne 'ADMIN') {
  throw "Expected admin@safqa.test to have ADMIN role, got $($adminLogin.role)"
}
Write-Host "Note: auction #5 (iPhone) has DB-only bids without deposit holds; do not use it for bidding/settlement tests."
Write-Host "`nSeed complete."
