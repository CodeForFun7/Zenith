# Download and extract standalone CPython 3.12 for Windows into src-tauri/runtime/python
param(
    [string]$TargetDir = "$PSScriptRoot\..\src-tauri\runtime\python"
)

$ErrorActionPreference = "Stop"

$pythonExe = Join-Path $TargetDir "python.exe"
if (Test-Path $pythonExe) {
    Write-Host "Bundled Python runtime already exists at: $pythonExe"
    & $pythonExe --version
    exit 0
}

Write-Host "Target directory: $TargetDir"
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null

$archiveUrl = "https://github.com/astral-sh/python-build-standalone/releases/download/20241016/cpython-3.12.7+20241016-x86_64-pc-windows-msvc-shared-install_only.tar.gz"
$tempArchive = Join-Path $env:TEMP "cpython-3.12.7-windows.tar.gz"

Write-Host "Downloading CPython 3.12 standalone from $archiveUrl..."
curl.exe -L -o $tempArchive $archiveUrl
if ($LASTEXITCODE -ne 0) {
    throw "Failed to download CPython 3.12"
}

Write-Host "Extracting archive to temporary folder..."
$extractTemp = Join-Path $env:TEMP "cpython-3.12-extract-$([Guid]::NewGuid().ToString())"
New-Item -ItemType Directory -Force -Path $extractTemp | Out-Null

try {
    tar.exe -xzf $tempArchive -C $extractTemp
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to extract tar archive"
    }

    # The archive extracts into a 'python' folder
    $extractedPython = Join-Path $extractTemp "python"
    if (Test-Path $extractedPython) {
        Write-Host "Moving extracted files to $TargetDir..."
        Get-ChildItem -Path $extractedPython | ForEach-Object {
            Move-Item -Path $_.FullName -Destination $TargetDir -Force
        }
    } else {
        throw "Extracted directory did not contain a 'python' folder"
    }
} finally {
    Remove-Item -Recurse -Force -Path $extractTemp -ErrorAction SilentlyContinue
    Remove-Item -Force -Path $tempArchive -ErrorAction SilentlyContinue
}

if (Test-Path $pythonExe) {
    Write-Host "Successfully installed bundled Python 3.12 runtime!"
    & $pythonExe --version
} else {
    throw "python.exe not found at $pythonExe after extraction"
}
