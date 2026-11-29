; DrillMAX installer hooks (tauri.conf.json > bundle.windows.nsis.installerHooks)
;
; In-app "Update" runs the new installer over the old install at the same path.
; Windows caches icons per path, so shortcuts and the taskbar can keep showing the
; previous app icon. After installing, tell the shell to reload icons.

!macro NSIS_HOOK_POSTINSTALL
  ; Notify Explorer that icons/associations changed (SHCNE_ASSOCCHANGED)
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; Refresh the Windows 10/11 icon cache without showing a window
  nsExec::Exec '"$SYSDIR\ie4uinit.exe" -show'
  Pop $0
!macroend
