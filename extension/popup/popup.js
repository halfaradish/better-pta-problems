/* 更好的题目集 · 设置弹窗（构建产物，请勿直接编辑；源码见 src/popup/） */
(() => {
  // src/shared/ext.js
  function ext() {
    const g = globalThis;
    if (typeof g.browser !== "undefined" && g.browser) return g.browser;
    if (typeof g.chrome !== "undefined" && g.chrome) return g.chrome;
    return null;
  }
  function isFirefox() {
    try {
      const api = ext();
      if (!api) return false;
      if (typeof api.runtime?.getBrowserInfo === "function") return true;
      return !!api.runtime?.getManifest?.()?.browser_specific_settings?.gecko;
    } catch (_) {
      return false;
    }
  }
  function isAndroid() {
    try {
      return /Android/i.test(globalThis.navigator?.userAgent || "");
    } catch (_) {
      return false;
    }
  }
  function sendMessage(msg) {
    const api = ext();
    if (!api?.runtime?.sendMessage) return Promise.resolve(void 0);
    try {
      const ret = api.runtime.sendMessage(msg);
      return ret && typeof ret.then === "function" ? ret : Promise.resolve(ret);
    } catch (err) {
      return Promise.reject(err);
    }
  }
  var FIREFOX_DATA = {
    autoAnswer: ["websiteContent", "authenticationInfo"],
    // 邮件 payload 同时包含邮箱（PII）与题目集标题/截止时间（网站内容），两类都要同意。
    email: ["personallyIdentifyingInfo", "websiteContent"]
  };
  var HOST_ORIGINS = [
    "https://pintia.cn/*",
    "https://www.pintia.cn/*",
    "https://images.ptausercontent.com/*",
    "https://opencode.ai/*"
  ];
  async function requestDataConsent(categories) {
    if (!isFirefox() || !categories?.length) return true;
    const api = ext();
    if (typeof api?.permissions?.request !== "function") return true;
    try {
      return !!await api.permissions.request({ data_collection: categories });
    } catch (_) {
      return false;
    }
  }
  async function requestHostPermissions(origins = HOST_ORIGINS) {
    const api = ext();
    if (typeof api?.permissions?.request !== "function") return true;
    try {
      return !!await api.permissions.request({ origins });
    } catch (_) {
      return false;
    }
  }

  // src/shared/settings.js
  var REDO_MODES = ["skip", "wrong", "all"];
  var DEFAULTS = {
    enabled: true,
    // 总开关
    badge: true,
    // 卡片上的课程徽章
    countdown: true,
    // 截止倒计时（仅剩 ≤7 天时显示）
    separators: "--,\uFF5C,|",
    // 课程名分隔符：取首个分隔符之前的部分作为课程名
    rules: "",
    // 自定义规则，每行一条：关键词=>课程名（包含匹配，优先于自动识别）
    mergeSimilar: true,
    // 同一教师下相似课程名自动归并为同一门课
    openInNewTab: true,
    // 点开题目集在新标签页打开（绕过 PTA 的 SPA 同页跳转）
    progress: true,
    // 考试型题目集的答题状态胶囊（顶替原生「已开放」，见 content/progress.js）
    // 题目关闭提醒的两个通道（v7 起拆开）：浏览器通知零配置，邮件需自建后端。
    // 注意：v6 及以前的「启用邮件提醒」总开关（reminderEnabled）由迁移更名为 reminderEmailEnabled
    reminderBrowser: true,
    // 浏览器通知通道（纯本地；关闭即不再落盘与弹通知）
    reminderEmailEnabled: true,
    // 邮件提醒通道开关；需服务器地址与邮箱齐备才真正生效
    reminderSkipDone: true,
    // 已完成的题目集不再提醒：推送时剔除已全部提交/判分的条目（口径见 content/reminders.js）
    reminderServer: "",
    // 邮件提醒后端地址（ip:port，可加 /令牌 后缀）；空 = 邮件通道未配置
    reminderEmail: "",
    // 提醒邮件接收邮箱
    // 自动答题（实验）：入口为题目页的悬浮球面板（弹窗只留总开关），见 docs/自动答题初探.md §9
    autoAnswer: false,
    // 题目列表页显示悬浮答题球（实验功能，默认关）
    autoAnswerApiKeys: {},
    // 每个模型服务各存一把 Key（键 = PRESETS 键），切服务不互相覆盖
    autoAnswerGateway: "deepseek",
    // 悬浮面板选中的模型适配（content/autoanswer-panel.js 的 PRESETS 键）
    autoAnswerModel: "",
    // 可自填网关的模型名（OpenCode Go / 自定义）；空 = 用适配预设的默认模型
    autoAnswerBaseUrl: "",
    // 「自定义」服务的 OpenAI 兼容端点（填到 /v1；仅选自定义时用）
    autoAnswerRedo: "skip",
    // 已答题处理：skip=跳过已答；wrong=仅重做判分未通过的编码题；all=全部重做（v0.12.2 起替代布尔 autoAnswerOverwrite）
    autoAnswerImages: true,
    // 含图题作答（v0.12.4 起默认开启：默认服务 DeepSeek 的 deepseek-flash 是视觉模型，默认组合开箱即用；非视觉模型会逐题报错，用户可关）
    autoAnswerLanguage: "",
    // 编程题固定语言（exams 接口白名单的编译器 id）；空 = 跟随各题编辑器当前语言
    autoAnswerConcurrency: 3,
    // 编码题并发作答路数（1–6，默认 3）：同时向模型发起的请求数；收题/提交仍是串行页面操作
    settingsVersion: 0
    // 0 = 旧版设置；v4 起「列表/分组」不再持久化（改为按路由的会话内状态）
  };
  var SETTINGS_VERSION = 9;
  var HAS_CHROME_STORAGE = !!ext()?.storage?.sync;
  function needsMigration(raw) {
    return (raw?.settingsVersion || 0) < SETTINGS_VERSION;
  }
  function migrate(raw) {
    const s = { ...DEFAULTS, ...raw || {} };
    if (needsMigration(s)) {
      delete s.grouped;
      if (typeof s.autoAnswerApiKey === "string" && s.autoAnswerApiKey) {
        s.autoAnswerApiKeys = { ...s.autoAnswerApiKeys || {}, [s.autoAnswerGateway || "deepseek"]: s.autoAnswerApiKey };
      }
      delete s.autoAnswerApiKey;
      s.reminderEmailEnabled = typeof raw?.reminderEnabled === "boolean" ? raw.reminderEnabled : s.reminderEmailEnabled !== false;
      delete s.reminderEnabled;
      s.autoAnswerRedo = typeof raw?.autoAnswerOverwrite === "boolean" ? raw.autoAnswerOverwrite ? "all" : "skip" : "skip";
      delete s.autoAnswerOverwrite;
      if ((s.settingsVersion || 0) < 9) s.autoAnswerImages = true;
      s.settingsVersion = SETTINGS_VERSION;
    }
    delete s.autoAnswerOverwrite;
    return s;
  }
  var storage = {
    async get() {
      try {
        if (HAS_CHROME_STORAGE) {
          const { settings } = await ext().storage.sync.get({ settings: {} });
          return { ...DEFAULTS, ...settings };
        }
      } catch (_) {
      }
      return { ...DEFAULTS, ...globalThis.__BPS_SETTINGS__ || {} };
    },
    async set(next) {
      try {
        if (HAS_CHROME_STORAGE) {
          await ext().storage.sync.set({ settings: next });
          return;
        }
      } catch (_) {
      }
      globalThis.__BPS_SETTINGS__ = next;
    }
  };
  async function loadSettings({ persistMigration = false } = {}) {
    const raw = await storage.get();
    const next = migrate(raw);
    if (persistMigration && needsMigration(raw)) await storage.set(next);
    return next;
  }
  function saveSettings(next) {
    return storage.set(next);
  }
  function unwrapExport(raw) {
    if (raw && typeof raw === "object" && !Array.isArray(raw) && raw.settings && typeof raw.settings === "object" && !Array.isArray(raw.settings)) {
      return raw.settings;
    }
    return raw;
  }
  function sanitizeSettings(raw) {
    const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const next = {};
    for (const [k, dv] of Object.entries(DEFAULTS)) {
      const v = src[k];
      if (typeof dv === "boolean") next[k] = typeof v === "boolean" ? v : dv;
      else if (k === "autoAnswerRedo") next[k] = REDO_MODES.includes(v) ? v : dv;
      else if (typeof dv === "string") next[k] = typeof v === "string" ? v : dv;
      else if (typeof dv === "number") next[k] = typeof v === "number" && Number.isFinite(v) ? v : dv;
      else if (k === "autoAnswerApiKeys") {
        const map = v && typeof v === "object" && !Array.isArray(v) ? v : {};
        next[k] = {};
        for (const [gk, gv] of Object.entries(map)) if (typeof gv === "string") next[k][gk] = gv;
      } else next[k] = v && typeof v === "object" && !Array.isArray(v) ? v : dv;
    }
    next.settingsVersion = SETTINGS_VERSION;
    return next;
  }

  // src/shared/update.js
  function normalizeVersion(v) {
    return String(v || "").trim().replace(/^v/i, "").split(/[-+]/)[0];
  }
  function compareVersions(a, b) {
    const pa = String(a || "").split(".").map((x) => parseInt(x, 10) || 0);
    const pb = String(b || "").split(".").map((x) => parseInt(x, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d < 0 ? -1 : 1;
    }
    return 0;
  }
  function pickReleaseInfo(data) {
    const version = normalizeVersion(data && (data.tag_name || data.name));
    if (!/^\d+(\.\d+)*$/.test(version)) return null;
    return {
      version,
      url: typeof data.html_url === "string" && data.html_url ? data.html_url : "",
      publishedAt: typeof data.published_at === "string" ? data.published_at : ""
    };
  }

  // src/shared/time.js
  function fmtAgoShort(ts, now = Date.now()) {
    const s = Math.round((now - ts) / 1e3);
    if (!Number.isFinite(s) || s < 0) return "";
    if (s < 60) return "\u521A\u521A";
    const min = Math.floor(s / 60);
    if (min < 60) return `${min} \u5206\u949F\u524D`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} \u5C0F\u65F6\u524D`;
    return `${Math.floor(hr / 24)} \u5929\u524D`;
  }

  // src/popup/index.js
  var $ = (id) => document.getElementById(id);
  if (isAndroid()) document.body.classList.add("is-android");
  var stored = { ...DEFAULTS };
  var hasChrome = HAS_CHROME_STORAGE;
  var PAGE_TITLES = {
    reminders: "\u9898\u76EE\u5173\u95ED\u5012\u8BA1\u65F6\u63D0\u9192",
    rules: "\u8BFE\u7A0B\u8BC6\u522B\u4E0E\u9AD8\u7EA7\u89C4\u5219",
    backup: "\u914D\u7F6E\u5BFC\u5165\u5BFC\u51FA"
  };
  var pageEls = {
    main: $("page-main"),
    reminders: $("page-reminders"),
    rules: $("page-rules"),
    backup: $("page-backup")
  };
  var pagesBox = $("pages");
  var currentPage = "main";
  var entryFocus = null;
  function syncPageHeight() {
    const el = pageEls[currentPage];
    if (el) pagesBox.style.height = el.offsetHeight + "px";
  }
  function showPage(name, { focusBack = true } = {}) {
    const next = pageEls[name] ? name : "main";
    if (next === currentPage) return;
    currentPage = next;
    const isMain = next === "main";
    $("headMain").hidden = !isMain;
    $("headPage").hidden = isMain;
    if (!isMain) $("pageTitle").textContent = PAGE_TITLES[next];
    for (const [k, el] of Object.entries(pageEls)) el.classList.toggle("is-active", k === next);
    syncPageHeight();
    if (isMain) {
      if (entryFocus && document.contains(entryFocus)) entryFocus.focus({ preventScroll: true });
    } else if (focusBack) {
      $("pageBack").focus({ preventScroll: true });
    }
  }
  for (const el of document.querySelectorAll(".entry")) {
    el.addEventListener("click", () => {
      entryFocus = el;
      showPage(el.dataset.goto);
    });
  }
  $("pageBack").addEventListener("click", () => showPage("main"));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && currentPage !== "main") {
      e.preventDefault();
      showPage("main");
    }
  });
  for (const el of Object.values(pageEls)) {
    new ResizeObserver((entries) => {
      if (entries.some((entry) => entry.target === pageEls[currentPage])) syncPageHeight();
    }).observe(el);
  }
  window.addEventListener("resize", syncPageHeight);
  pagesBox.classList.add("js-ready");
  syncPageHeight();
  var notifyDenied = false;
  function renderRemindersSummary() {
    const el = $("remindersSummary");
    if (notifyDenied && $("reminderBrowser").checked) {
      el.textContent = "\u7CFB\u7EDF\u901A\u77E5\u5DF2\u5173";
      el.classList.add("warn");
      return;
    }
    el.classList.remove("warn");
    const on = [];
    if ($("reminderBrowser").checked) on.push("\u6D4F\u89C8\u5668\u63D0\u9192");
    if ($("reminderEmailEnabled").checked && $("reminderServer").value.trim() && $("reminderEmail").value.trim()) on.push("\u90AE\u4EF6\u63D0\u9192");
    el.textContent = on.length ? on.join(" \xB7 ") : "\u4E24\u4E2A\u901A\u9053\u90FD\u5DF2\u5173\u95ED";
  }
  function renderRulesSummary() {
    const n = $("rules").value.split("\n").filter((line) => line.trim()).length;
    $("rulesSummary").textContent = n ? `${n} \u6761\u81EA\u5B9A\u4E49\u89C4\u5219` : "\u81EA\u52A8\u8BC6\u522B";
  }
  function renderEntrySummaries() {
    renderRemindersSummary();
    renderRulesSummary();
  }
  async function load() {
    stored = await loadSettings();
    for (const k of ["enabled", "badge", "countdown", "mergeSimilar", "openInNewTab", "progress"]) $(k).checked = !!stored[k];
    $("separators").value = stored.separators;
    $("rules").value = stored.rules || "";
    $("reminderBrowser").checked = stored.reminderBrowser !== false;
    $("reminderEmailEnabled").checked = stored.reminderEmailEnabled !== false;
    $("reminderSkipDone").checked = stored.reminderSkipDone !== false;
    $("reminderServer").value = stored.reminderServer || "";
    $("reminderEmail").value = stored.reminderEmail || "";
    applyReminderSwitches();
    resumeTestCooldown();
    checkNotifyPermission();
    renderEntrySummaries();
    $("autoAnswer").checked = !!stored.autoAnswer;
    if (isAndroid()) {
      const row = $("autoAnswer")?.closest(".row");
      const hint = row?.querySelector(".row-hint");
      if (hint) hint.textContent = "\u5B9E\u9A8C \xB7 \u79FB\u52A8\u7AEF\u652F\u6301\u6709\u9650";
      if (row) row.title = "\u81EA\u52A8\u7B54\u9898\u4F9D\u8D56\u9898\u76EE\u9875\u7684\u684C\u9762\u7ED3\u6784\uFF1B\u79FB\u52A8\u7AEF\u53EF\u5C1D\u8BD5\uFF0C\u82E5\u6536\u96C6\u4E0D\u5230\u9898\u578B\u6216\u7F16\u8F91\u5668\u8BF7\u6539\u7528\u684C\u9762\u7248\u3002\u5217\u8868\u589E\u5F3A\u4E0E\u63D0\u9192\u4E0D\u53D7\u5F71\u54CD\u3002";
    }
  }
  function collect() {
    return {
      enabled: $("enabled").checked,
      badge: $("badge").checked,
      countdown: $("countdown").checked,
      mergeSimilar: $("mergeSimilar").checked,
      openInNewTab: $("openInNewTab").checked,
      progress: $("progress").checked,
      separators: $("separators").value.trim() || DEFAULTS.separators,
      rules: $("rules").value.trim(),
      reminderBrowser: $("reminderBrowser").checked,
      reminderEmailEnabled: $("reminderEmailEnabled").checked,
      reminderSkipDone: $("reminderSkipDone").checked,
      reminderServer: $("reminderServer").value.trim(),
      reminderEmail: $("reminderEmail").value.trim(),
      autoAnswer: $("autoAnswer").checked
    };
  }
  async function save() {
    if (!hasChrome) return;
    const fresh = await loadSettings();
    await saveSettings({ ...fresh, ...collect(), settingsVersion: Math.max(fresh.settingsVersion || 0, SETTINGS_VERSION) });
  }
  var TEST_COOLDOWN_MS = 60 * 1e3;
  var testCooldownUntil = 0;
  var countdownTimer = null;
  var testBusy = false;
  var notifyBusy = false;
  function applyReminderSwitches() {
    const emailOn = $("reminderEmailEnabled").checked;
    const anyOn = emailOn || $("reminderBrowser").checked;
    $("reminderSkipDone").disabled = !anyOn;
    $("reminderServer").disabled = !emailOn;
    $("reminderEmail").disabled = !emailOn;
    $("testReminder").disabled = !emailOn || Date.now() < testCooldownUntil;
    $("testNotify").disabled = !$("reminderBrowser").checked;
  }
  function readTestSentAt() {
    try {
      const api = ext();
      if (!api?.storage?.session) return Promise.resolve(0);
      return api.storage.session.get({ testSentAt: 0 }).then((v) => v.testSentAt || 0).catch(() => 0);
    } catch (_) {
      return Promise.resolve(0);
    }
  }
  function startTestCooldown(seconds) {
    testCooldownUntil = Date.now() + seconds * 1e3;
    clearInterval(countdownTimer);
    $("testReminder").textContent = `\u51B7\u5374\u4E2D\uFF08${seconds}s\uFF09`;
    countdownTimer = setInterval(() => {
      const left = Math.ceil((testCooldownUntil - Date.now()) / 1e3);
      if (left <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        testCooldownUntil = 0;
        $("testReminder").textContent = "\u6D4B\u8BD5\u90AE\u4EF6";
        applyReminderSwitches();
      } else {
        $("testReminder").textContent = `\u51B7\u5374\u4E2D\uFF08${left}s\uFF09`;
      }
    }, 1e3);
    applyReminderSwitches();
  }
  async function resumeTestCooldown() {
    const sentAt = await readTestSentAt();
    const left = Math.ceil((sentAt + TEST_COOLDOWN_MS - Date.now()) / 1e3);
    if (left > 0) startTestCooldown(left);
  }
  async function checkNotifyPermission() {
    const state = $("notifyState");
    notifyDenied = false;
    try {
      notifyDenied = await ext()?.notifications?.getPermissionLevel?.() === "denied";
    } catch (_) {
    }
    if (notifyDenied) {
      state.textContent = "\u7CFB\u7EDF\u901A\u77E5\u5DF2\u5173";
      state.classList.add("warn");
      state.title = "\u7CFB\u7EDF\u672A\u5141\u8BB8\u6D4F\u89C8\u5668\u53D1\u9001\u901A\u77E5\uFF08\u7CFB\u7EDF\u8BBE\u7F6E\u6216\u4E13\u6CE8\u52A9\u624B\uFF09\uFF0C\u901A\u77E5\u4E0D\u4F1A\u5F39\u51FA";
    } else {
      state.textContent = "\u96F6\u914D\u7F6E \xB7 \u672C\u673A\u5F39\u7A97";
      state.classList.remove("warn");
      state.title = "\u96F6\u914D\u7F6E\uFF1A\u6570\u636E\u53EA\u7559\u5728\u672C\u673A\uFF0C\u6D4F\u89C8\u5668\u5728\u8FD0\u884C\u5C31\u80FD\u5F39\u51FA";
    }
    renderRemindersSummary();
  }
  var setStatus = (el, text, cls) => {
    el.textContent = text;
    el.className = "status" + (cls ? " " + cls : "");
  };
  var showNotifyStatus = (text, cls) => setStatus($("notifyStatus"), text, cls);
  var showReminderStatus = (text, cls) => setStatus($("reminderStatus"), text, cls);
  function sendToBackground(msg, ms = 12e3) {
    return Promise.race([
      sendMessage(msg),
      new Promise((_, reject) => setTimeout(() => reject(new Error("\u540E\u53F0\u6CA1\u6709\u54CD\u5E94\uFF0C\u8BF7\u91CD\u8BD5")), ms))
    ]);
  }
  $("testNotify").addEventListener("click", async () => {
    if (notifyBusy || $("testNotify").disabled) return;
    notifyBusy = true;
    try {
      showNotifyStatus("\u53D1\u9001\u4E2D\u2026");
      const res = await sendToBackground({ type: "BPS_NOTIFY_TEST" });
      if (res?.ok) {
        showNotifyStatus("\u5DF2\u53D1\u9001\uFF1B\u6CA1\u5F39\u6A2A\u5E45\u5C31\u53BB\u7CFB\u7EDF\u901A\u77E5\u4E2D\u5FC3\u627E", "ok");
        checkNotifyPermission();
      } else {
        showNotifyStatus("\u5931\u8D25\uFF1A" + (res?.error || "\u672A\u77E5\u9519\u8BEF"), "err");
      }
    } catch (err) {
      showNotifyStatus("\u5931\u8D25\uFF1A" + (err?.message || err), "err");
    } finally {
      notifyBusy = false;
    }
  });
  async function ensureFirefoxConsent(kinds) {
    if (!isFirefox()) return true;
    const categories = [];
    if (kinds.includes("autoAnswer")) categories.push(...FIREFOX_DATA.autoAnswer);
    if (kinds.includes("email")) categories.push(...FIREFOX_DATA.email);
    const uniq = [...new Set(categories)];
    try {
      const ok = await requestDataConsent(uniq);
      if (!ok) return false;
      if (kinds.includes("autoAnswer")) await requestHostPermissions();
      return true;
    } catch (_) {
      return false;
    }
  }
  for (const k of ["enabled", "badge", "countdown", "mergeSimilar", "openInNewTab", "progress"]) $(k).addEventListener("change", save);
  $("separators").addEventListener("input", save);
  $("rules").addEventListener("input", () => {
    save();
    renderRulesSummary();
  });
  $("reminderServer").addEventListener("input", () => {
    save();
    renderRemindersSummary();
  });
  $("reminderEmail").addEventListener("input", () => {
    save();
    renderRemindersSummary();
  });
  async function ensureEmailConsentIfActive() {
    const active = $("reminderEmailEnabled").checked && $("reminderServer").value.trim() && $("reminderEmail").value.trim();
    if (!active) return;
    if (!await ensureFirefoxConsent(["email"])) {
      showReminderStatus("\u672A\u6388\u4E88\u6570\u636E\u6536\u96C6\u6743\u9650\uFF0C\u90AE\u4EF6\u63D0\u9192\u4E0D\u4F1A\u53D1\u9001", "err");
    }
  }
  $("reminderServer").addEventListener("change", ensureEmailConsentIfActive);
  $("reminderEmail").addEventListener("change", ensureEmailConsentIfActive);
  $("reminderBrowser").addEventListener("change", () => {
    save();
    applyReminderSwitches();
    renderRemindersSummary();
  });
  $("reminderSkipDone").addEventListener("change", save);
  $("autoAnswer").addEventListener("change", async () => {
    if ($("autoAnswer").checked && !await ensureFirefoxConsent(["autoAnswer"])) {
      $("autoAnswer").checked = false;
      alert("\u672A\u6388\u4E88\u6570\u636E\u6536\u96C6\u6743\u9650\uFF0C\u81EA\u52A8\u7B54\u9898\u9762\u677F\u4FDD\u6301\u5173\u95ED\u3002\n\u53EF\u5728 Firefox \u7684\u300C\u6269\u5C55\u7BA1\u7406 \u2192 \u66F4\u597D\u7684\u9898\u76EE\u96C6 \u2192 \u6743\u9650\u548C\u6570\u636E\u300D\u91CC\u91CD\u65B0\u5F00\u542F\u3002");
      return;
    }
    save();
  });
  $("reminderEmailEnabled").addEventListener("change", async () => {
    if ($("reminderEmailEnabled").checked && !await ensureFirefoxConsent(["email"])) {
      $("reminderEmailEnabled").checked = false;
      applyReminderSwitches();
      renderRemindersSummary();
      showReminderStatus("\u672A\u6388\u4E88\u6570\u636E\u6536\u96C6\u6743\u9650\uFF0C\u90AE\u4EF6\u63D0\u9192\u4FDD\u6301\u5173\u95ED", "err");
      return;
    }
    save();
    applyReminderSwitches();
    renderRemindersSummary();
  });
  $("testReminder").addEventListener("click", async () => {
    if (testBusy || $("testReminder").disabled) return;
    testBusy = true;
    try {
      const server = $("reminderServer").value.trim();
      const email = $("reminderEmail").value.trim();
      if (!server) return showReminderStatus("\u8BF7\u5148\u586B\u5199\u670D\u52A1\u5668\u5730\u5740", "err");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showReminderStatus("\u90AE\u7BB1\u683C\u5F0F\u4E0D\u6B63\u786E", "err");
      if (!await ensureFirefoxConsent(["email"])) {
        return showReminderStatus("\u672A\u6388\u4E88\u6570\u636E\u6536\u96C6\u6743\u9650\uFF0C\u4E0D\u80FD\u53D1\u9001\u6D4B\u8BD5\u90AE\u4EF6", "err");
      }
      const sentAt = await readTestSentAt();
      const waitLeft = Math.ceil((sentAt + TEST_COOLDOWN_MS - Date.now()) / 1e3);
      if (waitLeft > 0) return showReminderStatus(`\u8BF7 ${waitLeft} \u79D2\u540E\u518D\u8BD5`, "err");
      save();
      showReminderStatus("\u53D1\u9001\u4E2D\u2026");
      try {
        await ext().storage.session.set({ testSentAt: Date.now() });
      } catch (_) {
      }
      startTestCooldown(TEST_COOLDOWN_MS / 1e3);
      const res = await sendToBackground({ type: "BPS_TEST", server, email });
      if (res?.ok) showReminderStatus("\u5DF2\u53D1\u9001\uFF0C\u8BF7\u67E5\u6536", "ok");
      else showReminderStatus("\u5931\u8D25\uFF1A" + (res?.error || "\u672A\u77E5\u9519\u8BEF"), "err");
    } catch (err) {
      showReminderStatus("\u5931\u8D25\uFF1A" + (err?.message || err), "err");
    } finally {
      testBusy = false;
    }
  });
  $("reset").addEventListener("click", async () => {
    if (!confirm("\u6062\u590D\u9ED8\u8BA4\u5C06\u628A\u5168\u90E8\u8BBE\u7F6E\u91CD\u7F6E\u4E3A\u521D\u59CB\u503C\uFF08\u542B\u5404\u670D\u52A1 API Key\uFF09\uFF0C\u786E\u5B9A\uFF1F")) return;
    if (hasChrome) await saveSettings({ ...DEFAULTS });
    load();
  });
  var backupStatus = $("backupStatus");
  var showBackup = (text, cls) => {
    backupStatus.textContent = text;
    backupStatus.className = "status" + (cls ? " " + cls : "");
  };
  $("exportSettings").addEventListener("click", async () => {
    if (!hasChrome) return showBackup("\u65E0\u6269\u5C55\u73AF\u5883\u4E0D\u53EF\u5BFC\u51FA", "err");
    try {
      const settings = await loadSettings();
      const d = /* @__PURE__ */ new Date();
      const p = (n) => String(n).padStart(2, "0");
      const payload = {
        app: "better-pta-problems",
        settingsVersion: SETTINGS_VERSION,
        exportedAt: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`,
        settings
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `better-pta-settings-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showBackup("\u5DF2\u5BFC\u51FA\uFF08\u542B API Key\uFF0C\u8BF7\u59A5\u5584\u4FDD\u7BA1\uFF09", "ok");
    } catch (err) {
      showBackup("\u5BFC\u51FA\u5931\u8D25\uFF1A" + (err?.message || err), "err");
    }
  });
  $("importSettings").addEventListener("click", () => {
    if (!hasChrome) return showBackup("\u65E0\u6269\u5C55\u73AF\u5883\u4E0D\u53EF\u5BFC\u5165", "err");
    $("importFile").click();
  });
  $("importFile").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!confirm("\u5BFC\u5165\u5C06\u8986\u76D6\u5F53\u524D\u5168\u90E8\u8BBE\u7F6E\uFF08\u542B\u5404\u670D\u52A1 API Key\uFF09\uFF0C\u786E\u5B9A\uFF1F")) return;
    try {
      const parsed = JSON.parse(await file.text());
      const next = sanitizeSettings(migrate(unwrapExport(parsed)));
      const kinds = [];
      if (next.autoAnswer) kinds.push("autoAnswer");
      if (next.reminderEmailEnabled && next.reminderServer && next.reminderEmail) kinds.push("email");
      let consentDenied = false;
      if (kinds.length && !await ensureFirefoxConsent(kinds)) {
        next.autoAnswer = false;
        next.reminderEmailEnabled = false;
        consentDenied = true;
      }
      await saveSettings(next);
      await load();
      showBackup(consentDenied ? "\u5DF2\u5BFC\u5165\uFF1B\u672A\u6388\u4E88\u6570\u636E\u6536\u96C6\u6743\u9650\uFF0C\u81EA\u52A8\u7B54\u9898/\u90AE\u4EF6\u63D0\u9192\u5DF2\u5173\u95ED" : "\u5DF2\u5BFC\u5165\u5E76\u751F\u6548", consentDenied ? "err" : "ok");
    } catch (err) {
      showBackup("\u5BFC\u5165\u5931\u8D25\uFF1A" + (err?.message || "\u6587\u4EF6\u4E0D\u662F\u6709\u6548\u7684\u914D\u7F6E"), "err");
    }
  });
  var UPDATE = {
    API: "https://api.github.com/repos/halfaradish/better-pta-problems/releases/latest",
    RELEASES: "https://github.com/halfaradish/better-pta-problems/releases",
    KEY: "bpsUpdateCache",
    TTL: 6 * 3600 * 1e3,
    TIMEOUT: 1e4
  };
  var CURRENT_VERSION = (() => {
    try {
      return ext().runtime.getManifest().version;
    } catch (_) {
      return ($("version").textContent || "").replace(/^v/, "") || "0.0.0";
    }
  })();
  var updateLatest = null;
  var updateCheckedAt = 0;
  var updateError = "";
  var updateChecking = false;
  var updateAutoBusy = false;
  function renderUpdate() {
    const value = $("updateValue");
    const spin = $("updateSpin");
    const chev = $("updateChev");
    const row = $("checkUpdate");
    const hasUpdate = !!updateLatest && compareVersions(updateLatest.version, CURRENT_VERSION) > 0;
    value.className = "row-value";
    spin.toggleAttribute("hidden", !updateChecking);
    chev.toggleAttribute("hidden", updateChecking || !!updateError || !hasUpdate);
    $("version").classList.toggle("upd", hasUpdate);
    let tip = "\u8FDE\u63A5 GitHub Releases \u68C0\u67E5\u65B0\u7248\u672C";
    if (updateChecking) {
      value.textContent = "\u68C0\u67E5\u4E2D\u2026";
    } else if (updateError) {
      value.textContent = "\u68C0\u67E5\u5931\u8D25";
      value.classList.add("warn");
      tip = `\u68C0\u67E5\u5931\u8D25\uFF1A${updateError}\uFF08\u70B9\u51FB\u91CD\u8BD5\uFF09`;
    } else if (hasUpdate) {
      value.textContent = `${updateLatest.version} \u53EF\u66F4\u65B0`;
      value.classList.add("upd");
      tip = `\u65B0\u7248\u672C v${updateLatest.version}\uFF0C\u70B9\u51FB\u6253\u5F00\u53D1\u5E03\u9875\uFF1B\u4E0B\u8F7D\u540E\u89E3\u538B\u8986\u76D6\u539F\u76EE\u5F55\u3001\u5728\u6269\u5C55\u7BA1\u7406\u9875\u5237\u65B0\u5373\u53EF\uFF0C\u8BBE\u7F6E\u4E0D\u4F1A\u4E22`;
    } else if (updateLatest) {
      value.textContent = "\u5DF2\u662F\u6700\u65B0";
      value.classList.add("ok");
      tip = `\u4E0A\u6B21\u68C0\u67E5\uFF1A${updateCheckedAt ? fmtAgoShort(updateCheckedAt) : "\u521A\u521A"}\uFF0C\u5F53\u524D\u5DF2\u662F\u6700\u65B0\u7248`;
    } else {
      value.textContent = "\u68C0\u67E5\u4E00\u4E0B";
      if (updateCheckedAt) tip = `\u4E0A\u6B21\u68C0\u67E5\uFF1A${fmtAgoShort(updateCheckedAt)}\uFF0C\u70B9\u51FB\u518D\u67E5\u4E00\u6B21`;
    }
    row.title = tip;
  }
  async function fetchLatestRelease() {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), UPDATE.TIMEOUT);
    try {
      const res = await fetch(UPDATE.API, {
        headers: { Accept: "application/vnd.github+json" },
        signal: ctl.signal
      });
      if (res.status === 404) throw new Error("\u4ED3\u5E93\u8FD8\u6CA1\u6709\u53D1\u5E03\u7248\u672C");
      if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") {
        throw new Error("GitHub \u63A5\u53E3\u9650\u6D41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5");
      }
      if (!res.ok) throw new Error("HTTP " + res.status);
      const info = pickReleaseInfo(await res.json());
      if (!info) throw new Error("\u53D1\u5E03\u6570\u636E\u65E0\u6CD5\u8BC6\u522B");
      return info;
    } catch (err) {
      if (err?.name === "AbortError") throw new Error("\u8BF7\u6C42\u8D85\u65F6\uFF0C\u8BF7\u68C0\u67E5\u7F51\u7EDC");
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  function applyUpdateResult(info) {
    updateLatest = info;
    updateCheckedAt = Date.now();
    updateError = "";
  }
  async function readUpdateCache() {
    try {
      const cache = (await ext().storage.local.get(UPDATE.KEY))[UPDATE.KEY];
      return cache && cache.current === CURRENT_VERSION ? cache : null;
    } catch (_) {
      return null;
    }
  }
  async function writeUpdateCache() {
    try {
      await ext().storage.local.set({
        [UPDATE.KEY]: { checkedAt: updateCheckedAt, latest: updateLatest, current: CURRENT_VERSION }
      });
    } catch (_) {
    }
  }
  async function manualCheck() {
    if (updateChecking) return;
    updateChecking = true;
    updateError = "";
    renderUpdate();
    try {
      applyUpdateResult(await fetchLatestRelease());
      await writeUpdateCache();
    } catch (err) {
      updateError = err?.message || String(err);
    } finally {
      updateChecking = false;
      renderUpdate();
    }
  }
  async function silentCheck() {
    if (updateAutoBusy || updateChecking) return;
    updateAutoBusy = true;
    try {
      applyUpdateResult(await fetchLatestRelease());
      await writeUpdateCache();
    } catch (_) {
      return;
    } finally {
      updateAutoBusy = false;
    }
    if (!updateChecking) renderUpdate();
  }
  async function initUpdateCheck() {
    if (isFirefox()) {
      const row = $("checkUpdate");
      if (row) row.hidden = true;
      return;
    }
    const cache = await readUpdateCache();
    if (cache) {
      updateLatest = cache.latest || null;
      updateCheckedAt = cache.checkedAt || 0;
    }
    renderUpdate();
    if (!cache || Date.now() - (cache.checkedAt || 0) > UPDATE.TTL) silentCheck();
  }
  $("checkUpdate").addEventListener("click", () => {
    if (updateChecking) return;
    if (updateLatest && compareVersions(updateLatest.version, CURRENT_VERSION) > 0) {
      const url = updateLatest.url || UPDATE.RELEASES;
      try {
        const p = ext().tabs.create({ url });
        p?.catch?.(() => window.open(url, "_blank", "noreferrer"));
      } catch (_) {
        window.open(url, "_blank", "noreferrer");
      }
      return;
    }
    manualCheck();
  });
  try {
    $("version").textContent = "v" + ext().runtime.getManifest().version;
  } catch (_) {
  }
  load();
  initUpdateCheck();
})();
