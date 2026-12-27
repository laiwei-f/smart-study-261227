use crate::render::{list_topics, render_home, render_topic};
use crate::storage::{offline_dir, read_json};
use serde_json::json;
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

static EXPORTING: AtomicBool = AtomicBool::new(false);

fn strip_ai_settings_ui(html: &str) -> String {
    html.replace(
        "<link rel=\"stylesheet\" href=\"/_ui/ai-settings.css\">",
        "",
    )
    .replace("<script src=\"/_ui/ai-settings.js\"></script>", "")
    .replace(
        "id=\"btn-ai-settings\"",
        "id=\"btn-ai-settings\" hidden style=\"display:none\"",
    )
}

pub fn schedule_offline_export(root: std::path::PathBuf) {
    if EXPORTING.swap(true, Ordering::SeqCst) {
        return;
    }
    let out_dir = offline_dir();
    std::thread::spawn(move || {
        let _ = export_all(&root, &out_dir);
        EXPORTING.store(false, Ordering::SeqCst);
    });
}

fn export_all(root: &Path, out_dir: &Path) -> std::io::Result<()> {
    let topics = list_topics(root);
    if topics.is_empty() {
        return Ok(());
    }
    fs::create_dir_all(out_dir)?;

    let home_html = strip_ai_settings_ui(&render_home(&json!({
        "topics": topics,
        "models": [],
        "offline": true,
    })));
    fs::write(out_dir.join("index.html"), home_html)?;

    for t in &topics {
        let slug = match t.get("slug").and_then(|v| v.as_str()) {
            Some(s) if !s.is_empty() => s,
            _ => continue,
        };
        let topic_src = root.join(slug);
        if read_json(&topic_src.join("topic.json")).is_none() {
            continue;
        }
        if let Some(rendered) = render_topic(&topic_src) {
            let dest_dir = out_dir.join(slug);
            fs::create_dir_all(&dest_dir)?;
            fs::write(dest_dir.join("index.html"), strip_ai_settings_ui(&rendered))?;
        }
    }
    Ok(())
}
