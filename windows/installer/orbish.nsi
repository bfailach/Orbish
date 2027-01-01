; Makes Orbish-Setup.exe, which installs Orbish for one person, without
; administrator rights. package.sh runs it with VERSION, SOURCE (the folder with
; Orbish.exe), FILES (a list it makes) and OUT.
;
; The learning data is never touched: it is in %APPDATA%\Orbish.

Unicode true
ManifestDPIAware true
ManifestSupportedOS Win10
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32

!include MUI2.nsh
!include LogicLib.nsh
!include WinVer.nsh
!include x64.nsh

Name "Orbish"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Orbish"
BrandingText "Orbish ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey ProductName "Orbish"
VIAddVersionKey FileDescription "Orbish Setup"
VIAddVersionKey FileVersion "${VERSION}"
VIAddVersionKey ProductVersion "${VERSION}"
VIAddVersionKey LegalCopyright "Free software under the AGPL-3.0"

!define ENTRY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Orbish"
!define SHORTCUT "$SMPROGRAMS\Orbish.lnk" ; Orbish itself keeps the same one up to date

; ---- What it shows ------------------------------------------------------------

!define MUI_ICON "..\icon.ico"
!define MUI_UNICON "..\icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "side.bmp"
!define MUI_WELCOMEPAGE_TITLE "Orbish ${VERSION}"
!define MUI_WELCOMEPAGE_TEXT "$(WELCOME)"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW nameButton
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Orbish.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; The languages of the app. Windows' own is used if it is among them, and English otherwise.
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Italian"
!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "SimpChinese"

LangString WELCOME ${LANG_ENGLISH} "A spoken tutor for Italian, French and Chinese.$\r$\n$\r$\nOrbish is installed for you alone and needs no administrator rights. If you already use it, your progress and downloads are kept."
LangString WELCOME ${LANG_ITALIAN} "Un tutor con cui parlare italiano, francese e cinese.$\r$\n$\r$\nOrbish viene installato solo per te e non richiede diritti di amministratore. Se lo usi già, i tuoi progressi e i download restano."
LangString WELCOME ${LANG_FRENCH} "Un tuteur avec qui parler italien, français et chinois.$\r$\n$\r$\nOrbish est installé pour vous seul, sans droits d'administrateur. Si vous l'utilisez déjà, vos progrès et vos téléchargements sont conservés."
LangString WELCOME ${LANG_SIMPCHINESE} "陪你说意大利语、法语和中文的口语老师。$\r$\n$\r$\nOrbish 只为你安装，不需要管理员权限。如果你已经在用，学习进度和下载内容都会保留。"

LangString TOO_OLD ${LANG_ENGLISH} "Orbish needs 64-bit Windows 10 or later."
LangString TOO_OLD ${LANG_ITALIAN} "Orbish richiede Windows 10 a 64 bit o successivo."
LangString TOO_OLD ${LANG_FRENCH} "Orbish nécessite Windows 10 64 bits ou une version ultérieure."
LangString TOO_OLD ${LANG_SIMPCHINESE} "Orbish 需要 64 位的 Windows 10 或更高版本。"

LangString OPEN ${LANG_ENGLISH} "Orbish is still open. Close its window, then press Retry."
LangString OPEN ${LANG_ITALIAN} "Orbish è ancora aperto. Chiudi la sua finestra, poi premi Riprova."
LangString OPEN ${LANG_FRENCH} "Orbish est encore ouvert. Fermez sa fenêtre, puis appuyez sur Réessayer."
LangString OPEN ${LANG_SIMPCHINESE} "Orbish 还开着。请关闭它的窗口，然后点击“重试”。"

LangString DOWNLOADS ${LANG_ENGLISH} "Delete the voices and the speech recognition that Orbish downloaded as well?$\r$\n$\r$\nYour progress is kept either way, in $APPDATA\Orbish. The language model belongs to Ollama and stays too."
LangString DOWNLOADS ${LANG_ITALIAN} "Eliminare anche le voci e il riconoscimento vocale scaricati da Orbish?$\r$\n$\r$\nI tuoi progressi restano comunque, in $APPDATA\Orbish. Anche il modello linguistico resta, perché appartiene a Ollama."
LangString DOWNLOADS ${LANG_FRENCH} "Supprimer aussi les voix et la reconnaissance vocale téléchargées par Orbish ?$\r$\n$\r$\nVos progrès sont conservés dans tous les cas, dans $APPDATA\Orbish. Le modèle de langue appartient à Ollama et reste aussi."
LangString DOWNLOADS ${LANG_SIMPCHINESE} "要同时删除 Orbish 下载的语音和语音识别吗？$\r$\n$\r$\n无论如何，学习进度都会保留在 $APPDATA\Orbish。语言模型属于 Ollama，也会保留。"

; The first page is the only one before the installation.
Function nameButton
  GetDlgItem $0 $HWNDPARENT 1
  SendMessage $0 ${WM_SETTEXT} 0 "STR:$(^InstallBtn)"
FunctionEnd

; ---- Before anything is changed -------------------------------------------------

; Waits until Orbish is closed. Its window can come from a folder elsewhere, such as
; an extracted zip. After its window closes, the program takes a moment to end, and
; its file is locked until then.
!macro waitUntilClosed un
Function ${un}waitUntilClosed
  StrCpy $1 0
  ${Do}
    FindWindow $0 "Chrome_WidgetWin_1" "Orbish"
    ${If} $0 = 0
      ${IfNot} ${FileExists} "$INSTDIR\Orbish.exe"
        Return
      ${EndIf}
      ClearErrors
      FileOpen $2 "$INSTDIR\Orbish.exe" a
      ${IfNot} ${Errors}
        FileClose $2
        Return
      ${EndIf}
      IntOp $1 $1 + 1
      Sleep 500
    ${EndIf}
    ${If} $0 <> 0
    ${OrIf} $1 > 20
      StrCpy $1 0
      ${If} ${Cmd} `MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(OPEN)" /SD IDCANCEL IDCANCEL`
        SetErrorLevel 1
        Abort
      ${EndIf}
    ${EndIf}
  ${Loop}
FunctionEnd
!macroend
!insertmacro waitUntilClosed ""
!insertmacro waitUntilClosed "un."

Function .onInit
  ${IfNot} ${RunningX64}
  ${OrIfNot} ${AtLeastWin10}
    MessageBox MB_OK|MB_ICONSTOP "$(TOO_OLD)" /SD IDOK
    SetErrorLevel 1
    Abort
  ${EndIf}
FunctionEnd

; ---- Installing -----------------------------------------------------------------

Section
  Call waitUntilClosed
  ; Nothing of an earlier version may stay among the new files.
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  SetOutPath "$INSTDIR"
  File /r "${SOURCE}\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "${SHORTCUT}" "$INSTDIR\Orbish.exe" "" "$INSTDIR\resources\app\icon.ico"

  WriteRegStr HKCU "${ENTRY}" DisplayName "Orbish"
  WriteRegStr HKCU "${ENTRY}" DisplayVersion "${VERSION}"
  WriteRegStr HKCU "${ENTRY}" DisplayIcon "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "${ENTRY}" Publisher "bfailach"
  WriteRegStr HKCU "${ENTRY}" URLInfoAbout "https://github.com/bfailach/Orbish"
  WriteRegStr HKCU "${ENTRY}" InstallLocation "$INSTDIR"
  WriteRegStr HKCU "${ENTRY}" UninstallString '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${ENTRY}" QuietUninstallString '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${ENTRY}" NoModify 1
  WriteRegDWORD HKCU "${ENTRY}" NoRepair 1
  SectionGetSize 0 $0
  WriteRegDWORD HKCU "${ENTRY}" EstimatedSize $0
SectionEnd

; ---- Removing -------------------------------------------------------------------

Section Uninstall
  Call un.waitUntilClosed
  ; Only what was installed, in case something else is in the folder.
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  !include "${FILES}"
  Delete "$INSTDIR\Uninstall.exe"
  SetOutPath "$TEMP"
  RMDir "$INSTDIR"
  Delete "${SHORTCUT}"
  DeleteRegKey HKCU "${ENTRY}"
  ${If} ${Cmd} `MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "$(DOWNLOADS)" /SD IDNO IDYES`
    RMDir /r "$LOCALAPPDATA\Orbish"
  ${EndIf}
SectionEnd
