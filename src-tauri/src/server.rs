use crate::ai::{
    ai_config_payload, flatten_turns, list_remote_models, prepare_topic, public_ai_config,
    public_profiles_payload, run_agent_stream, sanitize_config_input, test_ai_connection,
    test_keenable_search, AgentEvent,
};
use crate::assets::{code_rev, get_static_asset};
use crate::offline::schedule_offline_export;
use crate::render::{list_models, list_topics, render_home, render_topic};
use crate::storage::{
    activate_ai_profile, ai_model_settings, delete_ai_profile, doc_file, gen_id, get_ai_config,
    get_ai_profile, is_valid_slug, learner, list_col, list_files, now_iso, read_json,
    safe_file_path, save_ai_profile, save_model_settings, trash_doc, trash_topic, write_json,
    AiConfigFile, SaveProfileInput, COLS, MAX_FILE_SIZE,
};
use axum::body::{to_bytes, Body, Bytes};
use axum::extract::State;
use axum::http::{header, HeaderMap, HeaderValue, Method, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::Router;
use futures_util::stream;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::fs;
use std::io::SeekFrom;
use std::path::{Component, Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::UNIX_EPOCH;
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio::sync::{mpsc, watch};
use url::Url;

const MAX_BODY: usize = 1 << 20;
const APP_ID: &str = "vibe-learning";

#[derive(Clone)]
pub struct AppState {
    pub root: PathBuf,
    pub port: u16,
    pub runs: Arc<Mutex<HashMap<String, Vec<watch::Sender<bool>>>>>,
}

impl AppState {
    pub fn new(root: PathBuf, port: u16) -> Self {
        Self {
            root,
            port,
            runs: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    fn kill_runs(&self, slug: &str) {
        if let Ok(mut map) = self.runs.lock() {
            if let Some(list) = map.remove(slug) {
                for tx in list {
                    let _ = tx.send(true);
                }
            }
        }
    }
}

pub fn build_router(state: AppState) -> Router {
    Router::new().fallback(handle_request).with_state(state)
}

fn json_resp(status: StatusCode, val: Value) -> Response {
    let body = serde_json::to_string(&val).unwrap_or_else(|_| "{}".to_string());
    (
        status,
        [
            (header::CONTENT_TYPE, "application/json; charset=utf-8"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        body,
    )
        .into_response()
}

fn html_resp(status: StatusCode, body: String) -> Response {
    (
        status,
        [
            (header::CONTENT_TYPE, "text/html; charset=utf-8"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        body,
    )
        .into_response()
}

fn parse_query(q: Option<&str>) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let raw = match q {
        Some(s) if !s.is_empty() => s,
        _ => return map,
    };
    for pair in raw.split('&') {
        if pair.is_empty() {
            continue;
        }
        let (k, v) = match pair.split_once('=') {
            Some((a, b)) => (a, b),
            None => (pair, ""),
        };
        let dk = decode_query_part(k);
        let dv = decode_query_part(v);
        map.insert(dk, dv);
    }
    map
}

fn decode_query_part(s: &str) -> String {
    let plus_fixed = s.replace('+', " ");
    percent_encoding::percent_decode_str(&plus_fixed)
        .decode_utf8_lossy()
        .to_string()
}

fn decode_path_segment(s: &str) -> Option<String> {
    percent_encoding::percent_decode_str(s)
        .decode_utf8()
        .ok()
        .map(|c| c.to_string())
}

fn allowed_host(host: &str, port: u16) -> bool {
    let h1 = format!("127.0.0.1:{}", port);
    let h2 = format!("localhost:{}", port);
    host.eq_ignore_ascii_case(&h1) || host.eq_ignore_ascii_case(&h2)
}

async fn read_json_body(body: Body) -> Result<Value, Response> {
    let bytes = to_bytes(body, MAX_BODY)
        .await
        .map_err(|_| json_resp(StatusCode::PAYLOAD_TOO_LARGE, json!({ "error": "too_large" })))?;
    serde_json::from_slice(&bytes)
        .map_err(|_| json_resp(StatusCode::BAD_REQUEST, json!({ "error": "json" })))
}

fn home_data(root: &Path, course: Option<String>) -> Value {
    let ai_cfg = get_ai_config(root);
    let pub_ai = public_ai_config(ai_cfg.as_ref());
    let mut val = json!({
        "topics": list_topics(root),
        "models": list_models(root),
        "page": code_rev(),
        "aiModels": ai_model_settings(root),
        "aiConfigured": pub_ai.get("configured").cloned().unwrap_or(Value::Bool(false)),
        "aiProtocol": pub_ai.get("protocol").cloned().unwrap_or(Value::String("gemini".to_string())),
        "aiModel": pub_ai.get("model").cloned().unwrap_or(Value::String(String::new())),
    });
    if let Some(c) = course {
        if let Some(m) = val.as_object_mut() {
            m.insert("course".to_string(), Value::String(c));
        }
    }
    val
}

pub async fn handle_request(
    State(state): State<AppState>,
    method: Method,
    uri: Uri,
    headers: HeaderMap,
    body: Body,
) -> Response {
    let is_read = method == Method::GET || method == Method::HEAD;

    // Validate Host header against DNS rebinding
    if let Some(host_val) = headers.get(header::HOST).and_then(|v| v.to_str().ok()) {
        if !allowed_host(host_val, state.port) {
            return json_resp(StatusCode::FORBIDDEN, json!({ "error": "host" }));
        }
    } else {
        return json_resp(StatusCode::FORBIDDEN, json!({ "error": "host" }));
    }

    if !is_read {
        if let Some(origin_str) = headers.get(header::ORIGIN).and_then(|v| v.to_str().ok()) {
            let ok = Url::parse(origin_str)
                .ok()
                .and_then(|u| {
                    let h = u.host_str()?;
                    let p = u.port_or_known_default()?;
                    Some(allowed_host(&format!("{}:{}", h, p), state.port))
                })
                .unwrap_or(false);
            if !ok {
                return json_resp(StatusCode::FORBIDDEN, json!({ "error": "origin" }));
            }
        }
        if method != Method::DELETE {
            let ct = headers
                .get(header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .unwrap_or("");
            if !ct.starts_with("application/json") {
                return json_resp(StatusCode::UNSUPPORTED_MEDIA_TYPE, json!({ "error": "type" }));
            }
        }
    }

    let path = uri.path();
    let query = parse_query(uri.query());

    if path == "/__vl" {
        return json_resp(
            StatusCode::OK,
            json!({
                "app": APP_ID,
                "pid": std::process::id(),
                "code": code_rev(),
                "runtime": "tauri",
            }),
        );
    }

    if is_read {
        if let Some(rel) = path.strip_prefix("/_vendor/") {
            return serve_static_asset("vendor", rel);
        }
        if let Some(rel) = path.strip_prefix("/_ui/") {
            return serve_static_asset("src/ui", rel);
        }
    }

    let parts: Vec<&str> = path.split('/').filter(|s| !s.is_empty()).collect();
    if parts.is_empty() {
        return html_resp(StatusCode::OK, render_home(&home_data(&state.root, None)));
    }

    if parts[0] == "_course" && parts.len() == 2 && is_read {
        if !path.ends_with('/') {
            let loc = format!("{}/", path);
            return redirect_resp(&loc);
        }
        let id = match decode_path_segment(parts[1]) {
            Some(s) => s,
            None => return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" })),
        };
        return html_resp(StatusCode::OK, render_home(&home_data(&state.root, Some(id))));
    }

    if parts[0] == "api" {
        return handle_global_api(&state, method, &parts, &query, body).await;
    }

    let slug = parts[0];
    if !is_valid_slug(slug) {
        return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" }));
    }
    let dir = state.root.join(slug);
    if !dir.join("topic.json").is_file() {
        return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" }));
    }

    if parts.len() == 1 {
        if !path.ends_with('/') {
            let loc = match uri.query() {
                Some(q) if !q.is_empty() => format!("/{}/?{}", slug, q),
                _ => format!("/{}/", slug),
            };
            return redirect_resp(&loc);
        }
        return match render_topic(&dir) {
            Some(html) => html_resp(StatusCode::OK, html),
            None => json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
        };
    }

    if method == Method::GET && parts[1] == "media" && parts.len() == 3 {
        return serve_media(&dir, parts[2]);
    }
    if method == Method::GET && parts[1] == "video" && parts.len() == 2 {
        return serve_video(&dir, &headers).await;
    }
    if parts[1] != "api" || parts.len() != 3 {
        return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" }));
    }

    handle_topic_api(&state, slug, &dir, method, parts[2], &query, body).await
}

fn redirect_resp(location: &str) -> Response {
    let mut resp = StatusCode::FOUND.into_response();
    if let Ok(v) = HeaderValue::from_str(location) {
        resp.headers_mut().insert(header::LOCATION, v);
    }
    resp
}

async fn handle_global_api(
    state: &AppState,
    method: Method,
    parts: &[&str],
    query: &HashMap<String, String>,
    body: Body,
) -> Response {
    let p1 = parts.get(1).copied().unwrap_or("");
    let p2 = parts.get(2).copied().unwrap_or("");

    match (method, p1, p2) {
        (Method::GET, "home", "") => json_resp(StatusCode::OK, home_data(&state.root, None)),
        (Method::GET, "ai-config", "") => json_resp(StatusCode::OK, ai_config_payload(&state.root)),
        (Method::POST, "ai-config", "") => {
            let input = match read_json_body(body).await {
                Ok(v) => v,
                Err(r) => return r,
            };
            let save_as_new = input
                .get("saveAsNew")
                .and_then(|v| v.as_bool())
                .unwrap_or(false);
            let profile_id = input
                .get("profileId")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim();
            let existing = if save_as_new && profile_id.is_empty() {
                None
            } else if !profile_id.is_empty() {
                get_ai_profile(&state.root, profile_id).map(|p| AiConfigFile::from(&p))
            } else {
                get_ai_config(&state.root)
            };
            let clean = match sanitize_config_input(&input, existing.as_ref()) {
                Ok(c) => c,
                Err(msg) => {
                    return json_resp(
                        StatusCode::BAD_REQUEST,
                        json!({ "error": "invalid_config", "message": msg }),
                    )
                }
            };
            let save_input = SaveProfileInput {
                profile_id: clean.profile_id,
                save_as_new: clean.save_as_new,
                name: clean.name,
                protocol: clean.protocol,
                base_url: clean.base_url,
                model: clean.model,
                api_key: clean.api_key,
                web_search: clean.web_search,
                keenable_api_key: clean.keenable_api_key,
            };
            match save_ai_profile(&state.root, save_input) {
                Ok((saved, st)) => {
                    let (active_id, profiles) = public_profiles_payload(&st);
                    let cfg = AiConfigFile::from(&saved);
                    json_resp(
                        StatusCode::OK,
                        json!({
                            "ok": true,
                            "config": public_ai_config(Some(&cfg)),
                            "activeProfileId": active_id,
                            "profiles": profiles,
                        }),
                    )
                }
                Err(msg) => json_resp(
                    StatusCode::BAD_REQUEST,
                    json!({ "error": "invalid_config", "message": msg }),
                ),
            }
        }
        (Method::POST, "ai-profiles", "activate") => {
            let input = match read_json_body(body).await {
                Ok(v) => v,
                Err(r) => return r,
            };
            let id = input.get("id").and_then(|v| v.as_str()).unwrap_or("");
            match activate_ai_profile(&state.root, id) {
                Some((active, st)) => {
                    let (active_id, profiles) = public_profiles_payload(&st);
                    let cfg = AiConfigFile::from(&active);
                    json_resp(
                        StatusCode::OK,
                        json!({
                            "ok": true,
                            "config": public_ai_config(Some(&cfg)),
                            "activeProfileId": active_id,
                            "profiles": profiles,
                        }),
                    )
                }
                None => json_resp(
                    StatusCode::NOT_FOUND,
                    json!({ "ok": false, "error": "not_found", "message": "未找到该接口方案。" }),
                ),
            }
        }
        (Method::DELETE, "ai-profiles", "") => {
            let id = query.get("id").map(|s| s.as_str()).unwrap_or("");
            match delete_ai_profile(&state.root, id) {
                Some((active, st)) => {
                    let (active_id, profiles) = public_profiles_payload(&st);
                    let cfg = active.as_ref().map(AiConfigFile::from);
                    json_resp(
                        StatusCode::OK,
                        json!({
                            "ok": true,
                            "config": public_ai_config(cfg.as_ref()),
                            "activeProfileId": active_id,
                            "profiles": profiles,
                        }),
                    )
                }
                None => json_resp(
                    StatusCode::NOT_FOUND,
                    json!({ "ok": false, "error": "not_found", "message": "未找到该接口方案。" }),
                ),
            }
        }
        (Method::POST, "ai-models", "") => {
            let input = match read_json_body(body).await {
                Ok(v) => v,
                Err(r) => return r,
            };
            match list_remote_models(&state.root, &input).await {
                Ok(models) => json_resp(StatusCode::OK, json!({ "models": models })),
                Err((code, msg)) => json_resp(
                    StatusCode::BAD_REQUEST,
                    json!({ "error": code, "message": msg }),
                ),
            }
        }
        (Method::POST, "ai-test", "") => {
            let input = match read_json_body(body).await {
                Ok(v) => v,
                Err(r) => return r,
            };
            match test_ai_connection(&state.root, &input).await {
                Ok(res) => json_resp(StatusCode::OK, res),
                Err((code, msg)) => json_resp(
                    StatusCode::BAD_REQUEST,
                    json!({ "ok": false, "error": code, "message": msg }),
                ),
            }
        }
        (Method::POST, "ai-test-search", "") => {
            let input = match read_json_body(body).await {
                Ok(v) => v,
                Err(r) => return r,
            };
            match test_keenable_search(&state.root, &input).await {
                Ok(res) => json_resp(StatusCode::OK, res),
                Err(msg) => json_resp(
                    StatusCode::BAD_REQUEST,
                    json!({ "ok": false, "error": "search_failed", "message": msg }),
                ),
            }
        }
        (Method::GET, "models", "") => json_resp(StatusCode::OK, json!({ "models": [] })),
        (Method::POST, "models", "") => {
            let input = match read_json_body(body).await {
                Ok(v) => v,
                Err(r) => return r,
            };
            match save_model_settings(&state.root, &input) {
                Ok(m) => json_resp(StatusCode::OK, json!({ "ok": true, "aiModels": m })),
                Err(_) => json_resp(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "save" })),
            }
        }
        (Method::POST, "new", "") => {
            let input = match read_json_body(body).await {
                Ok(v) => v,
                Err(r) => return r,
            };
            let q = input
                .get("q")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .trim()
                .to_string();
            if q.is_empty() || q.chars().count() > 4000 {
                return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "q" }));
            }
            let mut slug = gen_id("");
            while state.root.join(&slug).exists() {
                slug = gen_id("");
            }
            let dir = state.root.join(&slug);
            let plain: String = q.split_whitespace().collect::<Vec<_>>().join(" ");
            let title = if plain.chars().count() > 24 {
                format!("{}…", plain.chars().take(24).collect::<String>())
            } else {
                plain
            };
            let topic = json!({
                "schema": 2,
                "slug": slug,
                "title": title,
                "scope": "",
                "learner": learner(&state.root),
                "sources": [],
                "brief": "",
                "starters": [],
                "createdAt": now_iso(),
                "preparing": true,
            });
            if write_json(&dir.join("topic.json"), &topic).is_err() {
                return json_resp(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "io" }));
            }
            let _ = fs::create_dir_all(dir.join("files"));
            let root_clone = state.root.clone();
            let dir_clone = dir.clone();
            tokio::spawn(async move {
                prepare_topic(root_clone, dir_clone, q).await;
            });
            json_resp(StatusCode::OK, json!({ "slug": slug }))
        }
        (Method::DELETE, "project", "") => {
            let slug = query.get("slug").map(|s| s.as_str()).unwrap_or("");
            if !is_valid_slug(slug) {
                return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" }));
            }
            let dir = state.root.join(slug);
            if !dir.join("topic.json").is_file() {
                return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" }));
            }
            if read_json(&dir.join("topic.json"))
                .and_then(|v| v.get("course").cloned())
                .map(|c| !c.is_null())
                .unwrap_or(false)
            {
                return json_resp(StatusCode::CONFLICT, json!({ "error": "course" }));
            }
            state.kill_runs(slug);
            match trash_topic(&state.root, slug, &dir) {
                Ok(_) => json_resp(StatusCode::OK, json!({ "ok": true })),
                Err(_) => json_resp(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "io" })),
            }
        }
        _ => json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
    }
}

async fn handle_topic_api(
    state: &AppState,
    slug: &str,
    dir: &Path,
    method: Method,
    action: &str,
    query: &HashMap<String, String>,
    body: Body,
) -> Response {
    let data = dir.join("data");
    match (method, action) {
        (Method::GET, "rev") => json_resp(StatusCode::OK, compute_rev(dir)),
        (Method::GET, "topic") => {
            json_resp(StatusCode::OK, json!({ "topic": read_json(&dir.join("topic.json")) }))
        }
        (Method::GET, "doc") => {
            let p = query.get("path").map(|s| s.as_str()).unwrap_or("");
            match doc_file(&data, p) {
                Some(f) => json_resp(StatusCode::OK, json!({ "data": read_json(&f) })),
                None => json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" })),
            }
        }
        (Method::PUT, "doc") => {
            let p = query.get("path").map(|s| s.as_str()).unwrap_or("");
            let f = match doc_file(&data, p) {
                Some(f) => f,
                None => return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" })),
            };
            let val = match read_json_body(body).await {
                Ok(v) => v,
                Err(r) => return r,
            };
            if write_json(&f, &val).is_err() {
                return json_resp(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "io" }));
            }
            if p.starts_with("qa/") {
                schedule_offline_export(state.root.clone());
            }
            json_resp(StatusCode::OK, json!({ "ok": true }))
        }
        (Method::DELETE, "doc") => {
            let p = query.get("path").map(|s| s.as_str()).unwrap_or("");
            let f = match doc_file(&data, p) {
                Some(f) => f,
                None => return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" })),
            };
            if f.exists() {
                let _ = trash_doc(&state.root, slug, &data, &f);
                if p.starts_with("qa/") {
                    schedule_offline_export(state.root.clone());
                }
            }
            json_resp(StatusCode::OK, json!({ "ok": true }))
        }
        (Method::GET, "col") => {
            let col = query.get("col").map(|s| s.as_str()).unwrap_or("");
            if !COLS.contains(&col) {
                return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "col" }));
            }
            let order_by = query.get("orderBy").map(|s| s.as_str());
            json_resp(StatusCode::OK, json!({ "docs": list_col(&data, col, order_by) }))
        }
        (Method::POST, "add") => {
            let col = query.get("col").map(|s| s.as_str()).unwrap_or("");
            if !COLS.contains(&col) {
                return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "col" }));
            }
            let val = match read_json_body(body).await {
                Ok(v) => v,
                Err(r) => return r,
            };
            let id = gen_id("");
            if write_json(&data.join(col).join(format!("{}.json", id)), &val).is_err() {
                return json_resp(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "io" }));
            }
            if col == "qa" {
                schedule_offline_export(state.root.clone());
            }
            json_resp(StatusCode::OK, json!({ "id": id }))
        }
        (Method::POST, "ask") => handle_ask(state, slug, dir, body).await,
        (Method::GET, "files") => json_resp(StatusCode::OK, json!({ "files": list_files(dir) })),
        (Method::GET, "file") => {
            let name = query.get("name").map(|s| s.as_str()).unwrap_or("");
            let f = match safe_file_path(dir, name) {
                Some(f) if f.is_file() => f,
                _ => return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
            };
            let meta = match fs::metadata(&f) {
                Ok(m) => m,
                Err(_) => return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
            };
            if meta.len() > MAX_FILE_SIZE {
                return json_resp(StatusCode::PAYLOAD_TOO_LARGE, json!({ "error": "too_large" }));
            }
            let text = fs::read_to_string(&f).unwrap_or_default();
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs_f64() * 1000.0)
                .unwrap_or(0.0);
            json_resp(
                StatusCode::OK,
                json!({ "name": name, "text": text, "mtime": mtime }),
            )
        }
        _ => json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
    }
}

async fn handle_ask(state: &AppState, slug: &str, dir: &Path, body: Body) -> Response {
    let input = match read_json_body(body).await {
        Ok(v) => v,
        Err(r) => return r,
    };
    let turns = input
        .get("turns")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();
    let prompt = flatten_turns(&turns);
    if prompt.is_empty() {
        return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "turns" }));
    }
    let use_tools = input.get("tools").and_then(|v| v.as_bool()).unwrap_or(true);
    if use_tools {
        let _ = fs::create_dir_all(dir.join("files"));
    }

    let (cancel_tx, cancel_rx) = watch::channel(false);
    if let Ok(mut map) = state.runs.lock() {
        map.entry(slug.to_string()).or_default().push(cancel_tx.clone());
    }

    let (ev_tx, mut ev_rx) = mpsc::channel::<AgentEvent>(64);
    let (out_tx, out_rx) = mpsc::channel::<Result<Bytes, std::io::Error>>(64);
    let root_clone = state.root.clone();
    let slug_owned = slug.to_string();
    let runs_arc = state.runs.clone();

    tokio::spawn(async move {
        let mut cancel_rx_agent = cancel_rx.clone();
        let agent_task = tokio::spawn(async move {
            run_agent_stream(&root_clone, prompt, use_tools, cancel_rx_agent.clone(), ev_tx).await;
            let _ = cancel_rx_agent.has_changed();
        });

        loop {
            tokio::select! {
                _ = out_tx.closed() => {
                    let _ = cancel_tx.send(true);
                    break;
                }
                ev = ev_rx.recv() => {
                    let line = match ev {
                        Some(AgentEvent::Status(s)) => {
                            format!("{}\n", json!({ "status": s, "reset": true }))
                        }
                        Some(AgentEvent::Delta(d)) => {
                            format!("{}\n", json!({ "delta": d }))
                        }
                        Some(AgentEvent::Done { text, model }) => {
                            let s = format!("{}\n", json!({ "done": true, "text": text, "model": model }));
                            let _ = out_tx.send(Ok(Bytes::from(s))).await;
                            break;
                        }
                        Some(AgentEvent::Error { error, message, text }) => {
                            let s = format!("{}\n", json!({ "error": error, "message": message, "text": text }));
                            let _ = out_tx.send(Ok(Bytes::from(s))).await;
                            break;
                        }
                        None => break,
                    };
                    if out_tx.send(Ok(Bytes::from(line))).await.is_err() {
                        let _ = cancel_tx.send(true);
                        break;
                    }
                }
            }
        }
        let _ = agent_task.await;
        if let Ok(mut map) = runs_arc.lock() {
            if let Some(list) = map.get_mut(&slug_owned) {
                list.retain(|tx| !tx.is_closed());
                if list.is_empty() {
                    map.remove(&slug_owned);
                }
            }
        }
    });

    let body_stream = stream::unfold(out_rx, |mut rx| async move {
        rx.recv().await.map(|item| (item, rx))
    });
    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "application/x-ndjson; charset=utf-8"),
            (header::CACHE_CONTROL, "no-store"),
        ],
        Body::from_stream(body_stream),
    )
        .into_response()
}

fn serve_static_asset(prefix: &str, raw_rel: &str) -> Response {
    let rel = match decode_path_segment(raw_rel) {
        Some(s) => s,
        None => return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" })),
    };
    if rel.is_empty() || rel.contains('\0') {
        return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" }));
    }
    let normalized = rel.replace('\\', "/");
    let mut parts = Vec::new();
    for comp in Path::new(&normalized).components() {
        match comp {
            Component::Normal(c) => parts.push(c.to_string_lossy().to_string()),
            Component::CurDir => {}
            _ => return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" })),
        }
    }
    if parts.is_empty() {
        return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" }));
    }
    let key = format!("{}/{}", prefix, parts.join("/"));
    match get_static_asset(&key) {
        Some((mime, bytes)) => (
            StatusCode::OK,
            [
                (header::CONTENT_TYPE, mime),
                (header::CACHE_CONTROL, "no-cache"),
                (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            ],
            Bytes::from_static(bytes),
        )
            .into_response(),
        None => json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
    }
}

fn serve_media(dir: &Path, raw: &str) -> Response {
    let name = match decode_path_segment(raw) {
        Some(s) => s,
        None => return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" })),
    };
    if name.is_empty() || name.starts_with('.') || name.contains('/') || name.contains('\\') || name.contains('\0') {
        return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" }));
    }
    let ext = Path::new(&name)
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        _ => return json_resp(StatusCode::BAD_REQUEST, json!({ "error": "path" })),
    };
    let path = dir.join("media").join(&name);
    match fs::read(&path) {
        Ok(bytes) => (
            StatusCode::OK,
            [
                (header::CONTENT_TYPE, mime),
                (header::CACHE_CONTROL, "max-age=3600"),
                (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            ],
            bytes,
        )
            .into_response(),
        Err(_) => json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
    }
}

fn parse_range(raw: &str, total: u64) -> Option<(u64, u64)> {
    let s = raw.trim().strip_prefix("bytes=")?;
    let (a, b) = s.split_once('-')?;
    if a.is_empty() && b.is_empty() {
        return None;
    }
    if a.is_empty() {
        let suffix: u64 = b.parse().ok()?;
        let start = total.saturating_sub(suffix);
        return Some((start, total.saturating_sub(1)));
    }
    let start: u64 = a.parse().ok()?;
    let end = if b.is_empty() {
        total.saturating_sub(1)
    } else {
        b.parse::<u64>().ok()?.min(total.saturating_sub(1))
    };
    if start >= total || start > end {
        return None;
    }
    Some((start, end))
}

async fn serve_video(dir: &Path, headers: &HeaderMap) -> Response {
    let fpath = match read_json(&dir.join("topic.json"))
        .and_then(|v| v.pointer("/course/video").and_then(|x| x.as_str()).map(|s| s.to_string()))
    {
        Some(p) if !p.is_empty() => PathBuf::from(p),
        _ => return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
    };
    let meta = match tokio::fs::metadata(&fpath).await {
        Ok(m) if m.is_file() => m,
        _ => return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
    };
    let total = meta.len();
    let mime = if fpath
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.eq_ignore_ascii_case("webm"))
        .unwrap_or(false)
    {
        "video/webm"
    } else {
        "video/mp4"
    };

    let (status, start, end) = match headers.get(header::RANGE).and_then(|v| v.to_str().ok()) {
        Some(raw) if raw.trim().starts_with("bytes=") => match parse_range(raw, total) {
            Some((s, e)) => (StatusCode::PARTIAL_CONTENT, s, e),
            None => {
                let mut resp = StatusCode::RANGE_NOT_SATISFIABLE.into_response();
                if let Ok(v) = HeaderValue::from_str(&format!("bytes */{}", total)) {
                    resp.headers_mut().insert(header::CONTENT_RANGE, v);
                }
                return resp;
            }
        },
        _ => (StatusCode::OK, 0, total.saturating_sub(1)),
    };

    let len = if total == 0 { 0 } else { end - start + 1 };
    let mut file = match tokio::fs::File::open(&fpath).await {
        Ok(f) => f,
        Err(_) => return json_resp(StatusCode::NOT_FOUND, json!({ "error": "not_found" })),
    };
    if start > 0 && file.seek(SeekFrom::Start(start)).await.is_err() {
        return json_resp(StatusCode::INTERNAL_SERVER_ERROR, json!({ "error": "io" }));
    }

    let (tx, rx) = mpsc::channel::<Result<Bytes, std::io::Error>>(16);
    tokio::spawn(async move {
        let mut remaining = len;
        let mut buf = vec![0u8; 64 * 1024];
        while remaining > 0 {
            let to_read = (buf.len() as u64).min(remaining) as usize;
            match file.read(&mut buf[..to_read]).await {
                Ok(0) => break,
                Ok(n) => {
                    remaining -= n as u64;
                    if tx.send(Ok(Bytes::copy_from_slice(&buf[..n]))).await.is_err() {
                        break;
                    }
                }
                Err(e) => {
                    let _ = tx.send(Err(e)).await;
                    break;
                }
            }
        }
    });

    let body = Body::from_stream(stream::unfold(rx, |mut r| async move {
        r.recv().await.map(|item| (item, r))
    }));
    let mut resp = Response::new(body);
    *resp.status_mut() = status;
    let h = resp.headers_mut();
    h.insert(header::CONTENT_TYPE, HeaderValue::from_static(mime));
    h.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    if let Ok(v) = HeaderValue::from_str(&len.to_string()) {
        h.insert(header::CONTENT_LENGTH, v);
    }
    if status == StatusCode::PARTIAL_CONTENT {
        if let Ok(v) = HeaderValue::from_str(&format!("bytes {}-{}/{}", start, end, total)) {
            h.insert(header::CONTENT_RANGE, v);
        }
    }
    resp
}

fn file_mtime_ms(p: &Path) -> f64 {
    fs::metadata(p)
        .ok()
        .and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_secs_f64() * 1000.0)
        .unwrap_or(0.0)
}

fn compute_rev(dir: &Path) -> Value {
    let files = list_files(dir);
    let newest = files
        .first()
        .and_then(|v| v.get("mtime").and_then(|m| m.as_f64()))
        .unwrap_or(0.0);
    let mut docs = Map::new();
    for col in COLS {
        let col_dir = dir.join("data").join(col);
        let entries = match fs::read_dir(col_dir) {
            Ok(e) => e,
            Err(_) => continue,
        };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.ends_with(".json") {
                let id = name.trim_end_matches(".json");
                docs.insert(
                    format!("{}/{}", col, id),
                    Value::from(file_mtime_ms(&entry.path())),
                );
            }
        }
    }
    json!({
        "page": code_rev(),
        "topic": file_mtime_ms(&dir.join("topic.json")),
        "files": format!("{}:{}", files.len(), newest),
        "docs": Value::Object(docs),
    })
}
