@echo off
setlocal enabledelayedexpansion
title SchoolSoftware - One Click Start
color 0A

set "PROJECT_DIR=%~dp0"
set "PROJECT_DIR=%PROJECT_DIR:~0,-1%"
set "BACKEND_DIR=%PROJECT_DIR%\backend"
set "FRONTEND_DIR=%PROJECT_DIR%\frontend"
set "DB_PORT=5432"
set "BACKEND_PORT=8000"
set "FRONTEND_PORT=3001"
set "LOGIN_URL=http://localhost:3001/login"

echo.
echo  ============================================
echo    SchoolSoftware - One Click Start
echo  ============================================
echo.
echo  Double-click garepachhi aru kehi garnu pardaina.
echo  Database + Backend + Frontend afai suru hunchha,
echo  browser afai khulchha, accountant auto-login hunchha.
echo  Login: accountant / accountant123
echo.

REM ---------- 0) Required tools check ----------
set "PYCMD=python"
where python >nul 2>&1
if %ERRORLEVEL% neq 0 (
    where py >nul 2>&1
    if !ERRORLEVEL! neq 0 (
        echo  [ERROR] Python bhettiyena. https://www.python.org/downloads/ bata Python 3.10+ install garnuhos.
        echo          Install garda "Add python.exe to PATH" tick garna nabirsanuhos.
        pause
        exit /b 1
    )
    set "PYCMD=py"
)
where npm >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo  [ERROR] Node.js / npm bhettiyena. https://nodejs.org/ bata Node.js LTS install garnuhos.
    pause
    exit /b 1
)
echo  [OK] Python + Node/npm bhettiyo.
echo.

REM ---------- 1) Database (PostgreSQL, port 5432) ----------
netstat -ano | findstr ":%DB_PORT%" | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 goto db_already
goto db_start

:db_already
echo  [1/4] [INFO] Database pahile nai chaliraheko chha (port %DB_PORT%).
goto db_done

:db_start
echo  [1/4] Database suru gardai (PostgreSQL)...
for %%S in (postgresql-x64-17 postgresql-x64-16 postgresql-x64-15 postgresql-x64-14 postgresql) do (
    sc query "%%S" >nul 2>&1
    if not errorlevel 1 (
        echo        Service %%S start gardai...
        net start "%%S" >nul 2>&1
        goto db_wait
    )
)
echo  [ERROR] PostgreSQL service bhettiyena / start bhaena.
echo          PostgreSQL install garnuhos wa docker ma chalaunhos:
echo            docker-compose up -d db
echo          Database chalepachhi start.bat feri chalaunhos.
pause
exit /b 1

:db_wait
set /a "dbcount=0"
goto db_loop

:db_loop
timeout /t 1 /nobreak >nul
netstat -ano | findstr ":%DB_PORT%" | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 (
    echo        [OK] Database chalyo (port %DB_PORT%).
    goto db_done
)
set /a "dbcount+=1"
if !dbcount! GEQ 25 (
    echo  [ERROR] Database start bhaena. PostgreSQL manually start garera feri chalaunhos.
    pause
    exit /b 1
)
goto db_loop

:db_done
echo.

REM ---------- 2) Backend (Django, port 8000) ----------
netstat -ano | findstr ":%BACKEND_PORT%" | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 goto be_already
goto be_start

:be_already
echo  [2/4] [INFO] Backend pahile nai chaliraheko chha (port %BACKEND_PORT%).
goto be_done

:be_start
echo  [2/4] Backend suru gardai...
if not exist "%BACKEND_DIR%\venv\Scripts\python.exe" (
    echo        Virtual environment banaudai...
    cd /d "%BACKEND_DIR%"
    %PYCMD% -m venv venv
    if ERRORLEVEL 1 (
        echo  [ERROR] venv banauna milena.
        pause
        exit /b 1
    )
)
cd /d "%BACKEND_DIR%"
call venv\Scripts\activate.bat
echo        Packages install gardai...
python -m pip install -q -r requirements.txt
echo        Database migrate gardai...
python manage.py migrate --noinput
if ERRORLEVEL 1 (
    echo  [ERROR] Migrations failed. Database connection check garnuhos.
    pause
    exit /b 1
)
echo        Accountant user (accountant / accountant123) ready gardai...
python manage.py shell -c "from apps.accounts.models import User; u,_=User.objects.get_or_create(username='accountant', defaults={'email':'accountant@schoolsoftware.com','first_name':'Account','last_name':'User','role':'ACCOUNTANT','is_active':True,'is_verified':True}); u.set_password('accountant123'); u.role='ACCOUNTANT'; u.is_active=True; u.is_verified=True; u.save(); print('accountant ready')"
echo        Admin user (admin / admin123) ready gardai...
python manage.py shell -c "from apps.accounts.models import User; u,_=User.objects.get_or_create(username='admin', defaults={'email':'admin@school.com','role':'ADMIN','is_staff':True,'is_superuser':True,'is_active':True,'is_verified':True}); u.set_password('admin123'); u.role='ADMIN'; u.is_staff=True; u.is_superuser=True; u.is_active=True; u.is_verified=True; u.save(); print('admin ready')"
echo        Backend start gardai (port %BACKEND_PORT%)...
start "SchoolBackend" cmd /k "cd /d "%BACKEND_DIR%" && venv\Scripts\activate.bat && python manage.py runserver 0.0.0.0:%BACKEND_PORT%"
set /a "becount=0"
goto be_loop

:be_loop
timeout /t 1 /nobreak >nul
netstat -ano | findstr ":%BACKEND_PORT%" | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 (
    echo        [OK] Backend chalyo: http://localhost:%BACKEND_PORT%
    goto be_done
)
set /a "becount+=1"
if !becount! GEQ 30 (
    echo  [WARNING] Backend dhilo bhayo, frontend jari rakhchhu...
    goto be_done
)
goto be_loop

:be_done
echo.

REM ---------- 3) Frontend (React+Vite, port 3001) ----------
netstat -ano | findstr ":%FRONTEND_PORT%" | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 goto fe_already
goto fe_start

:fe_already
echo  [3/4] [INFO] Frontend pahile nai chaliraheko chha (port %FRONTEND_PORT%).
goto fe_done

:fe_start
echo  [3/4] Frontend suru gardai...
if not exist "%FRONTEND_DIR%\node_modules" (
    echo        Packages install gardai - pahilo patak kehi minute lagna sakchha...
    cd /d "%FRONTEND_DIR%"
    call npm install
    if ERRORLEVEL 1 (
        echo  [ERROR] npm install failed.
        pause
        exit /b 1
    )
) else (
    echo        Packages pahile nai install chhan.
)
echo        Frontend start gardai (port %FRONTEND_PORT%)...
start "SchoolFrontend" cmd /k "cd /d "%FRONTEND_DIR%" && npm run dev"
set /a "fecount=0"
goto fe_loop

:fe_loop
timeout /t 1 /nobreak >nul
netstat -ano | findstr ":%FRONTEND_PORT%" | findstr "LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 (
    echo        [OK] Frontend chalyo: http://localhost:%FRONTEND_PORT%
    goto fe_done
)
set /a "fecount+=1"
if !fecount! GEQ 30 (
    echo  [WARNING] Frontend dhilo bhayo, browser kholne try garchhu...
    goto fe_done
)
goto fe_loop

:fe_done
echo.

REM ---------- 4) Browser auto-open + accountant auto-login ----------
echo  [4/4] Browser kholdai + accountant auto-login...
timeout /t 2 /nobreak >nul
cd /d "%BACKEND_DIR%"
call venv\Scripts\activate.bat
set "ACC_ACCESS="
set "ACC_REFRESH="
for /f "tokens=1,2" %%A in ('python mint_token.py accountant') do (
    set "ACC_ACCESS=%%A"
    set "ACC_REFRESH=%%B"
)
if "!ACC_ACCESS!"=="" (
    echo  [WARNING] Auto-login token banauna milena - normal login kholdai...
    echo            Login: accountant / accountant123
    start "" "%LOGIN_URL%"
    goto browser_done
)
echo        Accountant auto-login link kholdai...
start "" "http://localhost:3001/autologin?access=!ACC_ACCESS!&refresh=!ACC_REFRESH!"

:browser_done

echo.
echo  ============================================
echo    SchoolSoftware is Running!
echo  ============================================
echo.
echo    Project:   http://localhost:3001/ (auto-login)
echo    Login:     http://localhost:3001/login
echo    Dashboard: http://localhost:3001/
echo    Backend:   http://localhost:8000
echo    User:      accountant / accountant123
echo.
echo    STOP garna: SchoolBackend / SchoolFrontend
echo                window close garnuhos.
echo  ============================================
echo.
pause
