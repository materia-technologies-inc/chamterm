; What ChamTerm adds to electron-builder's installer for Windows: its directory on the user's PATH, for `chamterm`.
!include "WinMessages.nsh"

!macro chamtermPath ARGUMENTS
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\resources\path.ps1" "$INSTDIR" ${ARGUMENTS}'
  Pop $R0
  ; Explorer reads the PATH again, for the shells it starts from now on.
  SendMessage ${HWND_BROADCAST} ${WM_SETTINGCHANGE} 0 "STR:Environment" /TIMEOUT=2000
!macroend

!macro customInstall
  !insertmacro chamtermPath ""
!macroend

!macro customUnInstall
  ; An update uninstalls the old version first.
  ${ifNot} ${isUpdated}
    !insertmacro chamtermPath "-Remove"
  ${endIf}
!macroend
