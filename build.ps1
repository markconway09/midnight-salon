# Builds the web game, then the launcher with the game embedded in it.
$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\web"
try {
    if (-not (Test-Path node_modules)) { npm install; if ($LASTEXITCODE) { throw 'npm install failed' } }
    npm run build; if ($LASTEXITCODE) { throw 'The web build failed' }
} finally { Pop-Location }
Push-Location "$PSScriptRoot\launcher"
$flags = $env:CARGO_ENCODED_RUSTFLAGS
try {
    # Rust writes the paths of its libraries into the program. This keeps your user name out of them.
    $env:CARGO_ENCODED_RUSTFLAGS = "--remap-path-prefix=$env:USERPROFILE=~"
    cargo build --release; if ($LASTEXITCODE) { throw 'The launcher build failed' }
} finally { $env:CARGO_ENCODED_RUSTFLAGS = $flags; Pop-Location }
Copy-Item "$PSScriptRoot\launcher\target\release\midnight-salon.exe" "$PSScriptRoot\Midnight Salon.exe" -Force
Write-Host 'Done. Start "Midnight Salon.exe" to play.'
