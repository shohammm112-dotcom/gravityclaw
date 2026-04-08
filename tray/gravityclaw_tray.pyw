"""Gravity Claw Tray App — Windows system tray launcher for the AI orchestration dashboard.

Double-click → starts WSL backend + dashboard dev server → opens Edge app-mode window.
Sits in system tray with status monitoring and quick actions.
"""

import sys
import os
import subprocess
import traceback
import time
import threading
import webbrowser
from pathlib import Path

# ─── Logging ──────────────────────────────────────────────────────────────
_log_dir = os.path.join(os.environ.get("LOCALAPPDATA", os.path.expanduser("~")), "GravityClaw")
os.makedirs(_log_dir, exist_ok=True)
log_file_path = os.path.join(_log_dir, "tray_log.txt")
try:
    logf = open(log_file_path, "a", encoding="utf-8")
    sys.stdout = logf
    sys.stderr = logf
except Exception:
    pass

print("=" * 50, flush=True)
print("  Gravity Claw Tray App — Starting...", flush=True)
print(f"  Python: {sys.version}", flush=True)
print(f"  Time: {time.strftime('%Y-%m-%d %H:%M:%S')}", flush=True)
print("=" * 50, flush=True)

# ─── Dependencies ─────────────────────────────────────────────────────────
try:
    import requests
    import pystray
    from PIL import Image, ImageDraw
except ImportError as e:
    print(f"FAIL: {e}", flush=True)
    print("Run: pip install requests pystray Pillow", flush=True)
    sys.exit(1)

# ─── Config ───────────────────────────────────────────────────────────────
WSL_DISTRO = "Ubuntu-24.04"
WSL_PROJECT_PATH = "/home/ai/ai-lab/projects/gravityclaw"
BACKEND_PORT = 3000
DASHBOARD_PORT = 5173
BACKEND_URL = f"http://localhost:{BACKEND_PORT}"
DASHBOARD_URL = f"http://localhost:{DASHBOARD_PORT}"
HEALTH_ENDPOINT = f"{BACKEND_URL}/api/health"

# Single-instance mutex name
_MUTEX_NAME = "GravityClaw_Tray_SingleInstance"

# ─── State ────────────────────────────────────────────────────────────────
tray_icon = None
backend_healthy = False
dashboard_healthy = False

def log(msg):
    ts = time.strftime("%H:%M:%S")
    print(f"[{ts}] {msg}", flush=True)


# ─── Icon ─────────────────────────────────────────────────────────────────

def create_icon_image(color="#6366f1"):
    """Load icon from file, or create a colored circle fallback."""
    icon_path = Path(__file__).resolve().parent / "gravityclaw-icon.png"
    if icon_path.exists():
        try:
            return Image.open(icon_path).convert("RGBA").resize((64, 64))
        except Exception:
            pass
    # Fallback: indigo circle with "G"
    size = 64
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([2, 2, size - 2, size - 2], radius=12, fill=color)
    # Draw a simple "G" in the center
    draw.text((size // 2 - 6, size // 2 - 10), "G", fill="white")
    return img


def create_status_icon(healthy):
    """Green icon = healthy, red = down."""
    return create_icon_image("#10b981" if healthy else "#ef4444")


# ─── Backend Management ──────────────────────────────────────────────────

def is_backend_running():
    try:
        resp = requests.get(HEALTH_ENDPOINT, timeout=2)
        return resp.status_code == 200
    except Exception:
        return False


def is_dashboard_running():
    try:
        resp = requests.get(DASHBOARD_URL, timeout=2)
        return resp.status_code == 200
    except Exception:
        return False


def start_backend():
    """Start the Gravity Claw backend (tsx watch) inside WSL."""
    if is_backend_running():
        log("✅ Backend already running on :3000")
        return True

    log("🚀 Starting backend in WSL...")
    try:
        cmd = (
            f"cd {WSL_PROJECT_PATH} && "
            f"nohup npx tsx watch src/index.ts > /tmp/gravityclaw_backend.log 2>&1 &"
        )
        subprocess.Popen(
            ["wsl", "-d", WSL_DISTRO, "bash", "-l", "-c", cmd],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            stdin=subprocess.DEVNULL,
            creationflags=subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP,
        )

        # Poll until up (max 20s)
        for i in range(40):
            time.sleep(0.5)
            if is_backend_running():
                log("✅ Backend is up!")
                return True
            if i % 10 == 9:
                log(f"  ⏳ Still waiting... ({(i + 1) * 0.5:.0f}s)")

        log("⚠ Backend did not respond in 20s — check WSL")
        return False
    except Exception as exc:
        log(f"✗ Failed to start backend: {exc}")
        return False


def start_dashboard():
    """Start the Vite dashboard dev server inside WSL."""
    if is_dashboard_running():
        log("✅ Dashboard already running on :5173")
        return True

    log("🚀 Starting dashboard dev server in WSL...")
    try:
        cmd = (
            f"cd {WSL_PROJECT_PATH}/dashboard && "
            f"nohup npm run dev -- --host 0.0.0.0 > /tmp/gravityclaw_dashboard.log 2>&1 &"
        )
        subprocess.Popen(
            ["wsl", "-d", WSL_DISTRO, "bash", "-l", "-c", cmd],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            stdin=subprocess.DEVNULL,
            creationflags=subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP,
        )

        for i in range(30):
            time.sleep(0.5)
            if is_dashboard_running():
                log("✅ Dashboard is up!")
                return True
            if i % 10 == 9:
                log(f"  ⏳ Still waiting... ({(i + 1) * 0.5:.0f}s)")

        log("⚠ Dashboard did not respond in 15s — check WSL")
        return False
    except Exception as exc:
        log(f"✗ Failed to start dashboard: {exc}")
        return False


def start_all_services():
    """Start backend + dashboard, then open the browser."""
    global backend_healthy, dashboard_healthy

    backend_healthy = start_backend()
    dashboard_healthy = start_dashboard()

    if tray_icon:
        tray_icon.icon = create_status_icon(backend_healthy and dashboard_healthy)


# ─── Dashboard Launch ────────────────────────────────────────────────────

def launch_dashboard(*args):
    """Open dashboard in Edge --app mode (native-feeling window)."""
    url = DASHBOARD_URL

    edge_paths = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    ]

    for path in edge_paths:
        if os.path.exists(path):
            try:
                subprocess.Popen(
                    [path, f"--app={url}"],
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    creationflags=subprocess.DETACHED_PROCESS | subprocess.CREATE_NEW_PROCESS_GROUP,
                )
                log("🌐 Launched dashboard in Edge App Mode")
                return
            except Exception as e:
                log(f"⚠ Edge launch failed: {e}")

    # Fallback to default browser
    log("Edge not found, using default browser")
    webbrowser.open(url)


# ─── Health Monitor ──────────────────────────────────────────────────────

def health_monitor():
    """Background thread that checks health every 30s and updates the icon."""
    global backend_healthy, dashboard_healthy

    while True:
        time.sleep(30)
        try:
            new_backend = is_backend_running()
            new_dashboard = is_dashboard_running()

            if new_backend != backend_healthy or new_dashboard != dashboard_healthy:
                backend_healthy = new_backend
                dashboard_healthy = new_dashboard
                if tray_icon:
                    tray_icon.icon = create_status_icon(backend_healthy and dashboard_healthy)
                    status = "healthy" if (backend_healthy and dashboard_healthy) else "degraded"
                    log(f"🔄 Status changed: {status} (backend={backend_healthy}, dashboard={dashboard_healthy})")
        except Exception:
            pass


# ─── Tray Menu Actions ───────────────────────────────────────────────────

def check_status(icon, item):
    b = is_backend_running()
    d = is_dashboard_running()
    parts = []
    parts.append(f"Backend :3000 — {'✅ UP' if b else '❌ DOWN'}")
    parts.append(f"Dashboard :5173 — {'✅ UP' if d else '❌ DOWN'}")
    msg = "\n".join(parts)
    log(f"Status check: {msg}")
    try:
        icon.notify(msg, "Gravity Claw Status")
    except Exception:
        pass


def restart_backend(icon, item):
    log("🔄 Restarting backend...")
    try:
        icon.notify("Restarting backend...", "Gravity Claw")
    except Exception:
        pass
    # Kill existing
    try:
        subprocess.run(
            ["wsl", "-d", WSL_DISTRO, "bash", "-l", "-c",
             f"pkill -f 'tsx.*src/index.ts' 2>/dev/null; sleep 1"],
            timeout=5, capture_output=True
        )
    except Exception:
        pass
    # Start fresh
    threading.Thread(target=lambda: (start_backend(), update_icon_status()), daemon=True).start()


def restart_dashboard(icon, item):
    log("🔄 Restarting dashboard...")
    try:
        icon.notify("Restarting dashboard...", "Gravity Claw")
    except Exception:
        pass
    try:
        subprocess.run(
            ["wsl", "-d", WSL_DISTRO, "bash", "-l", "-c",
             f"pkill -f 'vite.*dashboard' 2>/dev/null; sleep 1"],
            timeout=5, capture_output=True
        )
    except Exception:
        pass
    threading.Thread(target=lambda: (start_dashboard(), update_icon_status()), daemon=True).start()


def open_logs(icon, item):
    """Open the tray log file."""
    try:
        os.startfile(log_file_path)
    except Exception:
        pass


def open_wsl_logs(icon, item):
    """Open the WSL backend log."""
    try:
        subprocess.Popen(
            ["wsl", "-d", WSL_DISTRO, "bash", "-l", "-c",
             "tail -50 /tmp/gravityclaw_backend.log"],
            creationflags=subprocess.CREATE_NEW_CONSOLE,
        )
    except Exception:
        pass


def update_icon_status():
    global backend_healthy, dashboard_healthy
    backend_healthy = is_backend_running()
    dashboard_healthy = is_dashboard_running()
    if tray_icon:
        tray_icon.icon = create_status_icon(backend_healthy and dashboard_healthy)


def quit_app(icon, item):
    log("👋 Gravity Claw tray app stopped.")
    try:
        logf.flush()
    except Exception:
        pass
    icon.stop()
    sys.exit(0)


# ─── Main ─────────────────────────────────────────────────────────────────

def main():
    global tray_icon

    import ctypes

    # Single instance lock
    kernel32 = ctypes.windll.kernel32
    mutex = kernel32.CreateMutexW(None, False, _MUTEX_NAME)
    last_error = kernel32.GetLastError()

    if last_error == 183:  # ERROR_ALREADY_EXISTS
        print("Gravity Claw is already running. Opening dashboard.", flush=True)
        launch_dashboard()
        kernel32.CloseHandle(mutex)
        sys.exit(0)

    print("╔════════════════════════════════════════════════╗", flush=True)
    print("║  🦾 Gravity Claw — AI Orchestration Dashboard  ║", flush=True)
    print("║  System tray app for mission control           ║", flush=True)
    print("╚════════════════════════════════════════════════╝", flush=True)
    print(f"  Backend:   {BACKEND_URL}", flush=True)
    print(f"  Dashboard: {DASHBOARD_URL}", flush=True)
    print(flush=True)

    # Start services
    start_all_services()

    # Build tray menu
    menu = pystray.Menu(
        pystray.MenuItem("🦾 Gravity Claw", None, enabled=False),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Open Dashboard", launch_dashboard, default=True),
        pystray.MenuItem("Check Status", check_status),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Restart Backend", restart_backend),
        pystray.MenuItem("Restart Dashboard", restart_dashboard),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("View Tray Logs", open_logs),
        pystray.MenuItem("View Backend Logs", open_wsl_logs),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Exit", quit_app),
    )

    tray_icon = pystray.Icon(
        "gravityclaw",
        create_icon_image(),
        "Gravity Claw — AI Orchestration",
        menu,
    )

    # Health monitor thread
    monitor = threading.Thread(target=health_monitor, daemon=True)
    monitor.start()

    # Open dashboard on first launch
    launch_dashboard()

    # Run tray (blocks)
    tray_icon.run()


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"\n✗ Fatal error: {exc}", flush=True)
        traceback.print_exc()
        try:
            input("\nPress Enter to exit...")
        except Exception:
            pass
