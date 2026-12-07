Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
base = fso.GetParentFolderName(WScript.ScriptFullName)
exe = base & "\dist\RuZhCards\RuZhCards.exe"
If Not fso.FileExists(exe) Then
  MsgBox "RuZhCards.exe not found. Please run build.cmd first.", 16, "RuZhCards"
  WScript.Quit 1
End If

name = ChrW(20420) & ChrW(27721) & ChrW(35760) & ChrW(24518) & ChrW(21345)

Set lnk = shell.CreateShortcut(base & "\" & name & ".lnk")
lnk.TargetPath = exe
lnk.WorkingDirectory = base & "\dist\RuZhCards"
lnk.IconLocation = exe & ",0"
lnk.Description = "Russian-Chinese Cards"
lnk.Save()

Set desktop = fso.GetFolder(shell.SpecialFolders("Desktop"))
Set lnk2 = shell.CreateShortcut(desktop.Path & "\" & name & ".lnk")
lnk2.TargetPath = exe
lnk2.WorkingDirectory = base & "\dist\RuZhCards"
lnk2.IconLocation = exe & ",0"
lnk2.Description = "Russian-Chinese Cards"
lnk2.Save()

If fso.FileExists(base & "\RuZhCards.lnk") Then fso.DeleteFile base & "\RuZhCards.lnk"
If fso.FileExists(desktop.Path & "\RuZhCards.lnk") Then fso.DeleteFile desktop.Path & "\RuZhCards.lnk"

WScript.Echo "ok"
