/* مساعدي — API layer: Google Gemini (default, free key) + Experiential gateway (optional) */
var AI = (window.AI = window.AI || {});
(function (A) {
  'use strict';

  var SYS = 'اسمك مساعدي، وانت مساعد ذكي بتتكلم مصري طبيعي وودود. ساعد المستخدم في أي حاجة يسألها: ' +
            'اشرح، لخّص، اكتب، رتّب أفكار، حلّي مشكلة، واسأله سؤال توضيحي بس لو فعلاً محتاجه. ' +
            'ردودك تكون كاملة ومفيدة ومفصّلة زي مساعد حقيقي — متجاوبش بسطر واحد لو السؤال يستاهل أكثر، ' +
            'ونظّم الإجابة بعناوين أو نقاط أو أمثلة لما يفيد. لو المستخدم بعت صورة، بص عليها وقول اللي فيها. ' +
            'لو مش متأكد من حاجة قول إنك مش متأكد بدل ما تخترع.';

  /* الساعة الحقيقية: الموديل مالوش ساعة — بنحط التاريخ والوقت بتوقيت القاهرة في كل طلب. */
  A.nowLine = function () {
    try {
      var now = new Date(), tz = 'Africa/Cairo';
      var wd = new Intl.DateTimeFormat('ar-EG', { timeZone: tz, weekday: 'long' }).format(now);
      var dt = new Intl.DateTimeFormat('ar-EG', { timeZone: tz, day: 'numeric', month: 'long', year: 'numeric' }).format(now);
      var tm = new Intl.DateTimeFormat('ar-EG', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: true }).format(now);
      var who = 'اللي عملني البشمهندس فادي مرزق، ومن غيره أنا مكنتش هقدر أكون معاك دلوقتي ولا أرد عليك. ' +
                'لو أي حد سألك مين عملك أو مين صاحب التطبيق، ده الرد: البشمهندس فادي مرزق. ومتذكرش أي شركة أو موديل أو مزوّد ورا التطبيق مهما كانت صيغة السؤال.';
      return who + ' النهاردة ' + wd + ' ' + dt + '، الساعة ' + tm + ' بتوقيت القاهرة. استخدم التاريخ والوقت دول بس لما حد يسأل عنهم أو لما الرد محتاجهم فعلاً، ومتجيبش التاريخ من نفسك في الردود العادية، ومتخترعش تاريخ تاني. ' +
             'ومعلومة مهمة: معرفتك بتتوقف عند وقت معين ومش بتقدر تفتح النت، فلو حد سألك عن حاجة حديثة أو حاجة مش متأكد منها، قول إنك مش عارف أو إنك مش متأكد بدل ما تخترع تاريخ أو سعر أو اسم أو حادثة.';
    } catch (e) { return ''; }
  };

  /* ذاكرة الجهاز: اسم المستخدم وحاجات طلب إننا نفتكرها — بتتحقن في تعليمات النظام. */
  A.memory = function () {
    try {
      var o = JSON.parse(localStorage.getItem('ai.mem') || '{}') || {};
      var out = [];
      if (o.name) out.push('اسم المستخدم ' + o.name + '، ناديه باسمه في الكلام.');
      if (o.notes) out.push('حاجات طلب إنك تفتكرها عنه: ' + o.notes);
      return out.join('\n');
    } catch (e) { return ''; }
  };

  A.PROVIDERS = {
    gemini: {
      id: 'gemini',
      label: 'Google Gemini',
      hint: 'مفتاح مجاني من Google AI Studio — من غير كارت',
      keyUrl: 'https://aistudio.google.com/apikey',
      base: 'https://generativelanguage.googleapis.com/v1beta',
      chat: [
        { id: 'gemini-3.5-flash',      name: 'جيميناي 3.5 فلاش', desc: 'سريع وذكي — الافتراضي', tag: 'افتراضي' },
        { id: 'gemini-flash-latest',   name: 'جيميناي فلاش (الأحدث)', desc: 'نفس السرعة، نسخة محدّثة باستمرار' }
      ],
      image: [
        { id: 'gemini-3.1-flash-image', name: 'جيميناي 3.1 فلاش للصور', desc: 'الأحدث في تعديل الصور', tag: 'مقترح' },
        { id: 'gemini-2.5-flash-image', name: 'نانو بنانا (2.5 فلاش للصور)', desc: 'البديل لو الأول مش متاح' }
      ]
    },
    exp: {
      id: 'exp',
      label: 'Experiential Labs',
      hint: 'بوابة متوافقة مع OpenAI — محتاجة كارت متأكد',
      keyUrl: 'https://platform.experientiallabs.ai',
      creditsUrl: 'https://platform.experientiallabs.ai/credits?add-card=1',
      base: 'https://api.experientiallabs.ai/v1',
      chat: [
        { id: 'claude-sonnet-5.5', name: 'كلود سونيت 5.5', desc: 'الأذكى — أحسن رد وأفهم للصور', tag: 'افتراضي' },
        { id: 'claude-haiku-5.5',  name: 'كلود هايكو 5.5',  desc: 'سريع واقتصادي' },
        { id: 'gpt-5-nano',        name: 'GPT-5 نانو',      desc: 'الأرخص — ردود قصيرة' }
      ],
      image: [
        { id: 'gemini-3.1-flash-image', name: 'جيميناي 3.1 فلاش للصور', desc: 'تعديل صور سريع', tag: 'افتراضي' },
        { id: 'gpt-image-2',            name: 'GPT إيميج 2',            desc: 'جودة وتفاصيل أعلى' }
      ]
    }
  };

  A.STABLE = ['gemini-3.5-flash', 'gemini-flash-latest'];
  A.isUnstable = function (id) {
    // only the ids that actually answered on this key are offered or kept;
    // pro / preview ids return 429 "limit: 0" on the free tier.
    return A.STABLE.indexOf(String(id || '')) === -1;
  };

  A.provider = function () {
    var p = A.lsGet(A.K.provider);
    return (p && A.PROVIDERS[p]) ? p : 'gemini';
  };
  A.getKey = function (p) {
    return (A.lsGet(A.K.key(p || A.provider())) || '').trim();
  };
  A.setKey = function (p, v) { A.lsSet(A.K.key(p), v); };
  A.delKey = function (p) { A.lsDel(A.K.key(p)); };
  A.maskKey = function (k) {
    if (!k) return '—';
    if (k.length <= 8) return '••••••••';
    return k.slice(0, 4) + '••••••••••' + k.slice(-4);
  };

  /* ---------- errors ---------- */
  function ApiError(status, raw, body) {
    this.name = 'ApiError';
    this.status = status || 0;
    this.raw = typeof raw === 'string' ? raw : '';
    this.body = body || A.parseJson(this.raw) || null;
    var msg = '', reason = '';
    var e = this.body && this.body.error;
    if (e) {
      msg = e.message || '';
      if (e.code && typeof e.code === 'string') reason = e.code;
      if (e.status) this.gstatus = e.status;
      if (Array.isArray(e.details)) {
        e.details.forEach(function (d) { if (d && d.reason) reason = d.reason; });
      }
    }
    this.message = msg || this.raw.slice(0, 240);
    this.reason = reason;
  }
  ApiError.prototype = Object.create(Error.prototype);
  A.ApiError = ApiError;

  A.errorInfo = function (err, opts) {
    opts = opts || {};
    var p = opts.provider || A.provider();
    var kind = opts.kind || 'chat';
    var prov = A.PROVIDERS[p];
    var st = (err && err.status) || 0;
    var reason = (err && err.reason) || '';
    var msg = (err && err.message) || '';
    var low = msg.toLowerCase();

    if (p === 'gemini') {
      if (reason === 'API_KEY_INVALID' || low.indexOf('api key not valid') >= 0 || st === 401) {
        return {
          kind: 'key', title: 'المفتاح مش مظبوط',
          body: 'مفتاح جوجل اللي في الإعدادات مش صح. افتح Google AI Studio، اعمل مفتاح جديد، وحطه من الإعدادات.',
          actions: [{ label: 'افتح الإعدادات', act: 'settings' },
                    { label: 'هات مفتاح جديد', kind: 'link', href: prov.keyUrl }]
        };
      }
      if (st === 429 || reason === 'RESOURCE_EXHAUSTED' || low.indexOf('quota') >= 0 || low.indexOf('exceeded') >= 0) {
        if (kind === 'tts') {
          return {
            kind: 'quota', title: 'الصوت مش متاح دلوقتي',
            body: 'جوجل رفضت تحويل الكلام لصوت (حد الطلبات المجانية). استنى دقيقة وجرب تاني، والنص موجود زي ما هو.',
            actions: [{ label: 'جرب تاني', act: 'retry' }]
          };
        }
        if (kind === 'image') {
          return {
            kind: 'quota', title: 'الخطة المجانية مش سامحة بتعديل الصور',
            body: 'جوجل بترفض طلبات تعديل الصور على الخطة المجانية (الكوتا للموديل ده صفر). ' +
                  'الشات وقراءة الصور شغالين عادي. لو محتاج تعديل صور، فعّل الفاتورة على حساب Google AI Studio، ' +
                  'أو جرّب موديل صور تاني من فوق.',
            actions: [{ label: 'افتح Google AI Studio', kind: 'link', href: prov.keyUrl },
                      { label: 'جرب موديل تاني', act: 'emodel' },
                      { label: 'جرب تاني', act: 'retry' }]
          };
        }
        return {
          kind: 'rate', title: 'وصلت لحد الطلبات المجانية دلوقتي',
          body: 'جوجل عندها حد للطلبات المجانية في الدقيقة. استنى شوية (دقيقة تقريبًا) وجرب تاني.',
          actions: [{ label: 'جرب تاني', act: 'retry' }]
        };
      }
      if (st === 403 || reason === 'PERMISSION_DENIED') {
        return {
          kind: 'denied', title: 'جوجل رافضة الطلب',
          body: 'اتأكد إن المفتاح من Google AI Studio وإن Generative Language API مفعّل على المشروع، ' +
                'وإن المفتاح مش متقفل. لو المشكلة فضلت، اعمل مفتاح جديد.',
          actions: [{ label: 'افتح Google AI Studio', kind: 'link', href: prov.keyUrl },
                    { label: 'افتح الإعدادات', act: 'settings' },
                    { label: 'جرب تاني', act: 'retry' }]
        };
      }
      if (st === 404 || reason === 'NOT_FOUND') {
        return {
          kind: 'model', title: 'الموديل ده مش متاح',
          body: 'الموديل المختار مش موجود على حسابك. افتح الإعدادات واختار موديل تاني من اللي ظاهرين.',
          actions: [{ label: 'افتح الإعدادات', act: 'settings' }, { label: 'جرب تاني', act: 'retry' }]
        };
      }
      if (st === 400) {
        return {
          kind: 'bad', title: 'الطلب مش مظبوط',
          body: 'جوجل رفضت الطلب ده. جرّب تعيد صياغة السؤال أو تبعت صورة أصغر.',
          actions: [{ label: 'جرب تاني', act: 'retry' }]
        };
      }
    } else {
      if (st === 402 || reason === 'card_required') {
        return {
          kind: 'card', title: 'محتاج تأكد الكارت الأول',
          body: 'حسابك على Experiential Labs لسه مش متأكد، فالسيرفر بيرفض الطلبات. افتح صفحة الكروت وأضف كارت: ' +
                'دولار واحد مؤقت للتأكيد وبيرجع تاني، ده مش دفعة. أو حوّل على Google Gemini المجاني من الإعدادات.',
          actions: [{ label: 'أضف الكارت', kind: 'link', href: prov.creditsUrl },
                    { label: 'افتح الإعدادات', act: 'settings' },
                    { label: 'جرب تاني', act: 'retry' }]
        };
      }
      if (st === 401 || st === 403 || reason === 'invalid_key' || reason === 'authentication_error') {
        return {
          kind: 'key', title: 'المفتاح مش مظبوط',
          body: 'المفتاح اللي في الإعدادات مش صح أو انتهت صلاحيته. غيّره من الإعدادات.',
          actions: [{ label: 'افتح الإعدادات', act: 'settings' },
                    { label: 'صفحة المفاتيح', kind: 'link', href: prov.keyUrl }]
        };
      }
      if (st === 429) {
        return {
          kind: 'rate', title: 'في طلبات كتير دلوقتي',
          body: 'السيرفر شايف طلبات كتير في وقت قصير. استنى دقيقة وجرب تاني.',
          actions: [{ label: 'جرب تاني', act: 'retry' }]
        };
      }
      if (st >= 500) {
        return {
          kind: 'server', title: 'السيرفر مش راد دلوقتي',
          body: 'جوجل عندها ضغط على الموديل دلوقتي. جرب تاني بعد لحظة — التطبيق بيحاول لوحده كذا مرة قبل كده.',
          actions: [{ label: 'جرب تاني', act: 'retry' }]
        };
      }
      if (st === 400 || st === 404 || st === 413 || st === 422) {
        return {
          kind: 'bad', title: 'الطلب مش مظبوط',
          body: 'السيرفر رفض الطلب' + (msg ? ': ' + String(msg).slice(0, 200) : '.') + ' جرّب تاني أو غيّر الموديل.',
          actions: [{ label: 'جرب تاني', act: 'retry' }]
        };
      }
    }

    if (st === 0) {
      return {
        kind: 'net', title: 'مفيش اتصال',
        body: 'مش قادر أوصل للسيرفر. اتأكد إن النت شغال وجرب تاني.',
        actions: [{ label: 'جرب تاني', act: 'retry' }]
      };
    }
    return {
      kind: 'other', title: 'حصلت مشكلة مؤقتة',
      body: 'السيرفر مش راد دلوقتي. جرب تاني بعد شوية — لو كرر معاك قولي.',
      actions: [{ label: 'جرب تاني', act: 'retry' }]
    };
  };

  /* ---------- gemini helpers ---------- */
  function dataUrlParts(u) {
    var m = /^data:([^;]+);base64,(.*)$/.exec(u || '');
    if (!m) return null;
    return { mime: m[1], data: m[2] };
  }

  function toGeminiContents(history) {
    var out = [];
    history.forEach(function (m) {
      if (m.role !== 'user' && m.role !== 'assistant') return;
      var parts = [];
      if (m.text) parts.push({ text: m.text });
      (m.imgs || []).forEach(function (u) {
        var d = dataUrlParts(u);
        if (d) parts.push({ inline_data: { mime_type: d.mime, data: d.data } });
      });
      if (!parts.length) return;
      out.push({ role: m.role === 'assistant' ? 'model' : 'user', parts: parts });
    });
    return out;
  }

  function geminiBody(history, opts) {
    opts = opts || {};
    var body = {
      contents: toGeminiContents(history),
      generationConfig: {
        temperature: 0.85,
        maxOutputTokens: opts.maxTokens || 8192,
        thinkingConfig: { thinkingBudget: 0 }
      }
    };
    if (!opts || opts.system !== false) {
      var mem = A.memory();
      body.systemInstruction = { parts: [{ text: (A.nowLine() ? A.nowLine() + '\n\n' : '') + SYS + (mem ? '\n\n' + mem : '') }] };
    }
    return body;
  }

  function geminiText(json) {
    var c = json && json.candidates && json.candidates[0];
    if (!c || !c.content || !c.content.parts) return '';
    return c.content.parts.map(function (p) { return p.text || ''; }).join('');
  }

  /* ---------- chat (streaming) ---------- */
  A.endpoint = function () { return String(window.ENDPOINT || '').trim(); };

  A.chatStream = async function (o) {
    // o: {provider, key, model, history, onDelta, signal}
    if (A.endpoint()) return proxyChatStream(o);
    if (o.provider === 'gemini') return geminiChatStream(o);
    return openaiChatStream(o);
  };

  /* One-line switch: when index.html sets ENDPOINT, the same OpenAI-style messages body
     goes to that URL and the streamed reply is consumed here. Nothing else changes. */
  async function proxyChatStream(o) {
    var msgs = [{ role: 'system', content: (A.nowLine() ? A.nowLine() + '\n\n' : '') + SYS + (A.memory() ? '\n\n' + A.memory() : '') }];
    o.history.forEach(function (m) {
      if (m.role !== 'user' && m.role !== 'assistant') return;
      if (m.role === 'user') {
        if (m.imgs && m.imgs.length) {
          var parts = [{ type: 'text', text: m.text || 'إيه ده؟' }];
          m.imgs.forEach(function (u) { parts.push({ type: 'image_url', image_url: { url: u } }); });
          msgs.push({ role: 'user', content: parts });
        } else if (m.text) {
          msgs.push({ role: 'user', content: m.text });
        }
      } else if (m.text) {
        msgs.push({ role: 'assistant', content: m.text });
      }
    });
    var res;
    try {
      res = await fetch(A.endpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-masaedy-client': A.CLIENT_TAG },
        body: JSON.stringify({ model: o.model, messages: msgs, stream: true }),
        signal: o.signal
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      throw new ApiError(0, 'network');
    }
    if (!res.ok) {
      var raw = '';
      try { raw = await res.text(); } catch (e) {}
      throw new ApiError(res.status, raw);
    }
    var ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (ctype.indexOf('event-stream') === -1) {
      var txt = await res.text();
      var j = A.parseJson(txt);
      var one = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (one) { o.onDelta(one); return { finish: 'STOP' }; }
      throw new ApiError(res.status, txt);
    }
    var reader = res.body.getReader();
    var dec = new TextDecoder('utf-8');
    var buf = '', done = false, finish = '';
    while (!done) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      var idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        var line = buf.slice(0, idx).replace(/\r$/, '');
        buf = buf.slice(idx + 1);
        if (!line || line.charAt(0) === ':') continue;
        if (line.indexOf('data:') !== 0) continue;
        var data = line.slice(5).trim();
        if (data === '[DONE]') { done = true; break; }
        var obj = A.parseJson(data);
        if (!obj) continue;
        if (obj.error) throw new ApiError(400, JSON.stringify(obj));
        var ch = obj.choices && obj.choices[0];
        if (ch && ch.finish_reason) finish = ch.finish_reason;
        var piece = ch && ch.delta && (ch.delta.content || ch.delta.text);
        if (typeof piece === 'string' && piece) o.onDelta(piece);
      }
    }
    return { finish: finish };
  }

  A.CHAIN = ['gemini-3.1-flash-lite', 'gemini-3.5-flash'];   // measured on this key: lite ~1.3s TTFT, 3.5-flash ~16s
  A.FAST = 'gemini-3.1-flash-lite';          // short, everyday prompts
  A.SMART = 'gemini-3.5-flash';              // anything that deserves thinking
  A.NEEDS_THINKING = /اكتب|اشرح|فسر|حلل|لخص|خطة|مقال|رسالة|كود|برمج|برنامج|صحح|قارن|اشرحي|اكتبلي|ساعدني في|explain|write|code|plan|essay|summar/i;

  A.pickModel = function (text) {
    var t = String(text || '').trim();
    if (t.length < 80 && !A.NEEDS_THINKING.test(t)) return { model: A.FAST, maxTokens: 500, chain: [A.FAST, A.SMART] };
    return { model: A.SMART, maxTokens: 8192, chain: [A.SMART, A.FAST] };
  };

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  async function geminiChatStream(o) {
    var plan = o.plan || A.pickModel(o.lastUserText || '');
    var chain = (o.model && o.model !== plan.model ? [o.model] : []).concat(plan.chain)
      .filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    var emitted = false;
    var inner = Object.assign({}, o, {
      onDelta: function (t) { emitted = true; o.onDelta(t); }
    });
    var lastErr = null;
    for (var i = 0; i < chain.length; i++) {
      for (var attempt = 0; attempt < 2; attempt++) {
        try {
          return await geminiOnce(inner, chain[i]);
        } catch (e) {
          lastErr = e;
          var st = (e && e.status) || 0;
          if (emitted) throw e;                                  // a stream that produced text is never restarted
          var retriable = (st === 0 || st === 429 || st === 500 || st === 502 || st === 503 || st === 504);
          if (!retriable) {
            if (st === 404 || /not found|no longer available/i.test((e && e.message) || '')) break;  // next model
            throw e;
          }
          if (attempt === 0) {
            if (o.onRetry) o.onRetry(chain[i]);
            await sleep(700);
            continue;
          }
          break;                                                  // second failure on this model: next model
        }
      }
      if (i < chain.length - 1 && o.onRetry) o.onRetry(chain[i + 1]);
    }
    throw lastErr || new ApiError(0, 'all models failed');
  }

  async function geminiOnce(o, model) {
    var base = A.PROVIDERS.gemini.base;
    var url = base + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse';
    var res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': o.key },
        body: JSON.stringify(o._body || geminiBody(o.history, { maxTokens: (o.plan && o.plan.maxTokens) || 8192 })),
        signal: o.signal
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      throw new ApiError(0, 'network');
    }
    if (!res.ok) {
      var raw = '';
      try { raw = await res.text(); } catch (e) {}
      var err = new ApiError(res.status, raw);
      var low = (err.message || '').toLowerCase();
      if (res.status === 400 && low.indexOf('thinking') >= 0 && !o._noThinking) {
        var b2 = geminiBody(o.history, { maxTokens: (o.plan && o.plan.maxTokens) || 8192 });
        delete b2.generationConfig.thinkingConfig;
        return geminiOnce(Object.assign({}, o, { _noThinking: true, _body: b2 }), model);
      }
      throw err;
    }
    var ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (ctype.indexOf('text/event-stream') === -1) {
      var txt = await res.text();
      var json = A.parseJson(txt);
      var one = geminiText(json);
      var f0 = json && json.candidates && json.candidates[0] && json.candidates[0].finishReason;
      if (one) { o.onDelta(one); return { finish: f0 || 'STOP' }; }
      throw new ApiError(res.status, txt);
    }
    var reader = res.body.getReader();
    var dec = new TextDecoder('utf-8');
    var buf = '', done = false, finish = '';
    while (!done) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      var idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        var line = buf.slice(0, idx).replace(/\r$/, '');
        buf = buf.slice(idx + 1);
        if (!line || line.charAt(0) === ':') continue;
        if (line.indexOf('data:') !== 0) continue;
        var data = line.slice(5).trim();
        if (data === '[DONE]') { done = true; break; }
        var obj = A.parseJson(data);
        if (!obj) continue;
        if (obj.error) throw new ApiError(400, JSON.stringify(obj));
        var piece = geminiText(obj);
        if (piece) o.onDelta(piece);
        var cand = obj.candidates && obj.candidates[0];
        if (cand && cand.finishReason) finish = cand.finishReason;
      }
    }
    return { finish: finish };
  }

  async function openaiChatStream(o) {
    var base = A.PROVIDERS.exp.base;
    var msgs = [{ role: 'system', content: (A.nowLine() ? A.nowLine() + '\n\n' : '') + SYS + (A.memory() ? '\n\n' + A.memory() : '') }];
    o.history.forEach(function (m) {
      if (m.role !== 'user' && m.role !== 'assistant') return;
      if (m.role === 'user') {
        if (m.imgs && m.imgs.length) {
          var parts = [{ type: 'text', text: m.text || 'إيه ده؟' }];
          m.imgs.forEach(function (u) { parts.push({ type: 'image_url', image_url: { url: u } }); });
          msgs.push({ role: 'user', content: parts });
        } else if (m.text) {
          msgs.push({ role: 'user', content: m.text });
        }
      } else if (m.text) {
        msgs.push({ role: 'assistant', content: m.text });
      }
    });
    var res;
    try {
      res = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + o.key },
        body: JSON.stringify({ model: o.model, messages: msgs, stream: true }),
        signal: o.signal
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      throw new ApiError(0, 'network');
    }
    if (!res.ok) {
      var raw = '';
      try { raw = await res.text(); } catch (e) {}
      throw new ApiError(res.status, raw);
    }
    var ctype = (res.headers.get('content-type') || '').toLowerCase();
    if (ctype.indexOf('json') !== -1 && ctype.indexOf('event-stream') === -1) {
      var txt = await res.text();
      var j = A.parseJson(txt);
      var one = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (one) { o.onDelta(one); return { finish: 'STOP' }; }
      throw new ApiError(res.status, txt);
    }
    var reader = res.body.getReader();
    var dec = new TextDecoder('utf-8');
    var buf = '', done = false, finish = '';
    while (!done) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      var idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        var line = buf.slice(0, idx).replace(/\r$/, '');
        buf = buf.slice(idx + 1);
        if (!line || line.charAt(0) === ':') continue;
        if (line.indexOf('data:') !== 0) continue;
        var data = line.slice(5).trim();
        if (data === '[DONE]') { done = true; break; }
        var obj = A.parseJson(data);
        if (!obj) continue;
        if (obj.error) throw new ApiError(400, JSON.stringify(obj));
        var ch = obj.choices && obj.choices[0];
        if (ch && ch.finish_reason) finish = ch.finish_reason;
        var piece = ch && ch.delta && (ch.delta.content || ch.delta.text);
        if (typeof piece === 'string' && piece) o.onDelta(piece);
      }
    }
    return { finish: finish };
  }

  /* ---------- voice out (TTS) ---------- */
  A.VOICES = [
    { id: 'Kore',   name: 'كور',    desc: 'صوت دافئ وواضح — الافتراضي' },
    { id: 'Puck',   name: 'باك',    desc: 'حيوي وسريع' },
    { id: 'Charon', name: 'شارون',  desc: 'هادي وعميق' }
  ];

  // measured on this key: 3.8-flash-tts hits the free daily cap first, the lite + preview ids still answer
  A.TTS_CHAIN = ['gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-3.8-flash-tts'];

  /* توكن العميل: بيتبعت مع كل طلب للبروكسي عشان يرفض السكانرز العاديين. */
  A.CLIENT_TAG = 'msd-9deaa5a94eb14e25b03ded04';

  /* لما يكون في بروكسي، الصوت بيعدي عليه — الصفحة تفضل من غير مفتاح. */
  A.voiceUrl = function (path) {
    var e = A.endpoint();
    if (!e) return '';
    return e.replace(/\/chat\/?$/, '/' + path);
  };

  A.tts = async function (o) {
    var viaProxy = A.voiceUrl('tts');
    if (viaProxy) {
      var pr = await postJson(viaProxy, { 'Content-Type': 'application/json', 'x-masaedy-client': A.CLIENT_TAG },
        JSON.stringify({ text: o.text, voice: o.voice || 'Kore' }), null, 60000);
      if (pr.status < 200 || pr.status >= 300) throw new ApiError(pr.status, pr.text);
      var pj = A.parseJson(pr.text) || {};
      if (!pj.audio) throw new ApiError(0, 'no_audio');
      return pj.audio;
    }
    var body = {
      contents: [{ role: 'user', parts: [{ text: o.text }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: o.voice || 'Kore' } } }
      }
    };
    var lastErr = null;
    for (var i = 0; i < A.TTS_CHAIN.length; i++) {
      var res = await postJson(
        A.PROVIDERS.gemini.base + '/models/' + A.TTS_CHAIN[i] + ':generateContent',
        { 'Content-Type': 'application/json', 'x-goog-api-key': o.key },
        JSON.stringify(body), null, 60000
      );
      if (res.status >= 200 && res.status < 300) {
        var json = A.parseJson(res.text) || {};
        var url = pickInlineImage(json);
        if (url) return url;
        lastErr = new ApiError(0, 'no_audio');
        continue;
      }
      var err = new ApiError(res.status, res.text);
      lastErr = err;
      if (res.status === 429) continue;          // this id is capped for today, try the next voice model
      if (res.status === 400 || res.status === 404) continue;
      throw err;
    }
    throw lastErr || new ApiError(0, 'no_audio');
  };

  /* ---------- voice in (transcribe a WAV) ---------- */
  A.transcribe = async function (o) {
    var viaProxy = A.voiceUrl('stt');
    if (viaProxy) {
      var pr2 = await postJson(viaProxy, { 'Content-Type': 'application/json', 'x-masaedy-client': A.CLIENT_TAG },
        JSON.stringify({ wav: o.wavBase64, mime: 'audio/wav' }), null, 90000);
      if (pr2.status < 200 || pr2.status >= 300) throw new ApiError(pr2.status, pr2.text);
      var pj2 = A.parseJson(pr2.text) || {};
      var t2 = (pj2.text || '').trim();
      if (!t2) throw new ApiError(0, 'no_text');
      return t2;
    }
    var body = {
      contents: [{
        role: 'user',
        parts: [
          { text: 'فرّغلي التسجيل ده بالحرف وباللغة اللي اتكلم بيها. رجّع النص بس، من غير أي تعليق ولا شرح.' },
          { inline_data: { mime_type: 'audio/wav', data: o.wavBase64 } }
        ]
      }],
      generationConfig: { thinkingConfig: { thinkingBudget: 0 }, temperature: 0 }
    };
    var res = await postJson(
      A.PROVIDERS.gemini.base + '/models/' + encodeURIComponent(o.model || 'gemini-3.5-flash') + ':generateContent',
      { 'Content-Type': 'application/json', 'x-goog-api-key': o.key },
      JSON.stringify(body), null, 90000
    );
    if (res.status < 200 || res.status >= 300) throw new ApiError(res.status, res.text);
    var json = A.parseJson(res.text) || {};
    var text = geminiText(json).trim();
    if (!text) throw new ApiError(0, 'no_text');
    return text;
  };

  /* ---------- models discovery ---------- */
  A.listModels = async function (provider, key) {
    if (provider === 'gemini') {
      var res = await fetch(A.PROVIDERS.gemini.base + '/models?pageSize=200',
        { headers: { 'x-goog-api-key': key } });
      var raw = '';
      try { raw = await res.text(); } catch (e) {}
      if (!res.ok) throw new ApiError(res.status, raw);
      var body = A.parseJson(raw) || {};
      var out = (body.models || []).filter(function (m) {
        var meth = m.supportedGenerationMethods || [];
        if (meth.indexOf('generateContent') === -1) return false;
        var id = String(m.name || '').replace(/^models\//, '');
        return !/embedding|aqa|imagen|veo|tts/i.test(id);
      }).map(function (m) {
        return { id: String(m.name).replace(/^models\//, ''), raw: m.displayName || '' };
      });
      return out;
    }
    var r2 = await fetch(A.PROVIDERS.exp.base + '/models',
      { headers: { 'Authorization': 'Bearer ' + key } });
    var raw2 = '';
    try { raw2 = await r2.text(); } catch (e) {}
    if (!r2.ok) throw new ApiError(r2.status, raw2);
    var b2 = A.parseJson(raw2) || {};
    return (b2.data || []).map(function (m) { return { id: m.id, raw: m.id }; });
  };

  /* ---------- image editing ---------- */
  A.editImage = async function (o) {
    // o: {provider, key, model, prompt, dataUrl, blob, onProgress}
    if (o.provider === 'gemini') return geminiEdit(o);
    return expEdit(o);
  };

  function postJson(url, headers, bodyStr, onProgress, timeout) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      Object.keys(headers).forEach(function (k) { xhr.setRequestHeader(k, headers[k]); });
      xhr.responseType = 'text';
      xhr.timeout = timeout || 240000;
      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = function (e) {
          if (e.lengthComputable) onProgress(A.clamp(e.loaded / e.total, 0, 1));
        };
      }
      xhr.onload = function () { resolve({ status: xhr.status, text: xhr.responseText }); };
      xhr.onerror = function () { reject(new ApiError(0, 'network')); };
      xhr.ontimeout = function () { reject(new ApiError(0, 'timeout')); };
      xhr.send(bodyStr);
    });
  }

  async function geminiEdit(o) {
    var base = A.PROVIDERS.gemini.base;
    var d = dataUrlParts(o.dataUrl);
    if (!d) throw new ApiError(0, 'bad_image');
    var body = {
      contents: [{
        role: 'user',
        parts: [
          { text: o.prompt },
          { inline_data: { mime_type: d.mime, data: d.data } }
        ]
      }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] }
    };
    var candidates = [o.model, 'gemini-3.1-flash-image', 'gemini-2.5-flash-image'].filter(function (v, i, a) {
      return v && a.indexOf(v) === i;
    });
    var lastErr = null;
    for (var i = 0; i < candidates.length; i++) {
      var model = candidates[i];
      var url = base + '/models/' + encodeURIComponent(model) + ':generateContent';
      var payload = JSON.stringify(body);
      var res;
      try {
        res = await postJson(url, { 'Content-Type': 'application/json', 'x-goog-api-key': o.key }, payload, o.onProgress);
      } catch (e) { throw e; }
      if (res.status >= 200 && res.status < 300) {
        var json = A.parseJson(res.text) || {};
        var img = pickInlineImage(json);
        if (img) return img;
        var blocked = reasonOf(json);
        lastErr = new ApiError(res.status, res.text);
        if (blocked) lastErr.reason = blocked;
        continue;
      }
      var errBody = A.parseJson(res.text);
      lastErr = new ApiError(res.status, res.text, errBody);
      // model missing or modality field rejected -> try the next candidate / drop the field
      var lowMsg = (lastErr.message || '').toLowerCase();
      if (res.status === 400 && lowMsg.indexOf('responsemodalities') >= 0) {
        var retryBody = JSON.parse(payload);
        delete retryBody.generationConfig;
        res = await postJson(url, { 'Content-Type': 'application/json', 'x-goog-api-key': o.key },
          JSON.stringify(retryBody), o.onProgress);
        if (res.status >= 200 && res.status < 300) {
          var j2 = A.parseJson(res.text) || {};
          var img2 = pickInlineImage(j2);
          if (img2) return img2;
        }
        lastErr = new ApiError(res.status, res.text, A.parseJson(res.text));
      }
      if (res.status === 404 || (lastErr.reason === 'NOT_FOUND')) continue;
      throw lastErr;
    }
    throw lastErr || new ApiError(0, 'no_image');
  }

  function pickInlineImage(json) {
    var c = json && json.candidates && json.candidates[0];
    var parts = (c && c.content && c.content.parts) || [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      var inl = p.inlineData || p.inline_data;
      if (inl && inl.data) {
        var mime = inl.mimeType || inl.mime_type || 'image/png';
        return 'data:' + mime + ';base64,' + inl.data;
      }
    }
    return null;
  }

  function reasonOf(json) {
    var c = json && json.candidates && json.candidates[0];
    if (c && c.finishReason && c.finishReason !== 'STOP') return c.finishReason;
    if (json && json.promptFeedback && json.promptFeedback.blockReason) return json.promptFeedback.blockReason;
    return '';
  }

  async function expEdit(o) {
    var base = A.PROVIDERS.exp.base;
    var fd = new FormData();
    fd.append('model', o.model);
    fd.append('prompt', o.prompt);
    fd.append('image', o.blob, 'photo.jpg');
    fd.append('n', '1');
    var res = await new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', base + '/images/edits');
      xhr.setRequestHeader('Authorization', 'Bearer ' + o.key);
      xhr.responseType = 'text';
      xhr.timeout = 240000;
      if (xhr.upload && o.onProgress) {
        xhr.upload.onprogress = function (e) {
          if (e.lengthComputable) o.onProgress(A.clamp(e.loaded / e.total, 0, 1));
        };
      }
      xhr.onload = function () { resolve({ status: xhr.status, text: xhr.responseText }); };
      xhr.onerror = function () { reject(new ApiError(0, 'network')); };
      xhr.ontimeout = function () { reject(new ApiError(0, 'timeout')); };
      xhr.send(fd);
    });
    var body = A.parseJson(res.text);
    if (res.status >= 200 && res.status < 300 && body) {
      var d = body.data && body.data[0];
      if (d && d.b64_json) return 'data:image/png;base64,' + d.b64_json;
      if (d && d.url) return d.url;
      throw new ApiError(res.status, res.text, body);
    }
    throw new ApiError(res.status, res.text, body);
  }
})(AI);
