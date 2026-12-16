param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[a-z0-9._-]{3,40}$')]
    [string]$Username
)
$ErrorActionPreference = 'Stop'
$secret = Read-Host 'Admin password (12-128 characters)' -AsSecureString
$confirmation = Read-Host 'Confirm admin password' -AsSecureString
$first = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
$second = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($confirmation)
try {
    $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($first)
    if ($password -cne [Runtime.InteropServices.Marshal]::PtrToStringBSTR($second)) {
        throw 'Passwords do not match.'
    }
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    ConvertTo-Json -InputObject $password -Compress | node (Join-Path $PSScriptRoot '..\src\admin-account.mjs') $Username
    if ($LASTEXITCODE -ne 0) { throw 'Admin account was not created.' }
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($first)
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($second)
    $secret.Dispose()
    $confirmation.Dispose()
    Remove-Variable password -ErrorAction SilentlyContinue
}
