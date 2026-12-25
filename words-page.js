(function(){
  try {
    if (!localStorage.getItem('yaka-migrated-v1')) {
      Object.keys(localStorage).forEach(function (k) {
        var nk = k.indexOf('ru-zh-cards-') === 0 ? 'yaka-' + k.slice(12)
          : (k.indexOf('ru-zh-') === 0 ? 'yaka-' + k.slice(6) : null);
        if (nk && localStorage.getItem(nk) === null) localStorage.setItem(nk, localStorage.getItem(k));
      });
      localStorage.setItem('yaka-migrated-v1', '1');
    }
  } catch (e) {}
  var BOOK_PARAM = (new URLSearchParams(location.search).get('book')==='b1') ? 'b1' : ((new URLSearchParams(location.search).get('book')==='b2') ? 'b2' : 'b3');
  var BOOK = { lessons: [], items: [], bank: [] };
  var LESSONS = [];
  var ITEMS = [];
  var BANK = {};
  function initBookData() {
    BOOK = BOOK_PARAM==='b1' ? (window.RU_WORDS_B1_BOOK || {lessons:[],items:[],bank:[]}) : (BOOK_PARAM==='b2' ? (window.RU_WORDS_B2_BOOK || {lessons:[],items:[],bank:[]}) : (window.RU_WORDS_BOOK || {lessons:[],items:[],bank:[]}));
    LESSONS = BOOK.lessons || [];
    ITEMS = BOOK.items || [];
    var b = BOOK.bank || []; BANK = {};
    if (Array.isArray(b)) { b.forEach(function(x){ if(x&&x.id) BANK[x.id]=x; }); } else { BANK = b; }
  }
  var _bookPromise = null;
  function loadBookData() {
    if (_bookPromise) return _bookPromise;
    var file = BOOK_PARAM==='b1' ? 'data/words-b1-data.js' : (BOOK_PARAM==='b2' ? 'data/words-b2-data.js' : 'data/words-data.js');
    _bookPromise = new Promise(function (res) {
      var s = document.createElement('script');
      s.src = file;
      s.onload = function () { res(); };
      s.onerror = function () { res(); };
      document.head.appendChild(s);
    });
    return _bookPromise;
  }
  var FORMS = {};
  var _formsPromise = null;
  function loadFormsForBook() {
    if (_formsPromise) return _formsPromise;
    var file = BOOK_PARAM === 'b1' ? 'data/words-b1-forms.js' : (BOOK_PARAM === 'b2' ? 'data/words-b2-forms.js' : 'data/word-forms.js');
    _formsPromise = new Promise(function (res) {
      var s = document.createElement('script');
      s.src = file;
      s.onload = function () { FORMS = BOOK_PARAM === 'b1' ? (window.RU_WORDS_B1_FORMS || {}) : (BOOK_PARAM === 'b2' ? (window.RU_WORDS_B2_FORMS || {}) : (window.RU_WORDS_FORMS || {})); res(); };
      s.onerror = function () { res(); };
      document.head.appendChild(s);
    });
    return _formsPromise;
  }
  var KEY = 'yaka-unified-progress-v1';
  function loadP(){ try{ return JSON.parse(localStorage.getItem(KEY)||'{}')||{}; }catch(e){ return {}; } }
  function saveP(p){ try{ localStorage.setItem(KEY, JSON.stringify(p)); }catch(e){} }
  var GSET_KEY='yaka-settings-v1';
  function loadGSet(){ try{ return JSON.parse(localStorage.getItem(GSET_KEY)||'{}')||{}; }catch(e){ return {}; } }
  function saveGSet(patch){ try{ var s=loadGSet(); Object.keys(patch).forEach(function(k){ s[k]=patch[k]; }); localStorage.setItem(GSET_KEY, JSON.stringify(s)); }catch(e){} }
  var progress = loadP();
  var state = { lesson: (LESSONS[0]&&LESSONS[0].n)||1, index:0, show:false, scope:'lesson', shuffle:false, queue:[], _sig:'', q:'', dir:'ru2zh' };
  var POS_KEY = BOOK_PARAM==='b1' ? 'yaka-words-pos-v1-b1' : (BOOK_PARAM==='b2' ? 'yaka-words-pos-v1-b2' : 'yaka-words-pos-v1');
  function savePos(){ try{ localStorage.setItem(POS_KEY, JSON.stringify({lesson:state.lesson,index:state.index,scope:state.scope,dir:state.dir})); }catch(e){} }
  function restorePos(){ try{ var p=JSON.parse(localStorage.getItem(POS_KEY)||'null'); if(!p) return; if(LESSONS.some(function(l){return l.n===p.lesson;})) state.lesson=p.lesson; if(['lesson','due','new','dueAll'].indexOf(p.scope)!==-1) state.scope=p.scope; if(['both','ru2zh','zh2ru'].includes(p.dir)) state.dir=p.dir; if(typeof p.index==='number'&&p.index>=0) state.index=p.index; }catch(e){} }
  var gs = loadGSet();
  if(['lesson','due','new','dueAll'].indexOf(gs.scope)!==-1) state.scope = gs.scope;
  if(typeof gs.shuffle==='boolean') state.shuffle = gs.shuffle;
  if(gs.displayMode==='both'||gs.displayMode==='ru2zh'||gs.displayMode==='zh2ru') state.dir = gs.displayMode;

  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function accentize(ru){
    var s = String(ru||'');
    s = esc(s).replace(/(^|[^А-Яа-яЁё\]])\[([А-ЯЁ])\](?=[а-яё])/g, '$1$2'); /* 词首大写不标重音 */
    s = s.replace(/\[([А-Яа-яЁёA-Za-z])\]/g, function(_,ch){ return '<span class="ac">'+ch+'\u0301</span>'; });
    s = s.replace(/([А-Яа-яЁёA-Za-z])\u0301/g, '<span class="ac">$1\u0301</span>');
    return s;
  }
  function plainRu(s){ return String(s||'').replace(/\[([А-Яа-яЁё])\]/g,'$1').replace(/\u0301/g,''); }
  function lessonItems(n){ return ITEMS.filter(function(it){ return it.l===n; }); }
  function pKey(id){ return 'w:'+id; }
  function rec(id){ return progress[pKey(id)]||null; }
  function isDue(id){ var r=rec(id); return r && r.due && r.due<=Date.now() && r.g < 4; }
  function isDone(id){ var r=rec(id); return r && r.g>=3 && (!r.due || r.due>Date.now()); }
  function isNew(id){ return !rec(id); }
  function setGrade(id,g){
    var it=progress[pKey(id)]||{g:0,due:0,seen:0}; it.g=g; it.seen=(it.seen||0)+1; it.last=Date.now();
    var day=86400000; var add=[0, 10/1440, 1, 3, 14][g]||1;
    it.due=Date.now()+add*day; progress[pKey(id)]=it; saveP(progress); renderStats();
  }
  function shuffle(arr){ var a=arr.slice(); for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
  function matchesQ(it){
    if(!state.q) return true;
    var q=plainRu(state.q).toLowerCase().replace(/ё/g,'е');
    return plainRu(it.ru).toLowerCase().replace(/ё/g,'е').indexOf(q)!==-1 || String(it.zh||'').toLowerCase().indexOf(q)!==-1;
  }
  function buildQueue(){
    var list = state.scope==='dueAll' ? ITEMS.slice() : lessonItems(state.lesson);
    if(state.scope==='due') list=list.filter(function(it){ return isDue(it.id) || (rec(it.id)&&rec(it.id).g===1); });
    if(state.scope==='new') list=list.filter(function(it){ return isNew(it.id); });
    if(state.scope==='dueAll') list=list.filter(function(it){ return isDue(it.id) || (rec(it.id)&&rec(it.id).g===1); });
    list=list.filter(matchesQ);
    // Rendering a hint or switching cards must keep the same shuffled order.
    if (state.shuffle) {
      var signature = JSON.stringify(list.map(function (item) { return item.id; }));
      list = signature === state._sig ? state.queue : shuffle(list);
      state._sig = signature;
    } else {
      state._sig = '';
    }
    state.queue=list; if(!Number.isInteger(state.index)||state.index<0||state.index>=state.queue.length) state.index=0;
  }
  function renderStats(){
    var all=ITEMS, due=0, done=0, fresh=0;
    all.forEach(function(it){ if(isDone(it.id)) done++; else if(isDue(it.id) || (rec(it.id)&&rec(it.id).g===1)) due++; if(isNew(it.id)) fresh++; });
    var el=function(id){return document.getElementById(id);};
    if(el('stTotal')) el('stTotal').textContent=all.length;
    if(el('stDue')) el('stDue').textContent=due;
    if(el('stDone')) el('stDone').textContent=done;
    if(el('stNew')) el('stNew').textContent=fresh;
  }
  function renderLessons(){
    var box=document.getElementById('lessonList');
    box.innerHTML = LESSONS.map(function(l){
      var active=l.n===state.lesson?' active':'';
      var items=lessonItems(l.n); var due=items.filter(function(it){return isDue(it.id)||(rec(it.id)&&rec(it.id).g===1);}).length;
      return '<button type="button" class="w-lesson'+active+'" data-ln="'+l.n+'"><div class="w-ln">'+l.n+'</div><div style="min-width:0"><div class="w-lt">第 '+l.n+' 课</div><div class="w-lm">'+esc(l.title||'')+' · '+(l.count||items.length)+' 词'+(due?(' · <span style="color:#b23a2f">'+due+' 待复习</span>'):'')+'</div></div></button>';
    }).join('');
    box.querySelectorAll('.w-lesson').forEach(function(el){ el.addEventListener('click', function(){ state.lesson=Number(el.getAttribute('data-ln')); state.index=0; state.show=false; buildQueue(); render(); }); });
    document.getElementById('lessonCount').textContent = LESSONS.length+' 课';
  }
  function renderForms(it){
    var form = FORMS[it.id];
    if(!form) return '<p class="empty-note" style="padding:0;text-align:left">这个词条暂无变形表。</p>';
    function table(h,r){
      var head='<tr>'+h.map(function(x){return '<th>'+esc(x)+'</th>';}).join('')+'</tr>';
      var body=r.map(function(row){return '<tr>'+row.map(function(cell,i){return i===0?'<th>'+esc(cell)+'</th>':'<td class="ru">'+esc(cell)+'</td>';}).join('')+'</tr>';}).join('');
      return '<div class="formtbl-wrap"><table class="formtbl" lang="ru">'+head+body+'</table></div>';
    }
    function adjTable(r){
      var shortG=['','阳','阴','中','复'];
      return '<div class="form-adj" lang="ru">'+r.map(function(row){
        var vals=row.slice(1).map(function(cell,i){ return '<span class="fval"><i>'+shortG[i+1]+'</i>'+esc(cell)+'</span>'; }).join('');
        return '<div class="frow"><b class="fcase">'+esc(row[0])+'</b><div class="fvals">'+vals+'</div></div>';
      }).join('')+'</div>';
    }
    var isAdj = form.k === 'a';
    var html='';
    if(form.r && form.h) html += isAdj ? adjTable(form.r) : table(form.h, form.r);
    if(form.p && form.p.r && form.p.h){ html += '<div style="margin-top:10px;font-size:11px;color:#7d7367;font-weight:700;letter-spacing:.04em">过去时</div>' + table(form.p.h, form.p.r); }
    if(form.i) html += '<p style="margin-top:10px;font-size:12px;color:#7d7367">不定式/原形：<span style="font-family:var(--ru);font-size:16px;color:#1f2a38">'+esc(form.i)+'</span></p>';
    return html || '<p class="empty-note" style="padding:0;text-align:left">这个词条暂无变形表。</p>';
  }
  function renderExamples(it){
    var exIds = it.ex||[];
    if(!exIds.length) return '<p class="empty-note" style="padding:0;text-align:left">暂无例句。</p>';
    var needle = plainRu(it.ru).toLowerCase().replace(/[^а-яёa-z]/g,'');
    needle = needle.slice(0, Math.max(4, Math.floor(needle.length*0.6)));
    return exIds.slice(0,2).map(function(id){
      var ex=BANK[id]; if(!ex) return '';
      var safe=esc(String(ex.ru||''));
      if(needle && needle.length>=4){
        safe = safe.replace(/([А-Яа-яЁё\u0301A-Za-z\-]+)/g, function(w){
          var p=w.toLowerCase().replace(/[\u0301\-]/g,'');
          if(p.length<3) return w;
          return (p.indexOf(needle)!==-1 || needle.indexOf(p.slice(0,Math.min(4,p.length)))!==-1)?'<span style="color:#b23a2f;font-weight:600">'+w+'</span>':w;
        });
      }
      return '<p style="margin:0 0 10px;font-family:var(--ru);font-size:17px;line-height:1.75;color:#1f2a38"><span>'+safe+'</span>' + window.speechButton(ex.ru, '朗读例句') + '</p>';
    }).join('');
  }
  function renderWordList(){
    var box=document.getElementById('wordList'); if(!box) return;
    var list=lessonItems(state.lesson);
    var cur=state.queue[state.index];
    var cnt=document.getElementById('listCount'); if(cnt) cnt.textContent=list.length+' 词';
    box.innerHTML=list.map(function(it){
      var active=cur && cur.id===it.id;
      var dot=isDone(it.id)?'#3d7a52':(isDue(it.id)||(rec(it.id)&&rec(it.id).g===1)?'#b23a2f':'#d8cdbb');
      return '<button type="button" class="wrow'+(active?' active':'')+'" aria-current="'+(active?'true':'false')+'" data-id="'+esc(it.id)+'" style="text-align:left;width:100%;min-width:0;cursor:pointer">'
        +'<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:'+dot+';margin-right:7px;vertical-align:2px"></span><span style="font:15px/1.2 var(--ru);color:#1f2a38">'+accentize(it.ru)+'</span>'
        +'<div style="font-size:11px;color:#7d7367;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(it.zh||'')+'</div></button>';
    }).join('');
    box.querySelectorAll('.wrow').forEach(function(el){ el.addEventListener('click', function(){
      var id=el.getAttribute('data-id'); var idx=state.queue.findIndex(function(x){return x.id===id;});
      if(idx===-1){ state.scope='lesson'; var sel=document.getElementById('scopeSel'); if(sel) sel.value='lesson'; state.q=''; var qi=document.getElementById('searchInput'); if(qi) qi.value=''; buildQueue(); idx=state.queue.findIndex(function(x){return x.id===id;}); }
      if(idx!==-1){ state.index=idx; state.show=false; render(); }
    });});
  }
  function renderCardOnly(){
    var both = state.dir === 'both';
    var visible = both || state.show;
    var meaning = document.getElementById('meaning');
    if (!meaning) return;
    meaning.classList.toggle('hidden', !visible);
    meaning.title = visible ? '' : '点击显示答案';
    document.querySelector('.w-hint').innerHTML = visible
      ? '<kbd>1</kbd>–<kbd>4</kbd> 评分并下一张 · <kbd>←</kbd><kbd>→</kbd> 切换'
      : '点击答案或按 <kbd>空格</kbd> 显示答案';
    var button = document.getElementById('revealBtn');
    button.disabled = both;
    button.innerHTML = both ? '俄汉对照' : (visible ? '隐藏答案' : '显示答案') + ' <kbd>空格</kbd>';
  }
  function render(){
    renderLessons();
    buildQueue();
    var list=state.queue;
    if(!list.length){
      document.getElementById('cardBody').innerHTML='<p class="empty-note">这个范围里没有卡片。换成「本课全部 / 全部待复习」或清空搜索。</p>';
      document.getElementById('exBox').innerHTML=''; document.getElementById('formBox').innerHTML='';
      document.getElementById('counter').textContent='0 / 0'; document.getElementById('pagerPos').textContent='0 / 0';
      document.getElementById('progBar').style.width='0%'; renderWordList(); return;
    }
    if(!Number.isInteger(state.index)||state.index<0||state.index>=list.length) state.index=0;
    savePos();
    var it=list[state.index];
    var total=lessonItems(state.lesson).length;
    var lessonTitle = (LESSONS.find(function(l){return l.n===it.l;})||{}).title||'';
    document.getElementById('deckTag').textContent='第 '+it.l+' 课 · '+lessonTitle;
    document.getElementById('counter').textContent=(state.index+1)+' / '+list.length + (state.scope==='dueAll' ? '（全库待复习）' : (list.length!==total ? '（筛选自 '+total+'）' : ''));
    document.getElementById('pagerPos').textContent=(state.index+1)+' / '+list.length;
    document.getElementById('progBar').style.width=((state.index+1)/list.length*100)+'%';

    var chips=[];
    if(it.pos) chips.push(it.pos); if(it.gender) chips.push(it.gender);
    chips.push('第 '+it.l+' 课');
    var st=rec(it.id); if(st){ var labels=['','忘了','模糊','记得','轻松']; chips.push('上次：'+(labels[st.g||0]||'未评')); }
    var zh2ru = state.dir==='zh2ru';
    var frontHtml = zh2ru
      ? '<p class="w-word" style="font-family:Noto Serif SC,Songti SC,serif;font-size:42px;line-height:1.4">'+esc(it.zh||'')+'</p>'
      : '<p class="w-word">'+accentize(it.ru)+'</p>';
    var backHtml = zh2ru
      ? '<p class="w-meaning '+((state.show||state.dir==='both')?'':'hidden')+'" id="meaning" style="font-family:var(--ru);font-size:52px" title="'+(state.show?'':'点击显示俄语')+'">'+accentize(it.ru)+'</p>'
      : '<p class="w-meaning '+((state.show||state.dir==='both')?'':'hidden')+'" id="meaning" title="'+(state.show?'':'点击显示释义')+'">'+esc(it.zh||'')+'</p>';
    document.getElementById('cardBody').innerHTML =
      '<p style="margin:0 0 2px">' + window.speechButton(it.ru, '朗读单词', '朗读', it.audio) + '</p>'+
      frontHtml+
      '<div class="w-pos">'+chips.map(function(c){return '<span class="chip">'+esc(c)+'</span>';}).join('')+'</div>'+
      backHtml+
      '<p class="w-hint"></p>';
    var m=document.getElementById('meaning'); if(m) m.addEventListener('click', function(){ state.show=!state.show; renderCardOnly(); });
    renderWordList();
    document.getElementById('exBox').innerHTML = renderExamples(it);
    document.getElementById('formBox').innerHTML = renderForms(it);
    renderCardOnly();
  }
  function next(delta){ var list=state.queue; if(!list.length) return; state.index=(state.index+delta+list.length)%list.length; state.show=false; render(); }
  function grade(g){ var list=state.queue; if(!list.length) return; setGrade(list[state.index].id,g); if(state.scope==='due' || state.scope==='new' || state.scope==='dueAll'){ buildQueue(); state.show=false; render(); } else { next(1); } }

  document.getElementById('prevBtn').addEventListener('click', function(){ next(-1); });
  document.getElementById('nextBtn').addEventListener('click', function(){ next(1); });
  document.getElementById('revealBtn').addEventListener('click', function(){ state.show=!state.show; renderCardOnly(); });
  document.getElementById('scopeSel').addEventListener('change', function(e){ state.scope=e.target.value; saveGSet({scope:state.scope}); state.index=0; state.show=false; buildQueue(); render(); });
  document.getElementById('shuffleChk').addEventListener('change', function(e){ state.shuffle=e.target.checked; saveGSet({shuffle:state.shuffle}); state.index=0; state.show=false; render(); });
  var dirEl=document.getElementById('dirSel'); if(dirEl){ dirEl.addEventListener('change', function(e){ state.dir=e.target.value; saveGSet({displayMode:state.dir}); state.show=false; render(); }); }
  var railEl=document.getElementById('railChk');
  if(railEl){ railEl.checked = gs.showRail!==false; railEl.addEventListener('change', function(e){ saveGSet({showRail:e.target.checked}); document.body.classList.toggle('hide-lesson-rail', !e.target.checked); }); }
  document.body.classList.remove('hide-lesson-rail');
  var searchEl=document.getElementById('searchInput');
  if(searchEl){ searchEl.addEventListener('input', function(e){ state.q=e.target.value.trim(); state.index=0; state.show=false; render(); }); }
  document.querySelectorAll('.grade').forEach(function(btn){ btn.addEventListener('click', function(){ grade(Number(btn.getAttribute('data-g'))); }); });
  document.addEventListener('keydown', function(e){
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || window.__globalSearchActive) return;
    if (e.key === ' ' && e.target.closest('button, a')) return;
    if (e.repeat && (e.key === ' ' || /^[1-4]$/.test(e.key))) return;
    if(e.target && (e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.tagName==='SELECT'||e.target.isContentEditable)) return;
    if(e.key===' '){ e.preventDefault(); state.show=!state.show; renderCardOnly(); }
    else if(e.key==='ArrowLeft'){ next(-1); }
    else if(e.key==='ArrowRight'){ next(1); }
    else if(e.key>='1'&&e.key<='4'){ grade(Number(e.key)); }
  });

  document.querySelectorAll('.module-switch a').forEach(function(a){
    if(a.dataset.mod==='phrase') {
      if (BOOK_PARAM === 'b1') a.style.display = 'none';
      else a.href = 'index.html?deck=' + (BOOK_PARAM === 'b2' ? 'b2-1' : 'lesson1');
    }
    if (a.dataset.mod === 'words' || a.dataset.mod === 'grammar') a.href = a.dataset.mod + '.html?book=' + BOOK_PARAM;
    if (a.dataset.mod === 'trans') {
      a.href = 'translations.html?book=' + BOOK_PARAM;
      if (BOOK_PARAM !== 'b3') a.style.display = 'none';
    }
  });
  loadBookData().then(loadFormsForBook).then(function(){
    initBookData();
    restorePos();
    var wordId = new URLSearchParams(location.search).get('word');
    var target = ITEMS.find(function(item){ return item.id === wordId; });
    if (target) {
      state.scope = 'lesson';
      state.lesson = target.l;
      buildQueue();
      state.index = state.queue.indexOf(target);
    }
    document.getElementById('scopeSel').value = state.scope;
    document.getElementById('shuffleChk').checked = state.shuffle;
    dirEl.value = state.dir;
    renderStats();
    render();
  });
})();
