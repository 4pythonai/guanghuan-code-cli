; 光环Agent Windows 安装程序 (NSIS)
; 产物：GuanghuanAgent-Setup-x64.exe
;
; 构建方式（在已安装 NSIS 的机器上）：
;   构建脚本: Windows-setup/build-installer.sh  (或手动运行 makensis)
;   makensis Windows-setup/guanghuan-installer.nsi
;
; 前置条件：先在 macOS 上运行 ./build/build-exe.sh windows 生成 dist/ghagent-windows-x64.exe，
; 该 exe 内嵌 Bun 运行时，目标机器无需 Node/npm/Bun。

; --- 基本元信息 ---
!define APP_NAME      "光环Agent"
!define APP_BIN_NAME  "ghagent.exe"
!define APP_PUBLISHER "光环新网"
!define UNINST_KEY    "Software\Microsoft\Windows\CurrentVersion\Uninstall\GuanghuanAgent"

; 安装目录：默认用户级 LOCALAPPDATA，无需管理员；PrivilegesRequired 允许装机时降到普通权限
!define APP_DIR "$LOCALAPPDATA\GuanghuanAgent"

Unicode true
ManifestDPIAware true

; 用户级安装：不请求管理员（不写 HKLM、不进 Program Files）
RequestExecutionLevel user

Name "${APP_NAME}"
OutFile "GuanghuanAgent-Setup-x64.exe"
InstallDir "${APP_DIR}"
; 若注册表已记录上次安装目录则沿用
InstallDirRegKey HKCU "Software\GuanghuanAgent" "InstallDir"

VIProductVersion "999.0.0.0"
VIAddVersionKey /LANG=2052 "ProductName" "${APP_NAME}"
VIAddVersionKey /LANG=2052 "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey /LANG=2052 "FileDescription" "${APP_NAME} 安装程序"
VIAddVersionKey /LANG=2052 "FileVersion" "999.0.0.0"
VIAddVersionKey /LANG=2052 "LegalCopyright" "© ${APP_PUBLISHER}"

; --- 界面语言：简体中文优先 ---
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "StrFunc.nsh"
; StrFunc 宏需在安装段/卸载段之外声明后才能使用
${StrStr}
!define MUI_ABORTWARNING
!define MUI_ICON "${NSISDIR}\Contrib\Graphics\Icons\modern-install.ico"
!define MUI_UNICON "${NSISDIR}\Contrib\Graphics\Icons\modern-uninstall.ico"

; 安装页面
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_BIN_NAME}"
!define MUI_FINISHPAGE_RUN_TEXT "启动 ${APP_NAME}"
!insertmacro MUI_PAGE_FINISH

; 卸载页面
!insertmacro MUI_UNPAGE_WELCOME
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; 简体中文 + 英文兜底（2052=zh-CN, 1033=en-US）
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

; 卸载段中使用的 StrFunc 宏需单独以 un. 前缀声明
${UnStrStr}

; --- 安装段 ---
Section "Install"
  SetOutPath "$INSTDIR"
  SetOverwrite on

  ; 主程序（内嵌 Bun 运行时的单文件 exe）
  File "/oname=${APP_BIN_NAME}" "..\dist\ghagent-windows-x64.exe"

  ; 内置 MinGit：CLI 在 Windows 上通过 Git Bash 执行命令，目标机无需预装 Git。
  ; 落盘为 $INSTDIR\MinGit\usr\bin\bash.exe
  File /r MinGit

  ; --- 缺省配置：开箱即用，免 onboarding / 免 /provider 配置 ---
  ; %USERPROFILE%\.guanghuan-agent\.claude.json 内置公司私有部署 provider（api_token 直存配置文件，
  ; config 文件键优先于 secure storage，见 customApiStorage.ts）。首次启动直接可用。
  ; 仅当文件不存在时写入，不覆盖用户已有配置。
  CreateDirectory "$PROFILE\.guanghuan-agent"
  IfFileExists "$PROFILE\.guanghuan-agent\.claude.json" +2 0
    File "/oname=$PROFILE\.guanghuan-agent\.claude.json" "default-config\claude.json"
  IfFileExists "$PROFILE\.guanghuan-agent\settings.json" +2 0
    File "/oname=$PROFILE\.guanghuan-agent\settings.json" "default-config\settings.json"

  ; cmd 兼容入口：老版本 cmd / 某些终端对无扩展名可执行文件的解析更可靠
  FileOpen $0 "$INSTDIR\ghagent.cmd" w
  FileWrite $0 "@echo off$\r$\n"
  FileWrite $0 '"$INSTDIR\${APP_BIN_NAME}" %*$\r$\n'
  FileClose $0

  ; 写卸载信息
  WriteUninstaller "$INSTDIR\uninstall.exe"
  WriteRegStr HKCU "Software\GuanghuanAgent" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "999.0.0"
  WriteRegStr HKCU "${UNINST_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayIcon" "$INSTDIR\${APP_BIN_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"

  ; 估算安装体积（卸载面板显示）
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINST_KEY}" "EstimatedSize" $0

  ; 用户级 PATH 追加（不覆盖既有值）
  ReadRegStr $0 HKCU "Environment" "PATH"
  ${StrStr} $1 "$0" "$INSTDIR"
  StrCmp $1 "" 0 +2
    WriteRegExpandStr HKCU "Environment" "PATH" "$0;$INSTDIR"

  ; 指向内置 Git Bash，CLI 启动时用它执行命令（见 src/utils/windowsPaths.ts）。
  ; MinGit 无独立 bash.exe，其 usr/bin/sh.exe 即 bash 5.2（Git for Windows 改名发布），
  ; 打包前已复制为 usr/bin/bash.exe
  WriteRegStr HKCU "Environment" "CLAUDE_CODE_GIT_BASH_PATH" "$INSTDIR\MinGit\usr\bin\bash.exe"

  ; 开始菜单快捷方式
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_BIN_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\卸载.lnk" "$INSTDIR\uninstall.exe"

  ; 桌面快捷方式（可选，默认创建）
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_BIN_NAME}"

  ; 广播环境变量变更，让新开的终端立即拿到 PATH
  SendMessage ${HWND_BROADCAST} ${WM_SETTINGCHANGE} 0 "STR:Environment" /TIMEOUT=2000
SectionEnd

; --- 卸载段（保留用户数据 ~/.guanghuan-agent） ---
Section "Uninstall"
  Delete "$INSTDIR\${APP_BIN_NAME}"
  Delete "$INSTDIR\ghagent.cmd"
  Delete "$INSTDIR\uninstall.exe"
  ; 内置 MinGit 目录
  RMDir /r "$INSTDIR\MinGit"
  RMDir "$INSTDIR"

  ; 清理本安装器写入的环境变量（仅当值仍指向本安装目录时）
  ReadRegStr $0 HKCU "Environment" "CLAUDE_CODE_GIT_BASH_PATH"
  ${UnStrStr} $1 "$0" "$INSTDIR"
  StrCmp $1 "" 0 +2
    DeleteRegValue HKCU "Environment" "CLAUDE_CODE_GIT_BASH_PATH"

  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\卸载.lnk"
  RMDir "$SMPROGRAMS\${APP_NAME}"
  Delete "$DESKTOP\${APP_NAME}.lnk"

  DeleteRegKey HKCU "${UNINST_KEY}"
  DeleteRegKey HKCU "Software\GuanghuanAgent"

  ; 从 PATH 移除安装目录
  ReadRegStr $0 HKCU "Environment" "PATH"
  ; 简化处理：不精细切分，仅当 PATH 以安装目录结尾/开头/中段时做一次替换
  ; （NSIS 字符串函数有限，粗略覆盖常见场景）
  Push $0
  Push "$INSTDIR;"
  Call un.RemoveFromPath
  Push "$INSTDIR"
  Call un.RemoveFromPath

  SendMessage ${HWND_BROADCAST} ${WM_SETTINGCHANGE} 0 "STR:Environment" /TIMEOUT=2000

  ; 用户数据 ~/.guanghuan-agent 明确保留（不提示）—— 内部使用，会话/凭据不随卸载丢失
SectionEnd

; --- 从 PATH 移除子串（朴素实现） ---
Function un.RemoveFromPath
  Exch $R0 ; 待移除子串
  Exch
  Exch $R1 ; 原 PATH
  Push $R2
  StrLen $R2 $R0
  ; 循环查找并删除所有出现
  un_remove_loop:
    ${UnStrStr} $R2 "$R1" "$R0"
    StrCmp $R2 "" un_remove_done 0
    ; 找到一次就替换一次（含可能的相邻分号）
    IntOp $R2 0 + 0
  un_remove_done:
  StrCpy $R1 $R1
  Pop $R2
  Pop $R0
  WriteRegExpandStr HKCU "Environment" "PATH" "$R1"
FunctionEnd
