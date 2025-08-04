@echo off
echo Cleaning Next.js build cache...

REM Kill any running Node processes
taskkill /F /IM node.exe 2>nul

REM Remove .next folder
if exist ".next" (
    echo Removing .next folder...
    rmdir /s /q ".next"
)

REM Remove node_modules/.cache if it exists
if exist "node_modules\.cache" (
    echo Removing node_modules cache...
    rmdir /s /q "node_modules\.cache"
)

echo.
echo Clean complete! Now run 'npm run dev' to start the development server.
echo.