@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "runtime="
for %%N in (node.exe) do set "runtime=%%~$PATH:N"
if defined runtime call :validate
if defined runtime goto ready
if exist "%ProgramFiles%\nodejs\node.exe" set "runtime=%ProgramFiles%\nodejs\node.exe"
if defined runtime call :validate
if defined runtime goto ready
if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "runtime=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
if defined runtime call :validate
if not defined runtime goto missing
:ready
"%runtime%" --disable-warning=ExperimentalWarning tools\start-admin.mjs
if errorlevel 1 goto failed
popd
exit /b 0

:missing
echo Pro spravu ROCKFIELD je potreba Node.js 24.2 nebo novejsi z rady 24.
:failed
echo Podrobnosti jsou v docs\spusteni-spravy.md.
popd
pause
exit /b 1

:validate
"%runtime%" -e "const [m,n]=process.versions.node.split('.').map(Number);process.exit(m===24&&n>=2?0:1)"
if errorlevel 1 set "runtime="
exit /b 0
