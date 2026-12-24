(function(){
  var GSET_KEY='ru-zh-cards-settings-v1';
  function loadGSet(){ try{ return JSON.parse(localStorage.getItem(GSET_KEY)||'{}')||{}; }catch(e){ return {}; } }
  function saveGSet(patch){ try{ var s=loadGSet(); Object.keys(patch).forEach(function(k){ s[k]=patch[k]; }); localStorage.setItem(GSET_KEY, JSON.stringify(s)); }catch(e){} }
  var _bp0 = new URLSearchParams(location.search).get('book');
  var BOOK_PARAM = (_bp0==='b1'||_bp0==='b2') ? _bp0 : 'b3';
  var GPRE = BOOK_PARAM==='b2' ? 'g2:' : (BOOK_PARAM==='b1' ? 'g1:' : 'g:');
  var UNITS = BOOK_PARAM==='b2' ? ((window.GRAMMAR_B2_BOOK && window.GRAMMAR_B2_BOOK.units) || []) : (BOOK_PARAM==='b1' ? ((window.GRAMMAR_B1_BOOK && window.GRAMMAR_B1_BOOK.units) || []) : ((window.GRAMMAR_BOOK && window.GRAMMAR_BOOK.units) || []));
  var KEY = 'ru-zh-unified-progress-v1';
  function loadP(){ try{ return JSON.parse(localStorage.getItem(KEY)||'{}')||{}; }catch(e){ return {}; } }
  function saveP(p){ try{ localStorage.setItem(KEY, JSON.stringify(p)); }catch(e){} }
  var progress = loadP();
  var state = { lesson:(UNITS[0]&&UNITS[0].n)||1, index:0, show:false, scope:'lesson', shuffle:false, dir:'both', queue:[], _sig:'', q:'' };
  var POS_KEY = BOOK_PARAM==='b2' ? 'ru-zh-grammar-pos-v1-b2' : (BOOK_PARAM==='b1' ? 'ru-zh-grammar-pos-v1-b1' : 'ru-zh-grammar-pos-v1');
  function savePos(){ try{ localStorage.setItem(POS_KEY, JSON.stringify({lesson:state.lesson,index:state.index,scope:state.scope})); }catch(e){} }
  (function restorePos(){ try{ var p=JSON.parse(localStorage.getItem(POS_KEY)||'null'); if(!p) return; if(UNITS.some(function(u){return u.n===p.lesson;})) state.lesson=p.lesson; if(['lesson','due','new','dueAll'].indexOf(p.scope)!==-1) state.scope=p.scope; if(typeof p.index==='number'&&p.index>=0) state.index=p.index; }catch(e){} })();
  var gs = loadGSet();
  if(['lesson','due','new','dueAll'].indexOf(gs.scope)!==-1) state.scope=gs.scope;
  if(typeof gs.shuffle==='boolean') state.shuffle=gs.shuffle;
  if(['both','ru2zh','zh2ru'].indexOf(gs.displayMode)!==-1) state.dir=gs.displayMode;
  var params = new URLSearchParams(location.search);
  var requested = UNITS.find(function(u){ return String(u.n) === params.get('lesson'); });
  if (requested) {
    state.lesson = requested.n;
    state.scope = 'lesson';
    var index = Number(params.get('idx'));
    var card = allCards()[index];
    buildQueue();
    state.index = card ? state.queue.findIndex(function(c){ return c._k === pKey(card, index); }) : 0;
  }
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function accent(s){ return esc(s); }
  function shuffle(a){ var x=a.slice(); for(var i=x.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=x[i]; x[i]=x[j]; x[j]=t; } return x; }
  function unit(n){ return UNITS.find(function(u){return u.n===n;})||UNITS[0]; }
  function pKey(c,i){ return GPRE + (c&&c._gi!=null ? (state.lesson+':'+c._gi) : (state.lesson+':'+i)); }
  function rec(k){ return progress[k]||null; }
  function isDue(k){ var r=rec(k); return r && r.due && r.due<=Date.now() && r.g<4; }
  function isDone(k){ var r=rec(k); return r && r.g>=3 && (!r.due || r.due>Date.now()); }
  function isNew(k){ return !rec(k); }
  function setGrade(k,g){
    var it=progress[k]||{g:0,due:0,seen:0}; it.g=g; it.seen=(it.seen||0)+1; it.last=Date.now();
    var add=[0, 10/1440, 1, 3, 14][g]||1; it.due=Date.now()+add*86400000;
    progress[k]=it; saveP(progress); renderStats();
  }
  function allCards(){ var u=unit(state.lesson); return u && u.cards ? u.cards : []; }
  function allLessonCards(n){ var u=UNITS.find(function(x){return x.n===n;}); return u && u.cards ? u.cards : []; }
  function matches(c){
    if(!state.q) return true; var q=state.q.toLowerCase();
    return String(c.full||c.q||'').toLowerCase().indexOf(q)!==-1 || String(c.zh||'').toLowerCase().indexOf(q)!==-1 || String(c.rule||'').toLowerCase().indexOf(q)!==-1;
  }
  function buildQueue(){
    var base;
    if(state.scope==='dueAll'){ base=[]; UNITS.forEach(function(u){ (u.cards||[]).forEach(function(c,i){ c._k=GPRE+u.n+':'+(c._gi!=null?c._gi:i); c._ln=u.n; base.push(c); }); }); }
    else { base = allCards().map(function(c,i){ var x={}; for(var k in c) x[k]=c[k]; x._k=pKey(c,i); x._ln=state.lesson; return x; }); }
    var list=base;
    if(state.scope==='due') list=list.filter(function(c){ return isDue(c._k)||(rec(c._k)&&rec(c._k).g===1); });
    if(state.scope==='new') list=list.filter(function(c){ return isNew(c._k); });
    if(state.scope==='dueAll') list=list.filter(function(c){ return isDue(c._k)||(rec(c._k)&&rec(c._k).g===1); });
    list=list.filter(matches);
    // Rendering a hint or switching cards must keep the same shuffled order.
    if (state.shuffle) {
      var signature = JSON.stringify(list.map(function (item) { return item._k; }));
      list = signature === state._sig ? state.queue : shuffle(list);
      state._sig = signature;
    } else {
      state._sig = '';
    }
    state.queue=list; if(!Number.isInteger(state.index)||state.index<0||state.index>=list.length) state.index=0;
  }
  function renderStats(){
    var total=0,due=0,done=0,fresh=0;
    UNITS.forEach(function(u){ (u.cards||[]).forEach(function(c,i){ var k=GPRE+u.n+':'+(c._gi!=null?c._gi:i); total++; if(isDone(k)) done++; else if(isDue(k)||(rec(k)&&rec(k).g===1)) due++; if(isNew(k)) fresh++; }); });
    var el=function(id){return document.getElementById(id);};
    if(el('stTotal')) el('stTotal').textContent=total;
    if(el('stDue')) el('stDue').textContent=due;
    if(el('stDone')) el('stDone').textContent=done;
    if(el('stNew')) el('stNew').textContent=fresh;
  }
  function renderLessons(){
    var box=document.getElementById('lessonList'); if(!box) return;
    box.innerHTML=UNITS.map(function(u){
      var due=(u.cards||[]).filter(function(c,i){ var k=GPRE+u.n+':'+(c._gi!=null?c._gi:i); return isDue(k)||(rec(k)&&rec(k).g===1); }).length;
      var theme=(u.sections&&u.sections.length)?u.sections.map(function(s){return s.title;}).join('、'):(u.short||u.title||'');
      return '<button type="button" class="w-lesson'+(u.n===state.lesson?' active':'')+'" data-ln="'+u.n+'"><div class="w-ln">'+u.n+'</div><div style="min-width:0"><div class="w-lt">第 '+u.n+' 课 · '+esc(theme)+'</div><div class="w-lm">'+((u.cards||[]).length)+' 题'+(due?(' · <span style="color:#8a5a1f">'+due+' 待复习</span>'):'')+'</div></div></button>';
    }).join('');
    box.querySelectorAll('.w-lesson').forEach(function(el){ el.addEventListener('click',function(){ state.lesson=Number(el.getAttribute('data-ln')); state.index=0; state.show=false; buildQueue(); render(); }); });
    var lc=document.getElementById('lessonCount'); if(lc) lc.textContent=UNITS.length+' 课';
  }
  function renderList(){
    var box=document.getElementById('cardList'); if(!box) return;
    var list=allCards(); var cur=state.queue[state.index];
    box.innerHTML=list.map(function(c,i){
      var k=pKey(c,i); var active=cur && cur._k===k;
      var dot=isDone(k)?'#3d7a52':(isDue(k)||(rec(k)&&rec(k).g===1)?'#b23a2f':'#d8cdbb');
      var preview=String(c.zh||c.full||'').slice(0,28);
      return '<button type="button" class="grow'+(active?' active':'')+'" aria-current="'+(active?'true':'false')+'" data-k="'+esc(k)+'" data-i="'+i+'" style="text-align:left;width:100%;min-width:0;cursor:pointer">'
        +'<div style="display:flex;gap:8px;align-items:center;min-width:0"><span style="width:7px;height:7px;border-radius:50%;background:'+dot+';flex:none"></span><span style="font:600 12px Segoe UI;color:#1f2a38;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+(i+1)+'. '+esc(c.secTitle||'')+'</span></div>'
        +'<div style="font-size:11px;color:#7d7367;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(preview)+'</div></button>';
    }).join('');
    var lc=document.getElementById('listCount'); if(lc) lc.textContent=list.length+' 题';
    box.querySelectorAll('.grow').forEach(function(el){ el.addEventListener('click',function(){
      var rows=state.queue; var idx=rows.findIndex(function(x){return x._k===el.getAttribute('data-k');});
      if(idx===-1){ state.scope='lesson'; var s=document.getElementById('scopeSel'); if(s)s.value='lesson'; state.q=''; document.getElementById('searchInput').value=''; buildQueue(); idx=state.queue.findIndex(function(x){return x._k===el.getAttribute('data-k');}); }
      if(idx!==-1){ state.index=idx; state.show=false; render(); }
    });});
  }
  function sentenceWithBlank(c){
    var q=String(c.q||'');
    var a=String(c.a||'');
    var cue=c.cue?(' ('+esc(c.cue)+')'):'';
    var i=q.indexOf('___');
    if(i!==-1){
      var before=esc(q.slice(0,i)), after=esc(q.slice(i+3));
      if(state.show && a) return before+'<b style="color:#8f2b23;border-bottom:2px solid #8f2b23;padding:0 2px">'+esc(a)+'</b>'+after+cue;
      return before+'<span style="display:inline-block;min-width:110px;border-bottom:2px solid #8a5a1f;color:#8a5a1f;padding:0 6px;text-align:center">___</span>'+after+cue;
    }
    return esc(q)+cue;
  }
  function renderCardOnly(){
    var m=document.getElementById('backBox'); if(m) m.style.display=state.show?'block':'none';
    var rb=document.getElementById('revealBtn'); if(rb) rb.innerHTML=(state.show?'隐藏答案':'显示答案')+' <kbd>空格</kbd>';
    var hint=document.querySelector('.w-hint');
    if(hint) hint.innerHTML=state.show?'<kbd>1</kbd>-<kbd>4</kbd> 评分并下一张 · <kbd>空格</kbd> 隐藏/显示 · <kbd>←</kbd><kbd>→</kbd> 切换':'点击答案或按 <kbd>空格</kbd> / 按钮显示答案';
    // rebuild q for blank state
    var c=state.queue[state.index]; var qq=document.getElementById('qText'); if(qq&&c) qq.innerHTML=sentenceWithBlank(c);
  }
  function render(){
    renderLessons(); buildQueue();
    var list=state.queue;
    var body=document.getElementById('cardBody');
    if(!list.length){ body.innerHTML='<p class="empty-note">这个范围里没有题目。换成「本课全部 / 全部待复习」或清空搜索。</p>'; document.getElementById('counter').textContent='0 / 0'; document.getElementById('pagerPos').textContent='0 / 0'; document.getElementById('progBar').style.width='0%'; renderList(); return; }
    if(state.index>=list.length) state.index=0;
    savePos();
    var c=list[state.index]; var u=unit(c._ln||state.lesson);
    document.getElementById('deckTag').textContent='第 '+(c._ln||state.lesson)+' 课 · '+((u&&u.title)||'')+' · '+esc(c.secTitle||'');
    document.getElementById('counter').textContent=(state.index+1)+' / '+list.length+(state.scope==='dueAll'?'（全库待复习）':'');
    document.getElementById('pagerPos').textContent=(state.index+1)+' / '+list.length;
    document.getElementById('progBar').style.width=((state.index+1)/list.length*100)+'%';

    var chips=[];
    if(c.secTitle) chips.push(c.secTitle); if(c.secShort) chips.push(c.secShort);
    var st=rec(c._k); if(st){ var labels=['','忘了','模糊','记得','轻松']; chips.push('上次：'+(labels[st.g||0]||'未评')); }
    var back = '<div id="backBox" style="display:'+(state.show?'block':'none')+'">'
      + (c.a?'<p style="font:700 26px/1.5 Times New Roman,serif;color:#8f2b23;margin:0 0 8px">'+esc(c.a)+'</p>':'')
      + (c.full?'<p style="font:18px/1.8 Times New Roman,serif;color:#1f2a38;margin:0 0 8px">'+esc(c.full)+'</p>':'')
      + ((c.zh && state.dir!=='zh2ru')?'<p style="font:15px/1.7 Noto Serif SC,serif;color:#5f574c;margin:0 0 10px">'+esc(c.zh)+'</p>':'')
      + (c.src?'<p style="font-size:12px;color:#8a7d6a;margin:0 0 8px"><b>出处：</b>'+esc(c.src)+'</p>':'')
      + (c.rule?'<p style="font-size:13px;line-height:1.8;color:#3e3a33;margin:0 0 8px"><b>规则：</b>'+esc(c.rule)+'</p>':'')
      + (c.note?'<p style="font-size:12px;line-height:1.75;color:#7a6e5d;background:#f7f2e8;border-radius:10px;padding:10px 12px;margin:0 0 8px">'+esc(c.note)+'</p>':'')
      + (c.trap?'<p style="font-size:12px;line-height:1.75;color:#8f2b23;background:#fbf1ef;border:1px solid #ead9d4;border-radius:10px;padding:10px 12px;margin:0"><b>易错：</b>'+esc(c.trap)+'</p>':'')
      + '</div>';
    body.innerHTML =
      '<p id="qText" style="font:600 28px/1.65 Times New Roman,Cambria,serif;color:#1f2a38;margin:0;width:100%;max-width:820px">'+sentenceWithBlank(c)+'</p>'
      + (c.zh && state.dir==='zh2ru' ? '<p>'+esc(c.zh)+'</p>' : '')
      + '<p style="margin:10px 0 0">' + window.speechButton(c.full || c.a, '朗读句子', '朗读句子') + '</p>'
      + (c.hintNote?'<p style="font-size:12px;color:#8a7d6a;margin:12px 0 0">'+esc(c.hintNote)+'</p>':'')
      + '<div class="w-pos">'+chips.map(function(x){return '<span class="chip">'+esc(x)+'</span>';}).join('')+'</div>'
      + '<div style="width:100%;max-width:820px;text-align:left;margin-top:22px">'+back+'</div>'
      + '<p class="w-hint">'+(state.show?'<kbd>1</kbd>-<kbd>4</kbd> 评分并下一张 · <kbd>空格</kbd> 隐藏/显示 · <kbd>←</kbd><kbd>→</kbd> 切换':'点击答案或按 <kbd>空格</kbd> / 按钮显示答案')+'</p>';
    var rb=document.getElementById('revealBtn'); if(rb) rb.innerHTML=(state.show?'隐藏答案':'显示答案')+' <kbd>空格</kbd>';
    renderList();
    var cb=document.getElementById('conceptBox');
    if(cb && u){
      var sec=(u.sections||[]).find(function(x){return x.title===c.secTitle;})||(u.sections||[])[c.sec||0];
      cb.innerHTML = (sec&&sec.concept?'<p style="margin:0 0 10px">'+esc(sec.concept)+'</p>':'<p style="margin:0 0 10px">'+esc(u.summary||'')+'</p>')
        + (sec&&sec.points&&sec.points.length?'<ul style="margin:0;padding-left:18px">'+sec.points.map(function(pt){return '<li style="margin:4px 0">'+esc(pt)+'</li>';}).join('')+'</ul>':'');
    }
  }
  function next(d){ var l=state.queue; if(!l.length) return; state.index=(state.index+d+l.length)%l.length; state.show=false; render(); }
  function grade(g){ var l=state.queue; if(!l.length) return; setGrade(l[state.index]._k,g); if(state.scope==='due'||state.scope==='new'||state.scope==='dueAll'){ buildQueue(); state.show=false; render(); } else next(1); }
  var _prev=document.getElementById('prevBtn'); if(_prev) _prev.addEventListener('click',function(){next(-1);});
  var _next=document.getElementById('nextBtn'); if(_next) _next.addEventListener('click',function(){next(1);});
  var _rev=document.getElementById('revealBtn'); if(_rev) _rev.addEventListener('click',function(){ state.show=!state.show; render(); });
  var _sc=document.getElementById('scopeSel'); if(_sc) _sc.addEventListener('change',function(e){ state.scope=e.target.value; saveGSet({scope:state.scope}); state.index=0; state.show=false; buildQueue(); render(); });
  var _sh=document.getElementById('shuffleChk'); if(_sh) _sh.addEventListener('change',function(e){ state.shuffle=e.target.checked; saveGSet({shuffle:state.shuffle}); state.index=0; state.show=false; render(); });
  var _dir=document.getElementById('dirSel'); if(_dir) _dir.addEventListener('change',function(e){ state.dir=e.target.value; saveGSet({displayMode:state.dir}); render(); });
  var _rail=document.getElementById('railChk'); if(_rail) _rail.addEventListener('change',function(e){ saveGSet({showRail:e.target.checked}); document.body.classList.toggle('hide-lesson-rail', !e.target.checked); });
  var _se=document.getElementById('searchInput'); if(_se) _se.addEventListener('input',function(e){ state.q=e.target.value.trim(); state.index=0; state.show=false; render(); });
  document.querySelectorAll('.grade').forEach(function(b){ b.addEventListener('click',function(){ grade(Number(b.getAttribute('data-g'))); }); });
  document.addEventListener('keydown',function(e){
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || window.__globalSearchActive) return;
    if (e.key === ' ' && e.target.closest('button, a')) return;
    if (e.repeat && (e.key === ' ' || /^[1-4]$/.test(e.key))) return;
    if(e.target&&(e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'||e.target.tagName==='SELECT'||e.target.isContentEditable)) return;
    if(e.key===' '){ e.preventDefault(); state.show=!state.show; render(); }
    else if(e.key==='ArrowLeft'){ next(-1); }
    else if(e.key==='ArrowRight'){ next(1); }
    else if(e.key>='1'&&e.key<='4'){ grade(Number(e.key)); }
  });
  try{ var _ss=document.getElementById('scopeSel'); if(_ss) _ss.value=state.scope; var _shInit=document.getElementById('shuffleChk'); if(_shInit) _shInit.checked=state.shuffle; var _dirInit=document.getElementById('dirSel'); if(_dirInit) _dirInit.value=state.dir; var _railInit=document.getElementById('railChk'); if(_railInit) _railInit.checked=(gs.showRail!==false); document.body.classList.remove('hide-lesson-rail'); }catch(e){}
  document.querySelector('[data-mod="trans"]').href = 'translations.html?book=' + BOOK_PARAM;
  if(BOOK_PARAM==='b2'){
    var _gsub=document.querySelector('.w-sub'); if(_gsub) _gsub.textContent='大学俄语 2 语法挖空：先填空，再看规则与例句出处。按四档间隔复习。';
    document.querySelectorAll('.module-switch a').forEach(function(a){ var h=a.getAttribute('href')||''; if(h.indexOf('words.html')!==-1) a.setAttribute('href','words.html?book=b2'); if(a.dataset.mod==='phrase') a.setAttribute('href','index.html?deck=b2-1'); if(h==='grammar.html') a.setAttribute('href','grammar.html?book=b2'); });
  }
  if(BOOK_PARAM==='b1'){
    var _gsub1=document.querySelector('.w-sub'); if(_gsub1) _gsub1.textContent='大学俄语 1 语法挖空：先填空，再看规则与例句出处。按四档间隔复习。';
    document.querySelectorAll('.module-switch a').forEach(function(a){ var h=a.getAttribute('href')||''; if(a.dataset.mod==='phrase') a.style.display='none'; if(h.indexOf('words.html')!==-1) a.setAttribute('href','words.html?book=b1'); if(h==='grammar.html') a.setAttribute('href','grammar.html?book=b1'); });
  }
  if(BOOK_PARAM==='b3'){ document.querySelectorAll('.module-switch a').forEach(function(a){ if(a.dataset.mod==='phrase') a.setAttribute('href','index.html?deck=lesson1'); }); }
  renderStats(); buildQueue(); render();
})();
