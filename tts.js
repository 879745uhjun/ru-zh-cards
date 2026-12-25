/* 点读：把真人录音（Tango 上游：词表 audio 字段，Wikimedia Commons）交给
   tango-audio.js 播放；没有录音或播放失败时用浏览器语音兜底。
   点击 .tts-btn 朗读 data-tts-text（俄语），data-audio 可直接指定录音地址。 */
(function () {
  'use strict';
  var SPEAK_TIMEOUT = 4500;
  var MAX_WAIT = 15000;
  var speakingButton;
  var active = null;
  var seq = 0;
  var fallbackTimer = 0;
  var maxTimer = 0;

  function clearTimers() {
    if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = 0; }
    if (maxTimer) { clearTimeout(maxTimer); maxTimer = 0; }
  }
  function iconOf(button) { return button ? button.querySelector('[data-icon]') : null; }
  function setSpeaking(button) {
    if (speakingButton) {
      speakingButton.classList.remove('speaking');
      var old = iconOf(speakingButton);
      if (old) old.dataset.icon = 'volume-2';
    }
    speakingButton = button;
    if (button) {
      button.classList.add('speaking');
      var icon = iconOf(button);
      if (icon) icon.dataset.icon = 'audio-lines';
    }
  }
  function cleanText(text) {
    return String(text || '').replace(/[\[\]]/g, '').replace(/\u0301/g, '')
      .replace(/\s*\/\/\s*/g, ', ').replace(/\s+/g, ' ').trim();
  }
  window.speechButton = function (text, label, caption, audio) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'tts-btn';
    button.dataset.ttsText = text || '';
    if (audio) button.dataset.audio = String(audio);
    button.setAttribute('aria-label', label);
    button.innerHTML = '<span data-icon="volume-2" aria-hidden="true"></span>';
    if (caption) button.append(document.createTextNode(caption));
    return button.outerHTML;
  };

  function fallbackSpeak(clean, button) {
    if (!('speechSynthesis' in window)) return false;
    try {
      var token = ++seq;
      clearTimers();
      setSpeaking(null);
      active = { token: token, button: button, text: clean, audio: '', tangoSeq: -1, started: false };
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(clean);
      u.lang = 'ru-RU';
      u.rate = 0.92;
      var voices = window.speechSynthesis.getVoices() || [];
      for (var i = 0; i < voices.length; i++) {
        if (/^ru/i.test(voices[i].lang)) { u.voice = voices[i]; break; }
      }
      u.onstart = function () {
        if (!active || active.token !== token) return;
        active.started = true;
        setSpeaking(button);
      };
      u.onend = u.onerror = function () {
        if (!active || active.token !== token) return;
        active = null;
        setSpeaking(null);
      };
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { active = null; return false; }
  }

  window.ruSpeak = function (text, button) {
    var clean = cleanText(text);
    if (!clean) return false;
    var audio = button && button.getAttribute ? (button.getAttribute('data-audio') || '') : '';
    clearTimers();
    setSpeaking(null);
    var token = ++seq;
    active = { token: token, button: button, text: clean, audio: audio, tangoSeq: -1, started: false, fallback: false };
    if (typeof window.tangoSpeak === 'function') {
      var ok = false;
      try { ok = window.tangoSpeak(audio, clean, 'ru-RU'); } catch (e) { ok = false; }
      if (ok) {
        active.tangoSeq = window.tangoAudioSeq || 0;
        setSpeaking(button);
        if (audio) {
          /* 录音地址被墙或网络卡住时，不无限等：几秒后改用浏览器语音。 */
          fallbackTimer = setTimeout(function () {
            if (!active || active.token !== token || active.started) return;
            active.fallback = true;
            var fbOk = false;
            try { fbOk = window.tangoSpeak('', active.text, 'ru-RU'); } catch (e) { fbOk = false; }
            if (fbOk) {
              active.tangoSeq = window.tangoAudioSeq || active.tangoSeq;
            } else {
              active = null;
              fallbackSpeak(clean, button);
            }
          }, SPEAK_TIMEOUT);
        }
        maxTimer = setTimeout(function () {
          if (!active || active.token !== token || active.started) return;
          active = null;
          setSpeaking(null);
        }, MAX_WAIT);
        return true;
      }
    }
    return fallbackSpeak(clean, button);
  };

  window.addEventListener('tangoaudio', function (e) {
    if (!active) return;
    var d = (e && e.detail) || {};
    if (typeof d.seq === 'number' && active.tangoSeq >= 0 && d.seq !== active.tangoSeq) return;
    if (d.state === 'playing') {
      active.started = true;
      clearTimers();
      setSpeaking(active.button);
    } else if (d.state === 'ended') {
      clearTimers();
      active = null;
      setSpeaking(null);
    }
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.tts-btn') : null;
    if (!b) return;
    window.ruSpeak(b.getAttribute('data-tts-text') || '', b);
  });
  if (window.speechSynthesis && speechSynthesis.getVoices) speechSynthesis.getVoices();
})();
