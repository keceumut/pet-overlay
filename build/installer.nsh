; Custom NSIS hooks for electron-builder.
; The Run-key value name must match the app's AppUserModelId ("com.petoverlay.app"),
; which is the name Electron's app.setLoginItemSettings() uses. That keeps the
; installer's choice and the tray's "Start with Windows" checkbox in sync.

!define PET_RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define PET_RUN_NAME "com.petoverlay.app"

!macro customInstall
  ; Only ask on a fresh install, never during a silent auto-update.
  ${ifNot} ${isUpdated}
    MessageBox MB_YESNO|MB_ICONQUESTION "Start Pet Overlay automatically when Windows starts?$\r$\n$\r$\nYou can change this later from the tray icon menu." /SD IDYES IDNO petSkipAutoStart
      WriteRegStr HKCU "${PET_RUN_KEY}" "${PET_RUN_NAME}" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
      Goto petAutoStartDone
    petSkipAutoStart:
      DeleteRegValue HKCU "${PET_RUN_KEY}" "${PET_RUN_NAME}"
    petAutoStartDone:
  ${endIf}
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "${PET_RUN_KEY}" "${PET_RUN_NAME}"
  ${endIf}
!macroend
