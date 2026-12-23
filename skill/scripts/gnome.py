#!/usr/bin/env python3
"""24h Dynamic Wallpaper · Ubuntu / GNOME 本地时间壁纸"""
import argparse
from contextlib import contextmanager, nullcontext
import datetime
import fcntl
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET
from zipfile import ZipFile, BadZipFile

APP = Path.home() / ".local/share/24h-dynamic-wallpaper"
SCRIPT = APP / "wallpaper.py"
STATE = APP / ".installation.json"
CONFIG = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
START = CONFIG / "autostart/24h-dynamic-wallpaper.desktop"
SOURCE = Path(os.path.abspath(__file__))
SCHEMA = "org.gnome.desktop.background"
URIS = ("picture-uri", "picture-uri-dark")
MODE = "picture-options"
XML = "wallpaper-24h.xml"
CMD = "/usr/bin/python3 -I ~/.local/share/24h-dynamic-wallpaper/wallpaper.py"
FAILURES = (ValueError, OSError, KeyError, BadZipFile, subprocess.SubprocessError)


def tr(zh, en):
    lang = os.getenv("LC_ALL") or os.getenv("LC_MESSAGES") or os.getenv("LANG", "")
    return zh if lang.lower().startswith("zh") else en


def encode(data):
    return json.dumps(data, sort_keys=True).encode()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def names(count):
    if not 2 <= count <= 96 or 1440 % count:
        raise ValueError(tr("需要 2–96 张等间隔整分钟壁纸。", "Expected 2–96 frames dividing 1440 minutes."))
    return [f"frames/{t//60:02}{t%60:02}.jpg" for t in range(0, 1440, 1440 // count)]


def folder(state):
    # Distinct URIs force GNOME to reload a replacement set even within the same time slot.
    return APP / digest(encode(state["files"]))[:24]


def regular(path):
    if path.is_symlink() or (path.exists() and not path.is_file()):
        raise ValueError(tr("请检查路径 ", "Check path ") + str(path))
    return path.exists()


def write(path, data):
    regular(path)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as buf:
        tmp = Path(buf.name)
        try:
            buf.write(data)
            buf.close()
            tmp.replace(path)
        finally:
            tmp.unlink(missing_ok=True)


def read_state():
    if not regular(STATE):
        raise ValueError(tr("无法确认安装目录归属，未改动 ", "Unrecognized installation, leaving untouched ") + str(APP))
    state = json.loads(STATE.read_bytes())
    if not isinstance(state, dict) or set(state) != {"files", "xml", "enabled", "backup"}:
        raise ValueError(str(STATE))
    files = state["files"]
    if (not isinstance(files, dict) or set(files) != {SCRIPT.name, *names(len(files)-1)}
            or not isinstance(state["enabled"], bool)):
        raise ValueError(str(STATE))
    saved = state["backup"]
    if saved is not None and (not isinstance(saved, dict) or
            not {URIS[0], MODE} <= saved.keys() <= {*URIS, MODE}
            or any(not isinstance(v, str) or v[:1] not in ("'", '"') for v in saved.values())):
        raise ValueError(tr("无效的设置备份 ", "Invalid settings backup in ") + str(STATE))
    base = folder(state)
    if base.is_symlink() or (base / "frames").is_symlink():
        raise ValueError(str(base))
    return state


@contextmanager
def transaction():
    fd = os.open(APP, os.O_DIRECTORY | os.O_RDONLY | os.O_NOFOLLOW)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        if not os.path.samestat(os.fstat(fd), APP.stat()):
            raise ValueError(tr("请重试。", "Installation changed. Please retry."))
        yield
    finally:
        os.close(fd)


def schedule(base, frames):
    # Optional static XML for other readers. The login process selects JPEGs by local time.
    root = ET.Element("background")
    start = ET.SubElement(root, "starttime")
    for k, v in zip(("year", "month", "day", "hour", "minute", "second"),
                    datetime.date.today().timetuple()[:6]):
        ET.SubElement(start, k).text = str(v)
    for name in frames:
        item = ET.SubElement(root, "static")
        ET.SubElement(item, "duration").text = str(86400 // len(frames))
        ET.SubElement(item, "file").text = str(base / name)
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)


def stage(tmp):
    src = SOURCE.parent
    with (ZipFile(src) if src.is_file() else nullcontext()) as archive:
        if archive:
            entries = archive.namelist()
            found = sorted(n for n in entries if n.startswith("frames/") and n.lower().endswith(".jpg"))
            if entries.count("__main__.py") != 1:
                raise ValueError("__main__.py")
        else:
            found = sorted("frames/" + p.name for p in (src / "frames").iterdir() if p.suffix.lower() == ".jpg")

        def read(name):
            if archive:
                return archive.read(name)
            regular(src / name)
            return (src / name).read_bytes()

        n = len(found)
        if found != names(n):
            raise ValueError(tr("壁纸必须从 0000.jpg 起等间隔命名。", "Expected equally spaced frames from 0000.jpg."))
        if ("manifest.json" in entries if archive else (src / "manifest.json").exists()):
            info = json.loads(read("manifest.json"))
            if not isinstance(info, dict) or info.get("count") != n or info.get("minutesPerFrame") != 1440 // n:
                raise ValueError(tr("时间表与图片不一致。", "Frame count or interval disagrees with manifest.json."))
        script = read(SOURCE.name)
        hashes = {SCRIPT.name: digest(script)}
        (tmp / "frames").mkdir()
        for name in found:
            data = read(name)
            if not data.startswith(b"\xff\xd8\xff") or not data.endswith(b"\xff\xd9"):
                raise ValueError(tr("JPEG 不完整 ", "Incomplete JPEG ") + name)
            hashes[name] = digest(data)
            (tmp / name).write_bytes(data)
    state = {"files": hashes, "enabled": False, "backup": None}
    xml = schedule(folder(state), found)
    (tmp / XML).write_bytes(xml)
    state["xml"] = digest(xml)
    return state, script


def remove_set(state):
    base = folder(state)
    for name, expected in {**state["files"], XML: state["xml"]}.items():
        path = base / name
        if name != SCRIPT.name and not path.is_symlink() and path.is_file() and digest(path.read_bytes()) == expected:
            path.unlink()
    for path in (base / "frames", base):
        if path.is_dir() and not any(path.iterdir()):
            path.rmdir()
    if base.exists():
        print(tr("已保留改动或新增的文件 ", "Kept modified or additional files in ") + str(base))


def gs(action, *args):
    p = subprocess.run(["gsettings", action, SCHEMA, *args], capture_output=True,
                       text=True, timeout=8, env={**os.environ, "LC_ALL": "C.UTF-8"})
    if p.returncode:
        raise ValueError(p.stderr.strip() or tr("无法访问 GNOME 背景设置。", "GNOME settings unavailable."))
    return p.stdout.strip()


def current():
    keys = gs("list-keys").splitlines()
    if URIS[0] not in keys or MODE not in keys:
        raise ValueError(tr("未找到 GNOME 背景设置。", "GNOME background settings unavailable."))
    return {k: gs("get", k) for k in (*URIS, MODE) if k in keys}


def apply(before, after):
    changes = [k for k in after if k in before and before[k] != after[k]]
    for key in changes:
        if gs("writable", key) != "true":
            raise ValueError(tr("无法写入 ", "Cannot write ") + key)
    changed = []
    try:
        for key in changes:
            gs("set", key, after[key])
            changed.append(key)
            if gs("get", key) != after[key]:
                raise ValueError(tr("GNOME 未保存 ", "GNOME did not save ") + key)
    except Exception:
        for key in reversed(changed):
            gs("set", key, before[key])
        raise


def paths(state):
    base = folder(state)
    return [base / name for name in names(len(state["files"]) - 1)]


def slot(now, step):
    local = time.localtime(now)
    minute = local.tm_hour * 60 + local.tm_min
    remaining = (step - minute % step) * 60 - local.tm_sec - (now % 1)
    return minute // step, max(.01, min(5., remaining))


def uri(path):
    return "'" + path.as_uri() + "'"


def frame(path, before):
    if not regular(path):
        raise ValueError(str(path))
    return {k: "'zoom'" if k == MODE else uri(path) for k in before}


def desktop():
    path = str(SCRIPT)
    if any(ord(c) < 32 for c in path):
        raise ValueError(tr("主目录路径含控制字符。", "Control character in home path."))
    quoted = "".join(("\\" + c) if c in '\\"$`' else c for c in path)
    quoted = quoted.replace("%", "%%").replace("\\", "\\\\")
    return ("[Desktop Entry]\nType=Application\nName=24h Dynamic Wallpaper\n"
            "Name[zh_CN]=24 小时动态壁纸\nOnlyShowIn=GNOME;\n"
            f'Exec=/usr/bin/python3 -I "{quoted}" --watch\nTerminal=false\n').encode()


def pause(state):
    state["enabled"] = False
    write(STATE, encode(state))
    if not START.is_symlink() and START.is_file() and START.read_bytes() == desktop():
        START.unlink()


def enable(state):
    START.parent.mkdir(parents=True, exist_ok=True)
    exists = regular(START)
    if exists and START.read_bytes() != desktop():
        raise ValueError(tr("已保留现有自启动文件 ", "Autostart file already in use ") + str(START))
    before = current()
    frames = paths(state)
    step = 1440 // len(frames)
    i, _ = slot(time.time(), step)
    after = frame(frames[i], before)
    state.update(backup=state["backup"] or before, enabled=True)
    try:
        write(STATE, encode(state))
        if not exists:
            write(START, desktop())
        apply(before, after)
        subprocess.Popen(["/usr/bin/python3", "-I", str(SCRIPT), "--watch"], cwd=APP,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL, start_new_session=True)
    except Exception:
        if not exists:
            START.unlink(missing_ok=True)
        apply(current(), before)
        raise
    stamp = f"{i*step//60:02}:{i*step%60:02}"
    print(tr(f"已启用。当前画面 {stamp}，每 {step} 分钟切换。可关闭终端。",
             f"Enabled. Current frame {stamp}, switching every {step} min. You can close the terminal."))
    print(CMD + " --pause")
    print(CMD + " --uninstall")


def install(old, mode):
    prepare = mode == "prepare"
    if old and regular(SCRIPT) and digest(SCRIPT.read_bytes()) != old["files"][SCRIPT.name]:
        raise ValueError(tr("已保留改动过的脚本 ", "Kept modified script ") + str(SCRIPT))
    with tempfile.TemporaryDirectory(dir=APP) as tmp:
        stage_dir = Path(tmp) / "set"
        stage_dir.mkdir()
        if SOURCE == SCRIPT or mode == "resume":
            state, script = old, SCRIPT.read_bytes()
        else:
            state, script = stage(stage_dir)
        base = folder(state)
        same = old and base == folder(old)
        if same:
            state = old.copy()
            for path in paths(state):
                if not regular(path) or digest(path.read_bytes()) != state["files"]["frames/" + path.name]:
                    raise ValueError(tr("图片已变更或缺失 ", "Missing or changed image ") + str(path))
            if not regular(base / XML):
                raise ValueError(str(base / XML))
        else:
            if old and prepare and old["backup"]:
                raise ValueError(tr("请先 --restore，或直接安装新包。", "Run --restore first or use --apply to replace the set."))
            if base.exists() or base.is_symlink():
                raise ValueError(tr("请检查已有文件 ", "Existing path ") + str(base))
            state["backup"] = old and old["backup"]
            stage_dir.rename(base)
        # Keep the old state inode valid until launch succeeds. Watchers lock that inode.
        previous = {}
        try:
            for file in (STATE, SCRIPT):
                if regular(file):
                    previous[file] = Path(tmp) / file.name
                    os.link(file, previous[file])
            if not same or not SCRIPT.exists():
                write(SCRIPT, script)
            if prepare:
                if not same:
                    write(STATE, encode(state))
                print(tr("已准备本地时间表，未更改桌面 ", "Prepared without changing the desktop ") + str(base / XML))
            else:
                enable(state)
        except Exception:
            for file in (STATE, SCRIPT):
                if file in previous:
                    previous[file].replace(file)
                elif not old:
                    file.unlink(missing_ok=True)
            if not same:
                remove_set(state)
            raise
        if old and not same:
            remove_set(old)


def restore(state, uninstall):
    pause(state)
    saved = state["backup"]
    if saved:
        before = current()
        if uninstall:
            # Keep a later choice, including a change to just the light or dark background.
            own = {uri(p) for p in paths(state)}
            saved = {k: v for k, v in saved.items() if before.get(k) in own or
                     (k == MODE and before[k] == "'zoom'" and all(before[u] in own for u in URIS if u in before))}
        apply(before, saved)
        state["backup"] = None
        write(STATE, encode(state))
    if not uninstall:
        print(tr("已停用并恢复原设置。", "Disabled and restored saved settings."))
        return
    remove_set(state)
    if not SCRIPT.is_symlink() and SCRIPT.is_file() and digest(SCRIPT.read_bytes()) == state["files"][SCRIPT.name]:
        SCRIPT.unlink()
    STATE.unlink()
    if not any(APP.iterdir()):
        APP.rmdir()
    print(tr("已卸载。", "Uninstalled."))


def watch():
    with STATE.open("rb") as running:
        try:
            fcntl.flock(running, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return
        instance = os.fstat(running.fileno())
        with transaction():
            state = read_state()
            if not state["enabled"]:
                return
        frames = paths(state)
        step = 1440 // len(frames)
        own = {uri(p) for p in frames}
        previous = None
        while True:
            time.tzset()
            i, wait = slot(time.time(), step)
            if not STATE.is_file():
                return
            if i != previous or not os.path.samestat(instance, STATE.stat()):
                with transaction():
                    if not STATE.is_file() or not os.path.samestat(instance, STATE.stat()):
                        return
                    try:
                        before = current()
                        if before[MODE] != "'zoom'" or any(before[k] not in own for k in URIS if k in before):
                            pause(state)
                            return
                        i, _ = slot(time.time(), step)
                        apply(before, frame(frames[i], before))
                        previous = i
                        continue
                    except FAILURES:
                        pass  # A session bus may be temporarily unavailable at login or wake.
            time.sleep(wait)


def check_desktop():
    desktops = os.getenv("XDG_CURRENT_DESKTOP", "").lower().split(":")
    if ("gnome" not in desktops and desktops != ["ubuntu"]) or not shutil.which("gsettings"):
        raise ValueError(tr("请在 GNOME 桌面终端中运行。", "Run in a GNOME desktop terminal with gsettings."))


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    group = parser.add_mutually_exclusive_group()
    for mode, zh, en in [
        ("apply", "安装并启用（默认）", "install and enable (default)"),
        ("prepare", "准备图片和 XML，保持桌面设置不变", "prepare images and XML only"),
        ("pause", "暂停并停用自启动，保留当前画面", "stop updates and autostart, keep the current image"),
        ("resume", "继续轮换已安装的壁纸", "resume the installed set"),
        ("restore", "恢复启用前的壁纸，保留文件", "restore saved settings, keep files"),
        ("uninstall", "停用、恢复并卸载", "disable, restore and uninstall"),
        ("watch", "", ""),
    ]:
        group.add_argument("--" + mode, action="store_const", dest="mode", const=mode,
                           help=tr(zh, en) if zh else argparse.SUPPRESS)
    mode = parser.parse_args().mode or "apply"
    if os.geteuid() == 0:
        parser.exit(1, tr("请用桌面账户运行，无需 sudo。", "Use your desktop account without sudo.") + "\n")
    os.umask(0o077)
    fresh = False
    try:
        if mode in ("apply", "resume", "watch"):
            check_desktop()
        if APP.is_symlink() or not CONFIG.is_absolute():
            raise ValueError(tr("请检查安装路径。", "Check installation paths."))
        if not APP.exists():
            if mode not in ("apply", "prepare"):
                print(tr("尚未安装。", "Not installed."))
                return
            APP.mkdir(parents=True)
            fresh = True
        if mode == "watch":
            watch()
            return
        with transaction():
            state = None if fresh else read_state()
            if mode in ("apply", "prepare", "resume"):
                install(state, mode)
            elif mode == "pause":
                pause(state)
                print(tr("已暂停。继续请运行 ", "Paused. Resume with ") + CMD + " --resume")
            else:
                if state["backup"]:
                    check_desktop()
                restore(state, mode == "uninstall")
    except FAILURES as error:
        if fresh and APP.is_dir() and not any(APP.iterdir()):
            APP.rmdir()
        parser.exit(1, tr("操作未完成。", "Could not complete. ") + str(error) + "\n")


if __name__ == "__main__":
    main()
