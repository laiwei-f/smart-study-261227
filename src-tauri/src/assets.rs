pub const HOME_HTML: &str = include_str!("../../home.html");
pub const TEMPLATE_HTML: &str = include_str!("../../template.html");
pub const ANSWER_SPEC: &str = include_str!("../../answer-spec.md");
pub const TOPIC_SPEC: &str = include_str!("../../topic-spec.md");

pub fn get_static_asset(asset_key: &str) -> Option<(&'static str, &'static [u8])> {
    match asset_key {
        "src/ui/ai-settings.css" => Some((
            "text/css; charset=utf-8",
            include_bytes!("../../src/ui/ai-settings.css"),
        )),
        "src/ui/ai-settings.js" => Some((
            "text/javascript; charset=utf-8",
            include_bytes!("../../src/ui/ai-settings.js"),
        )),
        "vendor/marked.min.js" => Some((
            "text/javascript; charset=utf-8",
            include_bytes!("../../vendor/marked.min.js"),
        )),
        "vendor/purify.min.js" => Some((
            "text/javascript; charset=utf-8",
            include_bytes!("../../vendor/purify.min.js"),
        )),
        "vendor/katex/katex.min.css" => Some((
            "text/css; charset=utf-8",
            include_bytes!("../../vendor/katex/katex.min.css"),
        )),
        "vendor/katex/katex.min.js" => Some((
            "text/javascript; charset=utf-8",
            include_bytes!("../../vendor/katex/katex.min.js"),
        )),
        "vendor/katex/fonts/KaTeX_AMS-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_AMS-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Main-Bold.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Main-Bold.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Main-Italic.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Main-Italic.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Main-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Main-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Math-Italic.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Math-Italic.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Script-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Script-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Size1-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Size1-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Size2-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Size2-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Size3-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Size3-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Size4-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Size4-Regular.woff2"),
        )),
        "vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2" => Some((
            "font/woff2",
            include_bytes!("../../vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2"),
        )),
        _ => None,
    }
}

pub fn code_rev() -> String {
    // Stable revision for embedded release assets
    env!("CARGO_PKG_VERSION").to_string()
}
