use chrono::{Local, SecondsFormat, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

pub const DEFAULT_LEARNER: &str =
    "没有特别说明。当他从零学起：讲真概念、真术语，每个术语紧跟一句大白话；图上的字写成完整的话，不用暗号式的缩写。";
pub const COLS: &[&str] = &["qa"];
pub const MAX_FILE_SIZE: u64 = 512 * 1024;
pub const MAX_PROFILES: usize = 30;

static SEQ: AtomicU64 = AtomicU64::new(0);

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiProfile {
    pub id: String,
    pub name: String,
    pub protocol: String,
    #[serde(rename = "baseUrl")]
    pub base_url: String,
    pub model: String,
    #[serde(rename = "apiKey", default)]
    pub api_key: String,
    #[serde(rename = "webSearch", default)]
    pub web_search: bool,
    #[serde(rename = "keenableApiKey", default)]
    pub keenable_api_key: String,
    #[serde(rename = "updatedAt", default)]
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AiProfilesState {
    #[serde(rename = "activeId", default)]
    pub active_id: String,
    #[serde(default)]
    pub profiles: Vec<AiProfile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AiConfigFile {
    pub protocol: String,
    #[serde(rename = "baseUrl")]
    pub base_url: String,
    pub model: String,
    #[serde(rename = "apiKey", default)]
    pub api_key: String,
    #[serde(rename = "webSearch", default)]
    pub web_search: bool,
    #[serde(rename = "keenableApiKey", default)]
    pub keenable_api_key: String,
    #[serde(rename = "updatedAt", default)]
    pub updated_at: String,
}

impl From<&AiProfile> for AiConfigFile {
    fn from(p: &AiProfile) -> Self {
        Self {
            protocol: p.protocol.clone(),
            base_url: p.base_url.clone(),
            model: p.model.clone(),
            api_key: p.api_key.clone(),
            web_search: p.web_search,
            keenable_api_key: p.keenable_api_key.clone(),
            updated_at: p.updated_at.clone(),
        }
    }
}

pub fn now_iso() -> String {
    Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true)
}

fn to_base36(mut n: u128) -> String {
    if n == 0 {
        return "0".to_string();
    }
    const CHARS: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";
    let mut out = Vec::new();
    while n > 0 {
        out.push(CHARS[(n % 36) as usize]);
        n /= 36;
    }
    out.reverse();
    String::from_utf8(out).unwrap_or_else(|_| "0".to_string())
}

pub fn gen_id(prefix: &str) -> String {
    let ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let seq = SEQ.fetch_add(1, Ordering::Relaxed) % 46656;
    format!("{}{}{}", prefix, to_base36(ms), to_base36(seq as u128 + 1000))
}

pub fn data_root() -> PathBuf {
    if let Ok(v) = std::env::var("VIBE_LEARNING_HOME") {
        let trimmed = v.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    if let Ok(v) = std::env::var("VISUAL_LEARNING_HOME") {
        let trimmed = v.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".vibe-learning")
}

pub fn offline_dir() -> PathBuf {
    if let Ok(v) = std::env::var("VIBE_LEARNING_EXPORT_DIR") {
        let trimmed = v.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    dirs::desktop_dir()
        .or_else(dirs::home_dir)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Vibe Learning 离线笔记")
}

pub fn is_valid_slug(s: &str) -> bool {
    let mut chars = s.chars();
    match chars.next() {
        Some(c) if c.is_ascii_lowercase() || c.is_ascii_digit() => {}
        _ => return false,
    }
    chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

pub fn is_valid_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 80
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

pub fn is_valid_profile_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 40
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

pub fn normalize_profile_name(raw: &str, fallback: &str) -> String {
    let compact: String = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    let clipped: String = compact.chars().take(48).collect();
    if clipped.is_empty() {
        let fb: String = fallback.split_whitespace().collect::<Vec<_>>().join(" ");
        let fb_clip: String = fb.chars().take(48).collect();
        if fb_clip.is_empty() {
            "默认方案".to_string()
        } else {
            fb_clip
        }
    } else {
        clipped
    }
}

pub fn read_json(path: &Path) -> Option<Value> {
    let text = fs::read_to_string(path).ok()?;
    serde_json::from_str(&text).ok()
}

pub fn write_json(path: &Path, val: &Value) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let seq = SEQ.fetch_add(1, Ordering::Relaxed);
    let pid = std::process::id();
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let tmp_name = format!(
        "{}.{}.{}.{}.tmp",
        path.file_name().and_then(|s| s.to_str()).unwrap_or("data"),
        pid,
        ts,
        seq
    );
    let tmp_path = path.with_file_name(tmp_name);
    let mut data = serde_json::to_string_pretty(val)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
    data.push('\n');
    let res = fs::write(&tmp_path, data).and_then(|_| {
        #[cfg(windows)]
        {
            if path.exists() {
                let _ = fs::remove_file(path);
            }
        }
        fs::rename(&tmp_path, path)
    });
    if res.is_err() {
        let _ = fs::remove_file(&tmp_path);
    }
    res
}

pub fn doc_file(data_dir: &Path, doc_path: &str) -> Option<PathBuf> {
    let mut parts = doc_path.split('/');
    let col = parts.next()?;
    let id = parts.next()?;
    if parts.next().is_some() {
        return None;
    }
    if !COLS.contains(&col) || !is_valid_id(id) {
        return None;
    }
    Some(data_dir.join(col).join(format!("{}.json", id)))
}

pub fn list_col(data_dir: &Path, col: &str, order_by: Option<&str>) -> Vec<Value> {
    let dir = data_dir.join(col);
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return Vec::new(),
    };
    let mut docs: Vec<(String, Value)> = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !name.ends_with(".json") {
            continue;
        }
        if let Some(val) = read_json(&entry.path()) {
            if val.is_object() {
                let id = name.trim_end_matches(".json").to_string();
                let sort_key = order_by
                    .and_then(|k| val.get(k))
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string();
                let mut obj = Map::new();
                obj.insert("id".to_string(), Value::String(id));
                obj.insert("data".to_string(), val);
                docs.push((sort_key, Value::Object(obj)));
            }
        }
    }
    if order_by.is_some() {
        docs.sort_by(|a, b| a.0.cmp(&b.0));
    }
    docs.into_iter().map(|(_, v)| v).collect()
}

pub fn list_files(topic_dir: &Path) -> Vec<Value> {
    let base = topic_dir.join("files");
    let mut items: Vec<(f64, Value)> = Vec::new();
    walk_files(&base, &base, &mut items);
    items.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    items.into_iter().map(|(_, v)| v).collect()
}

fn walk_files(base: &Path, current: &Path, out: &mut Vec<(f64, Value)>) {
    let entries = match fs::read_dir(current) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        if out.len() >= 300 {
            return;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let path = entry.path();
        if let Ok(meta) = entry.metadata() {
            if meta.is_dir() {
                walk_files(base, &path, out);
            } else if meta.is_file() {
                let rel = path
                    .strip_prefix(base)
                    .ok()
                    .map(|p| p.to_string_lossy().replace('\\', "/"))
                    .unwrap_or(name);
                let mtime_ms = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_secs_f64() * 1000.0)
                    .unwrap_or(0.0);
                let mut obj = Map::new();
                obj.insert("name".to_string(), Value::String(rel));
                obj.insert("size".to_string(), Value::from(meta.len()));
                obj.insert("mtime".to_string(), Value::from(mtime_ms));
                out.push((mtime_ms, Value::Object(obj)));
            }
        }
    }
}

pub fn safe_file_path(topic_dir: &Path, raw: &str) -> Option<PathBuf> {
    if raw.is_empty() || raw.contains('\0') {
        return None;
    }
    let normalized = raw.replace('\\', "/");
    let rel = Path::new(&normalized);
    if rel.is_absolute() {
        return None;
    }
    let mut clean = PathBuf::new();
    for comp in rel.components() {
        match comp {
            Component::Normal(c) => clean.push(c),
            Component::CurDir => {}
            _ => return None,
        }
    }
    if clean.as_os_str().is_empty() {
        return None;
    }
    Some(topic_dir.join("files").join(clean))
}

pub fn settings(root: &Path) -> Value {
    match read_json(&root.join("settings.json")) {
        Some(v) if v.is_object() => v,
        _ => Value::Object(Map::new()),
    }
}

pub fn learner(root: &Path) -> String {
    read_json(&root.join("profile.json"))
        .and_then(|v| v.get("learner").and_then(|s| s.as_str()).map(|s| s.trim().to_string()))
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| DEFAULT_LEARNER.to_string())
}

pub fn ai_model_settings(root: &Path) -> Value {
    let s = settings(root);
    let tutor = s
        .get("tutorModel")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let research = s
        .get("researchModel")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    serde_json::json!({ "tutor": tutor, "research": research })
}

pub fn save_model_settings(root: &Path, input: &Value) -> std::io::Result<Value> {
    let clean = |k: &str| {
        let s = input.get(k).and_then(|v| v.as_str()).unwrap_or("").trim();
        if s.chars().count() <= 200 {
            s.to_string()
        } else {
            String::new()
        }
    };
    let mut s = match settings(root) {
        Value::Object(m) => m,
        _ => Map::new(),
    };
    s.insert("tutorModel".to_string(), Value::String(clean("tutor")));
    s.insert("researchModel".to_string(), Value::String(clean("research")));
    write_json(&root.join("settings.json"), &Value::Object(s))?;
    Ok(ai_model_settings(root))
}

fn ai_config_file(root: &Path) -> PathBuf {
    root.join("data").join("ai_config.json")
}

fn ai_profiles_file(root: &Path) -> PathBuf {
    root.join("data").join("ai_profiles.json")
}

fn sync_active_config_file(root: &Path, active: Option<&AiProfile>) -> std::io::Result<()> {
    let path = ai_config_file(root);
    match active {
        Some(p) => {
            let cfg = AiConfigFile::from(p);
            let val = serde_json::to_value(cfg).unwrap_or(Value::Null);
            write_json(&path, &val)
        }
        None => {
            let _ = fs::remove_file(&path);
            Ok(())
        }
    }
}

pub fn get_ai_profiles_state(root: &Path) -> AiProfilesState {
    if let Some(val) = read_json(&ai_profiles_file(root)) {
        if let Ok(mut parsed) = serde_json::from_value::<AiProfilesState>(val) {
            parsed.profiles.truncate(MAX_PROFILES);
            for p in &mut parsed.profiles {
                if !is_valid_profile_id(&p.id) {
                    p.id = gen_id("p_");
                }
                p.name = normalize_profile_name(&p.name, &p.model);
                if p.updated_at.is_empty() {
                    p.updated_at = now_iso();
                }
            }
            if !parsed.profiles.iter().any(|p| p.id == parsed.active_id) {
                parsed.active_id = parsed
                    .profiles
                    .first()
                    .map(|p| p.id.clone())
                    .unwrap_or_default();
            }
            return parsed;
        }
    }
    if let Some(legacy_val) = read_json(&ai_config_file(root)) {
        if let Ok(legacy) = serde_json::from_value::<AiConfigFile>(legacy_val) {
            let migrated = AiProfile {
                id: gen_id("p_"),
                name: normalize_profile_name(&legacy.model, "默认方案"),
                protocol: legacy.protocol,
                base_url: legacy.base_url,
                model: legacy.model,
                api_key: legacy.api_key,
                web_search: legacy.web_search,
                keenable_api_key: legacy.keenable_api_key,
                updated_at: if legacy.updated_at.is_empty() {
                    now_iso()
                } else {
                    legacy.updated_at
                },
            };
            let state = AiProfilesState {
                active_id: migrated.id.clone(),
                profiles: vec![migrated],
            };
            if let Ok(v) = serde_json::to_value(&state) {
                let _ = write_json(&ai_profiles_file(root), &v);
            }
            return state;
        }
    }
    AiProfilesState::default()
}

pub fn get_ai_profile(root: &Path, id: &str) -> Option<AiProfile> {
    if !is_valid_profile_id(id) {
        return None;
    }
    get_ai_profiles_state(root)
        .profiles
        .into_iter()
        .find(|p| p.id == id)
}

pub fn get_ai_config(root: &Path) -> Option<AiConfigFile> {
    if let Some(val) = read_json(&ai_config_file(root)) {
        if let Ok(cfg) = serde_json::from_value::<AiConfigFile>(val) {
            return Some(cfg);
        }
    }
    let st = get_ai_profiles_state(root);
    st.profiles
        .iter()
        .find(|p| p.id == st.active_id)
        .map(AiConfigFile::from)
}

pub struct SaveProfileInput {
    pub profile_id: String,
    pub save_as_new: bool,
    pub name: String,
    pub protocol: String,
    pub base_url: String,
    pub model: String,
    pub api_key: String,
    pub web_search: bool,
    pub keenable_api_key: String,
}

pub fn save_ai_profile(
    root: &Path,
    input: SaveProfileInput,
) -> Result<(AiProfile, AiProfilesState), String> {
    let mut state = get_ai_profiles_state(root);
    let now = now_iso();
    let idx = if is_valid_profile_id(&input.profile_id) && !input.save_as_new {
        state.profiles.iter().position(|p| p.id == input.profile_id)
    } else {
        None
    };

    let saved = if let Some(i) = idx {
        let fallback_name = state.profiles[i].name.clone();
        let prof = AiProfile {
            id: state.profiles[i].id.clone(),
            name: normalize_profile_name(&input.name, &fallback_name),
            protocol: input.protocol,
            base_url: input.base_url,
            model: input.model,
            api_key: input.api_key,
            web_search: input.web_search,
            keenable_api_key: input.keenable_api_key,
            updated_at: now,
        };
        state.profiles[i] = prof.clone();
        prof
    } else {
        if state.profiles.len() >= MAX_PROFILES {
            return Err("最多可保存 30 个接口方案，请先删除不再使用的方案。".to_string());
        }
        let prof = AiProfile {
            id: gen_id("p_"),
            name: normalize_profile_name(&input.name, &input.model),
            protocol: input.protocol,
            base_url: input.base_url,
            model: input.model,
            api_key: input.api_key,
            web_search: input.web_search,
            keenable_api_key: input.keenable_api_key,
            updated_at: now,
        };
        state.profiles.push(prof.clone());
        prof
    };

    state.active_id = saved.id.clone();
    let v = serde_json::to_value(&state).map_err(|e| e.to_string())?;
    write_json(&ai_profiles_file(root), &v).map_err(|e| e.to_string())?;
    sync_active_config_file(root, Some(&saved)).map_err(|e| e.to_string())?;
    Ok((saved, state))
}

pub fn activate_ai_profile(
    root: &Path,
    id: &str,
) -> Option<(AiProfile, AiProfilesState)> {
    if !is_valid_profile_id(id) {
        return None;
    }
    let mut state = get_ai_profiles_state(root);
    let target = state.profiles.iter().find(|p| p.id == id)?.clone();
    state.active_id = target.id.clone();
    let v = serde_json::to_value(&state).ok()?;
    write_json(&ai_profiles_file(root), &v).ok()?;
    sync_active_config_file(root, Some(&target)).ok()?;
    Some((target, state))
}

pub fn delete_ai_profile(
    root: &Path,
    id: &str,
) -> Option<(Option<AiProfile>, AiProfilesState)> {
    if !is_valid_profile_id(id) {
        return None;
    }
    let mut state = get_ai_profiles_state(root);
    let idx = state.profiles.iter().position(|p| p.id == id)?;
    state.profiles.remove(idx);
    if state.active_id == id {
        state.active_id = state
            .profiles
            .first()
            .map(|p| p.id.clone())
            .unwrap_or_default();
    }
    let active = state
        .profiles
        .iter()
        .find(|p| p.id == state.active_id)
        .cloned();
    let v = serde_json::to_value(&state).ok()?;
    write_json(&ai_profiles_file(root), &v).ok()?;
    sync_active_config_file(root, active.as_ref()).ok()?;
    Some((active, state))
}

fn unique_dest(target: PathBuf) -> PathBuf {
    if !target.exists() {
        return target;
    }
    let ext = target
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e))
        .unwrap_or_default();
    let stem = target
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("item")
        .to_string();
    let parent = target.parent().unwrap_or_else(|| Path::new("."));
    for n in 1..10000 {
        let candidate = parent.join(format!("{}-{}{}", stem, n, ext));
        if !candidate.exists() {
            return candidate;
        }
    }
    target
}

pub fn trash_doc(root: &Path, slug: &str, data_dir: &Path, file: &Path) -> std::io::Result<()> {
    if !file.exists() {
        return Ok(());
    }
    let rel = file.strip_prefix(data_dir).unwrap_or(file);
    let to = unique_dest(root.join("_deleted").join(format!("{}-备注", slug)).join(rel));
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::rename(file, to)
}

pub fn trash_topic(root: &Path, slug: &str, dir: &Path) -> std::io::Result<PathBuf> {
    let stamp = Local::now().format("%Y-%m-%d-%H%M%S").to_string();
    let to = unique_dest(root.join("_deleted").join(format!("{}-{}", stamp, slug)));
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::rename(dir, &to)?;
    Ok(to)
}
