(() => {
  'use strict';

  const PROTOCOLS = {
    gemini: {
      id: 'gemini',
      label: 'Gemini 官方格式',
      baseUrl: 'https://generativelanguage.googleapis.com',
      model: 'gemini-2.5-flash',
      keyPlaceholder: 'AIza...',
      allowEmptyKey: false,
      searchMode: 'google',
      webSearchLabel: '启用 Google 联网搜索（查最新资料更准）',
    },
    'openai-chat': {
      id: 'openai-chat',
      label: 'OpenAI 兼容格式',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4.1-mini',
      keyPlaceholder: 'sk-...',
      allowEmptyKey: true,
      searchMode: 'keenable',
      webSearchLabel: '启用 Keenable 联网搜索（先查网页再回答）',
    },
    'openai-responses': {
      id: 'openai-responses',
      label: 'OpenAI Responses',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4.1-mini',
      keyPlaceholder: 'sk-...',
      allowEmptyKey: true,
      searchMode: 'keenable',
      webSearchLabel: '启用 Keenable 联网搜索（先查网页再回答）',
    },
    anthropic: {
      id: 'anthropic',
      label: 'Anthropic 原生',
      baseUrl: 'https://api.anthropic.com',
      model: 'claude-sonnet-4-20250514',
      keyPlaceholder: 'sk-ant-...',
      allowEmptyKey: false,
      searchMode: 'keenable',
      webSearchLabel: '启用 Keenable 联网搜索（先查网页再回答）',
    },
  };

  const SLIDERS_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h13M20 12h0"/>' +
    '<circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/><circle cx="18.5" cy="12" r="2"/></svg>';
  const CLOSE_ICON =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
    '<path d="M6 6l12 12M18 6L6 18"/></svg>';
  const EYE_ICON =
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF_ICON =
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M3 3l18 18M10.6 10.6A3 3 0 0 0 13.4 13.4"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.3M6.2 6.2A17.7 17.7 0 0 0 2 12s3.6 7 10 7c1.6 0 3.1-.4 4.4-1.1"/></svg>';
  const REFRESH_ICON =
    '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>';
  const SHIELD_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 3l7 3v5c0 5-3.4 8.7-7 10-3.6-1.3-7-5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>';
  const CHECK_ICON =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const CHEV_ICON =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M6 9l6 6 6-6"/></svg>';
  const EDIT_ICON =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
  const PLUS_ICON =
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true">' +
    '<path d="M12 5v14M5 12h14"/></svg>';
  const TRASH_ICON =
    '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>';

  const PROTO_SHORT = {
    gemini: 'Gemini',
    'openai-chat': 'OpenAI',
    'openai-responses': 'Responses',
    anthropic: 'Anthropic',
  };

  const state = {
    profiles: [],
    activeProfileId: '',
    editingProfileId: '',
    isNewProfile: false,
    editingName: false,
    profileName: '',
    protocol: 'gemini',
    baseUrl: PROTOCOLS.gemini.baseUrl,
    model: PROTOCOLS.gemini.model,
    webSearch: false,
    hasKey: false,
    keyHint: '',
    hasKeenableKey: false,
    keenableKeyHint: '',
    configured: false,
    clearKey: false,
    clearKeenableKey: false,
    fetchedModels: [],
  };

  let overlay = null;
  let els = null;
  let showKey = false;
  let showKeenKey = false;
  let busy = false;
  let deleteConfirmTimer = null;
  let deleteArmed = false;

  function activeProfileName() {
    const p = state.profiles.find((item) => item.id === state.activeProfileId);
    return p ? p.name : '';
  }

  function updateIndicators(configured) {
    const name = activeProfileName();
    document.querySelectorAll('[data-ai-dot]').forEach((dot) => {
      dot.classList.toggle('ok', Boolean(configured));
      const btn = dot.closest('button');
      if (btn) {
        btn.title = configured
          ? (name ? '当前方案：' + name + '（点击切换或修改）' : 'AI 接口已配置（点击修改）')
          : '尚未配置 AI 接口（点击设置）';
      }
    });
  }

  function setStatus(msg, kind) {
    if (!els) return;
    els.status.textContent = msg || '';
    els.status.hidden = !msg;
    els.status.className = 'vl-ais-status' + (kind ? ' ' + kind : '');
  }

  function renderProtocol(nextProtocol, resetDefaults) {
    const spec = PROTOCOLS[nextProtocol] || PROTOCOLS.gemini;
    state.protocol = spec.id;
    els.protocols.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.proto === spec.id);
    });
    if (resetDefaults) {
      els.baseUrl.value = spec.baseUrl;
      els.model.value = spec.model;
      state.fetchedModels = [];
      renderModelOptions();
    }
    els.keyHintOpt.hidden = !spec.allowEmptyKey;
    els.apiKey.placeholder = spec.keyPlaceholder;
    els.searchWrap.hidden = false;
    els.searchWrap.classList.toggle('plain', spec.searchMode === 'google');
    els.searchText.textContent = spec.webSearchLabel;
    updateKeenablePanel();
    renderKeyMeta();
  }

  function updateKeenablePanel() {
    const spec = PROTOCOLS[state.protocol] || PROTOCOLS.gemini;
    const showPanel = spec.searchMode === 'keenable' && els.search.checked;
    els.keenPanel.hidden = !showPanel;
    if (!showPanel) setSearchStatus('', '');
  }

  function setSearchStatus(msg, kind) {
    els.searchStatus.textContent = msg || '';
    els.searchStatus.hidden = !msg;
    els.searchStatus.className = 'vl-ais-search-status' + (kind ? ' ' + kind : '');
  }

  function renderKeyMeta() {
    if (state.hasKey && !state.clearKey) {
      els.keyMeta.hidden = false;
      els.keyMetaText.textContent = '已保存密钥 ' + (state.keyHint || '****') + '（留空则保持不变）';
    } else if (state.clearKey) {
      els.keyMeta.hidden = false;
      els.keyMetaText.textContent = '保存后将清除已保存的密钥';
    } else {
      els.keyMeta.hidden = true;
    }

    if (state.hasKeenableKey && !state.clearKeenableKey) {
      els.keenKeyMeta.hidden = false;
      els.keenKeyMetaText.textContent = '已保存 Keenable 密钥 ' + (state.keenableKeyHint || '****') + '（留空则保持不变）';
    } else if (state.clearKeenableKey) {
      els.keenKeyMeta.hidden = false;
      els.keenKeyMetaText.textContent = '保存后将清除 Keenable 密钥，改用免 Key 公共接口';
    } else {
      els.keenKeyMeta.hidden = true;
    }
  }

  function resetDeleteConfirm() {
    deleteArmed = false;
    if (deleteConfirmTimer) {
      clearTimeout(deleteConfirmTimer);
      deleteConfirmTimer = null;
    }
    if (els && els.delProfileBtn) {
      els.delProfileBtn.innerHTML = TRASH_ICON;
      els.delProfileBtn.classList.remove('confirm');
      els.delProfileBtn.title = '删除当前方案';
      els.delProfileBtn.setAttribute('aria-label', '删除当前方案');
    }
  }

  function renderProfilesUI() {
    if (!els) return;
    const list = state.profiles || [];
    const sel = els.profileSelect;
    sel.replaceChildren();
    if (!list.length && !state.isNewProfile) {
      sel.add(new Option('暂无已保存方案（保存后自动添加）', ''));
      sel.disabled = true;
    } else {
      sel.disabled = false;
      for (const p of list) {
        const tag = PROTO_SHORT[p.protocol] || '';
        const displayName = !state.isNewProfile && p.id === state.editingProfileId && state.profileName.trim()
          ? state.profileName.trim()
          : p.name;
        const text = tag ? displayName + ' · ' + tag : displayName;
        sel.add(new Option(text, p.id));
      }
      if (state.isNewProfile) {
        sel.add(new Option('新建方案…', '__new__'));
        sel.value = '__new__';
      } else {
        sel.value = list.some((p) => p.id === state.editingProfileId) ? state.editingProfileId : (state.activeProfileId || list[0]?.id || '');
      }
    }
    els.profileCount.textContent = list.length ? String(list.length) : '';
    els.profileCount.hidden = !list.length;
    els.profileHint.hidden = !state.isNewProfile;
    const showNameRow = state.isNewProfile || state.editingName;
    els.nameRow.hidden = !showNameRow;
    els.profileName.value = state.profileName || '';
    els.profileName.placeholder = state.isNewProfile ? '输入新方案名称（如：DeepSeek）' : '输入方案名称';
    els.nameDoneBtn.textContent = state.isNewProfile ? '取消' : '完成';
    els.renameProfileBtn.hidden = state.isNewProfile || !list.length;
    els.renameProfileBtn.classList.toggle('active', !state.isNewProfile && state.editingName);
    els.delProfileBtn.hidden = state.isNewProfile || !list.length;
    els.newProfileBtn.classList.toggle('active', state.isNewProfile);
    els.newProfileBtn.title = state.isNewProfile ? '取消新建' : '新建方案';
    els.newProfileBtn.setAttribute('aria-label', state.isNewProfile ? '取消新建' : '新建方案');
  }

  function renderModelOptions() {
    const list = state.fetchedModels || [];
    if (!list.length) {
      els.modelSelect.hidden = true;
      return;
    }
    els.modelSelect.replaceChildren(new Option('从已获取的 ' + list.length + ' 个模型中选择…', ''));
    for (const name of list) {
      els.modelSelect.add(new Option(name, name));
    }
    els.modelSelect.value = list.includes(els.model.value.trim()) ? els.model.value.trim() : '';
    els.modelSelect.hidden = false;
  }

  function ensureModal() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.className = 'vl-ais-overlay';
    overlay.hidden = true;
    overlay.innerHTML =
      '<div class="vl-ais-dialog" role="dialog" aria-modal="true" aria-labelledby="vl-ais-title">' +
        '<div class="vl-ais-head">' +
          '<div class="vl-ais-title-wrap">' +
            '<span class="vl-ais-badge">' + SLIDERS_ICON + '</span>' +
            '<h2 class="vl-ais-title" id="vl-ais-title">AI 接口设置</h2>' +
          '</div>' +
          '<button type="button" class="vl-ais-close" data-ais-close aria-label="关闭">' + CLOSE_ICON + '</button>' +
        '</div>' +
        '<form class="vl-ais-body" id="vl-ais-form" autocomplete="off">' +
          '<div class="vl-ais-profile-section">' +
            '<div class="vl-ais-profile-head">' +
              '<label class="vl-ais-label" for="vl-ais-profile-select">配置方案<span class="vl-ais-profile-count" data-ais-profile-count hidden></span></label>' +
              '<span class="vl-ais-profile-hint" data-ais-profile-hint hidden>正在新建，填写后保存</span>' +
            '</div>' +
            '<div class="vl-ais-profile-bar">' +
              '<div class="vl-ais-select-wrap">' +
                '<select id="vl-ais-profile-select" class="vl-ais-profile-select" aria-label="选择已保存的配置方案"></select>' +
                '<span class="vl-ais-select-chev">' + CHEV_ICON + '</span>' +
              '</div>' +
              '<button type="button" class="vl-ais-icon-btn" data-ais-rename-profile title="重命名当前方案" aria-label="重命名当前方案" hidden>' + EDIT_ICON + '</button>' +
              '<button type="button" class="vl-ais-icon-btn" data-ais-new-profile title="新建方案" aria-label="新建方案">' + PLUS_ICON + '</button>' +
              '<button type="button" class="vl-ais-icon-btn danger" data-ais-del-profile title="删除当前方案" aria-label="删除当前方案" hidden>' + TRASH_ICON + '</button>' +
            '</div>' +
            '<div class="vl-ais-name-row" data-ais-name-row hidden>' +
              '<input id="vl-ais-profile-name" class="vl-ais-profile-name" type="text" maxlength="48" placeholder="输入方案名称" aria-label="方案名称" spellcheck="false">' +
              '<button type="button" class="vl-ais-name-done" data-ais-name-done>完成</button>' +
            '</div>' +
          '</div>' +
          '<div class="vl-ais-field">' +
            '<span class="vl-ais-label">接口协议</span>' +
            '<div class="vl-ais-protocols" data-ais-protocols>' +
              Object.values(PROTOCOLS).map((p) => '<button type="button" class="vl-ais-proto" data-proto="' + p.id + '">' + p.label + '</button>').join('') +
            '</div>' +
          '</div>' +
          '<div class="vl-ais-field">' +
            '<label class="vl-ais-label" for="vl-ais-key">API Key<small data-ais-key-opt hidden>（本地服务可留空）</small></label>' +
            '<div class="vl-ais-input-wrap">' +
              '<input id="vl-ais-key" class="vl-ais-input has-eye" type="password" autocomplete="new-password" spellcheck="false">' +
              '<button type="button" class="vl-ais-eye" data-ais-eye aria-label="显示或隐藏密钥">' + EYE_ICON + '</button>' +
            '</div>' +
            '<div class="vl-ais-key-meta" data-ais-key-meta hidden>' +
              '<span data-ais-key-meta-text></span>' +
              '<button type="button" class="vl-ais-key-clear" data-ais-key-clear>清除密钥</button>' +
            '</div>' +
          '</div>' +
          '<div class="vl-ais-field">' +
            '<label class="vl-ais-label" for="vl-ais-base">接口地址（Base URL）</label>' +
            '<input id="vl-ais-base" class="vl-ais-input" type="url" spellcheck="false" placeholder="https://...">' +
          '</div>' +
          '<div class="vl-ais-field">' +
            '<div class="vl-ais-label-row">' +
              '<label class="vl-ais-label" for="vl-ais-model">模型名称</label>' +
              '<button type="button" class="vl-ais-fetch-btn" data-ais-fetch>' + REFRESH_ICON + '<span>获取模型</span></button>' +
            '</div>' +
            '<input id="vl-ais-model" class="vl-ais-input" type="text" spellcheck="false">' +
            '<select class="vl-ais-model-select" data-ais-model-select hidden aria-label="选择已获取的模型"></select>' +
          '</div>' +
          '<div class="vl-ais-search-box" data-ais-search-wrap>' +
            '<label class="vl-ais-check">' +
              '<input type="checkbox" id="vl-ais-search">' +
              '<span data-ais-search-text></span>' +
            '</label>' +
            '<div class="vl-ais-keen-panel" data-ais-keen-panel hidden>' +
              '<div class="vl-ais-keen-head">' +
                '<label for="vl-ais-keen-key">Keenable API Key<small>（留空则走免 Key 公共接口）</small></label>' +
                '<button type="button" class="vl-ais-fetch-btn" data-ais-test-search>' + CHECK_ICON + '<span>测试搜索</span></button>' +
              '</div>' +
              '<div class="vl-ais-input-wrap">' +
                '<input id="vl-ais-keen-key" class="vl-ais-input has-eye" type="password" placeholder="可选：keen_..." autocomplete="new-password" spellcheck="false">' +
                '<button type="button" class="vl-ais-eye" data-ais-keen-eye aria-label="显示或隐藏 Keenable 密钥">' + EYE_ICON + '</button>' +
              '</div>' +
              '<div class="vl-ais-key-meta" data-ais-keen-meta hidden>' +
                '<span data-ais-keen-meta-text></span>' +
                '<button type="button" class="vl-ais-key-clear" data-ais-keen-clear>清除密钥</button>' +
              '</div>' +
              '<p class="vl-ais-search-status" data-ais-search-status role="status" hidden></p>' +
            '</div>' +
          '</div>' +
          '<div class="vl-ais-note">' +
            SHIELD_ICON +
            '<span>密钥仅保存在你本机，请求由本机服务直接转发至你配置的模型接口。</span>' +
          '</div>' +
          '<p class="vl-ais-status" data-ais-status role="status" hidden></p>' +
        '</form>' +
        '<div class="vl-ais-foot">' +
          '<button type="button" class="vl-ais-btn" data-ais-test>' + CHECK_ICON + '<span>测试连接</span></button>' +
          '<div class="vl-ais-foot-right">' +
            '<button type="button" class="vl-ais-btn" data-ais-close>取消</button>' +
            '<button type="submit" form="vl-ais-form" class="vl-ais-btn primary" data-ais-save>保存设置</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);

    els = {
      form: overlay.querySelector('#vl-ais-form'),
      profileSelect: overlay.querySelector('#vl-ais-profile-select'),
      profileCount: overlay.querySelector('[data-ais-profile-count]'),
      profileHint: overlay.querySelector('[data-ais-profile-hint]'),
      nameRow: overlay.querySelector('[data-ais-name-row]'),
      profileName: overlay.querySelector('#vl-ais-profile-name'),
      nameDoneBtn: overlay.querySelector('[data-ais-name-done]'),
      renameProfileBtn: overlay.querySelector('[data-ais-rename-profile]'),
      newProfileBtn: overlay.querySelector('[data-ais-new-profile]'),
      delProfileBtn: overlay.querySelector('[data-ais-del-profile]'),
      protocols: overlay.querySelector('[data-ais-protocols]'),
      apiKey: overlay.querySelector('#vl-ais-key'),
      keyHintOpt: overlay.querySelector('[data-ais-key-opt]'),
      eyeBtn: overlay.querySelector('[data-ais-eye]'),
      keyMeta: overlay.querySelector('[data-ais-key-meta]'),
      keyMetaText: overlay.querySelector('[data-ais-key-meta-text]'),
      keyClear: overlay.querySelector('[data-ais-key-clear]'),
      baseUrl: overlay.querySelector('#vl-ais-base'),
      model: overlay.querySelector('#vl-ais-model'),
      fetchBtn: overlay.querySelector('[data-ais-fetch]'),
      modelSelect: overlay.querySelector('[data-ais-model-select]'),
      searchWrap: overlay.querySelector('[data-ais-search-wrap]'),
      search: overlay.querySelector('#vl-ais-search'),
      searchText: overlay.querySelector('[data-ais-search-text]'),
      keenPanel: overlay.querySelector('[data-ais-keen-panel]'),
      keenKey: overlay.querySelector('#vl-ais-keen-key'),
      keenEye: overlay.querySelector('[data-ais-keen-eye]'),
      keenKeyMeta: overlay.querySelector('[data-ais-keen-meta]'),
      keenKeyMetaText: overlay.querySelector('[data-ais-keen-meta-text]'),
      keenKeyClear: overlay.querySelector('[data-ais-keen-clear]'),
      testSearchBtn: overlay.querySelector('[data-ais-test-search]'),
      searchStatus: overlay.querySelector('[data-ais-search-status]'),
      status: overlay.querySelector('[data-ais-status]'),
      testBtn: overlay.querySelector('[data-ais-test]'),
      saveBtn: overlay.querySelector('[data-ais-save]'),
    };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay || e.target.closest('[data-ais-close]')) close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay && !overlay.hidden) close();
    });
    const cancelNewProfile = () => {
      const active = state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0] || null;
      state.isNewProfile = false;
      state.editingName = false;
      if (active) {
        applyRemoteConfig(active);
        syncFormFromState();
      } else {
        renderProfilesUI();
      }
      setStatus('', '');
    };
    els.profileSelect.addEventListener('change', () => {
      const id = els.profileSelect.value;
      resetDeleteConfirm();
      if (!id || id === '__new__') return;
      state.editingName = false;
      switchProfile(id);
    });
    els.profileName.addEventListener('input', () => {
      state.profileName = els.profileName.value;
    });
    els.profileName.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !state.isNewProfile) {
        e.preventDefault();
        state.editingName = false;
        renderProfilesUI();
      }
    });
    els.nameDoneBtn.addEventListener('click', () => {
      if (state.isNewProfile) {
        cancelNewProfile();
      } else {
        state.editingName = false;
        renderProfilesUI();
      }
    });
    els.renameProfileBtn.addEventListener('click', () => {
      resetDeleteConfirm();
      state.editingName = !state.editingName;
      renderProfilesUI();
      if (state.editingName) {
        els.profileName.focus();
        els.profileName.select();
      }
    });
    els.newProfileBtn.addEventListener('click', () => {
      resetDeleteConfirm();
      if (state.isNewProfile) {
        cancelNewProfile();
        return;
      }
      beginNewProfile();
    });
    els.delProfileBtn.addEventListener('click', () => {
      if (!deleteArmed) {
        deleteArmed = true;
        els.delProfileBtn.textContent = '确认删除';
        els.delProfileBtn.classList.add('confirm');
        els.delProfileBtn.title = '再次点击确认删除';
        els.delProfileBtn.setAttribute('aria-label', '再次点击确认删除');
        deleteConfirmTimer = setTimeout(resetDeleteConfirm, 4000);
        return;
      }
      resetDeleteConfirm();
      deleteCurrentProfile();
    });
    els.protocols.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-proto]');
      if (!btn || btn.dataset.proto === state.protocol) return;
      renderProtocol(btn.dataset.proto, true);
      setStatus('', '');
    });
    els.eyeBtn.addEventListener('click', () => {
      showKey = !showKey;
      els.apiKey.type = showKey ? 'text' : 'password';
      els.eyeBtn.innerHTML = showKey ? EYE_OFF_ICON : EYE_ICON;
    });
    els.keenEye.addEventListener('click', () => {
      showKeenKey = !showKeenKey;
      els.keenKey.type = showKeenKey ? 'text' : 'password';
      els.keenEye.innerHTML = showKeenKey ? EYE_OFF_ICON : EYE_ICON;
    });
    els.keyClear.addEventListener('click', () => {
      state.clearKey = true;
      els.apiKey.value = '';
      renderKeyMeta();
    });
    els.keenKeyClear.addEventListener('click', () => {
      state.clearKeenableKey = true;
      els.keenKey.value = '';
      renderKeyMeta();
    });
    els.apiKey.addEventListener('input', () => {
      if (els.apiKey.value.trim()) state.clearKey = false;
      renderKeyMeta();
    });
    els.keenKey.addEventListener('input', () => {
      if (els.keenKey.value.trim()) state.clearKeenableKey = false;
      renderKeyMeta();
    });
    els.search.addEventListener('change', updateKeenablePanel);
    els.modelSelect.addEventListener('change', () => {
      if (els.modelSelect.value) els.model.value = els.modelSelect.value;
    });
    els.fetchBtn.addEventListener('click', fetchModels);
    els.testSearchBtn.addEventListener('click', testSearch);
    els.testBtn.addEventListener('click', testConnection);
    els.form.addEventListener('submit', (e) => {
      e.preventDefault();
      saveConfig();
    });
  }

  function syncFormFromState() {
    if (!els) return;
    showKey = false;
    showKeenKey = false;
    els.apiKey.type = 'password';
    els.apiKey.value = '';
    els.eyeBtn.innerHTML = EYE_ICON;
    els.keenKey.type = 'password';
    els.keenKey.value = '';
    els.keenEye.innerHTML = EYE_ICON;
    els.search.checked = state.webSearch;
    state.fetchedModels = [];
    renderProtocol(state.protocol, false);
    els.baseUrl.value = state.baseUrl;
    els.model.value = state.model;
    renderProfilesUI();
    renderModelOptions();
    setSearchStatus('', '');
  }

  function beginNewProfile() {
    const spec = PROTOCOLS[state.protocol] || PROTOCOLS.gemini;
    state.isNewProfile = true;
    state.editingName = false;
    state.editingProfileId = '';
    state.profileName = '';
    state.baseUrl = spec.baseUrl;
    state.model = spec.model;
    state.webSearch = false;
    state.hasKey = false;
    state.keyHint = '';
    state.hasKeenableKey = false;
    state.keenableKeyHint = '';
    state.clearKey = false;
    state.clearKeenableKey = false;
    syncFormFromState();
    setStatus('', '');
    els.profileName.focus();
  }

  function currentPayload() {
    return {
      profileId: state.isNewProfile ? '' : state.editingProfileId,
      saveAsNew: state.isNewProfile,
      name: els.profileName.value.trim(),
      protocol: state.protocol,
      baseUrl: els.baseUrl.value.trim(),
      model: els.model.value.trim(),
      apiKey: els.apiKey.value.trim(),
      webSearch: els.search.checked,
      clearKey: state.clearKey,
      keepKey: !state.isNewProfile && !state.clearKey && !els.apiKey.value.trim(),
      keenableApiKey: els.keenKey.value.trim(),
      clearKeenableKey: state.clearKeenableKey,
      keepKeenableKey: !state.isNewProfile && !state.clearKeenableKey && !els.keenKey.value.trim(),
    };
  }

  function setBusy(flag) {
    busy = flag;
    els.profileSelect.disabled = flag || (!state.profiles.length && !state.isNewProfile);
    els.renameProfileBtn.disabled = flag;
    els.newProfileBtn.disabled = flag;
    els.delProfileBtn.disabled = flag;
    els.fetchBtn.disabled = flag;
    els.testSearchBtn.disabled = flag;
    els.testBtn.disabled = flag;
    els.saveBtn.disabled = flag;
  }

  async function switchProfile(id) {
    if (busy || !id) return;
    setBusy(true);
    setStatus('正在切换方案…', '');
    try {
      const res = await postJson('/api/ai-profiles/activate', { id });
      if (!res.ok || !res.data.ok) {
        setStatus(res.data.message || '切换方案失败。', 'err');
        renderProfilesUI();
        return;
      }
      applyProfilesResponse(res.data);
      syncFormFromState();
      updateIndicators(state.configured);
      setStatus('已切换至「' + (activeProfileName() || state.model) + '」。', 'ok');
    } catch {
      setStatus('无法连接本机服务，切换失败。', 'err');
      renderProfilesUI();
    } finally {
      setBusy(false);
    }
  }

  async function deleteCurrentProfile() {
    const id = state.editingProfileId;
    if (busy || !id) return;
    setBusy(true);
    setStatus('正在删除方案…', '');
    try {
      const r = await fetch('/api/ai-profiles?id=' + encodeURIComponent(id), { method: 'DELETE' });
      let data = {};
      try { data = await r.json(); } catch {}
      if (!r.ok || !data.ok) {
        setStatus(data.message || '删除方案失败。', 'err');
        return;
      }
      applyProfilesResponse(data);
      syncFormFromState();
      updateIndicators(state.configured);
      setStatus(state.activeProfileId ? '已删除，当前已切到「' + activeProfileName() + '」。' : '已删除该方案。', 'ok');
    } catch {
      setStatus('无法连接本机服务，删除失败。', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function testSearch() {
    if (busy) return;
    setBusy(true);
    setSearchStatus('正在测试 Keenable 搜索…', '');
    try {
      const res = await postJson('/api/ai-test-search', {
        profileId: state.isNewProfile ? '' : state.editingProfileId,
        saveAsNew: state.isNewProfile,
        keenableApiKey: els.keenKey.value.trim(),
        clearKeenableKey: state.clearKeenableKey,
      });
      if (!res.ok || !res.data.ok) {
        setSearchStatus(res.data.message || '搜索测试失败。', 'err');
        return;
      }
      const modeLabel = res.data.mode === 'key' ? 'API Key 模式' : '免 Key 公共接口';
      setSearchStatus('搜索可用（' + modeLabel + '，返回 ' + res.data.count + ' 条结果，' + res.data.latencyMs + ' ms）', 'ok');
    } catch {
      setSearchStatus('无法连接本机服务，请确认程序仍在运行。', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function postJson(url, body) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    let j = {};
    try {
      j = await r.json();
    } catch {
      j = {};
    }
    return { ok: r.ok, status: r.status, data: j };
  }

  async function fetchModels() {
    if (busy) return;
    setBusy(true);
    setStatus('正在获取可用模型列表…', '');
    try {
      const res = await postJson('/api/ai-models', currentPayload());
      if (!res.ok) {
        setStatus(res.data.message || '获取模型列表失败，请检查接口地址和密钥。', 'err');
        return;
      }
      state.fetchedModels = Array.isArray(res.data.models) ? res.data.models : [];
      renderModelOptions();
      setStatus(
        state.fetchedModels.length
          ? '已获取 ' + state.fetchedModels.length + ' 个可用模型。'
          : '接口连接成功，但没有返回可选模型。',
        state.fetchedModels.length ? 'ok' : '',
      );
    } catch {
      setStatus('无法连接本机服务，请确认程序仍在运行。', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function testConnection() {
    if (busy) return;
    setBusy(true);
    setStatus('正在测试连接…', '');
    try {
      const res = await postJson('/api/ai-test', currentPayload());
      if (!res.ok || !res.data.ok) {
        setStatus(res.data.message || '连接测试失败，请检查接口设置。', 'err');
        return;
      }
      setStatus('连接成功：' + res.data.model + '（' + res.data.latencyMs + ' ms）', 'ok');
    } catch {
      setStatus('无法连接本机服务，请确认程序仍在运行。', 'err');
    } finally {
      setBusy(false);
    }
  }

  async function saveConfig() {
    if (busy) return;
    setBusy(true);
    setStatus('正在保存…', '');
    try {
      const res = await postJson('/api/ai-config', currentPayload());
      if (!res.ok || !res.data.ok) {
        setStatus(res.data.message || '保存失败，请检查填写内容。', 'err');
        return;
      }
      applyProfilesResponse(res.data);
      syncFormFromState();
      updateIndicators(state.configured);
      setStatus('已保存方案「' + (activeProfileName() || state.model) + '」，新提问将立即使用。', 'ok');
      setTimeout(() => {
        if (overlay && !overlay.hidden) close();
      }, 650);
    } catch {
      setStatus('无法连接本机服务，保存失败。', 'err');
    } finally {
      setBusy(false);
    }
  }

  function applyProfilesResponse(data) {
    if (Array.isArray(data?.profiles)) state.profiles = data.profiles;
    if (typeof data?.activeProfileId === 'string') state.activeProfileId = data.activeProfileId;
    state.isNewProfile = false;
    state.editingName = false;
    state.editingProfileId = state.activeProfileId || '';
    const active = state.profiles.find((p) => p.id === state.activeProfileId);
    const cfg = data?.config || active || data;
    applyRemoteConfig(cfg);
  }

  function applyRemoteConfig(cfg) {
    if (!cfg) return;
    const spec = PROTOCOLS[cfg.protocol] || PROTOCOLS.gemini;
    if (typeof cfg.id === 'string' && cfg.id) state.editingProfileId = cfg.id;
    const matched = state.profiles.find((p) => p.id === state.editingProfileId);
    state.profileName = cfg.name || matched?.name || '';
    state.protocol = spec.id;
    state.baseUrl = cfg.baseUrl || spec.baseUrl;
    state.model = cfg.model || spec.model;
    state.webSearch = Boolean(cfg.webSearch);
    state.hasKey = Boolean(cfg.hasKey);
    state.keyHint = cfg.keyHint || '';
    state.hasKeenableKey = Boolean(cfg.hasKeenableKey);
    state.keenableKeyHint = cfg.keenableKeyHint || '';
    state.configured = Boolean(cfg.configured);
    state.clearKey = false;
    state.clearKeenableKey = false;
  }

  async function refreshStatus() {
    try {
      const r = await fetch('/api/ai-config', { cache: 'no-store' });
      if (!r.ok) return;
      const cfg = await r.json();
      applyProfilesResponse(cfg);
      updateIndicators(state.configured);
    } catch {
      // ignore when offline / static preview
    }
  }

  async function open() {
    ensureModal();
    resetDeleteConfirm();
    setStatus('', '');
    setSearchStatus('', '');
    overlay.hidden = false;
    await refreshStatus();
    syncFormFromState();
  }

  function close() {
    resetDeleteConfirm();
    if (overlay) overlay.hidden = true;
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-ai-settings]');
    if (!btn) return;
    e.preventDefault();
    open();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refreshStatus);
  } else {
    refreshStatus();
  }

  window.VL_AI_SETTINGS = { open, close, refreshStatus };
})();
