#!/usr/bin/env node
// Vibe Learning 入口：保留向后兼容，核心实现已拆分为 src/ 下的模块。
// 用法：
//   node serve.mjs [项目]   后台启动（打包成单文件 exe 时直接前台启动并打开浏览器）
//   node serve.mjs run      前台运行（开发、容器部署、AI Studio 预览）
//   node serve.mjs stop     关掉正在运行的服务
import './src/main.mjs';
