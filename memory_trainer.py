#!/usr/bin/env python3
"""BL3 FORGE 实时内存数值扫描器（Windows，零第三方依赖）。

通过 ReadProcessMemory / WriteProcessMemory 对指定进程做精确数值扫描。
不依赖游戏版本偏移，但需要用户通过“改变游戏内数值 → 再次扫描”来缩小范围。
仅建议单机离线使用。
"""
from __future__ import annotations

import ctypes
import os
import struct
import threading
import time
import tkinter as tk
from ctypes import wintypes
from tkinter import messagebox, ttk

PROCESS_QUERY_INFORMATION = 0x0400
PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
PROCESS_VM_READ = 0x0010
PROCESS_VM_WRITE = 0x0020
PROCESS_VM_OPERATION = 0x0008
MEM_COMMIT = 0x1000
READABLE = {0x02, 0x04, 0x08, 0x20, 0x40, 0x80}

kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
psapi = ctypes.WinDLL("psapi", use_last_error=True)


class MEMORY_BASIC_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("BaseAddress", ctypes.c_void_p),
        ("AllocationBase", ctypes.c_void_p),
        ("AllocationProtect", wintypes.DWORD),
        ("PartitionId", wintypes.WORD),
        ("RegionSize", ctypes.c_size_t),
        ("State", wintypes.DWORD),
        ("Protect", wintypes.DWORD),
        ("Type", wintypes.DWORD),
    ]


kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
kernel32.OpenProcess.restype = wintypes.HANDLE
kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
kernel32.CloseHandle.restype = wintypes.BOOL
kernel32.VirtualQueryEx.argtypes = [wintypes.HANDLE, ctypes.c_void_p, ctypes.POINTER(MEMORY_BASIC_INFORMATION), ctypes.c_size_t]
kernel32.VirtualQueryEx.restype = ctypes.c_size_t
kernel32.ReadProcessMemory.argtypes = [wintypes.HANDLE, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.POINTER(ctypes.c_size_t)]
kernel32.ReadProcessMemory.restype = wintypes.BOOL
kernel32.WriteProcessMemory.argtypes = [wintypes.HANDLE, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.POINTER(ctypes.c_size_t)]
kernel32.WriteProcessMemory.restype = wintypes.BOOL
kernel32.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
kernel32.QueryFullProcessImageNameW.restype = wintypes.BOOL
psapi.EnumProcesses.argtypes = [ctypes.POINTER(wintypes.DWORD), wintypes.DWORD, ctypes.POINTER(wintypes.DWORD)]
psapi.EnumProcesses.restype = wintypes.BOOL


def list_processes():
    arr = (wintypes.DWORD * 4096)()
    needed = wintypes.DWORD()
    if not psapi.EnumProcesses(arr, ctypes.sizeof(arr), ctypes.byref(needed)):
        raise OSError(ctypes.get_last_error(), "EnumProcesses 失败")
    count = needed.value // ctypes.sizeof(wintypes.DWORD)
    result = []
    for pid in arr[:count]:
        if not pid:
            continue
        handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, False, pid)
        if not handle:
            continue
        try:
            buf = ctypes.create_unicode_buffer(4096)
            size = wintypes.DWORD(4096)
            if kernel32.QueryFullProcessImageNameW(handle, 0, buf, ctypes.byref(size)):
                result.append((pid, os.path.basename(buf.value)))
        finally:
            kernel32.CloseHandle(handle)
    return sorted(result, key=lambda x: x[1].lower())


def regions(handle):
    address = 0
    info = MEMORY_BASIC_INFORMATION()
    while address < 0x7FFFFFFFFFFF:
        size = kernel32.VirtualQueryEx(handle, ctypes.c_void_p(address), ctypes.byref(info), ctypes.sizeof(info))
        if not size:
            break
        base = info.BaseAddress or 0
        region_size = info.RegionSize or 0
        if info.State == MEM_COMMIT and (info.Protect & 0xFF) in READABLE and region_size:
            yield base, region_size
        address = base + region_size
        if region_size == 0:
            break


def read_memory(handle, address, length):
    buffer = ctypes.create_string_buffer(length)
    got = ctypes.c_size_t()
    if not kernel32.ReadProcessMemory(handle, ctypes.c_void_p(address), buffer, length, ctypes.byref(got)):
        return None
    return buffer.raw[:got.value]


def write_memory(handle, address, data):
    got = ctypes.c_size_t()
    return bool(kernel32.WriteProcessMemory(handle, ctypes.c_void_p(address), data, len(data), ctypes.byref(got)))


FORMATS = {
    "int32": ("<i", 4),
    "float32": ("<f", 4),
    "float64": ("<d", 8),
}


class TrainerApp:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.root.title("BL3 FORGE · 内存数值扫描器（实验性）")
        self.root.geometry("820x620")
        self.handle = None
        self.addresses = []
        self.freeze_thread = None
        self.freeze_stop = threading.Event()
        self.procs = []

        self._build_ui()
        self.refresh_processes()

    def _build_ui(self):
        pad = {"padx": 8, "pady": 6}
        top = ttk.Frame(self.root)
        top.pack(fill="x", **pad)
        ttk.Label(top, text="进程：").grid(row=0, column=0, sticky="w")
        self.proc_combo = ttk.Combobox(top, width=52, state="readonly")
        self.proc_combo.grid(row=0, column=1, sticky="ew", padx=4)
        ttk.Button(top, text="刷新进程", command=self.refresh_processes).grid(row=0, column=2)
        top.columnconfigure(1, weight=1)

        safe = ttk.LabelFrame(self.root, text="⚠ 仅用于自己的单机离线游戏；写错地址可能导致游戏崩溃", padding=8)
        safe.pack(fill="x", padx=8, pady=4)

        controls = ttk.LabelFrame(self.root, text="扫描", padding=10)
        controls.pack(fill="x", padx=8, pady=4)
        ttk.Label(controls, text="类型：").grid(row=0, column=0, sticky="w")
        self.type_var = tk.StringVar(value="int32")
        for i, (label, key) in enumerate([("4 字节整数", "int32"), ("4 字节浮点", "float32"), ("8 字节浮点", "float64")]):
            ttk.Radiobutton(controls, text=label, value=key, variable=self.type_var).grid(row=0, column=1 + i, sticky="w")
        ttk.Label(controls, text="当前值：").grid(row=1, column=0, sticky="w")
        self.value_var = tk.StringVar()
        ttk.Entry(controls, textvariable=self.value_var, width=26).grid(row=1, column=1, sticky="w", pady=4)
        self.align_var = tk.BooleanVar(value=True)
        ttk.Checkbutton(controls, text="仅扫描自然对齐地址（更快）", variable=self.align_var).grid(row=1, column=2, sticky="w")
        ttk.Button(controls, text="首次扫描", command=self.first_scan).grid(row=1, column=3, padx=6)
        ttk.Button(controls, text="再次扫描", command=self.next_scan).grid(row=1, column=4, padx=6)

        actions = ttk.Frame(self.root, padding=8)
        actions.pack(fill="x")
        ttk.Label(actions, text="写入值：").pack(side="left")
        self.write_var = tk.StringVar()
        ttk.Entry(actions, textvariable=self.write_var, width=20).pack(side="left", padx=4)
        ttk.Button(actions, text="写入全部匹配", command=self.write_all).pack(side="left", padx=4)
        ttk.Button(actions, text="开始冻结", command=self.start_freeze).pack(side="left", padx=4)
        ttk.Button(actions, text="停止冻结", command=self.stop_freeze).pack(side="left", padx=4)
        ttk.Button(actions, text="清空结果", command=self.clear_results).pack(side="left", padx=4)

        result = ttk.LabelFrame(self.root, text="匹配地址", padding=8)
        result.pack(fill="both", expand=True, padx=8, pady=4)
        self.listbox = tk.Listbox(result, font=("Consolas", 10))
        self.listbox.pack(fill="both", expand=True, side="left")
        scroll = ttk.Scrollbar(result, orient="vertical", command=self.listbox.yview)
        scroll.pack(side="right", fill="y")
        self.listbox.config(yscrollcommand=scroll.set)

        self.status = tk.StringVar(value="就绪")
        ttk.Label(self.root, textvariable=self.status, anchor="w").pack(fill="x", padx=10, pady=6)

    def log(self, text):
        self.status.set(text)
        self.root.update_idletasks()

    def open_process(self):
        selection = self.proc_combo.get()
        if not selection:
            raise RuntimeError("请先选择一个进程")
        pid = int(selection.split(" - ")[0])
        if self.handle:
            kernel32.CloseHandle(self.handle)
        self.handle = kernel32.OpenProcess(
            PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ | PROCESS_VM_WRITE | PROCESS_VM_OPERATION,
            False, pid,
        )
        if not self.handle:
            raise OSError(ctypes.get_last_error(), "无法打开进程，请尝试以管理员身份运行")
        return self.handle

    def refresh_processes(self):
        self.procs = list_processes()
        values = [f"{pid} - {name}" for pid, name in self.procs]
        self.proc_combo["values"] = values
        if values:
            self.proc_combo.current(0)
        self.log(f"找到 {len(values)} 个进程")

    def target_bytes(self, value_text):
        fmt, size = FORMATS[self.type_var.get()]
        value = float(value_text) if "float" in self.type_var.get() else int(value_text)
        return struct.pack(fmt, value)

    def first_scan(self):
        handle = self.open_process()
        target = self.target_bytes(self.value_var.get())
        size = len(target)
        step = size if self.align_var.get() else 1
        self.addresses = []
        scanned = 0
        for base, length in regions(handle):
            pos = 0
            while pos + size <= length:
                chunk_len = min(4 * 1024 * 1024, length - pos)
                data = read_memory(handle, base + pos, chunk_len)
                if data:
                    start = (size - (base + pos) % size) % size if step == size else 0
                    for i in range(start, len(data) - size + 1, step):
                        if data[i:i + size] == target:
                            self.addresses.append(base + pos + i)
                pos += chunk_len
                scanned += chunk_len
        self.show_addresses()
        self.log(f"首次扫描完成：扫描 {scanned // 1024 // 1024} MB，匹配 {len(self.addresses)} 处")

    def next_scan(self):
        if not self.handle:
            raise RuntimeError("请先做首次扫描")
        target = self.target_bytes(self.value_var.get())
        size = len(target)
        kept = []
        for address in self.addresses:
            data = read_memory(self.handle, address, size)
            if data == target:
                kept.append(address)
        self.addresses = kept
        self.show_addresses()
        self.log(f"再次扫描完成：剩余 {len(self.addresses)} 处")

    def show_addresses(self):
        self.listbox.delete(0, "end")
        for address in self.addresses[:500]:
            self.listbox.insert("end", hex(address))
        if len(self.addresses) > 500:
            self.listbox.insert("end", f"... 还有 {len(self.addresses) - 500} 处")

    def write_all(self):
        if not self.handle or not self.addresses:
            raise RuntimeError("没有可写入的地址")
        data = self.target_bytes(self.write_var.get())
        ok = 0
        for address in self.addresses:
            if write_memory(self.handle, address, data):
                ok += 1
        self.log(f"已写入 {ok}/{len(self.addresses)} 处")
        messagebox.showinfo("写入完成", f"成功写入 {ok} 个地址")

    def start_freeze(self):
        if not self.handle or not self.addresses:
            raise RuntimeError("没有可冻结的地址")
        if self.freeze_thread and self.freeze_thread.is_alive():
            return
        data = self.target_bytes(self.write_var.get() or self.value_var.get())
        self.freeze_stop.clear()

        def worker():
            while not self.freeze_stop.wait(0.15):
                for address in self.addresses[:200]:
                    write_memory(self.handle, address, data)

        self.freeze_thread = threading.Thread(target=worker, daemon=True)
        self.freeze_thread.start()
        self.log("冻结已开启")

    def stop_freeze(self):
        self.freeze_stop.set()
        self.log("冻结已停止")

    def clear_results(self):
        self.addresses = []
        self.listbox.delete(0, "end")
        self.log("结果已清空")


def main():
    if os.name != "nt":
        raise SystemExit("内存扫描器仅支持 Windows")
    root = tk.Tk()
    TrainerApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()
