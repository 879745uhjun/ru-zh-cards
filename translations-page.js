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
  var IS_B3 = BOOK_PARAM==='b3';
  var ITEMS = [];
  var LESSONS = [];
  for(var _ln=1;_ln<=12;_ln++) LESSONS.push({n:_ln,title:''});
  function initBookData(){
    var D = window.RU_TRANSLATIONS_B3 || {meta:{},items:[]};
    ITEMS = (D && Array.isArray(D.items)) ? D.items.filter(function(it){ return it && it.id!=null; }) : [];
    // meta.lessons 若为 [{n,title}] 则借用课次标题（字段未约定，仅防御式读取）
    var ml = D && D.meta && Array.isArray(D.meta.lessons) ? D.meta.lessons : null;
    if(ml && ml.length){
      var byN={}; ml.forEach(function(x){ if(x&&x.n!=null) byN[x.n]=x.title||''; });
      LESSONS = LESSONS.map(function(l){ return {n:l.n, title:byN[l.n]||''}; });
    }
  }
  var _bookPromise = null;
  function loadBookData(){
    if(_bookPromise) return _bookPromise;
    _bookPromise = new Promise(function(res){
      var s=document.createElement('script');
      s.src='data/translations-b3-data.js';
      s.onload=function(){ res(); };
      s.onerror=function(){ res(); }; // 数据文件未生成时 load 失败也降级为空状态，不报错
      document.head.appendChild(s);
    });
    return _bookPromise;
  }
  var KEY = 'yaka-unified-progress-v1';
  function loadP(){ try{ return JSON.parse(localStorage.getItem(KEY)||'{}')||{}; }catch(e){ return {}; } }
  function saveP(p){ try{ localStorage.setItem(KEY, JSON.stringify(p)); }catch(e){} }
  var GSET_KEY='yaka-settings-v1';
  function loadGSet(){ try{ return JSON.parse(localStorage.getItem(GSET_KEY)||'{}')||{}; }catch(e){ return {}; } }
  function saveGSet(patch){ try{ var s=loadGSet(); Object.keys(patch).forEach(function(k){ s[k]=patch[k]; }); localStorage.setItem(GSET_KEY, JSON.stringify(s)); }catch(e){} }
  var progress = loadP();
  var state = { lesson:1, index:0, show:false, scope:'lesson', shuffle:false, queue:[], _sig:'', q:'', dir:'zh2ru' };
  var POS_KEY = 'yaka-translations-pos-v1'; // 仅 b3 使用
  function savePos(){ if(!IS_B3) return; try{ localStorage.setItem(POS_KEY, JSON.stringify({lesson:state.lesson,index:state.index,scope:state.scope,dir:state.dir})); }catch(e){} }
  function restorePos(){
    if(!IS_B3) return;
    try{ var p=JSON.parse(localStorage.getItem(POS_KEY)||'null'); if(!p) return;
      if(LESSONS.some(function(l){return l.n===p.lesson;})) state.lesson=p.lesson;
      if(['lesson','due','new','dueAll'].indexOf(p.scope)!==-1) state.scope=p.scope;
      if(p.dir==='ru2zh'||p.dir==='zh2ru'||p.dir==='both') state.dir=p.dir;
      if(typeof p.index==='number'&&p.index>=0) state.index=p.index;
    }catch(e){}
  }
  var gs = loadGSet();
  if(['lesson','due','new','dueAll'].indexOf(gs.scope)!==-1) state.scope = gs.scope;
  if(typeof gs.shuffle==='boolean') state.shuffle = gs.shuffle;
  // 方向不读全局 displayMode（words 页 'both' 对照语义与本页二选方向不同），仅存本页 POS

  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function accentize(ru){
    var s = String(ru||'');
    s = esc(s).replace(/(^|[^А-Яа-яЁё\]])\[([А-ЯЁ])\](?=[а-яё])/g, '$1$2'); /* 词首大写不标重音 */
    s = s.replace(/\[([А-Яа-яЁёA-Za-z])\]/g, function(_,ch){ return '<span class="ac">'+ch+'\u0301</span>'; });
    s = s.replace(/([А-Яа-яЁёA-Za-z])\u0301/g, '<span class="ac">$1\u0301</span>');
    return s;
  }
  function plainRu(s){ return String(s||'').replace(/\[([А-Яа-яЁё])\]/g,'$1').replace(/\u0301/g,''); }
  function partialVariants(it){
    return (it && Array.isArray(it.variants) ? it.variants : []).filter(function(v){ return v && typeof v==='object' && typeof v.s1==='number' && v.s2>v.s1; });
  }
  function renderRu(it){
    var ru = String((it && it.ru) || '');
    var ranges = [];
    if(it && typeof it.us1==='number' && typeof it.us2==='number' && it.us2 > it.us1 && it.us2 <= ru.length){
      ranges.push({s1:it.us1, s2:it.us2, cls:'tr-ans', title:'', alt:''});
    }
    partialVariants(it).forEach(function(v){
      if(v.s1 >= 0 && v.s2 > v.s1 && v.s2 <= ru.length) ranges.push({s1:v.s1, s2:v.s2, cls:'tr-syn', title:'同义替换：'+v.to, alt:v.to});
    });
    if(!ranges.length) return accentize(ru);
    var pts = [0, ru.length];
    ranges.forEach(function(r){ pts.push(r.s1); pts.push(r.s2); });
    pts = pts.filter(function(x,i,a){ return a.indexOf(x)===i; }).sort(function(a,b){ return a-b; });
    var out = '';
    for(var i=0;i<pts.length-1;i++){
      var a = pts[i], b = pts[i+1];
      if(b <= a) continue;
      var act = ranges.filter(function(r){ return r.s1 <= a && r.s2 >= b; });
      if(!act.length){ out += accentize(ru.slice(a,b)); continue; }
      var cls = [], title = '', alt = '', dataAlt = '';
      act.forEach(function(r){
        if(r.cls === 'tr-syn'){ if(cls.indexOf('tr-syn')===-1) cls.push('tr-syn'); title = r.title; dataAlt = r.alt; }
        else if(cls.indexOf('tr-ans')===-1) cls.push('tr-ans');
      });
      out += '<span class="'+cls.join(' ')+'"'+(title?' title="'+esc(title)+'"':'')+(dataAlt?' data-alt="'+esc(dataAlt)+'"':'')+'>'+accentize(ru.slice(a,b))+'</span>';
    }
    return out;
  }
  function lessonItems(n){ return ITEMS.filter(function(it){ return it.l===n; }); }
  function pKey(id){ return 'tr:'+id; }
  function rec(id){ return progress[pKey(id)]||null; }
  function isDue(id){ var r=rec(id); return r && r.due && r.due<=Date.now() && r.g < 4; }
  function isDone(id){ var r=rec(id); return r && r.g>=3 && (!r.due || r.due>Date.now()); }
  function isNew(id){ return !rec(id); }
  function setGrade(id,g){
    var it=progress[pKey(id)]||{g:0,due:0,seen:0}; it.g=g; it.seen=(it.seen||0)+1; it.last=Date.now();
    var day=86400000; var add=[0, 10/1440, 1, 3, 14][g]||1; // 与 words-page.js 相同：g1=10分钟, g2=1天, g3=3天, g4=14天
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
    var box=document.getElementById('lessonList'); if(!box) return;
    box.innerHTML = LESSONS.map(function(l){
      var active=l.n===state.lesson?' active':'';
      var items=lessonItems(l.n);
      var learned=items.filter(function(it){return !!rec(it.id);}).length;
      var due=items.filter(function(it){return isDue(it.id)||(rec(it.id)&&rec(it.id).g===1);}).length;
      return '<button type="button" class="w-lesson'+active+'" data-ln="'+l.n+'"><div class="w-ln">'+l.n+'</div><div style="min-width:0"><div class="w-lt">第 '+l.n+' 课</div><div class="w-lm">'+(l.title?esc(l.title)+' · ':'')+items.length+' 题 · 已学 '+learned+(due?(' · <span style="color:#b23a2f">'+due+' 待复习</span>'):'')+'</div></div></button>';
    }).join('');
    box.querySelectorAll('.w-lesson').forEach(function(el){ el.addEventListener('click', function(){ state.lesson=Number(el.getAttribute('data-ln')); state.index=0; state.show=false; buildQueue(); render(); }); });
    document.getElementById('lessonCount').textContent = LESSONS.length+' 课';
  }
  function typeLabel(it){ return it && it.type==='order' ? '连词成句' : '翻译'; }
  function srcLabel(src){ return src==='teacher' ? '老师提供' : (src==='textbook' ? '教材' : (src==='self' ? '自整理' : '')); }
  function renderDetail(it){
    if(!it) return '<p class="empty-note" style="padding:0;text-align:left">选择题目后显示详情与来源。</p>';
    var rows=[];
    rows.push(['课次','第 '+(it.l!=null?it.l:state.lesson)+' 课']);
    if(it.part) rows.push(['类别',String(it.part)]);
    rows.push(['题型',typeLabel(it)]);
    var bookName = '《大学俄语 ' + (BOOK_PARAM==='b1'?'1':(BOOK_PARAM==='b2'?'2':'3')) + '》';
    var srcTxt = bookName + '第 ' + (it.l!=null?it.l:state.lesson) + ' 课';
    if(it.ex!=null && it.ex!=='') srcTxt += ' · 练习 ' + it.ex;
    rows.push(['来源', srcTxt]);
    var html = '<table class="formtbl">'+rows.map(function(r){ return '<tr><th>'+esc(r[0])+'</th><td>'+esc(r[1])+'</td></tr>'; }).join('')+'</table>';
    html += '<p style="margin:12px 0 4px;font-size:11px;font-weight:700;color:#7d7367;letter-spacing:.04em">'+(it.type==='order'?'乱序单词':'中文题干')+'</p>'
      + '<p style="margin:0;font-size:15px;line-height:1.7;color:#1f2a38">'+esc(it.zh||'')+'</p>';
    html += '<p style="margin:12px 0 4px;font-size:11px;font-weight:700;color:#7d7367;letter-spacing:.04em">俄语答案</p>'
      + '<p style="margin:0;font-family:var(--ru);font-size:17px;line-height:1.75;color:#1f2a38">'+renderRu(it)
      + ' ' + window.speechButton(plainRu(it.ru), '朗读答案') + '</p>';
    if(it.zhFull){ html += '<p style="margin:12px 0 4px;font-size:11px;font-weight:700;color:#7d7367;letter-spacing:.04em">中文译文</p><p style="margin:0;font-size:15px;line-height:1.7;color:#1f2a38">'+esc(it.zhFull)+'</p>'; }
    return html;
  }
  function renderWordList(){
    var box=document.getElementById('wordList'); if(!box) return;
    var list=lessonItems(state.lesson);
    var cur=state.queue[state.index];
    var cnt=document.getElementById('listCount'); if(cnt) cnt.textContent=list.length+' 题';
    box.innerHTML=list.map(function(it){
      var active=cur && cur.id===it.id;
      var dot=isDone(it.id)?'#3d7a52':(isDue(it.id)||(rec(it.id)&&rec(it.id).g===1)?'#b23a2f':'#d8cdbb');
      return '<button type="button" class="wrow'+(active?' active':'')+'" aria-current="'+(active?'true':'false')+'" data-id="'+esc(it.id)+'" style="text-align:left;width:100%;min-width:0;cursor:pointer">'
        +'<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:'+dot+';margin-right:7px;vertical-align:2px"></span><span style="font-size:13px;color:#1f2a38">'+esc(it.zh||'')+'</span>'
        +'<div style="font:14px/1.35 var(--ru);color:#7d7367;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+accentize(it.ru)+'</div></button>';
    }).join('');
    box.querySelectorAll('.wrow').forEach(function(el){ el.addEventListener('click', function(){
      var id=el.getAttribute('data-id'); var idx=state.queue.findIndex(function(x){return x.id===id;});
      if(idx===-1){ state.scope='lesson'; var sel=document.getElementById('scopeSel'); if(sel) sel.value='lesson'; state.q=''; var qi=document.getElementById('searchInput'); if(qi) qi.value=''; buildQueue(); idx=state.queue.findIndex(function(x){return x.id===id;}); }
      if(idx!==-1){ state.index=idx; state.show=false; render(); }
    });});
  }
  function renderCardOnly(){
    var both = state.dir==='both';
    var visible = state.show || both;
    var m=document.getElementById('meaning');
    if(m){ m.className='w-meaning '+(visible?'':'hidden'); m.title=visible?'':'点击显示答案'; }
    var v=document.getElementById('variantsBox');
    if(v){ v.className='tr-variants'+(visible?'':' hidden'); v.title=visible?'':'翻面后显示同义替换'; }
    var hint=document.querySelector('.w-hint');
    if(hint) hint.innerHTML = both ? '俄汉对照显示中 · <kbd>1</kbd>-<kbd>4</kbd> 评分并下一张 · <kbd>←</kbd><kbd>→</kbd> 切换' : (state.show?'<kbd>1</kbd>-<kbd>4</kbd> 评分并下一张 · <kbd>空格</kbd> 隐藏/显示 · <kbd>←</kbd><kbd>→</kbd> 切换':'点击答案或按 <kbd>空格</kbd> / 按钮显示答案');
    var rb=document.getElementById('revealBtn'); if(rb){ rb.innerHTML = both ? '俄汉对照' : (state.show?'隐藏答案':'显示答案')+' <kbd>空格</kbd>'; rb.disabled = both; }
  }
  function renderCard(it){
    var isOrder = it.type==='order';
    var both = state.dir==='both';
    var visible = state.show || both;
    var ru2zh = !isOrder && state.dir==='ru2zh'; // 方向仅对 trans 生效
    var frontIsRu = ru2zh;
    var frontHtml = frontIsRu
      ? '<p class="w-word" style="line-height:1.5">'+renderRu(it)+'</p>'
      : (isOrder
        ? '<p class="w-word tr-order-front" style="font-family:var(--ru);line-height:1.6">'+esc(it.zh||'')+'</p>'
        : '<p class="w-word" style="font-family:Noto Serif SC,Songti SC,serif;line-height:1.55">'+esc(it.zh||'')+'</p>');
    var backHtml = ru2zh
      ? '<p class="w-meaning '+(visible?'':'hidden')+'" id="meaning" title="'+(visible?'':'点击显示中文')+'">'+esc(it.zh||'')+'</p>'
      : '<p class="w-meaning '+(visible?'':'hidden')+'" id="meaning" style="font-family:var(--ru);font-size:clamp(19px,4vw,30px);line-height:1.5" title="'+(visible?'':'点击显示答案')+'">'+renderRu(it)+'</p>';
    var variantsHtml='';
    var restVarsCard = (Array.isArray(it.variants) ? it.variants : []);
    if(restVarsCard.length){
      variantsHtml = '<div class="tr-variants'+(visible?'':' hidden')+'" id="variantsBox" title="'+(visible?'':'翻面后显示同义替换')+'">'
        + '<p class="tr-variant-lab">同义替换</p>'
        + restVarsCard.map(function(v){ var txt=(v && typeof v==='object') ? String(v.to||'') : String(v); return '<p class="tr-variant">'+accentize(txt)+'</p>'; }).join('')
        + '</div>';
    }
    return '<p style="margin:0 0 2px">' + window.speechButton(plainRu(it.ru), '朗读俄语答案', '朗读') + '</p>'
      + frontHtml
      + backHtml
      + (it.zhFull ? '<p class="tr-zhfull">中文：'+esc(it.zhFull)+'</p>' : '')
      + variantsHtml
      + '<p class="w-hint">'+(both?'俄汉对照显示中 · <kbd>1</kbd>-<kbd>4</kbd> 评分并下一张 · <kbd>←</kbd><kbd>→</kbd> 切换':(state.show?'<kbd>1</kbd>-<kbd>4</kbd> 评分并下一张 · <kbd>空格</kbd> 隐藏/显示 · <kbd>←</kbd><kbd>→</kbd> 切换':'点击答案或按 <kbd>空格</kbd> / 按钮显示答案'))+'</p>';
  }
  function renderEmptyBook(){
    // b1/b2：空状态，不报错、不读 POS
    renderStats();
    var box=document.getElementById('lessonList');
    if(box) box.innerHTML='<p class="empty-note" style="text-align:left;padding:16px">本书翻译卡暂未收录（目前仅书3）。</p>';
    var lc=document.getElementById('lessonCount'); if(lc) lc.textContent='';
    var dt=document.getElementById('deckTag'); if(dt) dt.textContent='翻译卡 · 书'+(BOOK_PARAM==='b1'?'1':'2');
    document.getElementById('cardBody').innerHTML='<p class="empty-note">本册暂无翻译题。<a href="translations.html?book=b3">练习第三册翻译 <span data-icon="arrow-right" aria-hidden="true"></span></a></p>';
    var ex=document.getElementById('exBox'); if(ex) ex.innerHTML='<p class="empty-note" style="padding:0;text-align:left">本书翻译卡暂未收录（目前仅书3）。</p>';
    var wl=document.getElementById('wordList'); if(wl) wl.innerHTML='';
    var cnt=document.getElementById('listCount'); if(cnt) cnt.textContent='0 题';
    document.getElementById('counter').textContent='0 / 0';
    document.getElementById('pagerPos').textContent='0 / 0';
    document.getElementById('progBar').style.width='0%';
  }
  function render(){
    if(!IS_B3){ renderEmptyBook(); return; }
    renderLessons();
    buildQueue();
    var list=state.queue;
    if(!list.length){
      document.getElementById('cardBody').innerHTML='<p class="empty-note">'+(ITEMS.length?'这个范围里没有卡片。换成「本课全部 / 全部待复习」或清空搜索。':'暂无翻译卡数据（data/translations-b3-data.js 尚未生成或收录为空）。')+'</p>';
      document.getElementById('exBox').innerHTML=renderDetail(null);
      document.getElementById('counter').textContent='0 / 0'; document.getElementById('pagerPos').textContent='0 / 0';
      document.getElementById('progBar').style.width='0%'; renderWordList(); return;
    }
    if(!Number.isInteger(state.index)||state.index<0||state.index>=list.length) state.index=0;
    savePos();
    var it=list[state.index];
    var total=lessonItems(state.lesson).length;
    document.getElementById('deckTag').textContent='第 '+it.l+' 课 · 翻译';
    document.getElementById('counter').textContent=(state.index+1)+' / '+list.length + (state.scope==='dueAll' ? '（全库待复习）' : (list.length!==total ? '（筛选自 '+total+'）' : ''));
    document.getElementById('pagerPos').textContent=(state.index+1)+' / '+list.length;
    var _nb=document.getElementById('nextBtn');
    if(_nb) _nb.title=(state.scope==='lesson' && !state.q && state.index===list.length-1 && state.lesson<LESSONS.length) ? ('本课结束，继续到：第 '+(state.lesson+1)+' 课') : '';
    document.getElementById('progBar').style.width=((state.index+1)/list.length*100)+'%';
    document.getElementById('cardBody').innerHTML = renderCard(it);
    var m=document.getElementById('meaning'); if(m) m.addEventListener('click', function(){ state.show=!state.show; renderCardOnly(); });
    renderWordList();
    document.getElementById('exBox').innerHTML = renderDetail(it);
    var rb=document.getElementById('revealBtn'); if(rb){ var _both=state.dir==='both'; rb.innerHTML = _both ? '俄汉对照' : (state.show?'隐藏答案':'显示答案')+' <kbd>空格</kbd>'; rb.disabled = _both; }
  }
  function showNextLessonDialog(nextLesson){
    return new Promise(function(resolve){
      var wrap=document.createElement('div');
      wrap.className='tr-dialog';
      wrap.innerHTML='<div class="tr-dialog-backdrop" data-cancel></div>'
        +'<section class="tr-dialog-panel" role="dialog" aria-modal="true" aria-label="下一课">'
        +'<h3>下一课</h3>'
        +'<p>「第 '+state.lesson+' 课」已结束，要接着看「第 '+nextLesson+' 课」吗？</p>'
        +'<div class="tr-dialog-foot">'
        +'<button type="button" class="w-btn" data-cancel>留在本课</button>'
        +'<button type="button" class="w-btn primary" data-ok>继续到第 '+nextLesson+' 课</button>'
        +'</div></section>';
      document.body.appendChild(wrap);
      var previousFocus = document.activeElement;
      var cancel = wrap.querySelector('button[data-cancel]');
      var ok = wrap.querySelector('[data-ok]');
      var closed=false;
      function close(confirmed) {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey, true);
        wrap.remove();
        previousFocus.focus({ preventScroll: true });
        resolve(confirmed);
      }
      function onKey(e) {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          close(false);
        } else if (e.key === 'Tab') {
          e.preventDefault();
          (e.target === ok ? cancel : ok).focus();
        }
      }
      wrap.addEventListener('click', function(e){
        if(e.target.closest('[data-ok]')) close(true);
        else if(e.target.closest('[data-cancel]')) close(false);
      });
      document.addEventListener('keydown', onKey, true);
      ok.focus();
    });
  }
  function next(delta, userNav){
    var list=state.queue; if(!list.length) return;
    if(delta>0 && userNav && state.index===list.length-1 && state.scope==='lesson' && !state.q && state.lesson<LESSONS.length){
      var nextLesson=state.lesson+1;
      showNextLessonDialog(nextLesson).then(function(ok){
        if(!ok) return;
        state.lesson=nextLesson; state.index=0; state.show=false; buildQueue(); render();
      });
      return;
    }
    state.index=(state.index+delta+list.length)%list.length; state.show=false; render();
  }
  function grade(g){ var list=state.queue; if(!list.length) return; setGrade(list[state.index].id,g); if(state.scope==='due' || state.scope==='new' || state.scope==='dueAll'){ buildQueue(); state.show=false; render(); } else { next(1); } }

  document.getElementById('prevBtn').addEventListener('click', function(){ next(-1, true); });
  document.getElementById('nextBtn').addEventListener('click', function(){ next(1, true); });
  document.getElementById('revealBtn').addEventListener('click', function(){ state.show=!state.show; renderCardOnly(); });
  document.getElementById('scopeSel').addEventListener('change', function(e){ state.scope=e.target.value; saveGSet({scope:state.scope}); state.index=0; state.show=false; buildQueue(); render(); });
  document.getElementById('shuffleChk').addEventListener('change', function(e){ state.shuffle=e.target.checked; saveGSet({shuffle:state.shuffle}); state.index=0; state.show=false; render(); });
  var dirEl=document.getElementById('dirSel'); if(dirEl){ dirEl.addEventListener('change', function(e){ state.dir=e.target.value; state.show=false; render(); }); }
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
    else if(e.key==='ArrowRight'){ next(1, true); }
    else if(e.key>='1'&&e.key<='4'){ grade(Number(e.key)); }
  });

  // 模块丸 href 按书改写（与 words-page.js 底部同法；trans 丸指向本页当前书参数，app.js/index.html 侧的对应改写需主线补）
  document.querySelectorAll('.module-switch a').forEach(function(a){
    var mod=a.dataset ? a.dataset.mod : a.getAttribute('data-mod');
    if(mod==='words') a.setAttribute('href','words.html?book='+BOOK_PARAM);
    if(mod==='phrase'){ if(BOOK_PARAM==='b1') a.style.display='none'; else a.setAttribute('href','index.html?deck='+(BOOK_PARAM==='b2'?'b2-1':'lesson1')); }
    if(mod==='trans'){ if(IS_B3) a.setAttribute('href','translations.html?book='+BOOK_PARAM); else a.style.display='none'; }
    if(mod==='grammar') a.setAttribute('href','grammar.html?book='+BOOK_PARAM);
  });
  try{ var _ss=document.getElementById('scopeSel'); if(_ss) _ss.value=state.scope; var _sh=document.getElementById('shuffleChk'); if(_sh) _sh.checked=state.shuffle; if(dirEl) dirEl.value=state.dir; }catch(e){}

  if(!IS_B3){ renderEmptyBook(); }
  else { loadBookData().then(function(){ initBookData(); restorePos(); try{ if(dirEl) dirEl.value=state.dir; var _ss2=document.getElementById('scopeSel'); if(_ss2) _ss2.value=state.scope; }catch(e){} renderStats(); buildQueue(); render(); }); }
})();
