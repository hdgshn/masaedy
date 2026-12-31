/* مساعدي — UI: shell, chat, history, settings, photo editor */
(function (A) {
  'use strict';

  var $ = A.$, $$ = A.$$, esc = A.esc, I = A.I;

  var S = {
    chats: [], active: null,
    provider: 'gemini', model: '',
    gmodels: null,
    streaming: false, abort: null,
    attach: null, notice: null,
    recording: false, transcribing: false, voice: 'Kore',
    view: 'chat', build: 'dev'
  };
  A.S = S;

  function prov() { return A.PROVIDERS[S.provider] || A.PROVIDERS.gemini; }
  function inlineKey() {
    var k = (window.API_KEY || '').trim();
    return (k && k.indexOf('__') !== 0) ? k : '';
  }
  function getKey() {
    if (A.endpoint()) return '';                 // الباك-إند شغال: مفيش مفتاح على الجهاز خالص
    return A.getKey(S.provider) || (S.provider === 'gemini' ? inlineKey() : '');
  }

  function defaultModel(p) {
    return p === 'gemini' ? 'gemini-3.5-flash' : 'claude-sonnet-5.5';
  }

  function modelList() {
    if (S.provider === 'gemini' && S.gmodels && S.gmodels.length) {
      var known = {};
      A.PROVIDERS.gemini.chat.forEach(function (m) { known[m.id] = m; });
      var list = S.gmodels.filter(function (id) { return !A.isUnstable(id); }).map(function (id) {
        var k = known[id];
        return k ? k : { id: id, name: id, desc: 'متاح على حسابك' };
      });
      if (!list.some(function (m) { return m.id === S.model; })) {
        list.unshift({ id: S.model, name: S.model, desc: 'الموديل المختار' });
      }
      return list;
    }
    return prov().chat;
  }


  function activeChat() {
    for (var i = 0; i < S.chats.length; i++) if (S.chats[i].id === S.active) return S.chats[i];
    return null;
  }

  /* ---------------- load / save ---------------- */
  function loadState() {
    var raw = A.lsGet(A.K.chats);
    if (raw) { try { var a = JSON.parse(raw); if (Array.isArray(a)) S.chats = a; } catch (e) {} }
    S.active = A.lsGet(A.K.active) || null;
    S.provider = A.provider();
    S.model = A.lsGet(A.K.model(S.provider)) || defaultModel(S.provider);
    var gm = A.lsGet(A.K.gmodels);
    if (gm) { try { var o = JSON.parse(gm); if (o && Array.isArray(o.ids)) S.gmodels = o.ids; } catch (e) {} }
    if (S.provider === 'gemini' && A.isUnstable(S.model)) {
      S.model = 'gemini-3.5-flash';
      A.lsSet(A.K.model(S.provider), S.model);
    }
    S.voice = A.lsGet('ai.voice') || 'Kore';
    S.build = A.lsGet(A.K.build) || document.documentElement.getAttribute('data-build') || 'dev';
    if (S.active && !activeChat()) S.active = S.chats.length ? S.chats[0].id : null;
    if (!S.active && S.chats.length) S.active = S.chats[0].id;
  }

  function save() {
    var budget = 3.4 * 1024 * 1024;
    var json = JSON.stringify(S.chats);
    if (json.length > budget) {
      var trimmed = false;
      for (var c = S.chats.length - 1; c >= 0 && json.length > budget; c--) {
        var msgs = S.chats[c].messages || [];
        for (var i = 0; i < msgs.length && json.length > budget; i++) {
          if (msgs[i].imgs && msgs[i].imgs.length) { msgs[i].imgs = []; trimmed = true; }
          json = JSON.stringify(S.chats);
        }
      }
      if (trimmed) toast('المساحة اتملّت — شلت الصور القديمة من السجل');
    }
    if (!A.lsSet(A.K.chats, json)) toast('مش قادر أحفظ المحادثة على الجهاز');
    if (S.active) A.lsSet(A.K.active, S.active);
    A.lsSet(A.K.model(S.provider), S.model);
    A.lsSet(A.K.provider, S.provider);
  }

  var toastT = null;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('on'); }, 2500);
  }
  A.toast = toast;

  /* ---------------- shell ---------------- */
  function shellHTML() {
    return '' +
      '<header class="topbar">' +
        '<button class="icon-btn" id="btn-menu" aria-label="المحادثات">' + I.menu + '</button>' +
        '<button class="icon-btn accent" id="btn-newtop" aria-label="محادثة جديدة">' + I.plus + '</button>' +
        '<div class="titles"><div class="t1" id="hdr-title">مساعدي</div>' +
          '<div class="t2" id="hdr-sub">مساعدك الذكي</div></div>' +
        '<button class="icon-btn" id="btn-rem" aria-label="فكّرني">' + I.bell + '</button>' +
        '<button class="icon-btn" id="btn-gear" aria-label="الإعدادات">' + I.gear + '</button>' +
      '</header>' +
      '<main>' +
        '<section class="view on" id="view-chat">' +
          '<div class="messages" id="messages"><div class="messages-inner" id="msgs"></div></div>' +
          '<div class="composer-wrap"><div class="composer-inner">' +
            '<div class="attach-preview" id="attach-prev">' +
              '<img id="attach-img" alt=""><div class="ap-txt"><b>صورة مرفقة</b><span id="attach-size"></span></div>' +
              '<button class="icon-btn" id="attach-del" type="button" aria-label="شيل الصورة">' + I.close + '</button>' +
            '</div>' +
            '<div class="recbar" id="recbar"><span class="recdot"></span><span id="rectime">0:00</span>' +
              '<span class="rectxt" id="rectxt">بسجل… اتكلم عادي</span>' +
              '<button type="button" class="btn small ghost" id="rec-cancel">إلغاء</button>' +
              '<button type="button" class="btn small primary" id="rec-stop">خلصت</button></div>' +
            '<form class="composer" id="composer" autocomplete="off">' +
              '<button type="button" class="cbtn" id="btn-attach" aria-label="إرفاق صورة">' + I.clip + '</button>' +
              '<button type="button" class="cbtn" id="btn-mic" aria-label="سجل صوت">' + I.mic + '</button>' +
              '<button type="button" class="cbtn" id="btn-hf" aria-label="وضع الكلام">' + I.speaker + '</button>' +
              '<textarea id="input" rows="1" placeholder="اكتب سؤالك… أو ابعت صورة"></textarea>' +
              '<button type="submit" class="cbtn send" id="btn-send" aria-label="إرسال">' + I.send + '</button>' +
              '<button type="button" class="cbtn stop" id="btn-stop" hidden aria-label="إيقاف">' + I.stop + '</button>' +
            '</form>' +
            '<div class="hint">المفتاح على جهازك بس · الردود ممكن تغلط، راجعها</div>' +
          '</div></div>' +
        '</section>' +
        '<section class="view" id="view-welcome"><div class="pane" id="welcome-pane"></div></section>' +
        '<section class="view" id="view-settings"><div class="pane" id="settings-pane"></div></section>' +
      '</main>' +
      '<aside class="drawer" id="drawer">' +
        '<div class="drawer-head"><div class="brand"><span class="mini">✦</span> محادثاتي</div>' +
          '<button class="icon-btn" id="drawer-close" aria-label="إغلاق">' + I.close + '</button></div>' +
        '<button class="btn primary block" id="btn-new" style="margin-bottom:10px">' + I.plus + ' محادثة جديدة</button>' +
        '<div class="chat-list" id="chat-list"></div>' +
        '<div class="drawer-foot">' +
          '<button class="btn" id="drawer-gear">' + I.gear + ' إعدادات</button>' +
        '</div>' +
      '</aside>' +
      '<div class="scrim" id="scrim"></div>' +
      '<div class="sheet" id="sheet"><div class="grab"></div><div id="sheet-body"></div></div>' +
      '<div class="toast" id="toast"></div>' +
      '<input type="file" id="file-chat" accept="image/*" hidden>' +
      '<input type="file" id="file-chat-cam" accept="image/*" capture="environment" hidden>' +
      '<input type="file" id="file-chat2" accept="image/*" hidden>';
  }

  function showView(name) {
    S.view = name;
    ['chat', 'welcome', 'settings'].forEach(function (v) {
      var el = $('#view-' + v);
      if (el) el.classList.toggle('on', v === name);
    });
    if (name === 'chat') setHeader();
    if (name === 'settings') renderSettings();
    if (name === 'welcome') renderWelcome();
  }
  A.showView = showView;

  function setHeader() {
    var t1 = $('#hdr-title'), t2 = $('#hdr-sub');
    if (!t1) return;
    if (S.view === 'settings') { t1.textContent = 'الإعدادات'; t2.textContent = 'كل حاجة على جهازك'; return; }
    if (S.view === 'welcome') { t1.textContent = 'أهلاً بيك'; t2.textContent = 'خطوة واحدة ونبدأ'; return; }
    var c = activeChat();
    t1.textContent = (c && c.title) ? c.title : 'محادثة جديدة';
    t2.textContent = 'شات · صور · صوت · تذكيرات';
  }

  /* ---------------- welcome ---------------- */
  function renderWelcome() {
    var pane = $('#welcome-pane');
    if (!pane) return;
    var g = A.PROVIDERS.gemini;
    pane.innerHTML = '<div class="pane-inner">' +
      '<div class="hero"><div class="orb">✦</div><h1>مساعدي</h1>' +
        '<p>مساعد ذكي بالعربي: اسأله أي حاجة، ابعتله صورة وهو يشوفها ويجاوبك، وعدّل صورك بكلمة واحدة.</p></div>' +
      '<div class="card"><h3>' + I.key + ' محتاج مفتاح واحد بس — مجاني</h3>' +
        '<ol class="steps">' +
          '<li><span class="num">1</span><span>افتح <a href="' + g.keyUrl + '" target="_blank" rel="noopener">Google AI Studio</a> وسجّل دخول بحساب جوجل.</span></li>' +
          '<li><span class="num">2</span><span>اضغط «Create API key» وانسخ المفتاح. من غير كارت ولا دفع.</span></li>' +
          '<li><span class="num">3</span><span>الصق المفتاح هنا. بيتحفظ على جهازك انت بس، ومش بيظهر في كود التطبيق.</span></li>' +
        '</ol>' +
        '<div class="row" style="margin-top:14px">' +
          '<button class="btn primary" id="w-start">' + I.key + ' عندي مفتاح — يلا نبدأ</button>' +
          '<a class="btn ghost" href="' + g.keyUrl + '" target="_blank" rel="noopener">هات مفتاح</a>' +
        '</div>' +
      '</div>' +
      '<div class="card"><h3>' + I.spark + ' بيعمل إيه</h3>' +
        '<p>• شات بيرد وهو بيكتب، وتقدر توقفه وتعيد الرد.<br>' +
           '• صور: ابعت صورة مع سؤالك وهو يوصفهالك أو يقرا اللي فيها.<br>' +
           '• تعديل صور: اختار صورة واكتب «خليها بالليل» أو «شيل الشخص ده» وشوف النتيجة قبل وبعد.</p>' +
        '<p style="margin-top:10px;color:#8f9cb2;font-size:12.5px">ملاحظة: جوجل أحيانًا بتمنع تعديل الصور على الخطة المجانية. لو حصل، التطبيق هيقولك بالعربي وإيه تعمل.</p>' +
      '</div>' +
    '</div>';
    var b = $('#w-start');
    if (b) b.addEventListener('click', function () { openKeySheet(); });
  }

  /* ---------------- key sheet ---------------- */
  function openKeySheet() {
    var p = prov();
    var extra = S.provider === 'gemini'
      ? '<p class="sub" style="margin:10px 0 0">هاته من <a href="' + p.keyUrl + '" target="_blank" rel="noopener">aistudio.google.com/apikey</a> — مجاني، من غير كارت.</p>'
      : '<p class="sub" style="margin:10px 0 0">هاته من <a href="' + p.keyUrl + '" target="_blank" rel="noopener">platform.experientiallabs.ai</a> · ' +
        'لو الحساب مش متأكد، <a href="' + p.creditsUrl + '" target="_blank" rel="noopener">أضف كارت</a>.</p>';
    openSheet(
      '<h3>مفتاحك انت (اختياري)</h3>' +
      '<p class="sub">التطبيق شغال من غير ما تعمل حاجة. لو عايز تستخدم مفتاحك انت بدل مفتاح التطبيق، حطه هنا — بيتحفظ على الجهاز ده بس.</p>' +
      '<div class="field"><label for="key-input">المفتاح</label>' +
        '<input class="input" id="key-input" dir="ltr" type="password" placeholder="' +
        (S.provider === 'gemini' ? 'AIza...' : 'sk-...') + '" autocomplete="off" autocapitalize="off" spellcheck="false"></div>' +
      extra +
      '<div id="key-err" class="keyerr" style="display:none"></div>' +
      '<div class="row" style="margin-top:14px">' +
        '<button class="btn primary" id="key-save">حفظ</button>' +
        '<button class="btn ghost" id="key-cancel">بعدين</button>' +
      '</div>'
    );
    var inp = $('#key-input');
    setTimeout(function () { try { inp.focus(); } catch (e) {} }, 260);
    $('#key-save').addEventListener('click', async function () {
      var v = (inp.value || '').trim();
      var err = $('#key-err');
      if (err) { err.style.display = 'none'; err.textContent = ''; }
      if (v.length < 8) { toast('المفتاح قصير أوي — اتأكد إنك نسخته كامل'); return; }
      var btn = $('#key-save');
      btn.disabled = true; btn.textContent = 'بتأكد من المفتاح…';
      try {
        await A.listModels(S.provider, v);          // real request, nothing saved yet
      } catch (e) {
        var info = A.errorInfo(e, { provider: S.provider, kind: 'chat' });
        if (err) { err.textContent = info.title + '. ' + info.body; err.style.display = 'block'; }
        btn.disabled = false; btn.textContent = 'حفظ';
        return;
      }
      A.setKey(S.provider, v);
      closeSheet();
      S.notice = null;
      showView('chat');
      renderMessages();
      toast('المفتاح شغال واتحفظ ✓');
      checkKey(true);
    });
    $('#key-cancel').addEventListener('click', closeSheet);
  }

  async function checkKey(silent) {
    if (!getKey()) { if (!silent) toast('مفيش مفتاح محفوظ'); return false; }
    try {
      var list = await A.listModels(S.provider, getKey());
      if (S.provider === 'gemini') {
        var ids = list.map(function (m) { return m.id; }).filter(function (id) { return !A.isUnstable(id); });
        if (ids.length) {
          S.gmodels = ids;
          A.lsSet(A.K.gmodels, JSON.stringify({ at: Date.now(), ids: ids }));
          if (ids.indexOf(S.model) === -1) {
            S.model = A.STABLE.filter(function (x) { return ids.indexOf(x) >= 0; })[0]
              || ids.filter(function (id) { return /flash/i.test(id); })[0]
              || ids[0];
            save();
          }
        }
      }
      if (!silent) toast('المفتاح شغال ✓');
      renderSettings();
      setHeader();
      return true;
    } catch (e) {
      var info = A.errorInfo(e, { provider: S.provider, kind: 'chat' });
      if (!silent) {
        toast(info.title);
        S.notice = info;
        showView('chat');
        renderMessages();
      }
      return false;
    }
  }

  /* ---------------- settings ---------------- */
  function modelRows(list, current, attr) {
    return list.map(function (m) {
      return '<button class="model' + (m.id === current ? ' on' : '') + '" type="button" ' + attr + '="' + esc(m.id) + '">' +
        '<span class="dot"></span><span class="mi"><span class="mn">' + esc(m.name) +
        (m.tag ? '<span class="tag">' + esc(m.tag) + '</span>' : '') + '</span>' +
        '<span class="md">' + esc(m.desc || m.id) + '</span></span></button>';
    }).join('');
  }

  function renderSettings() {
    var pane = $('#settings-pane');
    if (!pane) return;
    setHeader();
    var p = prov(), k = getKey();
    var mem = {};
    try { mem = JSON.parse(A.lsGet('ai.mem') || '{}') || {}; } catch (e) { mem = {}; }
    pane.innerHTML = '<div class="pane-inner">' +
      '<div class="card"><h3>' + I.bell + ' مساعدي يفتكرك</h3>' +
        '<p class="sub" style="font-size:12.5px;color:var(--muted);margin:0 0 10px">اسمك وحاجات تحب يفتكرها — بتتحفظ على الجهاز بس وبتتضاف لكل محادثة.</p>' +
        '<input class="memin" id="mem-name" placeholder="اسمك (مثال: فادي)" value="' + esc(mem.name || '') + '">' +
        '<input class="memin" id="mem-notes" placeholder="حاجات تحب يفتكرها (مثال: طالب بكالوريا، بحب الردود المختصرة)" value="' + esc(mem.notes || '') + '">' +
        '<button class="btn primary" id="mem-save" style="margin-top:10px">احفظ</button>' +
      '</div>' +
      (A.endpoint()
        ? '<div class="card"><h3>' + I.globe + ' مش محتاج مفتاح</h3><p>التطبيق بيشتغل من غير أي إعداد — كل الطلبات بتمر على سيرفر مساعدي، والمفتاح مستخبي هناك.</p></div>'
        : '<div class="card"><h3>' + I.key + ' مفتاح ' + esc(p.label) + '</h3>' +
        (k
          ? '<div class="keyrow"><div class="keymask">' + esc(A.maskKey(k)) + '</div></div>' +
            '<p style="margin-top:9px">' + (A.getKey(S.provider)
              ? 'ده مفتاح انت حطيته على الجهاز ده، وهو اللي بيستخدم بدل مفتاح التطبيق.'
              : 'التطبيق شغال بمفتاحه الجاهز — مش محتاج تعمل أي حاجة. لو حبيت تستخدم مفتاحك انت، اضغط «غيّر المفتاح».') + '</p>'
          : '<p>مفيش مفتاح جاهز في التطبيق. حط مفتاحك من هنا وكل حاجة هتشتغل.</p>') +
        '<div class="row" style="margin-top:12px">' +
          '<button class="btn primary" id="s-key">' + (k ? 'غيّر المفتاح' : 'حط مفتاح') + '</button>' +
          (k ? '<button class="btn" id="s-test">اختبره</button>' : '') +
          (k ? '<button class="btn danger" id="s-del">امسحه</button>' : '') +
        '</div>' +
        '<p style="margin-top:10px;font-size:12px">' +
          (S.provider === 'gemini'
            ? 'هاته من <a href="' + p.keyUrl + '" target="_blank" rel="noopener">Google AI Studio</a> — مجاني.'
            : 'هاته من <a href="' + p.keyUrl + '" target="_blank" rel="noopener">platform.experientiallabs.ai</a> · ' +
              '<a href="' + p.creditsUrl + '" target="_blank" rel="noopener">صفحة الكروت</a>') +
        '</p>' +
      '</div>') +
      '<div class="card"><h3>' + I.speaker + ' صوتها</h3><div class="models">' +
        A.VOICES.map(function (v) {
          return '<button class="model' + (v.id === S.voice ? ' on' : '') + '" type="button" data-voice="' + v.id + '">' +
            '<span class="dot"></span><span class="mi"><span class="mn">' + esc(v.name) + '</span>' +
            '<span class="md">' + esc(v.desc) + '</span></span></button>';
        }).join('') + '</div></div>' +
      '<div class="card"><h3>' + I.check + ' عن التطبيق</h3>' +
        '<p class="maker">اتعمل بواسطة البشمهندس فادي مرزق</p>' +
        '<p>مساعدي — مساعدك الذكي بالعربي: شات، صور، صوت، وتذكيرات.</p>' +
        '<p style="margin-top:8px">محادثاتك كلها على الجهاز ده بس — مفيش سيرفر بيحفظ رسايلك، وكل واحد بيستخدم التطبيق ' +
        'عنده محادثاته هو ومساعده الخاص. الحاجة الوحيدة المشتركة هي الحصة المجانية بتاعة المفتاح: لو خلصت عند حد ' +
        'بتخلص عند الكل لحد تاني يوم.</p>' +
        '<p style="margin-top:8px;color:#6f7d95;font-size:12px">نسخة البناء: ' + esc(S.build) + '</p>' +
      '</div>' +
      '<button class="btn ghost block" id="s-back">' + I.back + ' رجوع للشات</button>' +
    '</div>';

    if ($('#s-key')) $('#s-key').addEventListener('click', openKeySheet);
    $('#s-back').addEventListener('click', function () { showView('chat'); renderMessages(); });
    if ($('#s-test')) $('#s-test').addEventListener('click', function () { checkKey(false); });
    if ($('#s-del')) $('#s-del').addEventListener('click', function () {
      openSheet('<h3>تمسح المفتاح؟</h3><p class="sub">هيتشال من الجهاز. محادثاتك هتفضل موجودة، بس التطبيق مش هيشتغل لحد ما تحط مفتاح تاني.</p>' +
        '<div class="sheet-actions"><button class="btn danger" id="del-yes">امسح المفتاح</button>' +
        '<button class="btn ghost" id="del-no">إلغاء</button></div>');
      $('#del-no').addEventListener('click', closeSheet);
      $('#del-yes').addEventListener('click', function () {
        A.delKey(S.provider);
        closeSheet(); renderSettings();
        toast('المفتاح اتمسح');
        showView('welcome');
      });
    });
    var mSave = $('#mem-save');
    if (mSave) mSave.addEventListener('click', function () {
      var nm = ($('#mem-name') || {}).value || '', nt = ($('#mem-notes') || {}).value || '';
      A.lsSet('ai.mem', JSON.stringify({ name: nm.trim(), notes: nt.trim() }));
      toast('اتحفظ — هفتكرك من دلوقتي');
    });

    $$('#settings-pane [data-prov]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.provider = b.getAttribute('data-prov');
        A.lsSet(A.K.provider, S.provider);
        S.model = A.lsGet(A.K.model(S.provider)) || defaultModel(S.provider);
        var c = activeChat();
        if (c) c.model = S.model;
        S.notice = null;
        save();
        renderSettings();
        setHeader();
      });
    });
    $$('#settings-pane [data-model]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.model = b.getAttribute('data-model');
        var c = activeChat();
        if (c && !c.messages.length) c.model = S.model;
        save(); renderSettings(); setHeader();
      });
    });
    $$('#settings-pane [data-voice]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.voice = b.getAttribute('data-voice');
        A.lsSet('ai.voice', S.voice);
        renderSettings();
        toast('الصوت اتغير');
      });
    });
  }

  /* ---------------- notices ---------------- */
  function noticeHTML(info) {
    var acts = (info.actions || []).map(function (a) {
      if (a.kind === 'link') {
        return '<a class="btn small" href="' + esc(a.href) + '" target="_blank" rel="noopener">' + esc(a.label) + '</a>';
      }
      return '<button class="btn small" type="button" data-act="' + esc(a.act) + '">' + esc(a.label) + '</button>';
    }).join('');
    return '<div class="notice" role="alert"><div class="nhead">' + I.warn + esc(info.title) + '</div>' +
      '<div class="nbody">' + esc(info.body) + '</div><div class="nact">' + acts + '</div></div>';
  }

  function bindNotice() {
    $$('[data-act]').forEach(function (b) {
      if (b.__bound) return;
      b.__bound = true;
      b.addEventListener('click', function () {
        var act = b.getAttribute('data-act');
        if (act === 'settings') showView('settings');
        else if (act === 'key') openKeySheet();
        else if (act === 'retry') {
          var c = activeChat();
          var holder = b.closest('[data-err]');
          var errId = holder && holder.getAttribute('data-err');
          if (c && errId) c.messages = c.messages.filter(function (m) { return m.id !== errId; });
          S.notice = null;
          save();
          renderMessages();
          if (c && c.messages.length && !S.streaming) runAssistant(c);
        }
      });
    });
  }

  /* ---------------- chat rendering ---------------- */
  function emptyStateHTML() {
    return '<div class="empty">' +
      '<div class="orb">✦</div>' +
      '<h2>اسأل أي حاجة</h2>' +
      '<p>اكتب سؤالك، أو ابعت صورة مع سؤالك. وتقدر كمان تعدّل صورك من زرار الصورة فوق.</p>' +
      '<div class="chips">' +
        '<button class="chip" data-say="اكتبلي رسالة قصيرة أبعتها لصاحبي أعتذرله إني اتأخرت عليه">اكتبلي رسالة</button>' +
        '<button class="chip" data-say="لخصلي النقاط المهمة في الموضوع ده: ">لخصلي</button>' +
        '<button class="chip" data-say="اشرحلي ببساطة: ">اشرحلي</button>' +
        '<button class="chip" data-say="' + esc(A.STUDY_PROMPT) + '">ساعدني في بحث</button>' +
        '<button class="chip" data-attach-study="1">' + I.clip + ' صورة صفحة للمذاكرة</button>' +
      '</div></div>';
  }

  function msgHTML(m) {
    if (m.role === 'err') {
      return '<div class="errmark" data-err="' + m.id + '">' + noticeHTML(m.info || A.errorInfo(null)) + '</div>';
    }
    var isUser = m.role === 'user';
    var imgs = (m.imgs && m.imgs.length)
      ? '<div class="imgs">' + m.imgs.map(function (s) { return '<img src="' + s + '" alt="صورة">'; }).join('') + '</div>'
      : '';
    var body;
    if (isUser) body = esc(m.text || '').replace(/\n/g, '<br>');
    else if (m.pending && !m.text) body = '<span class="typing"><i></i><i></i><i></i></span>';
    else body = A.md(m.text || '') + (m.pending ? '<span class="cursor-blink"></span>' : '') +
      (m.cut ? '<div class="cutnote">الرد ده اتقطع — ابعت «كمّل» أو دوس إعادة.</div>' : '');
    var meta = '<div class="meta"><span>' + esc(A.fmtTime(m.ts)) + '</span>' +
      (m.stopped ? '<span>· اتوقف</span>' : '') +
      ((m.text || '').length ? '<button class="act" type="button" data-copy="' + m.id + '">' + I.copy + ' نسخ</button>' : '') +
      (!isUser && !m.pending && (m.text || '').length > 2 ? '<button class="act" type="button" data-speak="' + m.id + '">' + I.speaker + ' اسمعها</button>' : '') +
      (!isUser && !m.pending && (m.text || '').length > 2 ? '<button class="act" type="button" data-share="' + m.id + '">' + I.send + ' شارك</button>' : '') +
      (!isUser && !m.pending ? '<button class="act" type="button" data-regen="' + m.id + '">' + I.refresh + ' إعادة</button>' : '') +
      '</div>';
    return '<div class="msg ' + (isUser ? 'user' : 'ai') + '" data-id="' + m.id + '">' +
      '<div class="bubble">' + imgs + body + '</div>' + meta + '</div>';
  }

  function renderMessages() {
    var box = $('#msgs');
    if (!box) return;
    var c = activeChat();
    if (!c || !c.messages.length) {
      box.innerHTML = emptyStateHTML() + (S.notice ? noticeHTML(S.notice) : '');
      bindChips(); bindNotice(); setHeader();
      return;
    }
    var html = c.messages.map(msgHTML).join('');
    if (S.notice) html += noticeHTML(S.notice);
    box.innerHTML = html;
    bindMsgActions(); bindNotice(); setHeader(); paintSpeak();
  }

  A.STUDY_PROMPT = 'ساعدني في بحث مدرسي لمشروع البكالوريا: اشرح الموضوع ده كأني طالب بكالوريا — ' +
    'شرح مبسط، أهم النقاط، مثال من الحياة، ولو فيه مصادر موثوقة اذكرها بالاسم (زي كتاب أو موقع رسمي). ' +
    'ولو مش متأكد من مصدر قول إنك مش متأكد ومتخترعش مصادر. الموضوع: ';

  function bindChips() {
    $$('#msgs .chip[data-attach-study]').forEach(function (b) {
      b.addEventListener('click', function () {
        var inp = $('#input');
        if (!inp.value.trim()) { inp.value = A.STUDY_PROMPT; autosize(); }
        attachSheet();
      });
    });
    $$('#msgs .chip[data-say]').forEach(function (b) {
      b.addEventListener('click', function () {
        var inp = $('#input');
        inp.value = b.getAttribute('data-say');
        autosize(); inp.focus();
      });
    });
  }

  function bindMsgActions() {
    $$('#msgs [data-copy]').forEach(function (b) {
      b.addEventListener('click', function () {
        var c = activeChat(); if (!c) return;
        var id = b.getAttribute('data-copy');
        var m = c.messages.filter(function (x) { return x.id === id; })[0];
        if (m) copyText(m.text || '', 'اتنسخ');
      });
    });
    $$('#msgs [data-share]').forEach(function (b) {
      b.addEventListener('click', function () { shareSheet(b.getAttribute('data-share')); });
    });
    $$('#msgs [data-speak]').forEach(function (b) {
      b.addEventListener('click', function () { speakMessage(b.getAttribute('data-speak')); });
    });
    $$('#msgs [data-regen]').forEach(function (b) {
      b.addEventListener('click', function () { regenerate(b.getAttribute('data-regen')); });
    });
    $$('#msgs .code-copy').forEach(function (b) {
      b.addEventListener('click', function () {
        var wrap = b.closest('.code');
        var pre = wrap && wrap.querySelector('pre');
        if (pre) copyText(pre.textContent || '', 'الكود اتنسخ');
      });
    });
  }

  function copyText(txt, ok) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast(ok || 'اتنسخ'); },
        function () { fallbackCopy(txt, ok); });
    } else fallbackCopy(txt, ok);
  }
  function fallbackCopy(txt, ok) {
    var ta = document.createElement('textarea');
    ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(ok || 'اتنسخ'); } catch (e) { toast('مش قادر أنسخ'); }
    document.body.removeChild(ta);
  }

  function scrollBottom() { var b = $('#messages'); if (b) b.scrollTop = b.scrollHeight; }
  function stickScroll() {
    var b = $('#messages');
    if (!b) return;
    if (b.scrollHeight - b.scrollTop - b.clientHeight < 240) b.scrollTop = b.scrollHeight;
  }

  /* ---------------- chat flow ---------------- */
  function ensureGreeting() {
    var c = activeChat();
    if (!c) c = newChat();
    if (!c.messages.length) {
      c.messages.push({
        id: A.uid(), role: 'ai', ts: Date.now(),
        text: 'أهلاً بيك 👋 أنا **مساعدي**، مساعدك الذكي بالعربي.\n\n' +
              'اسألني أي حاجة: اشرح، اكتب، لخّص، ترجم، رتّب أفكار، أو ابعت صورة وأنا أقولك فيها إيه.\n\n' +
              'ولو حبيت تسمع الرد، دوس **«اسمعها»** تحت أي رد.'
      });
      c.title = 'محادثة جديدة';
      save();
    }
  }

  function newChat() {
    var c = { id: A.uid(), title: 'محادثة جديدة', ts: Date.now(), model: S.model, messages: [] };
    S.chats.unshift(c);
    S.active = c.id;
    S.notice = null;
    save(); renderChatList(); renderMessages();
    return c;
  }

  function buildHistory(c) {
    return c.messages
      .filter(function (m) { return (m.role === 'user' || m.role === 'ai') && (m.text || (m.imgs && m.imgs.length)); })
      .slice(-24)
      .map(function (m) {
        return { role: m.role === 'ai' ? 'assistant' : 'user', text: m.text || '', imgs: m.imgs || [] };
      });
  }

  async function runAssistant(c) {
    if (S.streaming) return;
    S.notice = null;
    var ai = { id: A.uid(), role: 'ai', text: '', ts: Date.now(), model: c.model || S.model, pending: true };
    c.messages.push(ai);
    S.streaming = true;
    updateComposerState();
    renderMessages();
    var ac = new AbortController();
    S.abort = ac;
    var acc = '';
    var meta = null;
    var gotFirst = false, timedOut = false;
    var hasImg = (function () {
      for (var j = c.messages.length - 1; j >= 0; j--) {
        var mm = c.messages[j];
        if (mm.role === 'user') return !!(mm.imgs && mm.imgs.length);
      }
      return false;
    })();
    var waitMs = hasImg ? 90000 : 45000;      // الصور بتاخد وقت أطول من الكلام
    var watchdog = setTimeout(function () {
      if (gotFirst || acc) return;
      timedOut = true;
      try { ac.abort(); } catch (e) {}
    }, waitMs);
    try {
      meta = await A.chatStream({
        provider: S.provider,
        key: getKey(),
        model: c.model || S.model,
        history: buildHistory(c),
        lastUserText: (function () {
          for (var i = c.messages.length - 1; i >= 0; i--) {
            if (c.messages[i].role === 'user') return c.messages[i].text || '';
          }
          return '';
        })(),
        plan: A.pickModel((function () {
          for (var i = c.messages.length - 1; i >= 0; i--) {
            if (c.messages[i].role === 'user') return c.messages[i].text || '';
          }
          return '';
        })()),
        onRetry: function () {
          var el = document.querySelector('[data-id="' + ai.id + '"] .bubble');
          if (el && !acc) el.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>' +
            '<div class="retryline">بيحاول تاني…</div>';
        },
        onDelta: function (d) {
          if (!gotFirst) { gotFirst = true; clearTimeout(watchdog); }
          acc += d;
          ai.text = acc;
          var el = document.querySelector('[data-id="' + ai.id + '"] .bubble');
          if (el) el.innerHTML = A.md(acc) + '<span class="cursor-blink"></span>';
          stickScroll();
        },
        signal: ac.signal
      });
      ai.pending = false;
      if (meta && meta.finish === 'MAX_TOKENS') ai.cut = true;
      if (!acc) {
        ai.text = (meta && meta.finish === 'SAFETY')
          ? 'جوجل رفضت ترد على السؤال ده (سياسة المحتوى). جرّب تعيد صياغته.'
          : 'مفيش رد رجع من الموديل. جرب تاني.';
      }
    } catch (e) {
      ai.pending = false;
      clearTimeout(watchdog);
      if (timedOut) {
        var i2 = c.messages.indexOf(ai);
        if (i2 >= 0) c.messages.splice(i2, 1);
        c.messages.push({ id: A.uid(), role: 'err', ts: Date.now(), info: {
          kind: 'slow', title: 'السيرفر اتأخر',
          body: 'الرد مخدش وقت معقول (' + Math.round(waitMs / 1000) + ' ثانية). جرّب تاني — غالبًا السيرفر كان بيصحى من النوم.',
          actions: [{ label: 'جرب تاني', act: 'retry' }]
        } });
      } else if (e && e.name === 'AbortError') {
        ai.stopped = true;
        if (!ai.text) ai.text = 'اتوقف.';
      } else {
        var info = A.errorInfo(e, { provider: S.provider, kind: 'chat' });
        var idx = c.messages.indexOf(ai);
        if (idx >= 0 && !ai.text) c.messages.splice(idx, 1);
        else if (ai.text) { ai.stopped = true; ai.cut = true; }
        c.messages.push({ id: A.uid(), role: 'err', info: info, ts: Date.now() });
      }
    } finally {
      clearTimeout(watchdog);
      S.streaming = false;
      S.abort = null;
      updateComposerState();
      c.ts = Date.now();
      if (c.title === 'محادثة جديدة') {
        var first = c.messages.filter(function (m) { return m.role === 'user'; })[0];
        if (first) c.title = (first.text || 'صورة').slice(0, 42);
      }
      save(); renderChatList(); renderMessages(); scrollBottom();
      if (S.handsFree && ai.text && !ai.stopped) { speakMessage(ai.id); afterSpokenThenRecord(); }
    }
  }

  function regenerate(id) {
    if (S.streaming) { toast('استنى الرد الحالي يخلص'); return; }
    var c = activeChat(); if (!c) return;
    var idx = -1;
    for (var i = 0; i < c.messages.length; i++) if (c.messages[i].id === id) { idx = i; break; }
    if (idx < 0) return;
    c.messages = c.messages.slice(0, idx);
    S.notice = null;
    save(); renderMessages(); runAssistant(c);
  }

  function stopStreaming() { if (S.abort) { try { S.abort.abort(); } catch (e) {} } }

  function updateComposerState() {
    var send = $('#btn-send'), stop = $('#btn-stop');
    if (!send) return;
    send.hidden = S.streaming;
    stop.hidden = !S.streaming;
  }

  async function sendMessage() {
    var inp = $('#input');
    var text = (inp.value || '').trim();
    if (!text && !S.attach) return;
    if (!getKey() && !A.endpoint()) { toast('مفيش مفتاح متاح دلوقتي — افتح الإعدادات'); showView('settings'); return; }
    if (S.streaming) { toast('استنى الرد يخلص أو اوقفه'); return; }
    var c = activeChat() || newChat();
    if (!c.model) c.model = S.model;
    var imgs = S.attach ? [S.attach.dataUrl] : [];
    c.messages.push({ id: A.uid(), role: 'user', text: text || 'إيه ده؟', imgs: imgs, ts: Date.now() });
    if (c.title === 'محادثة جديدة') c.title = (text || 'صورة').slice(0, 42);
    clearAttach();
    inp.value = ''; autosize();
    save(); renderMessages(); scrollBottom();
    await runAssistant(c);
  }

  function autosize() {
    var inp = $('#input');
    if (!inp) return;
    inp.style.height = 'auto';
    inp.style.height = Math.min(inp.scrollHeight, Math.round(window.innerHeight * 0.34)) + 'px';
  }

  function setAttach(o) {
    S.attach = o;
    var wrap = $('#attach-prev');
    if (!wrap) return;
    if (!o) { wrap.classList.remove('on'); return; }
    $('#attach-img').src = o.dataUrl;
    $('#attach-size').textContent = o.w + '×' + o.h + ' · ' + Math.round(o.blob.size / 1024) + 'KB';
    wrap.classList.add('on');
  }
  function clearAttach() { setAttach(null); }

  /* ---------------- drawer ---------------- */
  function openDrawer() { renderChatList(); $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); }
  function closeDrawer() { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); }

  function renderChatList() {
    var box = $('#chat-list');
    if (!box) return;
    if (!S.chats.length) {
      box.innerHTML = '<p style="color:#6f7d95;font-size:13px;padding:14px 8px;line-height:1.8">لسه مفيش محادثات. اضغط «محادثة جديدة» وابدأ.</p>';
      return;
    }
    box.innerHTML = S.chats.map(function (c) {
      var last = c.messages.length ? c.messages[c.messages.length - 1] : null;
      var sub = last ? ((last.text || 'صورة').slice(0, 60)) : 'فاضية';
      return '<div class="chat-item' + (c.id === S.active ? ' on' : '') + '" data-id="' + c.id + '">' +
        '<button class="ci" type="button" data-open="' + c.id + '">' +
          '<div class="ct">' + esc(c.title || 'محادثة') + '</div>' +
          '<div class="cs">' + esc(A.fmtDay(c.ts)) + ' · ' + esc(sub) + '</div>' +
        '</button>' +
        '<button class="cmore" type="button" data-more="' + c.id + '" aria-label="خيارات">' + I.pencil + '</button>' +
        '</div>';
    }).join('');
    $$('#chat-list [data-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.active = b.getAttribute('data-open');
        S.notice = null;
        save(); closeDrawer(); showView('chat'); renderMessages(); scrollBottom();
      });
    });
    $$('#chat-list [data-more]').forEach(function (b) {
      b.addEventListener('click', function () { chatOptions(b.getAttribute('data-more')); });
    });
  }

  function chatOptions(id) {
    var c = S.chats.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    openSheet(
      '<h3>' + esc(c.title || 'محادثة') + '</h3>' +
      '<p class="sub">' + c.messages.length + ' رسالة · ' + esc(A.fmtDay(c.ts)) + '</p>' +
      '<div class="sheet-actions">' +
        '<button class="btn" id="opt-rename">' + I.pencil + ' غيّر الاسم</button>' +
        '<button class="btn danger" id="opt-del">' + I.trash + ' امسح المحادثة</button>' +
        '<button class="btn ghost" id="opt-cancel">إلغاء</button>' +
      '</div>'
    );
    $('#opt-cancel').addEventListener('click', closeSheet);
    $('#opt-rename').addEventListener('click', function () {
      openSheet('<h3>اسم المحادثة</h3>' +
        '<div class="field" style="margin-top:10px"><input class="input" id="rn-input" dir="auto" value="' + esc(c.title || '') + '"></div>' +
        '<div class="row" style="margin-top:14px"><button class="btn primary" id="rn-save">حفظ</button>' +
        '<button class="btn ghost" id="rn-cancel">إلغاء</button></div>');
      var inp = $('#rn-input');
      setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 240);
      $('#rn-save').addEventListener('click', function () {
        var v = (inp.value || '').trim();
        if (v) c.title = v.slice(0, 60);
        save(); renderChatList(); renderMessages(); closeSheet();
      });
      $('#rn-cancel').addEventListener('click', closeSheet);
    });
    $('#opt-del').addEventListener('click', function () {
      S.chats = S.chats.filter(function (x) { return x.id !== id; });
      if (S.active === id) S.active = S.chats.length ? S.chats[0].id : null;
      S.notice = null;
      save(); renderChatList(); renderMessages(); closeSheet();
      toast('المحادثة اتمسحت');
    });
  }

  /* ---------------- sheets ---------------- */
  function openSheet(html) {
    $('#sheet-body').innerHTML = html;
    $('#sheet').classList.add('on');
    $('#scrim').classList.add('on');
  }
  function closeSheet() {
    $('#sheet').classList.remove('on');
    if (!$('#drawer').classList.contains('on')) $('#scrim').classList.remove('on');
  }

  function modelSheet() {
    openSheet('<h3>اختار الموديل</h3><p class="sub">كلهم بيفهموا الصور. الأذكى أبطأ شوية، والأسرع أخف.</p>' +
      '<div class="models">' + modelRows(modelList(), S.model, 'data-model') + '</div>');
    $$('#sheet-body [data-model]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.model = b.getAttribute('data-model');
        var c = activeChat();
        if (c && !c.messages.length) c.model = S.model;
        save(); closeSheet(); setHeader(); toast('الموديل اتغير');
      });
    });
  }

  function attachSheet() {
    openSheet('<h3>ابعت صورة</h3><p class="sub">هتتصغّر تلقائي قبل الإرسال عشان ترفع بسرعة.</p>' +
      '<div class="sheet-actions">' +
        '<button class="btn" id="at-cam">' + I.camera + ' صوّر دلوقتي</button>' +
        '<button class="btn" id="at-gal">' + I.gallery + ' من صور الموبايل</button>' +
        '<button class="btn ghost" id="at-cancel">إلغاء</button>' +
      '</div>');
    $('#at-cam').addEventListener('click', function () { closeSheet(); $('#file-chat-cam').click(); });
    $('#at-gal').addEventListener('click', function () { closeSheet(); $('#file-chat').click(); });
    $('#at-cancel').addEventListener('click', closeSheet);
  }

  /* ---------------- image helpers ---------------- */
  async function loadBitmap(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {}
      try { return await createImageBitmap(file); } catch (e) {}
    }
    return await new Promise(function (res, rej) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () { URL.revokeObjectURL(url); res(img); };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('image')); };
      img.src = url;
    });
  }

  async function downscale(file, maxDim, quality) {
    var bmp = await loadBitmap(file);
    var w = bmp.width, h = bmp.height;
    var scale = Math.min(1, maxDim / Math.max(w, h));
    var tw = Math.max(1, Math.round(w * scale)), th = Math.max(1, Math.round(h * scale));
    var c = document.createElement('canvas');
    c.width = tw; c.height = th;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, tw, th);
    var dataUrl = c.toDataURL('image/jpeg', quality);
    var blob = await new Promise(function (res) { c.toBlob(function (b) { res(b); }, 'image/jpeg', quality); });
    if (!blob) {
      var bin = atob(dataUrl.split(',')[1]);
      var u8 = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      blob = new Blob([u8], { type: 'image/jpeg' });
    }
    return { dataUrl: dataUrl, blob: blob, w: tw, h: th };
  }

  /* ---------------- voice out (TTS) ---------------- */
  var q = { id: null, queue: [], playing: false, audio: null, fetching: false };

  function splitSentences(text) {
    var clean = String(text || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_#>`|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    var out = [], buf = '';
    for (var i = 0; i < clean.length; i++) {
      var ch = clean.charAt(i);
      buf += ch;
      if ('.!?؟…'.indexOf(ch) >= 0) {
        if (buf.trim()) out.push(buf.trim());
        buf = '';
      } else if (buf.length > 170 && '،, '.indexOf(ch) >= 0) {
        if (buf.trim()) out.push(buf.trim());
        buf = '';
      }
    }
    if (buf.trim()) out.push(buf.trim());
    if (!out.length) out.push(clean);
    return out.slice(0, 30);
  }

  function paintSpeak() {
    A.$$('#msgs [data-speak]').forEach(function (b) {
      var on = q.id && b.getAttribute('data-speak') === q.id;
      b.classList.toggle('playing', !!on);
      b.innerHTML = on ? (I.pause + ' وقف') : (I.speaker + ' اسمعها');
    });
  }

  function stopAudio() {
    if (q.audio) { try { q.audio.pause(); } catch (e) {} try { q.audio.src = ''; } catch (e) {} }
    q = { id: null, queue: [], playing: false, audio: null, fetching: false };
    paintSpeak();
  }

  function pumpAudio() {
    if (!q.id) return;
    if (q.playing || !q.queue.length) {
      if (!q.playing && !q.queue.length && !q.fetching) { q = { id: null, queue: [], playing: false, audio: null, fetching: false }; paintSpeak(); }
      return;
    }
    var url = q.queue.shift();
    var a = new Audio(url);
    q.audio = a; q.playing = true;
    a.onended = function () { q.playing = false; q.audio = null; pumpAudio(); };
    a.onerror = function () { q.playing = false; q.audio = null; pumpAudio(); };
    var p = a.play();
    if (p && p.catch) p.catch(function () { q.playing = false; q.audio = null; pumpAudio(); });
  }

  async function speakMessage(id) {
    var c = activeChat();
    if (!c) return;
    if (q.id === id) { stopAudio(); return; }
    var m = c.messages.filter(function (x) { return x.id === id; })[0];
    if (!m || !m.text) return;
    if (!getKey() && !A.endpoint()) { toast('مفيش مفتاح متاح دلوقتي'); return; }
    stopAudio();
    q.id = id; q.fetching = true;
    paintSpeak();
    var chunks = m.speech || (m.speech = splitSentences(m.text));
    try {
      for (var i = 0; i < chunks.length; i++) {
        if (q.id !== id) return;
        var url = await A.tts({ key: getKey(), text: chunks[i], voice: S.voice });
        if (q.id !== id) return;
        q.queue.push(url);
        pumpAudio();
      }
    } catch (e) {
      stopAudio();
      S.notice = A.errorInfo(e, { provider: S.provider, kind: 'tts' });
      renderMessages();
    } finally {
      q.fetching = false;
      pumpAudio();
    }
  }

  /* ---------------- voice in (record -> 16k mono WAV) ---------------- */
  var rec = { mr: null, chunks: [], stream: null, t0: 0, timer: null, cancelled: false };

  function paintRecording() {
    var bar = $('#recbar');
    if (!bar) return;
    bar.classList.toggle('on', !!S.recording);
    var t = $('#rectime');
    if (t && S.recording) {
      var s = Math.floor((Date.now() - rec.t0) / 1000);
      t.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
    }
  }

  async function startRecording() {
    if (S.recording || S.transcribing) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      toast('المتصفح ده مش بيسجل صوت'); return;
    }
    if (!getKey() && !A.endpoint()) { toast('مفيش مفتاح متاح دلوقتي'); return; }
    var stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      if (e && e.name === 'NotFoundError') toast('مفيش مايك على الجهاز ده — افتحه من موبايل فيه مايك');
      else if (e && e.name === 'NotAllowedError') toast('محتاج إذن المايك من المتصفح');
      else toast('مش قادر أوصل للمايك');
      return;
    }
    rec.stream = stream; rec.chunks = []; rec.cancelled = false;
    var mr;
    try { mr = new MediaRecorder(stream); } catch (e) { toast('مش قادر أسجل على المتصفح ده'); return; }
    mr.ondataavailable = function (e) { if (e.data && e.data.size) rec.chunks.push(e.data); };
    mr.onstop = onRecordingStop;
    mr.start();
    rec.mr = mr; rec.t0 = Date.now(); S.recording = true;
    paintRecording();
    rec.timer = setInterval(paintRecording, 250);
  }

  function stopRecording(cancelled) {
    rec.cancelled = !!cancelled;
    if (rec.mr && rec.mr.state !== 'inactive') { try { rec.mr.stop(); } catch (e) {} }
    if (rec.stream) { try { rec.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
    clearInterval(rec.timer);
    S.recording = false;
    paintRecording();
  }

  function setTranscribing(on) {
    S.transcribing = on;
    var txt = $('#rectxt');
    if (txt) txt.textContent = on ? 'بفرّغ الكلام…' : 'بسجل… اتكلم عادي';
    var mic = $('#btn-mic');
    if (mic) mic.disabled = on;
  }

  async function onRecordingStop() {
    if (rec.cancelled) return;
    var type = (rec.chunks[0] && rec.chunks[0].type) || 'audio/webm';
    var blob = new Blob(rec.chunks, { type: type });
    if (!blob.size) { toast('مفيش صوت اتسجل'); return; }
    setTranscribing(true);
    toast('بفرّغ الكلام…');
    try {
      var wav = await blobToWav16k(blob);
      var text = '';
      var chain = ['gemini-3.1-flash-lite', 'gemini-3.5-flash'];
      var lastE = null;
      for (var ci = 0; ci < chain.length && !text; ci++) {
        try { text = await A.transcribe({ key: getKey(), wavBase64: wav.base64, model: chain[ci] }); }
        catch (e2) { lastE = e2; if ((e2 && e2.status) !== 429 && (e2 && e2.status) !== 404) break; }
      }
      if (!text) throw (lastE || new Error('no_text'));
      var inp = $('#input');
      inp.value = (inp.value ? inp.value.trim() + ' ' : '') + text.trim();
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.focus();
      if (S.handsFree && inp.value.trim()) { toast('بسمعك… ببعت'); sendMessage(); return; }
      toast('التفريغ جاهز — راجعه وابعته');
    } catch (e) {
      S.notice = A.errorInfo(e, { provider: S.provider, kind: 'chat' });
      renderMessages();
    } finally {
      setTranscribing(false);
    }
  }

  async function blobToWav16k(blob) {
    var ab = await blob.arrayBuffer();
    var AC = window.AudioContext || window.webkitAudioContext;
    var ctx = new AC();
    var decoded = await new Promise(function (res, rej) {
      ctx.decodeAudioData(ab, res, function () { rej(new Error('decode')); });
    });
    var rate = 16000;
    var frames = Math.max(1, Math.ceil(decoded.duration * rate));
    var off = new OfflineAudioContext(1, frames, rate);
    var src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    var rendered = await off.startRendering();
    try { ctx.close(); } catch (e) {}
    var wav = encodeWav(rendered.getChannelData(0), rate);
    return { blob: wav, base64: await blobToBase64(wav) };
  }

  function encodeWav(samples, rate) {
    var buf = new ArrayBuffer(44 + samples.length * 2);
    var v = new DataView(buf);
    function str(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, samples.length * 2, true);
    var o = 44;
    for (var i = 0; i < samples.length; i++, o += 2) {
      var x = Math.max(-1, Math.min(1, samples[i]));
      v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
    }
    return new Blob([buf], { type: 'audio/wav' });
  }

  function blobToBase64(blob) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { var s = String(fr.result); res(s.slice(s.indexOf(',') + 1)); };
      fr.onerror = rej;
      fr.readAsDataURL(blob);
    });
  }


  /* ---------------- hands-free: كلّم وأنا أرد بصوت وأسألك تاني ---------------- */
  S.handsFree = false;
  var hfTimer = null;

  function audioBusy() { return !!(q.id && (q.playing || q.queue.length || q.fetching)); }

  function toggleHandsFree() {
    S.handsFree = !S.handsFree;
    var b = $('#btn-hf');
    if (b) b.classList.toggle('on', S.handsFree);
    clearInterval(hfTimer); hfTimer = null;
    if (S.handsFree) {
      toast('وضع الكلام شغال — اتكلم وأنا هسمعك وأرد عليك بالصوت');
      if (!S.recording) startRecording();
    } else {
      stopAudio();
      if (S.recording) stopRecording(true);
      toast('وضع الكلام اتقفل');
    }
  }

  function afterSpokenThenRecord() {
    if (!S.handsFree) return;
    clearInterval(hfTimer);
    var waited = 0;
    hfTimer = setInterval(function () {
      waited += 700;
      if (!S.handsFree) { clearInterval(hfTimer); return; }
      if (!audioBusy() || waited > 90000) {
        clearInterval(hfTimer); hfTimer = null;
        if (S.handsFree && !S.recording) startRecording();
      }
    }, 700);
  }

  /* ---------------- share an answer ---------------- */
  function answerText(id) {
    var c = activeChat(); if (!c) return '';
    var m = c.messages.filter(function (x) { return x.id === id; })[0];
    return m ? (m.text || '') : '';
  }

  function renderAnswerImage(text, cb) {
    var w = 1080, pad = 64, fs = 34, lh = 56;
    var cvs = document.createElement('canvas');
    var g = cvs.getContext('2d');
    var lines = [];
    text.split('\n').forEach(function (para) {
      var words = (para || '').trim().split(/\s+/), line = '';
      if (!words.length || !words[0]) { lines.push(''); return; }
      words.forEach(function (wd) {
        var test = line ? line + ' ' + wd : wd;
        if (g.measureText(test).width > w - pad * 2 && line) { lines.push(line); line = wd; }
        else line = test;
      });
      if (line) lines.push(line);
      lines.push('');
    });
    var headH = 190;
    var h = headH + Math.max(1, lines.length) * lh + pad;
    cvs.width = w; cvs.height = h;
    g = cvs.getContext('2d');
    var grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#111a33'); grad.addColorStop(1, '#070a12');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7c5cff'; g.fillRect(0, 0, w, 8);
    g.direction = 'rtl'; g.textAlign = 'right';
    g.fillStyle = '#c8b6ff'; g.font = 'bold 44px system-ui, Tahoma, sans-serif';
    g.fillText('مساعدي', w - pad, 92);
    g.fillStyle = '#6f7d95'; g.font = '26px system-ui, Tahoma, sans-serif';
    g.fillText('اتعمل بواسطة البشمهندس فادي مرزق', w - pad, 136);
    g.fillStyle = '#eaf0fa'; g.font = fs + 'px system-ui, Tahoma, sans-serif';
    lines.forEach(function (ln, i) { g.fillText(ln, w - pad, headH + i * lh); });
    cvs.toBlob(function (blob) { cb(blob, cvs.toDataURL('image/png')); }, 'image/png');
  }

  function shareSheet(id) {
    var text = answerText(id);
    if (!text) { toast('مفيش نص أشاركه'); return; }
    openSheet('<h3>' + I.send + ' شارك الرد</h3>' +
      '<p class="sub">واتساب كنص، أو صورة فيها الرد تنفع تتبعت في جروب.</p>' +
      '<div class="sheet-actions" style="flex-direction:column;gap:8px">' +
        '<button class="btn primary block" id="sh-wa">واتساب (نص)</button>' +
        '<button class="btn block" id="sh-img">صورة للرد</button>' +
        '<button class="btn ghost block" id="sh-copy">انسخ النص</button>' +
      '</div>');
    $('#sh-wa').addEventListener('click', function () {
      var url = 'https://wa.me/?text=' + encodeURIComponent(text);
      window.open(url, '_blank');
      closeSheet();
    });
    $('#sh-copy').addEventListener('click', function () {
      try { navigator.clipboard.writeText(text); toast('اتنسخ'); } catch (e) { toast('مش قادر أنسخ'); }
      closeSheet();
    });
    $('#sh-img').addEventListener('click', function () {
      toast('بجهّز الصورة…');
      renderAnswerImage(text, function (blob, dataUrl) {
        var name = 'masaedy-' + Date.now() + '.png';
        var file = null;
        try { file = new File([blob], name, { type: 'image/png' }); } catch (e) {}
        function download() {
          var a = document.createElement('a');
          a.href = dataUrl; a.download = name;
          document.body.appendChild(a); a.click(); a.remove();
          closeSheet(); toast('الصورة اتنزلت — تقدر تبعتها من المعرض');
        }
        if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
          navigator.share({ files: [file], title: 'مساعدي' }).then(closeSheet).catch(function () { download(); });
          return;
        }
        download();
      });
    });
  }

  /* ---------------- reminders (فكّرني) ---------------- */
  var REM_K = 'ai.rems';
  var AR = { '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9','۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9' };

  function normDigits(x) { return String(x || '').replace(/[٠-٩۰-۹]/g, function (c) { return AR[c] || c; }); }

  function loadRems() {
    try { var a = JSON.parse(A.lsGet(REM_K) || '[]'); S.rems = Array.isArray(a) ? a : []; } catch (e) { S.rems = []; }
  }
  function saveRems() { A.lsSet(REM_K, JSON.stringify(S.rems || [])); }

  function sameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function fmtWhen(ts) {
    var d = new Date(ts), now = new Date();
    var tom = new Date(now.getTime() + 86400000);
    var day = sameDay(d, now) ? 'النهاردة' : (sameDay(d, tom) ? 'بكرة' : d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }));
    var h = d.getHours(), m = d.getMinutes();
    var ap = h < 12 ? 'ص' : 'م';
    var h12 = h % 12 || 12;
    return day + ' ' + h12 + ':' + ('0' + m).slice(-2) + ' ' + ap;
  }

  /* يفهم: «ذكرني الساعة 5 عندي كورة» / «فكرني بعد نص ساعة أذاكر» / «بكرة الصبح الساعة 9 محاضرة» */
  function parseReminder(raw) {
    var t = normDigits(raw).replace(/\s+/g, ' ').trim();
    if (!t) return null;
    var now = Date.now(), at = 0, hit = [];
    function grab(re) { var m = re.exec(t); if (m) hit.push(m[0]); return m; }
    var m;
    if ((m = grab(/بعد\s*(?:نص|نصف)\s*ساعة/))) at = now + 30 * 60000;
    else if ((m = grab(/بعد\s*دقيقتين/))) at = now + 2 * 60000;
    else if ((m = grab(/بعد\s*(?:دقيقة|دقيقه)(?!\s*\d)/))) at = now + 60000;
    else if ((m = grab(/بعد\s*ساعتين/))) at = now + 120 * 60000;
    else if ((m = grab(/بعد\s*(\d+)\s*(?:دقيقة|دقايق|دقيقتين|دقائق)/))) at = now + (+m[1]) * 60000;
    else if ((m = grab(/بعد\s*(\d+)\s*(?:ساعة|ساعات|ساعتين)/))) at = now + (+m[1]) * 3600000;
    else if ((m = grab(/بعد\s*ساعة/))) at = now + 3600000;
    if (!at) {
      var tomorrow = /بكرة|بكره|غدا|غداً/.test(t);
      var hm = /الساعة\s*(\d{1,2})(?::(\d{2}))?/.exec(t) || /(?:^|\s)(\d{1,2}):(\d{2})(?:\s|$)/.exec(t);
      var hour = null, min = 0;
      if (hm) { hour = +hm[1]; min = hm[2] ? +hm[2] : 0; hit.push(hm[0].trim()); }
      else {
        var sole = /(?:^|\s)(\d{1,2})(?:\s|$)/.exec(t);
        if (sole) { hour = +sole[1]; hit.push(sole[1]); }
      }
      if (hour === null || hour > 23 || min > 59) return null;
      var pm = /بالليل|بعد الضهر|بعد الظهر|العصر|المغرب|بالعشي|مسا|مساء/.test(t);
      var am = /الصبح|صباح|الفجر/.test(t);
      if (pm && hour < 12) hour += 12;
      else if (am && hour === 12) hour = 0;
      else if (!pm && !am && hour <= 7) hour += 12;
      var d = new Date(); d.setSeconds(0, 0); d.setHours(hour, min, 0, 0);
      if (tomorrow) d.setDate(d.getDate() + 1);
      else if (d.getTime() <= now) d.setDate(d.getDate() + 1);
      at = d.getTime();
    }
    var body = t;
    hit.forEach(function (h) { body = body.split(h).join(' '); });
    body = body.replace(/^\s*(?:فكرني|فكّرني|ذكرني|ذكرّني|افتكرني|نبهني)\s*/,'')
               .replace(/(?:بكرة|بكره|النهاردة|بالليل|الصبح|بعد الضهر|بعد الظهر|النهارده)/g,' ')
               .replace(/\s+/g, ' ').trim();
    if (!body) body = 'فكّرني بحاجة';
    var action = null;
    if (/^(?:اتصل|كلم)\s/.test(body) || /^(?:اتصل|كلم)$/.test(body)) action = 'call';
    else if (/^(?:ابعت|راسل)\s/.test(body)) action = 'wa';
    return { at: at, body: body, action: action, raw: t };
  }

  function canNotify() { return ('Notification' in window); }

  function askNotify() {
    if (!canNotify() || Notification.permission !== 'default') return;
    try { Notification.requestPermission(); } catch (e) {}
  }

  function fireRem(r) {
    r.fired = true;
    var opts = { body: r.body, icon: 'icon-192.png', badge: 'icon-192.png', tag: r.id, dir: 'rtl', lang: 'ar' };
    var viaSW = false;
    if (canNotify() && Notification.permission === 'granted' && navigator.serviceWorker) {
      navigator.serviceWorker.ready.then(function (reg) {
        try { reg.showNotification('مساعدي — فكّرني', opts); } catch (e) {}
      }).catch(function () {});
      viaSW = true;
    } else if (canNotify() && Notification.permission === 'granted') {
      try { new Notification('مساعدي — فكّرني', opts); viaSW = true; } catch (e) {}
    }
    toast('⏰ ' + r.body);
    if (r.action === 'call' || r.action === 'wa') S.notice = null;
    renderMessages();
  }

  function tickRems() {
    var now = Date.now(), changed = false;
    (S.rems || []).forEach(function (r) { if (!r.fired && r.at <= now + 400) { fireRem(r); changed = true; } });
    if (changed) { saveRems(); if ($('#sheet') && $('#sheet').classList.contains('on')) remSheet(); }
  }

  function remRow(r) {
    return '<div class="rem-row" data-rem="' + r.id + '">' +
      '<div class="rem-main"><b>' + esc(r.body) + '</b><span>' + fmtWhen(r.at) + (r.fired ? ' · فات' : '') + '</span></div>' +
      (r.action === 'call' ? '<a class="btn small" href="tel:">اتصل</a>' : '') +
      (r.action === 'wa' ? '<a class="btn small" href="https://wa.me/?text=' + encodeURIComponent(r.body) + '" target="_blank" rel="noopener">واتساب</a>' : '') +
      '<button class="icon-btn" data-rem-del="' + r.id + '" aria-label="امسح">' + I.close + '</button>' +
    '</div>';
  }

  function remSheet() {
    var list = (S.rems || []).slice().sort(function (a, b) { return a.at - b.at; });
    var soon = list.filter(function (r) { return !r.fired; });
    openSheet('<h3>' + I.bell + ' فكّرني</h3>' +
      '<p class="sub">اكتب بالعادي: «ذكرني الساعة 5 عندي كورة» أو «فكرني بعد نص ساعة أذاكر».</p>' +
      '<div class="rem-input"><input id="rem-text" placeholder="اكتب التذكير…"><button class="btn primary" id="rem-add">احفظ</button></div>' +
      '<div class="rem-prev" id="rem-prev"></div>' +
      (soon.length ? '<div class="rem-list">' + soon.map(remRow).join('') + '</div>' : '<p class="sub" style="margin-top:14px">مفيش تذكيرات جاية.</p>') +
      '<p class="note">التنبيه بيوصلك وانت فاتح التطبيق أو في الخلفية. لو قفلته خالص، التنبيه محتاج سيرفر — ده اللي بنشتغل عليه دلوقتي.</p>');
    var inp = $('#rem-text'), prev = $('#rem-prev');
    function paint() {
      var r = parseReminder(inp.value);
      prev.innerHTML = !inp.value.trim() ? '' : (r ? '⏰ ' + fmtWhen(r.at) + ' — ' + esc(r.body) : 'مش فاهم الوقت. جرّب: «الساعة 5» أو «بكرة الصبح 9» أو «بعد نص ساعة».');
    }
    inp.addEventListener('input', paint);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    function add() {
      var r = parseReminder(inp.value);
      if (!r) { toast('مش فاهم الوقت — جرّب «الساعة 5» أو «بعد نص ساعة»'); return; }
      r.id = A.uid();
      r.fired = false;
      S.rems.push(r);
      saveRems(); askNotify(); remSheet();
      toast('هفكّرك ' + fmtWhen(r.at));
      tickRems();
    }
    $('#rem-add').addEventListener('click', add);
    $$('#sheet-body [data-rem-del]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-rem-del');
        S.rems = S.rems.filter(function (r) { return r.id !== id; });
        saveRems(); remSheet(); toast('اتمسح');
      });
    });
    setTimeout(function () { inp.focus(); }, 80);
  }

  /* ---------------- wiring ---------------- */
  function wire() {
    $('#btn-menu').addEventListener('click', openDrawer);
    $('#btn-newtop').addEventListener('click', function () { showView('chat'); newChat(); toast('محادثة جديدة'); });
    $('#drawer-close').addEventListener('click', closeDrawer);
    $('#scrim').addEventListener('click', function () { closeDrawer(); closeSheet(); });
    $('#btn-new').addEventListener('click', function () { closeDrawer(); showView('chat'); newChat(); });
    $('#btn-rem').addEventListener('click', remSheet);
    $('#btn-gear').addEventListener('click', function () { showView('settings'); });
    $('#drawer-gear').addEventListener('click', function () { closeDrawer(); showView('settings'); });

    $('#composer').addEventListener('submit', function (e) { e.preventDefault(); sendMessage(); });
    $('#btn-stop').addEventListener('click', stopStreaming);
    $('#btn-attach').addEventListener('click', attachSheet);
    $('#btn-mic').addEventListener('click', function () {
      if (S.recording) stopRecording(false); else startRecording();
    });
    $('#btn-hf').addEventListener('click', toggleHandsFree);
    $('#rec-stop').addEventListener('click', function () { stopRecording(false); });
    $('#rec-cancel').addEventListener('click', function () { stopRecording(true); toast('اتلغى التسجيل'); });
    $('#attach-del').addEventListener('click', clearAttach);

    var inp = $('#input');
    inp.addEventListener('input', function () {
      autosize();
      var send = $('#btn-send');
      if (send) send.disabled = !inp.value.trim() && !S.attach;
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer:fine)').matches) {
        e.preventDefault(); sendMessage();
      }
    });

    $('#file-chat').addEventListener('change', onChatFile);
    $('#file-chat-cam').addEventListener('change', onChatFile);

    var s0 = $('#btn-send');
    if (s0) s0.disabled = true;

    window.addEventListener('online', function () { toast('رجعت النت'); });
    window.addEventListener('offline', function () { toast('النت قطع'); });
  }

  async function onChatFile(e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    toast('بجهّز الصورة…');
    try {
      var o = await downscale(f, 1280, 0.85);
      setAttach(o);
      var send = $('#btn-send');
      if (send) send.disabled = false;
      var inp = $('#input');
      if (inp) inp.focus();
    } catch (err) { toast('مش قادر أقرا الصورة دي'); }
  }

  /* ---------------- PWA ---------------- */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloaded) return;
      reloaded = true;
      var v = document.documentElement.getAttribute('data-build') || '';
      if (A.lsGet(A.K.swreload) !== v) { A.lsSet(A.K.swreload, v); location.reload(); }
    });
    navigator.serviceWorker.register('sw.js').catch(function () {});
    // تأكد إن الجهاز شايل آخر نسخة: قارن build.json (من غير كاش) واعمل reload مرة واحدة
    try {
      fetch('build.json?x=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
        var v = (j && j.v) || '';
        var mine = document.documentElement.getAttribute('data-build') || '';
        if (v && mine && v !== mine && !sessionStorage.getItem('reloadedFor')) {
          sessionStorage.setItem('reloadedFor', v);
          if ('caches' in window) caches.keys().then(function (ks) { ks.forEach(function (k) { caches.delete(k); }); });
          location.reload();
        }
      }).catch(function () {});
    } catch (e) {}
  }

  /* debug hooks (screenshots of error states): ?demo=402 | ?demo=429img | ?demo=401 */
  A.demo = function (d) {
    d = String(d || '').toLowerCase();
    if (d === '402') {
      S.notice = A.errorInfo({ status: 402, reason: 'card_required' }, { provider: 'exp', kind: 'chat' });
      showView('chat'); renderMessages();
    } else if (d === '401') {
      S.notice = A.errorInfo({ status: 400, reason: 'API_KEY_INVALID' }, { provider: 'gemini', kind: 'chat' });
      showView('chat'); renderMessages();
    } else if (d === 'chat') {
      var c = activeChat() || newChat();
      c.messages = [
        { id: A.uid(), role: 'user', text: 'اشرحلي الفرق بين الذكاء الاصطناعي والتعلم الآلي ببساطة', ts: Date.now() - 60000 },
        { id: A.uid(), role: 'ai', text: 'ببساطة كده:\n\n- **الذكاء الاصطناعي** هو المجال الكبير: أي برنامج بياخد قرارات ذكية.\n- **التعلم الآلي** جزء منه: البرنامج بيتعلم من بيانات بدل ما حد يكتبله كل قاعدة.\n\nمثال سريع: فلتر السبام في الإيميل بيتعلم من رسائل اتعلّمت عليها قبل كده.\n\n```js\nconst مثال = "الكود بيتكتب في بلوك منفصل";\n```', ts: Date.now() - 30000 }
      ];
      S.notice = null;
      showView('chat'); renderMessages(); scrollBottom();
    }
  };

  function demoHook() {
    var m = /[?&]demo=([a-z0-9]+)/i.exec(location.search);
    if (m) A.demo(m[1]);
  }

  function init() {
    loadState();
    var app = $('#app');
    app.innerHTML = shellHTML();
    app.hidden = false;
    var boot = $('#boot');
    if (boot) boot.remove();
    window.__appReady = true;
    wire();
    renderChatList();

    showView('chat');
    ensureGreeting();
    if (!getKey() && !A.endpoint()) {
      S.notice = {
        kind: 'nokey', title: 'محتاج مفتاح مرة واحدة بس',
        body: 'التطبيق محتاج مفتاح Google AI Studio عشان يرد. حطه من الإعدادات مرة واحدة، وهيتحفظ على الجهاز ده ويفضل شغال.',
        actions: [{ label: 'حط المفتاح', act: 'key' }, { label: 'هات مفتاح', kind: 'link', href: A.PROVIDERS.gemini.keyUrl }]
      };
    }
    renderMessages();
    scrollBottom();
    if (getKey()) checkKey(true);


    loadRems();
    setTimeout(tickRems, 1200);
    setInterval(tickRems, 15000);
    demoHook();
    registerSW();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setHeader(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(AI);
