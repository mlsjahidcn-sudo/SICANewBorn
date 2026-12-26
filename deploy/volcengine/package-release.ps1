# Creates a deployable source archive without local dependencies or secrets.
# Run from the project root or anywhere:
#   powershell -ExecutionPolicy Bypass -File .\deploy\volcengine\package-release.ps1

$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Resolve-Path (Join-Path $ScriptDir '..\..')
$OutputFile = Join-Path $ProjectRoot 'sica-volcengine-release.tar.gz'

if (Test-Path -LiteralPath $OutputFile) {
    Remove-Item -LiteralPath $OutputFile -Force
}

$excludes = @(
    '--exclude=./node_modules',
    '--exclude=./.next',
    '--exclude=./dist',
    '--exclude=./.git',
    '--exclude=./coverage',
    '--exclude=./.env',
    '--exclude=./.env.local',
    '--exclude=./.env.*.local',
    '--exclude=./.env.volcengine',
    '--exclude=./npm-debug.log*',
    '--exclude=./sica-volcengine-release.tar.gz'
)

Write-Host "Creating $OutputFile"
& tar -czf $OutputFile -C $ProjectRoot.Path @excludes .

if ($LASTEXITCODE -ne 0) {
    throw 'tar packaging failed.'
}

$sizeMb = [Math]::Round((Get-Item -LiteralPath $OutputFile).Length / 1MB, 2)
Write-Host "Release archive created: $OutputFile ($sizeMb MB)"
Write-Host 'Copy it to the server, extract into /opt/sica/app, then run deploy/volcengine/deploy.sh.'
