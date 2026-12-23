@echo off
rem Starts Last Post in its own window and on the fast graphics chip.
rem Double-clicking play.html works too, but then the browser may pick the slow chip.
rem The three switches with "background" keep the game going for your friend while another window covers it.
setlocal
set "PAGE=%~dp0play.html"
if not exist "%PAGE%" (echo play.html is missing. It has to be in the same folder as this file. & pause & exit /b 1)
set "BROWSER="
for %%P in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe") do if not defined BROWSER if exist %%P set "BROWSER=%%~P"
if not defined BROWSER (start "" "%PAGE%" & exit /b 0)
rem The browser cannot read a folder with letters outside English here, so the path is written the way the web does.
set "URL="
for /f "usebackq delims=" %%U in (`powershell -NoProfile -Command "([uri]$env:PAGE).AbsoluteUri"`) do set "URL=%%U"
if not defined URL set "URL=file:///%PAGE:\=/%"
start "" "%BROWSER%" "--app=%URL%" --force_high_performance_gpu --start-maximized --autoplay-policy=no-user-gesture-required --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling --no-first-run --no-default-browser-check "--user-data-dir=%LocalAppData%\LastPost"
exit /b 0
