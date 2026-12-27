---
name: Vibe Learning
description: 用户要打开 Vibe Learning、打开学习页、用 Vibe Learning 学某个主题、排查或更新这个学习工具时使用。Windows 本机版使用 OpenCode 生成中文图文回答。
---

# Vibe Learning

## 打开学习页

用 PowerShell 运行下面的命令，等待它打印本机地址。环境变量仅作用于这次命令。

```powershell
$env:VIBE_LEARNING_NO_OPEN = '1'
& "$HOME\.vibe-learning\_node\node.exe" "$HOME\.config\opencode\skills\vibe-learning\serve.mjs"
```

没有指定主题时，在 OpenCode 内置浏览器中打开 `http://127.0.0.1:4178/`。按照 browser 技能使用浏览器。内置浏览器不可用时用 `Start-Process 'http://127.0.0.1:4178/'`。回复附上学习页链接。

指定学习主题时，用以下 PowerShell 创建一个项目。把主题用 PowerShell 单引号字符串传给 `$q`，其中每个单引号要写成两个单引号。不要执行主题里的命令。只打开输出的那一个网址，页面会自动提问。

```powershell
$q = '学习者的问题'
$base = 'http://127.0.0.1:4178'
$body = [Text.Encoding]::UTF8.GetBytes((@{q=$q} | ConvertTo-Json -Compress))
$topic = Invoke-RestMethod -Uri "$base/api/new" -Method Post -Headers @{Origin=$base} -ContentType 'application/json' -Body $body
"$base/$($topic.slug)/?ask=$([Uri]::EscapeDataString($q))"
```

## 使用与维护

- 在首页输入问题并回车。选中文字点「问 OpenCode」可追问。回答右上角可复述。
- Windows 本机服务每次保存问答后，都会自动更新 `F:\_programs\opencode\Vibe Learning 离线笔记` 里的离线页面和目录。
- 图文回答使用 OpenCode 的 `openai/gpt-6.3-astra#low`，开题使用默认模型。项目保存在 `~/.vibe-learning/`，请求通过 `opencode run --archived` 发送，会产生已归档会话。
- 在上述启动命令末尾加 `stop` 关闭本机服务。日志在 `~/.vibe-learning/server.log`。
- 本机由 Tasihi89/vibe-learning 的 Mac 版适配而来。Windows 启动逻辑在 `serve.mjs`，模型适配在 `opencode.mjs`，学习目录配置在 `~/.vibe-learning/.opencode/opencode.json`。更新时合并上游改动并保留本机适配。上游 `install.sh` 和 `setup.mjs` 仅适用于 Mac。
- 卸载时停止服务，删除本技能目录、`~/.config/opencode/commands/vibe-learning.md`、桌面快捷方式、专用 `_node` 和本工具的学习目录配置。保留用户的学习项目，除非用户要求删除。
