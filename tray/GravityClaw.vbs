' Gravity Claw Launcher — starts the tray app via a hidden batch file
' to bypass Windows Store Python sandboxing issues.

Set WshShell = CreateObject("WScript.Shell")
Set FSO = CreateObject("Scripting.FileSystemObject")

strAppData = WshShell.ExpandEnvironmentStrings("%LOCALAPPDATA%")
strTemp = WshShell.ExpandEnvironmentStrings("%TEMP%")
strInstallDir = strAppData & "\GravityClaw"
strScript = strInstallDir & "\gravityclaw_tray.pyw"
strBatFile = strTemp & "\gravityclaw_launch.bat"

' Build a batch file that launches Python with the tray script
Set batFile = FSO.CreateTextFile(strBatFile, True)
batFile.WriteLine "@echo off"
batFile.WriteLine "cd /d """ & strInstallDir & """"
batFile.WriteLine "python.exe """ & strScript & """"
batFile.Close

' Run hidden (0), don't wait (False)
WshShell.Run """" & strBatFile & """", 0, False
