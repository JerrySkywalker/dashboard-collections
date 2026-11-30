use tauri::{PhysicalSize, WebviewWindow};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(C)]
struct Rect {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

impl Rect {
    fn new(left: i32, top: i32, width: u32, height: u32) -> Self {
        Self {
            left,
            top,
            right: left.saturating_add(width as i32),
            bottom: top.saturating_add(height as i32),
        }
    }
    fn width(self) -> i32 {
        self.right - self.left
    }
    fn height(self) -> i32 {
        self.bottom - self.top
    }
    fn valid(self) -> bool {
        self.right > self.left && self.bottom > self.top
    }
    fn overlap(self, other: Self) -> i64 {
        let x = (self.right.min(other.right) - self.left.max(other.left)).max(0);
        let y = (self.bottom.min(other.bottom) - self.top.max(other.top)).max(0);
        i64::from(x) * i64::from(y)
    }

    fn fit(self, area: Self, center: bool) -> Self {
        let width = self.width().min(area.width()).max(1);
        let height = self.height().min(area.height()).max(1);
        let x = if center {
            area.left + (area.width() - width) / 2
        } else {
            self.left.clamp(area.left, area.right - width)
        };
        let y = if center {
            area.top + (area.height() - height) / 2
        } else {
            self.top.clamp(area.top, area.bottom - height)
        };
        Rect::new(x, y, width as u32, height as u32)
    }
}

fn target_area(visible: Rect, areas: &[Rect], primary: Rect) -> (Rect, bool) {
    let best = areas
        .iter()
        .copied()
        .map(|area| (area, visible.overlap(area)))
        .filter(|(_, overlap)| *overlap > 0)
        .max_by_key(|(_, overlap)| *overlap);
    best.map(|(area, _)| (area, false))
        .unwrap_or((primary, true))
}

fn fit_outer(raw: Rect, visible: Rect, work: Rect, center: bool) -> Rect {
    let next = visible.fit(work, center);
    Rect {
        left: next.left + raw.left - visible.left,
        top: next.top + raw.top - visible.top,
        right: next.right + raw.right - visible.right,
        bottom: next.bottom + raw.bottom - visible.bottom,
    }
}

pub fn constrain(window: &WebviewWindow) {
    if window.is_maximized().unwrap_or(false) || window.is_minimized().unwrap_or(false) {
        return;
    }
    if platform::constrain(window) {
        return;
    }
    let (Ok(position), Ok(size), Ok(monitors)) = (
        window.outer_position(),
        window.outer_size(),
        window.available_monitors(),
    ) else {
        return;
    };
    let primary = window.primary_monitor().ok().flatten();
    let area = |monitor: &tauri::Monitor| {
        let rect = monitor.work_area();
        Rect::new(
            rect.position.x,
            rect.position.y,
            rect.size.width,
            rect.size.height,
        )
    };
    let areas: Vec<_> = monitors
        .iter()
        .map(area)
        .filter(|rect| rect.valid())
        .collect();
    let Some(primary) = primary
        .as_ref()
        .map(area)
        .filter(|rect| rect.valid())
        .or_else(|| areas.first().copied())
    else {
        return;
    };
    let original = Rect::new(position.x, position.y, size.width, size.height);
    if !original.valid() {
        return;
    }
    let (work, center) = target_area(original, &areas, primary);
    let next = original.fit(work, center);
    if next != original {
        place_portably(window, next, original);
    }
}

pub fn constrain_after_event(window: &WebviewWindow) {
    use std::sync::atomic::{AtomicBool, Ordering};
    static PENDING: AtomicBool = AtomicBool::new(false);
    if PENDING.swap(true, Ordering::AcqRel) {
        return;
    }
    let target = window.clone();
    // Wry runs calls from the UI thread inline. Dispatch from a worker after
    // Windows has applied the suggested DPI rectangle and updated the DWM frame.
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(120));
        let dispatcher = target.clone();
        let result = dispatcher.run_on_main_thread(move || {
            PENDING.store(false, Ordering::Release);
            constrain(&target);
        });
        if result.is_err() {
            PENDING.store(false, Ordering::Release);
        }
    });
}

fn place_portably(window: &WebviewWindow, next: Rect, old: Rect) {
    if let Ok(inner) = window.inner_size() {
        let width = (next.width() - (old.width() - inner.width as i32)).max(1) as u32;
        let height = (next.height() - (old.height() - inner.height as i32)).max(1) as u32;
        let _ = window.set_size(PhysicalSize::new(width, height));
    }
    let _ = window.set_position(tauri::PhysicalPosition::new(next.left, next.top));
}

pub fn fit_minimum(window: &WebviewWindow, min_width: u32, min_height: u32) {
    if let Some(monitor) = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten())
    {
        let scale = monitor.scale_factor();
        let work = monitor.work_area();
        let allowance = (34.0 * scale).ceil() as u32;
        let width = ((f64::from(min_width) * scale).ceil() as u32)
            .min(work.size.width.saturating_sub(allowance))
            .max(1);
        let height = ((f64::from(min_height) * scale).ceil() as u32)
            .min(work.size.height.saturating_sub(allowance))
            .max(1);
        let _ = window.set_min_size(Some(PhysicalSize::new(width, height)));
    }
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::ffi::c_void;

    #[repr(C)]
    struct MonitorInfo {
        size: u32,
        display: Rect,
        work: Rect,
        flags: u32,
    }

    #[derive(Default)]
    struct WorkAreas {
        areas: Vec<Rect>,
        primary: Option<Rect>,
    }

    #[link(name = "dwmapi")]
    unsafe extern "system" {
        fn DwmGetWindowAttribute(
            hwnd: *mut c_void,
            attribute: u32,
            value: *mut Rect,
            bytes: u32,
        ) -> i32;
    }
    #[link(name = "user32")]
    unsafe extern "system" {
        fn GetWindowRect(hwnd: *mut c_void, value: *mut Rect) -> i32;
        fn GetMonitorInfoW(monitor: *mut c_void, info: *mut MonitorInfo) -> i32;
        fn EnumDisplayMonitors(
            dc: *mut c_void,
            clip: *const Rect,
            visit: unsafe extern "system" fn(*mut c_void, *mut c_void, *mut Rect, isize) -> i32,
            data: isize,
        ) -> i32;
        fn SetThreadDpiAwarenessContext(context: isize) -> isize;
        fn SetWindowPos(
            hwnd: *mut c_void,
            after: *mut c_void,
            x: i32,
            y: i32,
            width: i32,
            height: i32,
            flags: u32,
        ) -> i32;
    }

    struct PhysicalDpi(isize);
    impl PhysicalDpi {
        fn enter() -> Self {
            Self(unsafe { SetThreadDpiAwarenessContext(-4) })
        }
    }
    impl Drop for PhysicalDpi {
        fn drop(&mut self) {
            if self.0 != 0 {
                unsafe { SetThreadDpiAwarenessContext(self.0) };
            }
        }
    }

    unsafe extern "system" fn read_monitor(
        monitor: *mut c_void,
        _dc: *mut c_void,
        _rect: *mut Rect,
        data: isize,
    ) -> i32 {
        let empty = Rect::new(0, 0, 0, 0);
        let mut info = MonitorInfo {
            size: std::mem::size_of::<MonitorInfo>() as u32,
            display: empty,
            work: empty,
            flags: 0,
        };
        if unsafe { GetMonitorInfoW(monitor, &mut info) } != 0 && info.work.valid() {
            // EnumDisplayMonitors invokes this callback synchronously.
            let work = unsafe { &mut *(data as *mut WorkAreas) };
            work.areas.push(info.work);
            if info.flags & 1 != 0 {
                work.primary = Some(info.work);
            }
        }
        1
    }

    fn frame(hwnd: *mut c_void) -> Option<(Rect, Rect)> {
        let mut raw = Rect::new(0, 0, 0, 0);
        if unsafe { GetWindowRect(hwnd, &mut raw) } == 0 || !raw.valid() {
            return None;
        }
        let mut visible = raw;
        // DWMWA_EXTENDED_FRAME_BOUNDS returns the visible outer frame in screen space.
        if unsafe {
            DwmGetWindowAttribute(hwnd, 9, &mut visible, std::mem::size_of::<Rect>() as u32)
        } != 0
            || !visible.valid()
        {
            visible = raw;
        }
        Some((raw, visible))
    }
    pub fn constrain(window: &WebviewWindow) -> bool {
        let Ok(hwnd) = window.hwnd() else {
            return false;
        };
        let hwnd = hwnd.0 as *mut c_void;
        let _dpi = PhysicalDpi::enter();
        let Some((raw, visible)) = frame(hwnd) else {
            return false;
        };
        let mut work = WorkAreas::default();
        unsafe {
            EnumDisplayMonitors(
                std::ptr::null_mut(),
                std::ptr::null(),
                read_monitor,
                &mut work as *mut WorkAreas as isize,
            );
        }
        let Some(primary) = work.primary.or_else(|| work.areas.first().copied()) else {
            return false;
        };
        let (area, center) = target_area(visible, &work.areas, primary);
        let next = fit_outer(raw, visible, area, center);
        if next == raw {
            return true;
        }
        unsafe {
            SetWindowPos(
                hwnd,
                std::ptr::null_mut(),
                next.left,
                next.top,
                next.width(),
                next.height(),
                0x0010 | 0x0004,
            ) != 0
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;
    pub fn constrain(_window: &WebviewWindow) -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clamps_visible_dwm_frame_at_two_hundred_percent() {
        let work = Rect::new(0, 0, 2304, 1328);
        let raw = Rect::new(-16, 0, 2355, 1380);
        let visible = Rect::new(0, 0, 2323, 1364);
        let adjusted = fit_outer(raw, visible, work, false);
        assert_eq!(adjusted.left + 16, work.left);
        assert_eq!(adjusted.right - 16, work.right);
        assert_eq!(adjusted.bottom - 16, work.bottom);
    }

    #[test]
    fn clamps_the_observed_remote_desktop_frame() {
        let work = Rect::new(0, 0, 2304, 1280);
        let raw = Rect::new(0, 0, 2334, 1406);
        let visible = Rect::new(11, 0, 2312, 1395);
        let adjusted = fit_outer(raw, visible, work, false);
        assert_eq!(adjusted, Rect::new(-11, 0, 2326, 1291));
    }

    #[test]
    fn selects_negative_coordinate_monitor_and_centers_after_disconnect() {
        let primary = Rect::new(0, 0, 1920, 1040);
        let portrait = Rect::new(-1440, -660, 1440, 2560);
        let window = Rect::new(-1410, -610, 1200, 1700);
        assert_eq!(
            target_area(window, &[primary, portrait], primary),
            (portrait, false)
        );
        assert_eq!(target_area(window, &[primary], primary), (primary, true));
        assert_eq!(window.fit(primary, true), Rect::new(360, 0, 1200, 1040));
    }
}
