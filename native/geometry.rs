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
    let (raw, visible) = platform::frame(window).unwrap_or((original, original));
    if !raw.valid() || !visible.valid() {
        return;
    }
    let (work, center) = target_area(visible, &areas, primary);
    let next = fit_outer(raw, visible, work, center);
    if next != raw {
        // Work-area coordinates and the DWM frame are physical pixels.
        platform::place(window, next, raw);
    }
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

    pub fn frame(window: &WebviewWindow) -> Option<(Rect, Rect)> {
        let hwnd = window.hwnd().ok()?.0 as *mut c_void;
        let _dpi = PhysicalDpi::enter();
        let mut raw = Rect::new(0, 0, 0, 0);
        if unsafe { GetWindowRect(hwnd, &mut raw) } == 0 {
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
    pub fn place(window: &WebviewWindow, next: Rect, _old: Rect) {
        if let Ok(hwnd) = window.hwnd() {
            let _dpi = PhysicalDpi::enter();
            let no_activate_or_z_order = 0x0010 | 0x0004;
            unsafe {
                SetWindowPos(
                    hwnd.0 as *mut c_void,
                    std::ptr::null_mut(),
                    next.left,
                    next.top,
                    next.width(),
                    next.height(),
                    no_activate_or_z_order,
                )
            };
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;
    use tauri::PhysicalPosition;
    pub fn frame(_window: &WebviewWindow) -> Option<(Rect, Rect)> {
        None
    }
    pub fn place(window: &WebviewWindow, next: Rect, old: Rect) {
        if let Ok(inner) = window.inner_size() {
            let w = (next.width() - (old.width() - inner.width as i32)).max(1) as u32;
            let h = (next.height() - (old.height() - inner.height as i32)).max(1) as u32;
            let _ = window.set_size(PhysicalSize::new(w, h));
        }
        let _ = window.set_position(PhysicalPosition::new(next.left, next.top));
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
