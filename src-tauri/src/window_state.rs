use std::{fs, path::PathBuf};

use tauri::{Manager, PhysicalPosition, PhysicalSize, WebviewWindow};

#[derive(Debug, PartialEq)]
struct Geometry {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    maximized: bool,
}

fn decode(text: &str) -> Option<Geometry> {
    let mut parts = text.split_whitespace();
    if parts.next()? != "v1" {
        return None;
    }
    let result = Geometry {
        x: parts.next()?.parse().ok()?,
        y: parts.next()?.parse().ok()?,
        width: parts.next()?.parse().ok()?,
        height: parts.next()?.parse().ok()?,
        maximized: parts.next()?.parse().ok()?,
    };
    if parts.next().is_some()
        || !(320..=16_384).contains(&result.width)
        || !(300..=16_384).contains(&result.height)
    {
        return None;
    }
    Some(result)
}

fn path(window: &WebviewWindow) -> Option<PathBuf> {
    window
        .app_handle()
        .path()
        .app_config_dir()
        .ok()
        .map(|directory| directory.join("window-state-v1.txt"))
}

pub fn restore(window: &WebviewWindow) {
    let Some(state) = path(window)
        .and_then(|file| fs::read_to_string(file).ok())
        .and_then(|state| decode(&state))
    else {
        return;
    };
    let _ = window.set_size(PhysicalSize::new(state.width, state.height));
    let reachable = window
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .any(|monitor| {
            let start = monitor.position();
            let size = monitor.size();
            let x = i64::from(state.x);
            let y = i64::from(state.y);
            x >= i64::from(start.x)
                && y >= i64::from(start.y)
                && x + 80 < i64::from(start.x) + i64::from(size.width)
                && y + 40 < i64::from(start.y) + i64::from(size.height)
        });
    if reachable {
        let _ = window.set_position(PhysicalPosition::new(state.x, state.y));
    } else {
        let _ = window.center();
    }
    if state.maximized {
        let _ = window.maximize();
    }
}

pub fn save(window: &WebviewWindow) {
    let (Some(file), Ok(position), Ok(size), Ok(maximized)) = (
        path(window),
        window.outer_position(),
        window.inner_size(),
        window.is_maximized(),
    ) else {
        return;
    };
    let data = format!(
        "v1 {} {} {} {} {}\n",
        position.x, position.y, size.width, size.height, maximized
    );
    let Some(directory) = file.parent() else {
        return;
    };
    let temp = file.with_extension("tmp");
    if fs::create_dir_all(directory).is_ok() && fs::write(&temp, data).is_ok() {
        let _ = fs::rename(temp, file);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn requires_bounded_geometry() {
        assert_eq!(
            decode("v1 -1280 25 1240 820 true"),
            Some(Geometry {
                x: -1280,
                y: 25,
                width: 1240,
                height: 820,
                maximized: true,
            })
        );
        for bad in [
            "",
            "v0 10 10 1200 900 false",
            "v1 10 10 0 900 false",
            "v1 0 0 1200 900 false extra",
        ] {
            assert!(decode(bad).is_none(), "accepted {bad}");
        }
    }
}
