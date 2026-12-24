/* 快捷键速查：页眉注入「快捷键」按钮，按 ? 打开/关闭（输入框内不触发） */
(function () {
  'use strict';
  var modal = null;
  function ensureStyle() {
    if (document.getElementById('kh-style')) return;
    var st = document.createElement('style');
    st.id = 'kh-style';
    st.textContent = '.kh-back{position:fixed;inset:0;z-index:130;background:rgba(43,36,28,.42);display:flex;align-items:center;justify-content:center;padding:18px}' +
      '.kh-card{width:min(440px,100%);max-height:min(82dvh,640px);overflow:auto;background:#fffdf8;border:1px solid #d8ccba;border-radius:18px;box-shadow:0 22px 50px rgba(31,42,56,.28);padding:20px 22px}' +
      '.kh-card h2{font-size:17px;margin:0 0 4px}' +
      '.kh-sub{font-size:12px;color:#8a7a5f;margin-bottom:12px}' +
      '.kh-row{display:flex;align-items:center;gap:10px;padding:7px 0;border-top:1px solid #f0e7d2;font-size:13.5px}' +
      '.kh-row:first-of-type{border-top:0}' +
      '.kh-kbd{flex:0 0 auto;min-width:64px;text-align:center;font:600 12px "Segoe UI",sans-serif;background:#f5efdf;border:1px solid #ddd2bd;border-bottom-width:2px;border-radius:8px;padding:3px 8px;color:#5c4f38}' +
      '.kh-close{margin-top:16px;width:100%;min-height:44px;border:0;border-radius:12px;background:var(--accent,#b23a2f);color:#fff;font-size:14.5px;font-weight:650;cursor:pointer}';
    document.head.appendChild(st);
  }
  function row(k, desc) {
    return '<div class="kh-row"><span class="kh-kbd">' + k + '</span><span>' + desc + '</span></div>';
  }
  function build() {
    ensureStyle();
    var phrase = document.body.classList.contains('phrase-page');
    var html = '<h2>键盘快捷键</h2><div class="kh-sub">输入框里打字时快捷键不生效；按 ? 随时打开本页。</div>';
    html += row('空格', '显示 / 隐藏答案');
    html += row('← →', '上一张 / 下一张');
    html += row('1 – 4', '四档评分（忘了 / 模糊 / 记得 / 轻松），'+(phrase?'再按同一档可取消':'评完自动下一张'));
    if (phrase) {
      html += row('M', '标记：已掌握');
      html += row('R', '标记：需复习');
      html += row('G', '挖空模式（标记不记得的词）');
      html += row('S', '学习模式（点击单词看该词语法）');
      html += row('F', '专注模式（深色只看俄语，空格翻面）');
      html += row('F11', '全屏');
    }
    html += row('Esc', '关闭弹窗 / 退出专注');
    html += '<button type="button" class="kh-close" id="khClose">知道了</button>';
    modal = document.createElement('div');
    modal.className = 'kh-back';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '键盘快捷键');
    modal.innerHTML = '<div class="kh-card">' + html + '</div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (ev) { if (ev.target === modal) close(); });
    var btn = modal.querySelector('#khClose');
    if (btn) btn.addEventListener('click', close);
  }
  var returnFocus;
  function open() {
    returnFocus = document.activeElement;
    if (!modal) build();
    modal.style.display = '';
    modal.querySelector('#khClose').focus();
  }
  function close() {
    modal.style.display = 'none';
    if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
  }
  function isTyping(e) {
    var t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }
  document.addEventListener('keydown', function (e) {
    if (modal && modal.style.display !== 'none') {
      e.stopPropagation();
      if (e.key === 'Tab') e.preventDefault();
      if (e.key === 'Escape' || e.key === '?') { e.preventDefault(); close(); }
      return;
    }
    if (e.key === '?' && !isTyping(e) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      open();
    }
  }, true);
  function injectButton() {
    var host = document.querySelector('.unit-controls');
    if (!host || document.getElementById('keysHelpBtn')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'unit-btn';
    b.id = 'keysHelpBtn';
    b.setAttribute('aria-label', '键盘快捷键');
    b.innerHTML = '<span data-icon="keyboard" aria-hidden="true"></span> 快捷键';
    b.title = '键盘快捷键（?）';
    b.addEventListener('click', function () { open(); });
    host.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectButton);
  else injectButton();
})();
