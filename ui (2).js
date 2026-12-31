/* مساعدي — UI: shell, chat, history, settings, photo editor */
(function (A) {
  'use strict';

  var $ = A.$, $$ = A.$$, esc = A.esc, I = A.I;

  var S = {
    chats: [], active: null,
    provider: 'gemini', model: '', emodel: '',
    gmodels: null,
    streaming: false, abort: null,
    attach: null, notice: null,
    editing: false, editImg: null, editResult: null, editErr: null, editPrompt: '',
    view: 'chat', build: 'dev'
  };
  A.S = S;

  function prov() { return A.PROVIDERS[S.provider] || A.PROVIDERS.gemini; }
  function getKey() { return A.getKey(S.provider); }

  function defaultModel(p) {
    return p === 'gemini' ? 'gemini-3.8-flash' : 'claude-sonnet-5.5';
  }
  function defaultImageModel(p) {
    return (A.PROVIDERS[p] || A.PROVIDERS.gemini).image[0].id;
  }

  function modelList() {
    if (S.provider === 'gemini' && S.gmodels && S.gmodels.length) {
      var known = {};
      A.PROVIDERS.gemini.chat.forEach(function (m) { known[m.id] = m; });
      var list = S.gmodels.map(function (id) {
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

  function imageModelList() { return prov().image; }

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
    S.emodel = A.lsGet(A.K.emodel) || defaultImageModel(S.provider);
    var gm = A.lsGet(A.K.gmodels);
    if (gm) { try { var o = JSON.parse(gm); if (o && Array.isArray(o.ids)) S.gmodels = o.ids; } catch (e) {} }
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
    A.lsSet(A.K.emodel, S.emodel);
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
        '<div class="titles"><div class="t1" id="hdr-title">مساعدي</div>' +
          '<div class="t2" id="hdr-sub">ذكاء اصطناعي بالعربي</div></div>' +
        '<button class="icon-btn" id="btn-photo" aria-label="تعديل صورة">' + I.photo + '</button>' +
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
            '<form class="composer" id="composer" autocomplete="off">' +
              '<button type="button" class="cbtn" id="btn-attach" aria-label="إرفاق صورة">' + I.clip + '</button>' +
              '<textarea id="input" rows="1" placeholder="اكتب سؤالك… أو ابعت صورة"></textarea>' +
              '<button type="submit" class="cbtn send" id="btn-send" aria-label="إرسال">' + I.send + '</button>' +
              '<button type="button" class="cbtn stop" id="btn-stop" hidden aria-label="إيقاف">' + I.stop + '</button>' +
            '</form>' +
            '<div class="hint">المفتاح على جهازك بس · الردود ممكن تغلط، راجعها</div>' +
          '</div></div>' +
        '</section>' +
        '<section class="view" id="view-welcome"><div class="pane" id="welcome-pane"></div></section>' +
        '<section class="view" id="view-settings"><div class="pane" id="settings-pane"></div></section>' +
        '<section class="view" id="view-edit"><div class="pane" id="edit-pane"></div></section>' +
      '</main>' +
      '<aside class="drawer" id="drawer">' +
        '<div class="drawer-head"><div class="brand"><span class="mini">✦</span> محادثاتي</div>' +
          '<button class="icon-btn" id="drawer-close" aria-label="إغلاق">' + I.close + '</button></div>' +
        '<button class="btn primary block" id="btn-new" style="margin-bottom:10px">' + I.plus + ' محادثة جديدة</button>' +
        '<div class="chat-list" id="chat-list"></div>' +
        '<div class="drawer-foot">' +
          '<button class="btn" id="drawer-photo">' + I.photo + ' تعديل صورة</button>' +
          '<button class="btn" id="drawer-gear">' + I.gear + ' إعدادات</button>' +
        '</div>' +
      '</aside>' +
      '<div class="scrim" id="scrim"></div>' +
      '<div class="sheet" id="sheet"><div class="grab"></div><div id="sheet-body"></div></div>' +
      '<div class="toast" id="toast"></div>' +
      '<input type="file" id="file-chat" accept="image/*" hidden>' +
      '<input type="file" id="file-chat-cam" accept="image/*" capture="environment" hidden>' +
      '<input type="file" id="file-edit" accept="image/*" hidden>' +
      '<input type="file" id="file-edit-cam" accept="image/*" capture="environment" hidden>';
  }

  function showView(name) {
    S.view = name;
    ['chat', 'welcome', 'settings', 'edit'].forEach(function (v) {
      var el = $('#view-' + v);
      if (el) el.classList.toggle('on', v === name);
    });
    if (name === 'chat') setHeader();
    if (name === 'settings') renderSettings();
    if (name === 'edit') renderEditor();
    if (name === 'welcome') renderWelcome();
  }
  A.showView = showView;

  function setHeader() {
    var t1 = $('#hdr-title'), t2 = $('#hdr-sub');
    if (!t1) return;
    if (S.view === 'settings') { t1.textContent = 'الإعدادات'; t2.textContent = 'المفتاح والموديلات'; return; }
    if (S.view === 'edit') { t1.textContent = 'تعديل صورة'; t2.textContent = 'قوله عايز تغيّر إيه'; return; }
    if (S.view === 'welcome') { t1.textContent = 'أهلاً بيك'; t2.textContent = 'خطوة واحدة ونبدأ'; return; }
    var c = activeChat();
    t1.textContent = (c && c.title) ? c.title : 'محادثة جديدة';
    var m = modelList().filter(function (x) { return x.id === S.model; })[0];
    t2.textContent = (m ? m.name : S.model) + ' · ' + prov().label;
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
      '<h3>حط مفتاح ' + esc(p.label) + '</h3>' +
      '<p class="sub">المفتاح بيتحفظ على الجهاز ده بس. مش بيتبعت لحد ومش موجود في كود التطبيق.</p>' +
      '<div class="field"><label for="key-input">المفتاح</label>' +
        '<input class="input" id="key-input" dir="ltr" type="password" placeholder="' +
        (S.provider === 'gemini' ? 'AIza...' : 'sk-...') + '" autocomplete="off" autocapitalize="off" spellcheck="false"></div>' +
      extra +
      '<div class="row" style="margin-top:14px">' +
        '<button class="btn primary" id="key-save">حفظ وابدأ</button>' +
        '<button class="btn ghost" id="key-cancel">بعدين</button>' +
      '</div>'
    );
    var inp = $('#key-input');
    setTimeout(function () { try { inp.focus(); } catch (e) {} }, 260);
    $('#key-save').addEventListener('click', function () {
      var v = (inp.value || '').trim();
      if (v.length < 8) { toast('المفتاح قصير أوي — اتأكد إنك نسخته كامل'); return; }
      A.setKey(S.provider, v);
      closeSheet();
      toast('المفتاح اتحفظ');
      S.notice = null;
      showView('chat');
      renderMessages();
      checkKey(true);
    });
    $('#key-cancel').addEventListener('click', closeSheet);
  }

  async function checkKey(silent) {
    if (!getKey()) { if (!silent) toast('مفيش مفتاح محفوظ'); return false; }
    try {
      var list = await A.listModels(S.provider, getKey());
      if (S.provider === 'gemini') {
        var ids = list.map(function (m) { return m.id; });
        var imgs = ids.filter(function (id) { return /image/i.test(id); });
        if (ids.length) {
          S.gmodels = ids;
          A.lsSet(A.K.gmodels, JSON.stringify({ at: Date.now(), ids: ids }));
          if (ids.indexOf(S.model) === -1) {
            var pref = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.1-pro-preview', 'gemini-2.5-pro', 'gemini-2.5-flash'].filter(function (x) {
              return ids.indexOf(x) >= 0;
            })[0] || ids[0];
            S.model = pref;
            save();
          }
          if (imgs.length && imgs.indexOf(S.emodel) === -1) S.emodel = imgs[0];
        }
      }
      if (!silent) toast('المفتاح شغال ✓');
      renderSettings();
      setHeader();
      return true;
    } catch (e) {
      var info = A.errorInfo(e, { provider: S.provider, kind: 'chat' });
      if (!silent) toast(info.title);
      S.notice = info;
      showView('chat');
      renderMessages();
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
    var provRows = ['gemini', 'exp'].map(function (id) {
      var pr = A.PROVIDERS[id];
      return '<button class="model' + (id === S.provider ? ' on' : '') + '" type="button" data-prov="' + id + '">' +
        '<span class="dot"></span><span class="mi"><span class="mn">' + esc(pr.label) +
        (id === 'gemini' ? '<span class="tag">مجاني</span>' : '') + '</span>' +
        '<span class="md">' + esc(pr.hint) + '</span></span></button>';
    }).join('');

    pane.innerHTML = '<div class="pane-inner">' +
      '<div class="card"><h3>' + I.globe + ' مزوّد الخدمة</h3><div class="models">' + provRows + '</div></div>' +
      '<div class="card"><h3>' + I.key + ' مفتاح ' + esc(p.label) + '</h3>' +
        (k
          ? '<div class="keyrow"><div class="keymask">' + esc(A.maskKey(k)) + '</div></div>' +
            '<p style="margin-top:9px">محفوظ على الجهاز ده بس. اللي ظاهر هنا مقنّع — مفيش طريقة تعرضه كامل تاني.</p>'
          : '<p>مفيش مفتاح محفوظ للمزوّد ده. حط مفتاحك عشان التطبيق يشتغل.</p>') +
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
      '</div>' +
      '<div class="card"><h3>' + I.spark + ' موديل الشات</h3><div class="models">' +
        modelRows(modelList(), S.model, 'data-model') + '</div>' +
        (S.provider === 'gemini'
          ? '<p style="margin-top:10px;font-size:12px;color:#6f7d95">القايمة دي جايه من حسابك انت على جوجل.</p>'
          : '') +
      '</div>' +
      '<div class="card"><h3>' + I.photo + ' موديل تعديل الصور</h3><div class="models">' +
        modelRows(imageModelList(), S.emodel, 'data-emodel') + '</div></div>' +
      '<div class="card"><h3>' + I.check + ' عن التطبيق</h3>' +
        '<p>مساعدي — تطبيق ذكاء اصطناعي بالعربي. الشات والصور على موديلات جوجل جيميناي (أو Experiential Labs لو اخترته)، ' +
        'والمفتاح والمحادثات كلها على جهازك انت بس.</p>' +
        '<p style="margin-top:8px;color:#6f7d95;font-size:12px">نسخة البناء: ' + esc(S.build) + '</p>' +
      '</div>' +
      '<button class="btn ghost block" id="s-back">' + I.back + ' رجوع للشات</button>' +
    '</div>';

    $('#s-key').addEventListener('click', openKeySheet);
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
    $$('#settings-pane [data-prov]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.provider = b.getAttribute('data-prov');
        A.lsSet(A.K.provider, S.provider);
        S.model = A.lsGet(A.K.model(S.provider)) || defaultModel(S.provider);
        S.emodel = A.lsGet(A.K.emodel) || defaultImageModel(S.provider);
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
    $$('#settings-pane [data-emodel]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.emodel = b.getAttribute('data-emodel');
        save(); renderSettings();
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
        else if (act === 'emodel') imageModelSheet();
        else if (act === 'retry') {
          S.notice = null;
          if (S.view === 'edit') { renderEditor(); runEdit(); return; }
          var c = activeChat();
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
        '<button class="chip" data-say="اشرحلي الفرق بين الذكاء الاصطناعي والتعلم الآلي ببساطة">اشرحلي حاجة صعبة ببساطة</button>' +
        '<button class="chip" data-say="اكتبلي رسالة قصيرة أبعتها لصاحبي أعتذرله إني اتأخرت عليه">اكتبلي رسالة</button>' +
        '<button class="chip" data-say="اقترحلي 5 أفكار لمشروع بسيط أقدر أعمله">أفكار لمشروع</button>' +
        '<button class="chip" data-say="ترجملي الجملة دي للإنجليزي: أنا مبسوط إني بدأت">ترجملي</button>' +
      '</div></div>';
  }

  function msgHTML(m) {
    var isUser = m.role === 'user';
    var imgs = (m.imgs && m.imgs.length)
      ? '<div class="imgs">' + m.imgs.map(function (s) { return '<img src="' + s + '" alt="صورة">'; }).join('') + '</div>'
      : '';
    var body;
    if (isUser) body = esc(m.text || '').replace(/\n/g, '<br>');
    else if (m.pending && !m.text) body = '<span class="typing"><i></i><i></i><i></i></span>';
    else body = A.md(m.text || '') + (m.pending ? '<span class="cursor-blink"></span>' : '');
    var meta = '<div class="meta"><span>' + esc(A.fmtTime(m.ts)) + '</span>' +
      (m.stopped ? '<span>· اتوقف</span>' : '') +
      ((m.text || '').length ? '<button class="act" type="button" data-copy="' + m.id + '">' + I.copy + ' نسخ</button>' : '') +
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
    bindMsgActions(); bindNotice(); setHeader();
  }

  function bindChips() {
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
    try {
      meta = await A.chatStream({
        provider: S.provider,
        key: getKey(),
        model: c.model || S.model,
        history: buildHistory(c),
        onDelta: function (d) {
          acc += d;
          ai.text = acc;
          var el = document.querySelector('[data-id="' + ai.id + '"] .bubble');
          if (el) el.innerHTML = A.md(acc) + '<span class="cursor-blink"></span>';
          stickScroll();
        },
        signal: ac.signal
      });
      ai.pending = false;
      if (!acc) {
        ai.text = (meta && meta.finish === 'SAFETY')
          ? 'جوجل رفضت ترد على السؤال ده (سياسة المحتوى). جرّب تعيد صياغته.'
          : 'مفيش رد رجع من الموديل. جرب تاني.';
      }
    } catch (e) {
      ai.pending = false;
      if (e && e.name === 'AbortError') {
        ai.stopped = true;
        if (!ai.text) ai.text = 'اتوقف.';
      } else {
        var info = A.errorInfo(e, { provider: S.provider, kind: 'chat' });
        var idx = c.messages.indexOf(ai);
        if (idx >= 0 && !ai.text) c.messages.splice(idx, 1);
        else if (ai.text) ai.stopped = true;
        S.notice = info;
      }
    } finally {
      S.streaming = false;
      S.abort = null;
      updateComposerState();
      c.ts = Date.now();
      if (c.title === 'محادثة جديدة') {
        var first = c.messages.filter(function (m) { return m.role === 'user'; })[0];
        if (first) c.title = (first.text || 'صورة').slice(0, 42);
      }
      save(); renderChatList(); renderMessages(); scrollBottom();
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
    if (!getKey()) { openKeySheet(); return; }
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

  function imageModelSheet() {
    openSheet('<h3>موديل تعديل الصور</h3><p class="sub">ده الموديل اللي بيعدّل صورتك.</p>' +
      '<div class="models">' + modelRows(imageModelList(), S.emodel, 'data-emodel') + '</div>');
    $$('#sheet-body [data-emodel]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.emodel = b.getAttribute('data-emodel');
        save(); closeSheet(); renderEditor(); toast('موديل الصور اتغير');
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

  /* ---------------- photo editor ---------------- */
  var QUICK = ['خليها بالليل', 'شيل الشخص ده', 'خليها كرتون', 'غيّر الخلفية لسماء', 'خليها أبيض وأسود', 'حسّن الإضاءة'];

  function renderEditor() {
    var pane = $('#edit-pane');
    if (!pane) return;
    setHeader();
    var img = S.editImg, res = S.editResult;
    var html = '<div class="pane-inner editor-body">' +
      '<button class="btn ghost" id="ed-back" style="align-self:flex-start">' + I.back + ' رجوع للشات</button>';

    if (!img) {
      html += '<div class="card"><h3>' + I.photo + ' عدّل صورة بالذكاء الاصطناعي</h3>' +
        '<p>اختار صورة من الموبايل أو صوّر واحدة، وبعدين اكتب عايز تغيّر إيه بالظبط.</p></div>' +
        '<div class="drop">' + I.gallery +
          '<p>الصورة بتتصغّر تلقائي قبل الرفع عشان ترفع بسرعة</p>' +
          '<div class="row" style="width:100%">' +
            '<button class="btn primary" id="ed-cam">' + I.camera + ' صوّر</button>' +
            '<button class="btn" id="ed-gal">' + I.gallery + ' من الصور</button>' +
          '</div></div>' +
        '<div class="card"><h3>' + I.spark + ' أمثلة</h3>' +
          '<p>' + QUICK.map(function (q) { return '«' + esc(q) + '»'; }).join(' · ') + '</p></div>';
    } else {
      html += '<div class="picked"><div class="imgwrap">' +
          '<img src="' + img.dataUrl + '" alt="الصورة الأصلية">' +
          '<button class="x" id="ed-x" type="button" aria-label="شيل الصورة">' + I.close + '</button></div>' +
          '<div class="hint" style="padding:0;text-align:start">' + img.w + '×' + img.h + ' · ' +
            Math.round(img.blob.size / 1024) + 'KB بعد التصغير</div></div>';

      html += '<div class="prompt-box">' +
        '<label style="font-size:12.5px;font-weight:700;color:#97a5bd" for="ed-prompt">عايز تغيّر إيه؟</label>' +
        '<textarea id="ed-prompt" dir="auto" placeholder="مثال: خليها بالليل، شيل الشخص اللي على الشمال، خليها كرتون…">' + esc(S.editPrompt) + '</textarea>' +
        '<div class="qchips">' + QUICK.map(function (q) {
          return '<button class="qchip" type="button" data-q="' + esc(q) + '">' + esc(q) + '</button>';
        }).join('') + '</div>' +
        '<button class="chip" id="ed-model" type="button" style="align-self:flex-start">' +
          I.spark + ' الموديل: ' + esc((imageModelList().filter(function (m) { return m.id === S.emodel; })[0] || {}).name || S.emodel) +
        '</button>' +
        '<button class="btn primary block" id="ed-run"' + (S.editing ? ' disabled' : '') + '>' +
          (S.editing ? 'بعدّل الصورة…' : I.spark + ' عدّل الصورة') + '</button>' +
      '</div>';

      html += '<div class="progress" id="ed-progress"' + (S.editing ? '' : ' hidden') + '>' +
        '<div class="ptxt"><span id="ed-ptxt">بجهّز الصورة…</span><span id="ed-pct">0%</span></div>' +
        '<div class="track"><div class="fill" id="ed-fill"></div></div></div>';

      if (S.editErr) html += noticeHTML(S.editErr);

      if (res) {
        html += '<div class="compare"><div class="frame">' +
            '<img src="' + img.dataUrl + '" alt="قبل">' +
            '<img class="after-img" id="cmp-after" src="' + res + '" alt="بعد">' +
            '<div class="divider" id="cmp-div"></div>' +
            '<span class="lbl before">قبل</span><span class="lbl after">بعد</span></div>' +
          '<input class="range" id="cmp-range" type="range" min="0" max="100" value="50" aria-label="قارن قبل وبعد">' +
          '<div class="row">' +
            '<button class="btn primary" id="ed-save">' + I.save + ' احفظ الصورة</button>' +
            '<button class="btn" id="ed-share">' + I.share + ' شارك</button>' +
          '</div>' +
          '<div class="row">' +
            '<button class="btn ghost" id="ed-again">عدّل تاني على النتيجة</button>' +
            '<button class="btn ghost" id="ed-reset">صورة جديدة</button>' +
          '</div></div>';
      }
    }
    html += '</div>';
    pane.innerHTML = html;

    $('#ed-back').addEventListener('click', function () { showView('chat'); renderMessages(); });
    if ($('#ed-cam')) $('#ed-cam').addEventListener('click', function () { $('#file-edit-cam').click(); });
    if ($('#ed-gal')) $('#ed-gal').addEventListener('click', function () { $('#file-edit').click(); });
    if ($('#ed-x')) $('#ed-x').addEventListener('click', function () {
      S.editImg = null; S.editResult = null; S.editErr = null; S.editPrompt = '';
      renderEditor();
    });
    var ta = $('#ed-prompt');
    if (ta) {
      ta.addEventListener('input', function () { S.editPrompt = ta.value; });
      $$('#edit-pane .qchip').forEach(function (b) {
        b.addEventListener('click', function () {
          var q = b.getAttribute('data-q');
          ta.value = ta.value ? (ta.value.replace(/[،,]\s*$/, '') + '، ' + q) : q;
          S.editPrompt = ta.value;
          ta.focus();
        });
      });
    }
    if ($('#ed-model')) $('#ed-model').addEventListener('click', imageModelSheet);
    if ($('#ed-run')) $('#ed-run').addEventListener('click', runEdit);

    var rng = $('#cmp-range');
    if (rng) {
      var apply = function () {
        var v = +rng.value;
        var after = $('#cmp-after'), div = $('#cmp-div');
        if (after) after.style.clipPath = 'inset(0 0 0 ' + v + '%)';
        if (div) div.style.left = v + '%';
      };
      rng.addEventListener('input', apply);
      apply();
    }
    if ($('#ed-save')) $('#ed-save').addEventListener('click', saveResult);
    if ($('#ed-share')) $('#ed-share').addEventListener('click', shareResult);
    if ($('#ed-again')) $('#ed-again').addEventListener('click', async function () {
      var src = S.editResult;
      if (!src) return;
      try {
        var blob = await (await fetch(src)).blob();
        var dims = await loadBitmap(blob);
        S.editImg = { dataUrl: src, blob: blob, w: dims.width, h: dims.height };
        S.editResult = null; S.editErr = null;
      } catch (e) {}
      renderEditor();
    });
    if ($('#ed-reset')) $('#ed-reset').addEventListener('click', function () {
      S.editImg = null; S.editResult = null; S.editErr = null; S.editPrompt = '';
      renderEditor();
    });
    bindNotice();
  }

  function setProgress(p, label) {
    var fill = $('#ed-fill'), pct = $('#ed-pct'), txt = $('#ed-ptxt'), wrap = $('#ed-progress');
    if (!fill) return;
    if (wrap) wrap.hidden = false;
    var v = Math.round(A.clamp(p, 0, 1) * 100);
    fill.style.width = v + '%';
    if (pct) pct.textContent = v + '%';
    if (txt && label) txt.textContent = label;
  }

  var tickTimer = null;
  function startTick() {
    var p = 0.06;
    stopTick();
    tickTimer = setInterval(function () {
      p = Math.min(0.9, p + 0.02 + Math.random() * 0.02);
      setProgress(p, 'بعدّل الصورة… استنى شوية');
    }, 900);
  }
  function stopTick() { if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } }

  async function runEdit() {
    if (S.editing) return;
    if (!S.editImg) { toast('اختار صورة الأول'); return; }
    var prompt = (S.editPrompt || '').trim();
    if (!prompt) { toast('اكتب عايز تغيّر إيه'); var t = $('#ed-prompt'); if (t) t.focus(); return; }
    if (!getKey()) { openKeySheet(); return; }
    S.editing = true; S.editErr = null; S.editResult = null;
    renderEditor();
    setProgress(0.03, 'بجهّز الصورة…');
    startTick();
    try {
      var out = await A.editImage({
        provider: S.provider,
        key: getKey(),
        model: S.emodel,
        prompt: prompt,
        dataUrl: S.editImg.dataUrl,
        blob: S.editImg.blob,
        onProgress: function (p) { setProgress(0.05 + p * 0.6, 'برفع الصورة…'); }
      });
      stopTick();
      setProgress(1, 'خلصت');
      S.editResult = out;
    } catch (e) {
      stopTick();
      S.editErr = A.errorInfo(e, { provider: S.provider, kind: 'image' });
      S.editResult = null;
    } finally {
      S.editing = false;
      renderEditor();
    }
  }

  function resultExt() {
    var src = S.editResult || '';
    if (src.indexOf('data:image/png') === 0) return { ext: 'png', type: 'image/png' };
    if (src.indexOf('data:image/webp') === 0) return { ext: 'webp', type: 'image/webp' };
    return { ext: 'jpg', type: 'image/jpeg' };
  }

  function saveResult() {
    if (!S.editResult) return;
    var r = resultExt();
    var a = document.createElement('a');
    a.href = S.editResult;
    a.download = 'masaedy-' + Date.now() + '.' + r.ext;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast('الصورة اتحفظت');
  }

  async function shareResult() {
    if (!S.editResult) return;
    var r = resultExt();
    try {
      var blob = await (await fetch(S.editResult)).blob();
      var file = new File([blob], 'edited.' + r.ext, { type: r.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'صورة معدّلة من مساعدي' });
        return;
      }
      toast('المشاركة مش متاحة هنا — استخدم «احفظ»');
    } catch (e) {
      toast('المشاركة مش متاحة هنا — استخدم «احفظ»');
    }
  }

  /* ---------------- wiring ---------------- */
  function wire() {
    $('#btn-menu').addEventListener('click', openDrawer);
    $('#drawer-close').addEventListener('click', closeDrawer);
    $('#scrim').addEventListener('click', function () { closeDrawer(); closeSheet(); });
    $('#btn-new').addEventListener('click', function () { closeDrawer(); showView('chat'); newChat(); });
    $('#btn-photo').addEventListener('click', function () { showView('edit'); });
    $('#drawer-photo').addEventListener('click', function () { closeDrawer(); showView('edit'); });
    $('#btn-gear').addEventListener('click', function () { showView('settings'); });
    $('#drawer-gear').addEventListener('click', function () { closeDrawer(); showView('settings'); });

    $('#composer').addEventListener('submit', function (e) { e.preventDefault(); sendMessage(); });
    $('#btn-stop').addEventListener('click', stopStreaming);
    $('#btn-attach').addEventListener('click', attachSheet);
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
    $('#file-edit').addEventListener('change', onEditFile);
    $('#file-edit-cam').addEventListener('change', onEditFile);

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

  async function onEditFile(e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    showView('edit');
    toast('بجهّز الصورة…');
    try {
      var o = await downscale(f, 1536, 0.9);
      S.editImg = o; S.editResult = null; S.editErr = null; S.editPrompt = '';
      renderEditor();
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
  }

  /* debug hooks (screenshots of error states): ?demo=402 | ?demo=429img | ?demo=401 */
  A.demo = function (d) {
    d = String(d || '').toLowerCase();
    if (d === '402') {
      S.notice = A.errorInfo({ status: 402, reason: 'card_required' }, { provider: 'exp', kind: 'chat' });
      showView('chat'); renderMessages();
    } else if (d === '429img') {
      S.editErr = A.errorInfo({ status: 429, reason: 'RESOURCE_EXHAUSTED' }, { provider: 'gemini', kind: 'image' });
      showView('edit'); renderEditor();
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

    if (!getKey()) showView('welcome');
    else { showView('chat'); renderMessages(); scrollBottom(); }

    demoHook();
    registerSW();
    document.addEventListener('visibilitychange', function () { if (!document.hidden) setHeader(); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(AI);
