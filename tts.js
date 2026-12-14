/* 系统语音合成点读：点击 .tts-btn 朗读 data-tts-text（俄语），无语音库时静默失败 */
(function () {
  'use strict';
  function ensureStyle() {
    if (document.getElementById('tts-style')) return;
    var st = document.createElement('style');
    st.id = 'tts-style';
    st.textContent = '.tts-btn{border:1px solid #d8ccba;background:#fffdf8;border-radius:999px;padding:4px 12px;font-size:12.5px;font-weight:650;color:#5c4f38;cursor:pointer;line-height:1.5}' +
      '.tts-btn:hover{border-color:var(--accent,#b23a2f);color:var(--accent,#b23a2f)}';
    document.head.appendChild(st);
  }
  window.ruSpeak = function (text) {
    if (!('speechSynthesis' in window)) return false;
    try {
      var clean = String(text || '').replace(/[\[\]]/g, '').replace(/\u0301/g, '').trim();
      if (!clean) return false;
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(clean);
      u.lang = 'ru-RU';
      u.rate = 0.92;
      var voices = window.speechSynthesis.getVoices() || [];
      for (var i = 0; i < voices.length; i++) {
        if (/^ru/i.test(voices[i].lang)) { u.voice = voices[i]; break; }
      }
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.tts-btn') : null;
    if (!b) return;
    window.ruSpeak(b.getAttribute('data-tts-text') || '');
  });
  ensureStyle();
  if (window.speechSynthesis && speechSynthesis.getVoices) speechSynthesis.getVoices();
})();
