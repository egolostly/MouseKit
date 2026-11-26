"""
MouseKit - polling rate, DPI, click and sensitivity tests for your mouse.

    pip install -r requirements.txt
    python mousekit.py

made by. EgoLost
"""

import ctypes
import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path

APP = "MouseKit"
VERSION = "1.1.0"

ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
UI = ROOT / "ui" / "index.html"
ICON = ROOT / "ui" / "icon.ico"
STORE = Path.home() / ".mousekit.json"
REPORTS = Path.home() / "Documents" / APP

BG = "#000000"


# -- storage -----------------------------------------------------------------

STORE_LOCK = threading.RLock()


def read_store():
    with STORE_LOCK:
        try:
            return json.loads(STORE.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}


def write_store(data):
    with STORE_LOCK:
        tmp = STORE.with_suffix(".tmp")
        try:
            tmp.write_text(json.dumps(data, indent=1), encoding="utf-8")
            os.replace(tmp, STORE)
        except OSError:
            pass


def copy_to_clipboard(text):
    if os.name == "nt":
        # clip.exe reads the console code page, UTF-16 keeps symbols like ° intact
        cmd, data, flags = ["clip"], text.encode("utf-16"), 0x08000000
    elif sys.platform == "darwin":
        cmd, data, flags = ["pbcopy"], text.encode(), 0
    else:
        cmd, data, flags = ["xclip", "-selection", "clipboard"], text.encode(), 0
    try:
        subprocess.run(cmd, input=data, check=True, creationflags=flags)
        return True
    except (OSError, subprocess.CalledProcessError):
        return False


class Api:
    """Everything the page can call through window.pywebview.api."""

    def load(self):
        data = read_store()
        data["version"] = VERSION
        return data

    def set_pref(self, key, value):
        with STORE_LOCK:
            data = read_store()
            if value is None:
                data.pop(key, None)
            else:
                data[key] = value
            write_store(data)
        return True

    def copy(self, text):
        return copy_to_clipboard(str(text))

    def save_report(self, text):
        try:
            REPORTS.mkdir(parents=True, exist_ok=True)
            path = REPORTS / time.strftime("MouseKit-report-%Y%m%d-%H%M.txt")
            path.write_text(str(text), encoding="utf-8")
        except OSError:
            return None
        if os.name == "nt":
            subprocess.Popen(["notepad.exe", str(path)], creationflags=0x08000000)
        return str(path)


# -- window ------------------------------------------------------------------

def main_hwnd():
    if os.name != "nt":
        return None
    from ctypes import wintypes
    user32 = ctypes.windll.user32
    pid, found = os.getpid(), []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def check(hwnd, _):
        owner = wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        if owner.value == pid and user32.IsWindowVisible(hwnd):
            buf = ctypes.create_unicode_buffer(64)
            user32.GetWindowTextW(hwnd, buf, 64)
            if buf.value == APP:
                found.append(hwnd)
                return False
        return True

    user32.EnumWindows(check, 0)
    return found[0] if found else None


def center_window(hwnd):
    """Put the window in the middle of the screen the cursor is on, and
    shrink it first if that screen is too small for the default size."""
    from ctypes import wintypes

    class MONITORINFO(ctypes.Structure):
        _fields_ = [("cbSize", wintypes.DWORD), ("rcMonitor", wintypes.RECT),
                    ("rcWork", wintypes.RECT), ("dwFlags", wintypes.DWORD)]

    user32 = ctypes.windll.user32
    user32.MonitorFromPoint.restype = ctypes.c_void_p
    user32.MonitorFromPoint.argtypes = [wintypes.POINT, wintypes.DWORD]
    user32.GetMonitorInfoW.argtypes = [ctypes.c_void_p, ctypes.POINTER(MONITORINFO)]

    cursor = wintypes.POINT()
    user32.GetCursorPos(ctypes.byref(cursor))
    info = MONITORINFO()
    info.cbSize = ctypes.sizeof(MONITORINFO)
    if not user32.GetMonitorInfoW(user32.MonitorFromPoint(cursor, 2), ctypes.byref(info)):
        return
    work = info.rcWork
    rect = wintypes.RECT()
    user32.GetWindowRect(hwnd, ctypes.byref(rect))

    area_w, area_h = work.right - work.left, work.bottom - work.top
    w = min(rect.right - rect.left, area_w - 40)
    h = min(rect.bottom - rect.top, area_h - 40)
    x = work.left + (area_w - w) // 2
    y = work.top + (area_h - h) // 2
    user32.SetWindowPos(hwnd, 0, x, y, w, h, 0x0004 | 0x0010 | 0x4000)  # NOZORDER | NOACTIVATE | ASYNC


def style_window():
    """Centre the window, dark title bar and icon. Windows only."""
    if os.name != "nt":
        return
    try:
        hwnd = main_hwnd()
        if not hwnd:
            return
        center_window(hwnd)
        user32, dwm = ctypes.windll.user32, ctypes.windll.dwmapi
        dark = ctypes.c_int(1)
        dwm.DwmSetWindowAttribute(hwnd, 20, ctypes.byref(dark), 4)
        black = ctypes.c_int(0)
        dwm.DwmSetWindowAttribute(hwnd, 35, ctypes.byref(black), 4)
        dwm.DwmSetWindowAttribute(hwnd, 34, ctypes.byref(black), 4)
        if ICON.exists():
            icon = user32.LoadImageW(None, str(ICON), 1, 0, 0, 0x10 | 0x40)
            if icon:
                user32.SendMessageW(hwnd, 0x80, 0, icon)
                user32.SendMessageW(hwnd, 0x80, 1, icon)
        user32.SetWindowPos(hwnd, 0, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0004 | 0x0020 | 0x4000)
    except (AttributeError, OSError):
        pass


def main():
    try:
        import webview
    except ImportError:
        sys.exit("pywebview is missing. Run:  pip install -r requirements.txt")

    width, height = 1180, 760
    x = y = None
    try:
        screen = webview.screens[0]
        width, height = min(width, screen.width - 40), min(height, screen.height - 80)
        x, y = screen.x + (screen.width - width) // 2, screen.y + (screen.height - height) // 2
    except Exception:
        pass  # let the OS place it, style_window() centres it on Windows anyway

    window = webview.create_window(
        APP,
        url=str(UI),
        js_api=Api(),
        width=width,
        height=height,
        x=x,
        y=y,
        min_size=(960, 620),
        background_color=BG,
    )
    window.events.shown += style_window
    webview.start()


if __name__ == "__main__":
    main()
