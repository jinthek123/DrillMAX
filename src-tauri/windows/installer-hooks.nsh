; DrillMAX installer hooks (tauri.conf.json > bundle.windows.nsis.installerHooks)
;
; In-app "Update" runs the new installer over the old install at the same path.
; Windows caches icons per path, so shortcuts and the taskbar can keep showing the
; previous app icon. After installing, tell the shell to reload icons.

; Up to 1.4.11 the OCR models and song lists were installed in $INSTDIR\ocr-data. They now live in
; $INSTDIR\data (models) and inside the exe (song lists), so remove the old copies by name.
; RMDir without /r only removes empty folders: anything the user put there stays.

!macro NSIS_HOOK_POSTINSTALL
  Delete "$INSTDIR\ocr-data\hang2bot-data\ambiguous-titles.json"
  Delete "$INSTDIR\ocr-data\ocr-models\korean_pp-ocrv5_mobile_rec.onnx"
  Delete "$INSTDIR\ocr-data\ocr-models\pp-ocrv6_small_rec.onnx"
  Delete "$INSTDIR\ocr-data\ocr-models\ppocrv5_korean_dict.txt"
  Delete "$INSTDIR\ocr-data\ocr-models\ppocrv6_dict.txt"
  Delete "$INSTDIR\ocr-data\ocr-models\title_cls.onnx"
  Delete "$INSTDIR\ocr-data\ocr-models\title_cls_labels.json"
  Delete "$INSTDIR\ocr-data\songs\songs.json"
  Delete "$INSTDIR\ocr-data\songs\upcoming.json"
  RMDir "$INSTDIR\ocr-data\hang2bot-data"
  RMDir "$INSTDIR\ocr-data\ocr-models"
  RMDir "$INSTDIR\ocr-data\songs"
  RMDir "$INSTDIR\ocr-data"

  ; Notify Explorer that icons/associations changed (SHCNE_ASSOCCHANGED)
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; Refresh the Windows 10/11 icon cache without showing a window
  nsExec::Exec '"$SYSDIR\ie4uinit.exe" -show'
  Pop $0
!macroend
