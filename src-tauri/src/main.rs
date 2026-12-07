// Keeps a console window from opening next to the app in release builds on Windows.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    life_hq_lib::run()
}
