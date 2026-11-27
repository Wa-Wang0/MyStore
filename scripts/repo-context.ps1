# Prints a compact project map. Cheaper than letting an AI scan the repo.
#   powershell -ExecutionPolicy Bypass -File scripts\repo-context.ps1
param([switch]$Files)

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$skip = '(?i)(node_modules|\.git|dist|__pycache__|\.venv|evidence|\.pytest_cache)'

Write-Output "# Repo map: $(Split-Path -Leaf $root)"
Write-Output ""
Write-Output "## Top level"
Get-ChildItem -Force |
  Where-Object { $_.Name -notmatch $skip } |
  ForEach-Object { if ($_.PSIsContainer) { "$($_.Name)/" } else { $_.Name } }

if ($Files) {
  Write-Output ""
  Write-Output "## Source files (lines)"
  Get-ChildItem -Path backend/store, frontend/src -Recurse -File -Include *.py,*.js,*.jsx,*.css |
    Where-Object { $_.FullName -notmatch $skip } |
    ForEach-Object {
      $lines = (Get-Content $_.FullName | Measure-Object -Line).Lines
      "{0,5}  {1}" -f $lines, $_.FullName.Substring($root.Length + 1)
    }
}

Write-Output ""
Write-Output "## Verify"
Write-Output "backend tests : backend\.venv\Scripts\python.exe manage.py test store"
Write-Output "frontend tests: cd frontend; npm test"
Write-Output "build         : cd frontend; npm run build"
