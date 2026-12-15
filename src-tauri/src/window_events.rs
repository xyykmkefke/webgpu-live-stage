//! Windows 活动窗口几何事件。
//!
//! 数据流：SetWinEventHook 回调只投递 HWND → 工作线程 120ms 去抖合并 →
//! 采集几何/标题/进程/显示器 → `emit("active-window")` 给前端。
//!
//! 仅 Windows 编译（由 lib.rs 的 `#[cfg(windows)] mod window_events;` 控制）。

use std::ffi::c_void;
use std::sync::mpsc::{self, Receiver, RecvTimeoutError};
use std::sync::{Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter};
use windows_sys::Win32::Foundation::{CloseHandle, HWND, RECT};
use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows_sys::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows_sys::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows_sys::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK, WINEVENTPROC};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, GetClassNameW, GetMessageW, GetWindowRect, GetWindowTextW,
    GetWindowThreadProcessId, TranslateMessage, EVENT_OBJECT_LOCATIONCHANGE,
    EVENT_SYSTEM_FOREGROUND, MSG,
};

/// 事件去抖窗口：拖窗期 LOCATIONCHANGE 高频，合并后再采集与推送。
const DEBOUNCE_MS: u64 = 120;

// WINEVENT 标志位（Win32 稳定常量；当前 windows-sys 未在 Accessibility 模块导出，本地定义）。
const WINEVENT_OUTOFCONTEXT: u32 = 0x0000;
const WINEVENT_SKIPOWNPROCESS: u32 = 0x0002;

/// 全局事件通道：钩子回调（无捕获条件）通过它把事件交给工作线程。
static EVENT_TX: OnceLock<Mutex<mpsc::Sender<(isize, u32)>>> = OnceLock::new();

#[derive(serde::Serialize, Clone)]
pub struct WindowGeometry {
    #[serde(rename = "type")]
    kind: String,
    hwnd: isize,
    title: String,
    exe: String,
    class: String,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    monitor_id: String,
}

/// 事件回调：只投递 `(hwnd, event)`，不做任何阻塞或重活，保证钩子线程不拖慢系统。
unsafe extern "system" fn win_event_proc(
    _hook: HWINEVENTHOOK,
    event: u32,
    hwnd: HWND,
    _id_object: i32,
    _id_child: i32,
    _thread: u32,
    _time: u32,
) {
    if hwnd.is_null() {
        return;
    }
    if let Some(sender) = EVENT_TX.get() {
        if let Ok(guard) = sender.lock() {
            let _ = guard.send((hwnd as isize, event));
        }
    }
}

/// 启动窗口跟踪：一个工作线程消费事件，一个线程跑钩子消息循环。
pub fn spawn_window_tracker(app: AppHandle) {
    let (tx, rx) = mpsc::channel::<(isize, u32)>();
    let _ = EVENT_TX.set(Mutex::new(tx));

    let worker_app = app.clone();
    thread::spawn(move || worker_loop(rx, worker_app));
    thread::spawn(hook_loop);
}

fn worker_loop(rx: Receiver<(isize, u32)>, app: AppHandle) {
    loop {
        let mut last = match rx.recv() {
            Ok(value) => value,
            Err(_) => break,
        };
        // 去抖：DEBOUNCE_MS 窗口内只保留最后一条事件后再采集推送。
        let deadline = Instant::now() + Duration::from_millis(DEBOUNCE_MS);
        loop {
            let now = Instant::now();
            if now >= deadline {
                break;
            }
            match rx.recv_timeout(deadline - now) {
                Ok(value) => last = value,
                Err(RecvTimeoutError::Timeout) => break,
                Err(RecvTimeoutError::Disconnected) => return,
            }
        }
        if let Some(payload) = build_geometry(last.0 as HWND, last.1) {
            let _ = app.emit("active-window", payload);
        }
    }
}

fn hook_loop() {
    let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
    let callback: WINEVENTPROC = Some(win_event_proc);
    unsafe {
        let foreground = SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_SYSTEM_FOREGROUND,
            std::ptr::null_mut(),
            callback,
            0,
            0,
            flags,
        );
        let location = SetWinEventHook(
            EVENT_OBJECT_LOCATIONCHANGE,
            EVENT_OBJECT_LOCATIONCHANGE,
            std::ptr::null_mut(),
            callback,
            0,
            0,
            flags,
        );

        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, std::ptr::null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }

        if !foreground.is_null() {
            UnhookWinEvent(foreground);
        }
        if !location.is_null() {
            UnhookWinEvent(location);
        }
    }
}

fn build_geometry(hwnd: HWND, event: u32) -> Option<WindowGeometry> {
    if hwnd.is_null() {
        return None;
    }
    let rect = window_rect(hwnd);
    let kind = if event == EVENT_SYSTEM_FOREGROUND {
        "foreground"
    } else {
        "location"
    };
    Some(WindowGeometry {
        kind: kind.to_string(),
        hwnd: hwnd as isize,
        title: window_title(hwnd),
        exe: window_exe(hwnd),
        class: window_class(hwnd),
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        monitor_id: monitor_id(hwnd),
    })
}

/// DWM 扩展边框优先，失败回退到 GetWindowRect。
fn window_rect(hwnd: HWND) -> RECT {
    let mut rect: RECT = unsafe { std::mem::zeroed() };
    let hr = unsafe {
        DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS as u32,
            &mut rect as *mut RECT as *mut c_void,
            std::mem::size_of::<RECT>() as u32,
        )
    };
    if hr != 0 {
        unsafe {
            GetWindowRect(hwnd, &mut rect);
        }
    }
    rect
}

fn window_title(hwnd: HWND) -> String {
    let mut buffer = [0u16; 512];
    let len = unsafe { GetWindowTextW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32) };
    if len <= 0 {
        return String::new();
    }
    String::from_utf16_lossy(&buffer[..len as usize])
}

fn window_class(hwnd: HWND) -> String {
    let mut buffer = [0u16; 256];
    let len = unsafe { GetClassNameW(hwnd, buffer.as_mut_ptr(), buffer.len() as i32) };
    if len <= 0 {
        return String::new();
    }
    String::from_utf16_lossy(&buffer[..len as usize])
}

fn window_exe(hwnd: HWND) -> String {
    let mut pid: u32 = 0;
    unsafe {
        GetWindowThreadProcessId(hwnd, &mut pid);
    }
    if pid == 0 {
        return String::new();
    }
    let handle = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
    if handle.is_null() {
        return String::new();
    }
    let mut buffer = [0u16; 1024];
    let mut size = buffer.len() as u32;
    let ok = unsafe { QueryFullProcessImageNameW(handle, 0, buffer.as_mut_ptr(), &mut size) };
    unsafe {
        CloseHandle(handle);
    }
    if ok == 0 || size == 0 {
        return String::new();
    }
    let path = String::from_utf16_lossy(&buffer[..size as usize]);
    path.rsplit(['\\', '/']).next().unwrap_or(&path).to_string()
}

fn monitor_id(hwnd: HWND) -> String {
    let monitor = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
    if monitor.is_null() {
        return String::new();
    }
    let mut info: MONITORINFO = unsafe { std::mem::zeroed() };
    info.cbSize = std::mem::size_of::<MONITORINFO>() as u32;
    let ok = unsafe { GetMonitorInfoW(monitor, &mut info) };
    if ok == 0 {
        return String::new();
    }
    format!("{},{}", info.rcMonitor.left, info.rcMonitor.top)
}