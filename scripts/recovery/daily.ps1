# Windows Task Scheduler entry point for the private, pinned operator checkout.
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'NovelKioku'
$custody = Join-Path $root 'Custody'
function Read-NovelKiokuSecret([string]$name) {
    $path = Join-Path $root "$name.dpapi"
    $protected = ConvertTo-SecureString -String ([IO.File]::ReadAllText($path).Trim())
    try { return [Net.NetworkCredential]::new('', $protected).Password }
    finally { $protected.Dispose() }
}
try {
    $now = [DateTimeOffset]::UtcNow.ToOffset([TimeSpan]::FromHours(7))
    if ($now.Hour -lt 3) { exit 0 }
    $day = $now.ToString('yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture)
    if (Test-Path -LiteralPath (Join-Path $custody "daily-$day.ok")) { exit 0 }
    $rules = (Get-Acl -LiteralPath $custody).GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier])
    if ($rules.Count -ne 1 -or $rules[0].IdentityReference -ne [Security.Principal.WindowsIdentity]::GetCurrent().User -or
        (Get-Item -LiteralPath $custody).LinkType) { throw 'custody' }
    $destination = Read-NovelKiokuSecret 'daily-drive'
    if ((Get-PSDrive -Name G).Description -ne 'Google Drive' -or
        !(Test-Path -LiteralPath $destination -PathType Container) -or
        !(Get-Process -Name GoogleDriveFS -ErrorAction SilentlyContinue)) { throw 'drive' }
    Set-Location -LiteralPath (Join-Path $PSScriptRoot '..\..')
    $env:PATH = "$env:LOCALAPPDATA\Programs\Supabase;$env:SystemRoot\System32;$env:SystemRoot"
    $env:NODE_OPTIONS = ''
    $env:NODE_PATH = ''
    $env:AWS_EC2_METADATA_DISABLED = 'true'
    $config = @{
        ref = Read-NovelKiokuSecret 'daily-project'
        account = Read-NovelKiokuSecret 'account-v1'
        wrap = Read-NovelKiokuSecret 'NK_STORY_WRAP-v1'
        mac = Read-NovelKiokuSecret 'NK_STORY_MAC-v1'
        r2 = (Read-NovelKiokuSecret 'daily-r2') | ConvertFrom-Json
    }
    $result = $config | ConvertTo-Json -Depth 4 -Compress |
        & '.\node.exe' --conditions=react-server scripts/recovery/hosted-cli.ts daily $destination $custody 2>&1
    if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath (Join-Path $custody "daily-$day.ok"))) {
        $reason = 'runner'
        foreach ($line in $result) {
            if ("$line" -cmatch '^Recovery stopped at ([a-z -]{1,32})$') { $reason = $Matches[1] }
        }
        throw $reason
    }
} catch {
    $failure = 'configuration'
    if ($_.Exception.Message -cmatch '^[a-z -]{1,32}$') { $failure = $_.Exception.Message }
    Add-Content -LiteralPath (Join-Path $custody 'daily-errors.log') -Value "$([DateTimeOffset]::UtcNow.ToString('o')) $failure"
    exit 1
}
exit 0
