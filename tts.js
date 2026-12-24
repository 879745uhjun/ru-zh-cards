/* 系统语音合成点读：点击 .tts-btn 朗读 data-tts-text（俄语），无语音库时静默失败 */
(function () {
  'use strict';
  window.speechButton = function (text, label, caption) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'tts-btn';
    button.dataset.ttsText = text || '';
    button.setAttribute('aria-label', label);
    button.innerHTML = '<span data-icon="volume-2" aria-hidden="true"></span>';
    if (caption) button.append(document.createTextNode(caption));
    return button.outerHTML;
  };

  var speakingButton;
  function setSpeaking(button) {
    if (speakingButton) {
      speakingButton.classList.remove('speaking');
      speakingButton.querySelector('[data-icon]').dataset.icon = 'volume-2';
    }
    speakingButton = button;
    if (button) {
      button.classList.add('speaking');
      button.querySelector('[data-icon]').dataset.icon = 'audio-lines';
    }
  }
  var current;
  window.ruSpeak = function (text, button) {
    if (!('speechSynthesis' in window)) return false;
    try {
      var clean = String(text || '').replace(/[\[\]]/g, '').replace(/\u0301/g, '').trim();
      if (!clean) return false;
      current = null;
      setSpeaking(null);
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(clean);
      u.lang = 'ru-RU';
      u.rate = 0.92;
      var voices = window.speechSynthesis.getVoices() || [];
      for (var i = 0; i < voices.length; i++) {
        if (/^ru/i.test(voices[i].lang)) { u.voice = voices[i]; break; }
      }
      current = u;
      u.onstart = function () { if (current === u) setSpeaking(button); };
      u.onend = u.onerror = function () {
        if (current !== u) return;
        current = null;
        setSpeaking(null);
      };
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.tts-btn') : null;
    if (!b) return;
    window.ruSpeak(b.getAttribute('data-tts-text') || '', b);
  });
  if (window.speechSynthesis && speechSynthesis.getVoices) speechSynthesis.getVoices();
})();
