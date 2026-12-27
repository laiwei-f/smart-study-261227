// 兼容入口：保留原有导出，供 check.mjs / export-offline.mjs 等脚本直接引用。
export {
  HERE,
  SLUG,
  embed,
  escapeHtml,
  renderTopic,
  renderHome,
  codeRev,
  listTopics,
  listModels,
  checkTopic,
} from './src/render.mjs';
