/* مساعدي — core: storage, helpers, icons, markdown-lite */
var AI = (window.AI = window.AI || {});
(function (A) {
  'use strict';

  A.K = {
    key: function (p) { return 'ai.key.' + p; },
    chats: 'ai.chats', active: 'ai.active',
    model: function (p) { return 'ai.model.' + p; },
    emodel: 'ai.emodel',
    provider: 'ai.provider',
    gmodels: 'ai.gmodels',
    build: 'ai.build', swreload: 'ai.swreload'
  };

  A.lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  A.lsSet = function (k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  A.lsDel = function (k) { try { localStorage.removeItem(k); } catch (e) {} };

  A.$ = function (sel, root) { return (root || document).querySelector(sel); };
  A.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  A.uid = function () { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  A.clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  A.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  A.fmtTime = function (ts) {
    try { return new Date(ts).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  };
  A.fmtDay = function (ts) {
    try {
      var d = new Date(ts);
      if (d.toDateString() === new Date().toDateString()) return A.fmtTime(ts);
      return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
    } catch (e) { return ''; }
  };
  A.parseJson = function (t) { try { return JSON.parse(t); } catch (e) { return null; } };

  /* ---------- icons ---------- */
  function svg(inner, extra) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
      'stroke-linecap="round" stroke-linejoin="round" ' + (extra || '') + '>' + inner + '</svg>';
  }
  A.I = {
    menu:   svg('<path d="M4 7h16M4 12h16M4 17h10"/>'),
    plus:   svg('<path d="M12 5v14M5 12h14"/>'),
    photo:  svg('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M21 16l-4.6-4.4a2 2 0 0 0-2.8 0L4 20"/>'),
    bell:   svg('<path d="M12 3.2a5.8 5.8 0 0 0-5.8 5.8v3.4L4.7 15.4a.9.9 0 0 0 .8 1.3h13a.9.9 0 0 0 .8-1.3l-1.5-3V9A5.8 5.8 0 0 0 12 3.2z"/><path d="M9.6 19.6a2.5 2.5 0 0 0 4.8 0"/>'),
    gear:   svg('<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 8.9 19.3a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.7 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.7 8.9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.7a1.7 1.7 0 0 0 1.03-1.56V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15 4.7a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.3 9v.1a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1.03z"/>'),
    send:   svg('<path d="M4.5 12.5 20 5l-4.2 15.2-4.1-5.6-7.2-2.1z"/>'),
    stop:   svg('<rect x="7" y="7" width="10" height="10" rx="2.2" fill="currentColor" stroke="none"/>'),
    clip:   svg('<path d="M20.5 11.5 12 20a5 5 0 0 1-7-7l8-8a3.4 3.4 0 0 1 4.8 4.8l-8 8a1.8 1.8 0 0 1-2.5-2.5l7.2-7.2"/>'),
    copy:   svg('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M6.5 15H5.5A1.5 1.5 0 0 1 4 13.5V5.5A1.5 1.5 0 0 1 5.5 4h8A1.5 1.5 0 0 1 15 5.5v1"/>'),
    refresh:svg('<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 4v7h-7"/>'),
    close:  svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    warn:   svg('<path d="M12 3.8 21 20H3L12 3.8z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="17" r=".9" fill="currentColor" stroke="none"/>'),
    camera: svg('<path d="M4 8.5h2.6L8.2 6h7.6l1.6 2.5H20a1.5 1.5 0 0 1 1.5 1.5v7.5A1.5 1.5 0 0 1 20 19H4a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 4 8.5z"/><circle cx="12" cy="13.5" r="3.3"/>'),
    gallery:svg('<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M3.6 16.5 9 11.4l3.4 3.2 2.6-2.4 5.4 5"/>'),
    back:   svg('<path d="M15 5l-7 7 7 7"/>'),
    share:  svg('<path d="M12 16V4"/><path d="M8 7.5 12 3.6l4 3.9"/><path d="M5 14v5.5A1.5 1.5 0 0 0 6.5 21h11A1.5 1.5 0 0 0 19 19.5V14"/>'),
    save:   svg('<path d="M12 4v11"/><path d="M8 11.5 12 15.5l4-4"/><path d="M5 19.5h14"/>'),
    trash:  svg('<path d="M4.5 7h15"/><path d="M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7"/><path d="M6.5 7l.8 12.1A1.5 1.5 0 0 0 8.8 20.5h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7"/>'),
    pencil: svg('<path d="M4 20l4.2-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20z"/>'),
    spark:  svg('<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9L12 3.5z"/>'),
    check:  svg('<path d="M5 12.5 9.5 17 19 7.5"/>'),
    key:    svg('<circle cx="8" cy="15" r="4"/><path d="M11 12 20 3"/><path d="M17 6l2.5 2.5"/><path d="M14.5 8.5 17 11"/>'),
    globe:  svg('<circle cx="12" cy="12" r="8.4"/><path d="M3.6 12h16.8"/><path d="M12 3.6c2.2 2.3 3.3 5.2 3.3 8.4s-1.1 6.1-3.3 8.4c-2.2-2.3-3.3-5.2-3.3-8.4S9.8 5.9 12 3.6z"/>'),
    speaker:svg('<path d="M4 9.5h3.2L12 5.6v12.8L7.2 14.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.6a7.5 7.5 0 0 1 0 10.8"/>'),
    mic:    svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3"/><path d="M8.5 21h7"/>'),
    pause:  svg('<rect x="8" y="6" width="3" height="12" rx="1" fill="currentColor" stroke="none"/><rect x="13" y="6" width="3" height="12" rx="1" fill="currentColor" stroke="none"/>'),
    wave:   svg('<path d="M4 10v4"/><path d="M8 7v10"/><path d="M12 4.5v15"/><path d="M16 7v10"/><path d="M20 10v4"/>')
  };

  /* ---------- markdown-lite ---------- */
  A.md = function (src) {
    var I = A.I;
    var text = String(src == null ? '' : src);
    if (((text.match(/```/g) || []).length) % 2 === 1) text += '\n```';
    var blocks = [];
    text = text.replace(/```([a-zA-Z0-9+#._-]*)\n?([\s\S]*?)```/g, function (m, lang, code) {
      blocks.push({ lang: lang || '', code: code.replace(/\n$/, '') });
      return '\u0000B' + (blocks.length - 1) + '\u0000';
    });
    text = A.esc(text);
    text = text.replace(/`([^`\n]+)`/g, '<code class="inline">$1</code>');
    text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    text = text.replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

    var lines = text.split('\n'), out = [], list = null;
    function closeList() { if (list) { out.push('</' + list + '>'); list = null; } }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i], m;
      if (/^\s*$/.test(line)) { closeList(); continue; }
      if ((m = /^\s*[-*•]\s+(.*)$/.exec(line))) {
        if (list !== 'ul') { closeList(); out.push('<ul>'); list = 'ul'; }
        out.push('<li>' + m[1] + '</li>'); continue;
      }
      if ((m = /^\s*(\d+)[.)]\s+(.*)$/.exec(line))) {
        if (list !== 'ol') { closeList(); out.push('<ol>'); list = 'ol'; }
        out.push('<li>' + m[2] + '</li>'); continue;
      }
      closeList();
      if (/^\u0000B\d+\u0000$/.test(line)) { out.push(line); continue; }
      if ((m = /^(#{1,3})\s+(.*)$/.exec(line))) {
        out.push('<h' + m[1].length + '>' + m[2] + '</h' + m[1].length + '>'); continue;
      }
      if ((m = /^&gt;\s?(.*)$/.exec(line))) { out.push('<blockquote>' + m[1] + '</blockquote>'); continue; }
      out.push('<p>' + line + '</p>');
    }
    closeList();
    var html = out.join('');
    return html.replace(/\u0000B(\d+)\u0000/g, function (m, n) {
      var b = blocks[+n] || { lang: '', code: '' };
      return '<div class="code"><div class="code-bar"><span>' + A.esc(b.lang || 'code') +
        '</span><button class="code-copy" type="button">' + I.copy + ' نسخ</button></div>' +
        '<pre><code>' + A.esc(b.code) + '</code></pre></div>';
    });
  };
})(AI);
