# 创建桌面快捷方式（可移植：自动定位 start.bat，无硬编码绝对路径）
# 用法：powershell -NoProfile -ExecutionPolicy Bypass -File scripts/create-shortcut.ps1
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir
$target = Join-Path $projectRoot 'start.bat'

if (-not (Test-Path $target)) {
    Write-Output ('ERROR: 未找到 ' + $target)
    exit 1
}

$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop '学习助手.lnk'

$ws = New-Object -ComObject WScript.Shell
$sc = $ws.CreateShortcut($shortcutPath)
$sc.TargetPath = $target
$sc.WorkingDirectory = $projectRoot
$sc.Description = '启动学习助手'
$sc.IconLocation = 'C:\Windows\System32\shell32.dll,137'
$sc.Save()

Write-Output ('CREATED: ' + $shortcutPath)
Write-Output ('TARGET: ' + $target)
Write-Output ('EXISTS: ' + (Test-Path $shortcutPath))
