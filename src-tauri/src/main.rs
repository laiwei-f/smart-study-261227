#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod assets;
mod offline;
mod render;
mod server;
mod storage;

use std::net::TcpListener;
use tauri::{WebviewUrl, WebviewWindowBuilder};

fn pick_listener() -> (TcpListener, u16) {
    let env_port = std::env::var("VIBE_LEARNING_PORT")
        .or_else(|_| std::env::var("VISUAL_LEARNING_PORT"))
        .ok()
        .and_then(|s| s.trim().parse::<u16>().ok());

    let listener = if let Some(p) = env_port {
        TcpListener::bind(("127.0.0.1", p)).expect("Failed to bind requested port")
    } else {
        TcpListener::bind(("127.0.0.1", 4178))
            .or_else(|_| TcpListener::bind(("127.0.0.1", 0)))
            .expect("Failed to bind local port")
    };
    listener
        .set_nonblocking(true)
        .expect("Failed to set listener non-blocking");
    let port = listener
        .local_addr()
        .expect("Failed to read bound port")
        .port();
    (listener, port)
}

fn main() {
    let root = storage::data_root();
    let _ = std::fs::create_dir_all(&root);

    let (std_listener, port) = pick_listener();
    let app_state = server::AppState::new(root.clone(), port);
    let url_str = format!("http://127.0.0.1:{}/", port);

    let headless = std::env::args().any(|a| a == "--headless")
        || std::env::var("VIBE_LEARNING_HEADLESS").ok().as_deref() == Some("1");

    let rt = tokio::runtime::Runtime::new().expect("Failed to create tokio runtime");

    if headless {
        rt.block_on(async move {
            offline::schedule_offline_export(root);
            let listener =
                tokio::net::TcpListener::from_std(std_listener).expect("Failed to wrap listener");
            let router = server::build_router(app_state);
            axum::serve(listener, router).await.ok();
        });
        return;
    }

    let root_bg = root.clone();
    std::thread::spawn(move || {
        rt.block_on(async move {
            offline::schedule_offline_export(root_bg);
            let listener =
                tokio::net::TcpListener::from_std(std_listener).expect("Failed to wrap listener");
            let router = server::build_router(app_state);
            axum::serve(listener, router).await.ok();
        });
    });

    tauri::Builder::default()
        .setup(move |app| {
            let parsed_url = url_str
                .parse()
                .map_err(|e| Box::new(e) as Box<dyn std::error::Error>)?;
            WebviewWindowBuilder::new(app, "main", WebviewUrl::External(parsed_url))
                .title("Vibe Learning")
                .inner_size(1360.0, 880.0)
                .min_inner_size(760.0, 560.0)
                .center()
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Vibe Learning");
}
