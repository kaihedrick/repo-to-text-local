@echo off
echo 🚀 Starting CodePack...

REM Check if Docker is running
docker info >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Docker is not running. Please start Docker and try again.
    pause
    exit /b 1
)

REM Check if docker-compose.yml exists
if not exist "docker-compose.yml" (
    echo ❌ docker-compose.yml not found. Please run this script from the codepack directory.
    pause
    exit /b 1
)

REM Check if workspace path is set to default
findstr /C:"/ABSOLUTE/PATH/TO/YOUR/PROJECT" docker-compose.yml >nul
if %errorlevel% equ 0 (
    echo ⚠️  Please update the workspace path in docker-compose.yml before running.
    echo    Change: /ABSOLUTE/PATH/TO/YOUR/PROJECT
    echo    To:     /path/to/your/actual/project
    pause
    exit /b 1
)

echo 📦 Building and starting containers...
docker compose up --build

echo ✅ CodePack is running!
echo 🌐 Open your browser to: http://localhost:5173
echo 🔧 API available at: http://localhost:3210
pause

