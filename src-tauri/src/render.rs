use crate::assets::{ANSWER_SPEC, HOME_HTML, TEMPLATE_HTML};
use crate::storage::{is_valid_slug, read_json};
use serde_json::{json, Value};
use std::collections::HashSet;
use std::fs;
use std::path::Path;

fn non_empty_str(v: Option<&Value>) -> Option<&str> {
    v.and_then(|x| x.as_str()).filter(|s| !s.trim().is_empty())
}

pub fn embed_json(v: &Value) -> String {
    serde_json::to_string(v)
        .unwrap_or_else(|_| "null".to_string())
        .replace('<', "\\u003c")
}

pub fn escape_html(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            _ => out.push(c),
        }
    }
    out
}

pub fn render_topic(dir: &Path) -> Option<String> {
    let topic = read_json(&dir.join("topic.json"))?;
    let title = topic
        .get("title")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("Vibe Learning");
    let topic_json = embed_json(&topic);
    let spec_json = embed_json(&Value::String(ANSWER_SPEC.to_string()));
    let body = TEMPLATE_HTML
        .replacen("__TITLE__", &escape_html(title), 1)
        .replacen("__TOPIC_JSON__", &topic_json, 1)
        .replacen("__SPEC_JSON__", &spec_json, 1);
    Some(format!("<!DOCTYPE html>\n<html lang=\"zh-CN\">\n{}\n</html>\n", body))
}

pub fn render_home(payload: &Value) -> String {
    HOME_HTML.replacen("__HOME_JSON__", &embed_json(payload), 1)
}

pub fn topic_dirs(root: &Path) -> Vec<String> {
    let entries = match fs::read_dir(root) {
        Ok(e) => e,
        Err(_) => return Vec::new(),
    };
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let slug = entry.file_name().to_string_lossy().to_string();
        if is_valid_slug(&slug) && entry.path().join("topic.json").is_file() {
            out.push(slug);
        }
    }
    out
}

fn read_qas(root: &Path, slug: &str) -> Vec<Value> {
    let qa_dir = root.join(slug).join("data").join("qa");
    let entries = match fs::read_dir(qa_dir) {
        Ok(e) => e,
        Err(_) => return Vec::new(),
    };
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.ends_with(".json") {
            continue;
        }
        if let Some(qa) = read_json(&entry.path()) {
            if non_empty_str(qa.get("q")).is_some() {
                out.push(qa);
            }
        }
    }
    out
}

pub fn list_topics(root: &Path) -> Vec<Value> {
    let mut items: Vec<(String, Value)> = Vec::new();
    for slug in topic_dirs(root) {
        let topic = read_json(&root.join(&slug).join("topic.json")).unwrap_or_else(|| json!({}));
        let mut qas = read_qas(root, &slug);
        qas.sort_by(|a, b| {
            let ta = a.get("at").and_then(|v| v.as_str()).unwrap_or("");
            let tb = b.get("at").and_then(|v| v.as_str()).unwrap_or("");
            ta.cmp(tb)
        });
        let retold: HashSet<String> = qas
            .iter()
            .filter(|q| q.get("retell").is_some() && !q.get("retell").unwrap().is_null())
            .filter_map(|q| q.get("thread").and_then(|v| v.as_str()).map(|s| s.to_string()))
            .collect();
        let asked: Vec<&Value> = qas
            .iter()
            .filter(|q| {
                let thread = q.get("thread").and_then(|v| v.as_str()).unwrap_or("");
                let lesson = q.get("lesson").and_then(|v| v.as_bool()).unwrap_or(false);
                !retold.contains(thread) && !lesson
            })
            .collect();
        let last_q = asked
            .last()
            .and_then(|q| q.get("q").and_then(|v| v.as_str()))
            .unwrap_or("")
            .to_string();
        let at = qas
            .last()
            .and_then(|q| q.get("at").and_then(|v| v.as_str()))
            .or_else(|| topic.get("createdAt").and_then(|v| v.as_str()))
            .unwrap_or("")
            .to_string();
        let title = non_empty_str(topic.get("title"))
            .unwrap_or(&slug)
            .to_string();
        let scope = non_empty_str(topic.get("scope")).unwrap_or("").to_string();
        let preparing = topic
            .get("preparing")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let course = topic.get("course").and_then(|c| {
            let name = non_empty_str(c.get("name"))?;
            let id = non_empty_str(c.get("id")).unwrap_or(name);
            Some(json!({
                "id": id,
                "name": name,
                "no": c.get("no").cloned().unwrap_or(Value::Null),
                "total": c.get("total").cloned().unwrap_or(Value::Null),
                "teacher": c.get("teacher").and_then(|v| v.as_str()).unwrap_or(""),
                "duration": c.get("duration").and_then(|v| v.as_str()).unwrap_or(""),
            }))
        });

        items.push((
            at.clone(),
            json!({
                "slug": slug,
                "title": title,
                "scope": scope,
                "count": asked.len(),
                "last": last_q,
                "at": at,
                "preparing": preparing,
                "course": course,
            }),
        ));
    }
    items.sort_by(|a, b| b.0.cmp(&a.0));
    items.into_iter().map(|(_, v)| v).collect()
}

pub fn list_models(root: &Path) -> Vec<Value> {
    let mut out: Vec<(String, Value)> = Vec::new();
    for slug in topic_dirs(root) {
        let topic = read_json(&root.join(&slug).join("topic.json")).unwrap_or_else(|| json!({}));
        let project = non_empty_str(topic.get("title"))
            .unwrap_or(&slug)
            .to_string();
        for qa in read_qas(root, &slug) {
            let qa_id = qa.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let thread = qa
                .get("thread")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            if let Some(blocks) = qa.get("blocks").and_then(|v| v.as_array()) {
                for (i, b) in blocks.iter().enumerate() {
                    if b.get("t").and_then(|v| v.as_str()) != Some("view") {
                        continue;
                    }
                    if b.get("kind").and_then(|v| v.as_str()) != Some("draw") {
                        continue;
                    }
                    let kept = match non_empty_str(b.get("kept")) {
                        Some(k) => k.to_string(),
                        None => continue,
                    };
                    let svg = match non_empty_str(b.get("svg")) {
                        Some(s) => s.to_string(),
                        None => continue,
                    };
                    let title = non_empty_str(b.get("title")).unwrap_or("").to_string();
                    let alt = non_empty_str(b.get("alt")).unwrap_or("").to_string();
                    out.push((
                        kept.clone(),
                        json!({
                            "slug": slug,
                            "project": project,
                            "qa": qa_id,
                            "thread": thread,
                            "i": i,
                            "title": title,
                            "alt": alt,
                            "svg": svg,
                            "at": kept,
                        }),
                    ));
                }
            }
        }
    }
    out.sort_by(|a, b| b.0.cmp(&a.0));
    out.into_iter().map(|(_, v)| v).collect()
}
