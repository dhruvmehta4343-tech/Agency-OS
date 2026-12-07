param(
  [string]$Message = "Update TAThouse web app and agents"
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")

Write-Host "1/4 Verifying TypeScript & Next.js production build..." -ForegroundColor Cyan
Push-Location (Join-Path $RepoRoot "apps\web")
try {
  npx tsc --noEmit
  if ($LASTEXITCODE -ne 0) { throw "TypeScript check failed." }
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "Next.js build failed." }
}
finally {
  Pop-Location
}

Write-Host "2/4 Checking Python worker syntax..." -ForegroundColor Cyan
$VenvPython = Join-Path $RepoRoot ".venv\Scripts\python.exe"
$PythonCmd = if (Test-Path $VenvPython) { $VenvPython } else { "python" }
& $PythonCmd -m py_compile `
  (Join-Path $RepoRoot "packages\mcp-server\supabase_helpers.py") `
  (Join-Path $RepoRoot "packages\mcp-server\server.py") `
  (Join-Path $RepoRoot "agents\common.py") `
  (Join-Path $RepoRoot "agents\researcher\run.py") `
  (Join-Path $RepoRoot "agents\scriptwriter\run.py") `
  (Join-Path $RepoRoot "agents\analytics\run.py")
if ($LASTEXITCODE -ne 0) { throw "Python compile check failed." }

Write-Host "3/4 Staging and committing changes..." -ForegroundColor Cyan
Push-Location $RepoRoot
try {
  git add -A
  $status = git status --porcelain
  if (-not $status) {
    Write-Host "No uncommitted changes; pushing any local commits..." -ForegroundColor Yellow
  } else {
    git commit -m $Message
    if ($LASTEXITCODE -ne 0) { throw "git commit failed." }
  }

  Write-Host "4/4 Pushing to GitHub (origin/main) -> triggers Vercel auto-deploy..." -ForegroundColor Cyan
  git pull --rebase origin main
  if ($LASTEXITCODE -ne 0) { throw "git pull --rebase failed. Resolve conflicts and re-run." }
  git push origin main
  if ($LASTEXITCODE -ne 0) { throw "git push failed." }

  Write-Host "Done! Changes are live on GitHub and deploying to Vercel." -ForegroundColor Green
}
finally {
  Pop-Location
}
