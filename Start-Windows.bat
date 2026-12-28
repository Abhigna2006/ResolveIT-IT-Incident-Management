@echo off
cd /d "%~dp0"
echo Open http://127.0.0.1:4220 once the server starts. Copy the sign-in key for the role you want from this window.
if exist resolveit.jar (
 java -jar resolveit.jar
) else (
 call mvn spring-boot:run
)
pause
