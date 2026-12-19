(function () {
    'use strict';

    // ═══════════════════════════════════════════════════════════════════
    // CONSTANTS
    // ═══════════════════════════════════════════════════════════════════
    const STORAGE_KEY = 'german-vocab-pro-v5';
    const LEGACY_KEYS = ['german-vocab-pro-v4', 'german-vocab-pro-v3', 'german-vocab-pro-v2', 'german-vocab-pro-v1', 'german-vocab-pro'];
    const AUTOPLAY_KEY = 'german-vocab-autoplay';
    const AUTOPLAY_QUIZ_KEY = 'german-vocab-autoplay-quiz';
    const THEME_KEY = 'german-vocab-theme';
    const GRAMMAR_SEEN_KEY = 'german-vocab-grammar-seen';
    const FAB_POS_KEY = 'german-vocab-fab-pos';
    const FAB_ORDER_KEY = 'german-vocab-fab-order';
    const FAB_HIDDEN_KEY = 'german-vocab-fab-hidden';
    const FAB_ENABLED_KEY = 'german-vocab-fab-enabled';
    const FAV_LEVEL_KEY = 'german-vocab-fav-level';
    const FAV_TYPE_KEY = 'german-vocab-fav-type';
    const SRS_INTERVALS = { 1: 1, 2: 3, 3: 7, 4: 14, 5: 30 };

    // ═══════════════════════════════════════════════════════════════════
    // STATE
    // ═══════════════════════════════════════════════════════════════════
    let state = {
        books: [],
        activeBookId: null,
        activeLessonId: null,
        lastLessonByBook: {},
        quizHistory: [],
        articleHistory: [],
        playlists: [],
        customFolders: []
    };

    function bookmarkIconSvg(filled, size) {
        const s = size || 15;
        return filled
            ? `<svg class="bm-svg bm-filled" viewBox="0 0 24 24" width="${s}" height="${s}" fill="currentColor" aria-hidden="true"><path d="M6 2a2 2 0 0 0-2 2v18l8-4.5L20 22V4a2 2 0 0 0-2-2H6z"/></svg>`
            : `<svg class="bm-svg" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-4.2L5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`;
    }

    function getShortMeaning(fa) {
        const raw = String(fa || '').trim();
        if (!raw) return '–';
        // Remove parenthetical notes so table rows stay clean and scannable
        const noParens = raw.replace(/\([^)]*\)/g, '').replace(/（[^）]*）/g, '').trim() || raw;
        // Take only the first concise meaning before common separators
        const first = noParens.split(/[،,؛;\/|\n–—]/)[0].trim() || noParens;
        return first.length > 26 ? (first.slice(0, 25).trim() + '…') : first;
    }

    let practice = { active: false, queue: [], index: 0, ratings: {}, _isTransitioning: false };
    let quizState = { mode: null, questions: [], index: 0, correct: 0, wrong: 0, wrongWords: [], answered: false, startedAt: 0 };
    let storyEditId = null;
    let storyEditId_kind = null;
    let currentStoryId = null;
    let repeatMode = 0;
    let repeatCounter = 0;
    let cardSortMode = 'alpha';
    let currentAudio = null;
    // آخرین فایل صوتی واقعی در حال استفاده؛ شامل پلیر داستان‌ها و سایر تگ‌های audio سایت.
    let fabActiveAudio = null;
    let editingBookId = null;
    let pendingBookData = null;
    let practiceDirection = 'de-fa';
    let currentContentType = 'all';

    let lessonsSortMode = 'manual';
    let grammarExpanded = {};
    let grammarSeen = {};
    try {
        const saved = JSON.parse(localStorage.getItem(GRAMMAR_SEEN_KEY) || '{}');
        if (saved && typeof saved === 'object') grammarSeen = saved;
    } catch (e) { }

    let autoPlayWord = true;
    try {
        const saved = localStorage.getItem(AUTOPLAY_KEY);
        if (saved !== null) autoPlayWord = saved === 'true';
    } catch (e) { }

    let autoPlayQuiz = false;
    try {
        const savedQuiz = localStorage.getItem(AUTOPLAY_QUIZ_KEY);
        if (savedQuiz !== null) autoPlayQuiz = savedQuiz === 'true';
    } catch (e) { }

    let currentTheme = 'dark';
    try {
        const saved = localStorage.getItem(THEME_KEY);
        if (saved === 'light' || saved === 'dark') currentTheme = saved;
        else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) currentTheme = 'light';
    } catch (e) { }

    // Favorites
    let currentFavLevel = 'heart';
    let currentFavType = 'all';
    try {
        const saved = localStorage.getItem(FAV_LEVEL_KEY);
        if (saved === 'heart' || saved === 'star' || saved === 'fire') currentFavLevel = saved;
        const savedType = localStorage.getItem(FAV_TYPE_KEY);
        if (savedType && ['all', 'words', 'sentences', 'videos', 'audios'].includes(savedType)) currentFavType = savedType;
    } catch (e) { }

    // Videos
    let currentVideoSubTab = 'home';
    let currentVideoCollectionId = null;
    let currentVideoEpisodeId = null;

    // Audios
    let currentAudioSubTab = 'home';
    let currentAudioCollectionId = null;
    let currentAudioEpisodeId = null;
    let currentAudioArtist = null;

    // Playlists
    let currentPlaylistFilter = 'all';
    let currentPlaylistId = null;

    // Editing states
    let editingMediaCollection = { type: null, id: null };
    let editingMediaEpisode = { type: null, collectionId: null, id: null };
    let editingMediaDialogue = { type: null, collectionId: null, episodeId: null };
    let editingPlaylistId = null;

    // Sticky Player
    let stickyPlayerState = {
        active: false,
        queue: [],
        index: 0,
        isPlaying: false,
        currentItem: null,
        source: null
    };

    // FAB
    let fabOpen = false;
    let fabEditMode = false;
    let fabPosition = { x: null, y: null };
    try {
        const savedPos = JSON.parse(localStorage.getItem(FAB_POS_KEY) || 'null');
        if (savedPos && typeof savedPos.x === 'number' && typeof savedPos.y === 'number') fabPosition = savedPos;
    } catch (e) { }

    let fabOrder = null;
    try {
        const savedOrder = JSON.parse(localStorage.getItem(FAB_ORDER_KEY) || 'null');
        if (Array.isArray(savedOrder)) fabOrder = savedOrder;
    } catch (e) { }

    let fabHiddenItems = [];
    try {
        const savedHidden = JSON.parse(localStorage.getItem(FAB_HIDDEN_KEY) || '[]');
        if (Array.isArray(savedHidden)) fabHiddenItems = savedHidden;
    } catch (e) { }

    let fabEnabled = true;
    try {
        const savedFabEnabled = localStorage.getItem(FAB_ENABLED_KEY);
        if (savedFabEnabled === 'false') fabEnabled = false;
    } catch (e) { }

    // ═══════════════════════════════════════════════════════════════════
    // THEME & SETTINGS
    // ═══════════════════════════════════════════════════════════════════
    function applyTheme(theme) {
        currentTheme = theme;
        document.documentElement.setAttribute('data-theme', theme);
        document.body.setAttribute('data-theme', theme);
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', theme === 'light' ? '#f5f7fb' : '#0f172a');
        document.querySelectorAll('[data-set-theme]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.setTheme === theme);
        });
        try { localStorage.setItem(THEME_KEY, theme); } catch (e) { }
    }

    function toggleTheme() {
        const next = currentTheme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        toast(next === 'light' ? '☀️ تم روشن فعال شد' : '🌙 تم تاریک فعال شد', 'success');
    }

    function applyFabEnabled(enabled) {
        fabEnabled = !!enabled;
        document.body.classList.toggle('fab-disabled', !fabEnabled);
        if (!fabEnabled && typeof closeFABPanel === 'function') {
            closeFABPanel();
        }
        const toggleEl = document.getElementById('settingsFabToggle');
        if (toggleEl) toggleEl.checked = fabEnabled;
        const statusEl = document.getElementById('settingsFabStatus');
        if (statusEl) {
            statusEl.textContent = fabEnabled
                ? 'دکمه دسترسی سریع روی صفحه نمایش داده می‌شود'
                : 'دکمه دسترسی سریع غیرفعال و پنهان است';
        }
        try { localStorage.setItem(FAB_ENABLED_KEY, fabEnabled ? 'true' : 'false'); } catch (e) { }
    }

    function openSettingsModal() {
        const modal = document.getElementById('modalSettings');
        if (!modal) return;
        applyTheme(currentTheme);
        applyFabEnabled(fabEnabled);
        modal.classList.add('active');
        syncBodyScrollLock();
    }

    function closeSettingsModal() {
        const modal = document.getElementById('modalSettings');
        if (!modal) return;
        modal.classList.remove('active');
        syncBodyScrollLock();
    }

    // ═══════════════════════════════════════════════════════════════════
    // HELPERS
    // ═══════════════════════════════════════════════════════════════════
    function uid() { return 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[c]);
    }

    function _bidiTokenClass(token) {
        const t = token.trim();
        if (t === 'Nominativ') return ' de-case-nom';
        if (t === 'Akkusativ' || t === 'den' || t === 'Den') return ' de-case-akk';
        if (t === 'Dativ' || t === 'dem' || t === 'Dem') return ' de-case-dat';
        if (t === 'Genitiv') return ' de-case-gen';
        if (t === 'der' || t === 'Der') return ' de-art-m';
        if (t === 'die' || t === 'Die') return ' de-art-f';
        if (t === 'das' || t === 'Das') return ' de-art-n';
        return '';
    }

    function _trimBalancedTrailing(str) {
        let out = str;
        let tail = '';
        // Strip trailing sentence punctuation that belongs to Persian RTL prose
        while (out.length) {
            const ch = out[out.length - 1];
            if (ch === ',' || ch === '،' || ch === '؛' || ch === ':' || ch === '.') {
                // Keep ellipsis inside German formulas
                if (ch === '.' && out.endsWith('...')) break;
                tail = ch + tail;
                out = out.slice(0, -1);
            } else if (ch === ' ') {
                tail = ch + tail;
                out = out.slice(0, -1);
            } else {
                break;
            }
        }
        // Strip unmatched trailing closing paren
        const opens = (out.match(/\(/g) || []).length;
        const closes = (out.match(/\)/g) || []).length;
        if (closes > opens) {
            let diff = closes - opens;
            while (diff > 0 && out.endsWith(')')) {
                out = out.slice(0, -1);
                tail = ')' + tail;
                diff--;
            }
        }
        return { core: out, tail };
    }

    function formatBidiInline(raw) {
        const text = String(raw == null ? '' : raw);
        if (!text) return '';
        // If string contains no Latin letters, keep lightweight arrow handling and escape
        if (!/[A-Za-zÄÖÜäöüß]/.test(text)) {
            return esc(text).replace(/[→←]/g, '<span class="bidi-arrow" aria-hidden="true">←</span>');
        }
        // Match parenthesized Latin lists (e.g. "(Kasus: Nominativ, Akkusativ, Dativ)") OR German/Latin runs including formulas
        // Never swallow Persian characters (\u0600-\u06FF except optional trailing ؟ directly after a German word)
        const re = /\([A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß0-9_'"’+\-=,:;\/\s–?!]*[:,][A-Za-zÄÖÜäöüß0-9_'"’+\-=,:;\/\s–?!]+\)|(?<![A-Za-zÄÖÜäöüß])(?:-[A-Za-zÄÖÜäöüß]+|[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß0-9_'"’\/\-–]*(?:\s*(?:\+|=|,|\/|-|–|\.{3})\s*[A-Za-zÄÖÜäöüß0-9_'"’\/\-–]+|\s+[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß0-9_'"’\/\-–]*|\s*\([A-Za-zÄÖÜäöüß0-9+\-\s\/]+\)|[?!]|\u061F(?![A-Za-z\u0600-\u06FF]))*)/g;

        let out = '';
        let last = 0;
        let m;
        const renderRtlChunk = (chunk) => {
            if (!chunk) return '';
            // Replace horizontal arrows (including right-pointing emoji) between RTL segments with a clean RTL-pointing arrow
            return esc(chunk).replace(/\s*(?:→|➡️|➡)\s*/g, ' <span class="bidi-arrow" aria-hidden="true">←</span> ');
        };

        while ((m = re.exec(text)) !== null) {
            out += renderRtlChunk(text.slice(last, m.index));
            const rawMatch = m[0];
            const { core, tail } = _trimBalancedTrailing(rawMatch);
            if (!core) {
                out += renderRtlChunk(rawMatch);
            } else {
                // Convert Persian question mark directly glued to a German word (e.g. Wohin؟) into German ?
                const cleanCore = core.replace(/\u061F$/, '?');
                const innerCheck = cleanCore.startsWith('(') && cleanCore.endsWith(')') ? cleanCore : cleanCore;
                const cls = _bidiTokenClass(innerCheck);
                if (cleanCore.startsWith('(') && cleanCore.endsWith(')')) {
                    out += `(<bdi class="de-inline${cls}" dir="ltr">${esc(cleanCore.slice(1, -1).trim())}</bdi>)`;
                } else {
                    out += `<bdi class="de-inline${cls}" dir="ltr">${esc(cleanCore)}</bdi>`;
                }
                if (tail) out += renderRtlChunk(tail);
            }
            last = re.lastIndex;
        }
        out += renderRtlChunk(text.slice(last));
        return out;
    }

    function _renderCompareCard(wrong, right, note) {
        return `<div class="bidi-compare">
          <div class="bidi-compare-row wrong"><span class="bidi-mark" aria-hidden="true">❌</span><bdi class="bidi-de" dir="ltr">${esc(wrong.trim())}</bdi></div>
          <div class="bidi-compare-arrow" aria-hidden="true">↓</div>
          <div class="bidi-compare-row right"><span class="bidi-mark" aria-hidden="true">✅</span><bdi class="bidi-de" dir="ltr">${esc(right.trim())}</bdi></div>
          ${note ? `<div class="bidi-compare-note">💡 ${formatBidiInline(note.trim())}</div>` : ''}
        </div>`;
    }

    function formatBidi(raw) {
        const text = String(raw == null ? '' : raw).trim();
        if (!text) return '';
        const cleaned = text.replace(/^⚠️\s*/, '').trim();

        // Pattern A: "wrong ❌ → right ✅ (optional note)"
        let m = cleaned.match(/^(.+?)\s*❌\s*(?:→|->)\s*(.+?)\s*✅(?:\s*\(([\s\S]+)\))?\s*$/);
        if (m) return _renderCompareCard(m[1], m[2], m[3] || '');

        // Pattern B: "right ✅ (نه wrong ❌)"
        m = cleaned.match(/^(.+?)\s*✅\s*\(\s*نه\s+(.+?)\s*❌\s*\)\s*(.*)$/);
        if (m) return _renderCompareCard(m[2], m[1], (m[3] || '').replace(/^\((.*)\)$/, '$1'));

        // Pattern C: "wrong ❌ ← right ✅ (optional note)" (just in case arrow reversed)
        m = cleaned.match(/^(.+?)\s*❌\s*←\s*(.+?)\s*✅(?:\s*\(([\s\S]+)\))?\s*$/);
        if (m) return _renderCompareCard(m[1], m[2], m[3] || '');

        // Multi-line text
        if (text.includes('\n')) {
            return text.split(/\n+/).map(line => `<div class="bidi-line">${formatBidiInline(line.trim())}</div>`).join('');
        }
        return formatBidiInline(text);
    }

    function formatBidiProse(raw) {
        const text = String(raw == null ? '' : raw).trim();
        if (!text) return '';
        // Split on sentence boundaries while keeping abbreviations, ellipses (...), and numbered lists (1. / ۱.) intact
        const parts = text
            .split(/(?<=[.؟!])\s+(?=[اآ-یA-Za-zÄÖÜäöüß])/g)
            .reduce((acc, seg) => {
                if (acc.length && /(?:^|\s)(?:\d|[۰-۹]|\.\.)\.$/.test(acc[acc.length - 1])) {
                    acc[acc.length - 1] += ' ' + seg;
                } else {
                    acc.push(seg);
                }
                return acc;
            }, []);
        if (parts.length <= 1) return formatBidiInline(text);
        return `<div class="bidi-prose">${parts.map(p => `<div class="bidi-prose-line">${formatBidiInline(p)}</div>`).join('')}</div>`;
    }

    function formatBidiFormula(raw) {
        const text = String(raw == null ? '' : raw).trim();
        if (!text) return '';
        const parts = text.split(/\s*\+\s*/).filter(Boolean);
        if (parts.length > 1) {
            return `<div class="gx-structure-formula" dir="ltr">${parts.map(p => `<span class="gx-formula-chip${_bidiTokenClass(p)}">${esc(p)}</span>`).join('<span class="gx-formula-plus">+</span>')}</div>`;
        }
        return `<div class="gx-structure-formula" dir="ltr"><span class="gx-formula-chip">${esc(text)}</span></div>`;
    }

    function formatQuizPrompt(raw) {
        const text = String(raw == null ? '' : raw).trim();
        if (!text) return { main: '', hint: '' };
        const m = text.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
        if (m) {
            return { main: m[1].trim(), hint: m[2].trim() };
        }
        return { main: text, hint: '' };
    }

    function toast(msg, type) {
        const t = document.getElementById('toast');
        if (!t) return;
        t.textContent = msg;
        t.className = 'toast show ' + (type || '');
        clearTimeout(t._timer);
        t._timer = setTimeout(() => t.classList.remove('show'), 2800);
    }

    function normalizeGerman(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
            .replace(/[.,!?;:'"«»„“”\-–—]/g, '')
            .replace(/\s+/g, ' ').trim();
    }
    function germanEquals(a, b) { return normalizeGerman(a) === normalizeGerman(b); }

    function shuffle(a) {
        a = a.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    function fmtTime(sec) {
        if (!isFinite(sec) || sec < 0) return '0:00';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return m + ':' + (s < 10 ? '0' : '') + s;
    }

    function fmtTimestamp(str) {
        if (!str && str !== 0) return '0:00';
        if (typeof str === 'number') return fmtTime(str);
        str = String(str).trim();
        const parts = str.split(':');
        if (parts.length === 2) return str;
        if (parts.length === 3) {
            const h = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10);
            const s = parseInt(parts[2], 10);
            return (h * 60 + m) + ':' + (s < 10 ? '0' : '') + s;
        }
        return str;
    }

    function timestampToSeconds(str) {
        if (!str && str !== 0) return 0;
        if (typeof str === 'number') return str;
        str = String(str).trim();
        const parts = str.split(':').map(x => parseInt(x, 10));
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
        return 0;
    }

    // ═══════════════════════════════════════════════════════════════════
    // AUDIO HELPERS
    // ═══════════════════════════════════════════════════════════════════
    function speak(text, audioUrl) {
        if (currentAudio) {
            try { currentAudio.pause(); currentAudio.currentTime = 0; } catch (e) { }
            currentAudio = null;
        }
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        if (audioUrl && audioUrl.trim()) {
            try {
                const directUrl = toDirectAudioUrl(audioUrl);
                if (directUrl) {
                    currentAudio = new Audio(directUrl);
                    fabActiveAudio = currentAudio;
                    currentAudio._fabTitle = text || 'تلفظ واژه';
                    currentAudio.addEventListener('play', updateFABMediaUI);
                    currentAudio.addEventListener('pause', updateFABMediaUI);
                    currentAudio.play().catch(() => { currentAudio = null; speakTTS(text); updateFABMediaUI(); });
                    currentAudio.addEventListener('ended', () => { currentAudio = null; updateFABMediaUI(); });
                    updateFABMediaUI();
                    return;
                }
            } catch (e) { }
        }
        speakTTS(text);
    }

    function speakTTS(text) {
        if (!text || !String(text).trim()) return;
        if (!('speechSynthesis' in window)) { toast('مرورگر تلفظ پشتیبانی نمی‌کند', 'error'); return; }
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'de-DE';
        u.rate = 0.9;
        u._fabTitle = text;
        u.onstart = updateFABMediaUI;
        u.onend = updateFABMediaUI;
        u.onerror = updateFABMediaUI;
        window.speechSynthesis.speak(u);
        updateFABMediaUI();
    }

    function toDirectAudioUrl(src) {
        src = String(src || '').trim();
        if (!src) return '';
        if (/^(javascript|data|vbscript):/i.test(src)) return '';
        const gd = src.match(/drive\.google\.com\/file\/d\/([^/?#]+)/i);
        if (gd) return 'https://drive.google.com/uc?export=download&id=' + gd[1];
        const gd2 = src.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([^&#]+)/i);
        if (gd2) return 'https://drive.google.com/uc?export=download&id=' + gd2[1];
        const gd3 = src.match(/docs\.google\.com\/[^/]+\/d\/([^/?#]+)/i);
        if (gd3) return 'https://drive.google.com/uc?export=download&id=' + gd3[1];
        if (/dropbox\.com/i.test(src)) {
            return src.replace(/([?&])dl=0/i, '$1raw=1').replace(/([?&])dl=1/i, '$1raw=1');
        }
        return src;
    }

    function safeImageSrc(src) {
        src = String(src || '').trim();
        if (!src) return '';
        if (/^(javascript|data|vbscript):/i.test(src)) return '';
        return src;
    }

    function safeCoverColor(c) {
        c = String(c || '').trim();
        return /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#6366f1';
    }

    // ═══════════════════════════════════════════════════════════════════
    // WORD HELPERS
    // ═══════════════════════════════════════════════════════════════════
    function getFullGermanWord(w) {
        if (!w || !w.de) return '';
        if (['der', 'die', 'das'].includes(w.art)) {
            return w.art + ' ' + w.de;
        }
        return w.de;
    }

    function germanSpeakBtn(text, opts) {
        if (!text || !String(text).trim()) return '';
        opts = opts || {};
        const size = opts.size || 'md';
        const title = opts.title || 'پخش تلفظ آلمانی';
        return `<button type="button" class="de-speak-btn de-speak-${size}" data-de-speak="${esc(text)}" title="${esc(title)}">🔊</button>`;
    }

    function wireGermanSpeakButtons(container) {
        if (!container) return;
        container.querySelectorAll('[data-de-speak]').forEach(btn => {
            if (btn._wired) return;
            btn._wired = true;
            btn.addEventListener('click', e => {
                e.stopPropagation();
                e.preventDefault();
                speakTTS(btn.dataset.deSpeak);
                btn.classList.add('playing-speak');
                setTimeout(() => btn.classList.remove('playing-speak'), 600);
            });
        });
    }

    function articleClass(a) {
        if (['der', 'die', 'das'].includes(a)) return a;
        if (a === 'Verb') return 'verb';
        if (a === 'Adj' || a === 'Adv') return 'adj';
        return '';
    }

    function getWordType(w) {
        const art = (w.art || '–').toString();
        const cat = (w.category || '').toString().toLowerCase();
        if (['der', 'die', 'das'].includes(art) || cat === 'noun') return { type: 'noun', label: 'اسم', icon: '📦' };
        if (art === 'Verb' || cat === 'verb') return { type: 'verb', label: 'فعل', icon: '⚡' };
        if (art === 'Adj' || cat === 'adj') return { type: 'adj', label: 'صفت', icon: '🎨' };
        if (art === 'Adv' || cat === 'adv') return { type: 'adj', label: 'قید', icon: '💫' };
        if (art === 'prep' || cat === 'prep') return { type: 'other', label: 'حرف اضافه', icon: '🔗' };
        if (art === 'pron' || cat === 'pron') return { type: 'other', label: 'ضمیر', icon: '👤' };
        if (art === 'phrase' || cat === 'phrase') return { type: 'other', label: 'عبارت', icon: '💬' };
        if (art === 'conj' || cat === 'conj') return { type: 'other', label: 'حرف ربط', icon: '🔀' };
        return { type: 'other', label: 'سایر', icon: '🏷️' };
    }

    // وضعیت استاندارد لغت در تمام بخش‌های برنامه فقط یکی از این چهار مقدار است.
    // نام‌های قدیمی هم هنگام خواندن داده‌ها به همین وضعیت‌ها تبدیل می‌شوند.
    function normalizeStatus(w) {
        const rawStatus = String(w?.status || '').trim().toLowerCase();
        const aliases = {
            new: 'new', fresh: 'new',
            learning: 'learning', medium: 'learning', hard: 'learning', inprogress: 'learning',
            good: 'good', known: 'good', mastered: 'good', easy: 'good',
            bad: 'bad', again: 'bad', forgotten: 'bad', unknown: 'bad'
        };
        if (rawStatus && aliases[rawStatus]) return aliases[rawStatus];
        if (w?.srs && typeof w.srs.box === 'number') {
            if (w.srs.box >= 4) return 'good';
            if (w.srs.box >= 2) return 'learning';
        }
        return 'new';
    }

    function quizModeLabel(mode) {
        const m = {
            mean: '🔤 معنی', sentence: '📝 جمله', typing: '⌨️ تایپ',
            listening: '🎧 شنیداری', article: '🔤 جنسیت', plural: '📚 جمع',
            grammar: '📘 گرامر', 'lesson-quiz': '🎓 آزمون درس', exercises: '✍️ تمرین درس'
        };
        return m[mode] || mode;
    }

    function wordMatchesSearch(w, search) {
        if (!search) return true;
        const s = search.toLowerCase().trim();
        if (!s) return true;
        if ((w.de || '').toLowerCase().includes(s)) return true;
        if ((w.fa || '').toLowerCase().includes(s)) return true;
        if ((w.plural || '').toLowerCase().includes(s)) return true;
        if ((w.art || '').toLowerCase().includes(s)) return true;
        if ((w.ex || '').toLowerCase().includes(s)) return true;
        if ((w.exMean || '').toLowerCase().includes(s)) return true;
        if ((w.ipa || '').toLowerCase().includes(s)) return true;
        if ((w.note || '').toLowerCase().includes(s)) return true;
        if (Array.isArray(w.notes) && w.notes.some(n => String(n || '').toLowerCase().includes(s))) return true;
        if (Array.isArray(w.synonyms) && w.synonyms.some(x => String(x || '').toLowerCase().includes(s))) return true;
        if (Array.isArray(w.related) && w.related.some(x => String(x || '').toLowerCase().includes(s))) return true;
        if (Array.isArray(w.tags) && w.tags.some(x => String(x || '').toLowerCase().includes(s))) return true;
        return false;
    }

    // ═══════════════════════════════════════════════════════════════════
    // NORMALIZE: WORD
    // ═══════════════════════════════════════════════════════════════════
    function normalizeWord(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const de = (raw.de || raw.word || raw.german || raw.Wort || raw.Deutsch || '').toString().trim();
        const fa = (raw.fa || raw.mean || raw.persian || raw.translation || raw.Bedeutung || raw.Farsi || '').toString().trim();
        if (!de || !fa) return null;

        // سازگاری با نسخه قبلی
        let heart = !!raw.heart;
        let star = !!raw.star;
        let fire = !!raw.fire;
        if (raw.flag === true && !raw.star && !raw.heart) star = true;
        if (raw.star === true && raw.heart === undefined && raw.flag === undefined) { heart = true; star = false; }

        return {
            id: raw.id || uid(),
            de, art: (raw.art || raw.article || raw.Artikel || '–').toString(),
            plural: (raw.plural || raw.Plural || '–').toString(),
            fa,
            ipa: (raw.ipa || '').toString(),
            image: (raw.image || '').toString(),
            audioUrl: (raw.audioUrl || '').toString(),
            category: (raw.category || '').toString(),
            tags: Array.isArray(raw.tags) ? raw.tags : [],
            difficulty: (raw.difficulty || '').toString(),
            ex: (raw.ex || raw.example || raw.Beispiel || '').toString(),
            exMean: (raw.exMean || raw.exampleFa || raw.beispielFa || '').toString(),
            exAudio: (raw.exAudio || raw.exampleAudio || '').toString(),
            exAnalysis: (raw.exAnalysis && typeof raw.exAnalysis === 'object') ? raw.exAnalysis : null,
            note: (raw.note || '').toString(),
            notes: Array.isArray(raw.notes) ? raw.notes : [],
            collocations: Array.isArray(raw.collocations) ? raw.collocations : [],
            synonyms: Array.isArray(raw.synonyms) ? raw.synonyms : [],
            related: Array.isArray(raw.related) ? raw.related : [],
            forms: raw.forms || {},
            contextExamples: Array.isArray(raw.contextExamples) ? raw.contextExamples : [],
            extraExamples: Array.isArray(raw.extraExamples) ? raw.extraExamples : [],
            commonMistakes: Array.isArray(raw.commonMistakes) ? raw.commonMistakes : [],
            speak: raw.speak || '',
            status: normalizeStatus(raw),
            srs: raw.srs || { box: 1, nextReview: Date.now(), correctCount: 0, wrongCount: 0, streak: 0 },
            heart, star, fire,
            videos: Array.isArray(raw.videos) ? raw.videos : [],
            audios: Array.isArray(raw.audios) ? raw.audios : []
        };
    }

    // ═══════════════════════════════════════════════════════════════════
    // NORMALIZE: SENTENCE / STORY / DIALOGUE / CHAT / LETTER / GRAMMAR
    // ═══════════════════════════════════════════════════════════════════
    function normalizeSentenceObj(s) {
        if (!s) return null;
        if (typeof s === 'string') {
            const sep = s.indexOf('|');
            if (sep < 1) return null;
            return {
                id: uid(),
                de: s.slice(0, sep).trim(),
                fa: s.slice(sep + 1).trim(),
                audio: '',
                speaker: '',
                heart: false,
                star: false,
                fire: false,
                wordByWord: [],
                structure: null,
                grammarPoints: [],
                grammarLevel: null,
                lessonIntroduced: null
            };
        }
        return {
            id: s.id || uid(),
            de: (s.de || s.german || '').toString(),
            fa: (s.fa || s.persian || s.translation || '').toString(),
            audio: (s.audio || s.audioUrl || '').toString(),
            speaker: (s.speaker || '').toString(),
            time: (s.time !== undefined && s.time !== null) ? s.time : undefined,
            heart: !!s.heart,
            star: !!s.star,
            fire: !!s.fire,
            wordByWord: Array.isArray(s.wordByWord) ? s.wordByWord : [],
            structure: s.structure || null,
            grammarPoints: Array.isArray(s.grammarPoints) ? s.grammarPoints : [],
            grammarLevel: s.grammarLevel || null,
            lessonIntroduced: s.lessonIntroduced || null
        };
    }

    function normalizeStory(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const title = (raw.title || raw.name || '').toString().trim();
        if (!title) return null;
        let sentences = raw.sentences || raw.lines || [];
        if (typeof sentences === 'string') {
            sentences = sentences.split(/\r?\n/).filter(Boolean).map(normalizeSentenceObj).filter(Boolean);
        } else {
            sentences = (sentences || []).map(normalizeSentenceObj).filter(s => s && s.de);
        }

        let type = (raw.type || '').toString().toLowerCase();
        if (!type) {
            const t = title.toLowerCase();
            if (t.includes('brief') || t.includes('email')) type = 'letter-informal';
            else if (t.includes('dialog')) type = 'dialogue';
            else type = 'story';
        }
        if (type === 'informal') type = 'letter-informal';
        if (type === 'formal') type = 'letter-formal';
        if (!['story', 'letter-formal', 'letter-informal', 'dialogue'].includes(type)) type = 'story';

        return {
            id: raw.id || uid(),
            title, type,
            audio: (raw.audio || raw.audioUrl || raw.fullAudio || '').toString(),
            coverImage: (raw.coverImage || raw.cover || raw.image || '').toString(),
            coverColor: safeCoverColor(raw.coverColor),
            wordIds: Array.isArray(raw.wordIds) ? raw.wordIds : [],
            grammarIds: Array.isArray(raw.grammarIds) ? raw.grammarIds : [],
            sentences
        };
    }

    function normalizeDialogue(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const title = (raw.title || raw.name || '').toString().trim();
        if (!title) return null;
        return {
            id: raw.id || uid(),
            title, type: 'dialogue',
            wordIds: Array.isArray(raw.wordIds) ? raw.wordIds : [],
            grammarIds: Array.isArray(raw.grammarIds) ? raw.grammarIds : [],
            lines: Array.isArray(raw.lines) ? raw.lines.map(l => ({
                id: l.id || uid(),
                speaker: (l.speaker || '').toString(),
                de: (l.de || l.german || '').toString(),
                fa: (l.fa || l.persian || l.translation || '').toString(),
                audio: (l.audio || '').toString(),
                heart: !!l.heart,
                star: !!l.star,
                fire: !!l.fire,
                wordByWord: Array.isArray(l.wordByWord) ? l.wordByWord : [],
                structure: l.structure || null,
                grammarPoints: Array.isArray(l.grammarPoints) ? l.grammarPoints : [],
                grammarLevel: l.grammarLevel || null,
                lessonIntroduced: l.lessonIntroduced || null
            })) : [],
            audio: (raw.audio || '').toString(),
            coverImage: (raw.coverImage || '').toString(),
            coverColor: safeCoverColor(raw.coverColor)
        };
    }

    function normalizeChat(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const title = (raw.title || raw.name || '').toString().trim();
        if (!title) return null;
        return {
            id: raw.id || uid(),
            title,
            type: (raw.type || 'friendly').toString(),
            description: (raw.description || '').toString(),
            coverImage: (raw.coverImage || '').toString(),
            coverColor: safeCoverColor(raw.coverColor),
            lines: Array.isArray(raw.lines) ? raw.lines.map(l => ({
                id: l.id || uid(),
                sender: (l.sender || l.speaker || '').toString(),
                de: (l.de || l.german || '').toString(),
                fa: (l.fa || l.persian || l.translation || '').toString(),
                audio: (l.audio || l.audioUrl || '').toString(),
                heart: !!l.heart,
                star: !!l.star,
                fire: !!l.fire,
                wordByWord: Array.isArray(l.wordByWord) ? l.wordByWord : [],
                structure: l.structure || null,
                grammarPoints: Array.isArray(l.grammarPoints) ? l.grammarPoints : [],
                grammarLevel: l.grammarLevel || null,
                lessonIntroduced: l.lessonIntroduced || null
            })).filter(l => l.de || l.fa) : []
        };
    }

    function normalizeLetter(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const title = (raw.title || raw.name || '').toString().trim();
        if (!title) return null;
        const rawLetterType = String(raw.type || '').toLowerCase();
        const topic = (raw.topic || '').toString();
        const isInformalByTitle = /informell/i.test(title) || /غیررسمی/.test(title) || /غیررسمی/.test(topic);
        const isFormalLetter = !isInformalByTitle && (
            raw.id === 'letter-l8-formal' ||
            rawLetterType === 'formal' || rawLetterType === 'letter-formal' ||
            /formelle\s+e-?mail/i.test(title) || /ایمیل رسمی/.test(topic)
        );
        return {
            id: raw.id || uid(),
            title,
            type: isFormalLetter ? 'letter-formal' : 'letter-informal',
            topic,
            audio: (raw.audio || '').toString(),
            wordIds: Array.isArray(raw.wordIds) ? raw.wordIds : [],
            grammarIds: Array.isArray(raw.grammarIds) ? raw.grammarIds : [],
            de: (raw.de || '').toString(),
            fa: (raw.fa || '').toString(),
            sentences: Array.isArray(raw.sentences) ? raw.sentences.map(s => {
                if (!s || typeof s !== 'object') return null;
                return {
                    id: s.id || uid(),
                    de: (s.de || s.german || '').toString(),
                    fa: (s.fa || s.persian || s.translation || '').toString(),
                    audio: (s.audio || s.audioUrl || '').toString(),
                    speaker: (s.speaker || '').toString(),
                    heart: !!s.heart,
                    star: !!s.star,
                    fire: !!s.fire,
                    wordByWord: Array.isArray(s.wordByWord) ? s.wordByWord : [],
                    structure: s.structure || null,
                    grammarPoints: Array.isArray(s.grammarPoints) ? s.grammarPoints : [],
                    grammarLevel: s.grammarLevel || null,
                    lessonIntroduced: s.lessonIntroduced || null
                };
            }).filter(Boolean) : [],
            coverImage: (raw.coverImage || '').toString(),
            coverColor: safeCoverColor(raw.coverColor)
        };
    }

    function normalizeGrammar(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const title = (raw.title || raw.name || '').toString().trim();
        const explanation = (raw.explanation || raw.description || raw.text || '').toString().trim();
        if (!title && !explanation) return null;
        return {
            id: raw.id || uid(),
            title: title || 'نکته گرامری',
            priority: raw.priority || 1,
            explanation,
            rules: Array.isArray(raw.rules) ? raw.rules : [],
            examples: Array.isArray(raw.examples) ? raw.examples.map(e => ({
                id: e.id || uid(),
                de: (e.de || e.german || '').toString(),
                fa: (e.fa || e.persian || e.translation || '').toString(),
                audio: (e.audio || '').toString(),
                heart: !!e.heart,
                star: !!e.star,
                fire: !!e.fire,
                wordByWord: Array.isArray(e.wordByWord) ? e.wordByWord : [],
                structure: e.structure || null,
                grammarPoints: Array.isArray(e.grammarPoints) ? e.grammarPoints : [],
                grammarLevel: e.grammarLevel || null,
                lessonIntroduced: e.lessonIntroduced || null
            })) : [],
            commonMistakes: Array.isArray(raw.commonMistakes) ? raw.commonMistakes : []
        };
    }

    // ═══════════════════════════════════════════════════════════════════
    // NORMALIZE: MEDIA (video/audio/dialogue/playlist)
    // ═══════════════════════════════════════════════════════════════════
    function normalizeMediaDialogue(raw) {
        if (!raw || typeof raw !== 'object') return null;
        if (!raw.de && !raw.fa) return null;
        return {
            id: raw.id || uid(),
            time: raw.time !== undefined ? raw.time : (raw.timestamp !== undefined ? raw.timestamp : 0),
            de: (raw.de || raw.german || '').toString(),
            fa: (raw.fa || raw.persian || raw.translation || '').toString(),
            speaker: (raw.speaker || '').toString(),
            heart: !!raw.heart,
            star: !!raw.star,
            fire: !!raw.fire,
            wordByWord: Array.isArray(raw.wordByWord) ? raw.wordByWord : [],
            structure: raw.structure || null,
            grammarPoints: Array.isArray(raw.grammarPoints) ? raw.grammarPoints : [],
            grammarLevel: raw.grammarLevel || null,
            lessonIntroduced: raw.lessonIntroduced || null
        };
    }

    function normalizeVideoEpisode(raw) {
        if (!raw || typeof raw !== 'object') return null;
        return {
            id: raw.id || uid(),
            title: (raw.title || raw.name || 'قسمت').toString(),
            description: (raw.description || '').toString(),
            type: (raw.type || 'url').toString(),
            url: (raw.url || raw.audioUrl || raw.videoUrl || '').toString(),
            poster: (raw.poster || raw.coverImage || '').toString(),
            duration: (raw.duration || '').toString(),
            artist: (raw.artist || '').toString(),
            heart: !!raw.heart,
            star: !!raw.star,
            fire: !!raw.fire,
            dialogues: Array.isArray(raw.dialogues) ? raw.dialogues.map(normalizeMediaDialogue).filter(Boolean) : []
        };
    }

    function normalizeVideo(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const isCollection = Array.isArray(raw.episodes);
        if (isCollection) {
            return {
                id: raw.id || uid(),
                isCollection: true,
                title: (raw.title || raw.name || 'مجموعه').toString(),
                description: (raw.description || '').toString(),
                coverImage: (raw.coverImage || raw.poster || '').toString(),
                coverColor: safeCoverColor(raw.coverColor),
                episodes: raw.episodes.map(normalizeVideoEpisode).filter(Boolean)
            };
        }
        return {
            id: raw.id || uid(),
            isCollection: false,
            title: (raw.title || raw.name || 'ویدیو').toString(),
            description: (raw.description || '').toString(),
            type: (raw.type || 'url').toString(),
            url: (raw.url || raw.videoUrl || '').toString(),
            poster: (raw.poster || raw.coverImage || '').toString(),
            duration: (raw.duration || '').toString(),
            artist: (raw.artist || '').toString(),
            heart: !!raw.heart,
            star: !!raw.star,
            fire: !!raw.fire,
            dialogues: Array.isArray(raw.dialogues) ? raw.dialogues.map(normalizeMediaDialogue).filter(Boolean) : []
        };
    }

    function normalizeAudioEpisode(raw) {
        if (!raw || typeof raw !== 'object') return null;
        return {
            id: raw.id || uid(),
            title: (raw.title || raw.name || 'آدیو').toString(),
            description: (raw.description || '').toString(),
            audioUrl: (raw.audioUrl || raw.url || '').toString(),
            coverImage: (raw.coverImage || '').toString(),
            coverColor: safeCoverColor(raw.coverColor),
            duration: (raw.duration || '').toString(),
            artist: (raw.artist || '').toString(),
            heart: !!raw.heart,
            star: !!raw.star,
            fire: !!raw.fire,
            dialogues: Array.isArray(raw.dialogues) ? raw.dialogues.map(normalizeMediaDialogue).filter(Boolean) : []
        };
    }

    function normalizeAudioCollection(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const title = (raw.title || raw.name || '').toString().trim();
        if (!title) return null;
        return {
            id: raw.id || uid(),
            title,
            description: (raw.description || '').toString(),
            coverImage: (raw.coverImage || '').toString(),
            coverColor: safeCoverColor(raw.coverColor),
            episodes: Array.isArray(raw.episodes) ? raw.episodes.map(normalizeAudioEpisode).filter(Boolean) : []
        };
    }

    function normalizePlaylistItem(raw) {
        if (!raw || typeof raw !== 'object') return null;
        return {
            id: raw.id || uid(),
            mediaType: (raw.mediaType || 'audio').toString(),
            sourceType: (raw.sourceType || 'episode').toString(),
            title: (raw.title || '').toString(),
            audioUrl: (raw.audioUrl || raw.url || '').toString(),
            videoUrl: (raw.videoUrl || '').toString(),
            coverImage: (raw.coverImage || '').toString(),
            duration: (raw.duration || '').toString(),
            collectionId: raw.collectionId || null,
            episodeId: raw.episodeId || null
        };
    }

    function normalizePlaylist(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const name = (raw.name || raw.title || '').toString().trim();
        if (!name) return null;
        return {
            id: raw.id || uid(),
            name,
            mediaType: (raw.mediaType || 'mixed').toString(),
            coverImage: (raw.coverImage || '').toString(),
            coverColor: safeCoverColor(raw.coverColor || '#a855f7'),
            items: Array.isArray(raw.items) ? raw.items.map(normalizePlaylistItem).filter(Boolean) : []
        };
    }

    // ═══════════════════════════════════════════════════════════════════
    // NORMALIZE: LESSON / BOOK
    // ═══════════════════════════════════════════════════════════════════
    function normalizeLesson(raw, fallbackTitle) {
        if (!raw) return null;
        if (Array.isArray(raw)) {
            return {
                id: uid(),
                title: fallbackTitle || 'درس',
                words: raw.map(normalizeWord).filter(Boolean),
                stories: [], grammar: [], dialogues: [], letters: [],
                chats: [], exercises: [], quiz: null,
                genderTest: null, conjugationTest: null,
                verbs: [], videos: [], audioCollections: [], isSample: false
            };
        }
        if (typeof raw !== 'object') return null;
        return {
            id: raw.id || uid(),
            title: (raw.title || raw.lesson || raw.lessonTitle || raw.name || fallbackTitle || 'درس').toString(),
            isSample: !!raw.isSample,
            metadata: raw.metadata || {},
            grammar: Array.isArray(raw.grammar) ? raw.grammar.map(normalizeGrammar).filter(Boolean) : [],
            words: Array.isArray(raw.words) ? raw.words.map(normalizeWord).filter(Boolean) : [],
            stories: Array.isArray(raw.stories) ? raw.stories.map(normalizeStory).filter(Boolean) : [],
            letters: Array.isArray(raw.letters) ? raw.letters.map(normalizeLetter).filter(Boolean) : [],
            dialogues: Array.isArray(raw.dialogues) ? raw.dialogues.map(normalizeDialogue).filter(Boolean) : [],
            chats: Array.isArray(raw.chats) ? raw.chats.map(normalizeChat).filter(Boolean) : [],
            exercises: Array.isArray(raw.exercises) ? raw.exercises : [],
            quiz: raw.quiz || null,
            genderTest: raw.genderTest || null,
            conjugationTest: raw.conjugationTest || null,
            verbs: Array.isArray(raw.verbs) ? raw.verbs : [],
            videos: Array.isArray(raw.videos) ? raw.videos.map(normalizeVideo).filter(Boolean) : [],
            audioCollections: Array.isArray(raw.audioCollections) ? raw.audioCollections.map(normalizeAudioCollection).filter(Boolean) : []
        };
    }

    function normalizeBook(raw, fallbackName) {
        if (!raw || typeof raw !== 'object') return null;
        return {
            id: raw.id || uid(),
            name: (raw.name || raw.title || raw.book || fallbackName || 'کتاب').toString(),
            level: (raw.level || 'A1.1').toString(),
            coverImage: (raw.coverImage || raw.cover || raw.image || '').toString(),
            lessons: Array.isArray(raw.lessons) ? raw.lessons.map((l, i) => normalizeLesson(l, 'درس ' + (i + 1))).filter(Boolean) : []
        };
    }

    // ═══════════════════════════════════════════════════════════════════
    // SAMPLE LESSON
    // ═══════════════════════════════════════════════════════════════════
    function makeSampleLesson() {
        return {
            id: 'sample-' + uid(),
            title: 'Lektion — Beispiel (نمونه)',
            isSample: true,
            metadata: {},
            grammar: [],
            words: [
                { id: 'sample-w1-' + uid(), de: 'Familie', art: 'die', plural: 'Familien', fa: 'خانواده', ex: 'Meine Familie ist groß.', exMean: 'خانواده من بزرگ است.', status: 'new', heart: true, star: false, fire: false, srs: { box: 1, nextReview: Date.now(), correctCount: 0, wrongCount: 0, streak: 0 } },
                { id: 'sample-w2-' + uid(), de: 'Vater', art: 'der', plural: 'Väter', fa: 'پدر', ex: 'Mein Vater arbeitet viel.', exMean: 'پدر من زیاد کار می‌کند.', status: 'new', heart: false, star: true, fire: false, srs: { box: 1, nextReview: Date.now(), correctCount: 0, wrongCount: 0, streak: 0 } },
                { id: 'sample-w3-' + uid(), de: 'Mutter', art: 'die', plural: 'Mütter', fa: 'مادر', ex: 'Meine Mutter kocht gut.', exMean: 'مادرم خوب آشپزی می‌کند.', status: 'new', heart: false, star: false, fire: true, srs: { box: 1, nextReview: Date.now(), correctCount: 0, wrongCount: 0, streak: 0 } }
            ],
            stories: [], letters: [], dialogues: [], chats: [],
            exercises: [], quiz: null, genderTest: null, conjugationTest: null,
            verbs: [], videos: [], audioCollections: []
        };
    }

    function ensureSampleLesson(book) {
        if (!book) return;
        if (!Array.isArray(book.lessons)) book.lessons = [];
        book.lessons = book.lessons.filter(l => !l.isSample);
        book.lessons.unshift(makeSampleLesson());
    }

    // ═══════════════════════════════════════════════════════════════════
    // DEFAULT DATA
    // ═══════════════════════════════════════════════════════════════════
    function defaultData() {
        const book = { id: uid(), name: 'Menschen', level: 'A1.1', coverImage: '', lessons: [] };
        ensureSampleLesson(book);
        return {
            books: [book],
            activeBookId: book.id,
            activeLessonId: book.lessons[0].id,
            lastLessonByBook: {},
            quizHistory: [],
            articleHistory: [],
            playlists: [],
            customFolders: []
        };
    }

    // ═══════════════════════════════════════════════════════════════════
    // LOAD / SAVE
    // ═══════════════════════════════════════════════════════════════════
    let recoveredFromCorrupt = false;

    // داده‌ی ذخیره‌شده ممکنه خراب یا ناقص باشه (null، آرایه‌ی اشتباه و...). اینجا تمیزش می‌کنیم تا اپ نترکه.
    function sanitizeState(d) {
        const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
        d.books = d.books.filter(isObj);
        d.books.forEach(bk => {
            if (!bk.id) bk.id = uid();
            if (typeof bk.name !== 'string') bk.name = String(bk.name || 'کتاب');
            bk.lessons = Array.isArray(bk.lessons) ? bk.lessons.filter(isObj) : [];
            bk.lessons.forEach(l => {
                if (!l.id) l.id = uid();
                if (typeof l.title !== 'string') l.title = String(l.title || 'درس');
                ['words', 'stories', 'letters', 'grammar', 'dialogues', 'chats', 'videos', 'audioCollections']
                    .forEach(k => { l[k] = Array.isArray(l[k]) ? l[k].filter(isObj) : []; });
                ['verbs', 'exercises'].forEach(k => { l[k] = Array.isArray(l[k]) ? l[k].filter(x => x != null) : []; });
            });
        });
        return d;
    }

    function load() {
        const currentRaw = localStorage.getItem(STORAGE_KEY);
        if (currentRaw !== null) {
            try {
                const d = JSON.parse(currentRaw);
                if (d && typeof d === 'object' && Array.isArray(d.books)) {
                    const booksBefore = d.books.length;
                    sanitizeState(d);
                    if (d.books.length !== booksBefore) {
                        try { localStorage.setItem(STORAGE_KEY + '-corrupt-backup', currentRaw); } catch (e) { }
                        recoveredFromCorrupt = true;
                    }
                    if (!d.lastLessonByBook) d.lastLessonByBook = {};
                    if (!Array.isArray(d.quizHistory)) d.quizHistory = [];
                    if (!Array.isArray(d.articleHistory)) d.articleHistory = [];
                    if (!Array.isArray(d.playlists)) d.playlists = [];
                    if (!Array.isArray(d.customFolders)) d.customFolders = [];
                    if (!Array.isArray(d.reviewLog)) d.reviewLog = [];
                    return d;
                }
            } catch (e) { }
            // داده‌ی فعلی قابل خواندن نبود: یک نسخه‌ی پشتیبان از متن خام نگه می‌داریم تا چیزی برای همیشه از بین نره.
            try { localStorage.setItem(STORAGE_KEY + '-corrupt-backup', currentRaw); } catch (e) { }
            recoveredFromCorrupt = true;
        }
        for (const key of LEGACY_KEYS) {
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            try {
                const data = JSON.parse(raw);
                if (data && Array.isArray(data.books)) {
                    const result = {
                        books: data.books.map(b => normalizeBook(b)).filter(Boolean),
                        activeBookId: data.activeBookId || (data.books[0] && data.books[0].id),
                        activeLessonId: data.activeLessonId || (data.books[0] && data.books[0].lessons[0] && data.books[0].lessons[0].id),
                        lastLessonByBook: data.lastLessonByBook || {},
                        quizHistory: Array.isArray(data.quizHistory) ? data.quizHistory : [],
                        articleHistory: [],
                        playlists: [],
                        reviewLog: Array.isArray(data.reviewLog) ? data.reviewLog : []
                    };
                    if (!result.books.find(b => b.id === result.activeBookId)) result.activeBookId = result.books[0]?.id || null;
                    return result;
                }
            } catch (e) { }
        }
        return defaultData();
    }

    function save() {
        if (!state.lastLessonByBook) state.lastLessonByBook = {};
        if (!Array.isArray(state.articleHistory)) state.articleHistory = [];
        if (!Array.isArray(state.playlists)) state.playlists = [];
        if (!Array.isArray(state.customFolders)) state.customFolders = [];
        if (!Array.isArray(state.reviewLog)) state.reviewLog = [];
        if (state.activeBookId && state.activeLessonId) {
            state.lastLessonByBook[state.activeBookId] = state.activeLessonId;
        }
        try {
            const serialized = JSON.stringify(state);
            localStorage.setItem(STORAGE_KEY, serialized);
            if (serialized.length > 3.8e6 && !save._warned) {
                save._warned = true;
                toast('⚠️ حافظه‌ی مرورگر داره پر میشه. از «پشتیبان کل برنامه» (تب JSON) یک نسخه بگیر.', 'warning');
            }
        } catch (e) {
            console.error(e);
            if (e.name === 'QuotaExceededError') {
                toast('⚠️ حافظه پر شده — بعضی فایل‌ها رو حذف کن', 'error');
            }
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // GETTERS
    // ═══════════════════════════════════════════════════════════════════
    function getBook(id) { return state.books.find(b => b.id === (id || state.activeBookId)); }
    function getLesson(id) {
        const b = getBook();
        if (!b) return null;
        return b.lessons.find(l => l.id === (id || state.activeLessonId));
    }
    function getLessonById(lessonId) {
        const b = getBook();
        if (!b) return null;
        return b.lessons.find(l => l.id === lessonId) || null;
    }
    function getWords() { const l = getLesson(); return l ? (l.words || []) : []; }
    function getStories() { const l = getLesson(); return l ? (l.stories || []) : []; }
    function getLetters() { const l = getLesson(); return l ? (l.letters || []) : []; }
    function getDialogues() { const l = getLesson(); return l ? (l.dialogues || []) : []; }
    function getGrammar() { const l = getLesson(); return l ? (l.grammar || []) : []; }
    function getChats() { const l = getLesson(); return l ? (l.chats || []) : []; }
    function getExercises() { const l = getLesson(); return l ? (l.exercises || []) : []; }
    function getLessonQuiz() { const l = getLesson(); return l ? (l.quiz || null) : null; }
    function getLessonVideos() { const l = getLesson(); return l ? (l.videos || []) : []; }
    function getLessonAudioCollections() { const l = getLesson(); return l ? (l.audioCollections || []) : []; }
    function getPlaylists() { return state.playlists || []; }
    function getPlaylist(id) { return getPlaylists().find(p => p.id === id); }
    function getCustomFolders() { if (!Array.isArray(state.customFolders)) state.customFolders = []; return state.customFolders; }
    function getCustomFolder(id) { return getCustomFolders().find(f => f.id === id); }

    // ═══════════════════════════════════════════════════════════════════
    // ❤️⭐🔥 — MARK MANAGEMENT
    // ═══════════════════════════════════════════════════════════════════
    function setWordMark(wordId, level) {
        const w = getWords().find(x => x.id === wordId);
        if (!w) return;
        w.heart = false;
        w.star = false;
        w.fire = false;
        if (level === 'heart') w.heart = true;
        else if (level === 'star') w.star = true;
        else if (level === 'fire') w.fire = true;
        save();
        if (typeof renderCards === 'function') renderCards();
        if (typeof renderWordTable === 'function') renderWordTable();
        if (typeof renderVerbsTab === 'function') {
            const verbsTab = document.getElementById('tab-verbs');
            if (verbsTab && !verbsTab.classList.contains('hidden')) renderVerbsTab();
        }
        const msg = level === 'heart' ? '❤️ به موردعلاقه‌ها اضافه شد' :
            level === 'star' ? '⭐ به مهم‌ها اضافه شد' :
                level === 'fire' ? '🔥 به خیلی مهم‌ها اضافه شد' :
                    'علامت برداشته شد';
        toast(msg, 'success');
    }

    function toggleHeart(wordId) {
        const w = getWords().find(x => x.id === wordId);
        if (!w) return;
        setWordMark(wordId, w.heart ? null : 'heart');
    }
    function toggleStar(wordId) {
        const w = getWords().find(x => x.id === wordId);
        if (!w) return;
        setWordMark(wordId, w.star ? null : 'star');
    }
    function toggleFire(wordId) {
        const w = getWords().find(x => x.id === wordId);
        if (!w) return;
        setWordMark(wordId, w.fire ? null : 'fire');
    }

    function toggleSentenceMark(sentenceObj, level) {
        if (!sentenceObj) return;
        const wasActive = sentenceObj[level];
        sentenceObj.heart = false;
        sentenceObj.star = false;
        sentenceObj.fire = false;
        if (!wasActive) sentenceObj[level] = true;
        save();
    }

    function toggleMediaMark(item, level) {
        if (!item) return;
        const wasActive = level ? item[level] : false;
        item.heart = false;
        item.star = false;
        item.fire = false;
        if (level && !wasActive) item[level] = true;
        save();
    }

    function findSentenceById(sentenceId) {
        if (!sentenceId) return null;
        const lesson = getLesson();
        if (!lesson) return null;
        for (const s of (lesson.stories || [])) {
            for (const sent of (s.sentences || [])) {
                if (sent.id === sentenceId) return { sentence: sent, source: 'story', story: s };
            }
        }
        for (const l of (lesson.letters || [])) {
            if (l.sentences) {
                for (const sent of l.sentences) {
                    if (sent.id === sentenceId) return { sentence: sent, source: 'letter', letter: l };
                }
            }
        }
        for (const d of (lesson.dialogues || [])) {
            for (const line of (d.lines || [])) {
                if (line.id === sentenceId) return { sentence: line, source: 'dialogue', dialogue: d };
            }
        }
        for (const c of (lesson.chats || [])) {
            for (const line of (c.lines || [])) {
                if (line.id === sentenceId) return { sentence: line, source: 'chat', chat: c };
            }
        }
        for (const g of (lesson.grammar || [])) {
            for (const ex of (g.examples || [])) {
                if (ex.id === sentenceId) return { sentence: ex, source: 'grammar', grammar: g };
            }
        }
        return null;
    }

    // ═══════════════════════════════════════════════════════════════════
    // SRS
    // ═══════════════════════════════════════════════════════════════════
    function ensureSrs(w) {
        if (!w.srs || typeof w.srs !== 'object') w.srs = {};
        const s = w.srs;
        if (typeof s.box !== 'number') s.box = 1;
        if (typeof s.nextReview !== 'number') s.nextReview = Date.now();
        if (typeof s.correctCount !== 'number') s.correctCount = 0;
        if (typeof s.wrongCount !== 'number') s.wrongCount = 0;
        if (typeof s.streak !== 'number') s.streak = 0;
        if (typeof s.easeFactor !== 'number') s.easeFactor = 2.5;
        if (typeof s.intervalDays !== 'number') s.intervalDays = ({ 1: 0, 2: 1, 3: 3, 4: 7, 5: 14 }[s.box] ?? 0);
        if (typeof s.repetitions !== 'number') s.repetitions = Math.max(0, s.box - 1);
        if (typeof s.lapses !== 'number') s.lapses = s.wrongCount;
        if (typeof s.lastReview !== 'number') s.lastReview = 0;
        return s;
    }

    // تنها مسیر ثبت ارزیابی لغت در کارت‌ها، مرور و آزمون‌ها.
    // سه انتخاب کاربر در همه‌جا یکسان‌اند: بلد نیستم، نصفه بلدم، بلدم.
    // easy و نام‌های قدیمی فقط برای سازگاری با داده‌ها/نسخه‌های قبلی پذیرفته می‌شوند.
    function reviewWord(w, rating) {
        if (!w) return false;
        const s = ensureSrs(w);
        const ratingAliases = {
            bad: 'again', again: 'again', incorrect: 'again',
            medium: 'hard', hard: 'hard', partial: 'hard',
            good: 'good', correct: 'good', easy: 'good'
        };
        const normalizedRating = ratingAliases[String(rating || '').toLowerCase()];
        if (!normalizedRating) return false;

        const now = Date.now();
        const previous = {
            box: s.box, nextReview: s.nextReview, correctCount: s.correctCount,
            wrongCount: s.wrongCount, streak: s.streak, easeFactor: s.easeFactor,
            intervalDays: s.intervalDays, repetitions: s.repetitions, lapses: s.lapses,
            lastReview: s.lastReview, lastRating: s.lastRating, status: w.status
        };
        s._undo = previous;

        if (normalizedRating === 'again') {
            s.repetitions = 0;
            s.streak = 0;
            s.lapses++;
            s.wrongCount++;
            s.easeFactor = Math.max(1.3, s.easeFactor - 0.20);
            s.intervalDays = 10 / (24 * 60); // گام یادگیری کوتاه: ۱۰ دقیقه
            s.nextReview = now + 10 * 60 * 1000;
            s.box = 1;
            // Again = بلد نیستم
            w.status = 'bad';
        } else {
            s.correctCount++;
            s.streak++;
            if (normalizedRating === 'hard') {
                s.easeFactor = Math.max(1.3, s.easeFactor - 0.15);
                s.intervalDays = Math.max(1, s.intervalDays > 0 ? s.intervalDays * 1.2 : 1);
            } else if (normalizedRating === 'good') {
                if (s.repetitions === 0) s.intervalDays = 1;
                else if (s.repetitions === 1) s.intervalDays = 3;
                else s.intervalDays = Math.max(1, s.intervalDays * s.easeFactor);
            }
            s.repetitions++;
            s.box = Math.min(5, Math.max(2, Math.floor(s.repetitions / 2) + 1));
            // Hard = نصفه بلدم؛ Good = بلدم. زمان‌بندی SRS پشت همین سه انتخاب انجام می‌شود.
            w.status = normalizedRating === 'hard' ? 'learning' : 'good';
            s.nextReview = now + Math.round(s.intervalDays * 86400000);
        }

        s.lastReview = now;
        s.lastRating = normalizedRating;
        if (!Array.isArray(state.reviewLog)) state.reviewLog = [];
        state.reviewLog.push({
            id: uid(), date: now, wordId: w.id, word: w.de,
            bookId: state.activeBookId, lessonId: state.activeLessonId,
            rating: normalizedRating, intervalDays: s.intervalDays
        });
        if (state.reviewLog.length > 5000) state.reviewLog.splice(0, state.reviewLog.length - 5000);
        save();
        return true;
    }

    function undoReviewWord(w) {
        const s = ensureSrs(w);
        const previous = s._undo;
        if (!previous) return;
        const lastLogIndex = Array.isArray(state.reviewLog)
            ? state.reviewLog.map(x => x.wordId).lastIndexOf(w.id) : -1;
        if (lastLogIndex >= 0) state.reviewLog.splice(lastLogIndex, 1);
        ['box', 'nextReview', 'correctCount', 'wrongCount', 'streak', 'easeFactor',
            'intervalDays', 'repetitions', 'lapses', 'lastReview', 'lastRating'].forEach(key => {
            if (previous[key] !== undefined) s[key] = previous[key];
            else delete s[key];
        });
        delete s._undo;
        w.status = previous.status || 'new';
        save();
    }

    function getDueWords(book) {
        book = book || getBook();
        if (!book) return [];
        const now = Date.now();
        const due = [];
        (book.lessons || []).forEach(l => {
            (l.words || []).forEach(w => {
                const s = ensureSrs(w);
                if (!s.nextReview || s.nextReview <= now) due.push({ word: w, lessonTitle: l.title, lessonId: l.id });
            });
        });
        return due;
    }

    // ═══════════════════════════════════════════════════════════════════
    // AUTOPLAY / DIRECTION
    // ═══════════════════════════════════════════════════════════════════
    function updateAutoPlayUI() {
        const t1 = document.getElementById('autoPlayToggle');
        const t2 = document.getElementById('autoPlayToggleSession');
        const l1 = document.getElementById('autoPlayLabel');
        const l2 = document.getElementById('autoPlayLabelSession');
        if (t1) t1.classList.toggle('on', autoPlayWord);
        if (t2) t2.classList.toggle('on', autoPlayWord);
        if (l1) l1.textContent = autoPlayWord ? '🔊 پخش خودکار: روشن' : '🔇 پخش خودکار: خاموش';
        if (l2) l2.textContent = autoPlayWord ? '🔊' : '🔇';
    }

    function toggleAutoPlay() {
        autoPlayWord = !autoPlayWord;
        try { localStorage.setItem(AUTOPLAY_KEY, String(autoPlayWord)); } catch (e) { }
        updateAutoPlayUI();
        toast(autoPlayWord ? '🔊 پخش خودکار روشن' : '🔇 پخش خودکار خاموش', autoPlayWord ? 'success' : 'warning');
    }

    function updateAutoPlayQuizUI() {
        const btn = document.getElementById('quizAutoPlayToggle');
        const lbl = document.getElementById('quizAutoPlayLabel');
        if (btn) btn.classList.toggle('on', autoPlayQuiz);
        if (lbl) lbl.textContent = autoPlayQuiz ? '🔊 پخش خودکار لغت: روشن' : '🔇 پخش خودکار لغت: خاموش';
    }

    function toggleAutoPlayQuiz() {
        autoPlayQuiz = !autoPlayQuiz;
        try { localStorage.setItem(AUTOPLAY_QUIZ_KEY, String(autoPlayQuiz)); } catch (e) { }
        updateAutoPlayQuizUI();
        const sessionBtn = document.getElementById('quizAutoPlayToggleSession');
        const sessionLbl = document.getElementById('quizAutoPlayLabelSession');
        if (sessionBtn) sessionBtn.classList.toggle('on', autoPlayQuiz);
        if (sessionLbl) sessionLbl.textContent = autoPlayQuiz ? '🔊 خودکار' : '🔇 خودکار';
        toast(autoPlayQuiz ? '🔊 پخش خودکار آزمون روشن' : '🔇 پخش خودکار آزمون خاموش', autoPlayQuiz ? 'success' : 'warning');
    }

    function updateDirectionLabel() {
        const lbl = document.getElementById('directionLabel');
        if (lbl) lbl.textContent = practiceDirection === 'de-fa' ? 'آلمانی → فارسی' : 'فارسی → آلمانی';
    }

    function togglePracticeDirection() {
        practiceDirection = practiceDirection === 'de-fa' ? 'fa-de' : 'de-fa';
        updateDirectionLabel();
        if (practice.active && typeof showCurrentPracticeCard === 'function') showCurrentPracticeCard();
        toast(practiceDirection === 'de-fa' ? '🔄 جهت: آلمانی → فارسی' : '🔄 جهت: فارسی → آلمانی', 'success');
    }

    // ═══════════════════════════════════════════════════════════════════
    // PLACEHOLDER — بخش‌های بعدی
    // ═══════════════════════════════════════════════════════════════════
    // ادامه در JS-2 (book/lesson/renderWordTable/renderCards)



    // file 1---------------------------------------------------------------------------------------------------------------------------------------

    // ═══════════════════════════════════════════════════════════════════
    // MAIN APP VIEWS
    // ═══════════════════════════════════════════════════════════════════
    function showBookLibrary() {
        document.getElementById('bookLibraryScreen').classList.remove('hidden');
        document.getElementById('mainApp').classList.add('hidden');
        document.body.classList.remove('locked');
        if (typeof stopVocabSeqPlayer === 'function') stopVocabSeqPlayer();
        if (typeof updateVocabPlayerVisibility === 'function') updateVocabPlayerVisibility();
        renderBookLibrary();
        closeFABPanel?.();
    }

    function showMainApp() {
        document.getElementById('bookLibraryScreen').classList.add('hidden');
        document.getElementById('mainApp').classList.remove('hidden');
        updateAppTitle();
        renderAll();
        updateReviewBanner();
        if (typeof updateVocabPlayerVisibility === 'function') requestAnimationFrame(updateVocabPlayerVisibility);
    }

    function updateAppTitle() {
        const book = getBook();
        const el = document.getElementById('appTitle');
        if (!el) return;
        if (book) el.textContent = '📖 ' + book.name + (book.level ? ' — ' + book.level : '');
        else el.textContent = '🎓 German Vocab Pro';
    }

    function updateReviewBanner() {
        const banner = document.getElementById('reviewBanner');
        if (!banner) return;
        const due = getDueWords();
        if (due.length === 0) { banner.classList.add('hidden'); return; }
        banner.classList.remove('hidden');
        banner.innerHTML = `
    <div class="review-banner-inner">
      <div class="review-banner-text">
        <span class="review-icon">📅</span>
        <span><strong>${due.length}</strong> کلمه برای مرور امروز آماده‌ست!</span>
      </div>
      <button class="btn btn-primary btn-sm" id="startDailyReviewBtn">🚀 شروع مرور</button>
    </div>
  `;
        document.getElementById('startDailyReviewBtn')?.addEventListener('click', startDailyReview);
    }

    function startDailyReview() {
        const due = getDueWords();
        if (!due.length) { toast('کلمه‌ای برای مرور نیست!', 'warning'); return; }
        practice.active = true;
        practice.queue = shuffle(due.map(d => d.word));
        practice.index = 0;
        practice.ratings = {};
        practice._isTransitioning = false;
        switchTab('practice');
        document.getElementById('practiceFolderView').classList.add('hidden');
        document.getElementById('practiceSession').classList.remove('hidden');
        showCurrentPracticeCard();
    }

    // ═══════════════════════════════════════════════════════════════════
    // BOOK LIBRARY
    // ═══════════════════════════════════════════════════════════════════
    function renderBookLibrary() {
        const grid = document.getElementById('bookCardsGrid');
        if (!grid) return;
        if (!state.books.length) {
            grid.innerHTML = `<div class="empty-library"><div class="empty-icon">📚</div><div>هنوز کتابی نداری</div></div>`;
            return;
        }
        grid.innerHTML = state.books.map(book => {
            const coverImage = safeImageSrc(book.coverImage);
            const level = book.level || 'A1.1';
            const totalLessons = (book.lessons || []).length;
            const totalWords = (book.lessons || []).reduce((s, l) => s + ((l.words || []).length), 0);
            const totalStories = (book.lessons || []).reduce((s, l) =>
                s + ((l.stories || []).length) + ((l.letters || []).length) + ((l.dialogues || []).length) + ((l.chats || []).length), 0);
            const totalGrammar = (book.lessons || []).reduce((s, l) => s + ((l.grammar || []).length), 0);
            const totalVideos = (book.lessons || []).reduce((s, l) => s + ((l.videos || []).length), 0);
            let mastered = 0;
            (book.lessons || []).forEach(l => {
                (l.words || []).forEach(w => { if (normalizeStatus(w) === 'good') mastered++; });
            });
            const pct = totalWords ? Math.round((mastered / totalWords) * 100) : 0;
            return `<div class="book-card-library" data-book-id="${esc(book.id)}">
      <button class="book-card-edit" data-lib-edit="${esc(book.id)}" title="ویرایش">✏️</button>
      <button class="book-card-download" data-lib-download="${esc(book.id)}" title="دانلود">⬇️</button>
      <button class="book-card-delete" data-lib-del="${esc(book.id)}" title="حذف">🗑</button>
      <div class="book-cover-wrap">
        ${coverImage
                    ? `<img src="${esc(coverImage)}" alt="${esc(book.name)}">`
                    : `<div class="book-cover-placeholder"><div class="book-icon">📖</div><div class="book-name">${esc(book.name)}</div></div>`}
        <span class="book-level-badge">${esc(level)}</span>
      </div>
      <div class="book-card-body">
        <h3 class="book-card-title">${esc(book.name)}</h3>
        <div class="book-card-stats">
          <span class="book-stat"><span class="stat-icon">📝</span> ${totalWords}</span>
          <span class="book-stat"><span class="stat-icon">📚</span> ${totalLessons}</span>
          ${totalStories ? `<span class="book-stat"><span class="stat-icon">📖</span> ${totalStories}</span>` : ''}
          ${totalVideos ? `<span class="book-stat"><span class="stat-icon">🎬</span> ${totalVideos}</span>` : ''}
          ${totalGrammar ? `<span class="book-stat"><span class="stat-icon">📘</span> ${totalGrammar}</span>` : ''}
        </div>
        <div class="book-card-progress">
          <div class="book-progress-label"><span>تسلط</span><span>${pct}٪</span></div>
          <div class="book-progress-bar"><div class="book-progress-fill" style="width:${pct}%"></div></div>
        </div>
      </div>
    </div>`;
        }).join('');

        grid.querySelectorAll('[data-book-id]').forEach(card => {
            card.addEventListener('click', e => {
                if (e.target.closest('[data-lib-del]') || e.target.closest('[data-lib-edit]') || e.target.closest('[data-lib-download]')) return;
                openBook(card.dataset.bookId);
            });
        });
        grid.querySelectorAll('[data-lib-edit]').forEach(btn => {
            btn.addEventListener('click', e => { e.stopPropagation(); openEditBookModal(btn.dataset.libEdit); });
        });
        grid.querySelectorAll('[data-lib-download]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const book = state.books.find(b => b.id === btn.dataset.libDownload);
                if (!book) return;
                exportData(book, `${book.name}-${book.level}.json`);
                toast(`⬇️ دانلود شد`, 'success');
            });
        });
        grid.querySelectorAll('[data-lib-del]').forEach(btn => {
            btn.addEventListener('click', async e => {
                e.stopPropagation();
                const book = state.books.find(b => b.id === btn.dataset.libDel);
                if (!book) return;
                const totalWords = (book.lessons || []).reduce((s, l) => s + ((l.words || []).length), 0);
                if (!(await appConfirm(`⚠️ حذف «${book.name}»؟\n\n${(book.lessons || []).length} درس و ${totalWords} کلمه حذف می‌شوند.`))) return;
                state.books = state.books.filter(b => b.id !== btn.dataset.libDel);
                if (state.activeBookId === btn.dataset.libDel) {
                    state.activeBookId = state.books[0]?.id || null;
                    state.activeLessonId = getBook()?.lessons[0]?.id || null;
                }
                save(); renderBookLibrary();
                toast('حذف شد', 'success');
            });
        });
    }

    function openBook(bookId) {
        const book = state.books.find(b => b.id === bookId);
        if (!book) return;
        if (practice.active) exitPractice();
        state.activeBookId = bookId;
        const savedLessonId = state.lastLessonByBook && state.lastLessonByBook[bookId];
        if (savedLessonId && book.lessons.find(l => l.id === savedLessonId)) state.activeLessonId = savedLessonId;
        else state.activeLessonId = book.lessons[0]?.id || null;
        save();
        showMainApp();
        renderAll();
        populateLessonTargets();
    }

    // ═══════════════════════════════════════════════════════════════════
    // BOOK PICKER
    // ═══════════════════════════════════════════════════════════════════
    function openBookPicker() {
        const modal = document.getElementById('modalBookPicker');
        if (!modal) return;
        renderBookPickerGrid();
        modal.classList.add('active');
        document.body.classList.add('locked');
    }
    function closeBookPicker() {
        document.getElementById('modalBookPicker')?.classList.remove('active');
        document.body.classList.remove('locked');
    }
    function renderBookPickerGrid() {
        const grid = document.getElementById('bookPickerGrid');
        if (!grid) return;
        if (!state.books.length) {
            grid.innerHTML = `<div class="empty-library" style="grid-column:1/-1;">هنوز کتابی نداری</div>`;
            return;
        }
        grid.innerHTML = state.books.map(book => {
            const coverImage = safeImageSrc(book.coverImage);
            const isActive = book.id === state.activeBookId;
            const totalWords = (book.lessons || []).reduce((s, l) => s + ((l.words || []).length), 0);
            const totalLessons = (book.lessons || []).length;
            return `<div class="book-card-library" data-picker-book-id="${esc(book.id)}" style="${isActive ? 'border-color:var(--accent);' : ''}">
      ${isActive ? `<div style="position:absolute;top:10px;left:10px;background:var(--accent);color:#000;padding:3px 8px;border-radius:10px;font-size:10px;font-weight:800;z-index:6;">✓ فعال</div>` : ''}
      <div class="book-cover-wrap">
        ${coverImage
                    ? `<img src="${esc(coverImage)}" alt="${esc(book.name)}">`
                    : `<div class="book-cover-placeholder"><div class="book-icon">📖</div><div class="book-name">${esc(book.name)}</div></div>`}
        <span class="book-level-badge">${esc(book.level || 'A1.1')}</span>
      </div>
      <div class="book-card-body">
        <h3 class="book-card-title">${esc(book.name)}</h3>
        <div class="book-card-stats">
          <span class="book-stat">📝 ${totalWords}</span>
          <span class="book-stat">📚 ${totalLessons}</span>
        </div>
      </div>
    </div>`;
        }).join('');
        grid.querySelectorAll('[data-picker-book-id]').forEach(card => {
            card.addEventListener('click', () => {
                closeBookPicker();
                openBook(card.dataset.pickerBookId);
                toast('📖 کتاب باز شد', 'success');
            });
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // GLOBAL SEARCH
    // ═══════════════════════════════════════════════════════════════════
    function openGlobalSearch() {
        const book = getBook();
        if (!book) { toast('اول یک کتاب انتخاب کن', 'warning'); return; }
        const modal = document.getElementById('modalGlobalSearch');
        document.getElementById('globalSearchBookName').textContent = book.name;
        document.getElementById('globalSearchInput').value = '';
        document.getElementById('globalSearchResults').innerHTML = `<div class="global-search-empty">شروع به تایپ کن...</div>`;
        modal.classList.add('active');
        document.body.classList.add('locked');
        setTimeout(() => document.getElementById('globalSearchInput').focus(), 100);
    }
    function closeGlobalSearch() {
        document.getElementById('modalGlobalSearch')?.classList.remove('active');
        document.body.classList.remove('locked');
    }
    function searchAllWords(query) {
        const results = document.getElementById('globalSearchResults');
        if (!results) return;
        const book = getBook();
        if (!book) return;
        const q = (query || '').trim();
        if (!q) { results.innerHTML = `<div class="global-search-empty">شروع به تایپ کن...</div>`; return; }
        const matches = [];
        (book.lessons || []).forEach(lesson => {
            (lesson.words || []).forEach(word => {
                if (wordMatchesSearch(word, q)) {
                    matches.push({ word, lesson });
                }
            });
        });
        if (!matches.length) {
            results.innerHTML = `<div class="global-search-empty">❌ هیچ کلمه‌ای پیدا نشد</div>`;
            return;
        }
        results.innerHTML = `
    <div class="global-search-stats">✅ ${matches.length} نتیجه در ${new Set(matches.map(m => m.lesson.id)).size} درس</div>
    ${matches.slice(0, 100).map(m => {
            const w = m.word;
            const wordFull = getFullGermanWord(w);
            return `<div class="global-search-item" data-go-word="${esc(w.id)}" data-go-lesson="${esc(m.lesson.id)}">
        <div class="gs-word">
          ${w.art && w.art !== '–' ? `<span class="gs-art ${articleClass(w.art)}">${esc(w.art)}</span>` : ''}
          <span>${esc(w.de)}</span>
          ${germanSpeakBtn(wordFull, { size: 'sm', title: 'پخش تلفظ آلمانی' })}
        </div>
        <div class="gs-meaning">${esc(w.fa)}</div>
        <div class="gs-location">📚 ${esc(m.lesson.title)}</div>
      </div>`;
        }).join('')}
  `;
        wireGermanSpeakButtons(results);
        results.querySelectorAll('[data-go-word]').forEach(item => {
            item.addEventListener('click', e => {
                if (e.target.closest('[data-de-speak]')) return;
                const wordId = item.dataset.goWord;
                const lessonId = item.dataset.goLesson;
                closeGlobalSearch();
                if (state.activeLessonId !== lessonId) {
                    if (practice.active) exitPractice();
                    state.activeLessonId = lessonId;
                    save();
                    renderAll();
                }
                setTimeout(() => openWordView(wordId), 200);
            });
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // POPULATE LESSON TARGETS
    // ═══════════════════════════════════════════════════════════════════
    function populateLessonTargets() {
        const selectors = ['wordTargetLesson', 'storyTargetLesson', 'jsonTargetLesson', 'fileTargetLesson'];
        const b = getBook();
        selectors.forEach(id => {
            const sel = document.getElementById(id);
            if (!sel) return;
            if (!b || !b.lessons.length) { sel.innerHTML = '<option value="">— درسی وجود ندارد —</option>'; return; }
            const currentValue = sel.value;
            sel.innerHTML = b.lessons.map(l => {
                const wordCount = (l.words || []).length;
                const storyCount = (l.stories || []).length + (l.letters || []).length + (l.dialogues || []).length + (l.chats || []).length;
                const info = id === 'storyTargetLesson' ? `${storyCount} محتوا` : `${wordCount} کلمه`;
                const sampleBadge = l.isSample ? ' 🔒' : '';
                return `<option value="${l.id}">${esc(l.title)}${sampleBadge} (${info})</option>`;
            }).join('');
            if (currentValue && b.lessons.find(l => l.id === currentValue)) sel.value = currentValue;
            else if (state.activeLessonId && b.lessons.find(l => l.id === state.activeLessonId)) sel.value = state.activeLessonId;
        });
        const fabSel = document.getElementById('fabLessonSelect');
        if (fabSel && b) {
            fabSel.innerHTML = b.lessons.map(l =>
                `<option value="${l.id}" ${l.id === state.activeLessonId ? 'selected' : ''}>${l.isSample ? '🔒 ' : ''}${esc(l.title)} (${(l.words || []).length})</option>`
            ).join('');
        }
        syncFABLessonSelects();
    }

    // ═══════════════════════════════════════════════════════════════════
    // LESSON SELECT
    // ═══════════════════════════════════════════════════════════════════
    function renderLessonSelect() {
        const b = getBook();
        const sel = document.getElementById('lessonSelect');
        if (!sel) return;
        if (!b || !b.lessons.length) { sel.innerHTML = '<option value="">— بدون درس —</option>'; return; }
        let lessons = b.lessons.slice();
        if (lessonsSortMode === 'alpha') {
            lessons.sort((a, c) => a.title.localeCompare(c.title, 'de'));
        } else if (lessonsSortMode === 'alphaDesc') {
            lessons.sort((a, c) => c.title.localeCompare(a.title, 'de'));
        }
        sel.innerHTML = lessons.map(l =>
            `<option value="${l.id}" ${l.id === state.activeLessonId ? 'selected' : ''}>${l.isSample ? '🔒 ' : ''}${esc(l.title)} (${(l.words || []).length})</option>`
        ).join('');
        updateAppTitle();
    }

    // ═══════════════════════════════════════════════════════════════════
    // STATS
    // ═══════════════════════════════════════════════════════════════════
    function renderStats() {
        const words = getWords();
        const now = Date.now();
        let counts = { new: 0, learning: 0, good: 0, bad: 0, due: 0 };
        words.forEach(w => {
            const st = normalizeStatus(w);
            if (counts[st] !== undefined) counts[st]++;
            else counts.new++;
            const s = ensureSrs(w);
            if (!s.nextReview || s.nextReview <= now) counts.due++;
        });
        const total = words.length;
        const pct = total ? Math.round((counts.good / total) * 100) : 0;
        const sg = document.getElementById('statsGrid');
        if (sg) sg.innerHTML = `
    <div class="stat-box total"><span class="num">${total}</span><span class="lbl">کل</span></div>
    <div class="stat-box new"><span class="num">${counts.new}</span><span class="lbl">جدید</span></div>
    <div class="stat-box learning"><span class="num">${counts.learning}</span><span class="lbl">در یادگیری</span></div>
    <div class="stat-box good"><span class="num">${counts.good}</span><span class="lbl">مسلط</span></div>
    <div class="stat-box bad"><span class="num">${counts.bad}</span><span class="lbl">بلد نیستم</span></div>
    <div class="stat-box due"><span class="num">${counts.due}</span><span class="lbl">مرور امروز</span></div>
  `;
        const lp = document.getElementById('lessonProgress');
        if (lp) lp.style.width = pct + '%';
        const pt = document.getElementById('progressText');
        if (pt) pt.textContent = `${pct}٪ تسلط (${counts.good} از ${total})`;
        renderSrsDashboard();
    }

    function renderSrsDashboard() {
        const host = document.getElementById('srsDashboard');
        if (!host) return;
        const book = getBook();
        const allWords = (book?.lessons || []).flatMap(lesson => lesson.words || []);
        const now = Date.now();
        const due = allWords.filter(word => ensureSrs(word).nextReview <= now).length;
        const learning = allWords.filter(word => normalizeStatus(word) === 'learning').length;
        const mature = allWords.filter(word => {
            const s = ensureSrs(word);
            return s.repetitions >= 3 && s.intervalDays >= 14;
        }).length;
        const log = (state.reviewLog || []).filter(item => !book || item.bookId === book.id);
        const todayKey = new Date().toLocaleDateString('en-CA');
        const reviewedToday = log.filter(item => new Date(item.date).toLocaleDateString('en-CA') === todayKey).length;
        const recent = log.filter(item => item.date >= now - 30 * 86400000);
        const successful = recent.filter(item => item.rating !== 'again').length;
        const retention = recent.length ? Math.round(successful / recent.length * 100) : 0;
        const daySet = new Set(log.map(item => new Date(item.date).toLocaleDateString('en-CA')));
        let streak = 0;
        for (let offset = 0; offset < 366; offset++) {
            const day = new Date();
            day.setDate(day.getDate() - offset);
            if (daySet.has(day.toLocaleDateString('en-CA'))) streak++;
            else if (offset > 0) break;
        }
        host.innerHTML = `
          <div class="srs-dashboard-head">
            <div><strong>📈 وضعیت مرور هوشمند</strong><small>آمار تمام درس‌های این کتاب</small></div>
            <span class="srs-retention">${retention}% موفقیت ۳۰ روز اخیر</span>
          </div>
          <div class="srs-dashboard-grid">
            <div class="srs-metric due"><strong>${due}</strong><span>موعد مرور</span></div>
            <div class="srs-metric"><strong>${reviewedToday}</strong><span>مرور امروز</span></div>
            <div class="srs-metric"><strong>${learning}</strong><span>در حال یادگیری</span></div>
            <div class="srs-metric mature"><strong>${mature}</strong><span>یادگیری پایدار</span></div>
            <div class="srs-metric streak"><strong>${streak}</strong><span>روز متوالی</span></div>
          </div>`;
    }

    // ═══════════════════════════════════════════════════════════════════
    // ARTICLE QUICK FILTERS
    // ═══════════════════════════════════════════════════════════════════
    function renderArticleQuickFilters() {
        const cont = document.getElementById('articleQuickFilters');
        if (!cont) return;
        const words = getWords();
        const artCounts = { der: 0, die: 0, das: 0, Verb: 0, Adj: 0, Adv: 0, none: 0 };
        words.forEach(w => {
            if (['der', 'die', 'das', 'Verb', 'Adj', 'Adv'].includes(w.art)) artCounts[w.art]++;
            else if (!w.art || w.art === '–') artCounts.none++;
        });
        cont.innerHTML = `
    <button class="article-quick-btn der" data-quick-art="der">der <span class="aqb-count">${artCounts.der}</span></button>
    <button class="article-quick-btn die" data-quick-art="die">die <span class="aqb-count">${artCounts.die}</span></button>
    <button class="article-quick-btn das" data-quick-art="das">das <span class="aqb-count">${artCounts.das}</span></button>
    <button class="article-quick-btn verb" data-quick-art="Verb">Verb <span class="aqb-count">${artCounts.Verb}</span></button>
    <button class="article-quick-btn adj" data-quick-art="Adj">Adj <span class="aqb-count">${artCounts.Adj}</span></button>
  `;
        cont.querySelectorAll('[data-quick-art]').forEach(btn => {
            btn.addEventListener('click', () => {
                document.getElementById('filterArticle').value = btn.dataset.quickArt;
                renderWordTable();
            });
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // WORD TABLE — جدول تمیز (بدون آیکون، فقط رنگ پس‌زمینه)
    // ═══════════════════════════════════════════════════════════════════
    let activeWordFolderFilter = 'all';
    let wordSelectMode = false;
    const selectedWordIds = new Set();
    let wordSelectLessonId = '';
    let lastFilteredListWords = [];
    let lastFilteredCardWords = [];
    const WF_STRIP_LIMIT = 24;
    const CF_CHUNK_SIZE = 60;

    function syncWordSelectLesson() {
        const curId = getLesson()?.id || '';
        if (curId !== wordSelectLessonId) {
            wordSelectLessonId = curId;
            selectedWordIds.clear();
        }
    }

    function buildWordFolderIndex() {
        const byRef = new Map();
        const byDe = new Map();
        const folders = getCustomFolders();
        for (let i = 0; i < folders.length; i++) {
            const f = folders[i];
            const fid = f.id;
            const items = f.items;
            if (!Array.isArray(items)) continue;
            for (let j = 0; j < items.length; j++) {
                const it = items[j];
                if (!it || it.type !== 'word') continue;
                if (it.refId) {
                    let s = byRef.get(it.refId);
                    if (!s) { s = new Set(); byRef.set(it.refId, s); }
                    s.add(fid);
                }
                const norm = normItemText(it.de);
                if (norm) {
                    let s = byDe.get(norm);
                    if (!s) { s = new Set(); byDe.set(norm, s); }
                    s.add(fid);
                }
            }
        }
        return { byRef, byDe };
    }

    function getWordFolderIdsFast(w, idx) {
        if (!w || !idx) return null;
        const refSet = w.id ? idx.byRef.get(w.id) : null;
        const deSet = idx.byDe.get(normItemText(getFullGermanWord(w)));
        if (!refSet && !deSet) return null;
        if (refSet && !deSet) return refSet;
        if (!refSet && deSet) return deSet;
        const merged = new Set(refSet);
        deSet.forEach(id => merged.add(id));
        return merged;
    }

    function getFolderMetaMap() {
        const map = new Map();
        const folders = getCustomFolders();
        for (let i = 0; i < folders.length; i++) {
            const f = folders[i];
            map.set(f.id, {
                id: f.id,
                name: f.name || 'پوشه',
                color: safeCoverColor(f.color)
            });
        }
        return map;
    }

    function buildBookmarkInfoFromFolders(matched, preferredFolderId) {
        if (!matched || !matched.length) {
            return { count: 0, color: '', styleAttr: '', title: 'ذخیره' };
        }
        let primary = matched[0];
        if (preferredFolderId && preferredFolderId !== 'all' && preferredFolderId !== 'any' && preferredFolderId !== 'none') {
            const hit = matched.find(m => m.id === preferredFolderId);
            if (hit) primary = hit;
        }
        const color = safeCoverColor(primary.color);
        const names = matched.slice(0, 4).map(m => m.name).filter(Boolean);
        const more = matched.length > 4 ? ` (+${matched.length - 4})` : '';
        return {
            count: matched.length,
            color,
            styleAttr: ` style="--bm-color:${esc(color)};"`,
            title: names.length ? `ذخیره در: ${names.join('، ')}${more}` : 'ذخیره'
        };
    }

    function getBookmarkInfoFromIds(fids, metaMap, preferredFolderId) {
        if (!fids || !fids.size || !metaMap) {
            return { count: 0, color: '', styleAttr: '', title: 'ذخیره' };
        }
        const matched = [];
        fids.forEach(fid => {
            const m = metaMap.get(fid);
            if (m) matched.push(m);
        });
        return buildBookmarkInfoFromFolders(matched, preferredFolderId);
    }

    function getBookmarkInfoForItem(item, preferredFolderId) {
        const folders = getFoldersContainingItem(item);
        if (!folders.length) {
            return { count: 0, color: '', styleAttr: '', title: 'ذخیره' };
        }
        const matched = folders.map(f => ({ id: f.id, name: f.name || 'پوشه', color: safeCoverColor(f.color) }));
        return buildBookmarkInfoFromFolders(matched, preferredFolderId);
    }

    function applyBookmarkColorStyle(btn, info) {
        if (!btn) return;
        if (info && info.count > 0 && info.color) {
            btn.style.setProperty('--bm-color', info.color);
            btn.title = info.title || 'ذخیره';
        } else {
            btn.style.removeProperty('--bm-color');
            btn.title = 'ذخیره';
        }
    }

    function wordMatchesFolderFilterFast(w, folderFilter, idx) {
        if (!folderFilter || folderFilter === 'all') return true;
        const fids = getWordFolderIdsFast(w, idx);
        const count = fids ? fids.size : 0;
        if (folderFilter === 'any') return count > 0;
        if (folderFilter === 'none') return count === 0;
        return !!(fids && fids.has(folderFilter));
    }

    function computeLessonWordCountsByFolder(allWords, idx) {
        const countByFolder = new Map();
        let anyCount = 0;
        let noneCount = 0;
        for (let i = 0; i < allWords.length; i++) {
            const fids = getWordFolderIdsFast(allWords[i], idx);
            if (fids && fids.size > 0) {
                anyCount++;
                fids.forEach(fid => countByFolder.set(fid, (countByFolder.get(fid) || 0) + 1));
            } else {
                noneCount++;
            }
        }
        return { countByFolder, anyCount, noneCount };
    }

    function sortCustomFolders(folders, mode, countByFolder) {
        const arr = folders.slice();
        const getTotal = f => Array.isArray(f.items) ? f.items.length : 0;
        const getLessonCnt = f => countByFolder ? (countByFolder.get(f.id) || 0) : 0;
        if (mode === 'alpha') {
            arr.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'fa'));
        } else if (mode === 'lesson') {
            arr.sort((a, b) => getLessonCnt(b) - getLessonCnt(a) || getTotal(b) - getTotal(a) || (b.createdAt || 0) - (a.createdAt || 0));
        } else if (mode === 'total') {
            arr.sort((a, b) => getTotal(b) - getTotal(a) || (b.createdAt || 0) - (a.createdAt || 0));
        } else if (mode === 'least') {
            arr.sort((a, b) => getTotal(a) - getTotal(b) || (b.createdAt || 0) - (a.createdAt || 0));
        } else if (mode === 'newest') {
            arr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        } else if (mode === 'oldest') {
            arr.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        } else {
            // 'pinned': pinned first, then lesson-populated or newest
            arr.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
        }
        return arr;
    }

    function togglePinCustomFolder(folderId) {
        const f = getCustomFolder(folderId);
        if (!f) return;
        f.pinned = !f.pinned;
        save();
        populateWordFolderFilters();
        renderFoldersTab();
        if (document.getElementById('modalFolderManager')?.classList.contains('active')) renderFolderManagerModal();
        toast(f.pinned ? `📌 «${f.name}» پین شد` : `پین «${f.name}» برداشته شد`, 'success');
    }

    function getUnsortedSavedItems() {
        if (!Array.isArray(state.unsortedSavedItems)) state.unsortedSavedItems = [];
        return state.unsortedSavedItems;
    }

    function countUniqueItemsInFolders(targetIdsSet) {
        const remaining = getCustomFolders().filter(f => !targetIdsSet.has(f.id));
        const inRemaining = [];
        remaining.forEach(f => {
            if (Array.isArray(f.items)) f.items.forEach(it => inRemaining.push(it));
        });
        const uniqueInTarget = [];
        let sharedCount = 0;
        let totalRaw = 0;
        getCustomFolders().forEach(f => {
            if (!targetIdsSet.has(f.id)) return;
            const items = Array.isArray(f.items) ? f.items : [];
            items.forEach(it => {
                totalRaw++;
                const alreadyInTarget = uniqueInTarget.some(u => itemsMatch(u, it));
                if (!alreadyInTarget) {
                    uniqueInTarget.push(it);
                    if (inRemaining.some(r => itemsMatch(r, it))) sharedCount++;
                }
            });
        });
        return { totalRaw, uniqueItems: uniqueInTarget, sharedCount };
    }

    function askFolderDeleteMode(title, message, note) {
        return new Promise(resolve => {
            const modal = document.getElementById('modalFolderDeleteChoice');
            if (!modal) {
                resolve('cancel');
                return;
            }
            const tEl = document.getElementById('fdcTitle');
            const mEl = document.getElementById('fdcMessage');
            const nEl = document.getElementById('fdcNote');
            const keepBtn = document.getElementById('fdcKeepItemsBtn');
            const wipeBtn = document.getElementById('fdcDeleteAllBtn');
            const cancelBtn = document.getElementById('fdcCancelBtn');
            const closeBtn = document.getElementById('fdcCloseBtn');

            if (tEl) tEl.textContent = title;
            if (mEl) mEl.textContent = message;
            if (nEl) {
                nEl.textContent = note || '';
                nEl.classList.toggle('hidden', !note);
            }

            const finish = mode => {
                modal.classList.remove('active');
                syncBodyScrollLock();
                keepBtn?.removeEventListener('click', onKeep);
                wipeBtn?.removeEventListener('click', onWipe);
                cancelBtn?.removeEventListener('click', onCancel);
                closeBtn?.removeEventListener('click', onCancel);
                modal.removeEventListener('click', onBackdrop);
                document.removeEventListener('keydown', onKey, true);
                resolve(mode);
            };
            const onKeep = () => finish('keep');
            const onWipe = () => finish('wipe');
            const onCancel = () => finish('cancel');
            const onBackdrop = e => { if (e.target === modal) finish('cancel'); };
            const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); finish('cancel'); } };

            keepBtn?.addEventListener('click', onKeep);
            wipeBtn?.addEventListener('click', onWipe);
            cancelBtn?.addEventListener('click', onCancel);
            closeBtn?.addEventListener('click', onCancel);
            modal.addEventListener('click', onBackdrop);
            document.addEventListener('keydown', onKey, true);
            modal.classList.add('active');
            document.body.classList.add('locked');
        });
    }

    function preserveOrphanItemsToUnsorted(uniqueItems, dropIdsSet) {
        const remaining = getCustomFolders().filter(f => !dropIdsSet.has(f.id));
        const unsorted = getUnsortedSavedItems();
        let moved = 0;
        uniqueItems.forEach(it => {
            const existsInOther = remaining.some(f => Array.isArray(f.items) && f.items.some(x => itemsMatch(x, it)));
            if (existsInOther) return;
            if (unsorted.some(u => itemsMatch(u, it))) return;
            unsorted.unshift(Object.assign({}, it, { id: it.id || ('fi-' + uid()), keptAt: Date.now() }));
            moved++;
        });
        return moved;
    }

    async function deleteCustomFolderWithConfirm(folderId) {
        const f = getCustomFolder(folderId);
        if (!f) return false;
        const drop = new Set([f.id]);
        const { uniqueItems, sharedCount } = countUniqueItemsInFolders(drop);

        let mode = 'wipe';
        if (!uniqueItems.length) {
            const ok = await appConfirm(`حذف پوشه خالی «${f.name}»؟`, 'حذف پوشه');
            if (!ok) return false;
        } else {
            const note = sharedCount
                ? `نکته: ${sharedCount} مورد از این پوشه در پوشه‌های دیگر هم ذخیره شده‌اند و آنجا محفوظ می‌مانند.`
                : '';
            mode = await askFolderDeleteMode(
                `🗑 حذف پوشه «${f.name}»`,
                `این پوشه دارای ${uniqueItems.length} مورد ذخیره‌شده است. می‌خواهید فقط خود پوشه حذف شود یا پوشه به همراه همه مواردش؟`,
                note
            );
            if (mode === 'cancel') return false;
        }

        let moved = 0;
        if (mode === 'keep') {
            moved = preserveOrphanItemsToUnsorted(uniqueItems, drop);
        }
        state.customFolders = getCustomFolders().filter(x => !drop.has(x.id));
        if (activeWordFolderFilter === f.id) activeWordFolderFilter = 'all';
        if (cfSelectedFolderId === f.id) cfSelectedFolderId = null;
        cfBulkSelectedIds.delete(f.id);
        fmBulkSelectedIds.delete(f.id);
        save();
        renderWordTable();
        renderCards();
        renderFoldersTab();
        if (document.getElementById('modalFolderManager')?.classList.contains('active')) renderFolderManagerModal();
        if (mode === 'keep') {
            toast(moved ? `📦 پوشه حذف شد و ${moved} مورد در «بدون پوشه» حفظ شدند` : '📦 پوشه حذف شد؛ همه موارد در پوشه‌های دیگر محفوظ بودند', 'success');
        } else {
            toast('🗑 پوشه حذف شد', 'success');
        }
        return true;
    }

    async function deleteMultipleCustomFoldersWithConfirm(idsSet) {
        const ids = [...idsSet];
        if (!ids.length) return false;
        const drop = new Set(ids);
        const { uniqueItems, sharedCount } = countUniqueItemsInFolders(drop);

        let mode = 'wipe';
        if (!uniqueItems.length) {
            const ok = await appConfirm(`حذف ${ids.length} پوشه خالی انتخاب‌شده؟`, `حذف ${ids.length} پوشه`);
            if (!ok) return false;
        } else {
            const note = sharedCount
                ? `نکته: ${sharedCount} مورد در پوشه‌های دیگر هم ذخیره شده‌اند و آنجا محفوظ می‌مانند.`
                : '';
            mode = await askFolderDeleteMode(
                `🗑 حذف ${ids.length} پوشه`,
                `این پوشه‌ها در مجموع ${uniqueItems.length} مورد ذخیره‌شده یکتا دارند. می‌خواهید فقط پوشه‌ها حذف شوند یا همراه با همه موارد داخلشان؟`,
                note
            );
            if (mode === 'cancel') return false;
        }

        let moved = 0;
        if (mode === 'keep') {
            moved = preserveOrphanItemsToUnsorted(uniqueItems, drop);
        }
        state.customFolders = getCustomFolders().filter(x => !drop.has(x.id));
        if (drop.has(activeWordFolderFilter)) activeWordFolderFilter = 'all';
        if (drop.has(cfSelectedFolderId)) cfSelectedFolderId = null;
        idsSet.clear();
        cfBulkSelectedIds.clear();
        fmBulkSelectedIds.clear();
        save();
        renderWordTable();
        renderCards();
        renderFoldersTab();
        if (document.getElementById('modalFolderManager')?.classList.contains('active')) renderFolderManagerModal();
        if (mode === 'keep') {
            toast(moved ? `📦 ${ids.length} پوشه حذف شد و ${moved} مورد در «بدون پوشه» حفظ شدند` : `📦 ${ids.length} پوشه حذف شد`, 'success');
        } else {
            toast(`🗑 ${ids.length} پوشه حذف شد`, 'success');
        }
        return true;
    }

    function setWordFolderFilter(val) {
        const next = val || 'all';
        activeWordFolderFilter = (activeWordFolderFilter === next && next !== 'all') ? 'all' : next;
        renderWordTable();
        renderCards();
    }

    function openFolderFromFilter(folderId) {
        cfSelectedFolderId = folderId;
        cfDetailTypeFilter = 'all';
        const tabBtn = document.querySelector('.tab[data-tab="folders"]');
        if (tabBtn) tabBtn.click();
        else switchTab('folders');
        renderFoldersTab();
    }

    function toggleWordSelectMode(forceVal) {
        syncWordSelectLesson();
        wordSelectMode = typeof forceVal === 'boolean' ? forceVal : !wordSelectMode;
        if (!wordSelectMode) selectedWordIds.clear();
        renderWordTable();
        renderCards();
        updateWordBulkBar();
    }

    function getActiveVisibleFilteredWords() {
        const tab = getActiveTabName();
        return tab === 'cards' ? lastFilteredCardWords : lastFilteredListWords;
    }

    function updateWordBulkBar() {
        const bar = document.getElementById('wordBulkBar');
        if (!bar) return;
        const tab = getActiveTabName();
        const show = wordSelectMode && (tab === 'list' || tab === 'cards');
        bar.classList.toggle('hidden', !show);
        document.body.classList.toggle('wb-visible', show);
        if (!show) return;

        const visible = getActiveVisibleFilteredWords();
        const count = selectedWordIds.size;
        const activeFolder = (activeWordFolderFilter !== 'all' && activeWordFolderFilter !== 'any' && activeWordFolderFilter !== 'none')
            ? getCustomFolder(activeWordFolderFilter)
            : null;
        const allVisibleSelected = visible.length > 0 && visible.every(w => selectedWordIds.has(w.id));

        bar.innerHTML = `
          <div class="wb-left">
            <span class="wb-count">${count}</span>
            <span class="wb-label">${count ? 'لغت انتخاب شد' : 'لغات را تیک بزنید'}</span>
            <button type="button" class="wb-mini-btn" data-wb-select-all>${allVisibleSelected ? 'لغو انتخاب' : `همه (${visible.length})`}</button>
            ${count ? `<button type="button" class="wb-mini-btn" data-wb-clear>پاک کردن</button>` : ''}
          </div>
          <div class="wb-right">
            <button type="button" class="wb-action-btn primary" data-wb-assign ${count ? '' : 'disabled'}>📁 افزودن به پوشه</button>
            ${activeFolder && count ? `<button type="button" class="wb-action-btn danger" data-wb-remove-cur>🗑 حذف از «${esc(activeFolder.name)}»</button>` : ''}
            <button type="button" class="wb-close-btn" data-wb-exit aria-label="بستن حالت انتخاب">✕</button>
          </div>
        `;

        bar.querySelector('[data-wb-select-all]')?.addEventListener('click', () => {
            if (allVisibleSelected) {
                visible.forEach(w => selectedWordIds.delete(w.id));
            } else {
                visible.forEach(w => selectedWordIds.add(w.id));
            }
            renderWordTable();
            renderCards();
        });
        bar.querySelector('[data-wb-clear]')?.addEventListener('click', () => {
            selectedWordIds.clear();
            renderWordTable();
            renderCards();
        });
        bar.querySelector('[data-wb-assign]')?.addEventListener('click', () => {
            if (!selectedWordIds.size) return;
            openBulkAssignModal([...selectedWordIds]);
        });
        bar.querySelector('[data-wb-remove-cur]')?.addEventListener('click', async () => {
            if (!activeFolder || !selectedWordIds.size) return;
            const ids = new Set(selectedWordIds);
            const selectedWords = getWords().filter(w => ids.has(w.id));
            const ok = await appConfirm(`حذف ${selectedWords.length} لغت انتخاب‌شده از پوشه «${activeFolder.name}»؟`, 'حذف از پوشه');
            if (!ok) return;
            const before = Array.isArray(activeFolder.items) ? activeFolder.items.length : 0;
            const targetItems = selectedWords.map(w => ({ type: 'word', refId: w.id, de: getFullGermanWord(w) }));
            activeFolder.items = (activeFolder.items || []).filter(it => !targetItems.some(ti => itemsMatch(it, ti)));
            const removed = before - activeFolder.items.length;
            save();
            selectedWordIds.clear();
            renderWordTable();
            renderCards();
            renderFoldersTab();
            toast(`🗑 ${removed} لغت از «${activeFolder.name}» حذف شد`, 'success');
        });
        bar.querySelector('[data-wb-exit]')?.addEventListener('click', () => toggleWordSelectMode(false));
    }

    function renderFolderEmptyState(container, emptyText) {
        if (!container) return false;
        if (activeWordFolderFilter === 'all') return false;
        const f = (activeWordFolderFilter !== 'any' && activeWordFolderFilter !== 'none')
            ? getCustomFolder(activeWordFolderFilter)
            : null;
        const label = f
            ? `<span class="cf-color-dot inline" style="--cf-color:${esc(safeCoverColor(f.color))};"></span> «${esc(f.name)}»`
            : (activeWordFolderFilter === 'any' ? 'پوشه‌های ذخیره‌شده' : 'لغات بدون پوشه');
        const totalInFolder = f && Array.isArray(f.items) ? f.items.length : 0;
        container.innerHTML = `<div class="wf-empty-state">
          <div class="wf-empty-dot-wrap">${f ? `<span class="cf-color-dot lg" style="--cf-color:${esc(safeCoverColor(f.color))};"></span>` : `<span class="cf-color-dot lg" style="--cf-color:#64748b;"></span>`}</div>
          <div class="wf-empty-title">لغتی در ${label} برای این درس پیدا نشد</div>
          <div class="wf-empty-sub">${f && totalInFolder > 0 ? `این پوشه در مجموع ${totalInFolder} مورد (از جمله درس‌های دیگر یا جملات) دارد.` : esc(emptyText || 'می‌توانید با آیکون ذخیره یا «انتخاب چندتایی»، لغات را به این پوشه اضافه کنید.')}</div>
          <div class="wf-empty-actions">
            <button type="button" class="btn btn-sm btn-primary" data-wf-reset>نمایش همه لغات درس</button>
            ${f ? `<button type="button" class="btn btn-sm" data-wf-open-folder="${esc(f.id)}">باز کردن پوشه ↗</button>` : ''}
            ${f ? `<button type="button" class="btn btn-sm" data-wf-del-folder="${esc(f.id)}" style="color:var(--danger);">🗑 حذف پوشه</button>` : ''}
          </div>
        </div>`;
        container.querySelector('[data-wf-reset]')?.addEventListener('click', () => {
            activeWordFolderFilter = 'all';
            renderWordTable();
            renderCards();
        });
        container.querySelector('[data-wf-open-folder]')?.addEventListener('click', () => {
            openFolderFromFilter(f.id);
        });
        container.querySelector('[data-wf-del-folder]')?.addEventListener('click', () => {
            deleteCustomFolderWithConfirm(f.id);
        });
        return true;
    }

    function populateWordFolderFilters(precomputedIdx, precomputedCounts) {
        const folders = getCustomFolders();
        const validIds = new Set(['all', 'any', 'none', ...folders.map(f => f.id)]);
        if (!validIds.has(activeWordFolderFilter)) activeWordFolderFilter = 'all';

        const idx = precomputedIdx || buildWordFolderIndex();
        const allWords = getWords();
        const { countByFolder, anyCount, noneCount } = precomputedCounts || computeLessonWordCountsByFolder(allWords, idx);

        const activeFolder = (activeWordFolderFilter !== 'all' && activeWordFolderFilter !== 'any' && activeWordFolderFilter !== 'none')
            ? getCustomFolder(activeWordFolderFilter)
            : null;

        // Prioritize: active folder first, then pinned, then folders with words in this lesson, then newest
        const ordered = folders.slice().sort((a, b) => {
            const aAct = activeFolder && a.id === activeFolder.id ? 1 : 0;
            const bAct = activeFolder && b.id === activeFolder.id ? 1 : 0;
            if (aAct !== bAct) return bAct - aAct;
            const aPin = a.pinned ? 1 : 0;
            const bPin = b.pinned ? 1 : 0;
            if (aPin !== bPin) return bPin - aPin;
            const aHas = (countByFolder.get(a.id) || 0) > 0 ? 1 : 0;
            const bHas = (countByFolder.get(b.id) || 0) > 0 ? 1 : 0;
            if (aHas !== bHas) return bHas - aHas;
            return (b.createdAt || 0) - (a.createdAt || 0);
        });
        const shownFolders = ordered.slice(0, WF_STRIP_LIMIT);
        const hiddenCount = Math.max(0, ordered.length - shownFolders.length);

        ['listFolderStrip', 'cardFolderStrip'].forEach(stripId => {
            const wrap = document.getElementById(stripId);
            if (!wrap) return;

            if (!folders.length) {
                wrap.innerHTML = `<div class="wf-empty-strip-row">
                  <button type="button" class="wf-create-empty-btn" data-wf-new-folder>
                    <span class="wf-create-plus">＋</span>
                    <span>ساخت پوشه برای دسته‌بندی و فیلتر لغات</span>
                  </button>
                  <button type="button" class="wf-head-btn wf-select-toggle${wordSelectMode ? ' is-active' : ''}" data-wf-toggle-select>${wordSelectMode ? '✓ پایان انتخاب' : '☑️ انتخاب چندتایی'}</button>
                </div>`;
                wrap.querySelector('[data-wf-new-folder]')?.addEventListener('click', () => openCustomFolderModal());
                wrap.querySelector('[data-wf-toggle-select]')?.addEventListener('click', () => toggleWordSelectMode());
                return;
            }

            const folderCardsHtml = shownFolders.map(f => {
                const col = safeCoverColor(f.color);
                const cnt = countByFolder.get(f.id) || 0;
                const isActive = activeWordFolderFilter === f.id;
                return `<button type="button" class="wf-card${isActive ? ' active' : ''}${cnt === 0 ? ' is-zero' : ''}" data-wf-select="${esc(f.id)}" style="--wf-color:${esc(col)};" aria-pressed="${isActive}">
                  <span class="wf-color-bar"></span>
                  <span class="wf-text">
                    <span class="wf-name">${f.pinned ? '<span class="wf-pin-mark">📌</span>' : ''}${esc(f.name)}</span>
                    <span class="wf-meta">${cnt} در درس · ${Array.isArray(f.items) ? f.items.length : 0} کل</span>
                  </span>
                </button>`;
            }).join('');

            const moreCardHtml = hiddenCount > 0
                ? `<button type="button" class="wf-card wf-card-more" data-wf-open-manager style="--wf-color:#6366f1;">
                    <span class="wf-text">
                      <span class="wf-name">＋${hiddenCount} پوشه دیگر</span>
                      <span class="wf-meta">جستجو و مدیریت</span>
                    </span>
                  </button>`
                : '';

            const activeBarHtml = activeWordFolderFilter !== 'all' ? (() => {
                const barColor = activeFolder ? safeCoverColor(activeFolder.color) : (activeWordFolderFilter === 'any' ? '#6366f1' : '#64748b');
                const barTitle = activeFolder ? activeFolder.name : (activeWordFolderFilter === 'any' ? 'ذخیره‌شده در پوشه‌ها' : 'بدون پوشه');
                const barCount = activeFolder ? (countByFolder.get(activeFolder.id) || 0) : (activeWordFolderFilter === 'any' ? anyCount : noneCount);
                const barTotal = activeFolder && Array.isArray(activeFolder.items) ? activeFolder.items.length : null;
                return `<div class="wf-active-bar" style="--wf-color:${esc(barColor)};">
                  <div class="wf-active-info">
                    <span class="wf-active-dot"></span>
                    <span class="wf-active-label">در حال نمایش: <strong>${esc(barTitle)}</strong></span>
                    <span class="wf-active-count">${barCount} در درس${barTotal !== null ? ` · ${barTotal} کل` : ''}</span>
                  </div>
                  <div class="wf-active-actions">
                    ${activeFolder ? `<button type="button" class="wf-active-link" data-wf-pin="${esc(activeFolder.id)}" title="${activeFolder.pinned ? 'برداشتن پین' : 'پین کردن'}">${activeFolder.pinned ? '📌 پین‌شده' : 'پین'}</button>` : ''}
                    ${activeFolder ? `<button type="button" class="wf-active-link" data-wf-edit="${esc(activeFolder.id)}" title="ویرایش">✏️ ویرایش</button>` : ''}
                    ${activeFolder ? `<button type="button" class="wf-active-link" data-wf-open="${esc(activeFolder.id)}">باز کردن ↗</button>` : ''}
                    ${activeFolder ? `<button type="button" class="wf-active-clear" data-wf-del="${esc(activeFolder.id)}" title="حذف پوشه">🗑 حذف</button>` : ''}
                    <button type="button" class="wf-active-clear" data-wf-clear>✕ همه لغات</button>
                  </div>
                </div>`;
            })() : '';

            wrap.innerHTML = `
              <div class="wf-strip-head">
                <span class="wf-strip-title">پوشه‌ها <span class="wf-total-num">${folders.length}</span></span>
                <div class="wf-strip-head-actions">
                  <button type="button" class="wf-head-btn wf-select-toggle${wordSelectMode ? ' is-active' : ''}" data-wf-toggle-select>${wordSelectMode ? `✓ پایان انتخاب${selectedWordIds.size ? ` (${selectedWordIds.size})` : ''}` : '☑️ انتخاب چندتایی'}</button>
                  <button type="button" class="wf-head-btn" data-wf-open-manager>🔍 همه / مدیریت</button>
                  ${activeWordFolderFilter !== 'all' ? `<button type="button" class="wf-head-btn is-clear" data-wf-clear>✕ لغو فیلتر</button>` : ''}
                  <button type="button" class="wf-head-btn" data-wf-new-folder>＋ جدید</button>
                </div>
              </div>
              <div class="wf-strip-scroll" role="tablist" aria-label="فیلتر بر اساس پوشه">
                ${folderCardsHtml}
                ${moreCardHtml}
                <button type="button" class="wf-card wf-card-meta${activeWordFolderFilter === 'any' ? ' active' : ''}" data-wf-select="any" style="--wf-color:#6366f1;" aria-pressed="${activeWordFolderFilter === 'any'}">
                  <span class="wf-color-bar"></span>
                  <span class="wf-text">
                    <span class="wf-name">ذخیره‌شده</span>
                    <span class="wf-meta">${anyCount} لغت</span>
                  </span>
                </button>
                <button type="button" class="wf-card wf-card-meta${activeWordFolderFilter === 'none' ? ' active' : ''}" data-wf-select="none" style="--wf-color:#64748b;" aria-pressed="${activeWordFolderFilter === 'none'}">
                  <span class="wf-color-bar"></span>
                  <span class="wf-text">
                    <span class="wf-name">بدون پوشه</span>
                    <span class="wf-meta">${noneCount} لغت</span>
                  </span>
                </button>
              </div>
              ${activeBarHtml}
            `;

            wrap.querySelectorAll('[data-wf-select]').forEach(btn => {
                btn.addEventListener('click', () => setWordFolderFilter(btn.dataset.wfSelect));
            });
            wrap.querySelectorAll('[data-wf-clear]').forEach(btn => {
                btn.addEventListener('click', () => {
                    activeWordFolderFilter = 'all';
                    renderWordTable();
                    renderCards();
                });
            });
            wrap.querySelectorAll('[data-wf-open]').forEach(btn => {
                btn.addEventListener('click', () => openFolderFromFilter(btn.dataset.wfOpen));
            });
            wrap.querySelectorAll('[data-wf-pin]').forEach(btn => {
                btn.addEventListener('click', () => togglePinCustomFolder(btn.dataset.wfPin));
            });
            wrap.querySelectorAll('[data-wf-edit]').forEach(btn => {
                btn.addEventListener('click', () => openCustomFolderModal(btn.dataset.wfEdit));
            });
            wrap.querySelectorAll('[data-wf-del]').forEach(btn => {
                btn.addEventListener('click', () => deleteCustomFolderWithConfirm(btn.dataset.wfDel));
            });
            wrap.querySelectorAll('[data-wf-new-folder]').forEach(btn => {
                btn.addEventListener('click', () => openCustomFolderModal());
            });
            wrap.querySelectorAll('[data-wf-open-manager]').forEach(btn => {
                btn.addEventListener('click', () => openFolderManagerModal());
            });
            wrap.querySelectorAll('[data-wf-toggle-select]').forEach(btn => {
                btn.addEventListener('click', () => toggleWordSelectMode());
            });
        });
    }

    function renderWordTable() {
        syncWordSelectLesson();
        const allWords = getWords();
        const idx = buildWordFolderIndex();
        const folderMetaMap = getFolderMetaMap();
        const counts = computeLessonWordCountsByFolder(allWords, idx);
        populateWordFolderFilters(idx, counts);

        const search = (document.getElementById('searchBox')?.value || '').trim();
        const filter = document.getElementById('filterStatus')?.value || 'all';
        const artFilter = document.getElementById('filterArticle')?.value || 'all';
        const specialFilter = document.getElementById('filterSpecial')?.value || 'all';
        const folderFilter = activeWordFolderFilter;

        const heartCount = allWords.filter(w => w.heart).length;
        const starCount = allWords.filter(w => w.star).length;
        const fireCount = allWords.filter(w => w.fire).length;

        const elAll = document.getElementById('qfAllCount');
        const elHeart = document.getElementById('qfHeartCount');
        const elStar = document.getElementById('qfStarCount');
        const elFire = document.getElementById('qfFireCount');
        if (elAll) elAll.textContent = allWords.length;
        if (elHeart) elHeart.textContent = heartCount;
        if (elStar) elStar.textContent = starCount;
        if (elFire) elFire.textContent = fireCount;

        document.querySelectorAll('.quick-filter-btn[data-qf]').forEach(b => {
            b.classList.toggle('active', b.dataset.qf === specialFilter);
        });

        let words = allWords.slice();
        if (search) words = words.filter(w => wordMatchesSearch(w, search));
        if (filter !== 'all') words = words.filter(w => normalizeStatus(w) === filter);
        if (artFilter !== 'all') {
            if (artFilter === 'noun') words = words.filter(w => ['der', 'die', 'das'].includes(w.art));
            else if (artFilter === 'non-noun') words = words.filter(w => !['der', 'die', 'das'].includes(w.art));
            else if (artFilter === 'none') words = words.filter(w => !w.art || w.art === '–');
            else words = words.filter(w => w.art === artFilter);
        }
        if (specialFilter === 'heart') words = words.filter(w => w.heart);
        else if (specialFilter === 'star') words = words.filter(w => w.star);
        else if (specialFilter === 'fire') words = words.filter(w => w.fire);
        if (folderFilter !== 'all') words = words.filter(w => wordMatchesFolderFilterFast(w, folderFilter, idx));

        lastFilteredListWords = words.slice();
        const cont = document.getElementById('wordTableContainer');
        if (!cont) return;
        vspState.listWords = words.slice();
        if (!words.length) {
            if (!renderFolderEmptyState(cont)) {
                cont.innerHTML = `<div class="empty">${allWords.length ? 'نتیجه‌ای پیدا نشد' : 'هنوز کلمه‌ای نداری.'}</div>`;
            }
            updateVocabPlayerVisibility();
            updateWordBulkBar();
            return;
        }

        const allVisSelected = wordSelectMode && words.length > 0 && words.every(w => selectedWordIds.has(w.id));
        const rows = words.map(w => {
            const wordFull = getFullGermanWord(w);
            const wordSpeak = `<button class="speak-btn" data-word-speak="${esc(wordFull)}" title="تلفظ">🔊</button>`;
            const isSel = wordSelectMode && selectedWordIds.has(w.id);
            let rowClass = '';
            if (w.fire) rowClass = 'word-row-fire';
            else if (w.star) rowClass = 'word-row-star';
            else if (w.heart) rowClass = 'word-row-heart';
            if (isSel) rowClass += ' is-selected';

            let marksHtml = '';
            if (w.heart) marksHtml += '<span class="row-mark row-mark-heart">❤️</span>';
            if (w.star) marksHtml += '<span class="row-mark row-mark-star">⭐</span>';
            if (w.fire) marksHtml += '<span class="row-mark row-mark-fire">🔥</span>';
            const fids = getWordFolderIdsFast(w, idx);
            const bmInfo = getBookmarkInfoFromIds(fids, folderMetaMap, folderFilter);
            const fCount = bmInfo.count;
            const folderBtn = `<button type="button" class="row-folder-btn ${fCount > 0 ? 'has-folders' : ''}" data-row-folder="${esc(w.id)}" title="${esc(bmInfo.title)}"${bmInfo.styleAttr}>${bookmarkIconSvg(fCount > 0, 14)}${fCount > 0 ? `<span class="bm-count">${fCount}</span>` : ''}</button>`;
            const checkCell = wordSelectMode
                ? `<td class="sel-cell"><input type="checkbox" class="wb-check" data-row-check="${esc(w.id)}" ${isSel ? 'checked' : ''} aria-label="انتخاب ${esc(w.de)}"></td>`
                : '';

            return `<tr data-id="${w.id}" class="${rowClass}">
      ${checkCell}
      <td class="de">${esc(w.de)}</td>
      <td class="sound-cell">${wordSpeak}</td>
      <td class="art ${articleClass(w.art)}">${esc(w.art || '–')}</td>
      <td class="plural-cell">${esc(w.plural || '–')}</td>
      <td class="fa" title="${esc(w.fa || '')}">
        <span class="fa-text">${esc(getShortMeaning(w.fa))}</span>
        ${marksHtml ? `<span class="row-marks">${marksHtml}</span>` : ''}
        ${folderBtn}
      </td>
    </tr>`;
        }).join('');

        cont.innerHTML = `<div class="table-wrap"><table class="${wordSelectMode ? 'is-select-mode' : ''}">
    <thead><tr>
      ${wordSelectMode ? `<th class="sel-col"><input type="checkbox" class="wb-check" id="listSelectAllCheck" ${allVisSelected ? 'checked' : ''} aria-label="انتخاب همه"></th>` : ''}
      <th>Deutsch</th>
      <th class="sound-col">🔊</th>
      <th>Artikel</th>
      <th class="plural-col">Plural</th>
      <th>معنی</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;

        cont.querySelector('#listSelectAllCheck')?.addEventListener('change', e => {
            if (e.target.checked) words.forEach(w => selectedWordIds.add(w.id));
            else words.forEach(w => selectedWordIds.delete(w.id));
            renderWordTable();
            renderCards();
        });
        cont.querySelectorAll('[data-row-check]').forEach(cb => {
            cb.addEventListener('click', e => {
                e.stopPropagation();
                const id = cb.dataset.rowCheck;
                if (cb.checked) selectedWordIds.add(id);
                else selectedWordIds.delete(id);
                cb.closest('tr')?.classList.toggle('is-selected', cb.checked);
                const headCb = cont.querySelector('#listSelectAllCheck');
                if (headCb) headCb.checked = words.length > 0 && words.every(w => selectedWordIds.has(w.id));
                updateWordBulkBar();
                populateWordFolderFilters(idx, counts);
            });
        });

        cont.querySelectorAll('[data-word-speak]').forEach(btn => {
            btn.addEventListener('click', e => { e.stopPropagation(); speakTTS(btn.dataset.wordSpeak); });
        });
        cont.querySelectorAll('[data-row-folder]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const w = getWords().find(x => x.id === btn.dataset.rowFolder);
                if (w) openSaveSheetForWord(w, () => { renderWordTable(); renderCards(); });
            });
        });

        cont.querySelectorAll('tbody tr').forEach(tr => {
            let lastClick = 0;
            let clickTimer = null;
            tr.addEventListener('click', e => {
                if (e.target.closest('button') || e.target.closest('input')) return;
                if (wordSelectMode) {
                    const id = tr.dataset.id;
                    const nowSel = !selectedWordIds.has(id);
                    if (nowSel) selectedWordIds.add(id);
                    else selectedWordIds.delete(id);
                    tr.classList.toggle('is-selected', nowSel);
                    const cb = tr.querySelector('[data-row-check]');
                    if (cb) cb.checked = nowSel;
                    const headCb = cont.querySelector('#listSelectAllCheck');
                    if (headCb) headCb.checked = words.length > 0 && words.every(w => selectedWordIds.has(w.id));
                    updateWordBulkBar();
                    populateWordFolderFilters(idx, counts);
                    return;
                }
                const now = Date.now();
                if (now - lastClick < 350) {
                    if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; }
                    e.stopPropagation();
                    const wordId = tr.dataset.id;
                    const w = getWords().find(x => x.id === wordId);
                    if (w) setWordMark(wordId, w.heart ? null : 'heart');
                } else {
                    lastClick = now;
                    clickTimer = setTimeout(() => {
                        openWordView(tr.dataset.id);
                        clickTimer = null;
                    }, 350);
                }
            });
        });
        syncVocabPlayerQueueAfterRender('list');
        updateWordBulkBar();
    }

    // ═══════════════════════════════════════════════════════════════════
    // CARDS — کارت‌ها (آتش نرم + دکمه‌های بزرگ + دابل کلیک)
    // ═══════════════════════════════════════════════════════════════════
    function renderCards() {
        const container = document.getElementById('cardsContainer');
        if (!container) return;
        syncWordSelectLesson();
        const allWords = getWords();
        const idx = buildWordFolderIndex();
        const folderMetaMap = getFolderMetaMap();
        const counts = computeLessonWordCountsByFolder(allWords, idx);
        populateWordFolderFilters(idx, counts);

        const search = (document.getElementById('cardSearch')?.value || '').trim();
        const filter = document.getElementById('cardFilter')?.value || 'all';
        const artFilter = (document.getElementById('cardArticleFilter')?.value) || 'all';
        const specialFilter = (document.getElementById('cardSpecialFilter')?.value) || 'all';
        const folderFilter = activeWordFolderFilter;
        let words = allWords.slice();
        if (search) words = words.filter(w => wordMatchesSearch(w, search));
        if (filter === 'has-example') words = words.filter(w => w.ex);
        else if (filter === 'no-example') words = words.filter(w => !w.ex);
        else if (filter !== 'all') words = words.filter(w => normalizeStatus(w) === filter);
        if (artFilter !== 'all') {
            if (artFilter === 'noun') words = words.filter(w => ['der', 'die', 'das'].includes(w.art));
            else if (artFilter === 'non-noun') words = words.filter(w => !['der', 'die', 'das'].includes(w.art));
            else words = words.filter(w => w.art === artFilter);
        }
        if (specialFilter === 'heart') words = words.filter(w => w.heart);
        else if (specialFilter === 'star') words = words.filter(w => w.star);
        else if (specialFilter === 'fire') words = words.filter(w => w.fire);
        if (folderFilter !== 'all') words = words.filter(w => wordMatchesFolderFilterFast(w, folderFilter, idx));
        if (cardSortMode === 'alpha') words.sort((a, b) => a.de.localeCompare(b.de, 'de'));
        else if (cardSortMode === 'random') words = shuffle(words);
        else if (cardSortMode === 'status') {
            const order = { bad: 0, new: 1, learning: 2, good: 3 };
            words.sort((a, b) => (order[normalizeStatus(a)] || 0) - (order[normalizeStatus(b)] || 0));
        }
        lastFilteredCardWords = words.slice();
        vspState.cardWords = words.slice();
        if (!words.length) {
            if (!renderFolderEmptyState(container)) {
                container.innerHTML = `<div class="empty">${allWords.length ? 'نتیجه‌ای پیدا نشد' : 'هنوز کلمه‌ای نداری'}</div>`;
            }
            updateVocabPlayerVisibility();
            updateWordBulkBar();
            return;
        }

        const lessonNow = getLesson();
        const cardsHtml = words.map(w => {
            const st = normalizeStatus(w);
            const art = w.art && w.art !== '–' ? w.art : '';
            const artClass = articleClass(w.art);
            const wt = getWordType(w);
            const wordFull = getFullGermanWord(w);
            const isSel = wordSelectMode && selectedWordIds.has(w.id);
            const allExamples = buildExamplesForCard(w);
            const displayExamples = allExamples.slice(0, 2);
            const totalExamples = allExamples.length;
            const examplesHtml = displayExamples.map(ex => {
                const sourceBadge = ex.source === 'auto'
                    ? `<span class="ex-source-badge auto">🤖 خودکار</span>`
                    : ex.source === 'context'
                        ? `<span class="ex-source-badge context">🎯 بافت</span>`
                        : '';
                return `<div class="word-card-example">
        ${sourceBadge}
        ${renderSentenceWithAudio(ex.de, ex.fa, ex.audio, {
            className: 'card-example',
            itemType: 'example',
            sourceLabel: 'مثال لغت: ' + wordFull,
            lessonId: lessonNow?.id || '',
            lessonTitle: lessonNow?.title || ''
        })}
      </div>`;
            }).join('');
            const moreExamplesBadge = totalExamples > 2
                ? `<button type="button" class="word-card-more-examples" data-card-more="${w.id}">مشاهده همه مثال‌ها (+${totalExamples - 2} دیگر) و جزئیات</button>`
                : '';

            let artBg = 'rgba(148,163,184,0.18)';
            let artColor = 'var(--muted)';
            if (art === 'der') { artBg = 'rgba(96,165,250,0.22)'; artColor = '#60a5fa'; }
            else if (art === 'die') { artBg = 'rgba(248,113,113,0.22)'; artColor = '#f87171'; }
            else if (art === 'das') { artBg = 'rgba(52,211,153,0.22)'; artColor = '#34d399'; }
            else if (art === 'Verb') { artBg = 'rgba(192,132,252,0.22)'; artColor = '#c084fc'; }
            else if (art === 'Adj' || art === 'Adv') { artBg = 'rgba(251,191,36,0.22)'; artColor = '#fbbf24'; }

            const hasForms = w.forms && Object.keys(w.forms).some(k => w.forms[k] && String(w.forms[k]).trim());
            const hasAnyExtra = hasForms || totalExamples > 2 || (w.note && w.note.trim()) || (w.notes || []).length > 0 || (w.commonMistakes || []).length > 0 || (w.contextExamples || []).length > 0 || (w.collocations || []).length > 0 || (w.synonyms || []).length > 0 || (w.related || []).length > 0;

            const fireParticles = w.fire ? `
        <div class="fire-particles fire-particles-soft">
          <div class="particle"></div>
          <div class="particle"></div>
          <div class="particle"></div>
        </div>` : '';

            const fireFlamesBottom = w.fire ? `
        <div class="fire-flames fire-flames-soft">
          <div class="flame"></div>
          <div class="flame"></div>
          <div class="flame"></div>
        </div>` : '';

            const markClass = w.fire ? 'card-fire-soft' : (w.star ? 'card-star-soft' : (w.heart ? 'card-heart-soft' : ''));
            const fids = getWordFolderIdsFast(w, idx);
            const bmInfo = getBookmarkInfoFromIds(fids, folderMetaMap, folderFilter);
            const fc = bmInfo.count;
            const checkBtn = wordSelectMode
                ? `<label class="wc-sel-wrap" onclick="event.stopPropagation()"><input type="checkbox" class="wb-check" data-card-check="${esc(w.id)}" ${isSel ? 'checked' : ''} aria-label="انتخاب ${esc(w.de)}"></label>`
                : '';

            return `<div class="word-card status-${st} ${markClass}${wordSelectMode ? ' is-select-mode' : ''}${isSel ? ' is-selected' : ''}" data-card-id="${w.id}">
      ${fireParticles}
      <div class="word-card-header">
        <div class="word-card-title">
          ${checkBtn}
          ${art ? `<span class="word-card-art ${artClass}" style="font-size:15px;font-weight:900;padding:4px 10px;background:${artBg};color:${artColor};border-radius:8px;display:inline-block;margin-right:4px;line-height:1.3;">${esc(art)}</span>` : ''}
          <span class="word-card-de">${esc(w.de)}</span>
          ${germanSpeakBtn(wordFull, { size: 'sm', title: 'پخش تلفظ آلمانی' })}
        </div>
        <div class="word-card-actions">
          <button class="word-mark-btn-lg ${w.heart ? 'active-heart' : ''}" data-mark-heart="${w.id}" title="موردعلاقه">${w.heart ? '❤️' : '🤍'}</button>
          <button class="word-mark-btn-lg ${w.star ? 'active-star' : ''}" data-mark-star="${w.id}" title="مهم">${w.star ? '⭐' : '☆'}</button>
          <button class="word-mark-btn-lg ${w.fire ? 'active-fire' : ''}" data-mark-fire="${w.id}" title="خیلی مهم">🔥</button>
          <button type="button" class="word-mark-btn-lg word-folder-btn ${fc > 0 ? 'has-folders' : ''}" data-card-folder="${w.id}" title="${esc(bmInfo.title)}"${bmInfo.styleAttr}>${bookmarkIconSvg(fc > 0, 16)}${fc > 0 ? `<span class="sentence-save-badge">${fc}</span>` : ''}</button>
          ${hasAnyExtra ? `<button class="word-more-btn" data-card-more="${w.id}" title="مشاهده همه مثال‌ها و جزئیات">⋮</button>` : ''}
        </div>
      </div>
      ${w.ipa ? `<div class="word-card-ipa" dir="ltr">/${esc(w.ipa)}/</div>` : ''}
      ${w.plural && w.plural !== '–' ? `<div class="word-card-plural-line"><span>📚 جمع:</span> <span class="pl-value">${esc(w.plural)}</span>${germanSpeakBtn(w.plural, { size: 'sm', title: 'پخش جمع' })}</div>` : ''}
      <div class="word-card-fa">${esc(w.fa)}</div>
      <div class="word-card-examples-list">
        ${examplesHtml}
        ${moreExamplesBadge}
      </div>
      <div class="word-card-footer">
        <div class="status-actions">
          <button class="status-btn bad ${st === 'bad' ? 'active' : ''}" data-card-rate="bad" data-card-id="${w.id}">❌ بلد نیستم</button>
          <button class="status-btn medium ${st === 'learning' ? 'active' : ''}" data-card-rate="medium" data-card-id="${w.id}">⚠️ نصفه بلدم</button>
          <button class="status-btn good ${st === 'good' ? 'active' : ''}" data-card-rate="good" data-card-id="${w.id}">✔️ بلدم</button>
        </div>
        <span class="word-type-badge ${wt.type}">${wt.icon} ${wt.label}</span>
      </div>
      ${fireFlamesBottom}
    </div>`;
        }).join('');
        container.innerHTML = `<div class="cards-grid">${cardsHtml}</div>`;

        container.querySelectorAll('[data-card-check]').forEach(cb => {
            cb.addEventListener('change', () => {
                const id = cb.dataset.cardCheck;
                if (cb.checked) selectedWordIds.add(id);
                else selectedWordIds.delete(id);
                cb.closest('.word-card')?.classList.toggle('is-selected', cb.checked);
                updateWordBulkBar();
                populateWordFolderFilters(idx, counts);
            });
        });

        container.querySelectorAll('.word-card').forEach(card => {
            let lastClick = 0;
            let clickTimer = null;
            card.addEventListener('click', e => {
                if (e.target.closest('button') || e.target.closest('input') || e.target.closest('label.wc-sel-wrap')) return;
                if (wordSelectMode) {
                    const id = card.dataset.cardId;
                    const nowSel = !selectedWordIds.has(id);
                    if (nowSel) selectedWordIds.add(id);
                    else selectedWordIds.delete(id);
                    card.classList.toggle('is-selected', nowSel);
                    const cb = card.querySelector('[data-card-check]');
                    if (cb) cb.checked = nowSel;
                    updateWordBulkBar();
                    populateWordFolderFilters(idx, counts);
                    return;
                }
                if (e.target.closest('.clickable-word')) return;
                const now = Date.now();
                if (now - lastClick < 350) {
                    if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; }
                    e.stopPropagation();
                    const w = getWords().find(x => x.id === card.dataset.cardId);
                    if (w) setWordMark(w.id, w.heart ? null : 'heart');
                } else {
                    lastClick = now;
                    clickTimer = setTimeout(() => {
                        openWordView(card.dataset.cardId);
                        clickTimer = null;
                    }, 350);
                }
            });
        });

        container.querySelectorAll('[data-card-more]').forEach(btn => {
            btn.addEventListener('click', e => { e.stopPropagation(); openWordView(btn.dataset.cardMore); });
        });
        container.querySelectorAll('[data-card-rate]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const w = getWords().find(x => x.id === btn.dataset.cardId);
                if (!w) return;
                if (!reviewWord(w, btn.dataset.cardRate)) return;
                renderCards(); renderStats(); renderFolders();
                toast('ثبت شد', 'success');
            });
        });
        container.querySelectorAll('[data-mark-heart]').forEach(btn => {
            btn.addEventListener('click', e => { e.stopPropagation(); toggleHeart(btn.dataset.markHeart); });
        });
        container.querySelectorAll('[data-mark-star]').forEach(btn => {
            btn.addEventListener('click', e => { e.stopPropagation(); toggleStar(btn.dataset.markStar); });
        });
        container.querySelectorAll('[data-mark-fire]').forEach(btn => {
            btn.addEventListener('click', e => { e.stopPropagation(); toggleFire(btn.dataset.markFire); });
        });
        container.querySelectorAll('[data-card-folder]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const w = getWords().find(x => x.id === btn.dataset.cardFolder);
                if (!w) return;
                openSaveSheetForWord(w, () => { renderCards(); renderWordTable(); });
            });
        });
        wireClickableWords(container);
        syncVocabPlayerQueueAfterRender('cards');
        wireSentenceAudio(container);
        wireGermanSpeakButtons(container);
        updateWordBulkBar();
    }

    // ═══════════════════════════════════════════════════════════════════
    // FOLDERS
    // ═══════════════════════════════════════════════════════════════════
    function renderFolders() {
        const words = getWords();
        const now = Date.now();
        let c = { new: 0, learning: 0, good: 0, bad: 0, due: 0, heart: 0, star: 0, fire: 0 };
        words.forEach(w => {
            const st = normalizeStatus(w);
            if (c[st] !== undefined) c[st]++;
            const s = ensureSrs(w);
            if (!s.nextReview || s.nextReview <= now) c.due++;
            if (w.heart) c.heart++;
            if (w.star) c.star++;
            if (w.fire) c.fire++;
        });
        const fg = document.getElementById('folderGrid');
        if (!fg) return;
        fg.innerHTML = `
    <div class="folder-card new" data-folder="new"><div class="icon">⚪</div><h4>جدید</h4><div class="count">${c.new}</div></div>
    <div class="folder-card medium" data-folder="learning"><div class="icon">🟡</div><h4>در یادگیری</h4><div class="count">${c.learning}</div></div>
    <div class="folder-card good" data-folder="good"><div class="icon">🟢</div><h4>مسلط</h4><div class="count">${c.good}</div></div>
    <div class="folder-card bad" data-folder="bad"><div class="icon">❌</div><h4>بلد نیستم</h4><div class="count">${c.bad}</div></div>
    <div class="folder-card due" data-folder="due"><div class="icon">📅</div><h4>مرور امروز</h4><div class="count">${c.due}</div></div>
    <div class="folder-card" data-folder="all" style="border-color:var(--primary);"><div class="icon">📦</div><h4>همه</h4><div class="count">${words.length}</div></div>
    <div class="folder-card" data-folder="heart" style="border-color:var(--heart-color);"><div class="icon">❤️</div><h4>موردعلاقه‌ها</h4><div class="count">${c.heart}</div></div>
    <div class="folder-card" data-folder="star" style="border-color:var(--warning);"><div class="icon">⭐</div><h4>مهم‌ها</h4><div class="count">${c.star}</div></div>
    <div class="folder-card" data-folder="fire" style="border-color:var(--fire-color);"><div class="icon">🔥</div><h4>خیلی مهم</h4><div class="count">${c.fire}</div></div>
  `;
        fg.querySelectorAll('[data-folder]').forEach(card => {
            card.addEventListener('click', () => startPractice(card.dataset.folder));
        });
        renderArticlePracticeGrid();
    }

    // ═══════════════════════════════════════════════════════════════════
    // ARTICLE PRACTICE GRID
    // ═══════════════════════════════════════════════════════════════════
    function getArticleStats() {
        const words = getWords();
        const nouns = words.filter(w => ['der', 'die', 'das'].includes(w.art));
        const stats = {
            der: { total: 0, bad: 0, learning: 0, good: 0, new: 0, badWords: [] },
            die: { total: 0, bad: 0, learning: 0, good: 0, new: 0, badWords: [] },
            das: { total: 0, bad: 0, learning: 0, good: 0, new: 0, badWords: [] }
        };
        nouns.forEach(w => {
            const st = normalizeStatus(w);
            const b = stats[w.art];
            if (!b) return;
            b.total++;
            if (st === 'bad') { b.bad++; b.badWords.push(w); }
            else if (st === 'learning') b.learning++;
            else if (st === 'good') b.good++;
            else b.new++;
        });
        return stats;
    }

    function renderArticlePracticeGrid() {
        const grid = document.getElementById('articlePracticeGrid');
        if (!grid) return;
        const stats = getArticleStats();
        const totalNouns = stats.der.total + stats.die.total + stats.das.total;
        if (totalNouns < 2) {
            grid.innerHTML = `<div class="empty">حداقل ۲ اسم با آرتیکل لازمه</div>`;
            return;
        }
        function pctFor(s) {
            if (s.total === 0) return 0;
            return Math.round((s.good / s.total) * 100);
        }
        function buildRow(art, s, color) {
            const pct = pctFor(s);
            return `
      <div class="article-simple-row" style="border-right-color:${color}">
        <div class="article-simple-header">
          <span class="article-simple-name" style="color:${color}">${art}</span>
          <span class="article-simple-pct">${pct}٪</span>
          <span class="article-simple-bad">❌ ${s.bad}</span>
        </div>
        <div class="article-simple-bar">
          <div class="article-simple-fill" style="width:${pct}%;background:${color}"></div>
        </div>
        <button class="btn btn-primary btn-sm article-simple-btn" data-practice-art="${art}">
          🎯 تمرین ${art} (${s.total})
        </button>
      </div>
    `;
        }
        const allBad = stats.der.bad + stats.die.bad + stats.das.bad;
        grid.innerHTML = `
    ${buildRow('der', stats.der, '#60a5fa')}
    ${buildRow('die', stats.die, '#f87171')}
    ${buildRow('das', stats.das, '#34d399')}
    <div style="grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
      ${allBad > 0 ? `<button class="btn btn-warning btn-sm" id="practiceAllBadArticleBtn" style="flex:1;">🔥 همه ضعیف‌ها (${allBad})</button>` : ''}
      <button class="btn btn-primary btn-sm" id="practiceAllArticleBtn" style="flex:1;">🔀 همه با هم (${totalNouns})</button>
    </div>
  `;
        grid.querySelectorAll('[data-practice-art]').forEach(btn => {
            btn.addEventListener('click', () => {
                const art = btn.dataset.practiceArt;
                const words = getWords().filter(w => w.art === art);
                if (words.length < 2) { toast('حداقل ۲ کلمه لازمه', 'warning'); return; }
                startArticleQuizForWords(words, `آرتیکل ${art}`);
            });
        });
        document.getElementById('practiceAllBadArticleBtn')?.addEventListener('click', () => {
            const words = getWords().filter(w =>
                ['der', 'die', 'das'].includes(w.art) && normalizeStatus(w) === 'bad'
            );
            if (words.length < 2) { toast('حداقل ۲ کلمه ضعیف لازمه', 'warning'); return; }
            startArticleQuizForWords(words, 'همه ضعیف‌ها');
        });
        document.getElementById('practiceAllArticleBtn')?.addEventListener('click', () => {
            const words = getWords().filter(w => ['der', 'die', 'das'].includes(w.art));
            if (words.length < 2) { toast('حداقل ۲ کلمه لازمه', 'warning'); return; }
            startArticleQuizForWords(words, 'همه با هم');
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // PLACEHOLDER — بخش‌های بعدی
    // ═══════════════════════════════════════════════════════════════════
    // ادامه در JS-3 (practice, quiz, grammar, verbs)


    // file 2----------------------------------------------------------------------------------------------------------------------------------------------------------------------

    // ═══════════════════════════════════════════════════════════════════
    // ARTICLE QUIZ
    // ═══════════════════════════════════════════════════════════════════
    function startArticleQuizForWords(words, label) {
        quizState.mode = 'article';
        quizState.questions = shuffle(words).slice(0, 20).map(w => ({
            type: 'article', word: w, correct: w.art, options: ['der', 'die', 'das']
        }));
        quizState.index = 0;
        quizState.correct = 0;
        quizState.wrong = 0;
        quizState.wrongWords = [];
        quizState.answered = false;
        quizState.startedAt = Date.now();
        switchTab('quiz');
        document.getElementById('quizHome').classList.add('hidden');
        document.getElementById('quizSession').classList.remove('hidden');
        document.getElementById('quizReport').classList.add('hidden');
        document.getElementById('quizSession').classList.add('quiz-question-fullscreen');
        renderQuizQuestionNew();
        toast(`🎯 ${label} — ${quizState.questions.length} کلمه`, 'success');
    }

    // ═══════════════════════════════════════════════════════════════════
    // FOLDER MENU
    // ═══════════════════════════════════════════════════════════════════
    function buildFolderMenu() {
        const words = getWords();
        const now = Date.now();
        let c = { new: 0, learning: 0, good: 0, bad: 0, due: 0, heart: 0, star: 0, fire: 0 };
        words.forEach(w => {
            const st = normalizeStatus(w);
            if (c[st] !== undefined) c[st]++;
            const s = ensureSrs(w);
            if (!s.nextReview || s.nextReview <= now) c.due++;
            if (w.heart) c.heart++;
            if (w.star) c.star++;
            if (w.fire) c.fire++;
        });
        const list = document.getElementById('practiceFolderMenuList');
        if (!list) return;
        const items = [
            { key: 'new', icon: '⚪', label: 'جدید', count: c.new },
            { key: 'learning', icon: '🟡', label: 'در یادگیری', count: c.learning },
            { key: 'good', icon: '🟢', label: 'مسلط', count: c.good },
            { key: 'bad', icon: '❌', label: 'بلد نیستم', count: c.bad },
            { key: 'due', icon: '📅', label: 'مرور امروز', count: c.due },
            { key: 'heart', icon: '❤️', label: 'موردعلاقه‌ها', count: c.heart },
            { key: 'star', icon: '⭐', label: 'مهم‌ها', count: c.star },
            { key: 'fire', icon: '🔥', label: 'خیلی مهم‌ها', count: c.fire },
            { key: 'all', icon: '📦', label: 'همه', count: words.length },
        ];
        list.innerHTML = items.map(i =>
            `<div class="practice-folder-menu-item" data-menu-folder="${i.key}">
      <span>${i.icon} ${i.label}</span>
      <span class="count">${i.count}</span>
    </div>`
        ).join('');
        list.querySelectorAll('[data-menu-folder]').forEach(el => {
            el.addEventListener('click', () => {
                document.getElementById('practiceFolderMenu')?.classList.add('hidden');
                startPractice(el.dataset.menuFolder);
            });
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // THEATER MODE
    // ═══════════════════════════════════════════════════════════════════
    function enterTheaterMode() {
        document.body.classList.add('practice-theater');
        const btn = document.getElementById('practiceFullscreenBtn');
        if (btn) btn.textContent = '✕ خروج';
    }
    function exitTheaterMode() {
        document.body.classList.remove('practice-theater');
        const btn = document.getElementById('practiceFullscreenBtn');
        if (btn) btn.textContent = '⛶ بزرگ';
    }
    function toggleTheaterMode() {
        if (document.body.classList.contains('practice-theater')) exitTheaterMode();
        else enterTheaterMode();
    }

    async function resetPracticeSettings() {
        if (!(await appConfirm('تنظیمات تمرین به حالت اولیه برگرده؟'))) return;
        autoPlayWord = true;
        try { localStorage.setItem(AUTOPLAY_KEY, 'true'); } catch (e) { }
        updateAutoPlayUI();
        practiceDirection = 'de-fa';
        updateDirectionLabel();
        cardSortMode = 'alpha';
        if (practice.active) exitPractice();
        exitTheaterMode();
        document.getElementById('practiceFolderMenu')?.classList.add('hidden');
        renderFolders(); renderCards();
        toast('♻️ تنظیمات ریست شد', 'success');
    }

    // ═══════════════════════════════════════════════════════════════════
    // PRACTICE
    // ═══════════════════════════════════════════════════════════════════
    function startPractice(folderType) {
        let words = getWords().slice();
        // مرور موعددار و داشبورد SRS هر دو در سطح کل کتاب کار می‌کنند.
        if (folderType === 'due') words = getDueWords().map(item => item.word);
        else if (folderType === 'new') words = words.filter(w => normalizeStatus(w) === 'new');
        else if (folderType === 'learning') words = words.filter(w => normalizeStatus(w) === 'learning');
        else if (folderType === 'good') words = words.filter(w => normalizeStatus(w) === 'good');
        else if (folderType === 'bad') words = words.filter(w => normalizeStatus(w) === 'bad');
        else if (folderType === 'heart') words = words.filter(w => w.heart);
        else if (folderType === 'star') words = words.filter(w => w.star);
        else if (folderType === 'fire') words = words.filter(w => w.fire);
        if (!words.length) { toast('این پوشه خالیه!', 'warning'); return; }
        practice.active = true;
        practice.queue = shuffle(words);
        practice.index = 0;
        practice.ratings = {};
        practice._isTransitioning = false;
        document.getElementById('practiceFolderView').classList.add('hidden');
        document.getElementById('practiceSession').classList.remove('hidden');
        showCurrentPracticeCard();
    }

    function showCurrentPracticeCard() {
        if (practice.index >= practice.queue.length) {
            exitPractice();
            toast('🎉 مرور تمام شد!', 'success');
            return;
        }
        const w = practice.queue[practice.index];
        const wordFull = getFullGermanWord(w);
        const counter = document.getElementById('practiceCounter');
        if (counter) counter.textContent = `${practice.index + 1} / ${practice.queue.length}`;
        const progressEl = document.getElementById('practiceProgress');
        if (progressEl) progressEl.style.width = ((practice.index / practice.queue.length) * 100) + '%';

        if (practiceDirection === 'de-fa') {
            const fcArt = document.getElementById('fcArt');
            if (fcArt) {
                fcArt.textContent = w.art && w.art !== '–' ? w.art : '';
                fcArt.className = 'fc-art art ' + articleClass(w.art);
            }
            const fcWord = document.getElementById('fcWord');
            if (fcWord) fcWord.textContent = w.de;
            const fcMeaning = document.getElementById('fcMeaning');
            if (fcMeaning) fcMeaning.textContent = w.fa;
            const fcExample = document.getElementById('fcExample');
            if (fcExample) {
                fcExample.innerHTML = w.ex
                    ? `<div class="fc-example-line">${germanSpeakBtn(w.ex, { size: 'sm', title: 'پخش جمله آلمانی' })}<span dir="ltr">${esc(w.ex)}</span><button type="button" class="sentence-action-btn sentence-grammar-btn has-grammar" data-fc-grammar title="تحلیل کامل جمله: کلمه‌به‌کلمه، ساختار و نکات گرامری">📖</button></div>${w.exMean ? `<small>${esc(w.exMean)}</small>` : ''}`
                    : '';
            }
        } else {
            const fcArt = document.getElementById('fcArt');
            if (fcArt) {
                fcArt.textContent = '';
                fcArt.className = 'fc-art';
            }
            const fcWord = document.getElementById('fcWord');
            if (fcWord) fcWord.textContent = w.fa;
            const meaningDe = getFullGermanWord(w);
            const fcMeaning = document.getElementById('fcMeaning');
            if (fcMeaning) {
                fcMeaning.innerHTML = `<div class="fc-meaning-with-speak">${germanSpeakBtn(meaningDe, { size: 'md', title: 'پخش تلفظ آلمانی' })}<span>${esc(meaningDe)}</span></div>`;
            }
            const fcExample = document.getElementById('fcExample');
            if (fcExample) {
                fcExample.innerHTML = w.ex
                    ? `<div class="fc-example-line">${germanSpeakBtn(w.ex, { size: 'sm', title: 'پخش جمله آلمانی' })}<span dir="ltr">${esc(w.ex)}</span><button type="button" class="sentence-action-btn sentence-grammar-btn has-grammar" data-fc-grammar title="تحلیل کامل جمله: کلمه‌به‌کلمه، ساختار و نکات گرامری">📖</button></div>${w.exMean ? `<small>${esc(w.exMean)}</small>` : ''}`
                    : (w.exMean ? `<small>${esc(w.exMean)}</small>` : '');
            }
        }

        const speakBtn = document.getElementById('fcSpeakBtn');
        if (speakBtn) speakBtn.style.display = practiceDirection === 'fa-de' ? 'none' : '';
        const prevBtn = document.getElementById('prevPracticeBtn');
        if (prevBtn) prevBtn.disabled = practice.index === 0;
        const inner = document.getElementById('flashcardInner');
        if (inner && inner.classList.contains('flipped')) inner.classList.remove('flipped');
        if (inner) {
            wireGermanSpeakButtons(inner);
            inner.querySelectorAll('[data-fc-grammar]').forEach(btn => {
                btn.addEventListener('click', e => {
                    e.stopPropagation();
                    e.preventDefault();
                    const sentObj = w.exAnalysis && Array.isArray(w.exAnalysis.wordByWord) && w.exAnalysis.wordByWord.length
                        ? { de: w.ex, fa: w.exMean || '', ...w.exAnalysis }
                        : null;
                    openGrammarExplainModal(w.ex, w.exMean || '', sentObj, state.activeLessonId);
                });
            });
        }
        if (autoPlayWord && practiceDirection === 'de-fa') {
            setTimeout(() => {
                const innerEl = document.getElementById('flashcardInner');
                if (innerEl && !innerEl.classList.contains('flipped')) speakTTS(w.de);
            }, 350);
        }
    }

    function rateCurrent(rating) {
        if (practice._isTransitioning) return;
        practice._isTransitioning = true;
        const w = practice.queue[practice.index];
        reviewWord(w, rating);
        practice.ratings[practice.index] = rating;
        const inner = document.getElementById('flashcardInner');
        const wasFlipped = inner && inner.classList.contains('flipped');
        if (wasFlipped) inner.classList.remove('flipped');
        const delay = wasFlipped ? 400 : 150;
        setTimeout(() => {
            practice.index++;
            showCurrentPracticeCard();
            renderStats();
            practice._isTransitioning = false;
        }, delay);
    }

    function exitPractice() {
        exitTheaterMode();
        document.getElementById('practiceFolderMenu')?.classList.add('hidden');
        practice.active = false;
        practice.ratings = {};
        practice._isTransitioning = false;
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        if (currentAudio) { try { currentAudio.pause(); } catch (e) { } currentAudio = null; }
        document.getElementById('practiceFolderView')?.classList.remove('hidden');
        document.getElementById('practiceSession')?.classList.add('hidden');
        renderAll(); populateLessonTargets();
        updateReviewBanner();
    }

    // ═══════════════════════════════════════════════════════════════════
    // QUIZ MODE STATS
    // ═══════════════════════════════════════════════════════════════════
    function getQuizModeStats(mode) {
        const history = (state.quizHistory || []).filter(h =>
            h.lessonId === state.activeLessonId && h.mode === mode
        );
        if (!history.length) return { attempts: 0, bestPct: 0, lastPct: 0 };
        let bestPct = 0;
        history.forEach(h => { if (h.pct > bestPct) bestPct = h.pct; });
        const last = history[history.length - 1];
        return { attempts: history.length, bestPct, lastPct: last.pct };
    }

    function renderModeStatsBadge(mode) {
        const s = getQuizModeStats(mode);
        if (s.attempts === 0) return `<div class="quiz-mode-stats none">🆕 هنوز کار نکردی</div>`;
        return `<div class="quiz-mode-stats done">
    <span class="qms-attempts">🔁 ${s.attempts} بار</span>
    <span class="qms-best">🏆 ${s.bestPct}%</span>
  </div>`;
    }

    // ═══════════════════════════════════════════════════════════════════
    // ADAPTIVE PICKER
    // ═══════════════════════════════════════════════════════════════════
    function pickAdaptiveWords(words, count) {
        const bad = words.filter(w => normalizeStatus(w) === 'bad');
        const learning = words.filter(w => normalizeStatus(w) === 'learning');
        const good = words.filter(w => normalizeStatus(w) === 'good');
        const fresh = words.filter(w => normalizeStatus(w) === 'new');
        const nBad = Math.min(bad.length, Math.ceil(count * 0.5));
        const nLearning = Math.min(learning.length, Math.ceil(count * 0.3));
        const nGood = Math.min(good.length, Math.ceil(count * 0.1));
        const nFresh = Math.min(fresh.length, count - nBad - nLearning - nGood);
        let picked = [
            ...shuffle(bad).slice(0, nBad),
            ...shuffle(learning).slice(0, nLearning),
            ...shuffle(good).slice(0, nGood),
            ...shuffle(fresh).slice(0, nFresh)
        ];
        if (picked.length < count) {
            const remaining = words.filter(w => !picked.find(p => p.id === w.id));
            picked = picked.concat(shuffle(remaining).slice(0, count - picked.length));
        }
        return shuffle(picked).slice(0, count);
    }

    // ═══════════════════════════════════════════════════════════════════
    // QUIZ HOME
    // ═══════════════════════════════════════════════════════════════════
    function renderQuizHome() {
        const container = document.getElementById('quizHome');
        if (!container) return;
        const words = getWords();
        const badCount = words.filter(w => normalizeStatus(w) === 'bad').length;
        const exampleCount = words.filter(w => w.ex && w.ex.trim()).length;
        const nounCount = words.filter(w => ['der', 'die', 'das'].includes(w.art)).length;
        const pluralCount = words.filter(w => w.plural && w.plural !== '–').length;
        const grammarCount = getGrammar().length;
        const lessonObj = getLesson();
        const lessonQuiz = (lessonObj && lessonObj.quiz && Array.isArray(lessonObj.quiz.questions) && lessonObj.quiz.questions.length) ? lessonObj.quiz : null;
        const lessonExercises = (lessonObj && Array.isArray(lessonObj.exercises) && lessonObj.exercises.length) ? lessonObj.exercises : [];
        const due = getDueWords();
        const lessonHistory = (state.quizHistory || [])
            .filter(h => h.lessonId === state.activeLessonId)
            .slice(-10).reverse();
        container.innerHTML = `
    <div class="panel">
      <h3 style="text-align:center;font-size:20px;margin-bottom:8px;">🎯 آزمون هوشمند</h3>
      <p class="muted" style="text-align:center;font-size:13px;margin-bottom:12px;">
        ${due.length ? `<span style="color:var(--warning);">📅 ${due.length} کلمه برای مرور آماده‌ست</span>` : 'یکی از حالت‌های آزمون رو انتخاب کن'}
      </p>
      <div class="row" style="margin-bottom:16px;justify-content:center;flex-wrap:wrap;gap:8px;">
        <button class="auto-play-toggle ${autoPlayQuiz ? 'on' : ''}" id="quizAutoPlayToggle" type="button">
          <span class="toggle-indicator"></span>
          <span id="quizAutoPlayLabel">${autoPlayQuiz ? '🔊 پخش خودکار لغت: روشن' : '🔇 پخش خودکار لغت: خاموش'}</span>
        </button>
      </div>
      ${due.length ? `
        <div style="margin-bottom:16px;">
          <button class="btn btn-warning btn-lg" id="quizDailyReviewBtn" style="width:100%;color:#000;">
            📅 شروع مرور روزانه (${due.length} کلمه)
          </button>
        </div>` : ''}
      <div class="quiz-mode-grid">
        <div class="quiz-mode-card mode-mean" data-quiz-mode="mean">
          <span class="mode-icon">🔤</span>
          <div class="mode-title">معنی کلمه</div>
          <div class="mode-desc">${words.length} کلمه</div>
          ${renderModeStatsBadge('mean')}
        </div>
        <div class="quiz-mode-card mode-sentence" data-quiz-mode="sentence">
          <span class="mode-icon">📝</span>
          <div class="mode-title">جای خالی</div>
          <div class="mode-desc">${exampleCount} جمله</div>
          ${renderModeStatsBadge('sentence')}
        </div>
        <div class="quiz-mode-card mode-typing" data-quiz-mode="typing">
          <span class="mode-icon">⌨️</span>
          <div class="mode-title">تایپ کردن</div>
          <div class="mode-desc">${words.length} کلمه</div>
          ${renderModeStatsBadge('typing')}
        </div>
        <div class="quiz-mode-card mode-listening" data-quiz-mode="listening">
          <span class="mode-icon">🎧</span>
          <div class="mode-title">شنیداری</div>
          <div class="mode-desc">${words.length} کلمه</div>
          ${renderModeStatsBadge('listening')}
        </div>
        ${nounCount >= 2 ? `
          <div class="quiz-mode-card mode-article" data-quiz-mode="article">
            <span class="mode-icon">🔤</span>
            <div class="mode-title">جنسیت اسم</div>
            <div class="mode-desc">${nounCount} اسم</div>
            ${renderModeStatsBadge('article')}
          </div>` : ''}
        ${pluralCount >= 2 ? `
          <div class="quiz-mode-card mode-plural" data-quiz-mode="plural">
            <span class="mode-icon">📚</span>
            <div class="mode-title">جمع اسم</div>
            <div class="mode-desc">${pluralCount} اسم</div>
            ${renderModeStatsBadge('plural')}
          </div>` : ''}
        ${grammarCount >= 1 ? `
          <div class="quiz-mode-card mode-grammar" data-quiz-mode="grammar">
            <span class="mode-icon">📘</span>
            <div class="mode-title">گرامر</div>
            <div class="mode-desc">${grammarCount} نکته</div>
            ${renderModeStatsBadge('grammar')}
          </div>` : ''}
        ${lessonQuiz ? `
          <div class="quiz-mode-card mode-lesson-quiz" data-quiz-mode="lesson-quiz">
            <span class="mode-icon">🎓</span>
            <div class="mode-title">${esc(lessonQuiz.title || 'آزمون درس')}</div>
            <div class="mode-desc">${lessonQuiz.questions.length} سوال${lessonQuiz.passScore ? ` · قبولی ${lessonQuiz.passScore}%` : ''}</div>
            ${renderModeStatsBadge('lesson-quiz')}
          </div>` : ''}
        ${lessonExercises.length ? `
          <div class="quiz-mode-card mode-exercises" data-quiz-mode="exercises">
            <span class="mode-icon">✍️</span>
            <div class="mode-title">تمرین‌های درس</div>
            <div class="mode-desc">${lessonExercises.length} تمرین</div>
            ${renderModeStatsBadge('exercises')}
          </div>` : ''}
      </div>
      ${badCount > 0 ? `
        <div style="text-align:center;margin-top:16px;">
          <button class="btn btn-danger btn-lg" id="quizBadBtn" style="width:100%;">
            ❌ آزمون فقط «بلد نیستم»ها (${badCount})
          </button>
        </div>` : ''}
    </div>
    ${lessonHistory.length ? `
      <div class="panel" style="margin-top:16px;">
        <h3>📊 تاریخچه آزمون‌های این درس</h3>
        <div class="quiz-history-list">
          ${lessonHistory.map(h => {
            const d = new Date(h.date);
            let dateStr = '';
            try { dateStr = d.toLocaleDateString('fa-IR'); } catch (e) { dateStr = d.toLocaleDateString(); }
            return `<div class="quiz-history-item">
              <span class="qh-mode">${quizModeLabel(h.mode)}</span>
              <span class="qh-score" style="color:${h.pct >= 70 ? 'var(--accent)' : h.pct >= 50 ? 'var(--warning)' : 'var(--danger)'}">${h.pct}%</span>
              <span class="qh-detail">${h.correct}/${h.total}</span>
              <span class="qh-date">${dateStr}</span>
            </div>`;
        }).join('')}
        </div>
      </div>` : ''}
  `;
        container.querySelectorAll('[data-quiz-mode]').forEach(card => {
            card.addEventListener('click', () => startQuizMode(card.dataset.quizMode));
        });
        document.getElementById('quizBadBtn')?.addEventListener('click', () => startQuizMode('mean', true));
        document.getElementById('quizDailyReviewBtn')?.addEventListener('click', startDailyReview);
        document.getElementById('quizAutoPlayToggle')?.addEventListener('click', toggleAutoPlayQuiz);
    }

    // ═══════════════════════════════════════════════════════════════════
    // START QUIZ MODE
    // ═══════════════════════════════════════════════════════════════════
    function startQuizMode(mode, onlyBad) {
        if (mode === 'grammar') {
            startGrammarQuiz();
            return;
        }
        if (mode === 'lesson-quiz' || mode === 'exercises') {
            const lesson = getLesson();
            const grammarList = getGrammar();
            const isLessonQuiz = mode === 'lesson-quiz';
            const rawItems = isLessonQuiz
                ? ((lesson && lesson.quiz && Array.isArray(lesson.quiz.questions)) ? lesson.quiz.questions : [])
                : ((lesson && Array.isArray(lesson.exercises)) ? lesson.exercises : []);
            if (!rawItems.length) { toast(isLessonQuiz ? 'آزمونی برای این درس نیست' : 'تمرینی برای این درس نیست', 'warning'); return; }
            quizState.mode = mode;
            quizState.passScore = isLessonQuiz ? (lesson.quiz.passScore || null) : null;
            quizState.questions = rawItems.map(item => {
                const gObj = item.grammarId ? grammarList.find(g => g.id === item.grammarId) : null;
                const hasOpts = Array.isArray(item.options) && item.options.length >= 2;
                return {
                    type: hasOpts ? 'lesson-mcq' : 'lesson-fill',
                    question: item.question || '',
                    options: hasOpts ? item.options.slice() : [],
                    correct: (item.answer || '').toString(),
                    explanation: item.explanation || '',
                    grammarTitle: gObj ? gObj.title : ''
                };
            }).filter(q => q.question && q.correct);
            if (!quizState.questions.length) { toast('سوال معتبری پیدا نشد', 'warning'); return; }
            quizState.index = 0;
            quizState.correct = 0;
            quizState.wrong = 0;
            quizState.wrongWords = [];
            quizState.answered = false;
            quizState.startedAt = Date.now();
            document.getElementById('quizHome').classList.add('hidden');
            document.getElementById('quizSession').classList.remove('hidden');
            document.getElementById('quizReport').classList.add('hidden');
            document.getElementById('quizSession').classList.add('quiz-question-fullscreen');
            renderQuizQuestionNew();
            return;
        }
        quizState.passScore = null;
        let words = getWords().slice();
        if (onlyBad) words = words.filter(w => normalizeStatus(w) === 'bad');
        if (mode === 'sentence') words = words.filter(w => w.ex && w.ex.trim());
        if (mode === 'article') words = words.filter(w => ['der', 'die', 'das'].includes(w.art));
        if (mode === 'plural') words = words.filter(w => w.plural && w.plural !== '–');
        if (words.length < 2) { toast('حداقل ۲ کلمه لازمه', 'warning'); return; }
        quizState.mode = mode;
        quizState.questions = [];
        quizState.index = 0;
        quizState.correct = 0;
        quizState.wrong = 0;
        quizState.wrongWords = [];
        quizState.answered = false;
        quizState.startedAt = Date.now();
        const picked = pickAdaptiveWords(words, Math.min(20, words.length));
        if (mode === 'mean') {
            picked.forEach(w => {
                if (practiceDirection === 'de-fa') {
                    const others = words.filter(x => x.id !== w.id).map(x => x.fa).filter(Boolean);
                    if (others.length < 2) return;
                    quizState.questions.push({ type: 'mean', word: w, correct: w.fa, options: shuffle([w.fa, ...shuffle(others).slice(0, 3)]), dir: 'de-fa' });
                } else {
                    const others = words.filter(x => x.id !== w.id).map(x => x.de).filter(Boolean);
                    if (others.length < 2) return;
                    quizState.questions.push({ type: 'mean', word: w, correct: w.de, options: shuffle([w.de, ...shuffle(others).slice(0, 3)]), dir: 'fa-de' });
                }
            });
        } else if (mode === 'sentence') {
            picked.forEach(w => {
                const others = words.filter(x => x.id !== w.id).map(x => x.de);
                if (others.length < 2) return;
                const escaped = w.de.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const masked = w.ex.replace(new RegExp(escaped, 'gi'), '_____');
                quizState.questions.push({ type: 'sentence', word: w, correct: w.de, options: shuffle([w.de, ...shuffle(others).slice(0, 3)]), masked, exMean: w.exMean });
            });
        } else if (mode === 'typing' || mode === 'listening') {
            picked.forEach(w => {
                quizState.questions.push({ type: 'typing', word: w, correct: w.de, mode: mode });
            });
        } else if (mode === 'article') {
            picked.forEach(w => {
                quizState.questions.push({ type: 'article', word: w, correct: w.art, options: ['der', 'die', 'das'] });
            });
        } else if (mode === 'plural') {
            picked.forEach(w => {
                const others = words.filter(x => x.id !== w.id && x.plural && x.plural !== '–').map(x => x.plural);
                if (others.length < 2) return;
                quizState.questions.push({ type: 'plural', word: w, correct: w.plural, options: shuffle([w.plural, ...shuffle(others).slice(0, 3)]) });
            });
        }
        if (!quizState.questions.length) { toast('سوالی ساخته نشد', 'error'); return; }
        quizState.questions = shuffle(quizState.questions).slice(0, 20);
        document.getElementById('quizHome').classList.add('hidden');
        document.getElementById('quizSession').classList.remove('hidden');
        document.getElementById('quizReport').classList.add('hidden');
        document.getElementById('quizSession').classList.add('quiz-question-fullscreen');
        renderQuizQuestionNew();
    }

    // ═══════════════════════════════════════════════════════════════════
    // GRAMMAR QUIZ
    // ═══════════════════════════════════════════════════════════════════
    function startGrammarQuiz() {
        const grammar = getGrammar();
        if (!grammar.length) { toast('گرامری برای این درس نیست', 'warning'); return; }
        quizState.mode = 'grammar';
        quizState.questions = [];
        quizState.index = 0;
        quizState.correct = 0;
        quizState.wrong = 0;
        quizState.wrongWords = [];
        quizState.answered = false;
        quizState.startedAt = Date.now();

        grammar.forEach(g => {
            if (g.rules && g.rules.length >= 2) {
                const correctRule = g.rules[Math.floor(Math.random() * g.rules.length)];
                const otherGrammar = grammar.filter(x => x.id !== g.id);
                if (otherGrammar.length >= 1) {
                    const otherRules = [];
                    otherGrammar.forEach(og => {
                        (og.rules || []).forEach(r => otherRules.push(r));
                    });
                    if (otherRules.length >= 2) {
                        const opts = shuffle([correctRule, ...shuffle(otherRules).slice(0, 3)]);
                        quizState.questions.push({
                            type: 'grammar-rule',
                            grammar: g,
                            question: `کدام قاعده مربوط به «${g.title}» است؟`,
                            correct: correctRule,
                            options: opts
                        });
                    }
                }
            }
            if (g.examples && g.examples.length >= 1) {
                const correctEx = g.examples[0];
                const otherGrammar = grammar.filter(x => x.id !== g.id);
                const otherExamples = [];
                otherGrammar.forEach(og => {
                    (og.examples || []).forEach(ex => otherExamples.push(ex));
                });
                if (otherExamples.length >= 2) {
                    const opts = shuffle([correctEx.de, ...shuffle(otherExamples).slice(0, 3).map(e => e.de)]);
                    quizState.questions.push({
                        type: 'grammar-example',
                        grammar: g,
                        question: `کدام مثال مربوط به «${g.title}» است؟`,
                        correct: correctEx.de,
                        options: opts
                    });
                }
            }
        });

        if (!quizState.questions.length) { toast('گرامر کافی برای آزمون نیست', 'warning'); return; }
        quizState.questions = shuffle(quizState.questions).slice(0, 20);
        document.getElementById('quizHome').classList.add('hidden');
        document.getElementById('quizSession').classList.remove('hidden');
        document.getElementById('quizReport').classList.add('hidden');
        document.getElementById('quizSession').classList.add('quiz-question-fullscreen');
        renderGrammarQuizQuestion();
    }

    function renderGrammarQuizQuestion() {
        if (quizState.index >= quizState.questions.length) { renderQuizReportNew(); return; }
        const q = quizState.questions[quizState.index];
        const total = quizState.questions.length;
        const progress = (quizState.index / total * 100);
        quizState.answered = false;
        const session = document.getElementById('quizSession');
        session.innerHTML = `
    <div class="panel">
      <div class="quiz-session-header">
        <div class="quiz-progress-info">
          <span class="q-num" dir="ltr">${quizState.index + 1} / ${total}</span>
          <span style="color:var(--muted);">${Math.round(progress)}٪</span>
        </div>
        <div class="quiz-score">
          <span class="correct-count">✅ ${quizState.correct}</span>
          <span class="wrong-count">❌ ${quizState.wrong}</span>
          <button class="btn btn-sm" id="quizExitBtn">⬅️ خروج</button>
        </div>
      </div>
      <div class="quiz-progress" style="margin-bottom:20px;">
        <div class="quiz-progress-fill" style="width:${progress}%"></div>
      </div>
      <div class="quiz-question-box">
        <div class="grammar-quiz-title">${esc(q.grammar.title)}</div>
        <div class="quiz-word" style="font-size:18px;margin:16px 0;color:var(--info);">${esc(q.question)}</div>
      </div>
      <div class="quiz-options">
        ${q.options.map(o => `<button class="quiz-opt" data-qopt="${esc(o)}">${esc(o)}</button>`).join('')}
      </div>
    </div>`;
        document.getElementById('quizExitBtn').addEventListener('click', backToQuizHome);
        session.querySelectorAll('[data-qopt]').forEach(btn => {
            btn.addEventListener('click', () => answerGrammarChoice(q, btn.dataset.qopt));
        });
    }

    function answerGrammarChoice(q, selected) {
        if (quizState.answered) return;
        quizState.answered = true;
        const isCorrect = selected === q.correct;
        if (isCorrect) quizState.correct++;
        else { quizState.wrong++; }
        document.querySelectorAll('[data-qopt]').forEach(btn => {
            btn.disabled = true;
            if (btn.dataset.qopt === q.correct) btn.classList.add('correct');
            else if (btn.dataset.qopt === selected) btn.classList.add('wrong');
        });
        const fb = document.createElement('div');
        fb.className = 'quiz-feedback ' + (isCorrect ? 'correct' : 'wrong');
        fb.innerHTML = isCorrect ? '✅ آفرین! درست بود' : `❌ اشتباه — جواب درست: <bdi class="de-inline" dir="ltr">${esc(q.correct)}</bdi>`;
        const qTarget = document.querySelector('#quizSession .panel') || document.getElementById('quizSession');
        qTarget.appendChild(fb);
        const next = document.createElement('button');
        next.className = 'btn btn-primary';
        next.style.cssText = 'margin-top:16px;width:100%;padding:12px;';
        next.textContent = 'سوال بعدی ➡️';
        next.addEventListener('click', () => {
            quizState.index++;
            if (quizState.mode === 'grammar') renderGrammarQuizQuestion();
            else renderQuizQuestionNew();
        });
        qTarget.appendChild(next);
        setTimeout(() => next.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
    }

    // ═══════════════════════════════════════════════════════════════════
    // QUIZ QUESTION RENDER
    // ═══════════════════════════════════════════════════════════════════
    function renderQuizQuestionNew() {
        if (quizState.index >= quizState.questions.length) { renderQuizReportNew(); return; }
        const q = quizState.questions[quizState.index];
        const total = quizState.questions.length;
        const progress = (quizState.index / total * 100);
        quizState.answered = false;
        const session = document.getElementById('quizSession');
        const wordFull = getFullGermanWord(q.word);
        let questionHtml = '';
        if (q.type === 'mean') {
            const showDe = (q.dir || 'de-fa') === 'de-fa';
            questionHtml = `
      <div class="quiz-question-box">
        <div style="text-align:center;font-size:12px;color:var(--muted);margin-bottom:8px;">
          ${showDe ? 'معنی این کلمه چیه؟' : 'معادل آلمانی این کلمه چیه؟'}
        </div>
        <div class="quiz-word-with-speak">
          ${showDe ? germanSpeakBtn(wordFull, { size: 'lg', title: 'پخش تلفظ آلمانی' }) : ''}
          <div class="quiz-word" style="font-size:clamp(28px,7vw,42px);margin:0;">${esc(showDe ? q.word.de : q.word.fa)}</div>
        </div>
      </div>
      <div class="quiz-options">
        ${q.options.map(o => `<button class="quiz-opt" data-qopt="${esc(o)}">${esc(o)}</button>`).join('')}
      </div>`;
        } else if (q.type === 'sentence') {
            questionHtml = `
      <div class="quiz-question-box">
        <div style="text-align:center;font-size:12px;color:var(--muted);margin-bottom:8px;">کدوم کلمه توی جای خالی میاد؟</div>
        <div class="quiz-sentence-with-speak">
          ${germanSpeakBtn(q.word.ex || q.word.de, { size: 'md', title: 'پخش جمله کامل آلمانی' })}
          <div class="quiz-sentence" style="margin:0;">"${esc(q.masked)}"</div>
        </div>
      </div>
      <div class="quiz-options">
        ${q.options.map(o => `<button class="quiz-opt" data-qopt="${esc(o)}">${esc(o)}</button>`).join('')}
      </div>`;
        } else if (q.type === 'typing') {
            const isListening = q.mode === 'listening';
            questionHtml = `
      <div class="quiz-question-box">
        <div style="text-align:center;font-size:12px;color:var(--muted);margin-bottom:8px;">
          ${isListening ? 'گوش کن و بنویس' : 'ترجمه فارسی → تایپ آلمانی'}
        </div>
        ${isListening ? `
          <button class="quiz-listen-btn" id="quizListenBtn">🔊</button>
        ` : `<div class="quiz-word" style="color:var(--accent);">${esc(q.word.fa)}</div>`}
        <input type="text" class="quiz-typing-input" id="quizTypingInput" placeholder="آلمانی رو تایپ کن..." dir="ltr" autocomplete="off">
        <button class="btn btn-primary" id="quizCheckBtn" style="width:100%;margin-top:12px;padding:12px;">✅ بررسی جواب</button>
      </div>`;
        } else if (q.type === 'article') {
            questionHtml = `
      <div class="quiz-question-box">
        <div style="text-align:center;font-size:12px;color:var(--muted);margin-bottom:8px;">آرتیکل درست چیه؟</div>
        <div class="quiz-word-with-speak">
          ${germanSpeakBtn(q.word.de, { size: 'lg', title: 'پخش تلفظ آلمانی (بدون آرتیکل)' })}
          <div class="quiz-word" style="font-size:clamp(28px,7vw,42px);margin:0;">${esc(q.word.de)}</div>
        </div>
        <div style="text-align:center;color:var(--muted);font-size:13px;margin-top:6px;">${esc(q.word.fa)}</div>
      </div>
      <div class="quiz-options">
        ${q.options.map(o => `<button class="quiz-opt article-opt-${o}" data-qopt="${esc(o)}">${esc(o)}</button>`).join('')}
      </div>`;
        } else if (q.type === 'plural') {
            questionHtml = `
      <div class="quiz-question-box">
        <div style="text-align:center;font-size:12px;color:var(--muted);margin-bottom:8px;">جمع این اسم چیه؟</div>
        <div class="quiz-word-with-speak">
          ${germanSpeakBtn(q.word.de, { size: 'lg', title: 'پخش تلفظ آلمانی (مفرد)' })}
          <div class="quiz-word" style="font-size:clamp(28px,7vw,42px);margin:0;">
            ${q.word.art && q.word.art !== '–' ? `<span style="opacity:0.7;font-size:0.6em;">${esc(q.word.art)}</span> ` : ''}${esc(q.word.de)}
          </div>
        </div>
        <div style="text-align:center;color:var(--muted);font-size:13px;margin-top:6px;">${esc(q.word.fa)}</div>
      </div>
      <div class="quiz-options">
        ${q.options.map(o => `<button class="quiz-opt" data-qopt="${esc(o)}">${esc(o)}</button>`).join('')}
      </div>`;
        } else if (q.type === 'lesson-mcq') {
            const qp = formatQuizPrompt(q.question);
            questionHtml = `
      <div class="quiz-question-box">
        ${q.grammarTitle ? `<div class="quiz-grammar-badge">📘 ${formatBidiInline(q.grammarTitle)}</div>` : ''}
        <div class="quiz-sentence-with-speak">
          ${germanSpeakBtn(qp.main.replace(/_+/g, ' '), { size: 'md', title: 'پخش جمله' })}
          <div class="quiz-sentence" style="margin:0;direction:ltr;">${esc(qp.main)}</div>
        </div>
        ${qp.hint ? `<div class="quiz-hint-pill" dir="auto">${formatBidiInline(qp.hint)}</div>` : ''}
      </div>
      <div class="quiz-options">
        ${q.options.map(o => `<button class="quiz-opt" data-qopt="${esc(o)}" dir="auto">${esc(o)}</button>`).join('')}
      </div>`;
        } else if (q.type === 'lesson-fill') {
            const qp = formatQuizPrompt(q.question);
            questionHtml = `
      <div class="quiz-question-box">
        ${q.grammarTitle ? `<div class="quiz-grammar-badge">📘 ${formatBidiInline(q.grammarTitle)}</div>` : ''}
        <div style="text-align:center;font-size:12px;color:var(--muted);margin-bottom:8px;">جای خالی را پر کن</div>
        <div class="quiz-sentence-with-speak">
          ${germanSpeakBtn(qp.main.replace(/_+/g, ' '), { size: 'md', title: 'پخش جمله' })}
          <div class="quiz-sentence" style="margin:0;direction:ltr;">${esc(qp.main)}</div>
        </div>
        ${qp.hint ? `<div class="quiz-hint-pill" dir="auto">${formatBidiInline(qp.hint)}</div>` : ''}
        <input type="text" class="quiz-typing-input" id="quizTypingInput" placeholder="پاسخ را تایپ کن..." dir="ltr" autocomplete="off">
        <button class="btn btn-primary" id="quizCheckBtn" style="width:100%;margin-top:12px;padding:12px;">✅ بررسی جواب</button>
      </div>`;
        }
        session.innerHTML = `
    <div class="panel">
      <div class="quiz-session-header">
        <div class="quiz-progress-info">
          <span class="q-num" dir="ltr">${quizState.index + 1} / ${total}</span>
          <span style="color:var(--muted);">${Math.round(progress)}٪</span>
        </div>
        <div class="quiz-score">
          <button class="auto-play-toggle ${autoPlayQuiz ? 'on' : ''}" id="quizAutoPlayToggleSession" type="button" style="padding:4px 10px;font-size:11px;">
            <span class="toggle-indicator" style="width:26px;height:14px;"></span>
            <span id="quizAutoPlayLabelSession">${autoPlayQuiz ? '🔊 خودکار' : '🔇 خودکار'}</span>
          </button>
          <span class="correct-count">✅ ${quizState.correct}</span>
          <span class="wrong-count">❌ ${quizState.wrong}</span>
          <button class="btn btn-sm" id="quizExitBtn">⬅️ خروج</button>
        </div>
      </div>
      <div class="quiz-progress" style="margin-bottom:20px;">
        <div class="quiz-progress-fill" style="width:${progress}%"></div>
      </div>
      ${questionHtml}
    </div>`;
        document.getElementById('quizExitBtn').addEventListener('click', backToQuizHome);
        document.getElementById('quizAutoPlayToggleSession')?.addEventListener('click', toggleAutoPlayQuiz);
        if (q.type === 'typing' || q.type === 'lesson-fill') {
            const input = document.getElementById('quizTypingInput');
            const checkBtn = document.getElementById('quizCheckBtn');
            if (q.mode === 'listening') {
                const listenBtn = document.getElementById('quizListenBtn');
                listenBtn.addEventListener('click', () => {
                    speakTTS(q.word.de);
                    listenBtn.classList.add('playing');
                    setTimeout(() => listenBtn.classList.remove('playing'), 1500);
                });
            }
            setTimeout(() => input.focus(), 100);
            checkBtn.addEventListener('click', () => checkTypingAnswer(q, input));
            input.addEventListener('keydown', (e) => { if (e.key === 'Enter') checkTypingAnswer(q, input); });
        } else {
            session.querySelectorAll('[data-qopt]').forEach(btn => {
                btn.addEventListener('click', () => answerChoice(q, btn.dataset.qopt));
            });
        }
        wireGermanSpeakButtons(session);
        if (autoPlayQuiz) {
            setTimeout(() => {
                if (q.type === 'mean') {
                    const showDe = (q.dir || 'de-fa') === 'de-fa';
                    if (showDe) speakTTS(wordFull);
                } else if (q.type === 'article' || q.type === 'plural') {
                    speakTTS(q.word.de);
                } else if (q.type === 'sentence') {
                    speakTTS(q.word.ex || q.word.de);
                } else if (q.type === 'typing' && q.mode === 'listening') {
                    speakTTS(q.word.de);
                }
            }, 400);
        }
    }

    function answerChoice(q, selected) {
        if (quizState.answered) return;
        quizState.answered = true;
        const isCorrect = germanEquals(selected, q.correct);
        if (isCorrect) { quizState.correct++; if (q.word) reviewWord(q.word, 'good'); }
        else { quizState.wrong++; if (q.word) { quizState.wrongWords.push(q.word); reviewWord(q.word, 'bad'); } }
        document.querySelectorAll('[data-qopt]').forEach(btn => {
            btn.disabled = true;
            if (germanEquals(btn.dataset.qopt, q.correct)) btn.classList.add('correct');
            else if (btn.dataset.qopt === selected) btn.classList.add('wrong');
        });
        const fb = document.createElement('div');
        fb.className = 'quiz-feedback ' + (isCorrect ? 'correct' : 'wrong');
        fb.innerHTML = (isCorrect ? '✅ آفرین! درست بود' : `❌ اشتباه — جواب درست: <bdi class="de-inline" dir="ltr">${esc(q.correct)}</bdi>`)
            + (q.explanation ? `<div class="quiz-explanation-box bidi-box-row"><span class="bidi-box-icon" aria-hidden="true">💡</span><div class="bidi-box-body">${formatBidiProse(q.explanation)}</div></div>` : '');
        const qTarget = document.querySelector('#quizSession .panel') || document.getElementById('quizSession');
        qTarget.appendChild(fb);
        const next = document.createElement('button');
        next.className = 'btn btn-primary';
        next.style.cssText = 'margin-top:16px;width:100%;padding:12px;';
        next.textContent = 'سوال بعدی ➡️';
        next.addEventListener('click', () => { quizState.index++; renderQuizQuestionNew(); });
        qTarget.appendChild(next);
        setTimeout(() => next.scrollIntoView({ behavior: 'smooth', block: 'center' }), 100);
    }

    function checkTypingAnswer(q, input) {
        if (quizState.answered) return;
        const userAnswer = (input.value || '').trim();
        const isCorrect = germanEquals(userAnswer, q.correct);
        quizState.answered = true;
        input.disabled = true;
        if (isCorrect) { quizState.correct++; if (q.word) reviewWord(q.word, 'good'); input.classList.add('correct'); }
        else { quizState.wrong++; if (q.word) { quizState.wrongWords.push(q.word); reviewWord(q.word, 'bad'); } input.classList.add('wrong'); }
        const fb = document.createElement('div');
        fb.className = 'quiz-feedback ' + (isCorrect ? 'correct' : 'wrong');
        fb.innerHTML = (isCorrect
            ? `✅ آفرین! — <bdi class="de-inline" dir="ltr">${esc(q.correct)}</bdi>`
            : `❌ اشتباه — جواب درست: <bdi class="de-inline" dir="ltr">${esc(q.correct)}</bdi>
       <div style="font-size:12px;opacity:0.85;margin-top:6px;">جواب تو: <bdi dir="ltr">${esc(userAnswer || '(خالی)')}</bdi></div>`)
            + (q.explanation ? `<div class="quiz-explanation-box bidi-box-row"><span class="bidi-box-icon" aria-hidden="true">💡</span><div class="bidi-box-body">${formatBidiProse(q.explanation)}</div></div>` : '');
        const qTarget = document.querySelector('#quizSession .panel') || document.getElementById('quizSession');
        qTarget.appendChild(fb);
        document.getElementById('quizCheckBtn').style.display = 'none';
        const next = document.createElement('button');
        next.className = 'btn btn-primary';
        next.style.cssText = 'margin-top:16px;width:100%;padding:12px;';
        next.textContent = 'سوال بعدی ➡️';
        next.addEventListener('click', () => { quizState.index++; renderQuizQuestionNew(); });
        qTarget.appendChild(next);
    }

    // ═══════════════════════════════════════════════════════════════════
    // QUIZ REPORT
    // ═══════════════════════════════════════════════════════════════════
    function renderQuizReportNew() {
        const total = quizState.correct + quizState.wrong;
        const pct = total ? Math.round((quizState.correct / total) * 100) : 0;
        let badge, badgeText;
        if (pct >= 90) { badge = 'excellent'; badgeText = '🏆 فوق‌العاده!'; }
        else if (pct >= 70) { badge = 'good'; badgeText = '👍 خیلی خوب!'; }
        else if (pct >= 50) { badge = 'average'; badgeText = '📚 خوب، ولی بیشتر تمرین کن'; }
        else { badge = 'weak'; badgeText = '💪 نیاز به تمرین بیشتر'; }
        if (!state.quizHistory) state.quizHistory = [];
        state.quizHistory.push({
            id: uid(), date: Date.now(),
            bookId: state.activeBookId, lessonId: state.activeLessonId,
            mode: quizState.mode, correct: quizState.correct, wrong: quizState.wrong,
            total, pct
        });
        if (state.quizHistory.length > 100) state.quizHistory = state.quizHistory.slice(-100);
        if (quizState.mode === 'article') {
            if (!Array.isArray(state.articleHistory)) state.articleHistory = [];
            state.articleHistory.push({
                id: uid(), date: Date.now(), lessonId: state.activeLessonId,
                correct: quizState.correct, total, pct
            });
            if (state.articleHistory.length > 50) state.articleHistory = state.articleHistory.slice(-50);
        }
        save();
        document.getElementById('quizSession').classList.add('hidden');
        document.getElementById('quizSession').classList.remove('quiz-question-fullscreen');
        const report = document.getElementById('quizReport');
        report.classList.remove('hidden');
        report.innerHTML = `
    <div class="quiz-report-hero">
      <div class="quiz-report-badge ${badge}">${badgeText}</div>
      <div class="quiz-report-score">${pct}%</div>
      <div style="font-size:14px;color:var(--muted);">${quizState.correct} از ${total} پاسخ درست</div>
      ${quizState.passScore ? `<div class="quiz-pass-badge ${pct >= quizState.passScore ? 'passed' : 'failed'}">${pct >= quizState.passScore ? '✅ قبول شدی!' : '⚠️ نیاز به تمرین'} (حد نصاب: ${quizState.passScore}%)</div>` : ''}
    </div>
    <div class="quiz-report-stats">
      <div class="quiz-report-stat correct-stat"><span class="stat-num">${quizState.correct}</span><span class="stat-lbl">✅ درست</span></div>
      <div class="quiz-report-stat wrong-stat"><span class="stat-num">${quizState.wrong}</span><span class="stat-lbl">❌ اشتباه</span></div>
      <div class="quiz-report-stat total-stat"><span class="stat-num">${total}</span><span class="stat-lbl">📊 کل سوال</span></div>
    </div>
    ${quizState.wrongWords.length ? `
      <div class="quiz-failed-section">
        <h4>⚠️ کلمات اشتباه (${quizState.wrongWords.length})</h4>
        <div class="quiz-failed-list">
          ${quizState.wrongWords.map(w => {
            const full = getFullGermanWord(w);
            return `
            <div class="quiz-failed-item">
              <span class="de">${esc(full)}${germanSpeakBtn(full, { size: 'sm', title: 'پخش تلفظ آلمانی' })}</span>
              <span class="fa">${esc(w.fa)}</span>
            </div>`;
        }).join('')}
        </div>
      </div>` : `
      <div style="text-align:center;padding:20px;color:var(--accent);font-size:16px;font-weight:700;">🎉 عالی!</div>
    `}
    <div style="display:flex;flex-direction:column;gap:10px;margin-top:20px;">
      <button class="btn btn-primary btn-lg" id="quizBackBtn" style="width:100%;">🏠 بازگشت به منوی آزمون</button>
      ${quizState.wrongWords.length ? `<button class="btn btn-danger btn-lg" id="quizRetryWrongBtn" style="width:100%;">🔄 آزمون مجدد کلمات اشتباه</button>` : ''}
    </div>`;
        wireGermanSpeakButtons(report);
        document.getElementById('quizBackBtn').addEventListener('click', backToQuizHome);
        const retryBtn = document.getElementById('quizRetryWrongBtn');
        if (retryBtn) {
            retryBtn.addEventListener('click', () => {
                const wrongWords = quizState.wrongWords;
                if (wrongWords.length < 2) { toast('برای آزمون مجدد حداقل ۲ کلمه لازمه', 'warning'); return; }
                quizState.mode = 'mean';
                quizState.questions = [];
                quizState.index = 0;
                quizState.correct = 0;
                quizState.wrong = 0;
                quizState.wrongWords = [];
                quizState.startedAt = Date.now();
                wrongWords.forEach(w => {
                    const all = getWords();
                    const extra = all.filter(x => x.id !== w.id).map(x => x.fa);
                    const opts = shuffle([w.fa, ...shuffle(extra).slice(0, 3)]);
                    quizState.questions.push({ type: 'mean', word: w, correct: w.fa, options: opts, dir: 'de-fa' });
                });
                quizState.questions = shuffle(quizState.questions);
                document.getElementById('quizReport').classList.add('hidden');
                document.getElementById('quizSession').classList.remove('hidden');
                document.getElementById('quizSession').classList.add('quiz-question-fullscreen');
                renderQuizQuestionNew();
            });
        }
        renderAll(); populateLessonTargets(); updateReviewBanner();
    }

    function backToQuizHome() {
        quizState.mode = null;
        quizState.questions = [];
        quizState.index = 0;
        quizState.correct = 0;
        quizState.wrong = 0;
        quizState.wrongWords = [];
        document.getElementById('quizReport').classList.add('hidden');
        document.getElementById('quizSession').classList.add('hidden');
        document.getElementById('quizSession').classList.remove('quiz-question-fullscreen');
        document.getElementById('quizHome').classList.remove('hidden');
        renderQuizHome();
    }

    // ═══════════════════════════════════════════════════════════════════
    // GRAMMAR (آکاردئون)
    // ═══════════════════════════════════════════════════════════════════
    function renderGrammar() {
        const cont = document.getElementById('grammarList');
        if (!cont) return;
        const grammar = getGrammar();
        if (!grammar.length) {
            cont.innerHTML = `<div class="empty">هنوز گرامری برای این درس ثبت نشده</div>`;
            return;
        }
        const lesson = getLesson();
        const lessonId = lesson ? lesson.id : 'default';
        const seenCount = grammar.filter(g => grammarSeen[lessonId + '_' + g.id]).length;
        const progressPct = grammar.length ? Math.round((seenCount / grammar.length) * 100) : 0;

        let html = `<div class="grammar-progress-wrap">
      <div class="grammar-progress-label">
        <span>📘 پیشرفت مطالعه گرامر</span>
        <span>${seenCount} / ${grammar.length} (${progressPct}%)</span>
      </div>
      <div class="grammar-progress-bar"><div class="grammar-progress-fill" style="width:${progressPct}%"></div></div>
    </div>`;

        html += `<div class="grammar-accordion">`;
        grammar.forEach(g => {
            const isExpanded = grammarExpanded[lessonId + '_' + g.id] === true;
            const isSeen = grammarSeen[lessonId + '_' + g.id] === true;
            html += `<div class="grammar-accordion-item ${isExpanded ? 'expanded' : ''}" data-grammar-id="${g.id}">
        <div class="grammar-accordion-header" data-toggle-grammar="${g.id}">
          <span class="grammar-priority-badge">${g.priority || 1}</span>
          <h4 class="grammar-accordion-title">${formatBidiInline(g.title)}</h4>
          ${isSeen ? '<span class="grammar-seen-badge">✅</span>' : ''}
          <span class="grammar-accordion-arrow">${isExpanded ? '▲' : '▼'}</span>
        </div>
        <div class="grammar-accordion-body">
          <div class="grammar-explanation">${formatBidiProse(g.explanation || '')}</div>
          ${(g.rules && g.rules.length) ? `
            <div class="grammar-section">
              <div class="grammar-section-title">📌 قوانین</div>
              <ul class="grammar-rules">${g.rules.map(r => `<li>${formatBidi(r)}</li>`).join('')}</ul>
            </div>` : ''}
          ${(g.examples && g.examples.length) ? `
            <div class="grammar-section">
              <div class="grammar-section-title">💬 مثال‌ها</div>
              <div class="grammar-examples">
                ${g.examples.map(ex => `
                  <div class="grammar-example">
                    ${renderSentenceWithAudio(ex.de, ex.fa, ex.audio || '', {
                        className: 'grammar-ex',
                        sentenceObj: ex,
                        itemType: 'example',
                        sourceLabel: 'گرامر: ' + (g.title || ''),
                        lessonId: lesson?.id || '',
                        lessonTitle: lesson?.title || ''
                    })}
                  </div>`).join('')}
              </div>
            </div>` : ''}
          ${(g.commonMistakes && g.commonMistakes.length) ? `
            <div class="grammar-section">
              <div class="grammar-section-title">⚠️ اشتباهات رایج</div>
              <ul class="grammar-mistakes">${g.commonMistakes.map(m => `<li class="grammar-mistake-item">${formatBidi(m)}</li>`).join('')}</ul>
            </div>` : ''}
          ${(() => {
            const linkedEx = (lesson && Array.isArray(lesson.exercises)) ? lesson.exercises.filter(ex => ex && ex.grammarId === g.id) : [];
            if (!linkedEx.length) return '';
            return `<div class="grammar-section">
              <div class="grammar-section-title">✍️ تمرین‌های مرتبط (${linkedEx.length})</div>
              <div class="grammar-exercises-list">${linkedEx.map(ex => {
                const qp = formatQuizPrompt(ex.question || '');
                return `<div class="grammar-ex-card">
                  <div class="grammar-ex-q-row">
                    <div class="grammar-ex-q" dir="ltr">${esc(qp.main)}</div>
                    ${qp.hint ? `<span class="grammar-ex-hint" dir="auto">${formatBidiInline(qp.hint)}</span>` : ''}
                  </div>
                  ${ex.answer ? `<div class="grammar-ex-a">✅ پاسخ: <bdi class="de-inline" dir="ltr">${esc(ex.answer)}</bdi></div>` : ''}
                  ${ex.explanation ? `<div class="grammar-ex-exp bidi-box-row"><span class="bidi-box-icon" aria-hidden="true">💡</span><div class="bidi-box-body">${formatBidiProse(ex.explanation)}</div></div>` : ''}
                </div>`;
              }).join('')}</div>
            </div>`;
          })()}
          <button class="btn btn-sm btn-success grammar-mark-seen" data-mark-seen="${g.id}">${isSeen ? '✅ دیده شد' : '👁 علامت‌گذاری به‌عنوان دیده‌شده'}</button>
        </div>
      </div>`;
        });
        html += `</div>`;
        cont.innerHTML = html;

        cont.querySelectorAll('[data-toggle-grammar]').forEach(el => {
            el.addEventListener('click', () => {
                const gid = el.dataset.toggleGrammar;
                const key = lessonId + '_' + gid;
                grammarExpanded[key] = !grammarExpanded[key];
                renderGrammar();
            });
        });
        cont.querySelectorAll('[data-mark-seen]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const gid = btn.dataset.markSeen;
                const key = lessonId + '_' + gid;
                grammarSeen[key] = true;
                try { localStorage.setItem(GRAMMAR_SEEN_KEY, JSON.stringify(grammarSeen)); } catch (e) { }
                renderGrammar();
                toast('✅ گرامر به‌عنوان دیده‌شده علامت‌گذاری شد', 'success');
            });
        });
        wireGermanSpeakButtons(cont);
        wireSentenceAudio(cont);
        wireClickableWords(cont);
    }

    // ═══════════════════════════════════════════════════════════════════
    // VERBS (با حداقل ۲ مثال برای هر فعل + ❤️⭐🔥)
    // ═══════════════════════════════════════════════════════════════════
    function normalizeVerbSentenceKey(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/[.,!?;:()"'«»„“”\[\]{}–—\-]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function escapeRegexForVerb(str) {
        return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function extractVerbMatchTerms(infinitive, formsObj, pastObj, perfectStr) {
        const terms = new Set();
        const addToken = raw => {
            if (!raw) return;
            String(raw).split(/[\s/,;|]+/).forEach(part => {
                const t = part.toLowerCase().replace(/[.,!?;:()"'«»„“”\[\]{}()]/g, '').trim();
                if (t.length >= 3 && !['ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'der', 'die', 'das', 'ein', 'eine', 'und', 'oder', 'nicht', 'sich', 'hat', 'ist', 'bin', 'bist', 'sind', 'seid', 'habe', 'hast', 'haben', 'habt'].includes(t)) {
                    terms.add(t);
                }
            });
        };
        addToken(infinitive);
        if (formsObj && typeof formsObj === 'object') {
            Object.values(formsObj).forEach(addToken);
        }
        if (pastObj && typeof pastObj === 'object') {
            Object.values(pastObj).forEach(addToken);
        }
        if (perfectStr) {
            const pParts = String(perfectStr).trim().split(/\s+/);
            if (pParts.length) addToken(pParts[pParts.length - 1]);
        }
        // Add regular verb stem for matching conjugated forms in lesson sentences
        const cleanInf = String(infinitive || '').toLowerCase().replace(/[^a-zäöüß]/g, '').trim();
        if (cleanInf.length >= 4 && /en$/.test(cleanInf)) {
            const stem = cleanInf.slice(0, -2);
            if (stem.length >= 3) {
                terms.add(stem + 'e');
                terms.add(stem + 'st');
                terms.add(stem + 't');
                terms.add(stem + 'et');
            }
        }
        return Array.from(terms);
    }

    function sentenceMatchesVerbTerms(sentenceDe, terms) {
        if (!sentenceDe || !terms.length) return false;
        const low = String(sentenceDe).toLowerCase();
        return terms.some(term => {
            try {
                const re = new RegExp(`(?:^|[^a-zäöüß])${escapeRegexForVerb(term)}(?:$|[^a-zäöüß])`, 'i');
                return re.test(low);
            } catch (e) {
                return low.includes(term);
            }
        });
    }

    function buildConjugatedVerbFallback(pronoun, rawForm, infinitive, faMeaning, variant) {
        const capPronoun = pronoun ? (pronoun.charAt(0).toUpperCase() + pronoun.slice(1)) : 'Ich';
        const form = String(rawForm || '').trim();
        const cleanInf = String(infinitive || '').trim();
        const meaningLabel = faMeaning ? ` (${faMeaning})` : '';
        if (form) {
            const tokens = form.split(/\s+/).filter(Boolean);
            if (tokens.length >= 2) {
                const head = tokens[0];
                const tail = tokens.slice(1).join(' ');
                if (variant === 'first') {
                    return { de: `${capPronoun} ${head} heute ${tail}.`, fa: `مثال کاربردی${meaningLabel} — حال ساده` };
                }
                return { de: `Wann ${head} ${pronoun.toLowerCase()} ${tail}?`, fa: `پرسش تمرینی${meaningLabel}` };
            }
            if (variant === 'first') {
                return { de: `${capPronoun} ${form} heute gern.`, fa: `مثال کاربردی${meaningLabel} — حال ساده` };
            }
            return { de: `${capPronoun} ${form} oft.`, fa: `مثال کاربردی${meaningLabel} — تمرین جمله` };
        }
        if (variant === 'first') {
            return { de: `Wir möchten heute ${cleanInf}.`, fa: `ما امروز می‌خواهیم ${faMeaning || cleanInf}.` };
        }
        return { de: `Kannst du das bitte ${cleanInf}?`, fa: `آیا می‌توانی لطفاً آن را ${faMeaning || cleanInf}؟` };
    }

    function collectVerbExamples(opts, lesson) {
        const results = [];
        const seen = new Set();
        const pushEx = (de, fa, audio, extra) => {
            const cleanDe = String(de || '').trim();
            if (!cleanDe) return;
            const key = normalizeVerbSentenceKey(cleanDe);
            if (!key || seen.has(key)) return;
            seen.add(key);
            results.push({
                de: cleanDe,
                fa: String(fa || '').trim(),
                audio: String(audio || '').trim(),
                isFallback: !!(extra && extra.isFallback)
            });
        };

        const w = opts.wordObj || null;
        const v = opts.extraObj || null;
        const infinitive = String(opts.infinitive || '').trim();
        const faMeaning = String(opts.fa || '').trim();
        const forms = opts.forms || {};
        const past = opts.past || {};
        const perfect = String(opts.perfect || '').trim();

        // 1) Own explicit examples from word object
        if (w) {
            if (w.ex) pushEx(w.ex, w.exMean || '', w.exAudio || '');
            if (Array.isArray(w.contextExamples)) {
                w.contextExamples.forEach(cx => { if (cx && cx.de) pushEx(cx.de, cx.fa || '', cx.audio || cx.audioUrl || ''); });
            }
            if (Array.isArray(w.extraExamples)) {
                w.extraExamples.forEach(ex => {
                    if (typeof ex === 'string') pushEx(ex, '', '');
                    else if (ex && ex.de) pushEx(ex.de, ex.fa || '', ex.audio || ex.audioUrl || '');
                });
            }
        }

        // 2) Own explicit examples from extraVerb object
        if (v) {
            if (Array.isArray(v.examples)) {
                v.examples.forEach(ex => {
                    if (typeof ex === 'string') pushEx(ex, '', '');
                    else if (ex && ex.de) pushEx(ex.de, ex.fa || '', ex.audio || ex.audioUrl || '');
                });
            }
            if (v.example) {
                if (typeof v.example === 'string') pushEx(v.example, '', '');
                else if (v.example.de) pushEx(v.example.de, v.example.fa || '', v.example.audio || '');
            }
        }

        // 3) Search matching real sentences across the lesson (all when collectAll=true, or until 2 for card preview)
        const collectAll = !!opts.collectAll;
        const targetLessonCount = collectAll ? 25 : 2;
        if (results.length < targetLessonCount && lesson) {
            const terms = extractVerbMatchTerms(infinitive, forms, past, perfect);
            if (terms.length) {
                // Other words' examples in the same lesson
                (lesson.words || []).forEach(ow => {
                    if (results.length >= targetLessonCount) return;
                    if (w && ow.id === w.id) return;
                    if (ow.ex && sentenceMatchesVerbTerms(ow.ex, terms)) {
                        pushEx(ow.ex, ow.exMean || '', ow.exAudio || '');
                    }
                    (ow.extraExamples || []).forEach(ex => {
                        if (results.length >= targetLessonCount) return;
                        const de = typeof ex === 'string' ? ex : (ex && ex.de);
                        const fa = typeof ex === 'string' ? '' : (ex && ex.fa);
                        const au = typeof ex === 'string' ? '' : (ex && (ex.audio || ex.audioUrl));
                        if (de && sentenceMatchesVerbTerms(de, terms)) pushEx(de, fa, au);
                    });
                });

                // Stories, dialogues, letters, chats
                const contentGroups = [lesson.stories, lesson.dialogues, lesson.letters, lesson.chats];
                contentGroups.forEach(group => {
                    if (results.length >= targetLessonCount || !Array.isArray(group)) return;
                    group.forEach(item => {
                        if (results.length >= targetLessonCount || !item) return;
                        const sents = Array.isArray(item.sentences) ? item.sentences : [];
                        sents.forEach(sent => {
                            if (results.length >= targetLessonCount || !sent || !sent.de) return;
                            if (sentenceMatchesVerbTerms(sent.de, terms)) {
                                pushEx(sent.de, sent.fa || '', sent.audio || sent.audioUrl || '');
                            }
                        });
                    });
                });

                // Grammar examples
                if (results.length < targetLessonCount && Array.isArray(lesson.grammar)) {
                    lesson.grammar.forEach(g => {
                        if (results.length >= targetLessonCount || !g) return;
                        (g.examples || []).forEach(ex => {
                            if (results.length >= targetLessonCount) return;
                            const de = typeof ex === 'string' ? ex : (ex && ex.de);
                            const fa = typeof ex === 'string' ? '' : (ex && ex.fa);
                            const au = typeof ex === 'string' ? '' : (ex && (ex.audio || ex.audioUrl));
                            if (de && sentenceMatchesVerbTerms(de, terms)) pushEx(de, fa, au);
                        });
                    });
                }
            }
        }

        // 4) Guarantee at least 2 clean examples with natural German fallback sentences
        if (results.length < 2) {
            if (perfect) {
                const pClean = perfect.trim();
                if (!/^(ich|du|er|sie|es|wir|ihr)\b/i.test(pClean)) {
                    const auxMatch = pClean.match(/^(hat|ist|haben|sind)\s+(.+)$/i);
                    if (auxMatch) {
                        const aux = auxMatch[1].toLowerCase();
                        const part = auxMatch[2];
                        const isSein = (aux === 'ist' || aux === 'sind');
                        const perfSentence = isSein ? `Gestern bin ich ${part}.` : `Gestern habe ich das ${part}.`;
                        pushEx(perfSentence, `دیروز${faMeaning ? ` (${faMeaning})` : ''} — ماضی نقلی`, '', { isFallback: true });
                    } else {
                        pushEx(`Gestern habe ich ${pClean}.`, `دیروز${faMeaning ? ` (${faMeaning})` : ''} — ماضی نقلی`, '', { isFallback: true });
                    }
                }
            }
        }
        if (results.length < 2) {
            const firstFallback = buildConjugatedVerbFallback('Ich', forms['ich'], infinitive, faMeaning, 'first');
            pushEx(firstFallback.de, firstFallback.fa, '', { isFallback: true });
        }
        if (results.length < 2) {
            const secondForm = forms['du'] || forms['er/sie/es'] || forms['wir'] || '';
            const secondPronoun = forms['du'] ? 'du' : (forms['er/sie/es'] ? 'Er' : (forms['wir'] ? 'Wir' : 'Ich'));
            const secondFallback = buildConjugatedVerbFallback(secondPronoun, secondForm, infinitive, faMeaning, forms['du'] ? 'second' : 'first');
            pushEx(secondFallback.de, secondFallback.fa, '', { isFallback: true });
        }
        if (results.length < 2) {
            pushEx(`Wir üben heute das Verb „${infinitive}“.`, `امروز فعل «${infinitive}»${faMeaning ? ` (${faMeaning})` : ''} را تمرین می‌کنیم.`, '', { isFallback: true });
        }

        return results;
    }

    function renderVerbExamplesBlock(examples, sourceLabel, totalCount, verbIdx) {
        if (!examples || !examples.length) return '';
        const visible = examples.slice(0, 2);
        const total = Math.max(Number(totalCount) || 0, examples.length);
        const moreCount = total - visible.length;
        const renderOne = ex => `<div class="verb-example ${ex.isFallback ? 'is-practice-example' : ''}">${renderSentenceWithAudio(ex.de, ex.fa || '', ex.audio || '', {
            className: 'verb-example-inner',
            showMarks: false,
            itemType: 'example',
            sourceLabel: sourceLabel
        })}</div>`;
        const footerBtn = (verbIdx !== undefined && verbIdx !== null)
            ? `<button type="button" class="verb-open-full-btn" data-verb-open="${verbIdx}">
                <span>مشاهده توضیحات کامل و همه مثال‌ها${moreCount > 0 ? ` (+${moreCount} دیگر)` : ''}</span>
                <span aria-hidden="true">←</span>
              </button>`
            : '';
        return `<div class="verb-examples-section">
          <div class="verb-examples-label">💬 مثال‌ها (${visible.length}${moreCount > 0 ? ` از ${total}` : ''})</div>
          <div class="verb-examples-list">${visible.map(renderOne).join('')}</div>
          ${footerBtn}
        </div>`;
    }

    function openVerbView(entry) {
        if (!entry) return;
        const modal = document.getElementById('wordViewModal');
        const content = document.getElementById('wordViewContent');
        if (!modal || !content) return;

        const lesson = getLesson();
        const w = entry.wordObj || null;
        const v = entry.extraObj || null;
        const infinitive = String(entry.infinitive || (w && w.de) || (v && (v.infinitive || v.verb)) || '').trim();
        const faRaw = String(entry.fa || (w && w.fa) || (v && v.fa) || '').trim();
        const presentConj = entry.presentConj || {};
        const pastConj = entry.pastConj || {};
        const perfect = String((v && v.perfect) || (w && w.forms && w.forms.perfect) || entry.perfect || '').trim();
        const typeMap = { strong: 'بی‌قاعده (strong)', weak: 'باقاعده (weak)', mixed: 'ترکیبی (mixed)', irregular: 'بی‌قاعده' };
        const formsOrder = [
            { key: 'ich', label: 'ich' },
            { key: 'du', label: 'du' },
            { key: 'er/sie/es', label: 'er / sie / es' },
            { key: 'wir', label: 'wir' },
            { key: 'ihr', label: 'ihr' },
            { key: 'sie/Sie', label: 'sie / Sie' }
        ];
        const extraFormLabels = { present: 'حال', past: 'گذشته', perfect: 'ماضی نقلی', future: 'آینده', imperative: 'امری', participle: 'اسم مفعول' };

        const allExamples = collectVerbExamples({
            infinitive: infinitive,
            fa: faRaw,
            forms: presentConj,
            past: pastConj,
            perfect: perfect,
            wordObj: w,
            extraObj: v,
            collectAll: true
        }, lesson);

        const meaningSourceObj = Object.assign({}, v || {}, w || {}, { fa: faRaw });
        const hasPresent = formsOrder.some(f => presentConj[f.key] && String(presentConj[f.key]).trim());
        const hasPast = formsOrder.some(f => pastConj[f.key] && String(pastConj[f.key]).trim());
        const extraFormKeys = Object.keys(presentConj).filter(k =>
            !formsOrder.some(f => f.key === k) &&
            presentConj[k] &&
            typeof presentConj[k] !== 'object' &&
            String(presentConj[k]).trim()
        );

        const collocations = [].concat((w && Array.isArray(w.collocations)) ? w.collocations : [], (v && Array.isArray(v.collocations)) ? v.collocations : []);
        const synonyms = Array.from(new Set([].concat((w && Array.isArray(w.synonyms)) ? w.synonyms : [], (v && Array.isArray(v.synonyms)) ? v.synonyms : [])));
        const related = Array.from(new Set([].concat((w && Array.isArray(w.related)) ? w.related : [], (v && Array.isArray(v.related)) ? v.related : [])));
        const commonMistakes = Array.from(new Set([].concat((w && Array.isArray(w.commonMistakes)) ? w.commonMistakes : [], (v && Array.isArray(v.commonMistakes)) ? v.commonMistakes : [])));
        const allNotesList = [];
        const addNoteText = txt => {
            const clean = String(txt || '').trim();
            if (clean && !allNotesList.includes(clean)) allNotesList.push(clean);
        };
        if (v && v.explanation) addNoteText(v.explanation);
        if (v && v.description) addNoteText(v.description);
        if (v && v.note) addNoteText(v.note);
        if (w && w.note) addNoteText(w.note);
        if (v && Array.isArray(v.notes)) v.notes.forEach(addNoteText);
        if (w && Array.isArray(w.notes)) w.notes.forEach(addNoteText);

        const st = w ? normalizeStatus(w) : null;
        const srs = w ? ensureSrs(w) : null;
        const statusLabels = { new: 'جدید ⚪', learning: 'در یادگیری 🟡', good: 'مسلط 🟢', bad: 'بلد نیستم ❌' };
        const saveItemPayload = w
            ? { type: 'word', refId: w.id, de: infinitive }
            : { type: 'word', refId: 'verb_' + normalizeVerbSentenceKey(infinitive), de: infinitive };
        const vvBmInfo = getBookmarkInfoForItem(saveItemPayload, activeWordFolderFilter);
        const folderCount = vvBmInfo.count;

        let html = `
    <button class="word-view-close" id="vvClose">✕</button>
    ${w ? `<button class="word-view-edit-btn" id="vvEdit">✏️ ادیت</button>
    <button class="word-view-delete-btn" id="vvDelete">🗑 حذف</button>` : ''}
    <div class="word-view-header">
      <span class="word-view-art art-verb">Verb</span>
      <span class="word-view-de">${esc(infinitive)}</span>
      ${germanSpeakBtn(infinitive, { size: 'md', title: 'پخش مصدر' })}
    </div>
    ${w && w.ipa ? `<div class="word-view-ipa">🔊 ${esc(w.ipa)}</div>` : ''}
    ${renderAllWordMeaningsHtml(meaningSourceObj)}
    ${((v && (v.type || v.isSeparable !== undefined || v.perfect)) || (w && (w.difficulty || (Array.isArray(w.tags) && w.tags.length))) || perfect) ? `
      <div class="wv-meta-row">
        ${v && v.type ? `<span class="verb-meta-badge type-${esc(String(v.type).toLowerCase())}">${esc(typeMap[v.type] || v.type)}</span>` : ''}
        ${v && v.isSeparable === true ? `<span class="verb-meta-badge separable">✂️ جداشدنی</span>` : ''}
        ${v && v.isSeparable === false ? `<span class="verb-meta-badge">غیرجداشدنی</span>` : ''}
        ${perfect ? `<span class="verb-meta-badge perfect">Perfekt: ${esc(perfect)} ${germanSpeakBtn(perfect, { size: 'xs', title: 'پخش ماضی نقلی' })}</span>` : ''}
        ${w && w.difficulty ? `<span class="wv-meta-chip difficulty">سطح ${esc(w.difficulty)}</span>` : ''}
        ${w && Array.isArray(w.tags) ? w.tags.map(t => `<span class="wv-meta-chip tag">#${esc(t)}</span>`).join('') : ''}
      </div>` : ''}
    <div class="word-view-actions-row">
      <button class="btn btn-sm btn-primary" id="vvSpeak">🔊 تلفظ</button>
      ${w ? `
        <button class="btn btn-sm ${w.heart ? 'btn-heart' : ''}" id="vvHeart" style="${w.heart ? 'background:var(--heart-color);color:#fff;' : ''}">${w.heart ? '❤️' : '🤍'} موردعلاقه</button>
        <button class="btn btn-sm ${w.star ? 'btn-star' : ''}" id="vvStar" style="${w.star ? 'background:var(--warning);color:#000;' : ''}">${w.star ? '⭐' : '☆'} مهم</button>
        <button class="btn btn-sm ${w.fire ? 'btn-fire' : ''}" id="vvFire" style="${w.fire ? 'background:var(--fire-color);color:#fff;' : ''}">🔥 خیلی مهم</button>
        <span class="btn btn-sm" style="background:${st === 'good' ? 'var(--accent)' : st === 'learning' ? 'var(--warning)' : st === 'bad' ? 'var(--danger)' : 'var(--bg-3)'};color:${st === 'new' ? 'var(--text)' : st === 'learning' ? '#1a1408' : '#fff'};border:${st === 'new' ? '1px solid var(--border-strong)' : 'none'};cursor:default;">${statusLabels[st] || st}</span>
        <span class="btn btn-sm" style="background:var(--bg-3);cursor:default;">📦 جعبه ${srs.box}</span>
      ` : ''}
    </div>
    <div class="word-view-media-row">
      <button class="btn btn-sm wv-save-btn${folderCount > 0 ? ' has-folders' : ''}" id="vvFolder" title="${esc(vvBmInfo.title)}"${vvBmInfo.styleAttr}>${bookmarkIconSvg(folderCount > 0, 15)} ذخیره (${folderCount})</button>
      ${w ? `<button class="btn btn-sm" id="vvAddVideo" style="background:var(--info);color:#fff;">🎬 ویدیو (${(w.videos || []).length})</button>
      <button class="btn btn-sm" id="vvAddAudio" style="background:var(--purple);color:#fff;">🎙 آدیو (${(w.audios || []).length})</button>` : ''}
    </div>`;

        if (hasPresent) {
            html += `<div class="word-view-section">
      <h4>🔤 صرف در حال ساده (Präsens)</h4>
      <div class="verb-conj-grid vv-conj-grid">
        ${formsOrder.filter(f => presentConj[f.key] && String(presentConj[f.key]).trim()).map(f => `
          <div class="verb-conj-cell">
            <span class="verb-pronoun">${esc(f.label)}</span>
            <span class="verb-form">${esc(presentConj[f.key])}</span>
            ${germanSpeakBtn(presentConj[f.key], { size: 'xs', title: 'پخش' })}
          </div>`).join('')}
      </div>
    </div>`;
        }

        if (hasPast) {
            html += `<div class="word-view-section" style="border-right-color:var(--purple);">
      <h4>⏪ صرف در گذشته ساده (Präteritum)</h4>
      <div class="verb-conj-grid vv-conj-grid">
        ${formsOrder.filter(f => pastConj[f.key] && String(pastConj[f.key]).trim()).map(f => `
          <div class="verb-conj-cell">
            <span class="verb-pronoun">${esc(f.label)}</span>
            <span class="verb-form">${esc(pastConj[f.key])}</span>
            ${germanSpeakBtn(pastConj[f.key], { size: 'xs', title: 'پخش' })}
          </div>`).join('')}
      </div>
    </div>`;
        }

        if (extraFormKeys.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--info);">
      <h4>📌 سایر شکل‌های فعل</h4>
      <div class="conjugation-grid">
        ${extraFormKeys.map(k => `<div class="conj-row"><span class="conj-label">${esc(extraFormLabels[k] || k)}</span><span class="conj-value">${esc(presentConj[k])}${germanSpeakBtn(presentConj[k], { size: 'sm', title: 'پخش' })}</span></div>`).join('')}
      </div>
    </div>`;
        }

        if (allExamples.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--warning);">
      <h4>💬 همه مثال‌ها (${allExamples.length})</h4>
      <div class="extra-examples-list">
        ${allExamples.map(ex => `<div class="extra-example-item ${ex.isFallback ? 'is-practice-example' : ''}">
          ${renderSentenceWithAudio(ex.de, ex.fa || '', ex.audio || '', {
              className: 'wv-example',
              showMarks: false,
              itemType: 'example',
              sourceLabel: 'فعل: ' + infinitive
          })}
        </div>`).join('')}
      </div>
    </div>`;
        }

        if (allNotesList.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--info);">
      <h4>📝 توضیحات و نکات (${allNotesList.length})</h4>
      <div class="notes-inline-list">
        ${allNotesList.map(n => `<div class="note-inline-item">${formatBidiProse(n)}</div>`).join('')}
      </div>
    </div>`;
        }

        if (collocations.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--info);">
      <h4>🔗 ترکیب‌های رایج</h4>
      <div class="chips-list">${collocations.map(c => {
          const de = c.de || c;
          return `<span class="chip collocation">${esc(de)}${c.fa ? ' — ' + esc(c.fa) : ''}${germanSpeakBtn(de, { size: 'xs', title: 'پخش' })}</span>`;
      }).join('')}</div>
    </div>`;
        }

        if (synonyms.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--accent);">
      <h4>🔗 مترادف‌ها</h4>
      <div class="chips-list">${synonyms.map(s => `<span class="chip synonym">${esc(s)}${germanSpeakBtn(s, { size: 'xs', title: 'پخش' })}</span>`).join('')}</div>
    </div>`;
        }

        if (related.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--purple);">
      <h4>📎 کلمات مرتبط</h4>
      <div class="chips-list">${related.map(s => `<span class="chip related">${esc(s)}${germanSpeakBtn(s, { size: 'xs', title: 'پخش' })}</span>`).join('')}</div>
    </div>`;
        }

        if (commonMistakes.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--danger);">
      <h4>⚠️ اشتباهات رایج</h4>
      <div class="notes-inline-list">${commonMistakes.map(m => `<div class="note-inline-item mistake-item">${formatBidi(m)}</div>`).join('')}</div>
    </div>`;
        }

        content.innerHTML = html;
        modal.classList.add('active');
        syncBodyScrollLock();

        const closeModal = () => {
            modal.classList.remove('active');
            syncBodyScrollLock();
        };
        document.getElementById('vvClose')?.addEventListener('click', closeModal);
        document.getElementById('vvSpeak')?.addEventListener('click', () => speakTTS(infinitive));
        if (w) {
            document.getElementById('vvEdit')?.addEventListener('click', () => {
                closeModal();
                openWordEdit(w.id);
            });
            document.getElementById('vvDelete')?.addEventListener('click', async () => {
                if (!(await appConfirm(`حذف «${w.de}»؟`))) return;
                const l = getLesson();
                l.words = l.words.filter(x => x.id !== w.id);
                save();
                closeModal();
                renderAll(); populateLessonTargets();
                toast('حذف شد', 'success');
            });
            document.getElementById('vvHeart')?.addEventListener('click', () => {
                toggleHeart(w.id);
                renderVerbsTab();
                openVerbView(entry);
            });
            document.getElementById('vvStar')?.addEventListener('click', () => {
                toggleStar(w.id);
                renderVerbsTab();
                openVerbView(entry);
            });
            document.getElementById('vvFire')?.addEventListener('click', () => {
                toggleFire(w.id);
                renderVerbsTab();
                openVerbView(entry);
            });
            document.getElementById('vvAddVideo')?.addEventListener('click', () => {
                closeModal();
                openWordMediaModal(w.id, 'video');
            });
            document.getElementById('vvAddAudio')?.addEventListener('click', () => {
                closeModal();
                openWordMediaModal(w.id, 'audio');
            });
        }
        document.getElementById('vvFolder')?.addEventListener('click', () => {
            const onSaved = () => {
                const btn = document.getElementById('vvFolder');
                const info = getBookmarkInfoForItem(saveItemPayload, activeWordFolderFilter);
                const fc = info.count;
                if (btn) {
                    btn.classList.toggle('has-folders', fc > 0);
                    applyBookmarkColorStyle(btn, info);
                    btn.innerHTML = `${bookmarkIconSvg(fc > 0, 15)} ذخیره (${fc})`;
                }
                renderWordTable();
                renderCards();
            };
            if (w) {
                openSaveSheetForWord(w, onSaved);
            } else {
                const lessonNow = getLesson();
                openSaveSheet({
                    type: 'word',
                    refId: saveItemPayload.refId,
                    bookId: state.activeBookId || '',
                    lessonId: lessonNow ? lessonNow.id : '',
                    lessonTitle: lessonNow ? lessonNow.title : '',
                    source: 'فعل' + (lessonNow ? ' · ' + lessonNow.title : ''),
                    de: infinitive,
                    fa: faRaw
                }, { onChange: onSaved });
            }
        });
        wireClickableWords(content);
        wireSentenceAudio(content);
        wireGermanSpeakButtons(content);
        if (autoPlayWord) setTimeout(() => speakTTS(infinitive), 200);
    }

    function renderVerbsTab() {
        const cont = document.getElementById('verbsList');
        if (!cont) return;
        const words = getWords();
        const verbWords = words.filter(w => w.art === 'Verb' || w.category === 'verb');
        const lesson = getLesson();
        const extraVerbs = (lesson && Array.isArray(lesson.verbs)) ? lesson.verbs : [];

        if (!verbWords.length && !extraVerbs.length) {
            cont.innerHTML = `<div class="empty">هنوز فعلی برای این درس ثبت نشده</div>`;
            return;
        }

        const formsOrder = [
            { key: 'ich', label: 'ich' },
            { key: 'du', label: 'du' },
            { key: 'er/sie/es', label: 'er / sie / es' },
            { key: 'wir', label: 'wir' },
            { key: 'ihr', label: 'ihr' },
            { key: 'sie/Sie', label: 'sie / Sie' }
        ];

        const extraByInf = new Map();
        extraVerbs.forEach(ev => {
            if (!ev) return;
            const key = normalizeVerbSentenceKey(ev.infinitive || ev.verb || '');
            if (key) extraByInf.set(key, ev);
        });
        const wordByInf = new Map();
        verbWords.forEach(vw => {
            const key = normalizeVerbSentenceKey(vw.de || '');
            if (key) wordByInf.set(key, vw);
        });

        let html = '';
        const verbEntries = [];
        const typeMap = { strong: 'بی‌قاعده (strong)', weak: 'باقاعده (weak)', mixed: 'ترکیبی (mixed)', irregular: 'بی‌قاعده' };
        const renderedExtraKeys = new Set();

        verbWords.forEach(w => {
            const wKey = normalizeVerbSentenceKey(w.de || '');
            const matchedExtra = extraByInf.get(wKey) || null;
            if (matchedExtra) renderedExtraKeys.add(wKey);
            const forms = (w.forms && Object.keys(w.forms).length) ? w.forms : ((matchedExtra && (matchedExtra.present || matchedExtra.conjugation)) || {});
            const pastConj = (matchedExtra && matchedExtra.past) || {};
            const hasForms = formsOrder.some(f => forms[f.key] && String(forms[f.key]).trim());
            const hasPast = formsOrder.some(f => pastConj[f.key] && String(pastConj[f.key]).trim());
            const markClass = w.fire ? 'card-fire-soft' : (w.star ? 'card-star-soft' : (w.heart ? 'card-heart-soft' : ''));
            const verbExamples = collectVerbExamples({
                infinitive: w.de,
                fa: w.fa,
                forms: forms,
                past: pastConj,
                perfect: (matchedExtra && matchedExtra.perfect) || '',
                wordObj: w,
                extraObj: matchedExtra,
                collectAll: true
            }, lesson);
            const idx = verbEntries.length;
            verbEntries.push({
                infinitive: w.de,
                fa: w.fa,
                presentConj: forms,
                pastConj: pastConj,
                perfect: (matchedExtra && matchedExtra.perfect) || '',
                wordObj: w,
                extraObj: matchedExtra
            });

            html += `<div class="verb-card verb-card-clickable ${markClass}" data-verb-id="${w.id}" data-verb-idx="${idx}" title="برای مشاهده توضیحات کامل و همه مثال‌ها کلیک کنید">
        <div class="verb-card-header">
          <span class="verb-word">${esc(w.de)}</span>
          ${germanSpeakBtn(w.de, { size: 'sm', title: 'پخش مصدر' })}
          <span class="verb-meaning">${esc(w.fa)}</span>
          <div class="verb-actions">
            <button class="word-mark-btn-lg ${w.heart ? 'active-heart' : ''}" data-verb-heart="${w.id}" title="موردعلاقه">${w.heart ? '❤️' : '🤍'}</button>
            <button class="word-mark-btn-lg ${w.star ? 'active-star' : ''}" data-verb-star="${w.id}" title="مهم">${w.star ? '⭐' : '☆'}</button>
            <button class="word-mark-btn-lg ${w.fire ? 'active-fire' : ''}" data-verb-fire="${w.id}" title="خیلی مهم">🔥</button>
          </div>
        </div>`;
            if (matchedExtra && (matchedExtra.type || matchedExtra.isSeparable !== undefined || matchedExtra.perfect)) {
                const typeCls = matchedExtra.type ? `type-${esc(String(matchedExtra.type).toLowerCase())}` : '';
                html += `<div class="verb-badges-row">`;
                if (matchedExtra.type) html += `<span class="verb-meta-badge ${typeCls}">${esc(typeMap[matchedExtra.type] || matchedExtra.type)}</span>`;
                if (matchedExtra.isSeparable === true) html += `<span class="verb-meta-badge separable">✂️ جداشدنی</span>`;
                else if (matchedExtra.isSeparable === false) html += `<span class="verb-meta-badge">غیرجداشدنی</span>`;
                if (matchedExtra.perfect) html += `<span class="verb-meta-badge perfect">Perfekt: ${esc(matchedExtra.perfect)} ${germanSpeakBtn(matchedExtra.perfect, { size: 'xs', title: 'پخش ماضی نقلی' })}</span>`;
                html += `</div>`;
            }
            if (hasForms) {
                html += `<div class="verb-conj-grid">`;
                formsOrder.forEach(f => {
                    const val = forms[f.key];
                    if (val && String(val).trim()) {
                        html += `<div class="verb-conj-cell">
              <span class="verb-pronoun">${esc(f.label)}</span>
              <span class="verb-form">${esc(val)}</span>
              ${germanSpeakBtn(val, { size: 'xs', title: 'پخش' })}
            </div>`;
                    }
                });
                html += `</div>`;
            } else {
                html += `<div class="verb-no-conj">⚠️ صرف برای این فعل ثبت نشده است</div>`;
            }
            if (hasPast) {
                html += `<div class="verb-tense-title">Präteritum (گذشته ساده)</div><div class="verb-conj-grid">`;
                formsOrder.forEach(f => {
                    const val = pastConj[f.key];
                    if (val && String(val).trim()) {
                        html += `<div class="verb-conj-cell">
              <span class="verb-pronoun">${esc(f.label)}</span>
              <span class="verb-form">${esc(val)}</span>
              ${germanSpeakBtn(val, { size: 'xs', title: 'پخش' })}
            </div>`;
                    }
                });
                html += `</div>`;
            }
            html += renderVerbExamplesBlock(verbExamples, 'فعل: ' + (w.de || ''), verbExamples.length, idx);
            if (matchedExtra && matchedExtra.note) {
                html += `<div class="verb-note-box bidi-box-row"><span class="bidi-box-icon" aria-hidden="true">📝</span><div class="bidi-box-body">${formatBidiProse(matchedExtra.note)}</div></div>`;
            }
            html += `</div>`;
        });

        extraVerbs.forEach(v => {
            if (!v) return;
            const titleVerb = (v.infinitive || v.verb || '').toString().trim();
            if (!titleVerb) return;
            const vKey = normalizeVerbSentenceKey(titleVerb);
            if (renderedExtraKeys.has(vKey)) return; // Already merged into verbWords card
            const matchedWord = wordByInf.get(vKey) || null;
            const presentConj = v.present || v.conjugation || (matchedWord && matchedWord.forms) || {};
            const pastConj = v.past || {};
            const hasPresent = formsOrder.some(f => presentConj[f.key] && String(presentConj[f.key]).trim());
            const hasPast = formsOrder.some(f => pastConj[f.key] && String(pastConj[f.key]).trim());
            const typeCls = v.type ? `type-${esc(String(v.type).toLowerCase())}` : '';
            const verbExamples = collectVerbExamples({
                infinitive: titleVerb,
                fa: v.fa || (matchedWord && matchedWord.fa) || '',
                forms: presentConj,
                past: pastConj,
                perfect: v.perfect || '',
                wordObj: matchedWord,
                extraObj: v,
                collectAll: true
            }, lesson);
            const idx = verbEntries.length;
            verbEntries.push({
                infinitive: titleVerb,
                fa: v.fa || (matchedWord && matchedWord.fa) || '',
                presentConj: presentConj,
                pastConj: pastConj,
                perfect: v.perfect || '',
                wordObj: matchedWord,
                extraObj: v
            });

            html += `<div class="verb-card verb-card-clickable" data-verb-idx="${idx}" title="برای مشاهده توضیحات کامل و همه مثال‌ها کلیک کنید">
        <div class="verb-card-header">
          <span class="verb-word">${esc(titleVerb)}</span>
          ${germanSpeakBtn(titleVerb, { size: 'sm', title: 'پخش مصدر' })}
          <span class="verb-meaning">${esc(v.fa || (matchedWord && matchedWord.fa) || '')}</span>
        </div>`;
            if (v.type || v.isSeparable !== undefined || v.perfect) {
                html += `<div class="verb-badges-row">`;
                if (v.type) html += `<span class="verb-meta-badge ${typeCls}">${esc(typeMap[v.type] || v.type)}</span>`;
                if (v.isSeparable === true) html += `<span class="verb-meta-badge separable">✂️ جداشدنی</span>`;
                else if (v.isSeparable === false) html += `<span class="verb-meta-badge">غیرجداشدنی</span>`;
                if (v.perfect) html += `<span class="verb-meta-badge perfect">Perfekt: ${esc(v.perfect)} ${germanSpeakBtn(v.perfect, { size: 'xs', title: 'پخش ماضی نقلی' })}</span>`;
                html += `</div>`;
            }
            if (hasPresent) {
                html += `<div class="verb-tense-title">Präsens (حال ساده)</div><div class="verb-conj-grid">`;
                formsOrder.forEach(f => {
                    const val = presentConj[f.key];
                    if (val && String(val).trim()) {
                        html += `<div class="verb-conj-cell">
              <span class="verb-pronoun">${esc(f.label)}</span>
              <span class="verb-form">${esc(val)}</span>
              ${germanSpeakBtn(val, { size: 'xs', title: 'پخش' })}
            </div>`;
                    }
                });
                html += `</div>`;
            }
            if (hasPast) {
                html += `<div class="verb-tense-title">Präteritum (گذشته ساده)</div><div class="verb-conj-grid">`;
                formsOrder.forEach(f => {
                    const val = pastConj[f.key];
                    if (val && String(val).trim()) {
                        html += `<div class="verb-conj-cell">
              <span class="verb-pronoun">${esc(f.label)}</span>
              <span class="verb-form">${esc(val)}</span>
              ${germanSpeakBtn(val, { size: 'xs', title: 'پخش' })}
            </div>`;
                    }
                });
                html += `</div>`;
            }
            html += renderVerbExamplesBlock(verbExamples, 'فعل: ' + titleVerb, verbExamples.length, idx);
            if (v.note) {
                html += `<div class="verb-note-box bidi-box-row"><span class="bidi-box-icon" aria-hidden="true">📝</span><div class="bidi-box-body">${formatBidiProse(v.note)}</div></div>`;
            }
            html += `</div>`;
        });

        cont.innerHTML = html;
        wireGermanSpeakButtons(cont);
        wireSentenceAudio(cont);
        wireClickableWords(cont);

        cont.querySelectorAll('.verb-card[data-verb-idx]').forEach(card => {
            card.addEventListener('click', e => {
                if (e.target.closest('button, .german-speak-btn, .clickable-word, .sent-audio-btn, .sent-save-btn, .verb-actions, a, input, select, textarea')) return;
                const entry = verbEntries[Number(card.dataset.verbIdx)];
                if (entry) openVerbView(entry);
            });
        });
        cont.querySelectorAll('[data-verb-open]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const entry = verbEntries[Number(btn.dataset.verbOpen)];
                if (entry) openVerbView(entry);
            });
        });

        cont.querySelectorAll('[data-verb-heart]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                toggleHeart(btn.dataset.verbHeart);
                setTimeout(() => renderVerbsTab(), 50);
            });
        });
        cont.querySelectorAll('[data-verb-star]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                toggleStar(btn.dataset.verbStar);
                setTimeout(() => renderVerbsTab(), 50);
            });
        });
        cont.querySelectorAll('[data-verb-fire]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                toggleFire(btn.dataset.verbFire);
                setTimeout(() => renderVerbsTab(), 50);
            });
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // PLACEHOLDER — بخش‌های بعدی
    // ═══════════════════════════════════════════════════════════════════
    // ادامه در JS-4 (content, wordView, tooltip, sentence grammar)


    // file 3-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
    // ═══════════════════════════════════════════════════════════════════
    // SENTENCE WITH AUDIO (🔊 + 📖 Grammar/Word-by-Word + 🔖 Save/Actions Sheet)
    // ═══════════════════════════════════════════════════════════════════
    const _sentMetaRegistry = new Map();
    let _sentMetaSeq = 0;

    function registerSentenceMeta(meta) {
        const key = 'sm_' + (++_sentMetaSeq);
        if (_sentMetaRegistry.size > 2000) {
            const firstKey = _sentMetaRegistry.keys().next().value;
            if (firstKey) _sentMetaRegistry.delete(firstKey);
        }
        _sentMetaRegistry.set(key, meta);
        return key;
    }

    function sentenceHasRichGrammar(sent) {
        if (!sent || typeof sent !== 'object') return false;
        return (Array.isArray(sent.wordByWord) && sent.wordByWord.length > 0)
            || !!sent.structure
            || (Array.isArray(sent.grammarPoints) && sent.grammarPoints.length > 0)
            || !!sent.grammarLevel
            || !!sent.lessonIntroduced;
    }

    function _normalizeSentenceMatchText(str) {
        return String(str || '').trim().replace(/\s+/g, ' ').toLowerCase();
    }

    function _collectLessonAnalyzableSentences(l) {
        const all = [];
        if (!l) return all;
        (l.stories || []).forEach(s => (s.sentences || []).forEach(x => { if (x && x.de) all.push(x); }));
        (l.dialogues || []).forEach(d => (d.lines || []).forEach(x => { if (x && x.de) all.push(x); }));
        (l.chats || []).forEach(c => (c.lines || []).forEach(x => { if (x && x.de) all.push(x); }));
        (l.letters || []).forEach(lt => (lt.sentences || []).forEach(x => { if (x && x.de) all.push(x); }));
        (l.grammar || []).forEach(g => (g.examples || []).forEach(x => { if (x && x.de) all.push(x); }));
        (l.verbs || []).forEach(v => (v.examples || []).forEach(x => { if (x && typeof x === 'object' && x.de) all.push(x); }));
        (l.words || []).forEach(w => {
            if (w && w.ex && w.exAnalysis && typeof w.exAnalysis === 'object') {
                all.push({
                    id: w.id ? (w.id + '-ex') : '',
                    de: w.ex,
                    fa: w.exMean || '',
                    audio: w.exAudio || '',
                    ...w.exAnalysis
                });
            }
            if (w && Array.isArray(w.extraExamples)) {
                w.extraExamples.forEach(x => { if (x && typeof x === 'object' && x.de) all.push(x); });
            }
            if (w && Array.isArray(w.contextExamples)) {
                w.contextExamples.forEach(x => { if (x && typeof x === 'object' && x.de) all.push(x); });
            }
        });
        return all;
    }

    function findSentenceObjectForExplain(sentenceDe, providedObj, preferredLessonId) {
        if (providedObj && sentenceHasRichGrammar(providedObj)) {
            const book = getBook();
            let ownerLesson = null;
            if (book && providedObj.id) {
                ownerLesson = (book.lessons || []).find(l =>
                    _collectLessonAnalyzableSentences(l).some(x => x.id === providedObj.id)
                ) || null;
            }
            return { sentenceObj: providedObj, ownerLesson: ownerLesson || getLesson() };
        }

        const normDe = _normalizeSentenceMatchText(sentenceDe);
        const targetId = providedObj && providedObj.id ? String(providedObj.id) : '';
        const book = getBook();
        const activeLesson = getLesson();
        const orderedLessons = [];
        const seenLessons = new Set();
        const pushLesson = l => {
            if (l && l.id && !seenLessons.has(l.id)) {
                seenLessons.add(l.id);
                orderedLessons.push(l);
            }
        };
        if (book && preferredLessonId) {
            pushLesson((book.lessons || []).find(l => l.id === preferredLessonId));
        }
        pushLesson(activeLesson);
        if (book && Array.isArray(book.lessons)) {
            book.lessons.forEach(pushLesson);
        }

        let fallbackMatch = null;
        for (const l of orderedLessons) {
            const all = _collectLessonAnalyzableSentences(l);

            if (targetId) {
                const byId = all.find(x => x && x.id === targetId);
                if (byId && sentenceHasRichGrammar(byId)) return { sentenceObj: byId, ownerLesson: l };
                if (byId && !fallbackMatch) fallbackMatch = { sentenceObj: byId, ownerLesson: l };
            }
            if (normDe) {
                const richByDe = all.find(x => x && _normalizeSentenceMatchText(x.de) === normDe && sentenceHasRichGrammar(x));
                if (richByDe) return { sentenceObj: richByDe, ownerLesson: l };
                if (!fallbackMatch) {
                    const anyByDe = all.find(x => x && _normalizeSentenceMatchText(x.de) === normDe);
                    if (anyByDe) fallbackMatch = { sentenceObj: anyByDe, ownerLesson: l };
                }
            }
        }
        if (fallbackMatch) return fallbackMatch;
        return { sentenceObj: providedObj || null, ownerLesson: activeLesson };
    }

    function inferWordByWordType(item) {
        if (!item) return 'other';
        if (item.type) return item.type;
        const role = String(item.role || '').toLowerCase();
        if (!role) return 'other';
        if (/hilfsverb|modalverb|partizip|verb|فعل/.test(role)) return 'verb';
        if (/präfix|prefix|پیشوند/.test(role)) return 'prefix';
        if (/possessivartikel|artikel|حرف تعریف/.test(role)) return 'article';
        if (/pronomen|ضمیر/.test(role)) return 'pronoun';
        if (/präposition|preposition|حرف اضافه/.test(role)) return 'prep';
        if (/konjunktion|conjunction|حرف ربط/.test(role)) return 'conj';
        if (/adjektiv|adverb|صفت|قید/.test(role)) return 'adj';
        if (/nomen|substantiv|subjekt|objekt|اسم|فاعل|مفعول/.test(role)) return 'noun';
        return 'other';
    }

    function resolveGrammarById(gid, preferredLesson) {
        if (!gid) return null;
        if (preferredLesson && Array.isArray(preferredLesson.grammar)) {
            const hit = preferredLesson.grammar.find(g => g.id === gid);
            if (hit) return { grammar: hit, lesson: preferredLesson };
        }
        const activeLesson = getLesson();
        if (activeLesson && activeLesson !== preferredLesson && Array.isArray(activeLesson.grammar)) {
            const hit = activeLesson.grammar.find(g => g.id === gid);
            if (hit) return { grammar: hit, lesson: activeLesson };
        }
        const book = getBook();
        if (book && Array.isArray(book.lessons)) {
            for (const l of book.lessons) {
                if (Array.isArray(l.grammar)) {
                    const hit = l.grammar.find(g => g.id === gid);
                    if (hit) return { grammar: hit, lesson: l };
                }
            }
        }
        return null;
    }

    function _slugifyGermanForMatch(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

    function resolveWordById(wid, allWords) {
        if (!wid || !Array.isArray(allWords)) return null;
        const rawId = String(wid);
        let found = allWords.find(w => w.id === rawId);
        if (found) return found;
        // Fixes mismatches like w13-prep-in -> w13-in
        const strippedPrep = rawId.replace(/-prep-/g, '-');
        if (strippedPrep !== rawId) {
            found = allWords.find(w => w.id === strippedPrep);
            if (found) return found;
        }
        // Fallback: match slug against word.de (handles w13-familie, typos like w13-beiden -> w13-bieden)
        const slug = strippedPrep.replace(/^w\d+-/, '');
        if (slug) {
            found = allWords.find(w => _slugifyGermanForMatch(w.de) === slug);
            if (found) return found;
        }
        return null;
    }

    function buildSentenceMetaBadges(sentenceObj, itemInfo, metaKey) {
        const badges = [];
        if (sentenceObj) {
            if (sentenceObj.heart) badges.push(`<span class="sentence-mini-badge is-mark-heart">❤️</span>`);
            if (sentenceObj.star) badges.push(`<span class="sentence-mini-badge is-mark-star">⭐</span>`);
            if (sentenceObj.fire) badges.push(`<span class="sentence-mini-badge is-mark-fire">🔥</span>`);
        }
        const matchedFolders = getFoldersContainingItem(itemInfo);
        matchedFolders.slice(0, 2).forEach(f => {
            badges.push(`<span class="sentence-mini-badge" style="border-color:${esc(safeCoverColor(f.color))}66;"><span class="cf-color-dot inline" style="--cf-color:${esc(safeCoverColor(f.color))};"></span> ${esc(f.name)}</span>`);
        });
        if (matchedFolders.length > 2) {
            badges.push(`<span class="sentence-mini-badge">+${matchedFolders.length - 2}</span>`);
        }
        return badges.length ? `<div class="sentence-meta-badges">${badges.join('')}</div>` : '';
    }

    function renderSentenceWithAudio(sentenceDe, sentenceFa, audioUrl, options) {
        options = options || {};
        const showAudio = options.showAudio !== false;
        const showGrammar = options.showGrammar !== false;
        const showMarks = options.showMarks !== false;
        const rawSentenceObj = options.sentenceObj || null;
        const extraClass = options.className || '';
        const highlighted = highlightClickableWords(sentenceDe);
        const lessonNow = getLesson();
        const preferredLessonId = options.lessonId || (lessonNow ? lessonNow.id : '');

        // Automatically link to rich analyzed sentenceObj if it exists anywhere in the book
        const resolved = (rawSentenceObj && sentenceHasRichGrammar(rawSentenceObj))
            ? { sentenceObj: rawSentenceObj, ownerLesson: lessonNow }
            : (sentenceDe && String(sentenceDe).trim()
                ? findSentenceObjectForExplain(sentenceDe, rawSentenceObj, preferredLessonId)
                : { sentenceObj: rawSentenceObj, ownerLesson: lessonNow });
        const sentenceObj = resolved.sentenceObj || rawSentenceObj;
        const hasRichGrammar = sentenceHasRichGrammar(sentenceObj);

        const itemInfo = {
            type: options.itemType || (sentenceObj ? 'sentence' : 'example'),
            refId: (sentenceObj && sentenceObj.id) || options.refId || '',
            bookId: state.activeBookId || '',
            lessonId: (resolved.ownerLesson && resolved.ownerLesson.id) || preferredLessonId,
            lessonTitle: (resolved.ownerLesson && resolved.ownerLesson.title) || options.lessonTitle || (lessonNow ? lessonNow.title : ''),
            source: options.sourceLabel || (sentenceObj ? 'جمله' : 'مثال'),
            de: String(sentenceDe || '').trim(),
            fa: String(sentenceFa || '').trim(),
            audio: String(audioUrl || '').trim()
        };

        const sentBmInfo = getBookmarkInfoForItem(itemInfo, activeWordFolderFilter);
        const savedCount = sentBmInfo.count;
        const hasMark = !!(sentenceObj && (sentenceObj.heart || sentenceObj.star || sentenceObj.fire));
        const hasSaved = savedCount > 0 || hasMark;

        const metaKey = registerSentenceMeta({
            item: itemInfo,
            sentenceObj: sentenceObj,
            showGrammar: showGrammar && !!(sentenceDe && String(sentenceDe).trim()),
            showMarks: showMarks && !!sentenceObj
        });

        let actionBtns = '';
        if (showAudio && sentenceDe && String(sentenceDe).trim()) {
            const hasAudio = audioUrl && audioUrl.trim();
            actionBtns += `<button type="button" class="sentence-action-btn sentence-speak-btn ${hasAudio ? 'has-audio' : ''}" 
        data-sentence-speak="${esc(sentenceDe)}" 
        data-sentence-audio="${esc(audioUrl || '')}" 
        title="${hasAudio ? 'پخش فایل صوتی' : 'تلفظ آلمانی'}">
        ${hasAudio ? '🎵' : '🔊'}
      </button>`;
        }
        if (showGrammar && sentenceDe && String(sentenceDe).trim()) {
            actionBtns += `<button type="button" class="sentence-action-btn sentence-grammar-btn ${hasRichGrammar ? 'has-grammar' : ''}" 
        data-sentence-grammar="${esc(metaKey)}" 
        title="${hasRichGrammar ? 'تحلیل کامل جمله: کلمه‌به‌کلمه، ساختار و نکات گرامری' : 'ترجمه کلمه‌به‌کلمه و ساختار جمله'}">
        📖
      </button>`;
        }
        if (sentenceDe && String(sentenceDe).trim()) {
            actionBtns += `<button type="button" class="sentence-action-btn sentence-save-btn ${hasSaved ? 'has-saved' : ''}${savedCount > 0 ? ' has-folders' : ''}" 
        data-sentence-menu="${esc(metaKey)}" 
        title="${esc(savedCount > 0 ? sentBmInfo.title : 'ذخیره و گزینه‌ها')}"${sentBmInfo.styleAttr}>
        ${bookmarkIconSvg(hasSaved, 15)}${savedCount > 0 ? `<span class="sentence-save-badge">${savedCount}</span>` : ''}
      </button>`;
        }

        const badgesHtml = buildSentenceMetaBadges(sentenceObj, itemInfo, metaKey);

        return `<div class="sentence-with-audio ${extraClass}" data-sentence-id="${sentenceObj ? esc(sentenceObj.id) : ''}" data-sent-meta-key="${esc(metaKey)}">
    <div class="sentence-de-row">
      <span class="sentence-de-text">${highlighted}</span>
      <div class="sentence-actions">${actionBtns}</div>
    </div>
    ${sentenceFa ? `<div class="sentence-fa">${esc(sentenceFa)}</div>` : ''}
    ${badgesHtml}
  </div>`;
    }

    function refreshSentenceBadgesInDOM(metaKey) {
        if (!metaKey) return;
        const entry = _sentMetaRegistry.get(metaKey);
        if (!entry) return;
        const sentBmInfo = getBookmarkInfoForItem(entry.item, activeWordFolderFilter);
        const savedCount = sentBmInfo.count;
        const hasMark = !!(entry.sentenceObj && (entry.sentenceObj.heart || entry.sentenceObj.star || entry.sentenceObj.fire));
        const hasSaved = savedCount > 0 || hasMark;
        document.querySelectorAll(`[data-sent-meta-key="${metaKey}"]`).forEach(wrap => {
            const btn = wrap.querySelector('[data-sentence-menu]');
            if (btn) {
                btn.classList.toggle('has-saved', hasSaved);
                btn.classList.toggle('has-folders', savedCount > 0);
                applyBookmarkColorStyle(btn, sentBmInfo);
                if (savedCount === 0) btn.title = 'ذخیره و گزینه‌ها';
                btn.innerHTML = `${bookmarkIconSvg(hasSaved, 15)}${savedCount > 0 ? `<span class="sentence-save-badge">${savedCount}</span>` : ''}`;
            }
            const oldBadges = wrap.querySelector('.sentence-meta-badges');
            const html = buildSentenceMetaBadges(entry.sentenceObj, entry.item, metaKey);
            if (oldBadges) oldBadges.remove();
            if (html) {
                wrap.insertAdjacentHTML('beforeend', html);
                wireSentenceAudio(wrap);
            }
        });
    }

    function wireSentenceAudio(container) {
        if (!container) return;
        container.querySelectorAll('[data-sentence-speak]').forEach(btn => {
            if (btn._wired) return;
            btn._wired = true;
            btn.addEventListener('click', e => {
                e.stopPropagation();
                e.preventDefault();
                speak(btn.dataset.sentenceSpeak, btn.dataset.sentenceAudio);
            });
        });
        container.querySelectorAll('[data-sentence-grammar]').forEach(btn => {
            if (btn._wired) return;
            btn._wired = true;
            btn.addEventListener('click', e => {
                e.stopPropagation();
                e.preventDefault();
                const key = btn.dataset.sentenceGrammar;
                const entry = _sentMetaRegistry.get(key);
                if (!entry) return;
                openGrammarExplainModal(entry.item.de, entry.item.fa || '', entry.sentenceObj, entry.item.lessonId);
            });
        });
        container.querySelectorAll('[data-sentence-menu]').forEach(btn => {
            if (btn._wired) return;
            btn._wired = true;
            btn.addEventListener('click', e => {
                e.stopPropagation();
                e.preventDefault();
                const key = btn.dataset.sentenceMenu;
                const entry = _sentMetaRegistry.get(key);
                if (!entry) return;
                openSaveSheet(entry.item, {
                    sentenceObj: entry.sentenceObj,
                    showGrammar: entry.showGrammar,
                    showMarks: entry.showMarks,
                    onChange: () => refreshSentenceBadgesInDOM(key)
                });
            });
        });
    }

    function handleSentenceMark(sentenceId, level, btn) {
        if (!sentenceId) return;
        const result = findSentenceById(sentenceId);
        if (!result) { toast('جمله پیدا نشد', 'warning'); return; }
        const sent = result.sentence;
        const wasActive = sent[level];
        sent.heart = false;
        sent.star = false;
        sent.fire = false;
        if (!wasActive) sent[level] = true;
        save();
        const msg = sent.heart ? '❤️ به موردعلاقه‌ها اضافه شد' :
            sent.star ? '⭐ به مهم‌ها اضافه شد' :
                sent.fire ? '🔥 به خیلی مهم‌ها اضافه شد' :
                    'علامت برداشته شد';
        toast(msg, 'success');
    }

    // ═══════════════════════════════════════════════════════════════════
    // GRAMMAR EXPLAIN MODAL — 📖 گرامر جمله و ترجمه کلمه‌به‌کلمه
    // ═══════════════════════════════════════════════════════════════════
    const _AUTO_LEX = {
        'ich': { role: 'Personalpronomen (Nom)', fa: 'من' },
        'du': { role: 'Personalpronomen (Nom)', fa: 'تو' },
        'er': { role: 'Personalpronomen (Nom)', fa: 'او (مذکر)' },
        'es': { role: 'Personalpronomen (Nom)', fa: 'آن / او (خنثی)' },
        'wir': { role: 'Personalpronomen (Nom)', fa: 'ما' },
        'ihr': { role: 'Personalpronomen (Nom)', fa: 'شما (جمع)' },
        'mich': { role: 'Pronomen (Akk/Refl)', fa: 'مرا / خودم را' },
        'dich': { role: 'Pronomen (Akk/Refl)', fa: 'تو را / خودت را' },
        'sich': { role: 'Reflexivpronomen', fa: 'خودش / خودتان' },
        'uns': { role: 'Pronomen (Akk/Dat)', fa: 'ما را / به ما' },
        'euch': { role: 'Pronomen (Akk/Dat)', fa: 'شما را / به شما' },
        'mir': { role: 'Personalpronomen (Dat)', fa: 'به من' },
        'dir': { role: 'Personalpronomen (Dat)', fa: 'به تو' },
        'ihm': { role: 'Personalpronomen (Dat)', fa: 'به او (مذکر/خنثی)' },
        'ihnen': { role: 'Personalpronomen (Dat)', fa: 'به آن‌ها / به شما (رسمی)' },
        'ihn': { role: 'Personalpronomen (Akk)', fa: 'او را (مذکر)' },
        'man': { role: 'Indefinitpronomen', fa: 'آدم / شخص' },
        'alle': { role: 'Indefinitpronomen', fa: 'همه' },
        'nichts': { role: 'Indefinitpronomen', fa: 'هیچ چیز' },
        'alles': { role: 'Indefinitpronomen', fa: 'همه چیز' },
        'der': { role: 'Artikel (mask / Dat fem)', fa: 'ـ' },
        'die': { role: 'Artikel (fem / Plural)', fa: 'ـ' },
        'das': { role: 'Artikel / Demonstrativpronomen', fa: 'این / ـ' },
        'den': { role: 'Artikel (Akk mask / Dat Pl)', fa: 'ـ' },
        'dem': { role: 'Artikel (Dativ)', fa: 'ـ' },
        'des': { role: 'Artikel (Genitiv)', fa: 'ـ' },
        'ein': { role: 'Unbest. Artikel', fa: 'یک' },
        'eine': { role: 'Unbest. Artikel (fem)', fa: 'یک' },
        'einen': { role: 'Unbest. Artikel (Akk mask)', fa: 'یک' },
        'einem': { role: 'Unbest. Artikel (Dat)', fa: 'یک' },
        'einer': { role: 'Unbest. Artikel (Dat fem)', fa: 'یک' },
        'kein': { role: 'Negationsartikel', fa: 'هیچ ... نه' },
        'keine': { role: 'Negationsartikel (fem/Pl)', fa: 'هیچ ... نه' },
        'keinen': { role: 'Negationsartikel (Akk mask)', fa: 'هیچ ... نه' },
        'mein': { role: 'Possessivartikel', fa: 'مال من' },
        'meine': { role: 'Possessivartikel (fem/Pl)', fa: 'مال من' },
        'meinen': { role: 'Possessivartikel (Akk mask)', fa: 'مال من' },
        'meinem': { role: 'Possessivartikel (Dat)', fa: 'مال من' },
        'meiner': { role: 'Possessivartikel (Dat fem)', fa: 'مال من' },
        'dein': { role: 'Possessivartikel', fa: 'مال تو' },
        'deine': { role: 'Possessivartikel (fem/Pl)', fa: 'مال تو' },
        'deinen': { role: 'Possessivartikel (Akk mask)', fa: 'مال تو' },
        'sein': { role: 'Possessivartikel / Verb', fa: 'مال او / بودن' },
        'seine': { role: 'Possessivartikel', fa: 'مال او' },
        'ihre': { role: 'Possessivartikel', fa: 'مال شما / مال او' },
        'unser': { role: 'Possessivartikel', fa: 'مال ما' },
        'unsere': { role: 'Possessivartikel', fa: 'مال ما' },
        'ab': { role: 'Präposition (Dat)', fa: 'از (به بعد)' },
        'aus': { role: 'Präposition (Dat)', fa: 'از (مبدأ)' },
        'außer': { role: 'Präposition (Dat)', fa: 'به‌جز' },
        'bei': { role: 'Präposition (Dat)', fa: 'پیش / نزد' },
        'beim': { role: 'Präp + Artikel (bei + dem)', fa: 'پیشِ / در' },
        'mit': { role: 'Präposition (Dat)', fa: 'با' },
        'nach': { role: 'Präposition (Dat)', fa: 'بعد از / به' },
        'seit': { role: 'Präposition (Dat)', fa: 'از ... (تاکنون)' },
        'von': { role: 'Präposition (Dat)', fa: 'از / از طرفِ' },
        'vom': { role: 'Präp + Artikel (von + dem)', fa: 'ازِ' },
        'zu': { role: 'Präposition (Dat)', fa: 'به' },
        'zum': { role: 'Präp + Artikel (zu + dem)', fa: 'به' },
        'zur': { role: 'Präp + Artikel (zu + der)', fa: 'به' },
        'bis': { role: 'Präposition (Akk)', fa: 'تا' },
        'durch': { role: 'Präposition (Akk)', fa: 'از میانِ' },
        'für': { role: 'Präposition (Akk)', fa: 'برای' },
        'gegen': { role: 'Präposition (Akk)', fa: 'به سمت / علیه' },
        'ohne': { role: 'Präposition (Akk)', fa: 'بدون' },
        'um': { role: 'Präposition (Akk)', fa: 'دورِ / ساعت' },
        'an': { role: 'Wechselpräposition', fa: 'کنار / به' },
        'am': { role: 'Präp + Artikel (an + dem)', fa: 'کنارِ / در' },
        'ans': { role: 'Präp + Artikel (an + das)', fa: 'به کنارِ' },
        'auf': { role: 'Wechselpräposition', fa: 'رویِ' },
        'aufs': { role: 'Präp + Artikel (auf + das)', fa: 'به رویِ' },
        'hinter': { role: 'Wechselpräposition', fa: 'پشتِ' },
        'in': { role: 'Wechselpräposition', fa: 'در / به داخلِ' },
        'im': { role: 'Präp + Artikel (in + dem)', fa: 'در' },
        'ins': { role: 'Präp + Artikel (in + das)', fa: 'به داخلِ' },
        'neben': { role: 'Wechselpräposition', fa: 'کنارِ' },
        'über': { role: 'Wechselpräposition', fa: 'بالایِ / درباره' },
        'unter': { role: 'Wechselpräposition', fa: 'زیرِ' },
        'vor': { role: 'Wechselpräposition', fa: 'جلوِ / قبل از' },
        'zwischen': { role: 'Wechselpräposition', fa: 'بینِ' },
        'und': { role: 'Konjunktion', fa: 'و' },
        'oder': { role: 'Konjunktion', fa: 'یا' },
        'aber': { role: 'Konjunktion', fa: 'اما / ولی' },
        'denn': { role: 'Konjunktion', fa: 'چون' },
        'dass': { role: 'Konjunktion (Nebensatz)', fa: 'که' },
        'weil': { role: 'Konjunktion (Nebensatz)', fa: 'چون که' },
        'wenn': { role: 'Konjunktion (Nebensatz)', fa: 'وقتی / اگر' },
        'nicht': { role: 'Negationspartikel', fa: 'نه / نمی‌...' },
        'nein': { role: 'Antwortpartikel', fa: 'نه' },
        'ja': { role: 'Antwortpartikel', fa: 'بله' },
        'bitte': { role: 'Höflichkeitspartikel', fa: 'لطفاً' },
        'danke': { role: 'Höflichkeitswort', fa: 'ممنون' },
        'hallo': { role: 'Begrüßung', fa: 'سلام' },
        'wo': { role: 'Fragewort (Ort)', fa: 'کجا' },
        'wohin': { role: 'Fragewort (Richtung)', fa: 'به کجا' },
        'woher': { role: 'Fragewort (Herkunft)', fa: 'از کجا' },
        'wie': { role: 'Fragewort', fa: 'چطور' },
        'was': { role: 'Fragewort', fa: 'چه / چی' },
        'wer': { role: 'Fragewort', fa: 'چه کسی' },
        'wann': { role: 'Fragewort', fa: 'کی' },
        'warum': { role: 'Fragewort', fa: 'چرا' },
        'hier': { role: 'Adverb (Ort)', fa: 'اینجا' },
        'da': { role: 'Adverb (Ort)', fa: 'آنجا' },
        'dort': { role: 'Adverb (Ort)', fa: 'آنجا' },
        'heute': { role: 'Adverb (Zeit)', fa: 'امروز' },
        'morgen': { role: 'Adverb (Zeit)', fa: 'فردا' },
        'gestern': { role: 'Adverb (Zeit)', fa: 'دیروز' },
        'immer': { role: 'Adverb (Zeit)', fa: 'همیشه' },
        'auch': { role: 'Adverb', fa: 'هم' },
        'sehr': { role: 'Adverb (Grad)', fa: 'خیلی' },
        'viel': { role: 'Adverb', fa: 'زیاد' },
        'gern': { role: 'Adverb', fa: 'با کمال میل' },
        'gerne': { role: 'Adverb', fa: 'با کمال میل' },
        'gut': { role: 'Adjektiv / Adverb', fa: 'خوب' },
        'bin': { role: 'Verb (sein, 1. Sg)', fa: 'هستم' },
        'bist': { role: 'Verb (sein, 2. Sg)', fa: 'هستی' },
        'ist': { role: 'Verb (sein, 3. Sg)', fa: 'است' },
        'sind': { role: 'Verb (sein, Pl/Sie)', fa: 'هستیم / هستند / هستید' },
        'seid': { role: 'Verb (sein, 2. Pl)', fa: 'هستید' },
        'habe': { role: 'Hilfsverb/Verb (haben)', fa: 'دارم' },
        'hast': { role: 'Hilfsverb/Verb (haben)', fa: 'داری' },
        'hat': { role: 'Hilfsverb/Verb (haben)', fa: 'دارد' },
        'haben': { role: 'Hilfsverb/Verb (haben)', fa: 'داشتن / داریم' },
        'kann': { role: 'Modalverb (können)', fa: 'می‌توانم / می‌تواند' },
        'kannst': { role: 'Modalverb (können)', fa: 'می‌توانی' },
        'können': { role: 'Modalverb (können)', fa: 'توانستن / می‌توانید' },
        'muss': { role: 'Modalverb (müssen)', fa: 'باید' },
        'müssen': { role: 'Modalverb (müssen)', fa: 'باید' },
        'möchte': { role: 'Modalverb (möchten)', fa: 'می‌خواهم' },
        'möchten': { role: 'Modalverb (möchten)', fa: 'می‌خواهید' },
        'will': { role: 'Modalverb (wollen)', fa: 'می‌خواهم / می‌خواهد' },
        'wollen': { role: 'Modalverb (wollen)', fa: 'خواستن' },
        'soll': { role: 'Modalverb (sollen)', fa: 'باید' },
        'darf': { role: 'Modalverb (dürfen)', fa: 'اجازه دارم' }
    };

    function _autoAnalyzeGermanSentence(displayDe, ownerLesson) {
        const words = String(displayDe || '').split(/\s+/).filter(Boolean);
        const activeBook = getBook();
        const allWords = [];
        const seenWordIds = new Set();
        const addWordsFrom = list => (list || []).forEach(x => {
            if (x && x.id && !seenWordIds.has(x.id)) {
                seenWordIds.add(x.id);
                allWords.push(x);
            }
        });
        addWordsFrom(ownerLesson ? ownerLesson.words : []);
        addWordsFrom(getWords());
        if (activeBook && Array.isArray(activeBook.lessons)) {
            activeBook.lessons.forEach(l => addWordsFrom(l.words));
        }
        const allVerbs = [];
        if (ownerLesson && Array.isArray(ownerLesson.verbs)) ownerLesson.verbs.forEach(v => allVerbs.push(v));
        if (activeBook && Array.isArray(activeBook.lessons)) {
            activeBook.lessons.forEach(l => (l.verbs || []).forEach(v => {
                if (!allVerbs.some(ev => ev.infinitive === v.infinitive)) allVerbs.push(v);
            }));
        }

        // Pull lexicon from any existing rich sentences in the book too
        const bookLex = new Map();
        if (activeBook && Array.isArray(activeBook.lessons)) {
            activeBook.lessons.forEach(l => {
                _collectLessonAnalyzableSentences(l).forEach(s => {
                    if (Array.isArray(s.wordByWord)) {
                        s.wordByWord.forEach(wb => {
                            const k = String(wb.word || '').replace(/^[.,!?;:()"'«»„“”–—\-]+|[.,!?;:()"'«»„“”–—\-]+$/g, '').toLowerCase();
                            if (k && wb.fa && wb.fa !== '—' && !bookLex.has(k)) bookLex.set(k, wb);
                        });
                    }
                });
            });
        }

        const wordByWord = words.map(w => {
            const clean = w.replace(/^[.,!?;:()"'«»„“”–—\-]+|[.,!?;:()"'«»„“”–—\-]+$/g, '').trim();
            if (!clean) return null;
            const cd = clean.toLowerCase();
            if (/^\d+$/.test(clean)) return { word: clean, fa: clean, type: 'other', role: 'Zahl' };
            if (cd === 'sie') {
                return clean === 'Sie'
                    ? { word: clean, fa: 'شما (رسمی)', type: 'pronoun', role: 'Pronomen (Höflichkeitsform)' }
                    : { word: clean, fa: 'او / آن‌ها', type: 'pronoun', role: 'Personalpronomen' };
            }
            if (_AUTO_LEX[cd]) {
                return { word: clean, fa: _AUTO_LEX[cd].fa, role: _AUTO_LEX[cd].role };
            }
            const found = allWords.find(x => x.de.toLowerCase() === cd || (x.plural && x.plural !== '–' && x.plural.toLowerCase() === cd));
            if (found) {
                const isPl = found.plural && found.plural !== '–' && found.plural.toLowerCase() === cd && found.de.toLowerCase() !== cd;
                return {
                    word: clean,
                    fa: found.fa,
                    type: found.art === 'Verb' ? 'verb' : ['der', 'die', 'das'].includes(found.art) ? 'noun' : (found.category === 'prep' ? 'prep' : found.category === 'adj' ? 'adj' : 'other'),
                    article: found.art && found.art !== '–' ? found.art : null,
                    form: isPl ? 'Plural (جمع)' : null
                };
            }
            const formWord = allWords.find(x => x.forms && Object.values(x.forms).some(fv => typeof fv === 'string' && fv.toLowerCase().split(/[\s/]+/).includes(cd)));
            if (formWord) {
                const matchKey = Object.entries(formWord.forms).find(([, fv]) => typeof fv === 'string' && fv.toLowerCase().split(/[\s/]+/).includes(cd));
                return { word: clean, fa: formWord.fa, type: 'verb', role: formWord.de, form: matchKey ? matchKey[0] : null };
            }
            for (const v of allVerbs) {
                if (v.infinitive && v.infinitive.toLowerCase() === cd) return { word: clean, fa: v.fa, type: 'verb', role: 'Verb' };
                if (v.present) {
                    const hit = Object.entries(v.present).find(([, fv]) => typeof fv === 'string' && fv.toLowerCase().split(/\s+/).includes(cd));
                    if (hit) return { word: clean, fa: v.fa, type: 'verb', role: `Verb (${v.infinitive})`, form: `Präsens: ${hit[0]}` };
                }
                if (v.past) {
                    const hit = Object.entries(v.past).find(([, fv]) => typeof fv === 'string' && fv.toLowerCase().split(/\s+/).includes(cd));
                    if (hit) return { word: clean, fa: v.fa, type: 'verb', role: `Verb (${v.infinitive})`, form: `Präteritum: ${hit[0]}` };
                }
                if (v.perfect && v.perfect.toLowerCase().split(/\s+/).includes(cd)) {
                    return { word: clean, fa: v.fa, type: 'verb', role: `Partizip II (${v.infinitive})`, form: `Perfekt: ${v.perfect}` };
                }
            }
            if (bookLex.has(cd)) {
                const bx = bookLex.get(cd);
                return { word: clean, fa: bx.fa, role: bx.role || '' };
            }
            const partial = allWords.find(x => {
                const xd = x.de.toLowerCase();
                return xd.length >= 4 && cd.length >= 4 && (cd.startsWith(xd.slice(0, 4)) || xd.startsWith(cd.slice(0, 4)));
            });
            if (partial) return { word: clean, fa: partial.fa + ' (احتمالاً)', type: 'other' };
            return { word: clean, fa: '—', type: 'unknown' };
        }).filter(Boolean);

        const toks = wordByWord.map(x => x.word.toLowerCase());
        const roles = wordByWord.map(x => x.role || '');
        const isQ = String(displayDe || '').trim().endsWith('?');
        const hasModal = toks.some(t => ['kann', 'kannst', 'können', 'muss', 'müssen', 'möchte', 'möchten', 'will', 'wollen', 'soll', 'darf'].includes(t));
        const hasPartizip = roles.some(r => r.includes('Partizip II'));
        const hasDatPrep = toks.some(t => ['aus', 'außer', 'bei', 'beim', 'mit', 'nach', 'seit', 'von', 'vom', 'zu', 'zum', 'zur', 'ab'].includes(t));
        const hasAkkPrep = toks.some(t => ['bis', 'durch', 'für', 'gegen', 'ohne', 'um'].includes(t));
        const hasWechsel = toks.some(t => ['in', 'im', 'ins', 'an', 'am', 'ans', 'auf', 'aufs', 'über', 'unter', 'vor', 'hinter', 'neben', 'zwischen'].includes(t));
        let structure = 'Subjekt + Verb + Ergänzung';
        if (['wo', 'wohin', 'woher', 'wie', 'was', 'wer', 'wann', 'warum'].includes(toks[0])) structure = 'W-Frage: Fragewort + Verb + Subjekt';
        else if (isQ) structure = hasModal ? 'Ja/Nein-Frage: Modalverb + Subjekt + ... + Infinitiv' : 'Ja/Nein-Frage: Verb + Subjekt + Ergänzung';
        else if (toks.includes('dass') || toks.includes('weil') || toks.includes('wenn')) structure = 'Hauptsatz + Nebensatz (... + Verb am Ende)';
        else if (hasModal) structure = 'Subjekt + Modalverb + ... + Infinitiv';
        else if (hasPartizip) structure = 'Perfekt: Subjekt + Hilfsverb + ... + Partizip II';
        else if (hasWechsel) structure = 'Subjekt + Verb + Wechselpräposition + Kasus';
        else if (hasDatPrep) structure = 'Subjekt + Verb + Präposition + Dativ';
        else if (hasAkkPrep) structure = 'Subjekt + Verb + Präposition + Akkusativ';

        const grammarPoints = [];
        if (hasWechsel) grammarPoints.push('حرف اضافه دوگانه (Wechselpräposition): حرکت (Wohin?) → Akkusativ، سکون (Wo?) → Dativ.');
        if (hasDatPrep) grammarPoints.push('حرف اضافه با Dativ: اسم بعد از آن در حالت داتیو قرار می‌گیرد.');
        if (hasAkkPrep) grammarPoints.push('حرف اضافه با Akkusativ: اسم بعد از آن در حالت آکوزاتیو قرار می‌گیرد.');
        if (hasModal) grammarPoints.push('فعل کمکی وجهی (Modalverb): فعل دوم به‌صورت مصدر به آخر جمله می‌رود.');
        if (hasPartizip) grammarPoints.push('زمان گذشته نقلی (Perfekt): فعل کمکی در جایگاه دوم و Partizip II در انتهای جمله می‌آید.');

        return {
            wordByWord,
            structure,
            grammarPoints,
            grammarLevel: (hasPartizip || toks.includes('dass') || toks.includes('weil')) ? 'A1.2' : 'A1.1'
        };
    }

    function openGrammarExplainModal(sentenceDe, sentenceFa, providedSentenceObj, preferredLessonId) {
        const modal = document.getElementById('modalGrammarExplain');
        const content = document.getElementById('grammarExplainContent');
        if (!modal || !content) return;

        const { sentenceObj, ownerLesson } = findSentenceObjectForExplain(sentenceDe, providedSentenceObj, preferredLessonId);
        const displayDe = String(sentenceDe || (sentenceObj && sentenceObj.de) || '').trim();
        const displayFa = String(sentenceFa || (sentenceObj && sentenceObj.fa) || '').trim();
        const displayAudio = (sentenceObj && sentenceObj.audio) ? sentenceObj.audio : '';

        let html = '';

        html += `<div class="gx-sentence-box">
      ${sentenceObj && sentenceObj.speaker ? `<div class="gx-speaker-tag">👤 ${esc(sentenceObj.speaker)}</div>` : ''}
      <div class="gx-sentence-de">${germanSpeakBtn(displayDe, { size: 'md', title: 'پخش تلفظ' })} ${esc(displayDe)}</div>
      ${displayFa ? `<div class="gx-sentence-fa">${esc(displayFa)}</div>` : ''}
      ${displayAudio ? `<div style="margin-top:8px;"><button type="button" class="btn btn-sm" id="gxPlaySentenceAudio">🎵 پخش صوت اصلی جمله</button></div>` : ''}
    </div>`;

        const hasSavedWbw = !!(sentenceObj && Array.isArray(sentenceObj.wordByWord) && sentenceObj.wordByWord.length);
        let wordByWord = [];
        let autoStructure = null;
        let autoGrammarPoints = [];
        let autoGrammarLevel = null;

        if (hasSavedWbw) {
            wordByWord = sentenceObj.wordByWord;
        } else {
            const built = _autoAnalyzeGermanSentence(displayDe, ownerLesson);
            wordByWord = built.wordByWord;
            autoStructure = built.structure;
            autoGrammarPoints = built.grammarPoints;
            autoGrammarLevel = built.grammarLevel;
        }

        const effectiveStructure = (sentenceObj && sentenceObj.structure) || autoStructure;
        const effectiveGrammarPoints = (sentenceObj && Array.isArray(sentenceObj.grammarPoints) && sentenceObj.grammarPoints.length)
            ? sentenceObj.grammarPoints
            : autoGrammarPoints;
        const effectiveGrammarLevel = (sentenceObj && sentenceObj.grammarLevel) || autoGrammarLevel;

        html += `<div class="gx-section">
      <div class="gx-section-title">
        <span>🔤 ترجمه کلمه‌به‌کلمه (${wordByWord.length} کلمه)</span>
        <span class="gx-source-badge ${hasSavedWbw ? 'is-saved' : 'is-auto'}">${hasSavedWbw ? '✨ تحلیل کامل' : '🧠 تحلیل هوشمند'}</span>
      </div>`;

        html += `<div class="gx-word-list">`;
        wordByWord.forEach(item => {
            const inferredType = inferWordByWordType(item);
            const typeClass = inferredType === 'verb' ? 'gx-verb' :
                inferredType === 'noun' ? 'gx-noun' :
                    inferredType === 'pronoun' ? 'gx-pronoun' :
                        inferredType === 'article' ? 'gx-article' :
                            inferredType === 'prep' ? 'gx-prep' :
                                inferredType === 'conj' ? 'gx-conj' :
                                    inferredType === 'prefix' ? 'gx-prefix' :
                                        inferredType === 'adj' ? 'gx-adj' : 'gx-other';
            const cleanSpeakWord = String(item.word || '').replace(/[.,!?;:()"'«»„“”–—]/g, '').trim();
            const fullSaveWord = (item.article ? item.article + ' ' : '') + cleanSpeakWord;
            const wbwBmInfo = cleanSpeakWord ? getBookmarkInfoForItem({ type: 'word', refId: '', de: fullSaveWord }, activeWordFolderFilter) : { count: 0, color: '', styleAttr: '', title: 'ذخیره این لغت در پوشه' };
            const wbwSavedCount = wbwBmInfo.count;
            html += `<div class="gx-word-item ${typeClass}" ${cleanSpeakWord ? `data-gx-speak="${esc(cleanSpeakWord)}" title="برای شنیدن تلفظ کلیک کن"` : ''}>
        <div class="gx-word-top-row">
          <div class="gx-word-de">${esc(item.word)}${item.article ? ` <span class="gx-article-badge">${esc(item.article)}</span>` : ''}</div>
          ${cleanSpeakWord ? `<button type="button" class="gx-word-save-btn${wbwSavedCount > 0 ? ' has-folders' : ''}" data-gx-save-idx="${wordByWord.indexOf(item)}" title="${esc(wbwSavedCount > 0 ? wbwBmInfo.title : 'ذخیره این لغت در پوشه')}"${wbwBmInfo.styleAttr}>${bookmarkIconSvg(wbwSavedCount > 0, 12)}${wbwSavedCount > 0 ? `<span class="bm-count">${wbwSavedCount}</span>` : ''}</button>` : ''}
        </div>
        <div class="gx-word-fa">${formatBidiInline(item.fa || '—')}</div>
        ${item.role ? `<div class="gx-word-role" dir="${/[\u0600-\u06FF]/.test(item.role) ? 'auto' : 'ltr'}">${esc(item.role)}</div>` : ''}
        ${item.case ? `<div class="gx-word-case">${esc(item.case)}</div>` : ''}
        ${item.form ? `<div class="gx-word-form">${esc(item.form)}</div>` : ''}
      </div>`;
        });
        html += `</div></div>`;

        if (effectiveStructure) {
            const st = effectiveStructure;
            html += `<div class="gx-section">
        <div class="gx-section-title">📘 ساختار گرامری</div>
        <div class="gx-structure-box">`;
            if (typeof st === 'string') {
                if (!/[\u0600-\u06FF]/.test(st)) {
                    html += formatBidiFormula(st);
                } else {
                    html += `<div class="gx-structure-text">${formatBidiProse(st)}</div>`;
                }
            } else {
                if (st.type) html += `<div class="gx-structure-row"><span class="gx-structure-label">نوع جمله:</span><span>${formatBidiInline(st.type)}</span></div>`;
                if (st.subject) html += `<div class="gx-structure-row"><span class="gx-structure-label">فاعل:</span><span>${formatBidiInline(st.subject)}</span></div>`;
                if (st.verb) html += `<div class="gx-structure-row"><span class="gx-structure-label">فعل:</span><span>${formatBidiInline(st.verb)}</span></div>`;
                if (st.object) html += `<div class="gx-structure-row"><span class="gx-structure-label">مفعول:</span><span>${formatBidiInline(st.object)}</span></div>`;
                if (st.wordOrder) html += `<div class="gx-structure-row"><span class="gx-structure-label">ترتیب:</span><span>${formatBidiInline(st.wordOrder)}</span></div>`;
            }
            html += `</div></div>`;
        }

        if (effectiveGrammarPoints.length) {
            html += `<div class="gx-section">
        <div class="gx-section-title">💡 نکات گرامری (${effectiveGrammarPoints.length})</div>
        <ul class="gx-points-list">
          ${effectiveGrammarPoints.map(p => {
              const gHit = resolveGrammarById(p, ownerLesson);
              if (gHit) {
                  const gMatch = gHit.grammar;
                  const gRules = Array.isArray(gMatch.rules) && gMatch.rules.length
                      ? `<div class="gx-point-rules">${gMatch.rules.slice(0, 3).map(r => `<div class="gx-point-rule">• ${formatBidiInline(r)}</div>`).join('')}</div>`
                      : '';
                  return `<li class="gx-point-linked">
                    <div class="gx-point-head">
                      <span class="gx-point-title">${formatBidiInline(gMatch.title)}</span>
                      <button type="button" class="gx-jump-grammar-btn" data-gx-open-grammar="${esc(gMatch.id)}" data-gx-open-lesson="${esc(gHit.lesson.id)}">باز کردن درس گرامر ↗</button>
                    </div>
                    ${gMatch.explanation ? `<div class="gx-point-desc">${formatBidiProse(gMatch.explanation)}</div>` : ''}
                    ${gRules}
                  </li>`;
              }
              return `<li>${formatBidiProse(p)}</li>`;
          }).join('')}
        </ul>
      </div>`;
        }

        if (effectiveGrammarLevel) {
            const gl = effectiveGrammarLevel;
            html += `<div class="gx-section">
        <div class="gx-section-title">🎯 سطح / حالت گرامری</div>`;
            if (typeof gl === 'string') {
                const glLower = gl.toLowerCase();
                const caseCls = glLower.includes('dativ') ? ' de-case-dat'
                    : glLower.includes('akkusativ') ? ' de-case-akk'
                        : glLower.includes('nominativ') ? ' de-case-nom'
                            : glLower.includes('genitiv') ? ' de-case-gen' : '';
                html += `<span class="gx-level-pill${caseCls}">${esc(gl)}</span>`;
            } else {
                html += `<div class="gx-level-row">
          <span class="gx-level-badge ${gl.nominativ ? 'on' : 'off'}">Nominativ</span>
          <span class="gx-level-badge ${gl.akkusativ ? 'on' : 'off'}">Akkusativ</span>
          <span class="gx-level-badge ${gl.dativ ? 'on' : 'off'}">Dativ</span>
          <span class="gx-level-badge ${gl.genitiv ? 'on' : 'off'}">Genitiv</span>
        </div>`;
            }
            html += `</div>`;
        }

        if (sentenceObj && sentenceObj.lessonIntroduced) {
            html += `<div class="gx-lesson-note">📚 این ساختار در <strong>${esc(sentenceObj.lessonIntroduced)}</strong> معرفی شده</div>`;
        }

        if (!hasSavedWbw) {
            html += `<div class="gx-empty-note">💡 این تحلیل به‌صورت خودکار از واژگان، افعال و قواعد دستوری برنامه ساخته شده است.</div>`;
        }

        content.innerHTML = html;
        wireGermanSpeakButtons(content);
        document.getElementById('gxPlaySentenceAudio')?.addEventListener('click', () => speak(displayDe, displayAudio));
        content.querySelectorAll('[data-gx-speak]').forEach(el => {
            el.addEventListener('click', e => {
                if (e.target.closest('[data-gx-save-idx]')) return;
                speakTTS(el.dataset.gxSpeak);
            });
        });
        content.querySelectorAll('[data-gx-save-idx]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const it = wordByWord[Number(btn.dataset.gxSaveIdx)];
                if (!it) return;
                const cleanW = String(it.word || '').replace(/[.,!?;:()"'«»„“”–—]/g, '').trim();
                if (!cleanW) return;
                const fullDe = (it.article ? it.article + ' ' : '') + cleanW;
                const linkedBookWord = findWordAnywhere(cleanW, ownerLesson?.id);
                const saveItem = {
                    type: 'word',
                    refId: linkedBookWord?.word?.id || '',
                    bookId: state.activeBookId || '',
                    lessonId: ownerLesson?.id || '',
                    lessonTitle: ownerLesson?.title || '',
                    source: linkedBookWord ? ('لغت · ' + (linkedBookWord.lesson?.title || '')) : ('از جمله' + (ownerLesson ? ' · ' + ownerLesson.title : '')),
                    de: fullDe,
                    fa: (it.fa && it.fa !== '—' ? it.fa : (linkedBookWord?.word?.fa || '')),
                    art: it.article || linkedBookWord?.word?.art || '',
                    plural: linkedBookWord?.word?.plural || '',
                    audio: '',
                    ex: displayDe || '',
                    exMean: displayFa || ''
                };
                openSaveSheet(saveItem, {
                    wordObj: linkedBookWord?.word || null,
                    showMarks: !!linkedBookWord?.word,
                    showGrammar: false,
                    allowEditFa: true,
                    onChange: () => {
                        const info = getBookmarkInfoForItem({ type: 'word', refId: saveItem.refId, de: saveItem.de }, activeWordFolderFilter);
                        const c = info.count;
                        btn.classList.toggle('has-folders', c > 0);
                        applyBookmarkColorStyle(btn, info);
                        if (c === 0) btn.title = 'ذخیره این لغت در پوشه';
                        btn.innerHTML = `${bookmarkIconSvg(c > 0, 12)}${c > 0 ? `<span class="bm-count">${c}</span>` : ''}`;
                        renderWordTable();
                        renderCards();
                    }
                });
            });
        });
        content.querySelectorAll('[data-gx-open-grammar]').forEach(btn => {
            btn.addEventListener('click', () => {
                const gid = btn.dataset.gxOpenGrammar;
                const lid = btn.dataset.gxOpenLesson;
                if (lid && state.activeLessonId !== lid) {
                    state.activeLessonId = lid;
                    save();
                    renderAll();
                    populateLessonTargets();
                }
                const targetLesson = getLesson();
                if (targetLesson) grammarExpanded[targetLesson.id + '_' + gid] = true;
                modal.classList.remove('active');
                document.getElementById('storyReaderModal')?.classList.remove('active');
                syncBodyScrollLock();
                const tabBtn = document.querySelector('.tab[data-tab="grammar"]');
                if (tabBtn) tabBtn.click();
                renderGrammar();
            });
        });
        modal.classList.add('active');
        syncBodyScrollLock();
    }

    // ═══════════════════════════════════════════════════════════════════
    // CLICKABLE WORDS & WORD CARD POPUP
    // ═══════════════════════════════════════════════════════════════════
    function syncBodyScrollLock() {
        const hasOpen = !!(
            document.querySelector('.modal-overlay.active') ||
            document.querySelector('.story-reader-modal.active') ||
            document.querySelector('.word-view-modal.active') ||
            document.querySelector('.word-edit-modal.active') ||
            document.querySelector('.word-tooltip-modal.active')
        );
        document.body.classList.toggle('locked', hasOpen);
    }

    function cleanWordToken(str) {
        return String(str || '').toLowerCase().replace(/[.,!?;:()"'«»„“”\[\]{}–—\-]/g, '').trim();
    }

    function wordMatchesToken(w, clean) {
        if (!w || !clean) return false;
        const wClean = cleanWordToken(w.de);
        if (wClean === clean || String(w.de || '').toLowerCase() === clean) return true;
        if (wClean && wClean.includes('/')) {
            if (wClean.split('/').some(p => p.trim() === clean)) return true;
        }
        if (w.plural && w.plural !== '–' && w.plural !== '-') {
            const pClean = cleanWordToken(w.plural);
            if (pClean && pClean === clean) return true;
        }
        if (clean.length >= 3 && w.forms && typeof w.forms === 'object') {
            for (const val of Object.values(w.forms)) {
                const vStr = String(val || '').trim();
                if (!vStr) continue;
                const tokens = vStr.split(/\s+/);
                if (tokens.some(t => cleanWordToken(t) === clean)) return true;
            }
        }
        return false;
    }

    function findWordInLesson(lesson, clean, exactOnly) {
        if (!lesson || !clean) return null;
        const words = lesson.words || [];
        const exact = words.find(w => {
            const wClean = cleanWordToken(w.de);
            return wClean === clean || String(w.de || '').toLowerCase() === clean;
        });
        if (exact) return exact;
        if (exactOnly) return null;
        const rich = words.find(w => wordMatchesToken(w, clean));
        if (rich) return rich;
        // Fallback: match extra verb conjugation -> word in same lesson if available
        if (clean.length >= 3 && Array.isArray(lesson.verbs)) {
            for (const ev of lesson.verbs) {
                if (!ev) continue;
                const inf = String(ev.infinitive || ev.verb || '').trim();
                if (!inf) continue;
                const terms = extractVerbMatchTerms(inf, ev.present || ev.conjugation || {}, ev.past || {}, ev.perfect || '');
                if (terms.includes(clean)) {
                    const matched = words.find(w => cleanWordToken(w.de) === cleanWordToken(inf));
                    if (matched) return matched;
                }
            }
        }
        return null;
    }

    function findWordAnywhere(wordText, preferredLessonId) {
        if (!wordText) return null;
        const book = getBook();
        if (!book) return null;
        const clean = cleanWordToken(wordText);
        if (!clean) return null;
        const activeLesson = getLesson();

        // 1) Preferred lesson (e.g. from clicked data-lesson-id)
        if (preferredLessonId) {
            const pref = (book.lessons || []).find(l => l.id === preferredLessonId);
            if (pref) {
                const found = findWordInLesson(pref, clean, false);
                if (found) return { word: found, lesson: pref, isActiveLesson: !!(activeLesson && pref.id === activeLesson.id) };
            }
        }
        // 2) Active lesson exact match first, then plural/forms
        if (activeLesson) {
            const foundExact = findWordInLesson(activeLesson, clean, true);
            if (foundExact) return { word: foundExact, lesson: activeLesson, isActiveLesson: true };
            const foundRich = findWordInLesson(activeLesson, clean, false);
            if (foundRich) return { word: foundRich, lesson: activeLesson, isActiveLesson: true };
        }
        // 3) Other lessons exact match first
        for (const lesson of book.lessons || []) {
            if (activeLesson && lesson.id === activeLesson.id) continue;
            if (preferredLessonId && lesson.id === preferredLessonId) continue;
            const found = findWordInLesson(lesson, clean, true);
            if (found) return { word: found, lesson, isActiveLesson: false };
        }
        // 4) Other lessons plural/forms match
        for (const lesson of book.lessons || []) {
            if (activeLesson && lesson.id === activeLesson.id) continue;
            if (preferredLessonId && lesson.id === preferredLessonId) continue;
            const found = findWordInLesson(lesson, clean, false);
            if (found) return { word: found, lesson, isActiveLesson: false };
        }
        return null;
    }

    function findWordByWordHintAnywhere(wordText) {
        const clean = cleanWordToken(wordText);
        if (!clean) return null;
        const book = getBook();
        if (!book) return null;
        const activeLesson = getLesson();
        const orderedLessons = activeLesson
            ? [activeLesson, ...(book.lessons || []).filter(l => l.id !== activeLesson.id)]
            : (book.lessons || []);
        for (const lesson of orderedLessons) {
            const stories = Array.isArray(lesson.stories) ? lesson.stories : [];
            for (const st of stories) {
                const sents = Array.isArray(st.sentences) ? st.sentences : [];
                for (const s of sents) {
                    if (!Array.isArray(s.wordByWord)) continue;
                    const hit = s.wordByWord.find(wb => cleanWordToken(wb.word) === clean);
                    if (hit && hit.fa && hit.fa !== '—') {
                        return {
                            word: String(hit.word || wordText).replace(/[.,!?;:()"'«»„“”–—]/g, '').trim(),
                            fa: hit.fa,
                            article: hit.article || '',
                            role: hit.role || '',
                            case: hit.case || '',
                            form: hit.form || '',
                            ex: s.de || '',
                            exMean: s.fa || '',
                            lesson
                        };
                    }
                }
            }
        }
        return null;
    }

    function highlightClickableWords(sentenceDe) {
        if (!sentenceDe) return '';
        const parts = String(sentenceDe).split(/(\s+|[.,!?;:()"'«»„“”\[\]{}–—\-]+)/);
        return parts.map(part => {
            if (!part) return '';
            if (/^\s+$/.test(part)) return part;
            if (/^[.,!?;:()"'«»„“”\[\]{}–—\-]+$/.test(part)) return esc(part);
            const result = findWordAnywhere(part);
            if (result) {
                const w = result.word;
                const lessonLabel = result.isActiveLesson ? '📖 این درس' : `📚 ${esc(result.lesson.title)}`;
                return `<span class="clickable-word ${result.isActiveLesson ? 'is-lesson-word' : 'is-other-lesson-word'}" role="button" tabindex="0" data-click-word="${esc(w.de)}" data-word-id="${esc(w.id)}" data-lesson-id="${esc(result.lesson.id)}" data-is-active="${result.isActiveLesson}" title="${esc(w.fa)} — ${lessonLabel}">${esc(part)}</span>`;
            }
            const clean = cleanWordToken(part);
            if (clean.length >= 2 && /[a-zäöüß]/i.test(clean)) {
                return `<span class="clickable-word is-external-word" role="button" tabindex="0" data-click-word="${esc(part)}" data-is-external="true" title="کلیک برای دیدن / ذخیره در پوشه">${esc(part)}</span>`;
            }
            return esc(part);
        }).join('');
    }

    function wireClickableWords(container) {
        if (!container || !container.querySelectorAll) return;
        container.querySelectorAll('.clickable-word').forEach(el => {
            if (el._wired) return;
            el._wired = true;
            el.addEventListener('click', e => {
                e.stopPropagation();
                e.preventDefault();
                showWordTooltip(el.dataset.clickWord, el.dataset.lessonId, el.dataset.isActive === 'true', el.dataset.wordId);
            });
            el.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.stopPropagation();
                    e.preventDefault();
                    showWordTooltip(el.dataset.clickWord, el.dataset.lessonId, el.dataset.isActive === 'true', el.dataset.wordId);
                }
            });
        });
    }

    function closeWordTooltip() {
        const modal = document.getElementById('wordTooltipModal');
        if (modal) modal.classList.remove('active');
        syncBodyScrollLock();
    }

    function findWordResultForTooltip(wordText, lessonId, wordId) {
        const book = getBook();
        const activeLesson = getLesson();
        if (book && wordId) {
            if (lessonId) {
                const l = (book.lessons || []).find(x => x.id === lessonId);
                const w = l && (l.words || []).find(x => x.id === wordId);
                if (w) return { word: w, lesson: l, isActiveLesson: !!(activeLesson && l.id === activeLesson.id) };
            }
            for (const l of book.lessons || []) {
                const w = (l.words || []).find(x => x.id === wordId);
                if (w) return { word: w, lesson: l, isActiveLesson: !!(activeLesson && l.id === activeLesson.id) };
            }
        }
        return findWordAnywhere(wordText, lessonId);
    }

    function showExternalWordTooltip(rawWord) {
        const cleanRaw = String(rawWord || '').replace(/[.,!?;:()"'«»„“”\[\]{}–—]/g, '').trim();
        if (!cleanRaw) return;
        const modal = document.getElementById('wordTooltipModal');
        const content = document.getElementById('wordTooltipContent');
        if (!modal || !content) return;

        const hint = findWordByWordHintAnywhere(cleanRaw);
        const lessonNow = hint?.lesson || getLesson();
        const displayArt = hint?.article || '';
        const displayWord = hint?.word || cleanRaw;
        const fullDe = (displayArt ? displayArt + ' ' : '') + displayWord;
        const initialFa = hint?.fa || '';
        const extBmInfo = getBookmarkInfoForItem({ type: 'word', refId: '', de: fullDe }, activeWordFolderFilter);
        const fCount = extBmInfo.count;

        content.innerHTML = `
    <button type="button" class="wt-close" id="wtClose" aria-label="بستن">✕</button>
    <div class="wt-header">
      ${displayArt ? `<span class="wt-art-badge ${articleClass(displayArt)}">${esc(displayArt)}</span>` : ''}
      <span class="wt-word">${esc(displayWord)}</span>
      ${germanSpeakBtn(fullDe, { size: 'md', title: 'پخش تلفظ آلمانی' })}
    </div>
    <div class="wt-meta-row">
      <span class="wt-location wt-ext-badge">🌐 خارج از لیست لغات درس</span>
      ${hint?.role ? `<span class="wt-srs-chip">${esc(hint.role)}</span>` : ''}
      ${hint?.case ? `<span class="wt-srs-chip">${esc(hint.case)}</span>` : ''}
    </div>
    <div class="wt-ext-fa-box">
      <label for="wtExtFaInput">معنی فارسی (قابل ویرایش قبل از ذخیره)</label>
      <input type="text" id="wtExtFaInput" value="${esc(initialFa)}" placeholder="مثلاً: رفتن، مهم، ساختمان...">
    </div>
    ${hint?.ex ? `<div class="wt-examples">
      <div class="wt-example">${renderSentenceWithAudio(hint.ex, hint.exMean || '', '', { className: 'tooltip-example', showMarks: false, itemType: 'example', sourceLabel: 'از داستان', lessonId: lessonNow?.id || '', lessonTitle: lessonNow?.title || '' })}</div>
    </div>` : ''}
    <div class="wt-actions">
      <button type="button" class="btn btn-sm" id="wtSpeak">🔊 تلفظ</button>
      <button type="button" class="btn btn-sm${fCount > 0 ? '' : ' btn-primary'} wt-folder-btn ${fCount > 0 ? 'has-saved' : ''}" id="wtFolder" title="${esc(extBmInfo.title)}"${extBmInfo.styleAttr}>${bookmarkIconSvg(fCount > 0, 15)} ذخیره در پوشه${fCount > 0 ? ` (${fCount})` : ''}</button>
      <button type="button" class="btn btn-sm" id="wtAddToLesson">➕ افزودن به لغات درس</button>
    </div>
  `;
        modal.classList.add('active');
        document.body.classList.add('locked');

        document.getElementById('wtClose')?.addEventListener('click', closeWordTooltip);
        document.getElementById('wtSpeak')?.addEventListener('click', () => speakTTS(fullDe));
        document.getElementById('wtFolder')?.addEventListener('click', () => {
            const customFa = (document.getElementById('wtExtFaInput')?.value || '').trim();
            const itemObj = {
                type: 'word',
                refId: '',
                bookId: state.activeBookId || '',
                lessonId: lessonNow?.id || '',
                lessonTitle: lessonNow?.title || '',
                source: 'داستان / خارج از درس' + (lessonNow ? ' · ' + lessonNow.title : ''),
                de: fullDe,
                fa: customFa,
                art: displayArt,
                plural: '',
                audio: '',
                ex: hint?.ex || '',
                exMean: hint?.exMean || ''
            };
            openSaveSheet(itemObj, {
                showMarks: false,
                showGrammar: false,
                allowEditFa: true,
                onChange: () => {
                    const info = getBookmarkInfoForItem({ type: 'word', refId: '', de: itemObj.de }, activeWordFolderFilter);
                    const updated = info.count;
                    const fb = document.getElementById('wtFolder');
                    if (fb) {
                        fb.classList.toggle('has-saved', updated > 0);
                        fb.classList.toggle('btn-primary', updated === 0);
                        applyBookmarkColorStyle(fb, info);
                        fb.innerHTML = `${bookmarkIconSvg(updated > 0, 15)} ذخیره در پوشه${updated > 0 ? ` (${updated})` : ''}`;
                    }
                    const cfTab = document.getElementById('tab-folders');
                    if (cfTab && !cfTab.classList.contains('hidden')) renderFoldersTab();
                }
            });
        });
        document.getElementById('wtAddToLesson')?.addEventListener('click', () => {
            const targetLesson = getLesson();
            if (!targetLesson) return;
            if (!Array.isArray(targetLesson.words)) targetLesson.words = [];
            const exists = targetLesson.words.some(w => cleanWordToken(w.de) === cleanWordToken(displayWord));
            if (exists) {
                toast('این لغت قبلاً در لیست درس وجود دارد', 'warning');
                return;
            }
            const customFa = (document.getElementById('wtExtFaInput')?.value || '').trim() || '—';
            const nw = {
                id: 'w-' + uid(),
                de: displayWord,
                fa: customFa,
                art: displayArt || '–',
                plural: '',
                ex: hint?.ex || '',
                exMean: hint?.exMean || '',
                status: 'new',
                srs: { box: 1, nextReview: 0, reps: 0, lapses: 0 }
            };
            targetLesson.words.unshift(nw);
            save();
            renderWordTable();
            renderCards();
            renderFolders();
            toast(`✅ «${displayWord}» به لغات درس اضافه شد`, 'success');
            closeWordTooltip();
        });
        wireSentenceAudio(content);
        wireGermanSpeakButtons(content);
        if (!modal._backdropWired) {
            modal._backdropWired = true;
            modal.addEventListener('click', e => {
                if (e.target === modal) closeWordTooltip();
            });
        }
    }

    function showWordTooltip(wordText, lessonId, isActive, wordId) {
        const result = findWordResultForTooltip(wordText, lessonId, wordId);
        if (!result) {
            showExternalWordTooltip(wordText);
            return;
        }
        const w = result.word;
        const modal = document.getElementById('wordTooltipModal');
        const content = document.getElementById('wordTooltipContent');
        if (!modal || !content) return;
        const lesson = result.lesson;
        const locationLabel = result.isActiveLesson ? '📖 این درس' : `📚 ${esc(lesson.title)}`;
        const wordFull = getFullGermanWord(w);
        const st = normalizeStatus(w);
        const statusMap = {
            good: { label: '✅ بلدم', cls: 'good' },
            learning: { label: '🟡 در حال یادگیری', cls: 'learning' },
            bad: { label: '🔴 نیاز به مرور', cls: 'bad' },
            new: { label: '🆕 جدید', cls: 'new' }
        };
        const stInfo = statusMap[st] || statusMap.new;
        const boxNum = (w.srs && w.srs.box) ? w.srs.box : 1;
        const cardExamples = (typeof buildExamplesForCard === 'function' ? buildExamplesForCard(w) : []).slice(0, 2);
        if (!cardExamples.length && w.ex && w.ex.trim()) {
            cardExamples.push({ de: w.ex, fa: w.exMean || '', audio: w.exAudio || '' });
        }

        const renderTooltipMarkState = () => {
            const hBtn = document.getElementById('wtHeart');
            const sBtn = document.getElementById('wtStar');
            const fBtn = document.getElementById('wtFire');
            if (hBtn) { hBtn.classList.toggle('active-heart', !!w.heart); hBtn.innerHTML = w.heart ? '❤️' : '🤍'; }
            if (sBtn) { sBtn.classList.toggle('active-star', !!w.star); sBtn.innerHTML = w.star ? '⭐' : '☆'; }
            if (fBtn) { fBtn.classList.toggle('active-fire', !!w.fire); fBtn.innerHTML = '🔥'; }
        };

        const wtBmInfo = getBookmarkInfoForItem({ type: 'word', refId: w.id, de: wordFull }, activeWordFolderFilter);
        const fCount = wtBmInfo.count;

        content.innerHTML = `
    <button type="button" class="wt-close" id="wtClose" aria-label="بستن">✕</button>
    <div class="wt-header">
      ${w.art && w.art !== '–' ? `<span class="wt-art-badge ${articleClass(w.art)}">${esc(w.art)}</span>` : ''}
      <span class="wt-word">${esc(w.de)}</span>
      ${germanSpeakBtn(wordFull, { size: 'md', title: 'پخش تلفظ آلمانی' })}
    </div>
    ${w.plural && w.plural !== '–' ? `<div class="wt-plural-row"><span class="wt-plural">جمع: <strong>${esc(w.plural)}</strong> ${germanSpeakBtn(w.plural, { size: 'sm', title: 'پخش جمع' })}</span></div>` : ''}
    <div class="wt-fa">${esc(w.fa)}</div>
    <div class="wt-meta-row">
      <span class="wt-location">${locationLabel}</span>
      <span class="wt-srs-chip status-${stInfo.cls}">${stInfo.label} · جعبه ${boxNum}</span>
    </div>
    ${cardExamples.length ? `<div class="wt-examples">
      ${cardExamples.map(ex => `<div class="wt-example">${renderSentenceWithAudio(ex.de, ex.fa || '', ex.audio || '', { className: 'tooltip-example', showMarks: false, itemType: 'example', sourceLabel: 'مثال لغت: ' + wordFull, lessonId: lesson.id, lessonTitle: lesson.title })}</div>`).join('')}
    </div>` : ''}
    <div class="wt-actions">
      <button type="button" class="btn btn-sm btn-primary" id="wtSpeak">🔊 تلفظ</button>
      <button type="button" class="btn btn-sm wt-mark-btn ${w.heart ? 'active-heart' : ''}" id="wtHeart" title="موردعلاقه">${w.heart ? '❤️' : '🤍'}</button>
      <button type="button" class="btn btn-sm wt-mark-btn ${w.star ? 'active-star' : ''}" id="wtStar" title="مهم">${w.star ? '⭐' : '☆'}</button>
      <button type="button" class="btn btn-sm wt-mark-btn ${w.fire ? 'active-fire' : ''}" id="wtFire" title="خیلی مهم">🔥</button>
      <button type="button" class="btn btn-sm wt-folder-btn ${fCount > 0 ? 'has-saved' : ''}" id="wtFolder" title="${esc(wtBmInfo.title)}"${wtBmInfo.styleAttr}>${bookmarkIconSvg(fCount > 0, 15)} ذخیره${fCount > 0 ? ` (${fCount})` : ''}</button>
      <button type="button" class="btn btn-sm wt-open-full-btn" id="wtOpenFull">📖 کارت کامل</button>
    </div>
  `;
        modal.classList.add('active');
        document.body.classList.add('locked');

        document.getElementById('wtClose')?.addEventListener('click', closeWordTooltip);
        document.getElementById('wtSpeak')?.addEventListener('click', () => speakTTS(wordFull));
        document.getElementById('wtHeart')?.addEventListener('click', () => {
            toggleHeart(w.id);
            renderTooltipMarkState();
        });
        document.getElementById('wtStar')?.addEventListener('click', () => {
            toggleStar(w.id);
            renderTooltipMarkState();
        });
        document.getElementById('wtFire')?.addEventListener('click', () => {
            toggleFire(w.id);
            renderTooltipMarkState();
        });
        document.getElementById('wtFolder')?.addEventListener('click', () => {
            openSaveSheetForWord(w, () => {
                renderWordTable();
                renderCards();
                const info = getBookmarkInfoForItem({ type: 'word', refId: w.id, de: wordFull }, activeWordFolderFilter);
                const updatedCount = info.count;
                const fb = document.getElementById('wtFolder');
                if (fb) {
                    fb.classList.toggle('has-saved', updatedCount > 0);
                    applyBookmarkColorStyle(fb, info);
                    fb.innerHTML = `${bookmarkIconSvg(updatedCount > 0, 15)} ذخیره${updatedCount > 0 ? ` (${updatedCount})` : ''}`;
                }
            }, lesson);
        });
        document.getElementById('wtOpenFull')?.addEventListener('click', () => {
            closeWordTooltip();
            if (!result.isActiveLesson) {
                if (practice.active) exitPractice();
                state.activeLessonId = lesson.id;
                save();
                renderAll();
                populateLessonTargets();
            }
            setTimeout(() => openWordView(w.id), 180);
        });
        wireSentenceAudio(content);
        wireClickableWords(content);
        wireGermanSpeakButtons(content);

        if (!modal._backdropWired) {
            modal._backdropWired = true;
            modal.addEventListener('click', e => {
                if (e.target === modal) closeWordTooltip();
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // BUILD EXAMPLES FOR CARD
    // ═══════════════════════════════════════════════════════════════════
    function buildExamplesForCard(w) {
        const examples = [];
        if (w.ex && w.ex.trim()) {
            examples.push({ de: w.ex, fa: w.exMean || '', audio: w.exAudio || '', source: 'main' });
        }
        (w.contextExamples || []).forEach(cx => {
            if (cx && cx.de) {
                examples.push({ de: cx.de, fa: cx.fa || '', audio: cx.audio || cx.audioUrl || '', source: 'context', type: cx.type || '' });
            }
        });
        (w.extraExamples || []).forEach(ex => {
            if (typeof ex === 'string') {
                examples.push({ de: ex, fa: '', audio: '', source: 'extra' });
            } else if (ex && ex.de) {
                examples.push({ de: ex.de, fa: ex.fa || '', audio: ex.audio || ex.audioUrl || '', source: 'extra' });
            }
        });
        if (examples.length < 2 && w.de) {
            const autoExamples = generateAutoExamples(w);
            autoExamples.forEach(ae => {
                if (!examples.some(e => e.de.toLowerCase() === ae.de.toLowerCase())) {
                    examples.push(ae);
                }
            });
        }
        return examples;
    }

    function generateAutoExamples(w) {
        const out = [];
        const de = w.de;
        const art = w.art || '';
        const fa = w.fa || '';
        const plural = w.plural && w.plural !== '–' ? w.plural : '';
        if (['der', 'die', 'das'].includes(art)) {
            out.push({ de: `Das ist ${art} ${de}.`, fa: `این ${fa} است.`, audio: '', source: 'auto' });
            if (plural) {
                out.push({ de: `Die ${plural} sind hier.`, fa: `${fa}ها اینجا هستند.`, audio: '', source: 'auto' });
            } else {
                out.push({ de: `Ich sehe ${art} ${de}.`, fa: `من ${fa} را می‌بینم.`, audio: '', source: 'auto' });
            }
        } else if (art === 'Verb') {
            out.push({ de: `Ich kann ${de}.`, fa: `من می‌توانم ${fa}.`, audio: '', source: 'auto' });
            out.push({ de: `Er will ${de}.`, fa: `او می‌خواهد ${fa}.`, audio: '', source: 'auto' });
        } else if (art === 'Adj') {
            out.push({ de: `Das ist sehr ${de}.`, fa: `این خیلی ${fa} است.`, audio: '', source: 'auto' });
            out.push({ de: `Ich finde es ${de}.`, fa: `من آن را ${fa} می‌دانم.`, audio: '', source: 'auto' });
        } else if (art === 'Adv') {
            out.push({ de: `Er macht das ${de}.`, fa: `او آن را ${fa} انجام می‌دهد.`, audio: '', source: 'auto' });
            out.push({ de: `Sie sagt das ${de}.`, fa: `او آن را ${fa} می‌گوید.`, audio: '', source: 'auto' });
        } else {
            out.push({ de: `${de}`, fa: fa, audio: '', source: 'auto' });
            out.push({ de: `Ich kenne ${de}.`, fa: `من ${fa} را می‌شناسم.`, audio: '', source: 'auto' });
        }
        return out;
    }

    // ═══════════════════════════════════════════════════════════════════
    // OPEN WORD VIEW
    // ═══════════════════════════════════════════════════════════════════
    function extractAllWordMeanings(word) {
        const list = [];
        const seen = new Set();
        const pushMeaning = raw => {
            const s = String(raw || '').trim();
            if (!s) return;
            const key = s.toLowerCase().replace(/\s+/g, ' ');
            if (seen.has(key)) return;
            seen.add(key);
            list.push(s);
        };
        const splitPreservingParens = text => {
            const out = [];
            let buf = '';
            let depth = 0;
            for (const ch of String(text || '')) {
                if (ch === '(' || ch === '（') { depth++; buf += ch; }
                else if (ch === ')' || ch === '）') { depth = Math.max(0, depth - 1); buf += ch; }
                else if (depth === 0 && (ch === '،' || ch === '؛' || ch === ';' || ch === '/' || ch === '\n')) {
                    if (buf.trim()) out.push(buf.trim());
                    buf = '';
                } else {
                    buf += ch;
                }
            }
            if (buf.trim()) out.push(buf.trim());
            return out;
        };
        if (word && word.fa) {
            splitPreservingParens(word.fa).forEach(pushMeaning);
        }
        ['meanings', 'altMeanings', 'otherMeanings', 'faAll', 'definitions'].forEach(field => {
            const val = word && word[field];
            if (Array.isArray(val)) {
                val.forEach(item => {
                    if (typeof item === 'string') splitPreservingParens(item).forEach(pushMeaning);
                    else if (item && item.fa) pushMeaning(item.fa);
                    else if (item && item.text) pushMeaning(item.text);
                });
            } else if (typeof val === 'string' && val.trim()) {
                splitPreservingParens(val).forEach(pushMeaning);
            }
        });
        return list;
    }

    function renderAllWordMeaningsHtml(word) {
        const meanings = extractAllWordMeanings(word);
        if (!meanings.length) {
            return `<div class="word-view-fa">${formatBidiInline(word.fa || '–')}</div>`;
        }
        if (meanings.length === 1) {
            return `<div class="word-view-fa">${formatBidiInline(meanings[0])}</div>`;
        }
        return `<div class="word-view-fa wv-all-meanings-box">
          <div class="wv-meanings-label">همه معانی (${meanings.length})</div>
          <div class="wv-meanings-chips">${meanings.map((m, i) => `<span class="wv-meaning-chip"><span class="wv-meaning-idx">${i + 1}</span>${formatBidiInline(m)}</span>`).join('')}</div>
        </div>`;
    }

    function openWordView(wordId) {
        const word = getWords().find(w => w.id === wordId);
        if (!word) { toast('کلمه پیدا نشد', 'error'); return; }
        const modal = document.getElementById('wordViewModal');
        const content = document.getElementById('wordViewContent');
        const notes = word.notes || [];
        const st = normalizeStatus(word);
        const srs = ensureSrs(word);
        const statusLabels = { new: 'جدید ⚪', learning: 'در یادگیری 🟡', good: 'مسلط 🟢', bad: 'بلد نیستم ❌' };
        const wt = getWordType(word);
        const forms = word.forms || {};
        const synonyms = word.synonyms || [];
        const related = word.related || [];
        const collocations = word.collocations || [];
        const commonMistakes = word.commonMistakes || [];
        const contextExamples = word.contextExamples || [];
        const formLabels = { present: 'حال', past: 'گذشته', perfect: 'ماضی نقلی', future: 'آینده', imperative: 'امری', participle: 'اسم مفعول' };
        const allExamples = buildExamplesForCard(word);
        const wordFull = getFullGermanWord(word);

        let html = `
    <button class="word-view-close" id="wvClose">✕</button>
    <button class="word-view-edit-btn" id="wvEdit">✏️ ادیت</button>
    <button class="word-view-delete-btn" id="wvDelete">🗑 حذف</button>
    <div class="word-view-header">
      ${word.art && word.art !== '–' ? `<span class="word-view-art ${articleClass(word.art)}">${esc(word.art)}</span>` : ''}
      <span class="word-view-de">${esc(word.de)}</span>
      ${germanSpeakBtn(wordFull, { size: 'md', title: 'پخش تلفظ آلمانی' })}
      ${word.plural && word.plural !== '–' ? `<span class="word-view-plural">جمع: ${esc(word.plural)}${germanSpeakBtn(word.plural, { size: 'sm', title: 'پخش جمع' })}</span>` : ''}
    </div>
    ${word.ipa ? `<div class="word-view-ipa">🔊 ${esc(word.ipa)}</div>` : ''}
    ${renderAllWordMeaningsHtml(word)}
    ${(word.difficulty || word.category || (Array.isArray(word.tags) && word.tags.length)) ? `
      <div class="wv-meta-row">
        ${word.difficulty ? `<span class="wv-meta-chip difficulty">سطح ${esc(word.difficulty)}</span>` : ''}
        ${word.category ? `<span class="wv-meta-chip category">${esc({ prep: 'حرف اضافه', verb: 'فعل', noun: 'اسم', adv: 'قید', pron: 'ضمیر', adj: 'صفت', phrase: 'عبارت' }[word.category] || word.category)}</span>` : ''}
        ${(Array.isArray(word.tags) ? word.tags : []).map(t => `<span class="wv-meta-chip tag">#${esc(t)}</span>`).join('')}
      </div>` : ''}
    <div class="word-view-actions-row">
      <span class="word-type-badge ${wt.type}">${wt.icon} ${wt.label}</span>
      <button class="btn btn-sm btn-primary" id="wvSpeak">🔊 تلفظ</button>
      <button class="btn btn-sm ${word.heart ? 'btn-heart' : ''}" id="wvHeart" style="${word.heart ? 'background:var(--heart-color);color:#fff;' : ''}">${word.heart ? '❤️' : '🤍'} موردعلاقه</button>
      <button class="btn btn-sm ${word.star ? 'btn-star' : ''}" id="wvStar" style="${word.star ? 'background:var(--warning);color:#000;' : ''}">${word.star ? '⭐' : '☆'} مهم</button>
      <button class="btn btn-sm ${word.fire ? 'btn-fire' : ''}" id="wvFire" style="${word.fire ? 'background:var(--fire-color);color:#fff;' : ''}">🔥 خیلی مهم</button>
      <span class="btn btn-sm" style="background:${st === 'good' ? 'var(--accent)' : st === 'learning' ? 'var(--warning)' : st === 'bad' ? 'var(--danger)' : 'var(--bg-3)'};color:${st === 'new' ? 'var(--text)' : st === 'learning' ? '#1a1408' : '#fff'};border:${st === 'new' ? '1px solid var(--border-strong)' : 'none'};cursor:default;">${statusLabels[st] || st}</span>
      <span class="btn btn-sm" style="background:var(--bg-3);cursor:default;">📦 جعبه ${srs.box}</span>
    </div>
    <div class="word-view-media-row">
      ${(() => { const info = getBookmarkInfoForItem({ type: 'word', refId: word.id, de: wordFull }, activeWordFolderFilter); const fc = info.count; return `<button class="btn btn-sm wv-save-btn${fc > 0 ? ' has-folders' : ''}" id="wvFolder" title="${esc(info.title)}"${info.styleAttr}>${bookmarkIconSvg(fc > 0, 15)} ذخیره (${fc})</button>`; })()}
      <button class="btn btn-sm" id="wvAddVideo" style="background:var(--info);color:#fff;">🎬 ویدیو (${(word.videos || []).length})</button>
      <button class="btn btn-sm" id="wvAddAudio" style="background:var(--purple);color:#fff;">🎙 آدیو (${(word.audios || []).length})</button>
    </div>
  `;
        const nonContextExamples = allExamples.filter(ex => ex.source !== 'context');
        if (nonContextExamples.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--warning);">
      <h4>📚 جملات نمونه (${nonContextExamples.length})</h4>
      <div class="extra-examples-list">
        ${nonContextExamples.map(ex => {
                const sourceBadge = ex.source === 'auto'
                    ? `<span class="ex-source-badge auto">🤖 خودکار</span>`
                    : ex.source === 'extra'
                        ? `<span class="ex-source-badge extra">➕ اضافه</span>`
                        : '';
                return `<div class="extra-example-item ${ex.source === 'main' ? 'main-example' : ''}">
            ${sourceBadge}
            ${renderSentenceWithAudio(ex.de, ex.fa, ex.audio, { className: 'wv-example', showMarks: false, itemType: 'example', sourceLabel: 'مثال لغت: ' + wordFull })}
          </div>`;
            }).join('')}
      </div>
    </div>`;
        }
        const formsKeys = Object.keys(forms).filter(k => forms[k] && String(forms[k]).trim());
        if (formsKeys.length) {
            html += `<div class="word-view-section"><h4>🔤 صرف فعل</h4><div class="conjugation-grid">`;
            formsKeys.forEach(key => {
                html += `<div class="conj-row"><span class="conj-label">${esc(formLabels[key] || key)}</span><span class="conj-value">${esc(forms[key])}${germanSpeakBtn(forms[key], { size: 'sm', title: 'پخش' })}</span></div>`;
            });
            html += `</div></div>`;
        }
        if (collocations.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--info);">
      <h4>🔗 ترکیب‌های رایج</h4>
      <div class="chips-list">${collocations.map(c => {
                const de = c.de || c;
                return `<span class="chip collocation">${esc(de)}${c.fa ? ' — ' + esc(c.fa) : ''}${germanSpeakBtn(de, { size: 'xs', title: 'پخش' })}</span>`;
            }).join('')}</div>
    </div>`;
        }
        if (synonyms.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--accent);">
      <h4>🔗 مترادف‌ها</h4>
      <div class="chips-list">${synonyms.map(s => `<span class="chip synonym">${esc(s)}${germanSpeakBtn(s, { size: 'xs', title: 'پخش' })}</span>`).join('')}</div>
    </div>`;
        }
        if (related.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--purple);">
      <h4>📎 کلمات مرتبط</h4>
      <div class="chips-list">${related.map(s => `<span class="chip related">${esc(s)}${germanSpeakBtn(s, { size: 'xs', title: 'پخش' })}</span>`).join('')}</div>
    </div>`;
        }
        if (contextExamples.length) {
            const ctxLabels = {
                time: '🕒 زمان', place: '📍 مکان', person: '👤 شخص', direction: '🧭 جهت',
                origin: '🏁 مبدأ', exception: '⚠️ استثنا', transport: '🚗 وسیله نقلیه',
                purpose: '🎯 هدف', route: '🛣 مسیر', opposition: '↔️ تقابل',
                absence: '🚫 نبود', movement: '🚶 حرکت', static: '📌 ثابت',
                city: '🏙 شهر', traffic: '🚦 ترافیک', question: '❓ سؤالی',
                negative: '🚫 منفی', past: '⏪ گذشته', car: '🚘 ماشین',
                travel: '✈️ سفر', help: '🤝 کمک', map: '🗺 نقشه', object: '📦 مفعول'
            };
            html += `<div class="word-view-section" style="border-right-color:var(--info);">
      <h4>🎯 جملات در بافت (${contextExamples.length})</h4>
      <div class="extra-examples-list">
        ${contextExamples.map(ex => {
                const typeLabel = ex.type ? (ctxLabels[ex.type] || ex.type) : '';
                return `<div class="extra-example-item">
            ${typeLabel ? `<div class="context-type">${esc(typeLabel)}</div>` : ''}
            ${renderSentenceWithAudio(ex.de || '', ex.fa || '', ex.audio || '', { className: 'wv-example', showMarks: false, itemType: 'example', sourceLabel: 'بافت لغت: ' + wordFull })}
          </div>`;
            }).join('')}
      </div>
    </div>`;
        }
        if (word.note) {
            html += `<div class="word-view-section" style="border-right-color:var(--info);">
      <h4>📝 یادداشت</h4>
      <div class="wv-note-body">${formatBidiProse(word.note)}</div>
    </div>`;
        }
        if (notes.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--warning);">
      <h4>💡 نکات (${notes.length})</h4>
      <div class="notes-inline-list">${notes.map(n => `<div class="note-inline-item">${formatBidi(n)}</div>`).join('')}</div>
    </div>`;
        }
        if (commonMistakes.length) {
            html += `<div class="word-view-section" style="border-right-color:var(--danger);">
      <h4>⚠️ اشتباهات رایج</h4>
      <div class="notes-inline-list">${commonMistakes.map(m => `<div class="note-inline-item mistake-item">${formatBidi(m)}</div>`).join('')}</div>
    </div>`;
        }
        content.innerHTML = html;
        modal.classList.add('active');
        document.body.classList.add('locked');

        document.getElementById('wvClose').addEventListener('click', () => {
            modal.classList.remove('active');
            document.body.classList.remove('locked');
        });
        document.getElementById('wvEdit').addEventListener('click', () => {
            modal.classList.remove('active');
            document.body.classList.remove('locked');
            openWordEdit(word.id);
        });
        document.getElementById('wvDelete').addEventListener('click', async () => {
            if (!(await appConfirm(`حذف «${word.de}»؟`))) return;
            const l = getLesson();
            l.words = l.words.filter(x => x.id !== word.id);
            save();
            modal.classList.remove('active');
            document.body.classList.remove('locked');
            renderAll(); populateLessonTargets();
            toast('حذف شد', 'success');
        });
        document.getElementById('wvSpeak').addEventListener('click', () => speakTTS(wordFull));
        document.getElementById('wvHeart').addEventListener('click', () => {
            toggleHeart(word.id);
            modal.classList.remove('active');
            document.body.classList.remove('locked');
        });
        document.getElementById('wvStar').addEventListener('click', () => {
            toggleStar(word.id);
            modal.classList.remove('active');
            document.body.classList.remove('locked');
        });
        document.getElementById('wvFire').addEventListener('click', () => {
            toggleFire(word.id);
            modal.classList.remove('active');
            document.body.classList.remove('locked');
        });
        document.getElementById('wvFolder')?.addEventListener('click', () => {
            openSaveSheetForWord(word, () => {
                const btn = document.getElementById('wvFolder');
                const info = getBookmarkInfoForItem({ type: 'word', refId: word.id, de: wordFull }, activeWordFolderFilter);
                const fc = info.count;
                if (btn) {
                    btn.classList.toggle('has-folders', fc > 0);
                    applyBookmarkColorStyle(btn, info);
                    btn.innerHTML = `${bookmarkIconSvg(fc > 0, 15)} ذخیره (${fc})`;
                }
                renderWordTable();
                renderCards();
            });
        });
        document.getElementById('wvAddVideo')?.addEventListener('click', () => {
            modal.classList.remove('active');
            document.body.classList.remove('locked');
            openWordMediaModal(word.id, 'video');
        });
        document.getElementById('wvAddAudio')?.addEventListener('click', () => {
            modal.classList.remove('active');
            document.body.classList.remove('locked');
            openWordMediaModal(word.id, 'audio');
        });
        wireClickableWords(content);
        wireSentenceAudio(content);
        wireGermanSpeakButtons(content);
        modal.addEventListener('click', e => {
            if (e.target === modal) { modal.classList.remove('active'); document.body.classList.remove('locked'); }
        }, { once: true });
        if (autoPlayWord) setTimeout(() => speakTTS(wordFull), 200);
    }

    // ═══════════════════════════════════════════════════════════════════
    // OPEN WORD EDIT
    // ═══════════════════════════════════════════════════════════════════
    function openWordEdit(wordId) {
        const word = getWords().find(w => w.id === wordId);
        if (!word) { toast('کلمه پیدا نشد', 'error'); return; }
        const modal = document.getElementById('wordEditModal');
        const content = document.getElementById('wordEditContent');
        const forms = word.forms || {};
        const formLabels = { ich: 'ich', du: 'du', 'er/sie/es': 'er/sie/es', wir: 'wir', ihr: 'ihr', 'sie/Sie': 'sie/Sie', present: 'حال', past: 'گذشته', perfect: 'ماضی نقلی', future: 'آینده', imperative: 'امری', participle: 'اسم مفعول' };
        const activeFormKeys = Array.from(new Set([
            ...['ich', 'du', 'er/sie/es', 'wir', 'ihr', 'sie/Sie'].filter(k => Object.prototype.hasOwnProperty.call(forms, k) || word.art === 'Verb'),
            ...['present', 'past', 'perfect', 'future', 'imperative', 'participle'].filter(k => Object.prototype.hasOwnProperty.call(forms, k) || word.art !== 'Verb'),
            ...Object.keys(forms)
        ]));
        const safeFormId = k => 'weForm_' + k.replace(/[^a-zA-Z0-9]/g, '_');
        const synonyms = (word.synonyms || []).join(', ');
        const related = (word.related || []).join(', ');
        const notes = (word.notes || []).join('\n');
        const collocations = (word.collocations || []).map(c => (c.de || c) + (c.fa ? ' | ' + c.fa : '')).join('\n');
        const extraExamples = (word.extraExamples || []).map(ex => {
            const de = typeof ex === 'string' ? ex : ex.de;
            const fa = typeof ex === 'string' ? '' : ex.fa;
            return de + ' | ' + fa;
        }).join('\n');
        let html = `
    <div class="word-edit-header"><h3>✏️ ویرایش کامل لغت</h3><button class="word-edit-close" id="weClose">✕</button></div>
    <div class="word-edit-form-group">
      <h4>📝 اطلاعات اصلی</h4>
      <div class="word-edit-row">
        <div class="word-edit-field"><label>کلمه آلمانی *</label><input id="weDe" value="${esc(word.de || '')}" dir="ltr"></div>
        <div class="word-edit-field"><label>نوع کلمه</label>
          <select id="weArt">
            <option value="–" ${word.art === '–' ? 'selected' : ''}>–</option>
            <option value="der" ${word.art === 'der' ? 'selected' : ''}>der</option>
            <option value="die" ${word.art === 'die' ? 'selected' : ''}>die</option>
            <option value="das" ${word.art === 'das' ? 'selected' : ''}>das</option>
            <option value="Verb" ${word.art === 'Verb' ? 'selected' : ''}>Verb</option>
            <option value="Adj" ${word.art === 'Adj' ? 'selected' : ''}>Adj</option>
            <option value="Adv" ${word.art === 'Adv' ? 'selected' : ''}>Adv</option>
          </select>
        </div>
      </div>
      <div class="word-edit-row">
        <div class="word-edit-field"><label>جمع</label><input id="wePlural" value="${esc(word.plural || '')}" dir="ltr"></div>
        <div class="word-edit-field"><label>ترجمه فارسی *</label><input id="weFa" value="${esc(word.fa || '')}"></div>
      </div>
      <div class="word-edit-row">
        <div class="word-edit-field"><label>IPA</label><input id="weIpa" value="${esc(word.ipa || '')}" dir="ltr"></div>
        <div class="word-edit-field"><label>سطح</label><input id="weDifficulty" value="${esc(word.difficulty || '')}" dir="ltr"></div>
      </div>
    </div>
    <div class="word-edit-form-group">
      <h4>📌 جمله مثال</h4>
      <div class="word-edit-field"><label>جمله آلمانی</label><input id="weEx" value="${esc(word.ex || '')}" dir="ltr"></div>
      <div class="word-edit-field"><label>ترجمه جمله</label><input id="weExMean" value="${esc(word.exMean || '')}"></div>
      <div class="word-edit-field"><label>🎵 لینک صوتی جمله</label><input id="weExAudio" value="${esc(word.exAudio || '')}" dir="ltr"></div>
    </div>
    <div class="word-edit-form-group">
      <h4>🔤 صرف فعل</h4>
      ${activeFormKeys.map(key => `<div class="word-edit-field"><label>${esc(formLabels[key] || key)}</label><input id="${safeFormId(key)}" value="${esc(forms[key] || '')}" dir="ltr"></div>`).join('')}
    </div>
    <div class="word-edit-form-group"><h4>🔗 مترادف‌ها (با کاما)</h4><div class="word-edit-field"><input id="weSynonyms" value="${esc(synonyms)}" dir="ltr"></div></div>
    <div class="word-edit-form-group"><h4>📎 کلمات مرتبط (با کاما)</h4><div class="word-edit-field"><input id="weRelated" value="${esc(related)}" dir="ltr"></div></div>
    <div class="word-edit-form-group"><h4>🎯 ترکیب‌های رایج (هر خط: آلمانی | فارسی)</h4><div class="word-edit-field"><textarea id="weCollocations" dir="ltr">${esc(collocations)}</textarea></div></div>
    <div class="word-edit-form-group"><h4>📚 جملات بیشتر (هر خط: آلمانی | فارسی)</h4><div class="word-edit-field"><textarea id="weExtraExamples" dir="ltr">${esc(extraExamples)}</textarea></div></div>
    <div class="word-edit-form-group"><h4>📝 یادداشت</h4><div class="word-edit-field"><textarea id="weNote">${esc(word.note || '')}</textarea></div></div>
    <div class="word-edit-form-group"><h4>💡 نکات (هر خط یک نکته)</h4><div class="word-edit-field"><textarea id="weNotes">${esc(notes)}</textarea></div></div>
    <div class="word-edit-actions">
      <button class="btn btn-primary" id="weSave">💾 ذخیره</button>
      <button class="btn" id="weCancel">لغو</button>
    </div>
  `;
        content.innerHTML = html;
        modal.classList.add('active');
        document.body.classList.add('locked');
        const close = () => { modal.classList.remove('active'); document.body.classList.remove('locked'); };
        document.getElementById('weClose').addEventListener('click', close);
        document.getElementById('weCancel').addEventListener('click', close);
        document.getElementById('weSave').addEventListener('click', () => {
            const de = document.getElementById('weDe').value.trim();
            const fa = document.getElementById('weFa').value.trim();
            if (!de || !fa) { toast('کلمه و ترجمه لازمه', 'error'); return; }
            word.de = de;
            word.art = document.getElementById('weArt').value;
            word.plural = document.getElementById('wePlural').value.trim() || '–';
            word.fa = fa;
            word.ipa = document.getElementById('weIpa').value.trim();
            word.difficulty = document.getElementById('weDifficulty').value.trim();
            word.ex = document.getElementById('weEx').value.trim();
            word.exMean = document.getElementById('weExMean').value.trim();
            word.exAudio = document.getElementById('weExAudio').value.trim();
            const nextForms = Object.assign({}, word.forms || {});
            activeFormKeys.forEach(key => {
                const inp = document.getElementById(safeFormId(key));
                if (!inp) return;
                const val = inp.value.trim();
                if (val) nextForms[key] = val;
                else delete nextForms[key];
            });
            word.forms = nextForms;
            word.synonyms = document.getElementById('weSynonyms').value.split(',').map(s => s.trim()).filter(Boolean);
            word.related = document.getElementById('weRelated').value.split(',').map(s => s.trim()).filter(Boolean);
            const collocLines = document.getElementById('weCollocations').value.split(/\r?\n/);
            const collocs = [];
            collocLines.forEach(line => {
                if (!line.trim()) return;
                const sep = line.indexOf('|');
                if (sep < 1) { collocs.push({ de: line.trim(), fa: '' }); return; }
                collocs.push({ de: line.slice(0, sep).trim(), fa: line.slice(sep + 1).trim() });
            });
            word.collocations = collocs;
            const oldExtraByDe = new Map();
            (word.extraExamples || []).forEach(ex => {
                if (ex && typeof ex === 'object' && ex.de) oldExtraByDe.set(ex.de.trim().toLowerCase(), ex);
            });
            const extraLines = document.getElementById('weExtraExamples').value.split(/\r?\n/);
            const extra = [];
            extraLines.forEach(line => {
                if (!line.trim()) return;
                const sep = line.indexOf('|');
                if (sep < 1) return;
                const eDe = line.slice(0, sep).trim();
                const eFa = line.slice(sep + 1).trim();
                const prev = oldExtraByDe.get(eDe.toLowerCase());
                extra.push(prev && prev.audio ? { de: eDe, fa: eFa, audio: prev.audio } : { de: eDe, fa: eFa });
            });
            word.extraExamples = extra;
            word.note = document.getElementById('weNote').value.trim();
            word.notes = document.getElementById('weNotes').value.split(/\r?\n/).map(n => n.trim()).filter(Boolean);
            save();
            close();
            renderAll(); populateLessonTargets();
            toast('✅ تغییرات ذخیره شد', 'success');
        });
        modal.addEventListener('click', e => { if (e.target === modal) close(); }, { once: true });
    }

    // ═══════════════════════════════════════════════════════════════════
    // CONTENT TABS / GRID
    // ═══════════════════════════════════════════════════════════════════
    function renderContentTabs() {
        const cont = document.getElementById('contentTabs');
        if (!cont) return;
        const stories = getStories();
        const letters = getLetters();
        const dialogues = getDialogues();
        const chats = getChats();
        const counts = {
            all: stories.length + letters.length + dialogues.length + chats.length,
            story: stories.length,
            'letter-formal': letters.filter(l => l.type === 'letter-formal').length,
            'letter-informal': letters.filter(l => l.type === 'letter-informal').length,
            dialogue: dialogues.length,
            chat: chats.length
        };
        const tabs = [
            { key: 'all', label: '📚 همه' },
            { key: 'story', label: '📖 داستان' },
            { key: 'letter-formal', label: '📧 نامه رسمی' },
            { key: 'letter-informal', label: '💌 نامه غیررسمی' },
            { key: 'dialogue', label: '💬 دیالوگ' },
            { key: 'chat', label: '📱 چت' }
        ];
        cont.innerHTML = tabs.filter(t => t.key === 'all' || counts[t.key] > 0).map(t => `
    <button class="content-tab-btn ${currentContentType === t.key ? 'active' : ''}" data-content-type="${t.key}">
      ${t.label} <span class="content-tab-count">${counts[t.key]}</span>
    </button>
  `).join('');
        cont.querySelectorAll('[data-content-type]').forEach(btn => {
            btn.addEventListener('click', () => {
                currentContentType = btn.dataset.contentType;
                renderContentTabs();
                renderContentGrid();
            });
        });
    }

    function renderContentGrid() {
        const grid = document.getElementById('contentGrid');
        if (!grid) return;
        const stories = getStories();
        const letters = getLetters();
        const dialogues = getDialogues();
        const chats = getChats();
        let items = [];
        const typeFilter = currentContentType;
        if (typeFilter === 'all' || typeFilter === 'story') {
            stories.forEach(s => items.push({ ...s, _kind: 'story' }));
        }
        if (typeFilter === 'all' || typeFilter === 'letter-formal' || typeFilter === 'letter-informal') {
            letters.forEach(l => {
                if (typeFilter === 'all' || l.type === typeFilter) items.push({ ...l, _kind: 'letter' });
            });
        }
        if (typeFilter === 'all' || typeFilter === 'dialogue') {
            dialogues.forEach(d => items.push({ ...d, _kind: 'dialogue' }));
        }
        if (typeFilter === 'all' || typeFilter === 'chat') {
            chats.forEach(c => items.push({ ...c, _kind: 'chat' }));
        }
        if (!items.length) {
            grid.innerHTML = `<div class="empty">محتوایی در این دسته وجود ندارد</div>`;
            return;
        }
        grid.innerHTML = items.map(item => {
            const img = safeImageSrc(item.coverImage);
            const color = safeCoverColor(item.coverColor);
            let typeLabel = '';
            let typeClass = '';
            if (item._kind === 'story') { typeLabel = '📖 داستان'; typeClass = 'story'; }
            else if (item._kind === 'letter' && item.type === 'letter-formal') { typeLabel = '📧 رسمی'; typeClass = 'formal'; }
            else if (item._kind === 'letter') { typeLabel = '💌 غیررسمی'; typeClass = 'informal'; }
            else if (item._kind === 'dialogue') { typeLabel = '💬 دیالوگ'; typeClass = 'dialogue'; }
            else if (item._kind === 'chat') { typeLabel = item.type === 'formal' ? '📱 چت رسمی' : '📱 چت دوستانه'; typeClass = 'dialogue'; }
            const sents = Array.isArray(item.sentences) ? item.sentences : (Array.isArray(item.lines) ? item.lines : []);
            const richCount = sents.filter(sentenceHasRichGrammar).length;
            const metaBadges = [];
            if (sents.length) metaBadges.push(`${sents.length} جمله`);
            if (richCount) metaBadges.push(`📖 ${richCount} تحلیل`);
            else if (Array.isArray(item.grammarIds) && item.grammarIds.length) metaBadges.push(`📘 ${item.grammarIds.length} گرامر`);
            return `<div class="story-card-wrapper">
      <button class="story-card type-${typeClass}" style="--cover-color:${color};width:100%;" data-content-id="${item.id}" data-content-kind="${item._kind}">
        ${img ? `<img src="${esc(img)}" alt="">` : ''}
        <span class="story-type-badge">${typeLabel}</span>
        <span class="title" dir="auto">${formatBidiInline(item.title)}</span>
        ${metaBadges.length ? `<span class="story-card-meta">${esc(metaBadges.join(' · '))}</span>` : ''}
      </button>
      <button class="story-edit-btn" data-edit="${item.id}" data-edit-kind="${item._kind}" title="ویرایش">✏️</button>
      <button class="story-del-btn" data-del-story="${item.id}" data-del-kind="${item._kind}" title="حذف">✕</button>
    </div>`;
        }).join('');
        grid.querySelectorAll('[data-content-id]').forEach(btn => {
            btn.addEventListener('click', () => openContent(btn.dataset.contentId, btn.dataset.contentKind));
        });
        grid.querySelectorAll('[data-del-story]').forEach(btn => {
            btn.addEventListener('click', async e => {
                e.stopPropagation();
                const kind = btn.dataset.delKind;
                const id = btn.dataset.delStory;
                if (!(await appConfirm('حذف این محتوا؟'))) return;
                const l = getLesson();
                if (kind === 'story') l.stories = (l.stories || []).filter(x => x.id !== id);
                else if (kind === 'letter') l.letters = (l.letters || []).filter(x => x.id !== id);
                else if (kind === 'dialogue') l.dialogues = (l.dialogues || []).filter(x => x.id !== id);
                else if (kind === 'chat') l.chats = (l.chats || []).filter(x => x.id !== id);
                save(); renderContentTabs(); renderContentGrid(); populateLessonTargets();
                toast('حذف شد', 'success');
            });
        });
        grid.querySelectorAll('[data-edit]').forEach(btn => {
            btn.addEventListener('click', e => { e.stopPropagation(); loadContentForEdit(btn.dataset.edit, btn.dataset.editKind); });
        });
    }

    function openContent(id, kind) {
        if (kind === 'story') openStory(id);
        else if (kind === 'letter') openLetter(id);
        else if (kind === 'dialogue') openDialogue(id);
        else if (kind === 'chat') openChat(id);
    }

    function openChat(id) {
        const c = getChats().find(x => x.id === id);
        if (!c) return;
        currentStoryId = id;
        repeatCounter = 0;
        renderContentReader({
            title: c.title,
            type: 'chat',
            typeLabel: c.type === 'formal' ? '📱 چت رسمی' : '📱 چت دوستانه',
            description: c.description || '',
            audio: '',
            coverImage: c.coverImage,
            coverColor: c.coverColor,
            sentences: c.lines || [],
            itemId: id,
            isChat: true
        });
    }

    function openStory(id) {
        const s = getStories().find(x => x.id === id);
        if (!s) return;
        currentStoryId = id;
        repeatCounter = 0;
        renderContentReader({
            title: s.title, type: 'story', typeLabel: '📖 داستان',
            audio: s.audio, coverImage: s.coverImage, coverColor: s.coverColor,
            wordIds: s.wordIds || [], grammarIds: s.grammarIds || [],
            sentences: s.sentences, itemId: id
        });
    }

    function openLetter(id) {
        const l = getLetters().find(x => x.id === id);
        if (!l) return;
        currentStoryId = id;
        repeatCounter = 0;
        let sentences = [];
        if (Array.isArray(l.sentences) && l.sentences.length) {
            sentences = l.sentences;
        } else if (l.de) {
            const deLines = l.de.split(/\r?\n/);
            const faLines = (l.fa || '').split(/\r?\n/);
            const maxLen = Math.max(deLines.length, faLines.length);
            for (let i = 0; i < maxLen; i++) {
                const de = (deLines[i] || '').trim();
                const fa = (faLines[i] || '').trim();
                if (!de && !fa) {
                    sentences.push({ id: uid(), de: '', fa: '', audio: '', heart: false, star: false, fire: false });
                    continue;
                }
                const deParts = de.split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean);
                const faParts = fa.split(/(?<=[.!?؟])\s+/).map(x => x.trim()).filter(Boolean);
                if (deParts.length <= 1) {
                    sentences.push({ id: uid(), de, fa, audio: '', heart: false, star: false, fire: false });
                } else {
                    for (let j = 0; j < deParts.length; j++) {
                        sentences.push({ id: uid(), de: deParts[j], fa: faParts[j] || '', audio: '', heart: false, star: false, fire: false });
                    }
                }
            }
        }
        renderContentReader({
            title: l.title, type: l.type,
            typeLabel: l.type === 'letter-formal' ? '📧 نامه رسمی' : '💌 نامه غیررسمی',
            topic: l.topic || '',
            wordIds: l.wordIds || [], grammarIds: l.grammarIds || [],
            audio: l.audio, coverImage: l.coverImage, coverColor: l.coverColor,
            sentences, itemId: id, isLetter: true
        });
    }

    function openDialogue(id) {
        const d = getDialogues().find(x => x.id === id);
        if (!d) return;
        currentStoryId = id;
        repeatCounter = 0;
        renderContentReader({
            title: d.title, type: 'dialogue', typeLabel: '💬 دیالوگ',
            audio: d.audio, coverImage: d.coverImage, coverColor: d.coverColor,
            wordIds: d.wordIds || [], grammarIds: d.grammarIds || [],
            sentences: d.lines || [],
            itemId: id, isDialogue: true
        });
    }

    //     function renderContentReader(data) {
    //         const modal = document.getElementById('storyReaderModal');
    //         const body = document.getElementById('storyReaderBody');
    //         modal.classList.add('active');
    //         document.body.classList.add('locked');
    //         const audio = toDirectAudioUrl(data.audio);
    //         const coverImage = safeImageSrc(data.coverImage);
    //         const coverColor = safeCoverColor(data.coverColor);

    //         let navItems = [];
    //         let navKind = 'story';
    //         if (data.type === 'story') { navItems = getStories(); navKind = 'story'; }
    //         else if (data.type === 'letter-formal' || data.type === 'letter-informal') { navItems = getLetters(); navKind = 'letter'; }
    //         else if (data.type === 'dialogue') { navItems = getDialogues(); navKind = 'dialogue'; }
    //         else if (data.type === 'chat') { navItems = getChats(); navKind = 'chat'; }

    //         const currentIdx = navItems.findIndex(x => x.id === data.itemId);
    //         const hasPrev = currentIdx > 0;
    //         const hasNext = currentIdx < navItems.length - 1;

    //         let html = `<div class="story-reader-header-row">
    //       <div class="content-reader-type-badge type-${data.type}">${data.typeLabel}</div>
    //       <h2 class="story-reader-title">${esc(data.title)}</h2>
    //     </div>`;

    //         if (navItems.length > 1) {
    //             html += `<div class="story-quick-nav">`;
    //             navItems.forEach((st, i) => {
    //                 html += `<button class="story-quick-nav-btn ${st.id === data.itemId ? 'active' : ''}" data-jump-story="${st.id}" data-jump-kind="${navKind}">${i + 1}. ${esc(st.title)}</button>`;
    //             });
    //             html += `</div>`;
    //         }

    //         html += `<div class="story-reader-body-scroll" id="storyScrollBody">`;
    //         if (data.isLetter) {
    //             data.sentences.forEach(sent => {
    //                 if (!sent.de && !sent.fa) {
    //                     html += `<div class="letter-paragraph-break"></div>`;
    //                     return;
    //                 }
    //                 html += `<div class="story-sentence letter-line">`;
    //                 html += renderSentenceWithAudio(sent.de, sent.fa, sent.audio || '', { className: 'reader-sentence', sentenceObj: sent });
    //                 html += `</div>`;
    //             });
    //         } else if (data.isDialogue) {
    //             data.sentences.forEach(sent => {
    //                 const speakerClass = sent.speaker === 'A' ? 'speaker-a' : 'speaker-b';
    //                 html += `<div class="dialogue-line ${speakerClass}">`;
    //                 if (sent.speaker) html += `<span class="dialogue-speaker">${esc(sent.speaker)}</span>`;
    //                 html += renderSentenceWithAudio(sent.de, sent.fa, sent.audio || '', { className: 'dialogue-sentence', sentenceObj: sent });
    //                 html += `</div>`;
    //             });
    //         } else if (data.isChat) {
    //             html += `<div class="chat-container">`;
    //             data.sentences.forEach((sent, i) => {
    //                 const side = i % 2 === 0 ? 'from-a' : 'from-b';
    //                 html += `<div class="chat-bubble ${side}">`;
    //                 if (sent.sender) html += `<div class="chat-sender">${esc(sent.sender)}</div>`;
    //                 html += `<div class="chat-de">${highlightClickableWords(sent.de)}</div>`;
    //                 if (sent.fa) html += `<div class="chat-fa">${esc(sent.fa)}</div>`;
    //                 html += `<div class="sentence-actions" style="margin-top:4px;">`;
    //                 html += `<button class="sentence-action-btn sentence-speak-btn" data-sentence-speak="${esc(sent.de)}" data-sentence-audio="${esc(sent.audio || '')}">🔊</button>`;
    //                 html += `<button class="sentence-action-btn sentence-grammar-btn" data-sentence-grammar="${esc(sent.de)}" data-sentence-fa="${esc(sent.fa || '')}">📖</button>`;
    //                 html += `<button class="sentence-action-btn sentence-mark-btn ${sent.heart ? 'active-heart' : ''}" data-sentence-mark-heart="${esc(sent.id)}">${sent.heart ? '❤️' : '🤍'}</button>`;
    //                 html += `<button class="sentence-action-btn sentence-mark-btn ${sent.star ? 'active-star' : ''}" data-sentence-mark-star="${esc(sent.id)}">${sent.star ? '⭐' : '☆'}</button>`;
    //                 html += `<button class="sentence-action-btn sentence-mark-btn ${sent.fire ? 'active-fire' : ''}" data-sentence-mark-fire="${esc(sent.id)}">🔥</button>`;
    //                 html += `</div>`;
    //                 html += `</div>`;
    //             });
    //             html += `</div>`;
    //         } else {
    //             data.sentences.forEach((sent, i) => {
    //                 html += `<div class="story-sentence">`;
    //                 html += `<div style="font-size:11px;color:var(--muted);margin-bottom:4px;">${i + 1}</div>`;
    //                 html += renderSentenceWithAudio(sent.de, sent.fa, sent.audio || '', { className: 'reader-sentence', sentenceObj: sent });
    //                 html += `</div>`;
    //             });
    //         }
    //         html += `</div>`;

    //         html += `<div class="story-toolbar">
    //     <button class="btn btn-sm" id="toggleFa">👁 نمایش/پنهان ترجمه</button>
    //   </div>`;





    //         if (audio) {
    //             const downloadName = (data.title || 'audio').replace(/[\\/:*?"<>|]/g, '_') + '.mp3';
    //             html += `<div class="audio-player" data-audio-player>
    //       <div class="audio-player-label">🎧 ${esc(data.title)}</div>
    //       <div class="audio-player-row">
    //         <button type="button" class="audio-nav-btn" data-prev-btn ${hasPrev ? '' : 'disabled'}>⏮</button>
    //         <button type="button" class="audio-play-btn" data-play-btn>▶</button>
    //         <button type="button" class="audio-nav-btn" data-next-btn ${hasNext ? '' : 'disabled'}>⏭</button>
    //         <div class="audio-progress-wrap">
    //           <div class="audio-time"><span data-current>0:00</span><span data-duration>0:00</span></div>
    //           <input type="range" class="audio-progress" data-progress min="0" max="100" value="0" step="0.1">
    //         </div>
    //       </div>
    //       <div class="audio-player-row-2">
    //         <div class="audio-volume-wrap">
    //           <span class="vol-icon" data-vol-icon>🔊</span>
    //           <input type="range" class="audio-volume" data-volume min="0" max="100" value="100" step="1">
    //         </div>
    //         <div class="audio-right-tools">
    //           <button type="button" class="audio-speed-btn" data-speed-btn>1×</button>
    //           <button type="button" class="audio-nav-btn" data-loop-btn>🔁</button>
    //           <a class="audio-download-btn" href="${esc(audio)}" download="${esc(downloadName)}" target="_blank" rel="noopener">⬇</a>
    //         </div>
    //       </div>
    //       <audio preload="metadata" data-audio src="${esc(audio)}"></audio>
    //     </div>`;
    //         }




    //         body.innerHTML = html;

    //         body.querySelectorAll('[data-jump-story]').forEach(btn => {
    //             btn.addEventListener('click', () => openContent(btn.dataset.jumpStory, btn.dataset.jumpKind));
    //         });
    //         const activeNav = body.querySelector('.story-quick-nav-btn.active');
    //         if (activeNav) {
    //             try { activeNav.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (e) { }
    //         }

    //         wireClickableWords(body);
    //         wireSentenceAudio(body);
    //         wireGermanSpeakButtons(body);

    //         const toggleBtn = document.getElementById('toggleFa');
    //         if (toggleBtn) {
    //             toggleBtn.addEventListener('click', () => {
    //                 document.querySelectorAll('.sentence-fa').forEach(el => el.classList.toggle('hidden'));
    //             });
    //         }

    //         if (audio) {
    //             const playerEl = document.querySelector('[data-audio-player]');
    //             if (playerEl) setupCustomAudioPlayer(playerEl);
    //         }
    //     }


    function renderContentReader(data) {
        const modal = document.getElementById('storyReaderModal');
        const body = document.getElementById('storyReaderBody');
        modal.classList.add('active');
        document.body.classList.add('locked');
        const audio = toDirectAudioUrl(data.audio);
        const coverImage = safeImageSrc(data.coverImage);
        const coverColor = safeCoverColor(data.coverColor);
        let playerClass = 'audio-player';
        let playerStyle = '';
        if (coverImage) {
            playerClass += ' has-bg-image';
            playerStyle = ` style="--player-cover-image:url('${esc(coverImage)}')"`;
        } else {
            playerClass += ' has-bg-color';
            playerStyle = ` style="--player-cover-color:${coverColor}"`;
        }

        let navItems = [];
        let navKind = 'story';
        if (data.type === 'story') { navItems = getStories(); navKind = 'story'; }
        else if (data.type === 'letter-formal' || data.type === 'letter-informal') { navItems = getLetters(); navKind = 'letter'; }
        else if (data.type === 'dialogue') { navItems = getDialogues(); navKind = 'dialogue'; }
        else if (data.type === 'chat') { navItems = getChats(); navKind = 'chat'; }

        const currentIdx = navItems.findIndex(x => x.id === data.itemId);
        const hasPrev = currentIdx > 0;
        const hasNext = currentIdx < navItems.length - 1;

        let html = `<div class="story-reader-header-row">
      <div class="content-reader-type-badge type-${data.type}">${data.typeLabel}</div>
      <h2 class="story-reader-title" dir="auto">${formatBidiInline(data.title)}</h2>
    </div>`;

        const book = getBook();
        const allBookWords = book ? (book.lessons || []).flatMap(l => l.words || []) : getWords();
        const seenGIds = new Set();
        const linkedGrammar = (Array.isArray(data.grammarIds) ? data.grammarIds : [])
            .map(id => resolveGrammarById(id, getLesson()))
            .filter(hit => {
                if (!hit || seenGIds.has(hit.grammar.id)) return false;
                seenGIds.add(hit.grammar.id);
                return true;
            });
        const seenWIds = new Set();
        const linkedWords = (Array.isArray(data.wordIds) ? data.wordIds : [])
            .map(id => resolveWordById(id, allBookWords))
            .filter(w => {
                if (!w || seenWIds.has(w.id)) return false;
                seenWIds.add(w.id);
                return true;
            });
        const richSentenceCount = Array.isArray(data.sentences) ? data.sentences.filter(sentenceHasRichGrammar).length : 0;
        if (data.topic || data.description || linkedGrammar.length || linkedWords.length || richSentenceCount) {
            const summaryParts = [];
            if (data.topic) summaryParts.push('موضوع');
            if (richSentenceCount) summaryParts.push(`📖 تحلیل جمله (${richSentenceCount})`);
            if (linkedGrammar.length) summaryParts.push(`گرامر (${linkedGrammar.length})`);
            if (linkedWords.length) summaryParts.push(`لغات (${linkedWords.length})`);
            const summaryLabel = summaryParts.length ? summaryParts.join(' · ') : 'جزئیات';
            html += `<details class="reader-meta-box">
              <summary class="reader-meta-summary"><span>📎 ${esc(summaryLabel)}</span></summary>
              <div class="reader-meta-body">`;
            if (data.topic) html += `<div class="reader-topic">🎯 موضوع: ${formatBidiInline(data.topic)}</div>`;
            if (data.description) html += `<div class="reader-topic">${formatBidiProse(data.description)}</div>`;
            if (richSentenceCount) html += `<div class="reader-topic">📖 برای مشاهده ترجمه کلمه‌به‌کلمه و نکات گرامری هر جمله، روی دکمه کتاب کنار جمله بزنید.</div>`;
            if (linkedGrammar.length) {
                html += `<div class="reader-links-row"><span class="reader-links-label">📘 گرامر مرتبط:</span>${linkedGrammar.map(hit => `<button type="button" class="reader-link-chip grammar-chip" data-open-grammar-tab="${esc(hit.grammar.id)}" data-open-grammar-lesson="${esc(hit.lesson.id)}">${formatBidiInline(hit.grammar.title)}</button>`).join('')}</div>`;
            }
            if (linkedWords.length) {
                html += `<div class="reader-links-row"><span class="reader-links-label">📖 لغات مرتبط:</span>${linkedWords.map(w => `<button type="button" class="reader-link-chip word-chip" data-open-word-id="${esc(w.id)}">${esc(w.art && w.art !== '–' && ['der', 'die', 'das'].includes(w.art) ? w.art + ' ' + w.de : w.de)}</button>`).join('')}</div>`;
            }
            html += `</div></details>`;
        }

        if (navItems.length > 1) {
            html += `<div class="story-quick-nav">`;
            navItems.forEach((st, i) => {
                html += `<button class="story-quick-nav-btn ${st.id === data.itemId ? 'active' : ''}" data-jump-story="${st.id}" data-jump-kind="${navKind}" dir="auto">${i + 1}. ${formatBidiInline(st.title)}</button>`;
            });
            html += `</div>`;
        }

        html += `<div class="story-reader-body-scroll" id="storyScrollBody">`;
        if (!Array.isArray(data.sentences) || !data.sentences.length) {
            html += `<div class="empty">هنوز پیامی یا جمله‌ای برای این بخش در فایل JSON ثبت نشده است.</div>`;
        } else if (data.isLetter) {
            data.sentences.forEach(sent => {
                if (!sent.de && !sent.fa) {
                    html += `<div class="letter-paragraph-break"></div>`;
                    return;
                }
                html += `<div class="story-sentence letter-line">`;
                html += renderSentenceWithAudio(sent.de, sent.fa, sent.audio || '', { className: 'reader-sentence', sentenceObj: sent, showMarks: false, itemType: 'sentence', sourceLabel: (data.typeLabel || 'نامه') + ': ' + (data.title || '') });
                html += `</div>`;
            });
        } else if (data.isDialogue) {
            data.sentences.forEach(sent => {
                const speakerClass = sent.speaker === 'A' ? 'speaker-a' : 'speaker-b';
                html += `<div class="dialogue-line ${speakerClass}">`;
                if (sent.speaker) html += `<span class="dialogue-speaker">${esc(sent.speaker)}</span>`;
                html += renderSentenceWithAudio(sent.de, sent.fa, sent.audio || '', { className: 'dialogue-sentence', sentenceObj: sent, itemType: 'sentence', sourceLabel: 'دیالوگ: ' + (data.title || '') });
                html += `</div>`;
            });
        } else if (data.isChat) {
            data.sentences.forEach(sent => {
                const who = sent.sender || sent.speaker || '';
                html += `<div class="chat-bubble-line">`;
                if (who) html += `<div class="story-speaker-label">${esc(who)}</div>`;
                html += renderSentenceWithAudio(sent.de, sent.fa, sent.audio || '', { className: 'dialogue-sentence', sentenceObj: sent, itemType: 'sentence', sourceLabel: 'چت: ' + (data.title || '') });
                html += `</div>`;
            });
        } else {
            data.sentences.forEach((sent, i) => {
                html += `<div class="story-sentence">`;
                html += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;"><span style="font-size:11px;color:var(--muted);">${i + 1}</span>${sent.speaker ? `<span class="story-speaker-label" style="margin:0;">${esc(sent.speaker)}</span>` : ''}</div>`;
                html += renderSentenceWithAudio(sent.de, sent.fa, sent.audio || '', { className: 'reader-sentence', sentenceObj: sent, itemType: 'sentence', sourceLabel: 'داستان: ' + (data.title || '') });
                html += `</div>`;
            });
        }
        html += `</div>`;

        html += `<div class="story-toolbar">
    <button class="btn btn-sm" id="toggleFa">👁 نمایش/پنهان ترجمه</button>
  </div>`;

        if (audio) {
            const downloadName = (data.title || 'audio').replace(/[\\/:*?"<>|]/g, '_') + '.mp3';
            html += `<div class="${playerClass}" data-audio-player${playerStyle}>
      <div class="audio-player-label">🎧 ${esc(data.title)}</div>
      <div class="audio-player-row">
        <button type="button" class="audio-nav-btn" data-prev-btn ${hasPrev ? '' : 'disabled'}>⏮</button>
        <button type="button" class="audio-play-btn" data-play-btn>▶</button>
        <button type="button" class="audio-nav-btn" data-next-btn ${hasNext ? '' : 'disabled'}>⏭</button>
        <div class="audio-progress-wrap">
          <div class="audio-time"><span data-current>0:00</span><span data-duration>0:00</span></div>
          <input type="range" class="audio-progress" data-progress min="0" max="100" value="0" step="0.1">
        </div>
      </div>
      <div class="audio-player-row-2">
        <div class="audio-volume-wrap">
          <span class="vol-icon" data-vol-icon>🔊</span>
          <input type="range" class="audio-volume" data-volume min="0" max="100" value="100" step="1">
        </div>
        <div class="audio-right-tools">
          <button type="button" class="audio-speed-btn" data-speed-btn>1×</button>
          <button type="button" class="audio-nav-btn" data-loop-btn>🔁</button>
          <a class="audio-download-btn" href="${esc(audio)}" download="${esc(downloadName)}" target="_blank" rel="noopener">⬇</a>
        </div>
      </div>
      <audio preload="metadata" data-audio src="${esc(audio)}"></audio>
    </div>`;
        }

        body.innerHTML = html;

        body.querySelectorAll('[data-jump-story]').forEach(btn => {
            btn.addEventListener('click', () => openContent(btn.dataset.jumpStory, btn.dataset.jumpKind));
        });
        body.querySelectorAll('[data-open-word-id]').forEach(btn => {
            btn.addEventListener('click', () => {
                const wid = btn.dataset.openWordId;
                modal.classList.remove('active');
                document.body.classList.remove('locked');
                const foundInBook = getBook();
                if (foundInBook) {
                    for (const l of (foundInBook.lessons || [])) {
                        if ((l.words || []).some(w => w.id === wid)) {
                            if (state.activeLessonId !== l.id) { state.activeLessonId = l.id; save(); renderAll(); populateLessonTargets(); }
                            break;
                        }
                    }
                }
                setTimeout(() => openWordView(wid), 100);
            });
        });
        body.querySelectorAll('[data-open-grammar-tab]').forEach(btn => {
            btn.addEventListener('click', () => {
                const gid = btn.dataset.openGrammarTab;
                const lid = btn.dataset.openGrammarLesson;
                if (lid && state.activeLessonId !== lid) {
                    state.activeLessonId = lid;
                    save();
                    renderAll();
                    populateLessonTargets();
                }
                const lesson = getLesson();
                if (lesson) grammarExpanded[lesson.id + '_' + gid] = true;
                modal.classList.remove('active');
                syncBodyScrollLock();
                const tabBtn = document.querySelector('.tab[data-tab="grammar"]');
                if (tabBtn) tabBtn.click();
                renderGrammar();
            });
        });
        const activeNav = body.querySelector('.story-quick-nav-btn.active');
        if (activeNav) {
            try { activeNav.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (e) { }
        }

        wireClickableWords(body);
        wireSentenceAudio(body);
        wireGermanSpeakButtons(body);

        const toggleBtn = document.getElementById('toggleFa');
        if (toggleBtn) {
            toggleBtn.addEventListener('click', () => {
                document.querySelectorAll('.sentence-fa').forEach(el => el.classList.toggle('hidden'));
            });
        }

        if (audio) {
            const playerEl = document.querySelector('[data-audio-player]');
            if (playerEl) {
                if (coverImage) {
                    const styleId = 'style_' + (data.itemId || 'x').replace(/[^a-zA-Z0-9]/g, '');
                    const old = document.getElementById(styleId);
                    if (old) old.remove();
                    const st = document.createElement('style');
                    st.id = styleId;
                    st.textContent = `[data-audio-player].has-bg-image::after { background-image: url("${coverImage}") !important; }`;
                    document.head.appendChild(st);
                }
                setupCustomAudioPlayer(playerEl);
            }
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // CUSTOM AUDIO PLAYER
    // ═══════════════════════════════════════════════════════════════════
    function setupCustomAudioPlayer(root) {
        const audioEl = root.querySelector('[data-audio]');
        const playBtn = root.querySelector('[data-play-btn]');
        const progress = root.querySelector('[data-progress]');
        const currentEl = root.querySelector('[data-current]');
        const durationEl = root.querySelector('[data-duration]');
        const volume = root.querySelector('[data-volume]');
        const volIcon = root.querySelector('[data-vol-icon]');
        const speedBtn = root.querySelector('[data-speed-btn]');
        const prevBtn = root.querySelector('[data-prev-btn]');
        const nextBtn = root.querySelector('[data-next-btn]');
        const loopBtn = root.querySelector('[data-loop-btn]');
        if (!audioEl || !playBtn || !progress) return;
        let isSeeking = false;
        const speeds = [1, 1.25, 1.5, 0.75, 0.5];
        let speedIdx = 0;

        function updatePlayState() {
            if (audioEl.paused) { playBtn.textContent = '▶'; playBtn.classList.remove('playing'); }
            else { playBtn.textContent = '❚❚'; playBtn.classList.add('playing'); }
        }
        playBtn.addEventListener('click', () => {
            if (audioEl.paused) audioEl.play().catch(() => { });
            else audioEl.pause();
        });
        audioEl.addEventListener('play', updatePlayState);
        audioEl.addEventListener('pause', updatePlayState);
        audioEl.addEventListener('ended', () => {
            updatePlayState();
            if (repeatMode === 0) return;
            if (repeatMode === 4) { audioEl.currentTime = 0; audioEl.play().catch(() => { }); return; }
            if (repeatMode === 1 || repeatMode === 2) {
                if (repeatCounter < repeatMode) {
                    repeatCounter++;
                    audioEl.currentTime = 0;
                    audioEl.play().catch(() => { });
                    return;
                } else {
                    repeatCounter = 0;
                    goToAdjacentStory(1, true);
                    return;
                }
            }
            if (repeatMode === 3) { goToAdjacentStory(1, true); return; }
        });
        audioEl.addEventListener('loadedmetadata', () => {
            durationEl.textContent = fmtTime(audioEl.duration);
            progress.max = audioEl.duration || 0;
        });
        audioEl.addEventListener('timeupdate', () => {
            if (!isSeeking) progress.value = audioEl.currentTime || 0;
            currentEl.textContent = fmtTime(audioEl.currentTime);
        });
        progress.addEventListener('input', () => { isSeeking = true; currentEl.textContent = fmtTime(parseFloat(progress.value) || 0); });
        progress.addEventListener('change', () => { audioEl.currentTime = parseFloat(progress.value) || 0; isSeeking = false; });
        if (volume) {
            volume.addEventListener('input', () => {
                const v = parseInt(volume.value, 10) / 100;
                audioEl.volume = v;
                if (volIcon) {
                    if (v === 0) volIcon.textContent = '🔇';
                    else if (v < 0.5) volIcon.textContent = '🔉';
                    else volIcon.textContent = '🔊';
                }
            });
        }
        if (volIcon) {
            volIcon.addEventListener('click', () => {
                if (audioEl.volume > 0) {
                    audioEl.dataset.prevVol = audioEl.volume;
                    audioEl.volume = 0;
                    if (volume) volume.value = 0;
                } else {
                    const prev = parseFloat(audioEl.dataset.prevVol) || 1;
                    audioEl.volume = prev;
                    if (volume) volume.value = Math.round(prev * 100);
                }
                if (volIcon) {
                    if (audioEl.volume === 0) volIcon.textContent = '🔇';
                    else if (audioEl.volume < 0.5) volIcon.textContent = '🔉';
                    else volIcon.textContent = '🔊';
                }
            });
        }
        if (speedBtn) {
            speedBtn.addEventListener('click', () => {
                speedIdx = (speedIdx + 1) % speeds.length;
                const s = speeds[speedIdx];
                audioEl.playbackRate = s;
                speedBtn.textContent = s + '×';
            });
        }
        if (prevBtn) prevBtn.addEventListener('click', () => goToAdjacentStory(-1, false));
        if (nextBtn) nextBtn.addEventListener('click', () => goToAdjacentStory(1, false));
        if (loopBtn) {
            applyRepeatButtonState(loopBtn);
            loopBtn.addEventListener('click', () => {
                repeatMode = (repeatMode + 1) % 5;
                repeatCounter = 0;
                applyRepeatButtonState(loopBtn);
            });
        }
        audioEl.volume = 1;
    }

    function applyRepeatButtonState(btn) {
        if (!btn) return;
        btn.classList.remove('repeat-1', 'repeat-2', 'auto-next', 'repeat-inf');
        const oldBadge = btn.querySelector('.repeat-badge');
        if (oldBadge) oldBadge.remove();
        btn.textContent = '🔁';
        if (repeatMode === 0) { btn.title = 'حالت تکرار: خاموش'; }
        else if (repeatMode === 1) { btn.classList.add('repeat-1'); const b = document.createElement('span'); b.className = 'repeat-badge'; b.textContent = '1'; btn.appendChild(b); }
        else if (repeatMode === 2) { btn.classList.add('repeat-2'); const b = document.createElement('span'); b.className = 'repeat-badge'; b.textContent = '2'; btn.appendChild(b); }
        else if (repeatMode === 3) { btn.classList.add('auto-next'); const b = document.createElement('span'); b.className = 'repeat-badge'; b.textContent = 'A'; btn.appendChild(b); }
        else if (repeatMode === 4) { btn.classList.add('repeat-inf'); const b = document.createElement('span'); b.className = 'repeat-badge'; b.textContent = '∞'; btn.appendChild(b); }
    }

    function goToAdjacentStory(direction, autoAdvance) {
        const stories = getStories();
        const letters = getLetters();
        const dialogues = getDialogues();
        const chats = getChats();
        let list = [];
        if (stories.find(s => s.id === currentStoryId)) list = stories;
        else if (letters.find(l => l.id === currentStoryId)) list = letters;
        else if (dialogues.find(d => d.id === currentStoryId)) list = dialogues;
        else if (chats.find(c => c.id === currentStoryId)) list = chats;
        if (!list.length) return false;
        let idx = list.findIndex(s => s.id === currentStoryId);
        if (idx === -1) return false;
        let nextIdx = idx + direction;
        if (nextIdx >= list.length) {
            if (!autoAdvance) return false;
            nextIdx = 0;
        }
        if (nextIdx < 0) {
            if (!autoAdvance) return false;
            nextIdx = list.length - 1;
        }
        currentStoryId = list[nextIdx].id;
        if (autoAdvance) repeatCounter = 0;
        if (stories.find(s => s.id === currentStoryId)) openStory(currentStoryId);
        else if (letters.find(l => l.id === currentStoryId)) openLetter(currentStoryId);
        else if (dialogues.find(d => d.id === currentStoryId)) openDialogue(currentStoryId);
        else if (chats.find(c => c.id === currentStoryId)) openChat(currentStoryId);
        return true;
    }

    // ═══════════════════════════════════════════════════════════════════
    // LOAD CONTENT FOR EDIT
    // ═══════════════════════════════════════════════════════════════════
    function loadContentForEdit(id, kind) {
        const book = getBook();
        if (!book) return;
        let found = null;
        let foundLesson = null;
        for (const l of book.lessons) {
            if (kind === 'story') {
                const s = (l.stories || []).find(x => x.id === id);
                if (s) { found = s; foundLesson = l; break; }
            } else if (kind === 'letter') {
                const s = (l.letters || []).find(x => x.id === id);
                if (s) { found = s; foundLesson = l; break; }
            } else if (kind === 'dialogue') {
                const s = (l.dialogues || []).find(x => x.id === id);
                if (s) { found = s; foundLesson = l; break; }
            } else if (kind === 'chat') {
                const s = (l.chats || []).find(x => x.id === id);
                if (s) { found = s; foundLesson = l; break; }
            }
        }
        if (!found) { toast('محتوا پیدا نشد', 'error'); return; }
        storyEditId = id;
        storyEditId_kind = kind;
        if (foundLesson && state.activeLessonId !== foundLesson.id) {
            state.activeLessonId = foundLesson.id;
            save();
            renderAll();
        }
        const typeSel = document.getElementById('contentTypeSelect');
        if (kind === 'story') typeSel.value = 'story';
        else if (kind === 'letter') typeSel.value = found.type === 'letter-formal' ? 'letter-formal' : 'letter-informal';
        else if (kind === 'dialogue') typeSel.value = 'dialogue';
        else if (kind === 'chat') typeSel.value = found.type === 'formal' ? 'chat-formal' : 'chat-friendly';
        document.getElementById('storyTitleInput').value = found.title || '';
        document.getElementById('storyAudioInput').value = found.audio || '';
        document.getElementById('storyCoverInput').value = found.coverImage || '';
        document.getElementById('storyColorInput').value = safeCoverColor(found.coverColor);
        if (kind === 'letter') {
            const deLines = (found.de || '').split(/\r?\n/);
            const faLines = (found.fa || '').split(/\r?\n/);
            const lines = [];
            const max = Math.max(deLines.length, faLines.length);
            for (let i = 0; i < max; i++) {
                const de = (deLines[i] || '').trim();
                const fa = (faLines[i] || '').trim();
                if (de || fa) lines.push(de + ' | ' + fa);
            }
            document.getElementById('storySentencesInput').value = lines.join('\n');
        } else if (kind === 'dialogue') {
            document.getElementById('storySentencesInput').value = (found.lines || []).map(l => l.de + ' | ' + l.fa).join('\n');
        } else if (kind === 'chat') {
            document.getElementById('storySentencesInput').value = (found.lines || []).map(l => l.de + ' | ' + l.fa).join('\n');
        } else {
            document.getElementById('storySentencesInput').value = (found.sentences || []).map(x => x.de + ' | ' + x.fa).join('\n');
        }
        switchTab('manage-story');
        setTimeout(() => {
            const tsel = document.getElementById('storyTargetLesson');
            if (tsel) tsel.value = foundLesson.id;
            document.getElementById('cancelStoryEditBtn').style.display = 'inline-block';
            document.getElementById('storyTitleInput').scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 100);
    }

    function saveStory() {
        const title = document.getElementById('storyTitleInput').value.trim();
        if (!title) { toast('عنوان لازمه', 'error'); return; }
        const targetId = document.getElementById('storyTargetLesson').value;
        const target = getLessonById(targetId);
        if (!target) { toast('درس مقصد رو انتخاب کن', 'error'); return; }
        const contentType = document.getElementById('contentTypeSelect').value;
        const audio = document.getElementById('storyAudioInput').value.trim();
        const cover = document.getElementById('storyCoverInput').value.trim();
        const color = safeCoverColor(document.getElementById('storyColorInput').value);
        const lines = document.getElementById('storySentencesInput').value.split(/\r?\n/);
        let isEdit = false;
        let found = null;
        let foundLesson = null;
        if (storyEditId) {
            const book = getBook();
            if (book) {
                for (const l of book.lessons) {
                    if (storyEditId_kind === 'story') {
                        const s = (l.stories || []).find(x => x.id === storyEditId);
                        if (s) { found = s; foundLesson = l; break; }
                    } else if (storyEditId_kind === 'letter') {
                        const s = (l.letters || []).find(x => x.id === storyEditId);
                        if (s) { found = s; foundLesson = l; break; }
                    } else if (storyEditId_kind === 'dialogue') {
                        const s = (l.dialogues || []).find(x => x.id === storyEditId);
                        if (s) { found = s; foundLesson = l; break; }
                    } else if (storyEditId_kind === 'chat') {
                        const s = (l.chats || []).find(x => x.id === storyEditId);
                        if (s) { found = s; foundLesson = l; break; }
                    }
                }
            }
            if (found) isEdit = true;
        }
        if (contentType === 'story') {
            const sentences = [];
            for (const line of lines) {
                if (!line.trim()) continue;
                const sep = line.indexOf('|');
                if (sep < 1) { toast('فرمت: «آلمانی | فارسی»', 'error'); return; }
                const de = line.slice(0, sep).trim();
                const fa = line.slice(sep + 1).trim();
                if (!de) continue;
                sentences.push({ id: uid(), de, fa, audio: '', heart: false, star: false, fire: false });
            }
            if (!sentences.length) { toast('حداقل یک جمله لازمه', 'error'); return; }
            if (isEdit && foundLesson) {
                found.title = title; found.type = 'story';
                found.audio = audio; found.coverImage = cover; found.coverColor = color;
                found.sentences = sentences;
            } else {
                if (!Array.isArray(target.stories)) target.stories = [];
                target.stories.push({ id: uid(), title, type: 'story', audio, coverImage: cover, coverColor: color, sentences });
            }
        } else if (contentType === 'letter-formal' || contentType === 'letter-informal') {
            const deLines = [];
            const faLines = [];
            for (const line of lines) {
                const sep = line.indexOf('|');
                if (sep < 1) { deLines.push(line); faLines.push(''); }
                else { deLines.push(line.slice(0, sep).trim()); faLines.push(line.slice(sep + 1).trim()); }
            }
            if (!deLines.length) { toast('حداقل یک خط لازمه', 'error'); return; }
            if (isEdit && foundLesson) {
                found.title = title; found.type = contentType;
                found.audio = audio; found.coverImage = cover; found.coverColor = color;
                found.de = deLines.join('\n'); found.fa = faLines.join('\n');
            } else {
                if (!Array.isArray(target.letters)) target.letters = [];
                target.letters.push({ id: uid(), title, type: contentType, audio, coverImage: cover, coverColor: color, de: deLines.join('\n'), fa: faLines.join('\n') });
            }
        } else if (contentType === 'dialogue') {
            const dialogueLines = [];
            for (const line of lines) {
                if (!line.trim()) continue;
                const sep = line.indexOf('|');
                if (sep < 1) { toast('فرمت: «آلمانی | فارسی»', 'error'); return; }
                const de = line.slice(0, sep).trim();
                const fa = line.slice(sep + 1).trim();
                if (!de) continue;
                dialogueLines.push({ id: uid(), speaker: '', de, fa, audio: '', heart: false, star: false, fire: false });
            }
            if (!dialogueLines.length) { toast('حداقل یک خط لازمه', 'error'); return; }
            if (isEdit && foundLesson) {
                found.title = title;
                found.audio = audio; found.coverImage = cover; found.coverColor = color;
                found.lines = dialogueLines;
            } else {
                if (!Array.isArray(target.dialogues)) target.dialogues = [];
                target.dialogues.push({ id: uid(), title, type: 'dialogue', audio, coverImage: cover, coverColor: color, lines: dialogueLines });
            }
        } else if (contentType === 'chat-friendly' || contentType === 'chat-formal') {
            const chatLines = [];
            for (const line of lines) {
                if (!line.trim()) continue;
                const sep = line.indexOf('|');
                if (sep < 1) { toast('فرمت: «آلمانی | فارسی»', 'error'); return; }
                const de = line.slice(0, sep).trim();
                const fa = line.slice(sep + 1).trim();
                if (!de) continue;
                chatLines.push({ id: uid(), sender: '', de, fa, audio: '', heart: false, star: false, fire: false });
            }
            if (!chatLines.length) { toast('حداقل یک خط لازمه', 'error'); return; }
            const chatType = contentType === 'chat-formal' ? 'formal' : 'friendly';
            if (isEdit && foundLesson) {
                found.title = title;
                found.type = chatType;
                found.coverImage = cover; found.coverColor = color;
                found.lines = chatLines;
            } else {
                if (!Array.isArray(target.chats)) target.chats = [];
                target.chats.push({ id: uid(), title, type: chatType, coverImage: cover, coverColor: color, lines: chatLines });
            }
        }
        save();
        resetStoryForm();
        renderAll(); populateLessonTargets();
        toast(isEdit ? `✅ ویرایش شد` : `✅ اضافه شد`, 'success');
    }

    function resetStoryForm() {
        storyEditId = null;
        storyEditId_kind = null;
        document.getElementById('storyTitleInput').value = '';
        document.getElementById('storyAudioInput').value = '';
        document.getElementById('storyCoverInput').value = '';
        document.getElementById('storyColorInput').value = '#6366f1';
        document.getElementById('storySentencesInput').value = '';
        document.getElementById('cancelStoryEditBtn').style.display = 'none';
    }

    // ═══════════════════════════════════════════════════════════════════
    // PLACEHOLDER — بخش‌های بعدی
    // ═══════════════════════════════════════════════════════════════════
    // ادامه در JS-5 (videos, audios, playlists, sticky player, FAB, admin)


    // file 4-----------------------------------------------------------------------------------------------------------------------------------------------------

    // ═══════════════════════════════════════════════════════════════════
    // VIDEOS — زیربخش‌ها
    // ═══════════════════════════════════════════════════════════════════
    function switchVideoSubTab(tabName) {
        currentVideoSubTab = tabName;
        document.querySelectorAll('[data-video-tab]').forEach(b => b.classList.toggle('active', b.dataset.videoTab === tabName));
        document.querySelectorAll('#tab-videos .media-tab-panel').forEach(p => p.classList.add('hidden'));
        const map = {
            home: 'videoTabHome',
            playlists: 'videoTabPlaylists',
            collections: 'videoTabCollections',
            singles: 'videoTabSingles'
        };
        const panelId = map[tabName];
        if (panelId) document.getElementById(panelId)?.classList.remove('hidden');
        document.getElementById('videoCollectionView')?.classList.add('hidden');
        document.getElementById('videoPlayerView')?.classList.add('hidden');
        renderVideosHome();
    }

    function getAllFireVideos() {
        const lesson = getLesson();
        if (!lesson) return [];
        const result = [];
        (lesson.videos || []).forEach(v => {
            if (v.isCollection) {
                (v.episodes || []).forEach(ep => {
                    if (ep.fire) result.push({ ...ep, _collectionId: v.id, _collectionTitle: v.title });
                });
            } else {
                if (v.fire) result.push({ ...v, _collectionId: null, _collectionTitle: '' });
            }
        });
        return result;
    }

    function renderVideosHome() {
        const lesson = getLesson();
        if (!lesson) return;
        const videos = getLessonVideos();
        const collections = videos.filter(v => v.isCollection);
        const singles = videos.filter(v => !v.isCollection);
        const playlists = getPlaylists().filter(p => p.mediaType === 'video' || p.mediaType === 'mixed');

        // اسلایدر 🔥
        const fireVideos = getAllFireVideos();
        const sliderSection = document.getElementById('fireVideosSliderSection');
        if (sliderSection) {
            if (!fireVideos.length) sliderSection.classList.add('hidden');
            else {
                sliderSection.classList.remove('hidden');
                const slider = document.getElementById('fireVideosSlider');
                const dots = document.getElementById('fireVideosDots');
                if (slider) {
                    slider.innerHTML = fireVideos.map(a => {
                        const cover = safeImageSrc(a.poster || a.coverImage);
                        const color = safeCoverColor(a.coverColor);
                        return `<div class="fire-slider-card is-fire" data-fire-video-id="${esc(a.id)}" data-collection-id="${esc(a._collectionId || '')}" style="--cover-color:${color};">
              <div class="fire-slider-card-cover">
                ${cover ? `<img src="${esc(cover)}" alt="">` : `<div class="media-cover-placeholder">🔥</div>`}
              </div>
              <div class="fire-slider-card-body">
                <div class="fire-slider-card-title">${esc(a.title)}</div>
                <div class="fire-slider-card-sub">${esc(a._collectionTitle || '')}</div>
              </div>
              <div class="fire-slider-card-play">▶</div>
            </div>`;
                    }).join('');
                    slider.querySelectorAll('[data-fire-video-id]').forEach(card => {
                        card.addEventListener('click', () => playVideoEpisode(card.dataset.fireVideoId, card.dataset.collectionId || null));
                    });
                    if (dots) {
                        dots.innerHTML = fireVideos.map((_, i) => `<span class="fire-slider-dot ${i === 0 ? 'active' : ''}"></span>`).join('');
                    }
                }
            }
        }

        // خانه - پلی‌لیست‌ها
        const homePlaylistsSec = document.getElementById('videoHomePlaylistsSection');
        const homePlaylistsGrid = document.getElementById('videoHomePlaylistsGrid');
        if (homePlaylistsSec && homePlaylistsGrid) {
            if (!playlists.length) homePlaylistsSec.classList.add('hidden');
            else {
                homePlaylistsSec.classList.remove('hidden');
                homePlaylistsGrid.innerHTML = playlists.slice(0, 4).map(p => renderPlaylistCard(p)).join('');
                wirePlaylistCards(homePlaylistsGrid);
            }
        }

        // خانه - مجموعه‌ها
        const homeCollSec = document.getElementById('videoHomeCollectionsSection');
        const homeCollGrid = document.getElementById('videoHomeCollectionsGrid');
        if (homeCollSec && homeCollGrid) {
            if (!collections.length) homeCollSec.classList.add('hidden');
            else {
                homeCollSec.classList.remove('hidden');
                homeCollGrid.innerHTML = collections.slice(0, 4).map(c => renderVideoCollectionCard(c)).join('');
                homeCollGrid.querySelectorAll('[data-video-collection]').forEach(card => {
                    card.addEventListener('click', () => openVideoCollection(card.dataset.videoCollection));
                });
            }
        }

        // خانه - تک
        const homeSingleSec = document.getElementById('videoHomeSinglesSection');
        const homeSingleGrid = document.getElementById('videoHomeSinglesGrid');
        if (homeSingleSec && homeSingleGrid) {
            if (!singles.length) homeSingleSec.classList.add('hidden');
            else {
                homeSingleSec.classList.remove('hidden');
                homeSingleGrid.innerHTML = singles.slice(0, 6).map(v => renderVideoSingleCard(v)).join('');
                homeSingleGrid.querySelectorAll('[data-video-single]').forEach(card => {
                    card.addEventListener('click', () => playVideoEpisode(card.dataset.videoSingle, null));
                });
            }
        }

        // empty
        const homeEmpty = document.getElementById('videoHomeEmpty');
        if (homeEmpty) {
            if (videos.length === 0) homeEmpty.classList.remove('hidden');
            else homeEmpty.classList.add('hidden');
        }

        // زیربخش: پلی‌لیست
        const plGrid = document.getElementById('videoPlaylistsGrid');
        if (plGrid) {
            if (!playlists.length) plGrid.innerHTML = `<div class="empty">هنوز پلی‌لیست ویدیویی نساختی</div>`;
            else {
                plGrid.innerHTML = playlists.map(p => renderPlaylistCard(p)).join('');
                wirePlaylistCards(plGrid);
            }
        }

        // زیربخش: مجموعه‌ها
        const colGrid = document.getElementById('videoCollectionsGrid');
        if (colGrid) {
            if (!collections.length) colGrid.innerHTML = `<div class="empty">هنوز مجموعه ویدیویی نساختی</div>`;
            else {
                colGrid.innerHTML = collections.map(c => renderVideoCollectionCard(c)).join('');
                colGrid.querySelectorAll('[data-video-collection]').forEach(card => {
                    card.addEventListener('click', () => openVideoCollection(card.dataset.videoCollection));
                });
            }
        }

        // زیربخش: تک
        const singGrid = document.getElementById('singleVideosGrid');
        if (singGrid) {
            if (!singles.length) singGrid.innerHTML = `<div class="empty">هنوز ویدیو تکی نساختی</div>`;
            else {
                singGrid.innerHTML = `<div class="media-singles-row">` + singles.map(v => renderVideoSingleCard(v)).join('') + `</div>`;
                singGrid.querySelectorAll('[data-video-single]').forEach(card => {
                    card.addEventListener('click', () => playVideoEpisode(card.dataset.videoSingle, null));
                });
            }
        }
    }

    function renderVideoCollectionCard(c) {
        const cover = safeImageSrc(c.coverImage);
        const color = safeCoverColor(c.coverColor);
        return `<div class="media-collection-card" data-video-collection="${esc(c.id)}" style="--cover-color:${color};">
      <div class="media-collection-cover">
        ${cover ? `<img src="${esc(cover)}" alt="">` : `<div class="media-cover-placeholder">🎬</div>`}
        <div class="media-collection-badge">📹 ${c.episodes.length} قسمت</div>
      </div>
      <div class="media-collection-body">
        <h4>${esc(c.title)}</h4>
        ${c.description ? `<p>${esc(c.description)}</p>` : ''}
      </div>
    </div>`;
    }

    function renderVideoSingleCard(v) {
        const poster = safeImageSrc(v.poster);
        return `<div class="media-single-card" data-video-single="${esc(v.id)}">
      <div class="media-single-poster">${poster ? `<img src="${esc(poster)}" alt="">` : '<div class="media-cover-placeholder">🎬</div>'}</div>
      <div class="media-single-body">
        <div class="media-single-title">${esc(v.title)}</div>
        ${v.duration ? `<div class="media-single-duration">⏱ ${esc(v.duration)}</div>` : ''}
      </div>
    </div>`;
    }

    function openVideoCollection(collectionId) {
        const videos = getLessonVideos();
        const col = videos.find(v => v.isCollection && v.id === collectionId);
        if (!col) return;
        const home = document.getElementById('videoTabHome');
        const collectionView = document.getElementById('videoCollectionView');
        const playerView = document.getElementById('videoPlayerView');
        document.querySelectorAll('#tab-videos .media-tab-panel').forEach(p => p.classList.add('hidden'));
        playerView?.classList.add('hidden');
        if (!collectionView) return;
        collectionView.classList.remove('hidden');
        currentVideoCollectionId = collectionId;

        const cover = safeImageSrc(col.coverImage);
        const color = safeCoverColor(col.coverColor);
        collectionView.innerHTML = `
    <div class="panel">
      <button class="btn btn-sm" id="videoBackToSubTab">← برگشت</button>
      <div class="media-collection-header" style="margin-top:12px;">
        <div class="media-collection-header-cover" style="--cover-color:${color};">
          ${cover ? `<img src="${esc(cover)}" alt="">` : `<div class="media-cover-placeholder">🎬</div>`}
        </div>
        <div class="media-collection-header-info">
          <h3>${esc(col.title)}</h3>
          ${col.description ? `<p class="muted">${esc(col.description)}</p>` : ''}
          <div class="media-collection-meta">📹 ${col.episodes.length} قسمت</div>
        </div>
      </div>
      <div class="media-episodes-list" style="margin-top:16px;">
        ${col.episodes.length === 0 ? '<div class="empty">قسمتی ندارد</div>' : col.episodes.map((ep, idx) => `
          <div class="media-episode-row" data-video-episode="${esc(ep.id)}">
            <div class="media-episode-num">${idx + 1}</div>
            <div class="media-episode-info">
              <div class="media-episode-title">${esc(ep.title)}</div>
              ${ep.description ? `<div class="media-episode-desc">${esc(ep.description)}</div>` : ''}
              <div class="media-episode-meta">
                ${ep.duration ? `<span>⏱ ${esc(ep.duration)}</span>` : ''}
                ${ep.dialogues && ep.dialogues.length ? `<span>💬 ${ep.dialogues.length} دیالوگ</span>` : ''}
              </div>
            </div>
            <button class="btn btn-sm btn-primary">▶ پخش</button>
          </div>
        `).join('')}
      </div>
    </div>`;
        document.getElementById('videoBackToSubTab').addEventListener('click', () => {
            collectionView.classList.add('hidden');
            switchVideoSubTab('collections');
        });
        collectionView.querySelectorAll('[data-video-episode]').forEach(row => {
            row.addEventListener('click', () => playVideoEpisode(row.dataset.videoEpisode, collectionId));
        });
    }

    function playVideoEpisode(episodeId, collectionId) {
        let episode = null;
        if (collectionId) {
            const col = getLessonVideos().find(v => v.isCollection && v.id === collectionId);
            if (col) episode = col.episodes.find(e => e.id === episodeId);
        } else {
            episode = getLessonVideos().find(v => !v.isCollection && v.id === episodeId);
        }
        if (!episode) { toast('ویدیو پیدا نشد', 'error'); return; }

        document.querySelectorAll('#tab-videos .media-tab-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById('videoCollectionView')?.classList.add('hidden');
        const playerView = document.getElementById('videoPlayerView');
        if (!playerView) return;
        playerView.classList.remove('hidden');
        currentVideoEpisodeId = episodeId;

        let embedUrl = '';
        let isEmbed = false;
        let directUrl = episode.url || '';
        const url = directUrl.toLowerCase();
        if (url.includes('youtube.com') || url.includes('youtu.be')) {
            const m = directUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&?/]+)/);
            if (m) { embedUrl = 'https://www.youtube.com/embed/' + m[1]; isEmbed = true; }
        } else if (url.includes('aparat.com')) {
            const m = directUrl.match(/aparat\.com\/v\/([^&?/]+)/);
            if (m) { embedUrl = 'https://www.aparat.com/video/video/embed/videohash/' + m[1] + '/vt/frame'; isEmbed = true; }
        } else if (url.includes('vimeo.com')) {
            const m = directUrl.match(/vimeo\.com\/(\d+)/);
            if (m) { embedUrl = 'https://player.vimeo.com/video/' + m[1]; isEmbed = true; }
        }

        playerView.innerHTML = `
    <div class="panel">
      <button class="btn btn-sm" id="videoPlayerBack">← برگشت</button>
      <div class="video-player-wrap" style="margin-top:12px;">
        ${isEmbed
                ? `<iframe src="${esc(embedUrl)}" frameborder="0" allowfullscreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe>`
                : `<video id="mainVideoEl" src="${esc(directUrl)}" controls preload="metadata" playsinline></video>`
            }
      </div>
      <div class="media-player-info" style="margin-top:14px;">
        <h3>${esc(episode.title)}</h3>
        ${episode.description ? `<p class="muted">${esc(episode.description)}</p>` : ''}
        <div class="row tight" style="margin-top:8px;flex-wrap:wrap;">
          <button class="btn btn-sm ${episode.heart ? 'btn-heart' : ''}" id="epHeart" style="${episode.heart ? 'background:var(--heart-color);color:#fff;' : ''}">${episode.heart ? '❤️' : '🤍'} موردعلاقه</button>
          <button class="btn btn-sm ${episode.star ? 'btn-star' : ''}" id="epStar" style="${episode.star ? 'background:var(--warning);color:#000;' : ''}">${episode.star ? '⭐' : '☆'} مهم</button>
          <button class="btn btn-sm ${episode.fire ? 'btn-fire' : ''}" id="epFire" style="${episode.fire ? 'background:var(--fire-color);color:#fff;' : ''}">🔥 خیلی مهم</button>
          <button class="btn btn-sm" id="epAddToPlaylist" style="background:var(--purple);color:#fff;">➕ پلی‌لیست</button>
          ${!isEmbed ? `<a class="btn btn-sm" href="${esc(directUrl)}" download style="background:var(--accent);color:#fff;">⬇ دانلود</a>` : ''}
        </div>
      </div>
      ${episode.dialogues && episode.dialogues.length ? `
      <div class="media-dialogues-section" style="margin-top:16px;">
        <h4>📝 دیالوگ‌ها (${episode.dialogues.length})</h4>
        <div class="media-dialogues-list">
          ${episode.dialogues.map(d => `
            <div class="media-dialogue-row" data-dialogue-time="${d.time || 0}">
              <div class="media-dialogue-time">${fmtTimestamp(d.time)}</div>
              <div class="media-dialogue-content">
                <div class="media-dialogue-de">${highlightClickableWords(d.de)}</div>
                ${d.fa ? `<div class="media-dialogue-fa">${esc(d.fa)}</div>` : ''}
              </div>
              <div class="media-dialogue-actions">
                ${germanSpeakBtn(d.de, { size: 'sm', title: 'پخش' })}
                <button class="sentence-action-btn" data-dialogue-jump="${d.time || 0}" title="پرش به این زمان">⏱</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>` : ''}
    </div>`;

        document.getElementById('videoPlayerBack').addEventListener('click', () => {
            if (collectionId) openVideoCollection(collectionId);
            else switchVideoSubTab(currentVideoSubTab);
        });
        document.getElementById('epHeart').addEventListener('click', () => {
            toggleMediaMark(episode, episode.heart ? null : 'heart');
            playVideoEpisode(episodeId, collectionId);
        });
        document.getElementById('epStar').addEventListener('click', () => {
            toggleMediaMark(episode, episode.star ? null : 'star');
            playVideoEpisode(episodeId, collectionId);
        });
        document.getElementById('epFire').addEventListener('click', () => {
            toggleMediaMark(episode, episode.fire ? null : 'fire');
            playVideoEpisode(episodeId, collectionId);
        });
        document.getElementById('epAddToPlaylist').addEventListener('click', () => {
            openAddToPlaylistModal({
                mediaType: 'video',
                title: episode.title,
                videoUrl: episode.url,
                coverImage: episode.poster || '',
                duration: episode.duration || '',
                collectionId: collectionId || null,
                episodeId: episodeId
            });
        });

        const videoEl = document.getElementById('mainVideoEl');
        playerView.querySelectorAll('[data-dialogue-jump]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (videoEl) {
                    videoEl.currentTime = parseFloat(btn.dataset.dialogueJump) || 0;
                    videoEl.play().catch(() => { });
                }
            });
        });

        wireClickableWords(playerView);
        wireGermanSpeakButtons(playerView);
    }

    // ═══════════════════════════════════════════════════════════════════
    // AUDIOS — زیربخش‌ها
    // ═══════════════════════════════════════════════════════════════════
    function switchAudioSubTab(tabName) {
        currentAudioSubTab = tabName;
        document.querySelectorAll('[data-audio-tab]').forEach(b => b.classList.toggle('active', b.dataset.audioTab === tabName));
        document.querySelectorAll('#tab-audios .media-tab-panel').forEach(p => p.classList.add('hidden'));
        const map = {
            home: 'audioTabHome',
            playlists: 'audioTabPlaylists',
            artists: 'audioTabArtists',
            collections: 'audioTabCollections',
            all: 'audioTabAll'
        };
        const panelId = map[tabName];
        if (panelId) document.getElementById(panelId)?.classList.remove('hidden');
        document.getElementById('audioCollectionView')?.classList.add('hidden');
        document.getElementById('audioArtistView')?.classList.add('hidden');
        document.getElementById('audioPlayerView')?.classList.add('hidden');
        renderAudiosHome();
    }

    function getAllFireAudios() {
        const lesson = getLesson();
        if (!lesson) return [];
        const result = [];
        (lesson.audioCollections || []).forEach(col => {
            (col.episodes || []).forEach(ep => {
                if (ep.fire) result.push({ ...ep, _collectionId: col.id, _collectionTitle: col.title });
            });
        });
        return result;
    }

    function getAllAudios() {
        const lesson = getLesson();
        if (!lesson) return [];
        const result = [];
        (lesson.audioCollections || []).forEach(col => {
            (col.episodes || []).forEach(ep => {
                result.push({ ...ep, _collectionId: col.id, _collectionTitle: col.title });
            });
        });
        return result;
    }

    function getAllArtists() {
        const audios = getAllAudios();
        const artists = {};
        audios.forEach(a => {
            if (!a.artist) return;
            const key = a.artist.trim();
            if (!artists[key]) artists[key] = { name: key, audios: [] };
            artists[key].audios.push(a);
        });
        return Object.values(artists);
    }

    function renderAudiosHome() {
        const lesson = getLesson();
        if (!lesson) return;
        const cols = getLessonAudioCollections();
        const allAudios = getAllAudios();
        const artists = getAllArtists();
        const playlists = getPlaylists().filter(p => p.mediaType === 'audio' || p.mediaType === 'mixed');

        // اسلایدر 🔥
        const fireAudios = getAllFireAudios();
        const sliderSection = document.getElementById('fireAudiosSliderSection');
        if (sliderSection) {
            if (!fireAudios.length) sliderSection.classList.add('hidden');
            else {
                sliderSection.classList.remove('hidden');
                const slider = document.getElementById('fireAudiosSlider');
                const dots = document.getElementById('fireAudiosDots');
                if (slider) {
                    slider.innerHTML = fireAudios.map(a => {
                        const cover = safeImageSrc(a.coverImage);
                        const color = safeCoverColor(a.coverColor);
                        return `<div class="fire-slider-card is-fire" data-fire-audio-id="${esc(a.id)}" data-collection-id="${esc(a._collectionId)}" style="--cover-color:${color};">
              <div class="fire-slider-card-cover">
                ${cover ? `<img src="${esc(cover)}" alt="">` : `<div class="media-cover-placeholder">🔥</div>`}
              </div>
              <div class="fire-slider-card-body">
                <div class="fire-slider-card-title">${esc(a.title)}</div>
                <div class="fire-slider-card-sub">${esc(a._collectionTitle)}</div>
              </div>
              <div class="fire-slider-card-play">▶</div>
            </div>`;
                    }).join('');
                    slider.querySelectorAll('[data-fire-audio-id]').forEach(card => {
                        card.addEventListener('click', () => playAudioEpisode(card.dataset.fireAudioId, card.dataset.collectionId));
                    });
                    if (dots) {
                        dots.innerHTML = fireAudios.map((_, i) => `<span class="fire-slider-dot ${i === 0 ? 'active' : ''}"></span>`).join('');
                    }
                }
            }
        }

        // خانه - پلی‌لیست‌ها
        const homePlSec = document.getElementById('audioHomePlaylistsSection');
        const homePlGrid = document.getElementById('audioHomePlaylistsGrid');
        if (homePlSec && homePlGrid) {
            if (!playlists.length) homePlSec.classList.add('hidden');
            else {
                homePlSec.classList.remove('hidden');
                homePlGrid.innerHTML = playlists.slice(0, 4).map(p => renderPlaylistCard(p)).join('');
                wirePlaylistCards(homePlGrid);
            }
        }

        // خانه - خواننده‌ها
        const homeArtSec = document.getElementById('audioHomeArtistsSection');
        const homeArtGrid = document.getElementById('audioHomeArtistsGrid');
        if (homeArtSec && homeArtGrid) {
            if (!artists.length) homeArtSec.classList.add('hidden');
            else {
                homeArtSec.classList.remove('hidden');
                homeArtGrid.innerHTML = artists.slice(0, 6).map(a => renderArtistCard(a)).join('');
                homeArtGrid.querySelectorAll('[data-artist]').forEach(card => {
                    card.addEventListener('click', () => openAudioArtistView(card.dataset.artist));
                });
            }
        }

        // خانه - مجموعه‌ها
        const homeCollSec = document.getElementById('audioHomeCollectionsSection');
        const homeCollGrid = document.getElementById('audioHomeCollectionsGrid');
        if (homeCollSec && homeCollGrid) {
            if (!cols.length) homeCollSec.classList.add('hidden');
            else {
                homeCollSec.classList.remove('hidden');
                homeCollGrid.innerHTML = cols.slice(0, 4).map(c => renderAudioCollectionCard(c)).join('');
                homeCollGrid.querySelectorAll('[data-audio-collection]').forEach(card => {
                    card.addEventListener('click', () => openAudioCollection(card.dataset.audioCollection));
                });
            }
        }

        // empty
        const homeEmpty = document.getElementById('audioHomeEmpty');
        if (homeEmpty) {
            if (allAudios.length === 0) homeEmpty.classList.remove('hidden');
            else homeEmpty.classList.add('hidden');
        }

        // زیربخش: پلی‌لیست
        const plGrid = document.getElementById('audioPlaylistsGrid');
        if (plGrid) {
            if (!playlists.length) plGrid.innerHTML = `<div class="empty">هنوز پلی‌لیست آدیو نساختی</div>`;
            else {
                plGrid.innerHTML = playlists.map(p => renderPlaylistCard(p)).join('');
                wirePlaylistCards(plGrid);
            }
        }

        // زیربخش: خواننده
        const artGrid = document.getElementById('audioArtistsGrid');
        if (artGrid) {
            if (!artists.length) artGrid.innerHTML = `<div class="empty">هنوز خواننده‌ای ثبت نشده — فیلد artist در آدیوها اضافه کن</div>`;
            else {
                artGrid.innerHTML = artists.map(a => renderArtistCard(a)).join('');
                artGrid.querySelectorAll('[data-artist]').forEach(card => {
                    card.addEventListener('click', () => openAudioArtistView(card.dataset.artist));
                });
            }
        }

        // زیربخش: مجموعه
        const colGrid = document.getElementById('audioCollectionsGrid');
        if (colGrid) {
            if (!cols.length) colGrid.innerHTML = `<div class="empty">هنوز مجموعه آدیویی نساختی</div>`;
            else {
                colGrid.innerHTML = cols.map(c => renderAudioCollectionCard(c)).join('');
                colGrid.querySelectorAll('[data-audio-collection]').forEach(card => {
                    card.addEventListener('click', () => openAudioCollection(card.dataset.audioCollection));
                });
            }
        }

        // زیربخش: همه
        const allGrid = document.getElementById('audioAllGrid');
        if (allGrid) {
            const search = (document.getElementById('audioAllSearch')?.value || '').toLowerCase().trim();
            const sort = document.getElementById('audioAllSort')?.value || 'new';
            let list = allAudios.slice();
            if (search) list = list.filter(a => (a.title || '').toLowerCase().includes(search) || (a.artist || '').toLowerCase().includes(search));
            if (sort === 'alpha') list.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'de'));
            if (!list.length) allGrid.innerHTML = `<div class="empty">آدیویی پیدا نشد</div>`;
            else {
                allGrid.innerHTML = `<div class="media-singles-row">` + list.map(a => renderAudioSingleCard(a)).join('') + `</div>`;
                allGrid.querySelectorAll('[data-audio-single]').forEach(card => {
                    card.addEventListener('click', () => playAudioEpisode(card.dataset.audioSingle, card.dataset.collectionId));
                });
            }
        }
    }

    function renderAudioCollectionCard(c) {
        const cover = safeImageSrc(c.coverImage);
        const color = safeCoverColor(c.coverColor);
        return `<div class="media-collection-card" data-audio-collection="${esc(c.id)}" style="--cover-color:${color};">
      <div class="media-collection-cover">
        ${cover ? `<img src="${esc(cover)}" alt="">` : `<div class="media-cover-placeholder">🎙</div>`}
        <div class="media-collection-badge">🎙 ${c.episodes.length} آدیو</div>
      </div>
      <div class="media-collection-body">
        <h4>${esc(c.title)}</h4>
        ${c.description ? `<p>${esc(c.description)}</p>` : ''}
      </div>
    </div>`;
    }

    function renderAudioSingleCard(a) {
        const cover = safeImageSrc(a.coverImage);
        const color = safeCoverColor(a.coverColor);
        return `<div class="media-single-card" data-audio-single="${esc(a.id)}" data-collection-id="${esc(a._collectionId || '')}" style="--cover-color:${color};">
      <div class="media-single-poster">${cover ? `<img src="${esc(cover)}" alt="">` : '<div class="media-cover-placeholder">🎙</div>'}</div>
      <div class="media-single-body">
        <div class="media-single-title">${esc(a.title)}</div>
        ${a.artist ? `<div class="media-single-artist">🎤 ${esc(a.artist)}</div>` : ''}
        ${a.duration ? `<div class="media-single-duration">⏱ ${esc(a.duration)}</div>` : ''}
      </div>
    </div>`;
    }

    function renderArtistCard(artist) {
        return `<div class="artist-card" data-artist="${esc(artist.name)}">
      <div class="artist-avatar">🎤</div>
      <div class="artist-info">
        <div class="artist-name">${esc(artist.name)}</div>
        <div class="artist-count">${artist.audios.length} آدیو</div>
      </div>
    </div>`;
    }

    function openAudioCollection(collectionId) {
        const cols = getLessonAudioCollections();
        const col = cols.find(c => c.id === collectionId);
        if (!col) return;
        document.querySelectorAll('#tab-audios .media-tab-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById('audioArtistView')?.classList.add('hidden');
        document.getElementById('audioPlayerView')?.classList.add('hidden');
        const collectionView = document.getElementById('audioCollectionView');
        if (!collectionView) return;
        collectionView.classList.remove('hidden');
        currentAudioCollectionId = collectionId;

        const cover = safeImageSrc(col.coverImage);
        const color = safeCoverColor(col.coverColor);
        collectionView.innerHTML = `
    <div class="panel">
      <button class="btn btn-sm" id="audioBackToSubTab">← برگشت</button>
      <div class="media-collection-header" style="margin-top:12px;">
        <div class="media-collection-header-cover" style="--cover-color:${color};">
          ${cover ? `<img src="${esc(cover)}" alt="">` : `<div class="media-cover-placeholder">🎙</div>`}
        </div>
        <div class="media-collection-header-info">
          <h3>${esc(col.title)}</h3>
          ${col.description ? `<p class="muted">${esc(col.description)}</p>` : ''}
          <div class="media-collection-meta">🎙 ${col.episodes.length} آدیو</div>
        </div>
      </div>
      <div class="media-episodes-list" style="margin-top:16px;">
        ${col.episodes.length === 0 ? '<div class="empty">آدیویی ندارد</div>' : col.episodes.map((ep, idx) => `
          <div class="media-episode-row" data-audio-episode="${esc(ep.id)}">
            <div class="media-episode-num">${idx + 1}</div>
            <div class="media-episode-info">
              <div class="media-episode-title">${esc(ep.title)}</div>
              ${ep.artist ? `<div class="media-episode-artist">🎤 ${esc(ep.artist)}</div>` : ''}
              <div class="media-episode-meta">
                ${ep.duration ? `<span>⏱ ${esc(ep.duration)}</span>` : ''}
                ${ep.dialogues && ep.dialogues.length ? `<span>💬 ${ep.dialogues.length} دیالوگ</span>` : ''}
              </div>
            </div>
            <button class="btn btn-sm btn-primary">▶ پخش</button>
          </div>
        `).join('')}
      </div>
    </div>`;
        document.getElementById('audioBackToSubTab').addEventListener('click', () => {
            collectionView.classList.add('hidden');
            switchAudioSubTab('collections');
        });
        collectionView.querySelectorAll('[data-audio-episode]').forEach(row => {
            row.addEventListener('click', () => playAudioEpisode(row.dataset.audioEpisode, collectionId));
        });
    }

    function openAudioArtistView(artistName) {
        const audios = getAllAudios().filter(a => a.artist === artistName);
        if (!audios.length) return;
        document.querySelectorAll('#tab-audios .media-tab-panel').forEach(p => p.classList.add('hidden'));
        document.getElementById('audioCollectionView')?.classList.add('hidden');
        document.getElementById('audioPlayerView')?.classList.add('hidden');
        const artistView = document.getElementById('audioArtistView');
        if (!artistView) return;
        artistView.classList.remove('hidden');
        currentAudioArtist = artistName;

        artistView.innerHTML = `
    <div class="panel">
      <button class="btn btn-sm" id="audioArtistBackBtn">← برگشت</button>
      <div class="artist-hero" style="margin-top:12px;">
        <div class="artist-hero-avatar">🎤</div>
        <div>
          <h3>${esc(artistName)}</h3>
          <div class="muted">${audios.length} آدیو</div>
        </div>
      </div>
      <div class="media-singles-row" style="margin-top:16px;">
        ${audios.map(a => renderAudioSingleCard(a)).join('')}
      </div>
    </div>`;
        document.getElementById('audioArtistBackBtn').addEventListener('click', () => {
            artistView.classList.add('hidden');
            switchAudioSubTab('artists');
        });
        artistView.querySelectorAll('[data-audio-single]').forEach(card => {
            card.addEventListener('click', () => playAudioEpisode(card.dataset.audioSingle, card.dataset.collectionId));
        });
    }

    function playAudioEpisode(episodeId, collectionId) {
        const cols = getLessonAudioCollections();
        let col = cols.find(c => c.id === collectionId);
        if (!col) return;
        const ep = col.episodes.find(e => e.id === episodeId);
        if (!ep) return;

        const queue = col.episodes.map(e => ({
            id: e.id,
            title: e.title,
            subtitle: col.title + (e.artist ? ' • ' + e.artist : ''),
            audioUrl: e.audioUrl,
            coverImage: e.coverImage || col.coverImage,
            coverColor: e.coverColor || col.coverColor,
            duration: e.duration
        }));
        const startIdx = queue.findIndex(x => x.id === episodeId);
        openStickyPlayer(queue, startIdx, 'audioCollection');
        toast(`▶ پخش: ${ep.title}`, 'success');
    }

    // ═══════════════════════════════════════════════════════════════════
    // PLAYLISTS
    // ═══════════════════════════════════════════════════════════════════
    function switchPlaylistFilter(mediaType) {
        currentPlaylistFilter = mediaType;
        document.querySelectorAll('[data-pl-filter]').forEach(b => b.classList.toggle('active', b.dataset.plFilter === mediaType));
        renderPlaylistsHome();
    }

    function renderPlaylistCard(p) {
        const cover = safeImageSrc(p.coverImage);
        const color = safeCoverColor(p.coverColor);
        const typeBadge = p.mediaType === 'video' ? '🎬' : p.mediaType === 'audio' ? '🎙' : '🔀';
        return `<div class="playlist-card" data-playlist-id="${esc(p.id)}" style="--cover-color:${color};">
      <div class="playlist-cover">
        ${cover ? `<img src="${esc(cover)}" alt="">` : `<div class="media-cover-placeholder">🎵</div>`}
        <div class="playlist-type-badge">${typeBadge}</div>
      </div>
      <div class="playlist-body">
        <h4>${esc(p.name)}</h4>
        <div class="playlist-meta">${p.items.length} آیتم</div>
      </div>
      <button class="playlist-play-btn">▶</button>
    </div>`;
    }

    function wirePlaylistCards(container) {
        container.querySelectorAll('[data-playlist-id]').forEach(card => {
            card.addEventListener('click', e => {
                if (e.target.closest('.playlist-play-btn')) {
                    e.stopPropagation();
                    const p = getPlaylist(card.dataset.playlistId);
                    if (p && p.items.length) {
                        const queue = p.items.map(it => ({
                            id: it.id,
                            title: it.title,
                            subtitle: p.name,
                            audioUrl: it.audioUrl,
                            videoUrl: it.videoUrl,
                            coverImage: it.coverImage,
                            duration: it.duration
                        }));
                        openStickyPlayer(queue, 0, 'playlist');
                    } else toast('پلی‌لیست خالیه', 'warning');
                } else {
                    openPlaylistDetail(card.dataset.playlistId);
                }
            });
        });
    }

    function renderPlaylistsHome() {
        const home = document.getElementById('playlistsHome');
        const detail = document.getElementById('playlistDetailView');
        if (!home) return;
        home.classList.remove('hidden');
        detail?.classList.add('hidden');
        document.querySelectorAll('[data-pl-filter]').forEach(b => b.classList.toggle('active', b.dataset.plFilter === currentPlaylistFilter));
        const grid = document.getElementById('playlistsGrid');
        if (!grid) return;
        let playlists = getPlaylists();
        if (currentPlaylistFilter !== 'all') {
            playlists = playlists.filter(p => p.mediaType === currentPlaylistFilter);
        }
        if (!playlists.length) {
            grid.innerHTML = `<div class="empty">پلی‌لیستی در این دسته نیست</div>`;
            return;
        }
        grid.innerHTML = playlists.map(p => renderPlaylistCard(p)).join('');
        wirePlaylistCards(grid);
    }

    function openPlaylistDetail(playlistId) {
        const p = getPlaylist(playlistId);
        if (!p) return;
        const home = document.getElementById('playlistsHome');
        const detail = document.getElementById('playlistDetailView');
        home?.classList.add('hidden');
        if (!detail) return;
        detail.classList.remove('hidden');
        currentPlaylistId = playlistId;
        detail.innerHTML = `
    <div class="panel">
      <button class="btn btn-sm" id="playlistBackBtn">← برگشت</button>
      <div class="row" style="margin-top:12px;flex-wrap:wrap;gap:8px;">
        <button class="btn btn-primary" id="playlistPlayAllBtn">▶ پخش همه</button>
        <button class="btn" id="playlistEditBtn">✏️ ویرایش</button>
        <button class="btn btn-danger" id="playlistDeleteBtn">🗑 حذف</button>
      </div>
      <h3 style="margin-top:16px;">${esc(p.name)} (${p.items.length})</h3>
      <div class="playlist-items-list">
        ${p.items.length === 0 ? '<div class="empty">آیتمی ندارد</div>' : p.items.map((it, idx) => `
          <div class="playlist-item-row">
            <div class="playlist-item-num">${idx + 1}</div>
            <div class="playlist-item-info">
              <div class="playlist-item-title">${esc(it.title)}</div>
              ${it.duration ? `<div class="playlist-item-meta">⏱ ${esc(it.duration)}</div>` : ''}
            </div>
            <button class="btn btn-sm" data-play-item="${esc(it.id)}">▶</button>
            <button class="btn btn-sm btn-danger" data-remove-item="${esc(it.id)}">🗑</button>
          </div>
        `).join('')}
      </div>
    </div>`;
        document.getElementById('playlistBackBtn').addEventListener('click', renderPlaylistsHome);
        document.getElementById('playlistPlayAllBtn').addEventListener('click', () => {
            if (!p.items.length) { toast('پلی‌لیست خالیه', 'warning'); return; }
            const queue = p.items.map(it => ({
                id: it.id, title: it.title, subtitle: p.name,
                audioUrl: it.audioUrl, videoUrl: it.videoUrl,
                coverImage: it.coverImage, duration: it.duration
            }));
            openStickyPlayer(queue, 0, 'playlist');
        });
        document.getElementById('playlistEditBtn').addEventListener('click', () => openPlaylistModal(playlistId));
        document.getElementById('playlistDeleteBtn').addEventListener('click', async () => {
            if (!(await appConfirm('حذف پلی‌لیست؟'))) return;
            state.playlists = state.playlists.filter(x => x.id !== playlistId);
            save(); renderPlaylistsHome();
            toast('حذف شد', 'success');
        });
        detail.querySelectorAll('[data-play-item]').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = p.items.findIndex(x => x.id === btn.dataset.playItem);
                if (idx === -1) return;
                const queue = p.items.map(it => ({
                    id: it.id, title: it.title, subtitle: p.name,
                    audioUrl: it.audioUrl, videoUrl: it.videoUrl,
                    coverImage: it.coverImage, duration: it.duration
                }));
                openStickyPlayer(queue, idx, 'playlist');
            });
        });
        detail.querySelectorAll('[data-remove-item]').forEach(btn => {
            btn.addEventListener('click', () => {
                p.items = p.items.filter(x => x.id !== btn.dataset.removeItem);
                save();
                openPlaylistDetail(playlistId);
                toast('حذف شد', 'success');
            });
        });
    }

    function openAddToPlaylistModal(item) {
        const modal = document.getElementById('modalAddToPlaylist');
        const nameEl = document.getElementById('addToPlaylistItemName');
        const box = document.getElementById('playlistCheckboxesBox');
        if (!modal || !box) return;
        if (nameEl) nameEl.textContent = item.title || '—';
        const playlists = getPlaylists();
        if (!playlists.length) {
            box.innerHTML = `<div class="empty" style="font-size:12px;">هنوز پلی‌لیستی نساختی — یکی بساز</div>`;
        } else {
            box.innerHTML = playlists.map(p => `<label class="playlist-checkbox-row">
        <input type="checkbox" value="${esc(p.id)}" class="playlist-check">
        <span>${esc(p.name)} (${p.items.length})</span>
      </label>`).join('');
        }
        modal.dataset.pendingItem = JSON.stringify(item);
        modal.classList.add('active');
        document.body.classList.add('locked');
    }

    // ═══════════════════════════════════════════════════════════════════
    // STICKY PLAYER
    // ═══════════════════════════════════════════════════════════════════
    function openStickyPlayer(queue, startIndex, source) {
        if (!queue || !queue.length) return;
        stickyPlayerState.active = true;
        stickyPlayerState.queue = queue;
        stickyPlayerState.index = startIndex >= 0 ? startIndex : 0;
        stickyPlayerState.source = source || 'audio';
        const sp = document.getElementById('stickyPlayer');
        if (sp) sp.classList.remove('hidden');
        playStickyItem();
    }

    function playStickyItem() {
        if (!stickyPlayerState.active) return;
        const item = stickyPlayerState.queue[stickyPlayerState.index];
        if (!item) { closeStickyPlayer(); return; }
        stickyPlayerState.currentItem = item;
        updateFABMediaUI();

        const audioEl = document.getElementById('stickyAudioEl');
        if (!audioEl) return;
        const url = toDirectAudioUrl(item.audioUrl);
        if (url) {
            audioEl.src = url;
            audioEl.play().catch(() => { toast('خطا در پخش', 'error'); });
        } else {
            toast('آدرس صوتی معتبر نیست', 'error');
        }

        const titleEl = document.getElementById('stickyPlayerTitle');
        const subEl = document.getElementById('stickyPlayerSubtitle');
        const coverEl = document.getElementById('stickyPlayerCover');
        const coverFallback = document.getElementById('stickyPlayerCoverFallback');

        if (titleEl) titleEl.textContent = item.title || '—';
        if (subEl) subEl.textContent = item.subtitle || '';
        if (coverEl) {
            const cover = safeImageSrc(item.coverImage);
            if (cover) {
                coverEl.style.backgroundImage = `url('${cover}')`;
                if (coverFallback) coverFallback.style.display = 'none';
            } else {
                coverEl.style.backgroundImage = '';
                coverEl.style.background = safeCoverColor(item.coverColor);
                if (coverFallback) coverFallback.style.display = 'flex';
            }
        }

        const prevBtn = document.getElementById('stickyPrevBtn');
        const nextBtn = document.getElementById('stickyNextBtn');
        if (prevBtn) prevBtn.disabled = stickyPlayerState.index === 0;
        if (nextBtn) nextBtn.disabled = stickyPlayerState.index >= stickyPlayerState.queue.length - 1;

        const downloadBtn = document.getElementById('stickyDownloadBtn');
        if (downloadBtn) {
            if (item.audioUrl) {
                downloadBtn.onclick = () => {
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = (item.title || 'audio') + '.mp3';
                    a.click();
                };
            } else {
                downloadBtn.style.display = 'none';
            }
        }
    }

    function closeStickyPlayer() {
        stickyPlayerState.active = false;
        stickyPlayerState.isPlaying = false;
        const audioEl = document.getElementById('stickyAudioEl');
        if (audioEl) { audioEl.pause(); audioEl.src = ''; }
        const sp = document.getElementById('stickyPlayer');
        if (sp) sp.classList.add('hidden');
        updateFABMediaUI();
    }

    function setupStickyPlayerEvents() {
        const audioEl = document.getElementById('stickyAudioEl');
        const playBtn = document.getElementById('stickyPlayBtn');
        const prevBtn = document.getElementById('stickyPrevBtn');
        const nextBtn = document.getElementById('stickyNextBtn');
        const closeBtn = document.getElementById('stickyCloseBtn');
        const progress = document.getElementById('stickyProgress');
        const currentEl = document.getElementById('stickyCurrent');
        const durationEl = document.getElementById('stickyDuration');
        if (!audioEl || !playBtn) return;

        playBtn.addEventListener('click', () => {
            if (audioEl.paused) audioEl.play().catch(() => { });
            else audioEl.pause();
        });
        audioEl.addEventListener('play', () => { playBtn.textContent = '❚❚'; stickyPlayerState.isPlaying = true; updateFABMediaUI(); });
        audioEl.addEventListener('pause', () => { playBtn.textContent = '▶'; stickyPlayerState.isPlaying = false; updateFABMediaUI(); });
        audioEl.addEventListener('ended', () => {
            if (stickyPlayerState.index < stickyPlayerState.queue.length - 1) {
                stickyPlayerState.index++;
                playStickyItem();
            } else {
                playBtn.textContent = '▶';
                stickyPlayerState.isPlaying = false;
                updateFABMediaUI();
            }
        });
        audioEl.addEventListener('loadedmetadata', () => {
            if (durationEl) durationEl.textContent = fmtTime(audioEl.duration);
            if (progress) progress.max = audioEl.duration || 0;
        });
        audioEl.addEventListener('timeupdate', () => {
            if (progress) progress.value = audioEl.currentTime || 0;
            if (currentEl) currentEl.textContent = fmtTime(audioEl.currentTime);
        });
        if (progress) {
            progress.addEventListener('input', () => {
                audioEl.currentTime = parseFloat(progress.value) || 0;
            });
        }
        if (prevBtn) prevBtn.addEventListener('click', () => {
            if (stickyPlayerState.index > 0) { stickyPlayerState.index--; playStickyItem(); }
        });
        if (nextBtn) nextBtn.addEventListener('click', () => {
            if (stickyPlayerState.index < stickyPlayerState.queue.length - 1) { stickyPlayerState.index++; playStickyItem(); }
        });
        if (closeBtn) closeBtn.addEventListener('click', closeStickyPlayer);
    }

    // ═══════════════════════════════════════════════════════════════════
    // FAB — طراحی جدید دسکتاپ و موبایل، متصل به امکانات واقعی سایت
    // ═══════════════════════════════════════════════════════════════════
    const FAB_REQUIRED_ITEMS = ['audio-manage', 'add-word', 'add-content'];
    const FAB_DEFAULT_ITEMS = [
        { key: 'list', icon: '📋', label: 'لغات' },
        { key: 'cards', icon: '📇', label: 'کارت‌ها' },
        { key: 'practice', icon: '🃏', label: 'تمرین' },
        { key: 'quiz', icon: '✅', label: 'آزمون' },
        { key: 'grammar', icon: '📘', label: 'گرامر' },
        { key: 'verbs', icon: '⚡', label: 'افعال' },
        { key: 'stories', icon: '📖', label: 'داستان‌ها' },
        { key: 'favorites', icon: '❤️', label: 'علاقه‌مندی' },
        { key: 'folders', icon: '🔖', label: 'ذخیره‌شده‌ها' },
        { key: 'videos', icon: '🎬', label: 'ویدیوها' },
        { key: 'audios', icon: '🎙', label: 'آدیوها' },
        { key: 'audio-manage', icon: '🛠️', label: 'مدیریت آدیوها' },
        { key: 'add-word', icon: '➕', label: 'افزودن لغت جدید' },
        { key: 'add-content', icon: '📝', label: 'افزودن محتوای جدید' },
        { key: 'playlists', icon: '🎵', label: 'پلی‌لیست' },
        { key: 'json', icon: '📥', label: 'JSON' }
    ];

    function getFABOrder() {
        const ordered = [];
        if (Array.isArray(fabOrder)) {
            fabOrder.forEach(key => {
                const item = FAB_DEFAULT_ITEMS.find(x => x.key === key);
                if (item && !ordered.some(x => x.key === key)) ordered.push(item);
            });
        }
        FAB_DEFAULT_ITEMS.forEach(item => {
            if (!ordered.some(x => x.key === item.key)) ordered.push(item);
        });
        return ordered;
    }

    function saveFABOrder() {
        try { localStorage.setItem(FAB_ORDER_KEY, JSON.stringify(fabOrder || getFABOrder().map(x => x.key))); } catch (e) { }
    }

    function saveFABHiddenItems() {
        try { localStorage.setItem(FAB_HIDDEN_KEY, JSON.stringify(fabHiddenItems)); } catch (e) { }
    }

    function getFABVisibleItems() {
        return getFABOrder().filter(item => !fabHiddenItems.includes(item.key));
    }

    // جای پنل دسکتاپ را با توجه به موقعیت دکمه و فضای خالی صفحه تعیین می‌کند.
    function positionFABDesktopPanel() {
        if (window.innerWidth <= 640) return;
        const panel = document.getElementById('fabPanel');
        const container = document.getElementById('fabContainer');
        if (!panel || !container || panel.classList.contains('hidden')) return;

        const buttonRect = container.getBoundingClientRect();
        const openToRight = buttonRect.left + buttonRect.width / 2 < window.innerWidth / 2;
        const openDown = buttonRect.top + buttonRect.height / 2 < window.innerHeight / 2;
        const availableHeight = openDown
            ? window.innerHeight - buttonRect.bottom - 76
            : buttonRect.top - 76;

        panel.style.left = openToRight ? '64px' : 'auto';
        panel.style.right = openToRight ? 'auto' : '0';
        panel.style.top = openDown ? '64px' : 'auto';
        panel.style.bottom = openDown ? 'auto' : '64px';
        panel.style.maxHeight = Math.max(140, Math.min(620, window.innerHeight * 0.75, availableHeight)) + 'px';
        panel.style.maxWidth = 'min(270px, calc(100vw - 24px))';
    }

    function openFABPanel() {
        fabOpen = true;
        const panel = document.getElementById('fabPanel');
        const mobile = document.getElementById('fabMobileOverlay');
        const icon = document.getElementById('fabIcon');
        const container = document.getElementById('fabContainer');
        container?.classList.add('active-state');
        if (icon) icon.textContent = '✕';
        if (window.innerWidth <= 640) {
            mobile?.classList.remove('hidden');
            renderFABMobileGrid();
        } else {
            panel?.classList.remove('hidden');
            renderFABMenuItems();
            requestAnimationFrame(positionFABDesktopPanel);
        }
        updateFABMediaUI();
        syncFABLessonSelects();
    }

    function closeFABPanel() {
        fabOpen = false;
        fabEditMode = false;
        document.getElementById('fabPanel')?.classList.add('hidden');
        document.getElementById('fabMobileOverlay')?.classList.add('hidden');
        document.getElementById('fabMobileModal')?.classList.remove('edit-mode');
        const mobileEditBtn = document.getElementById('fabMobileEditBtn');
        const mobileDoneBtn = document.getElementById('fabMobileDoneBtn');
        if (mobileEditBtn) mobileEditBtn.style.display = 'block';
        if (mobileDoneBtn) mobileDoneBtn.style.display = 'none';
        document.getElementById('fabEditMode')?.classList.add('hidden');
        document.querySelector('.fab-menu-section')?.classList.remove('hidden');
        document.querySelector('.fab-desktop-actions')?.classList.remove('hidden');
        const icon = document.getElementById('fabIcon');
        if (icon) icon.textContent = '🎯';
        document.getElementById('fabContainer')?.classList.remove('active-state');
    }

    function toggleFABPanel() {
        if (fabOpen) closeFABPanel();
        else openFABPanel();
    }

    function runFABItem(key) {
        if (!FAB_DEFAULT_ITEMS.some(item => item.key === key)) return;

        // مسیرهای مدیریتی مستقل؛ آیتم‌های قبلی FAB بدون تغییر باقی می‌مانند.
        if (key === 'audio-manage') {
            switchTab('admin');
            document.querySelector('[data-admin-tab="audios"]')?.click();
        } else if (key === 'add-word') {
            switchTab('manage');
            document.getElementById('wDe')?.focus({ preventScroll: true });
        } else if (key === 'add-content') {
            switchTab('manage-story');
            resetStoryForm();
        } else {
            switchTab(key);
        }

        closeFABPanel();
    }

    function renderFABMenuItems() {
        const cont = document.getElementById('fabMenuItems');
        if (!cont) return;
        cont.innerHTML = getFABVisibleItems().map(item => `
          <button type="button" class="desktop-item" data-fab-item="${item.key}" title="${item.label}">
            <span style="font-size:16px;">${item.icon}</span><span>${item.label}</span>
          </button>
        `).join('');
        cont.querySelectorAll('[data-fab-item]').forEach(btn => {
            btn.addEventListener('click', () => runFABItem(btn.dataset.fabItem));
        });
    }

    function renderFABEditMode() {
        const cont = document.getElementById('fabEditList');
        if (!cont) return;
        document.getElementById('fabEditMode')?.classList.remove('hidden');
        document.querySelector('.fab-menu-section')?.classList.add('hidden');
        document.querySelector('.fab-desktop-actions')?.classList.add('hidden');
        cont.innerHTML = getFABOrder().map(item => `
          <li class="fab-edit-item" draggable="true" data-fab-order-key="${item.key}">
            <span class="fab-edit-drag">⠿</span><span class="fab-edit-icon">${item.icon}</span>
            <span class="fab-edit-label">${item.label}${fabHiddenItems.includes(item.key) ? ' (پنهان)' : ''}</span>
          </li>
        `).join('');
        let draggedKey = null;
        cont.querySelectorAll('.fab-edit-item').forEach(li => {
            li.addEventListener('dragstart', () => { draggedKey = li.dataset.fabOrderKey; li.classList.add('dragging'); });
            li.addEventListener('dragend', () => li.classList.remove('dragging'));
            li.addEventListener('dragover', e => { e.preventDefault(); if (li.dataset.fabOrderKey !== draggedKey) li.classList.add('drag-over'); });
            li.addEventListener('dragleave', () => li.classList.remove('drag-over'));
            li.addEventListener('drop', e => {
                e.preventDefault(); li.classList.remove('drag-over');
                if (!draggedKey || draggedKey === li.dataset.fabOrderKey) return;
                const keys = getFABOrder().map(x => x.key);
                const from = keys.indexOf(draggedKey), to = keys.indexOf(li.dataset.fabOrderKey);
                if (from < 0 || to < 0) return;
                const [moved] = keys.splice(from, 1); keys.splice(to, 0, moved);
                fabOrder = keys; saveFABOrder(); renderFABEditMode();
            });
        });
    }

    function renderFABMobileGrid() {
        const grid = document.getElementById('fabMobileGrid');
        const hiddenList = document.getElementById('fabMobileHiddenList');
        if (!grid || !hiddenList) return;
        const visible = getFABVisibleItems();
        const hidden = getFABOrder().filter(item => fabHiddenItems.includes(item.key));
        grid.innerHTML = '';
        visible.forEach(item => {
            const cell = document.createElement('div');
            cell.className = 'mobile-cell';
            cell.draggable = fabEditMode;
            cell.dataset.key = item.key;
            cell.innerHTML = `<button type="button" class="mobile-hide-badge" aria-label="پنهان کردن">✕</button><span class="mobile-cell-icon">${item.icon}</span><span class="mobile-cell-label">${item.label}</span>`;
            cell.querySelector('.mobile-hide-badge').addEventListener('click', e => {
                e.stopPropagation();
                if (!fabEditMode) return;
                fabHiddenItems = [...new Set([...fabHiddenItems, item.key])];
                saveFABHiddenItems(); renderFABMobileGrid();
            });
            if (!fabEditMode) {
                cell.addEventListener('click', () => runFABItem(item.key));
            } else {
                cell.addEventListener('dragstart', () => { fabDraggedKey = item.key; cell.style.opacity = '0.35'; });
                cell.addEventListener('dragend', () => { cell.style.opacity = '1'; });
                cell.addEventListener('dragover', e => e.preventDefault());
                cell.addEventListener('drop', e => {
                    e.preventDefault();
                    if (!fabDraggedKey || fabDraggedKey === item.key) return;
                    const keys = getFABOrder().map(x => x.key);
                    const from = keys.indexOf(fabDraggedKey), to = keys.indexOf(item.key);
                    if (from < 0 || to < 0) return;
                    const [moved] = keys.splice(from, 1); keys.splice(to, 0, moved);
                    fabOrder = keys; saveFABOrder(); fabDraggedKey = null; renderFABMobileGrid();
                });
            }
            grid.appendChild(cell);
        });
        hiddenList.innerHTML = '';
        hidden.forEach(item => {
            const chip = document.createElement('button');
            chip.type = 'button'; chip.className = 'mobile-restore-chip';
            chip.textContent = `${item.icon} ${item.label} +`;
            chip.addEventListener('click', () => {
                fabHiddenItems = fabHiddenItems.filter(key => key !== item.key);
                saveFABHiddenItems(); renderFABMobileGrid();
            });
            hiddenList.appendChild(chip);
        });
        document.getElementById('fabMobileDropHide')?.classList.toggle('drag-over', false);
    }

    let fabDraggedKey = null;

    function syncFABLessonSelects() {
        const desktop = document.getElementById('fabLessonSelect');
        const mobile = document.getElementById('fabLessonSelectMobile');
        if (!desktop || !mobile) return;
        mobile.innerHTML = desktop.innerHTML;
        mobile.value = desktop.value;
    }

    function changeLessonFromFAB(value) {
        if (!value || value === state.activeLessonId) return;
        if (practice.active) exitPractice();
        state.activeLessonId = value;
        currentContentType = 'all';
        save();
        renderAll();
        populateLessonTargets();
        syncFABLessonSelects();
        toast('📖 درس تغییر کرد', 'success');
    }

    function getFABAudioInfo(audio) {
        if (!audio) return { title: 'فایل صوتی', subtitle: 'در حال پخش', coverImage: '', coverColor: '' };
        if (audio === document.getElementById('stickyAudioEl') && stickyPlayerState.currentItem) {
            const item = stickyPlayerState.currentItem;
            return {
                title: item.title || '—',
                subtitle: item.subtitle || (stickyPlayerState.source === 'video' ? 'ویدیوی آموزشی' : 'در حال پخش'),
                coverImage: item.coverImage || '',
                coverColor: item.coverColor || ''
            };
        }
        if (audio._fabTitle) return { title: audio._fabTitle, subtitle: 'تلفظ واژه', coverImage: '', coverColor: '' };
        const player = audio.closest ? audio.closest('[data-audio-player]') : null;
        const label = player?.querySelector('.audio-player-label')?.textContent?.trim();
        const storyTitle = audio.closest?.('#storyReaderBody')?.querySelector('.story-reader-title')?.textContent?.trim();
        const isStory = !!(player && audio.closest?.('#storyReaderModal'));
        return {
            title: storyTitle || label || audio.getAttribute?.('aria-label') || 'فایل صوتی',
            subtitle: isStory ? 'داستان صوتی' : (player ? 'فایل صوتی سایت' : 'در حال پخش'),
            coverImage: '',
            coverColor: ''
        };
    }

    function updateFABMediaUI() {
        const stickyAudio = document.getElementById('stickyAudioEl');
        const activeAudio = fabActiveAudio || (stickyPlayerState.active ? stickyAudio : null) || currentAudio;
        const stickyActive = !!(stickyPlayerState.active && activeAudio === stickyAudio && stickyPlayerState.currentItem);
        const speechActive = !!(window.speechSynthesis && window.speechSynthesis.speaking);
        const active = !!activeAudio || speechActive;
        const info = activeAudio ? getFABAudioInfo(activeAudio) : {};
        const titleText = activeAudio ? info.title : 'تلفظ آلمانی';
        const subText = activeAudio ? info.subtitle : 'تلفظ واژه';
        const playing = activeAudio ? (!activeAudio.paused && !activeAudio.ended) : (speechActive && !window.speechSynthesis.paused);
        const trigger = document.getElementById('fabBtn');
        trigger?.classList.toggle('music-playing', active && playing);
        const views = [
            { box: 'fabDesktopMediaBox', title: 'fabDesktopMediaTitle', sub: 'fabDesktopMediaSub', cover: 'fabDesktopMediaCover', play: 'fabDesktopPlay' },
            { box: 'fabMobileMediaBox', title: 'fabMobileMediaTitle', sub: 'fabMobileMediaSub', cover: 'fabMobileMediaCover', play: 'fabMobilePlay' }
        ];
        views.forEach(view => {
            const box = document.getElementById(view.box);
            if (!box) return;
            box.classList.toggle('visible', active);
            const title = document.getElementById(view.title);
            const sub = document.getElementById(view.sub);
            const cover = document.getElementById(view.cover);
            const play = document.getElementById(view.play);
            if (title) title.textContent = titleText;
            if (sub) sub.textContent = subText;
            if (cover) {
                const src = safeImageSrc(info.coverImage);
                cover.textContent = src ? '' : (stickyActive && stickyPlayerState.source === 'video' ? '🎬' : '🔊');
                cover.style.backgroundImage = src ? `url("${src.replace(/"/g, '')}")` : '';
                cover.style.backgroundColor = src ? 'transparent' : safeCoverColor(info.coverColor);
            }
            if (play) play.textContent = playing ? '❚❚' : '▶';
            const prev = document.getElementById(view.box === 'fabDesktopMediaBox' ? 'fabDesktopPrev' : 'fabMobilePrev');
            const next = document.getElementById(view.box === 'fabDesktopMediaBox' ? 'fabDesktopNext' : 'fabMobileNext');
            if (prev) prev.disabled = !stickyActive || stickyPlayerState.index <= 0;
            if (next) next.disabled = !stickyActive || stickyPlayerState.index >= stickyPlayerState.queue.length - 1;
        });
    }

    function toggleFABMedia() {
        const stickyAudio = document.getElementById('stickyAudioEl');
        const activeAudio = fabActiveAudio || (stickyPlayerState.active ? stickyAudio : null) || currentAudio;
        if (activeAudio) {
            if (activeAudio.paused || activeAudio.ended) {
                if (activeAudio.ended) {
                    try { activeAudio.currentTime = 0; } catch (e) { }
                }
                activeAudio.play().catch(() => { });
            } else {
                activeAudio.pause();
            }
        } else if (window.speechSynthesis && window.speechSynthesis.speaking) {
            if (window.speechSynthesis.paused) window.speechSynthesis.resume();
            else window.speechSynthesis.pause();
        }
        updateFABMediaUI();
    }

    function closeFABMedia() {
        const stickyAudio = document.getElementById('stickyAudioEl');
        const activeAudio = fabActiveAudio || (stickyPlayerState.active ? stickyAudio : null) || currentAudio;
        if (stickyPlayerState.active && activeAudio === stickyAudio) {
            closeStickyPlayer();
        } else if (activeAudio) {
            try { activeAudio.pause(); activeAudio.currentTime = 0; } catch (e) { }
            if (activeAudio === currentAudio) currentAudio = null;
        }
        fabActiveAudio = null;
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        updateFABMediaUI();
    }

    function setupFABDrag() {
        const fab = document.getElementById('fabBtn');
        const container = document.getElementById('fabContainer');
        if (!fab || !container) return;
        let dragging = false, moved = false;
        let startX = 0, startY = 0, offsetX = 0, offsetY = 0;
        if (fabPosition.x !== null && fabPosition.y !== null) {
            container.style.left = fabPosition.x + 'px'; container.style.top = fabPosition.y + 'px';
            container.style.right = 'auto'; container.style.bottom = 'auto';
        }
        const setPosition = (x, y) => {
            const maxX = window.innerWidth - 52 - 10, maxY = window.innerHeight - 52 - 10;
            x = Math.max(10, Math.min(maxX, x)); y = Math.max(10, Math.min(maxY, y));
            container.style.left = x + 'px'; container.style.top = y + 'px';
            container.style.right = 'auto'; container.style.bottom = 'auto';
        };
        const start = (x, y) => {
            const rect = container.getBoundingClientRect();
            startX = x; startY = y; offsetX = x - rect.left; offsetY = y - rect.top;
            dragging = true; moved = false; container.style.transition = 'opacity 0.4s ease';
        };
        const move = (x, y) => {
            if (!dragging) return;
            if (Math.abs(x - startX) > 4 || Math.abs(y - startY) > 4) moved = true;
            if (moved) setPosition(x - offsetX, y - offsetY);
        };
        const end = () => {
            if (!dragging) return;
            dragging = false;
            if (moved) {
                const rect = container.getBoundingClientRect();
                fabPosition = { x: rect.left, y: rect.top };
                try { localStorage.setItem(FAB_POS_KEY, JSON.stringify(fabPosition)); } catch (e) { }
            }
        };
        fab.addEventListener('mousedown', e => {
            if (e.button !== 0) return;
            start(e.clientX, e.clientY);
            const onMove = ev => move(ev.clientX, ev.clientY);
            const onUp = () => { document.removeEventListener('mousemove', onMove); end(); };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp, { once: true });
        });
        fab.addEventListener('touchstart', e => start(e.touches[0].clientX, e.touches[0].clientY), { passive: true });
        fab.addEventListener('touchmove', e => {
            if (!dragging) return;
            move(e.touches[0].clientX, e.touches[0].clientY);
            if (moved) e.preventDefault();
        }, { passive: false });
        fab.addEventListener('touchend', end, { passive: true });
        fab.addEventListener('click', e => {
            if (moved) { moved = false; e.preventDefault(); e.stopImmediatePropagation(); }
        }, true);
    }

    function setupFABMobileModalDrag() {
        const modal = document.getElementById('fabMobileModal');
        const header = modal?.querySelector('.mobile-header');
        if (!modal || !header) return;

        let dragging = false;
        let offsetX = 0;
        let offsetY = 0;

        header.addEventListener('pointerdown', e => {
            if (e.target.closest('button')) return;
            if (e.pointerType === 'mouse' && e.button !== 0) return;

            const rect = modal.getBoundingClientRect();
            modal.style.left = rect.left + 'px';
            modal.style.top = rect.top + 'px';
            modal.style.right = 'auto';
            modal.style.bottom = 'auto';
            modal.style.transform = 'none';

            offsetX = e.clientX - rect.left;
            offsetY = e.clientY - rect.top;
            dragging = true;
            header.classList.add('dragging');
            header.setPointerCapture(e.pointerId);
            e.preventDefault();
        });

        header.addEventListener('pointermove', e => {
            if (!dragging) return;
            const maxX = window.innerWidth - modal.offsetWidth - 8;
            const maxY = window.innerHeight - modal.offsetHeight - 8;
            const x = Math.max(8, Math.min(maxX, e.clientX - offsetX));
            const y = Math.max(8, Math.min(maxY, e.clientY - offsetY));
            modal.style.left = x + 'px';
            modal.style.top = y + 'px';
        });

        const stopDragging = () => {
            dragging = false;
            header.classList.remove('dragging');
        };
        header.addEventListener('pointerup', stopDragging);
        header.addEventListener('pointercancel', stopDragging);
    }

    function setupFAB() {
        const fabBtn = document.getElementById('fabBtn');
        if (!fabBtn) return;
        // Catch audio started by ANY native/custom player (especially story reader audio).
        // The play event does not bubble, so listen in capture phase on document.
        if (!document.documentElement.dataset.fabAudioTracking) {
            document.documentElement.dataset.fabAudioTracking = '1';
            document.addEventListener('play', e => {
                const audio = e.target;
                if (!(audio instanceof HTMLAudioElement)) return;
                const previous = fabActiveAudio;
                fabActiveAudio = audio;
                if (previous && previous !== audio && !previous.paused) {
                    try { previous.pause(); } catch (err) { }
                }
                updateFABMediaUI();
            }, true);
            document.addEventListener('pause', e => {
                if (e.target === fabActiveAudio) updateFABMediaUI();
            }, true);
            document.addEventListener('ended', e => {
                if (e.target === fabActiveAudio) updateFABMediaUI();
            }, true);
            document.addEventListener('emptied', e => {
                if (e.target === fabActiveAudio) {
                    fabActiveAudio = null;
                    updateFABMediaUI();
                }
            }, true);
        }
        setupFABDrag();
        setupFABMobileModalDrag();
        window.addEventListener('resize', () => {
            if (fabOpen) positionFABDesktopPanel();
        });
        fabBtn.addEventListener('click', toggleFABPanel);
        document.getElementById('fabClosePanelBtn')?.addEventListener('click', closeFABPanel);
        document.getElementById('fabEditMenuBtn')?.addEventListener('click', () => { fabEditMode = true; renderFABEditMode(); });
        document.getElementById('fabDoneEditBtn')?.addEventListener('click', () => {
            fabEditMode = false;
            document.getElementById('fabEditMode')?.classList.add('hidden');
            document.querySelector('.fab-menu-section')?.classList.remove('hidden');
            document.querySelector('.fab-desktop-actions')?.classList.remove('hidden');
            renderFABMenuItems();
        });
        const desktopSel = document.getElementById('fabLessonSelect');
        const mobileSel = document.getElementById('fabLessonSelectMobile');
        desktopSel?.addEventListener('change', e => { changeLessonFromFAB(e.target.value); if (mobileSel) mobileSel.value = e.target.value; });
        mobileSel?.addEventListener('change', e => { changeLessonFromFAB(e.target.value); if (desktopSel) desktopSel.value = e.target.value; });

        document.getElementById('fabMobileClose')?.addEventListener('click', closeFABPanel);
        document.getElementById('fabMobileEditBtn')?.addEventListener('click', () => {
            fabEditMode = true;
            document.getElementById('fabMobileModal')?.classList.add('edit-mode');
            document.getElementById('fabMobileEditBtn').style.display = 'none';
            document.getElementById('fabMobileDoneBtn').style.display = 'block';
            renderFABMobileGrid();
        });
        document.getElementById('fabMobileDoneBtn')?.addEventListener('click', () => {
            fabEditMode = false;
            document.getElementById('fabMobileModal')?.classList.remove('edit-mode');
            document.getElementById('fabMobileEditBtn').style.display = 'block';
            document.getElementById('fabMobileDoneBtn').style.display = 'none';
            renderFABMobileGrid();
        });
        const dropHide = document.getElementById('fabMobileDropHide');
        dropHide?.addEventListener('dragover', e => { e.preventDefault(); dropHide.classList.add('drag-over'); });
        dropHide?.addEventListener('dragleave', () => dropHide.classList.remove('drag-over'));
        dropHide?.addEventListener('drop', e => {
            e.preventDefault(); dropHide.classList.remove('drag-over');
            if (!fabDraggedKey) return;
            fabHiddenItems = [...new Set([...fabHiddenItems, fabDraggedKey])];
            fabDraggedKey = null; saveFABHiddenItems(); renderFABMobileGrid();
        });

        const bindMediaControls = (prefix) => {
            document.getElementById(prefix + 'Play')?.addEventListener('click', toggleFABMedia);
            document.getElementById(prefix + 'Prev')?.addEventListener('click', () => document.getElementById('stickyPrevBtn')?.click());
            document.getElementById(prefix + 'Next')?.addEventListener('click', () => document.getElementById('stickyNextBtn')?.click());
            document.getElementById(prefix + 'MediaClose')?.addEventListener('click', closeFABMedia);
        };
        bindMediaControls('fabDesktop');
        bindMediaControls('fabMobile');

        document.addEventListener('click', e => {
            const container = document.getElementById('fabContainer');
            const mobile = document.getElementById('fabMobileOverlay');
            if (fabOpen && container && !container.contains(e.target) && (!mobile || !mobile.contains(e.target))) closeFABPanel();
        });

        let idleTimer = null;
        const resetIdle = () => {
            const container = document.getElementById('fabContainer');
            if (!container) return;
            container.classList.remove('idle');
            clearTimeout(idleTimer);

            idleTimer = setTimeout(() => {
                if (fabOpen) return;

                // انتقال به نزدیک‌ترین گوشه در موبایل و دسکتاپ
                const rect = container.getBoundingClientRect();
                const margin = window.innerWidth <= 640 ? 10 : 16;

                const maxX = Math.max(margin, window.innerWidth - rect.width - margin);
                const maxY = Math.max(margin, window.innerHeight - rect.height - margin);

                const x = rect.left + rect.width / 2 < window.innerWidth / 2 ? margin : maxX;
                const y = rect.top + rect.height / 2 < window.innerHeight / 2 ? margin : maxY;

                container.style.left = x + 'px';
                container.style.top = y + 'px';
                container.style.right = 'auto';
                container.style.bottom = 'auto';

                fabPosition = { x, y };

                try {
                    localStorage.setItem(FAB_POS_KEY, JSON.stringify(fabPosition));
                } catch (e) { }

                container.classList.add('idle');
            }, 4000);
        };
        ['mousemove', 'mousedown', 'touchstart', 'scroll'].forEach(eventName => document.addEventListener(eventName, resetIdle, { passive: true }));
        resetIdle();
        renderFABMenuItems();
        updateFABMediaUI();
    }

    // ═══════════════════════════════════════════════════════════════════
    // ADMIN — Media modals
    // ═══════════════════════════════════════════════════════════════════
    function openMediaCollectionModal(type, id) {
        editingMediaCollection = { type, id: id || null };
        const modal = document.getElementById('modalMediaCollection');
        if (!modal) return;
        const titleEl = document.getElementById('mediaCollectionTitle');
        const titleInput = document.getElementById('mediaCollectionTitleInput');
        const descInput = document.getElementById('mediaCollectionDescInput');
        const coverInput = document.getElementById('mediaCollectionCoverInput');
        const colorInput = document.getElementById('mediaCollectionColorInput');
        if (id) {
            let item = null;
            if (type === 'video') item = getLessonVideos().find(v => v.isCollection && v.id === id);
            else item = getLessonAudioCollections().find(c => c.id === id);
            if (item) {
                if (titleEl) titleEl.textContent = '✏️ ویرایش مجموعه';
                if (titleInput) titleInput.value = item.title || '';
                if (descInput) descInput.value = item.description || '';
                if (coverInput) coverInput.value = item.coverImage || '';
                if (colorInput) colorInput.value = safeCoverColor(item.coverColor);
            }
        } else {
            if (titleEl) titleEl.textContent = type === 'video' ? '➕ مجموعه ویدیو جدید' : '➕ مجموعه آدیو جدید';
            if (titleInput) titleInput.value = '';
            if (descInput) descInput.value = '';
            if (coverInput) coverInput.value = '';
            if (colorInput) colorInput.value = type === 'video' ? '#6366f1' : '#a855f7';
        }
        modal.classList.add('active');
        document.body.classList.add('locked');
    }

    function saveMediaCollection() {
        const type = editingMediaCollection.type;
        const id = editingMediaCollection.id;
        const title = document.getElementById('mediaCollectionTitleInput').value.trim();
        if (!title) { toast('عنوان لازمه', 'error'); return; }
        const description = document.getElementById('mediaCollectionDescInput').value.trim();
        const coverImage = document.getElementById('mediaCollectionCoverInput').value.trim();
        const coverColor = safeCoverColor(document.getElementById('mediaCollectionColorInput').value);
        const lesson = getLesson();
        if (!lesson) return;
        if (type === 'video') {
            if (!Array.isArray(lesson.videos)) lesson.videos = [];
            if (id) {
                const item = lesson.videos.find(v => v.isCollection && v.id === id);
                if (item) { item.title = title; item.description = description; item.coverImage = coverImage; item.coverColor = coverColor; }
            } else {
                lesson.videos.push({ id: uid(), isCollection: true, title, description, coverImage, coverColor, episodes: [] });
            }
        } else {
            if (!Array.isArray(lesson.audioCollections)) lesson.audioCollections = [];
            if (id) {
                const item = lesson.audioCollections.find(c => c.id === id);
                if (item) { item.title = title; item.description = description; item.coverImage = coverImage; item.coverColor = coverColor; }
            } else {
                lesson.audioCollections.push({ id: uid(), title, description, coverImage, coverColor, episodes: [] });
            }
        }
        save();
        document.getElementById('modalMediaCollection').classList.remove('active');
        document.body.classList.remove('locked');
        renderAll();
        toast('✅ ذخیره شد', 'success');
    }

    function openMediaEpisodeModal(type, collectionId, episodeId) {
        editingMediaEpisode = { type, collectionId, id: episodeId || null };
        const modal = document.getElementById('modalMediaEpisode');
        if (!modal) return;
        let ep = null;
        if (episodeId) {
            if (type === 'video') {
                const col = getLessonVideos().find(v => v.isCollection && v.id === collectionId);
                if (col) ep = col.episodes.find(e => e.id === episodeId);
            } else {
                const col = getLessonAudioCollections().find(c => c.id === collectionId);
                if (col) ep = col.episodes.find(e => e.id === episodeId);
            }
        }
        const titleEl = document.getElementById('mediaEpisodeTitle');
        if (titleEl) titleEl.textContent = episodeId ? '✏️ ویرایش قسمت' : '➕ قسمت جدید';
        document.getElementById('mediaEpisodeTitleInput').value = ep ? ep.title : '';
        document.getElementById('mediaEpisodeDescInput').value = ep ? (ep.description || '') : '';
        document.getElementById('mediaEpisodeUrlInput').value = ep ? (ep.url || ep.audioUrl || '') : '';
        document.getElementById('mediaEpisodeCoverInput').value = ep ? (ep.poster || ep.coverImage || '') : '';
        document.getElementById('mediaEpisodeDurationInput').value = ep ? (ep.duration || '') : '';
        document.getElementById('mediaEpisodeArtistInput').value = ep ? (ep.artist || '') : '';
        const mark = ep ? (ep.fire ? 'fire' : ep.star ? 'star' : ep.heart ? 'heart' : 'none') : 'none';
        document.querySelectorAll('input[name="mediaEpisodeMark"]').forEach(r => { r.checked = r.value === mark; });
        document.querySelectorAll('input[name="mediaSourceType"]').forEach(r => { r.checked = r.value === 'url'; });
        document.getElementById('mediaUrlBox').classList.remove('hidden');
        document.getElementById('mediaUploadBox').classList.add('hidden');
        document.getElementById('mediaUploadStatus').textContent = '';

        modal.classList.add('active');
        document.body.classList.add('locked');
    }

    function saveMediaEpisode() {
        const { type, collectionId, id } = editingMediaEpisode;
        const title = document.getElementById('mediaEpisodeTitleInput').value.trim();
        if (!title) { toast('عنوان لازمه', 'error'); return; }
        const description = document.getElementById('mediaEpisodeDescInput').value.trim();
        const url = document.getElementById('mediaEpisodeUrlInput').value.trim();
        const cover = document.getElementById('mediaEpisodeCoverInput').value.trim();
        const duration = document.getElementById('mediaEpisodeDurationInput').value.trim();
        const artist = document.getElementById('mediaEpisodeArtistInput').value.trim();
        const markEl = document.querySelector('input[name="mediaEpisodeMark"]:checked');
        const mark = markEl ? markEl.value : 'none';

        let collection = null;
        if (type === 'video') collection = getLessonVideos().find(v => v.isCollection && v.id === collectionId);
        else collection = getLessonAudioCollections().find(c => c.id === collectionId);
        if (!collection) { toast('مجموعه پیدا نشد', 'error'); return; }
        if (!Array.isArray(collection.episodes)) collection.episodes = [];

        const data = {
            id: id || uid(),
            title, description, duration, artist,
            heart: mark === 'heart',
            star: mark === 'star',
            fire: mark === 'fire',
            dialogues: id ? (collection.episodes.find(e => e.id === id)?.dialogues || []) : []
        };
        if (type === 'video') {
            data.type = 'url';
            data.url = url;
            data.poster = cover;
        } else {
            data.audioUrl = url;
            data.coverImage = cover;
        }
        if (id) {
            const idx = collection.episodes.findIndex(e => e.id === id);
            if (idx !== -1) collection.episodes[idx] = { ...collection.episodes[idx], ...data };
        } else {
            collection.episodes.push(data);
        }
        save();
        document.getElementById('modalMediaEpisode').classList.remove('active');
        document.body.classList.remove('locked');
        renderAll();
        toast('✅ ذخیره شد', 'success');
    }

    function openDialogueModal(type, collectionId, episodeId) {
        editingMediaDialogue = { type, collectionId, episodeId };
        const modal = document.getElementById('modalDialogue');
        if (!modal) return;
        renderDialogueListBox();
        document.getElementById('dialogueTimeInput').value = '';
        document.getElementById('dialogueSpeakerInput').value = '';
        document.getElementById('dialogueDeInput').value = '';
        document.getElementById('dialogueFaInput').value = '';
        modal.classList.add('active');
        document.body.classList.add('locked');
    }

    function renderDialogueListBox() {
        const box = document.getElementById('dialogueListBox');
        if (!box) return;
        const { type, collectionId, episodeId } = editingMediaDialogue;
        let ep = null;
        if (type === 'video') {
            const col = getLessonVideos().find(v => v.isCollection && v.id === collectionId);
            if (col) ep = col.episodes.find(e => e.id === episodeId);
        } else {
            const col = getLessonAudioCollections().find(c => c.id === collectionId);
            if (col) ep = col.episodes.find(e => e.id === episodeId);
        }
        const dialogues = (ep && ep.dialogues) ? ep.dialogues : [];
        if (!dialogues.length) {
            box.innerHTML = `<div class="empty" style="font-size:12px;">هنوز دیالوگی نداری</div>`;
            return;
        }
        box.innerHTML = dialogues.map((d, idx) => `
      <div class="dialogue-edit-row">
        <span class="dialogue-edit-time">${fmtTimestamp(d.time)}</span>
        <span class="dialogue-edit-de">${esc(d.de)}</span>
        <span class="dialogue-edit-fa">${esc(d.fa)}</span>
        <button class="btn btn-sm btn-danger" data-del-dialogue="${idx}">🗑</button>
      </div>
    `).join('');
        box.querySelectorAll('[data-del-dialogue]').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.delDialogue, 10);
                ep.dialogues.splice(idx, 1);
                save();
                renderDialogueListBox();
            });
        });
    }

    function addDialogueLine() {
        const { type, collectionId, episodeId } = editingMediaDialogue;
        const timeStr = document.getElementById('dialogueTimeInput').value.trim();
        const speaker = document.getElementById('dialogueSpeakerInput').value.trim();
        const de = document.getElementById('dialogueDeInput').value.trim();
        const fa = document.getElementById('dialogueFaInput').value.trim();
        if (!de) { toast('متن آلمانی لازمه', 'error'); return; }
        let ep = null;
        if (type === 'video') {
            const col = getLessonVideos().find(v => v.isCollection && v.id === collectionId);
            if (col) ep = col.episodes.find(e => e.id === episodeId);
        } else {
            const col = getLessonAudioCollections().find(c => c.id === collectionId);
            if (col) ep = col.episodes.find(e => e.id === episodeId);
        }
        if (!ep) return;
        if (!Array.isArray(ep.dialogues)) ep.dialogues = [];
        ep.dialogues.push({
            id: uid(), time: timestampToSeconds(timeStr), speaker, de, fa,
            heart: false, star: false, fire: false
        });
        save();
        renderDialogueListBox();
        document.getElementById('dialogueTimeInput').value = '';
        document.getElementById('dialogueSpeakerInput').value = '';
        document.getElementById('dialogueDeInput').value = '';
        document.getElementById('dialogueFaInput').value = '';
        toast('✅ دیالوگ اضافه شد', 'success');
    }

    function openPlaylistModal(id) {
        editingPlaylistId = id || null;
        const modal = document.getElementById('modalPlaylist');
        if (!modal) return;
        const titleEl = document.getElementById('playlistModalTitle');
        if (id) {
            const p = getPlaylist(id);
            if (p) {
                if (titleEl) titleEl.textContent = '✏️ ویرایش پلی‌لیست';
                document.getElementById('playlistNameInput').value = p.name;
                document.getElementById('playlistMediaTypeInput').value = p.mediaType || 'mixed';
                document.getElementById('playlistCoverInput').value = p.coverImage || '';
                document.getElementById('playlistColorInput').value = safeCoverColor(p.coverColor);
            }
        } else {
            if (titleEl) titleEl.textContent = '➕ پلی‌لیست جدید';
            document.getElementById('playlistNameInput').value = '';
            document.getElementById('playlistMediaTypeInput').value = 'mixed';
            document.getElementById('playlistCoverInput').value = '';
            document.getElementById('playlistColorInput').value = '#a855f7';
        }
        modal.classList.add('active');
        document.body.classList.add('locked');
    }

    function savePlaylist() {
        const name = document.getElementById('playlistNameInput').value.trim();
        if (!name) { toast('نام لازمه', 'error'); return; }
        const mediaType = document.getElementById('playlistMediaTypeInput').value;
        const coverImage = document.getElementById('playlistCoverInput').value.trim();
        const coverColor = safeCoverColor(document.getElementById('playlistColorInput').value);
        if (!Array.isArray(state.playlists)) state.playlists = [];
        if (editingPlaylistId) {
            const p = getPlaylist(editingPlaylistId);
            if (p) { p.name = name; p.mediaType = mediaType; p.coverImage = coverImage; p.coverColor = coverColor; }
        } else {
            state.playlists.push({ id: uid(), name, mediaType, coverImage, coverColor, items: [] });
        }
        save();
        document.getElementById('modalPlaylist').classList.remove('active');
        document.body.classList.remove('locked');
        renderPlaylistsHome();
        toast('✅ ذخیره شد', 'success');
    }

    function openWordMediaModal(wordId, mediaType) {
        const word = getWords().find(w => w.id === wordId);
        if (!word) return;
        const list = mediaType === 'video' ? (word.videos || []) : (word.audios || []);
        let html = `<div style="padding:10px;">`;
        html += `<h3>${mediaType === 'video' ? '🎬 ویدیوهای' : '🎙 آدیوهای'} «${esc(word.de)}»</h3>`;
        if (list.length) {
            html += list.map((it, idx) => `<div style="padding:8px;border-bottom:1px solid var(--border);">
        <div>${esc(it.title || 'بدون عنوان')}</div>
        <div style="font-size:11px;color:var(--muted);direction:ltr;">${esc(it.url || '')}</div>
        <button class="btn btn-sm btn-danger" data-del-word-media="${idx}">🗑</button>
      </div>`).join('');
        } else {
            html += `<div class="empty">هنوز چیزی اضافه نکردی</div>`;
        }
        html += `<div style="margin-top:12px;">
      <input id="wmmTitle" placeholder="عنوان" style="width:100%;margin-bottom:6px;">
      <input id="wmmUrl" placeholder="https://..." dir="ltr" style="width:100%;margin-bottom:6px;">
      <button class="btn btn-primary btn-sm" id="wmmAddBtn">➕ افزودن</button>
      <button class="btn btn-sm" id="wmmCloseBtn">بستن</button>
    </div>`;
        html += `</div>`;
        const existing = document.getElementById('wordMediaTempModal');
        if (existing) existing.remove();
        const modal = document.createElement('div');
        modal.id = 'wordMediaTempModal';
        modal.className = 'modal-overlay active';
        modal.innerHTML = `<div class="modal-box">${html}</div>`;
        document.body.appendChild(modal);
        document.body.classList.add('locked');

        document.getElementById('wmmAddBtn').addEventListener('click', () => {
            const title = document.getElementById('wmmTitle').value.trim();
            const url = document.getElementById('wmmUrl').value.trim();
            if (!url) { toast('آدرس لازمه', 'error'); return; }
            if (mediaType === 'video') {
                if (!Array.isArray(word.videos)) word.videos = [];
                word.videos.push({ id: uid(), title: title || 'ویدیو', url, type: 'url', heart: false, star: false, fire: false });
            } else {
                if (!Array.isArray(word.audios)) word.audios = [];
                word.audios.push({ id: uid(), title: title || 'آدیو', audioUrl: url, heart: false, star: false, fire: false });
            }
            save();
            modal.remove();
            document.body.classList.remove('locked');
            toast('✅ اضافه شد', 'success');
        });
        document.getElementById('wmmCloseBtn').addEventListener('click', () => {
            modal.remove();
            document.body.classList.remove('locked');
        });
        modal.querySelectorAll('[data-del-word-media]').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.delWordMedia, 10);
                if (mediaType === 'video') word.videos.splice(idx, 1);
                else word.audios.splice(idx, 1);
                save();
                modal.remove();
                document.body.classList.remove('locked');
                openWordMediaModal(wordId, mediaType);
            });
        });
    }

    function renderAdminPanel() {
        const videosList = document.getElementById('adminVideoCollectionsList');
        const audiosList = document.getElementById('adminAudioCollectionsList');
        const playlistsList = document.getElementById('adminPlaylistsList');
        const lesson = getLesson();
        if (!lesson) return;

        if (videosList) {
            const cols = (lesson.videos || []).filter(v => v.isCollection);
            videosList.innerHTML = cols.length ? cols.map(c => `
        <div class="admin-item-row">
          <div class="admin-item-info">
            <strong>${esc(c.title)}</strong>
            <small>📹 ${c.episodes.length} قسمت</small>
          </div>
          <div class="admin-item-actions">
            <button class="btn btn-sm" data-admin-edit-collection="video" data-collection-id="${esc(c.id)}">✏️</button>
            <button class="btn btn-sm" data-admin-add-episode="video" data-collection-id="${esc(c.id)}">➕</button>
            <button class="btn btn-sm btn-danger" data-admin-del-collection="video" data-collection-id="${esc(c.id)}">🗑</button>
          </div>
        </div>
        ${c.episodes.map(ep => `
          <div class="admin-item-row admin-sub-row">
            <div class="admin-item-info"><small>└ ${esc(ep.title)}</small></div>
            <div class="admin-item-actions">
              <button class="btn btn-sm" data-admin-edit-episode="video" data-collection-id="${esc(c.id)}" data-episode-id="${esc(ep.id)}">✏️</button>
              <button class="btn btn-sm" data-admin-dialogue="video" data-collection-id="${esc(c.id)}" data-episode-id="${esc(ep.id)}">📝</button>
              <button class="btn btn-sm btn-danger" data-admin-del-episode="video" data-collection-id="${esc(c.id)}" data-episode-id="${esc(ep.id)}">🗑</button>
            </div>
          </div>
        `).join('')}
      `).join('') : '<div class="empty">هیچ مجموعه‌ای نیست</div>';
        }

        if (audiosList) {
            const cols = (lesson.audioCollections || []);
            audiosList.innerHTML = cols.length ? cols.map(c => `
        <div class="admin-item-row">
          <div class="admin-item-info">
            <strong>${esc(c.title)}</strong>
            <small>🎙 ${c.episodes.length} آدیو</small>
          </div>
          <div class="admin-item-actions">
            <button class="btn btn-sm" data-admin-edit-collection="audio" data-collection-id="${esc(c.id)}">✏️</button>
            <button class="btn btn-sm" data-admin-add-episode="audio" data-collection-id="${esc(c.id)}">➕</button>
            <button class="btn btn-sm btn-danger" data-admin-del-collection="audio" data-collection-id="${esc(c.id)}">🗑</button>
          </div>
        </div>
        ${c.episodes.map(ep => `
          <div class="admin-item-row admin-sub-row">
            <div class="admin-item-info"><small>└ ${esc(ep.title)}</small></div>
            <div class="admin-item-actions">
              <button class="btn btn-sm" data-admin-edit-episode="audio" data-collection-id="${esc(c.id)}" data-episode-id="${esc(ep.id)}">✏️</button>
              <button class="btn btn-sm" data-admin-dialogue="audio" data-collection-id="${esc(c.id)}" data-episode-id="${esc(ep.id)}">📝</button>
              <button class="btn btn-sm btn-danger" data-admin-del-episode="audio" data-collection-id="${esc(c.id)}" data-episode-id="${esc(ep.id)}">🗑</button>
            </div>
          </div>
        `).join('')}
      `).join('') : '<div class="empty">هیچ آدیویی نیست</div>';
        }

        if (playlistsList) {
            const playlists = getPlaylists();
            playlistsList.innerHTML = playlists.length ? playlists.map(p => `
        <div class="admin-item-row">
          <div class="admin-item-info">
            <strong>${esc(p.name)}</strong>
            <small>🎵 ${p.items.length} آیتم • ${p.mediaType}</small>
          </div>
          <div class="admin-item-actions">
            <button class="btn btn-sm" data-admin-edit-playlist="${esc(p.id)}">✏️</button>
            <button class="btn btn-sm btn-danger" data-admin-del-playlist="${esc(p.id)}">🗑</button>
          </div>
        </div>
      `).join('') : '<div class="empty">هیچ پلی‌لیستی نیست</div>';
        }

        document.querySelectorAll('[data-admin-edit-collection]').forEach(btn => {
            btn.addEventListener('click', () => openMediaCollectionModal(btn.dataset.adminEditCollection, btn.dataset.collectionId));
        });
        document.querySelectorAll('[data-admin-add-episode]').forEach(btn => {
            btn.addEventListener('click', () => openMediaEpisodeModal(btn.dataset.adminAddEpisode, btn.dataset.collectionId, null));
        });
        document.querySelectorAll('[data-admin-del-collection]').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!(await appConfirm('حذف این مجموعه؟'))) return;
                const type = btn.dataset.adminDelCollection;
                const id = btn.dataset.collectionId;
                const l = getLesson();
                if (type === 'video') l.videos = (l.videos || []).filter(v => v.id !== id);
                else l.audioCollections = (l.audioCollections || []).filter(c => c.id !== id);
                save(); renderAdminPanel(); renderAll();
                toast('حذف شد', 'success');
            });
        });
        document.querySelectorAll('[data-admin-edit-episode]').forEach(btn => {
            btn.addEventListener('click', () => openMediaEpisodeModal(btn.dataset.adminEditEpisode, btn.dataset.collectionId, btn.dataset.episodeId));
        });
        document.querySelectorAll('[data-admin-del-episode]').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!(await appConfirm('حذف این قسمت؟'))) return;
                const type = btn.dataset.adminDelEpisode;
                const cid = btn.dataset.collectionId;
                const eid = btn.dataset.episodeId;
                const l = getLesson();
                if (type === 'video') {
                    const col = (l.videos || []).find(v => v.id === cid);
                    if (col) col.episodes = col.episodes.filter(e => e.id !== eid);
                } else {
                    const col = (l.audioCollections || []).find(c => c.id === cid);
                    if (col) col.episodes = col.episodes.filter(e => e.id !== eid);
                }
                save(); renderAdminPanel(); renderAll();
                toast('حذف شد', 'success');
            });
        });
        document.querySelectorAll('[data-admin-dialogue]').forEach(btn => {
            btn.addEventListener('click', () => openDialogueModal(btn.dataset.adminDialogue, btn.dataset.collectionId, btn.dataset.episodeId));
        });
        document.querySelectorAll('[data-admin-edit-playlist]').forEach(btn => {
            btn.addEventListener('click', () => openPlaylistModal(btn.dataset.adminEditPlaylist));
        });
        document.querySelectorAll('[data-admin-del-playlist]').forEach(btn => {
            btn.addEventListener('click', async () => {
                if (!(await appConfirm('حذف این پلی‌لیست؟'))) return;
                state.playlists = state.playlists.filter(p => p.id !== btn.dataset.adminDelPlaylist);
                save(); renderAdminPanel();
                toast('حذف شد', 'success');
            });
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // PLACEHOLDER — بخش بعدی
    // ═══════════════════════════════════════════════════════════════════
    // ادامه در JS-6 (import/export, bindEvents, init)

    // file 5----------------------------------------------------------------------------------------------------------------------------------------------------


    // ═══════════════════════════════════════════════════════════════════
    // FAVORITES TAB — ❤️⭐🔥
    // ═══════════════════════════════════════════════════════════════════
    function renderFavoritesTab() {
        const allWords = getWords();
        const heartCount = allWords.filter(w => w.heart).length;
        const starCount = allWords.filter(w => w.star).length;
        const fireCount = allWords.filter(w => w.fire).length;
        const elHeart = document.getElementById('favHeartCount');
        const elStar = document.getElementById('favStarCount');
        const elFire = document.getElementById('favFireCount');
        if (elHeart) elHeart.textContent = heartCount;
        if (elStar) elStar.textContent = starCount;
        if (elFire) elFire.textContent = fireCount;

        document.querySelectorAll('[data-fav-level]').forEach(b => {
            b.classList.toggle('active', b.dataset.favLevel === currentFavLevel);
        });
        document.querySelectorAll('[data-fav-type]').forEach(b => {
            b.classList.toggle('active', b.dataset.favType === currentFavType);
        });

        const lessonFilter = document.getElementById('favLessonFilter');
        if (lessonFilter && getBook()) {
            const book = getBook();
            const curVal = lessonFilter.value;
            lessonFilter.innerHTML = `<option value="all">همه درس‌ها</option>` +
                book.lessons.map(l => `<option value="${l.id}">${esc(l.title)}</option>`).join('');
            if (curVal) lessonFilter.value = curVal;
        }

        const search = (document.getElementById('favSearch')?.value || '').toLowerCase().trim();
        const lessonFilterVal = lessonFilter?.value || 'all';

        const container = document.getElementById('favoritesContainer');
        if (!container) return;

        const items = [];
        const book = getBook();
        const targetLessons = (!book) ? [] :
            (lessonFilterVal === 'all' ? book.lessons : book.lessons.filter(l => l.id === lessonFilterVal));

        if (currentFavType === 'all' || currentFavType === 'words') {
            targetLessons.forEach(l => {
                (l.words || []).forEach(w => {
                    if (!w[currentFavLevel]) return;
                    if (search && !wordMatchesSearch(w, search)) return;
                    items.push({ type: 'word', data: w, lesson: l });
                });
            });
        }
        if (currentFavType === 'all' || currentFavType === 'sentences') {
            targetLessons.forEach(l => {
                (l.stories || []).forEach(s => {
                    (s.sentences || []).forEach(sent => {
                        if (!sent[currentFavLevel]) return;
                        if (search && !(sent.de || '').toLowerCase().includes(search) && !(sent.fa || '').toLowerCase().includes(search)) return;
                        items.push({ type: 'sentence', data: sent, lesson: l, source: 'داستان: ' + s.title });
                    });
                });
                (l.dialogues || []).forEach(d => {
                    (d.lines || []).forEach(sent => {
                        if (!sent[currentFavLevel]) return;
                        if (search && !(sent.de || '').toLowerCase().includes(search) && !(sent.fa || '').toLowerCase().includes(search)) return;
                        items.push({ type: 'sentence', data: sent, lesson: l, source: 'دیالوگ: ' + d.title });
                    });
                });
                (l.chats || []).forEach(c => {
                    (c.lines || []).forEach(sent => {
                        if (!sent[currentFavLevel]) return;
                        if (search && !(sent.de || '').toLowerCase().includes(search) && !(sent.fa || '').toLowerCase().includes(search)) return;
                        items.push({ type: 'sentence', data: sent, lesson: l, source: 'چت: ' + c.title });
                    });
                });
                (l.grammar || []).forEach(g => {
                    (g.examples || []).forEach(sent => {
                        if (!sent[currentFavLevel]) return;
                        if (search && !(sent.de || '').toLowerCase().includes(search) && !(sent.fa || '').toLowerCase().includes(search)) return;
                        items.push({ type: 'sentence', data: sent, lesson: l, source: 'گرامر: ' + g.title });
                    });
                });
            });
        }
        if (currentFavType === 'all' || currentFavType === 'videos') {
            targetLessons.forEach(l => {
                (l.videos || []).forEach(v => {
                    if (v.isCollection) {
                        (v.episodes || []).forEach(ep => {
                            if (!ep[currentFavLevel]) return;
                            if (search && !(ep.title || '').toLowerCase().includes(search)) return;
                            items.push({ type: 'video', data: ep, lesson: l, collectionId: v.id, collectionTitle: v.title });
                        });
                    } else {
                        if (!v[currentFavLevel]) return;
                        if (search && !(v.title || '').toLowerCase().includes(search)) return;
                        items.push({ type: 'video', data: v, lesson: l, collectionId: null });
                    }
                });
            });
        }
        if (currentFavType === 'all' || currentFavType === 'audios') {
            targetLessons.forEach(l => {
                (l.audioCollections || []).forEach(col => {
                    (col.episodes || []).forEach(ep => {
                        if (!ep[currentFavLevel]) return;
                        if (search && !(ep.title || '').toLowerCase().includes(search)) return;
                        items.push({ type: 'audio', data: ep, lesson: l, collectionId: col.id, collectionTitle: col.title });
                    });
                });
            });
        }

        if (!items.length) {
            container.innerHTML = `<div class="empty">
        ${currentFavLevel === 'heart' ? '❤️' : currentFavLevel === 'star' ? '⭐' : '🔥'}
        هنوز چیزی در این دسته نیست
      </div>`;
            return;
        }

        container.innerHTML = `
    <div class="fav-count-badge">${items.length} آیتم</div>
    <div class="fav-items-grid">
      ${items.map((item, idx) => renderFavItem(item, idx)).join('')}
    </div>`;

        container.querySelectorAll('[data-fav-remove]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const type = btn.dataset.favTypeItem;
                const idx = parseInt(btn.dataset.favRemove, 10);
                const item = items[idx];
                if (!item) return;
                if (type === 'word') toggleHeart(item.data.id);
                else {
                    item.data[currentFavLevel] = false;
                    save();
                    renderFavoritesTab();
                }
            });
        });
        container.querySelectorAll('[data-fav-open]').forEach(el => {
            el.addEventListener('click', e => {
                if (e.target.closest('button') || e.target.closest('.clickable-word')) return;
                const idx = parseInt(el.dataset.favOpen, 10);
                const item = items[idx];
                if (!item) return;
                if (item.type === 'word') {
                    if (state.activeLessonId !== item.lesson.id) {
                        state.activeLessonId = item.lesson.id;
                        save();
                    }
                    openWordView(item.data.id);
                } else if (item.type === 'sentence') {
                    openGrammarExplainModal(item.data.de || '', item.data.fa || '', item.data, item.lesson && item.lesson.id);
                } else if (item.type === 'video') {
                    if (state.activeLessonId !== item.lesson.id) { state.activeLessonId = item.lesson.id; save(); }
                    switchTab('videos');
                    playVideoEpisode(item.data.id, item.collectionId);
                } else if (item.type === 'audio') {
                    if (state.activeLessonId !== item.lesson.id) { state.activeLessonId = item.lesson.id; save(); }
                    switchTab('audios');
                    playAudioEpisode(item.data.id, item.collectionId);
                }
            });
        });
        wireClickableWords(container);
    }

    function renderFavItem(item, idx) {
        if (item.type === 'word') {
            const w = item.data;
            return `<div class="fav-item fav-word" data-fav-open="${idx}">
        <div class="fav-item-type">📝</div>
        <div class="fav-item-content">
          <div class="fav-item-title">${highlightClickableWords(getFullGermanWord(w))}</div>
          <div class="fav-item-sub">${esc(w.fa)}</div>
          <div class="fav-item-meta">📚 ${esc(item.lesson.title)}</div>
        </div>
        <button class="fav-item-remove" data-fav-remove="${idx}" data-fav-type-item="word" title="حذف">✕</button>
      </div>`;
        }
        if (item.type === 'sentence') {
            const s = item.data;
            return `<div class="fav-item fav-sentence" data-fav-open="${idx}">
        <div class="fav-item-type">💬</div>
        <div class="fav-item-content">
          <div class="fav-item-title sentence-de">${highlightClickableWords(s.de || '')}</div>
          ${s.fa ? `<div class="fav-item-sub">${esc(s.fa)}</div>` : ''}
          <div class="fav-item-meta">${esc(item.source)} • 📚 ${esc(item.lesson.title)}</div>
        </div>
        <button class="fav-item-remove" data-fav-remove="${idx}" data-fav-type-item="sentence" title="حذف">✕</button>
      </div>`;
        }
        if (item.type === 'video') {
            const v = item.data;
            return `<div class="fav-item fav-video" data-fav-open="${idx}">
        <div class="fav-item-type">🎬</div>
        <div class="fav-item-content">
          <div class="fav-item-title">${esc(v.title || '')}</div>
          <div class="fav-item-meta">${item.collectionTitle ? esc(item.collectionTitle) + ' • ' : ''}📚 ${esc(item.lesson.title)}</div>
        </div>
        <button class="fav-item-remove" data-fav-remove="${idx}" data-fav-type-item="video" title="حذف">✕</button>
      </div>`;
        }
        if (item.type === 'audio') {
            const a = item.data;
            return `<div class="fav-item fav-audio" data-fav-open="${idx}">
        <div class="fav-item-type">🎙</div>
        <div class="fav-item-content">
          <div class="fav-item-title">${esc(a.title || '')}</div>
          <div class="fav-item-meta">${esc(item.collectionTitle)} • 📚 ${esc(item.lesson.title)}</div>
        </div>
        <button class="fav-item-remove" data-fav-remove="${idx}" data-fav-type-item="audio" title="حذف">✕</button>
      </div>`;
        }
        return '';
    }

    // ═══════════════════════════════════════════════════════════════════
    // EXPORT
    // ═══════════════════════════════════════════════════════════════════
    function exportData(data, filename) {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename; a.click();
        URL.revokeObjectURL(url);
    }
    function exportBook() {
        const b = getBook(); if (!b) return;
        exportData(b, `${b.name}-${b.level}.json`);
        toast('دانلود شد', 'success');
    }
    function exportLesson() {
        const l = getLesson(), b = getBook();
        if (!l) return;
        exportData(l, `${b ? b.name : 'book'}-${l.title}.json`);
        toast('درس دانلود شد', 'success');
    }
    function exportBad() {
        const words = getWords().filter(w => normalizeStatus(w) === 'bad');
        if (!words.length) { toast('کلمه‌ای نداری!', 'warning'); return; }
        exportData(words, `bad-words-${Date.now()}.json`);
        toast('دانلود شد', 'success');
    }
    function exportHeart() {
        const words = getWords().filter(w => w.heart);
        if (!words.length) { toast('موردعلاقه‌ای نداری!', 'warning'); return; }
        exportData(words, `heart-words-${Date.now()}.json`);
        toast(`❤️ ${words.length} دانلود شد`, 'success');
    }
    function exportStar() {
        const words = getWords().filter(w => w.star);
        if (!words.length) { toast('مهمی نداری!', 'warning'); return; }
        exportData(words, `star-words-${Date.now()}.json`);
        toast(`⭐ ${words.length} دانلود شد`, 'success');
    }
    function exportFire() {
        const words = getWords().filter(w => w.fire);
        if (!words.length) { toast('خیلی مهمی نداری!', 'warning'); return; }
        exportData(words, `fire-words-${Date.now()}.json`);
        toast(`🔥 ${words.length} دانلود شد`, 'success');
    }

    // ═══════════════════════════════════════════════════════════════════
    // IMPORT
    // ═══════════════════════════════════════════════════════════════════
    function processLibraryImportData(data, fileName) {
        let rawBooks = [];
        if (data.books && Array.isArray(data.books)) rawBooks = data.books;
        else if (data.lessons && Array.isArray(data.lessons)) rawBooks = [data];
        else if (Array.isArray(data) && data.length > 0 && data[0].lessons) rawBooks = data;
        else { toast('❌ فرمت کتاب شناسایی نشد', 'error'); return; }
        const newBooks = rawBooks.map(b => normalizeBook(b)).filter(Boolean);
        if (!newBooks.length) { toast('❌ کتاب معتبری نبود', 'error'); return; }
        newBooks.forEach(nb => ensureSampleLesson(nb));
        newBooks.forEach(nb => state.books.push(nb));
        state.activeBookId = newBooks[0].id;
        state.activeLessonId = newBooks[0].lessons[0]?.id;
        save();
        renderBookLibrary();
        closeLibraryImportModal();
        toast(`✅ ${newBooks.length} کتاب اضافه شد`, 'success');
    }

    function openLibraryImportModal() {
        document.getElementById('modalLibraryImport').classList.add('active');
        document.body.classList.add('locked');
        document.getElementById('libImportUrlBox').classList.add('hidden');
        document.getElementById('libImportPasteBox').classList.add('hidden');
        document.getElementById('libImportUrlStatus').innerHTML = '';
        document.getElementById('libImportPasteStatus').innerHTML = '';
        document.getElementById('libImportUrlInput').value = '';
        document.getElementById('libImportPasteInput').value = '';
    }
    function closeLibraryImportModal() {
        document.getElementById('modalLibraryImport')?.classList.remove('active');
        document.body.classList.remove('locked');
    }

    function importFullBook(file) {
        const status = document.getElementById('fullBookStatus');
        if (status) status.innerHTML = `<div style="color:var(--info);font-size:13px;">⏳...</div>`;
        const reader = new FileReader();
        reader.onload = e => {
            try {
                const data = JSON.parse(e.target.result);
                let rawBooks = [];
                if (data.books && Array.isArray(data.books)) rawBooks = data.books;
                else if (data.lessons && Array.isArray(data.lessons)) rawBooks = [data];
                else if (Array.isArray(data) && data.length > 0 && data[0].lessons) rawBooks = data;
                else { if (status) status.innerHTML = `<div style="color:var(--danger);">❌ فرمت شناسایی نشد</div>`; return; }
                const newBooks = rawBooks.map(b => normalizeBook(b)).filter(Boolean);
                if (!newBooks.length) { if (status) status.innerHTML = `<div style="color:var(--danger);">❌ کتاب معتبری نبود</div>`; return; }
                newBooks.forEach(nb => ensureSampleLesson(nb));
                newBooks.forEach(nb => state.books.push(nb));
                state.activeBookId = newBooks[0].id;
                state.activeLessonId = newBooks[0].lessons[0]?.id;
                save(); renderAll(); populateLessonTargets();
                if (status) status.innerHTML = `<div style="color:var(--accent);">✅ ${newBooks.length} کتاب اضافه شد</div>`;
                toast('کتاب اضافه شد', 'success');
            } catch (err) {
                if (status) status.innerHTML = `<div style="color:var(--danger);">❌ ${esc(err.message)}</div>`;
            }
        };
        reader.readAsText(file);
    }

    async function replaceFullBook(file) {
        if (!(await appConfirm('⚠️ همه کتاب‌ها پاک می‌شن. مطمئنی؟'))) return;
        const status = document.getElementById('fullBookStatus');
        if (status) status.innerHTML = `<div style="color:var(--info);">⏳...</div>`;
        const reader = new FileReader();
        reader.onload = e => {
            try {
                const data = JSON.parse(e.target.result);
                let rawBooks = [];
                if (data.books && Array.isArray(data.books)) rawBooks = data.books;
                else if (data.lessons && Array.isArray(data.lessons)) rawBooks = [data];
                else if (Array.isArray(data) && data.length > 0 && data[0].lessons) rawBooks = data;
                else { if (status) status.innerHTML = `<div style="color:var(--danger);">❌ فرمت شناسایی نشد</div>`; return; }
                const newBooks = rawBooks.map(b => normalizeBook(b)).filter(Boolean);
                if (!newBooks.length) { if (status) status.innerHTML = `<div style="color:var(--danger);">❌ کتاب معتبری نبود</div>`; return; }
                newBooks.forEach(nb => ensureSampleLesson(nb));
                state.books = newBooks;
                state.activeBookId = newBooks[0].id;
                state.activeLessonId = newBooks[0].lessons[0]?.id;
                save(); renderAll(); populateLessonTargets();
                if (status) status.innerHTML = `<div style="color:var(--accent);">✅ ${newBooks.length} کتاب جایگزین شد</div>`;
                toast('جایگزین شد', 'success');
            } catch (err) {
                if (status) status.innerHTML = `<div style="color:var(--danger);">❌ ${esc(err.message)}</div>`;
            }
        };
        reader.readAsText(file);
    }

    function importJsonWords() {
        const raw = document.getElementById('jsonInput').value.trim();
        if (!raw) { toast('JSON خالیه', 'error'); return; }
        let data;
        try { data = JSON.parse(raw); }
        catch (e) { toast('JSON نامعتبر: ' + e.message, 'error'); return; }
        if (!Array.isArray(data) && (data.title || data.lesson || data.words || data.stories || data.grammar || data.chats || data.verbs || data.videos || data.audioCollections) && !data.name && !data.lessons) {
            addFullLessonFromJson(data, document.getElementById('jsonInput'), document.getElementById('jsonPreview'));
            return;
        }
        let arr = null;
        if (Array.isArray(data)) arr = data;
        else if (data.words && Array.isArray(data.words)) arr = data.words;
        if (!arr) { toast('فرمت نامعتبر', 'warning'); return; }
        const targetId = document.getElementById('jsonTargetLesson').value;
        const target = getLessonById(targetId);
        if (!target) { toast('درس مقصد رو انتخاب کن', 'error'); return; }
        if (!Array.isArray(target.words)) target.words = [];
        let added = 0, dup = 0, skip = 0;
        arr.forEach(item => {
            const w = normalizeWord(item);
            if (!w) { skip++; return; }
            if (target.words.some(x => x.de.toLowerCase() === w.de.toLowerCase())) { dup++; return; }
            target.words.push(w); added++;
        });
        save(); renderAll(); populateLessonTargets();
        document.getElementById('jsonInput').value = '';
        document.getElementById('jsonPreview').innerHTML = '';
        toast(`✅ ${added} اضافه${dup ? `، ${dup} تکراری` : ''}${skip ? `، ${skip} نامعتبر` : ''}`, 'success');
    }

    function addFullLessonFromJson(data, textareaEl, statusEl) {
        const book = getBook();
        if (!book) { toast('اول یک کتاب انتخاب کن', 'error'); return; }
        const title = (data.title || data.lesson || data.lessonTitle || data.name || '').toString().trim();
        const words = (data.words || []).map(normalizeWord).filter(Boolean);
        const stories = (data.stories || []).map(normalizeStory).filter(Boolean);
        const grammar = (data.grammar || []).map(normalizeGrammar).filter(Boolean);
        const letters = (data.letters || []).map(normalizeLetter).filter(Boolean);
        const dialogues = (data.dialogues || []).map(normalizeDialogue).filter(Boolean);
        const chats = (data.chats || []).map(normalizeChat).filter(Boolean);
        const verbs = Array.isArray(data.verbs) ? data.verbs : [];
        const videos = (data.videos || []).map(normalizeVideo).filter(Boolean);
        const audioCollections = (data.audioCollections || []).map(normalizeAudioCollection).filter(Boolean);
        const exercises = Array.isArray(data.exercises) ? data.exercises : [];
        const quiz = data.quiz || null;
        const genderTest = data.genderTest || null;
        const conjugationTest = data.conjugationTest || null;

        if (!words.length && !stories.length && !grammar.length && !letters.length && !dialogues.length && !chats.length && !verbs.length && !videos.length && !audioCollections.length) {
            toast('محتوایی برای اضافه کردن نیست', 'warning'); return;
        }
        if (title) {
            const newLesson = {
                id: uid(), title, words, stories, grammar, letters, dialogues,
                chats, verbs, videos, audioCollections, exercises, quiz,
                genderTest, conjugationTest,
                isSample: false
            };
            if (!Array.isArray(book.lessons)) book.lessons = [];
            book.lessons.push(newLesson);
            state.activeLessonId = newLesson.id;
            save(); renderAll(); populateLessonTargets();
            if (textareaEl) textareaEl.value = '';
            if (statusEl) statusEl.innerHTML = `<div style="background:rgba(16,185,129,0.12);border:1px solid var(--accent);border-radius:8px;padding:10px;color:var(--accent);font-size:13px;">
      ✅ درس «${esc(newLesson.title)}» ساخته شد<br>
      📝 ${words.length} لغت • 📖 ${stories.length} داستان • 📘 ${grammar.length} گرامر<br>
      💌 ${letters.length} نامه • 💬 ${dialogues.length} دیالوگ • 📱 ${chats.length} چت<br>
      ⚡ ${verbs.length} فعل • 🎬 ${videos.length} ویدیو • 🎙 ${audioCollections.length} آدیو
    </div>`;
            toast(`✅ درس «${title}» ساخته شد`, 'success');
            return;
        }
        const targetId = document.getElementById('jsonTargetLesson').value;
        const target = getLessonById(targetId);
        if (!target) { toast('درس مقصد رو انتخاب کن', 'error'); return; }
        if (!Array.isArray(target.words)) target.words = [];
        if (!Array.isArray(target.stories)) target.stories = [];
        if (!Array.isArray(target.grammar)) target.grammar = [];
        if (!Array.isArray(target.letters)) target.letters = [];
        if (!Array.isArray(target.dialogues)) target.dialogues = [];
        if (!Array.isArray(target.chats)) target.chats = [];
        if (!Array.isArray(target.verbs)) target.verbs = [];
        if (!Array.isArray(target.videos)) target.videos = [];
        if (!Array.isArray(target.audioCollections)) target.audioCollections = [];
        let addedW = 0, addedS = 0, addedG = 0, addedC = 0, addedV = 0;
        words.forEach(w => {
            if (!target.words.some(x => x.de.toLowerCase() === w.de.toLowerCase())) { target.words.push(w); addedW++; }
        });
        stories.forEach(s => { target.stories.push(s); addedS++; });
        grammar.forEach(g => { target.grammar.push(g); addedG++; });
        letters.forEach(l => target.letters.push(l));
        dialogues.forEach(d => target.dialogues.push(d));
        chats.forEach(c => { target.chats.push(c); addedC++; });
        verbs.forEach(v => { target.verbs.push(v); addedV++; });
        videos.forEach(v => target.videos.push(v));
        audioCollections.forEach(a => target.audioCollections.push(a));
        save(); renderAll(); populateLessonTargets();
        if (textareaEl) textareaEl.value = '';
        if (statusEl) statusEl.innerHTML = `<div style="color:var(--accent);font-size:13px;">✅ ${addedW} لغت، ${addedS} داستان، ${addedG} گرامر، ${addedC} چت، ${addedV} فعل اضافه شد</div>`;
        toast(`✅ محتوا اضافه شد`, 'success');
    }

    function validateJson() {
        const raw = document.getElementById('jsonInput').value.trim();
        const preview = document.getElementById('jsonPreview');
        if (!raw) { preview.innerHTML = ''; toast('کادر JSON خالیه؛ اول متن JSON رو بچسبون.', 'warning'); return; }
        let data;
        try { data = JSON.parse(raw); }
        catch (e) { preview.innerHTML = `<div style="color:var(--danger);">❌ ${esc(e.message)}</div>`; return; }
        if (!Array.isArray(data) && (data.title || data.lesson || data.words || data.stories || data.grammar || data.chats || data.verbs) && !data.name && !data.lessons) {
            const words = (data.words || []).map(normalizeWord).filter(Boolean);
            const stories = (data.stories || []).map(normalizeStory).filter(Boolean);
            const grammar = (data.grammar || []).map(normalizeGrammar).filter(Boolean);
            const letters = (data.letters || []).map(normalizeLetter).filter(Boolean);
            const dialogues = (data.dialogues || []).map(normalizeDialogue).filter(Boolean);
            const chats = (data.chats || []).map(normalizeChat).filter(Boolean);
            const verbs = Array.isArray(data.verbs) ? data.verbs : [];
            preview.innerHTML = `<div style="background:var(--bg-3);padding:10px;border-radius:8px;font-size:13px;">
      <div style="color:var(--accent);">✅ آبجکت درس: «${esc(data.title || data.lesson || 'بدون عنوان')}»</div>
      <div style="color:var(--accent);">📝 ${words.length} لغت</div>
      <div style="color:var(--accent);">📖 ${stories.length} داستان</div>
      <div style="color:var(--accent);">📘 ${grammar.length} گرامر</div>
      <div style="color:var(--accent);">💌 ${letters.length} نامه</div>
      <div style="color:var(--accent);">💬 ${dialogues.length} دیالوگ</div>
      <div style="color:var(--accent);">📱 ${chats.length} چت</div>
      <div style="color:var(--accent);">⚡ ${verbs.length} فعل</div>
    </div>`;
            return;
        }
        let arr = Array.isArray(data) ? data : (data.words && Array.isArray(data.words) ? data.words : null);
        if (!arr) { preview.innerHTML = `<div style="color:var(--danger);">❌ باید آرایه لغات یا آبجکت درس باشد</div>`; return; }
        const valid = arr.map(normalizeWord).filter(Boolean);
        preview.innerHTML = `<div style="background:var(--bg-3);padding:10px;border-radius:8px;font-size:13px;">
    <div style="color:var(--accent);">✅ ${valid.length} معتبر</div>
    <div style="color:var(--danger);">❌ ${arr.length - valid.length} نامعتبر</div>
  </div>`;
    }

    function openImportBookPopup(pending) {
        pendingBookData = pending;
        let booksCount = 0, lessonsCount = 0, wordsCount = 0, firstBookName = '';
        if (pending.type === 'single') {
            const b = pending.data;
            booksCount = 1;
            lessonsCount = b.lessons.length;
            b.lessons.forEach(l => { wordsCount += l.words.length; });
            firstBookName = b.name;
        } else if (pending.type === 'multi') {
            booksCount = pending.data.length;
            pending.data.forEach(b => {
                lessonsCount += b.lessons.length;
                b.lessons.forEach(l => { wordsCount += l.words.length; });
            });
            firstBookName = pending.data[0]?.name || '';
        }
        const info = document.getElementById('importBookInfo');
        if (info) info.innerHTML = `
    <div class="import-info-row"><span class="label">📦 تعداد کتاب:</span><span class="value">${booksCount}</span></div>
    <div class="import-info-row"><span class="label">📚 تعداد درس:</span><span class="value">${lessonsCount}</span></div>
    <div class="import-info-row"><span class="label">📝 تعداد کلمات:</span><span class="value">${wordsCount}</span></div>
    ${firstBookName ? `<div class="import-info-row"><span class="label">🏷 نام:</span><span class="value">${esc(firstBookName)}${booksCount > 1 ? ' و ...' : ''}</span></div>` : ''}
  `;
        document.getElementById('modalImportBook').classList.add('active');
        document.body.classList.add('locked');
    }

    function closeImportBookPopup() {
        document.getElementById('modalImportBook').classList.remove('active');
        document.body.classList.remove('locked');
        pendingBookData = null;
    }

    function chooseImportAsNewBook() {
        if (!pendingBookData) return;
        document.getElementById('modalImportBook').classList.remove('active');
        const data = pendingBookData;
        if (data.type === 'single') {
            document.getElementById('newBookNameInput').value = data.data.name || '';
            document.getElementById('newBookLevelInput').value = data.data.level || 'A1.1';
            document.getElementById('newBookCoverInput').value = data.data.coverImage || '';
        } else {
            document.getElementById('newBookNameInput').value = data.data[0]?.name || '';
            document.getElementById('newBookLevelInput').value = data.data[0]?.level || 'A1.1';
            document.getElementById('newBookCoverInput').value = data.data[0]?.coverImage || '';
        }
        let lessonsCount = 0, wordsCount = 0;
        if (data.type === 'single') {
            lessonsCount = data.data.lessons.length;
            data.data.lessons.forEach(l => { wordsCount += l.words.length; });
        } else {
            data.data.forEach(b => {
                lessonsCount += b.lessons.length;
                b.lessons.forEach(l => { wordsCount += l.words.length; });
            });
        }
        document.getElementById('newBookStatsPreview').innerHTML = `
    <div>📚 ${lessonsCount} درس</div>
    <div>📝 ${wordsCount} کلمه</div>
  `;
        document.getElementById('modalNewBookFromImport').classList.add('active');
    }

    function confirmNewBookFromImport() {
        if (!pendingBookData) return;
        const name = document.getElementById('newBookNameInput').value.trim();
        const level = document.getElementById('newBookLevelInput').value;
        const coverImage = safeImageSrc(document.getElementById('newBookCoverInput').value.trim());
        if (!name) { toast('نام کتاب لازمه', 'error'); return; }
        let newBooks = [];
        if (pendingBookData.type === 'single') {
            const b = { ...pendingBookData.data };
            b.id = uid(); b.name = name; b.level = level; b.coverImage = coverImage;
            newBooks = [b];
        } else {
            pendingBookData.data.forEach((b, idx) => {
                const nb = { ...b };
                nb.id = uid();
                if (idx === 0) { nb.name = name; nb.level = level; nb.coverImage = coverImage; }
                newBooks.push(nb);
            });
        }
        newBooks.forEach(nb => ensureSampleLesson(nb));
        newBooks.forEach(nb => state.books.push(nb));
        state.activeBookId = newBooks[0].id;
        state.activeLessonId = newBooks[0].lessons[0]?.id;
        save();
        document.getElementById('modalNewBookFromImport').classList.remove('active');
        document.body.classList.remove('locked');
        pendingBookData = null;
        renderAll(); populateLessonTargets();
        showBookLibrary();
        toast(`✅ ${newBooks.length} کتاب اضافه شد`, 'success');
    }

    function chooseImportAsReplace() {
        if (!pendingBookData) return;
        document.getElementById('modalImportBook').classList.remove('active');
        if (!state.books.length) {
            toast('کتابی برای جایگزینی وجود نداره', 'warning');
            closeImportBookPopup();
            return;
        }
        const sel = document.getElementById('replaceTargetSelect');
        if (sel) sel.innerHTML = state.books.map(b => {
            const totalWords = (b.lessons || []).reduce((s, l) => s + ((l.words || []).length), 0);
            return `<option value="${b.id}">${esc(b.name)} — ${esc(b.level)} (${totalWords} کلمه)</option>`;
        }).join('');
        document.getElementById('modalReplaceTargetBook').classList.add('active');
    }

    function confirmReplaceBook() {
        if (!pendingBookData) return;
        const targetId = document.getElementById('replaceTargetSelect').value;
        const targetBook = state.books.find(b => b.id === targetId);
        if (!targetBook) { toast('کتاب مقصد پیدا نشد', 'error'); return; }
        let sourceLessons = [];
        let sourceCover = targetBook.coverImage;
        let sourceLevel = targetBook.level;
        if (pendingBookData.type === 'single') {
            sourceLessons = pendingBookData.data.lessons;
            if (pendingBookData.data.coverImage) sourceCover = pendingBookData.data.coverImage;
            if (pendingBookData.data.level) sourceLevel = pendingBookData.data.level;
        } else {
            pendingBookData.data.forEach(b => { sourceLessons = sourceLessons.concat(b.lessons); });
        }
        const newLessons = sourceLessons
            .filter(l => !l.isSample)
            .map(l => ({ ...l, id: uid(), isSample: false }));
        const sampleLesson = makeSampleLesson();
        targetBook.lessons = [sampleLesson, ...newLessons];
        targetBook.coverImage = sourceCover;
        targetBook.level = sourceLevel;
        state.activeBookId = targetBook.id;
        state.activeLessonId = sampleLesson.id;
        save();
        document.getElementById('modalReplaceTargetBook').classList.remove('active');
        document.body.classList.remove('locked');
        pendingBookData = null;
        renderAll(); populateLessonTargets();
        toast(`✅ «${targetBook.name}» جایگزین شد`, 'success');
    }

    // ═══════════════════════════════════════════════════════════════════
    // FILE DROP ZONE
    // ═══════════════════════════════════════════════════════════════════
    function setupFileDropZone() {
        const zone = document.getElementById('bigDropZone');
        const input = document.getElementById('jsonFileInput');
        if (!zone || !input) return;
        zone.addEventListener('click', () => input.click());
        zone.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); zone.classList.add('dragover'); });
        zone.addEventListener('dragleave', e => { e.preventDefault(); e.stopPropagation(); zone.classList.remove('dragover'); });
        zone.addEventListener('drop', e => {
            e.preventDefault(); e.stopPropagation();
            zone.classList.remove('dragover');
            if (e.dataTransfer.files.length > 0) handleFileUpload(e.dataTransfer.files[0]);
        });
        input.addEventListener('change', e => {
            if (e.target.files[0]) handleFileUpload(e.target.files[0]);
            e.target.value = '';
        });
        document.getElementById('browseFileBtn')?.addEventListener('click', e => { e.stopPropagation(); input.click(); });
        const quickBtn = document.getElementById('quickJsonBtn');
        const quickInput = document.getElementById('quickJsonFile');
        if (quickBtn && quickInput) {
            quickBtn.addEventListener('click', () => quickInput.click());
            quickInput.addEventListener('change', e => {
                if (e.target.files[0]) handleFileUpload(e.target.files[0], true);
                e.target.value = '';
            });
        }
    }

    function handleFileUpload(file, forceActiveLesson) {
        const status = document.getElementById('fileStatus');
        if (status) status.innerHTML = `<div style="color:var(--info);font-size:13px;">⏳...</div>`;
        if (!file.name.toLowerCase().endsWith('.json')) {
            if (status) status.innerHTML = `<div style="color:var(--danger);font-size:13px;">❌ فقط .json</div>`;
            return;
        }
        const reader = new FileReader();
        reader.onload = e => {
            try {
                const data = JSON.parse(e.target.result);
                processUploadedData(data, file.name, status, forceActiveLesson);
            } catch (err) {
                if (status) status.innerHTML = `<div style="color:var(--danger);">❌ JSON نامعتبر</div>`;
            }
        };
        reader.readAsText(file);
    }

    function processUploadedData(data, filename, status, forceActiveLesson) {
        const book = getBook();
        if (!book) { toast('اول یک کتاب انتخاب کن', 'error'); return; }
        function show(html) { if (status) status.innerHTML = html; }
        function addNewLessonFromObject(lessonObj, fallbackTitle) {
            const title = (lessonObj.title || lessonObj.lesson || lessonObj.lessonTitle || lessonObj.name || fallbackTitle || 'درس جدید').toString();
            const nWords = Array.isArray(lessonObj.words) ? lessonObj.words.map(normalizeWord).filter(Boolean) : [];
            const nStories = Array.isArray(lessonObj.stories) ? lessonObj.stories.map(normalizeStory).filter(Boolean) : [];
            const nGrammar = Array.isArray(lessonObj.grammar) ? lessonObj.grammar.map(normalizeGrammar).filter(Boolean) : [];
            const nLetters = Array.isArray(lessonObj.letters) ? lessonObj.letters.map(normalizeLetter).filter(Boolean) : [];
            const nDialogues = Array.isArray(lessonObj.dialogues) ? lessonObj.dialogues.map(normalizeDialogue).filter(Boolean) : [];
            const nChats = Array.isArray(lessonObj.chats) ? lessonObj.chats.map(normalizeChat).filter(Boolean) : [];
            const nVerbs = Array.isArray(lessonObj.verbs) ? lessonObj.verbs : [];
            const nVideos = Array.isArray(lessonObj.videos) ? lessonObj.videos.map(normalizeVideo).filter(Boolean) : [];
            const nAudios = Array.isArray(lessonObj.audioCollections) ? lessonObj.audioCollections.map(normalizeAudioCollection).filter(Boolean) : [];
            if (!nWords.length && !nStories.length && !nGrammar.length && !nLetters.length && !nDialogues.length && !nChats.length && !nVideos.length && !nAudios.length) return null;
            const newLesson = {
                id: uid(), title, words: nWords, stories: nStories, grammar: nGrammar,
                letters: nLetters, dialogues: nDialogues, chats: nChats, verbs: nVerbs,
                videos: nVideos, audioCollections: nAudios,
                exercises: Array.isArray(lessonObj.exercises) ? lessonObj.exercises : [],
                quiz: lessonObj.quiz || null,
                genderTest: lessonObj.genderTest || null,
                conjugationTest: lessonObj.conjugationTest || null,
                isSample: false
            };
            if (!Array.isArray(book.lessons)) book.lessons = [];
            book.lessons.push(newLesson);
            return newLesson;
        }

        if (data && typeof data === 'object' && Array.isArray(data.books)) {
            const booksData = data.books.map(b => normalizeBook(b)).filter(Boolean);
            if (!booksData.length) { show(`<div style="color:var(--danger);">❌ کتاب معتبری نبود</div>`); return; }
            show('');
            openImportBookPopup({ type: 'multi', data: booksData });
            return;
        }

        if (data && typeof data === 'object' && Array.isArray(data.lessons)) {
            const bookData = normalizeBook({
                name: data.name || data.title || data.book || filename.replace('.json', ''),
                level: data.level || 'A1.1',
                coverImage: data.coverImage || '',
                lessons: data.lessons
            });
            if (!bookData || !bookData.lessons.length) { show(`<div style="color:var(--danger);">❌ درس معتبری نبود</div>`); return; }
            show('');
            openImportBookPopup({ type: 'single', data: bookData });
            return;
        }

        if (data && typeof data === 'object' && (Array.isArray(data.words) || Array.isArray(data.stories) || Array.isArray(data.grammar) || Array.isArray(data.chats) || Array.isArray(data.verbs))) {
            const newLesson = addNewLessonFromObject(data, 'درس جدید');
            if (!newLesson) { show(`<div style="color:var(--danger);">❌ داده معتبری نبود</div>`); return; }
            state.activeLessonId = newLesson.id;
            save(); renderAll(); populateLessonTargets();
            show(`<div style="color:var(--accent);">✅ درس «${esc(newLesson.title)}» ساخته شد (${newLesson.words.length} لغت)</div>`);
            toast(`✅ درس ساخته شد`, 'success');
            return;
        }

        if (Array.isArray(data)) {
            const looksLikeLessons = data.length > 0 && data.every(item =>
                item && typeof item === 'object' &&
                (item.title || item.lesson || item.name) &&
                (Array.isArray(item.words) || Array.isArray(item.stories) || Array.isArray(item.grammar))
            );
            if (looksLikeLessons) {
                let addedLessons = 0, totalWords = 0;
                let lastLesson = null;
                data.forEach(lessonRaw => {
                    const nl = addNewLessonFromObject(lessonRaw, 'درس');
                    if (!nl) return;
                    addedLessons++;
                    totalWords += nl.words.length;
                    lastLesson = nl;
                });
                if (addedLessons > 0) {
                    state.activeLessonId = lastLesson.id;
                    save(); renderAll(); populateLessonTargets();
                    show(`<div style="color:var(--accent);">✅ ${addedLessons} درس با ${totalWords} لغت اضافه شد</div>`);
                    toast(`✅ ${addedLessons} درس اضافه شد`, 'success');
                } else {
                    show(`<div style="color:var(--danger);">❌ هیچ درس معتبری نبود</div>`);
                }
                return;
            }
            const targetId = forceActiveLesson ? state.activeLessonId : (document.getElementById('fileTargetLesson').value || state.activeLessonId);
            const target = getLessonById(targetId);
            if (!target) { show(`<div style="color:var(--danger);">❌ درس مقصد انتخاب نشده</div>`); return; }
            let added = 0, dup = 0, skip = 0;
            data.forEach(item => {
                const w = normalizeWord(item);
                if (!w) { skip++; return; }
                if (target.words.some(x => x.de.toLowerCase() === w.de.toLowerCase())) { dup++; return; }
                target.words.push(w); added++;
            });
            save(); renderAll(); populateLessonTargets();
            show(`<div style="color:var(--accent);">✅ ${added} لغت اضافه شد به «${esc(target.title)}»</div>`);
            toast(`${added} لغت اضافه شد`, 'success');
            return;
        }

        show(`<div style="color:var(--danger);">❌ فرمت شناسایی نشد</div>`);
    }

    // ═══════════════════════════════════════════════════════════════════
    // LESSON SORT
    // ═══════════════════════════════════════════════════════════════════
    function openLessonSortModal() {
        const b = getBook();
        if (!b) return;
        const modal = document.getElementById('modalLessonSort');
        const list = document.getElementById('lessonSortList');
        if (!modal || !list) return;
        let lessons = b.lessons.slice();
        list.innerHTML = lessons.map((l, idx) => `
      <li class="lesson-sort-item" draggable="true" data-lesson-id="${l.id}">
        <span class="lesson-sort-drag">⠿</span>
        <span class="lesson-sort-title">${l.isSample ? '🔒 ' : ''}${esc(l.title)} <small>(${(l.words || []).length} کلمه)</small></span>
        <span class="lesson-sort-actions">
          <button class="btn btn-sm" data-move-up="${l.id}" ${idx === 0 ? 'disabled' : ''}>⬆️</button>
          <button class="btn btn-sm" data-move-down="${l.id}" ${idx === lessons.length - 1 ? 'disabled' : ''}>⬇️</button>
        </span>
      </li>
    `).join('');
        modal.classList.add('active');
        document.body.classList.add('locked');

        let draggedId = null;
        list.querySelectorAll('.lesson-sort-item').forEach(item => {
            item.addEventListener('dragstart', e => {
                draggedId = item.dataset.lessonId;
                item.classList.add('dragging');
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', draggedId);
            });
            item.addEventListener('dragend', () => {
                item.classList.remove('dragging');
                list.querySelectorAll('.lesson-sort-item').forEach(el => el.classList.remove('drag-over'));
            });
            item.addEventListener('dragover', e => {
                e.preventDefault();
                if (item.dataset.lessonId !== draggedId) item.classList.add('drag-over');
            });
            item.addEventListener('dragleave', () => item.classList.remove('drag-over'));
            item.addEventListener('drop', e => {
                e.preventDefault();
                item.classList.remove('drag-over');
                const targetId = item.dataset.lessonId;
                if (draggedId && draggedId !== targetId) {
                    const bookNow = getBook();
                    if (!bookNow) return;
                    const fromIdx = bookNow.lessons.findIndex(x => x.id === draggedId);
                    const toIdx = bookNow.lessons.findIndex(x => x.id === targetId);
                    if (fromIdx === -1 || toIdx === -1) return;
                    if (bookNow.lessons[fromIdx].isSample) { toast('🔒 درس نمونه قابل جابه‌جایی نیست', 'warning'); return; }
                    const [moved] = bookNow.lessons.splice(fromIdx, 1);
                    bookNow.lessons.splice(toIdx, 0, moved);
                    save(); renderAll();
                    openLessonSortModal();
                    toast('✅ ترتیب ذخیره شد', 'success');
                }
            });
        });

        list.querySelectorAll('[data-move-up]').forEach(btn => {
            btn.addEventListener('click', () => { moveLessonUp(btn.dataset.moveUp); openLessonSortModal(); });
        });
        list.querySelectorAll('[data-move-down]').forEach(btn => {
            btn.addEventListener('click', () => { moveLessonDown(btn.dataset.moveDown); openLessonSortModal(); });
        });
    }

    function moveLessonUp(lessonId) {
        const b = getBook();
        if (!b) return;
        const idx = b.lessons.findIndex(x => x.id === lessonId);
        if (idx <= 0) return;
        if (b.lessons[idx].isSample) { toast('🔒 درس نمونه قابل جابه‌جایی نیست', 'warning'); return; }
        [b.lessons[idx - 1], b.lessons[idx]] = [b.lessons[idx], b.lessons[idx - 1]];
        save(); renderAll();
        toast('✅ جابه‌جا شد', 'success');
    }

    function moveLessonDown(lessonId) {
        const b = getBook();
        if (!b) return;
        const idx = b.lessons.findIndex(x => x.id === lessonId);
        if (idx === -1 || idx >= b.lessons.length - 1) return;
        if (b.lessons[idx].isSample) { toast('🔒 درس نمونه قابل جابه‌جایی نیست', 'warning'); return; }
        [b.lessons[idx + 1], b.lessons[idx]] = [b.lessons[idx], b.lessons[idx + 1]];
        save(); renderAll();
        toast('✅ جابه‌جا شد', 'success');
    }

    function closeLessonSortModal() {
        document.getElementById('modalLessonSort')?.classList.remove('active');
        document.body.classList.remove('locked');
    }

    function setupTouchDragForLessons() {
        const modal = document.getElementById('modalLessonSort');
        if (!modal) return;
        const list = document.getElementById('lessonSortList');
        if (!list) return;
        let touchDragId = null;
        let touchGhost = null;

        function onTouchStart(e) {
            const item = e.target.closest('.lesson-sort-item');
            if (!item) return;
            const dragHandle = e.target.closest('.lesson-sort-drag');
            if (!dragHandle) return;
            touchDragId = item.dataset.lessonId;
            item.classList.add('dragging');
            const rect = item.getBoundingClientRect();
            touchGhost = item.cloneNode(true);
            touchGhost.style.position = 'fixed';
            touchGhost.style.left = rect.left + 'px';
            touchGhost.style.top = rect.top + 'px';
            touchGhost.style.width = rect.width + 'px';
            touchGhost.style.pointerEvents = 'none';
            touchGhost.style.opacity = '0.85';
            touchGhost.style.zIndex = '9999';
            touchGhost.style.background = 'var(--bg-3)';
            touchGhost.style.borderRadius = '12px';
            touchGhost.style.boxShadow = '0 10px 30px rgba(0,0,0,0.5)';
            document.body.appendChild(touchGhost);
        }
        function onTouchMove(e) {
            if (!touchDragId || !touchGhost) return;
            e.preventDefault();
            const t = e.touches[0];
            touchGhost.style.left = (t.clientX - touchGhost.offsetWidth / 2) + 'px';
            touchGhost.style.top = (t.clientY - 30) + 'px';
            const elAtPoint = document.elementFromPoint(t.clientX, t.clientY);
            list.querySelectorAll('.lesson-sort-item').forEach(el => el.classList.remove('drag-over'));
            const targetItem = elAtPoint && elAtPoint.closest('.lesson-sort-item');
            if (targetItem && targetItem.dataset.lessonId !== touchDragId) {
                targetItem.classList.add('drag-over');
            }
        }
        function onTouchEnd(e) {
            if (!touchDragId) return;
            const t = e.changedTouches[0];
            const elAtPoint = document.elementFromPoint(t.clientX, t.clientY);
            const targetItem = elAtPoint && elAtPoint.closest('.lesson-sort-item');
            if (targetItem && targetItem.dataset.lessonId !== touchDragId) {
                const bookNow = getBook();
                if (bookNow) {
                    const fromIdx = bookNow.lessons.findIndex(x => x.id === touchDragId);
                    const toIdx = bookNow.lessons.findIndex(x => x.id === targetItem.dataset.lessonId);
                    if (fromIdx !== -1 && toIdx !== -1 && !bookNow.lessons[fromIdx].isSample) {
                        const [moved] = bookNow.lessons.splice(fromIdx, 1);
                        bookNow.lessons.splice(toIdx, 0, moved);
                        save(); renderAll();
                        toast('✅ ترتیب ذخیره شد', 'success');
                    }
                }
            }
            list.querySelectorAll('.lesson-sort-item').forEach(el => {
                el.classList.remove('dragging');
                el.classList.remove('drag-over');
            });
            if (touchGhost) { touchGhost.remove(); touchGhost = null; }
            touchDragId = null;
            openLessonSortModal();
        }

        list.addEventListener('touchstart', onTouchStart, { passive: true });
        list.addEventListener('touchmove', onTouchMove, { passive: false });
        list.addEventListener('touchend', onTouchEnd);
        list.addEventListener('touchcancel', onTouchEnd);
    }

    // ═══════════════════════════════════════════════════════════════════
    // SWITCH TAB
    // ═══════════════════════════════════════════════════════════════════
    function switchTab(name) {
        document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
        const el = document.getElementById('tab-' + name);
        if (el) el.classList.remove('hidden');
        if (name === 'practice') renderFolders();
        if (name === 'grammar') renderGrammar();
        if (name === 'verbs') renderVerbsTab();
        if (name === 'stories') { renderContentTabs(); renderContentGrid(); }
        if (name === 'list') { renderWordTable(); renderArticleQuickFilters(); }
        if (name === 'cards') renderCards();
        if (name === 'quiz') { renderQuizHome(); updateAutoPlayQuizUI(); }
        if (name === 'favorites') renderFavoritesTab();
        if (name === 'folders') renderFoldersTab();
        if (name === 'videos') switchVideoSubTab(currentVideoSubTab || 'home');
        if (name === 'audios') switchAudioSubTab(currentAudioSubTab || 'home');
        if (name === 'playlists') renderPlaylistsHome();
        if (name === 'json' || name === 'manage' || name === 'manage-story') populateLessonTargets();
        if (name === 'admin') renderAdminPanel();
        if (name !== 'list' && name !== 'cards' && !(name === 'folders' && vspState.source === 'folder')) {
            if (vspState.active) stopVocabSeqPlayer();
        }
        requestAnimationFrame(() => { updateVocabPlayerVisibility(); updateWordBulkBar(); });
        setTimeout(() => { updateVocabPlayerVisibility(); updateWordBulkBar(); }, 80);
    }

    // ═══════════════════════════════════════════════════════════════════
    // RENDER ALL
    // ═══════════════════════════════════════════════════════════════════
    function renderAll() {
        renderLessonSelect();
        renderStats();
        renderWordTable();
        renderArticleQuickFilters();
        renderFolders();
        renderContentTabs();
        renderContentGrid();
        renderCards();
        renderGrammar();
        const verbsTab = document.getElementById('tab-verbs');
        if (verbsTab && !verbsTab.classList.contains('hidden')) renderVerbsTab();
        const favTab = document.getElementById('tab-favorites');
        if (favTab && !favTab.classList.contains('hidden')) renderFavoritesTab();
        const cfTab = document.getElementById('tab-folders');
        if (cfTab && !cfTab.classList.contains('hidden')) renderFoldersTab();
        const vidTab = document.getElementById('tab-videos');
        if (vidTab && !vidTab.classList.contains('hidden')) renderVideosHome();
        const audTab = document.getElementById('tab-audios');
        if (audTab && !audTab.classList.contains('hidden')) renderAudiosHome();
        const plTab = document.getElementById('tab-playlists');
        if (plTab && !plTab.classList.contains('hidden')) renderPlaylistsHome();
        const adminTab = document.getElementById('tab-admin');
        if (adminTab && !adminTab.classList.contains('hidden')) renderAdminPanel();
        populateLessonTargets();
        updateAppTitle();
        updateReviewBanner();
        updateDirectionLabel();
        requestAnimationFrame(() => updateVocabPlayerVisibility());
    }

    // ═══════════════════════════════════════════════════════════════════
    // BOOK / LESSON MODALS
    // ═══════════════════════════════════════════════════════════════════
    function openBookModal() {
        editingBookId = null;
        document.getElementById('bookModalTitle').textContent = '📚 کتاب جدید';
        document.getElementById('bookNameInput').value = '';
        document.getElementById('bookLevelInput').value = 'A1.1';
        document.getElementById('bookCoverInput').value = '';
        document.getElementById('saveBookBtn').textContent = '💾 ذخیره';
        document.getElementById('modalBook').classList.add('active');
        document.body.classList.add('locked');
    }
    function openEditBookModal(bookId) {
        const book = state.books.find(b => b.id === bookId);
        if (!book) return;
        editingBookId = bookId;
        document.getElementById('bookModalTitle').textContent = '✏️ ویرایش کتاب';
        document.getElementById('bookNameInput').value = book.name || '';
        document.getElementById('bookLevelInput').value = book.level || 'A1.1';
        document.getElementById('bookCoverInput').value = book.coverImage || '';
        document.getElementById('saveBookBtn').textContent = '💾 ذخیره تغییرات';
        document.getElementById('modalBook').classList.add('active');
        document.body.classList.add('locked');
    }
    function openLessonModal() {
        const b = getBook();
        if (!b) { toast('اول یه کتاب انتخاب کن', 'error'); return; }
        document.getElementById('lessonTitleInput').value = '';
        document.getElementById('modalLessonTitle').textContent = '➕ درس جدید';
        const saveBtn = document.getElementById('saveLessonBtn');
        saveBtn.textContent = '💾 ذخیره';
        delete saveBtn.dataset.editId;
        document.getElementById('modalLesson').classList.add('active');
        document.body.classList.add('locked');
        setTimeout(() => document.getElementById('lessonTitleInput').focus(), 100);
    }
    function openEditLessonModal() {
        const l = getLesson();
        if (!l) return;
        if (l.isSample) { toast('🔒 درس نمونه قابل ویرایش نیست', 'warning'); return; }
        document.getElementById('lessonTitleInput').value = l.title || '';
        document.getElementById('modalLessonTitle').textContent = '✏️ ویرایش نام درس';
        const saveBtn = document.getElementById('saveLessonBtn');
        saveBtn.textContent = '💾 ذخیره تغییرات';
        saveBtn.dataset.editId = l.id;
        document.getElementById('modalLesson').classList.add('active');
        document.body.classList.add('locked');
        setTimeout(() => { document.getElementById('lessonTitleInput').focus(); document.getElementById('lessonTitleInput').select(); }, 100);
    }

    // ═══════════════════════════════════════════════════════════════════
    // BIND EVENTS
    // ═══════════════════════════════════════════════════════════════════
    function bindEvents() {
        // tabs
        document.querySelectorAll('.tab').forEach(t => {
            t.addEventListener('click', () => switchTab(t.dataset.tab));
        });
        document.getElementById('settingsBtnLibrary')?.addEventListener('click', openSettingsModal);
        document.getElementById('settingsBtnMain')?.addEventListener('click', openSettingsModal);
        document.getElementById('settingsModalClose')?.addEventListener('click', closeSettingsModal);
        document.getElementById('modalSettings')?.addEventListener('click', e => {
            if (e.target === e.currentTarget) closeSettingsModal();
        });
        document.querySelectorAll('[data-set-theme]').forEach(btn => {
            btn.addEventListener('click', () => {
                const next = btn.dataset.setTheme === 'light' ? 'light' : 'dark';
                if (currentTheme !== next) {
                    applyTheme(next);
                    toast(next === 'light' ? '☀️ تم روشن فعال شد' : '🌙 تم تاریک فعال شد', 'success');
                }
            });
        });
        document.getElementById('settingsFabToggle')?.addEventListener('change', e => {
            applyFabEnabled(!!e.target.checked);
            toast(e.target.checked ? 'دکمه شناور فعال شد' : 'دکمه شناور غیرفعال شد', 'success');
        });

        // lesson select
        document.getElementById('lessonSelect')?.addEventListener('change', e => {
            if (practice.active) exitPractice();
            state.activeLessonId = e.target.value;
            currentContentType = 'all';
            save(); renderAll();
        });

        // lesson buttons
        document.getElementById('addLessonBtn')?.addEventListener('click', openLessonModal);
        document.getElementById('editLessonBtn')?.addEventListener('click', openEditLessonModal);
        document.getElementById('delLessonBtn')?.addEventListener('click', async () => {
            const l = getLesson(), b = getBook();
            if (!l || !b) return;
            if (l.isSample) { toast('🔒 درس نمونه', 'error'); return; }
            if (b.lessons.length <= 1) {
                if (!(await appConfirm('تنها درس این کتابه. حذف بشه و یه درس خالی ساخته بشه؟'))) return;
                const empty = { id: uid(), title: 'Lektion 1', words: [], stories: [], grammar: [], letters: [], dialogues: [], chats: [], verbs: [], videos: [], audioCollections: [], isSample: false };
                b.lessons = [empty];
                state.activeLessonId = empty.id;
                save(); renderAll(); populateLessonTargets();
                return;
            }
            if (!(await appConfirm(`⚠️ حذف «${l.title}»؟`))) return;
            const idx = b.lessons.findIndex(x => x.id === l.id);
            b.lessons = b.lessons.filter(x => x.id !== l.id);
            state.activeLessonId = b.lessons[Math.min(idx, b.lessons.length - 1)].id;
            save(); renderAll(); populateLessonTargets();
            toast('حذف شد', 'success');
        });
        document.getElementById('sortLessonsBtn')?.addEventListener('click', openLessonSortModal);
        document.getElementById('closeLessonSortBtn')?.addEventListener('click', closeLessonSortModal);

        // filters
        document.getElementById('searchBox')?.addEventListener('input', renderWordTable);
        document.getElementById('filterStatus')?.addEventListener('change', renderWordTable);
        document.getElementById('filterArticle')?.addEventListener('change', renderWordTable);
        document.getElementById('filterSpecial')?.addEventListener('change', renderWordTable);
        document.getElementById('cardSearch')?.addEventListener('input', renderCards);
        document.getElementById('cardFilter')?.addEventListener('change', renderCards);
        document.getElementById('cardArticleFilter')?.addEventListener('change', renderCards);
        document.getElementById('cardSpecialFilter')?.addEventListener('change', renderCards);
        document.getElementById('cardSortAlpha')?.addEventListener('click', () => { cardSortMode = 'alpha'; renderCards(); });
        document.getElementById('cardSortRandom')?.addEventListener('click', () => { cardSortMode = 'random'; renderCards(); });
        document.getElementById('cardSortStatus')?.addEventListener('click', () => { cardSortMode = 'status'; renderCards(); });

        // quick filter buttons
        document.querySelectorAll('.quick-filter-btn[data-qf]').forEach(btn => {
            btn.addEventListener('click', () => {
                const qf = btn.dataset.qf;
                const sel = document.getElementById('filterSpecial');
                if (sel) sel.value = qf;
                renderWordTable();
            });
        });

        // practice
        document.getElementById('startSrsBtn')?.addEventListener('click', () => startPractice('due'));
        document.getElementById('exitPractice')?.addEventListener('click', exitPractice);
        const flashcardStage = document.getElementById('flashcardStage');
        if (flashcardStage) flashcardStage.addEventListener('click', (e) => {
            if (e.target.closest('[data-de-speak]')) return;
            if (e.target.closest('.clickable-word')) return;
            const inner = document.getElementById('flashcardInner');
            inner.classList.toggle('flipped');
            if (inner.classList.contains('flipped')) {
                if (window.speechSynthesis) window.speechSynthesis.cancel();
                if (currentAudio) { try { currentAudio.pause(); } catch (e) { } currentAudio = null; }
            }
        });
        document.getElementById('fcSpeakBtn')?.addEventListener('click', () => {
            const w = practice.queue[practice.index];
            if (w) {
                const full = getFullGermanWord(w);
                speak(full, w.exAudio);
            }
        });
        document.querySelectorAll('[data-rate]').forEach(btn => {
            btn.addEventListener('click', () => rateCurrent(btn.dataset.rate));
        });
        document.getElementById('prevPracticeBtn')?.addEventListener('click', () => {
            if (!practice.active || practice.index === 0) return;
            practice.index--;
            const w = practice.queue[practice.index];
            const hadRating = practice.ratings && practice.ratings[practice.index];
            if (hadRating && w) { undoReviewWord(w); delete practice.ratings[practice.index]; }
            showCurrentPracticeCard(); renderStats();
        });
        document.getElementById('autoPlayToggle')?.addEventListener('click', toggleAutoPlay);
        document.getElementById('autoPlayToggleSession')?.addEventListener('click', toggleAutoPlay);
        document.getElementById('muteAudioBtn')?.addEventListener('click', () => {
            if (window.speechSynthesis) window.speechSynthesis.cancel();
            if (currentAudio) { try { currentAudio.pause(); } catch (e) { } currentAudio = null; }
            autoPlayWord = false;
            try { localStorage.setItem(AUTOPLAY_KEY, 'false'); } catch (e) { }
            updateAutoPlayUI();
            toast('🔇 صدا قطع شد', 'warning');
        });
        document.getElementById('flipDirectionBtn')?.addEventListener('click', togglePracticeDirection);
        document.getElementById('flipDirectionFolderBtn')?.addEventListener('click', togglePracticeDirection);
        document.getElementById('practiceFullscreenBtn')?.addEventListener('click', toggleTheaterMode);
        document.getElementById('practiceTheaterClose')?.addEventListener('click', exitTheaterMode);
        document.getElementById('practiceHamburgerBtn')?.addEventListener('click', () => {
            buildFolderMenu();
            document.getElementById('practiceFolderMenu').classList.remove('hidden');
        });
        document.getElementById('closeFolderMenuBtn')?.addEventListener('click', () => {
            document.getElementById('practiceFolderMenu').classList.add('hidden');
        });
        document.getElementById('resetPracticeSettingsBtn')?.addEventListener('click', resetPracticeSettings);

        // stories
        document.getElementById('addStoryBtn')?.addEventListener('click', () => {
            switchTab('manage-story');
            resetStoryForm();
        });
        document.getElementById('saveStoryBtn')?.addEventListener('click', saveStory);
        document.getElementById('cancelStoryEditBtn')?.addEventListener('click', resetStoryForm);
        document.getElementById('closeStoryReader')?.addEventListener('click', () => {
            document.getElementById('storyReaderModal').classList.remove('active');
            document.body.classList.remove('locked');
        });

        // save word
        document.getElementById('saveWordBtn')?.addEventListener('click', () => {
            const target = getLessonById(document.getElementById('wordTargetLesson').value);
            if (!target) { toast('درس مقصد', 'error'); return; }
            const de = document.getElementById('wDe').value.trim();
            const fa = document.getElementById('wFa').value.trim();
            if (!de || !fa) { toast('کلمه و ترجمه لازمه', 'error'); return; }
            const dupWord = target.words.find(w => germanEquals(w.de, de));
            const saveBtnEl = document.getElementById('saveWordBtn');
            if (dupWord && saveBtnEl._dupConfirmed !== de) {
                saveBtnEl._dupConfirmed = de;
                toast(`«${de}» قبلاً توی این درس هست. اگه می‌خوای دوباره اضافه بشه، یک بار دیگه «ذخیره» رو بزن.`, 'warning');
                return;
            }
            saveBtnEl._dupConfirmed = null;
            target.words.push({
                id: uid(), de, art: document.getElementById('wArt').value,
                plural: document.getElementById('wPlural').value.trim() || '–',
                fa,
                ex: document.getElementById('wEx').value.trim(),
                exMean: document.getElementById('wExMean').value.trim(),
                exAudio: document.getElementById('wExAudio').value.trim(),
                note: document.getElementById('wNote').value.trim(),
                notes: [], status: 'new', heart: false, star: false, fire: false,
                srs: { box: 1, nextReview: Date.now(), correctCount: 0, wrongCount: 0, streak: 0 }
            });
            save();
            ['wDe', 'wPlural', 'wFa', 'wEx', 'wExMean', 'wExAudio', 'wNote'].forEach(id => {
                document.getElementById(id).value = '';
            });
            document.getElementById('wDe').focus();
            renderAll(); populateLessonTargets();
            toast(`✅ به «${target.title}» اضافه شد`, 'success');
        });

        // JSON
        document.getElementById('importFullBookBtn')?.addEventListener('click', () => document.getElementById('fullBookFileInput').click());
        document.getElementById('replaceFullBookBtn')?.addEventListener('click', () => document.getElementById('replaceBookFileInput').click());
        document.getElementById('fullBookFileInput')?.addEventListener('change', e => {
            if (e.target.files[0]) importFullBook(e.target.files[0]);
            e.target.value = '';
        });
        document.getElementById('replaceBookFileInput')?.addEventListener('change', e => {
            if (e.target.files[0]) replaceFullBook(e.target.files[0]);
            e.target.value = '';
        });
        document.getElementById('exportFullBookBtn')?.addEventListener('click', exportBook);
        document.getElementById('exportAllBooksBtn')?.addEventListener('click', () => {
            exportData(state, `german-vocab-backup-${new Date().toISOString().slice(0, 10)}.json`);
            toast('دانلود شد', 'success');
        });
        document.getElementById('importJsonBtn')?.addEventListener('click', importJsonWords);
        document.getElementById('validateJsonBtn')?.addEventListener('click', validateJson);
        document.getElementById('clearJsonBtn')?.addEventListener('click', () => {
            document.getElementById('jsonInput').value = '';
            document.getElementById('jsonPreview').innerHTML = '';
        });
        document.getElementById('exportLessonBtn')?.addEventListener('click', exportLesson);
        document.getElementById('exportBadBtn')?.addEventListener('click', exportBad);
        document.getElementById('exportHeartBtn')?.addEventListener('click', exportHeart);
        document.getElementById('exportStarBtn')?.addEventListener('click', exportStar);
        document.getElementById('exportFireBtn')?.addEventListener('click', exportFire);
        document.getElementById('exportAllBtn')?.addEventListener('click', () => {
            exportData(state, `german-vocab-backup-${new Date().toISOString().slice(0, 10)}.json`);
            toast('دانلود شد', 'success');
        });
        document.getElementById('backupAllBtn')?.addEventListener('click', () => {
            exportData(state, `german-vocab-backup-${new Date().toISOString().slice(0, 10)}.json`);
            toast('دانلود شد', 'success');
        });
        document.getElementById('resetBtn')?.addEventListener('click', async () => {
            if (!(await appConfirm('همه داده‌ها ریست بشن؟'))) return;
            try { localStorage.removeItem(STORAGE_KEY); } catch (e) { }
            LEGACY_KEYS.forEach(k => { try { localStorage.removeItem(k); } catch (e) { } });
            state = defaultData();
            save(); renderAll();
            toast('ریست شد', 'success');
        });

        // delete book
        document.getElementById('cancelDeleteBookBtn')?.addEventListener('click', () => {
            document.getElementById('modalDeleteBook').classList.remove('active');
            document.body.classList.remove('locked');
        });
        document.getElementById('delBookConfirmInput')?.addEventListener('input', () => {
            const b = getBook(); if (!b) return;
            document.getElementById('confirmDeleteBookBtn').disabled = document.getElementById('delBookConfirmInput').value.trim() !== b.name;
        });
        document.getElementById('confirmDeleteBookBtn')?.addEventListener('click', () => {
            const b = getBook(); if (!b) return;
            if (document.getElementById('delBookConfirmInput').value.trim() !== b.name) { toast('نام مطابقت ندارد', 'error'); return; }
            state.books = state.books.filter(x => x.id !== b.id);
            state.activeBookId = state.books[0]?.id || null;
            state.activeLessonId = getBook()?.lessons[0]?.id || null;
            save();
            document.getElementById('modalDeleteBook').classList.remove('active');
            document.body.classList.remove('locked');
            if (!state.books.length) showBookLibrary();
            else { renderAll(); populateLessonTargets(); }
            toast('حذف شد', 'success');
        });

        // close modals
        document.querySelectorAll('.modal-overlay').forEach(m => {
            m.addEventListener('click', e => {
                if (e.target === m) { m.classList.remove('active'); document.body.classList.remove('locked'); }
            });
        });
        document.getElementById('wordViewModal')?.addEventListener('click', e => {
            if (e.target === e.currentTarget) { e.currentTarget.classList.remove('active'); document.body.classList.remove('locked'); }
        });
        document.getElementById('wordEditModal')?.addEventListener('click', e => {
            if (e.target === e.currentTarget) { e.currentTarget.classList.remove('active'); document.body.classList.remove('locked'); }
        });
        document.getElementById('closeGrammarExplainBtn')?.addEventListener('click', () => {
            document.getElementById('modalGrammarExplain').classList.remove('active');
            syncBodyScrollLock();
        });
        document.getElementById('modalGrammarExplain')?.addEventListener('click', e => {
            if (e.target === e.currentTarget) {
                e.currentTarget.classList.remove('active');
                syncBodyScrollLock();
            }
        });

        // book/lesson save
        document.getElementById('cancelBookBtn')?.addEventListener('click', () => {
            document.getElementById('modalBook').classList.remove('active');
            document.body.classList.remove('locked');
            editingBookId = null;
        });
        document.getElementById('cancelLessonBtn')?.addEventListener('click', () => {
            document.getElementById('modalLesson').classList.remove('active');
            document.body.classList.remove('locked');
            delete document.getElementById('saveLessonBtn').dataset.editId;
        });
        document.getElementById('saveBookBtn')?.addEventListener('click', () => {
            const name = document.getElementById('bookNameInput').value.trim();
            const level = document.getElementById('bookLevelInput').value;
            const coverImage = safeImageSrc(document.getElementById('bookCoverInput').value.trim());
            if (!name) { toast('نام لازمه', 'error'); return; }
            if (editingBookId) {
                const book = state.books.find(b => b.id === editingBookId);
                if (!book) return;
                book.name = name; book.level = level; book.coverImage = coverImage;
                save();
                document.getElementById('modalBook').classList.remove('active');
                document.body.classList.remove('locked');
                editingBookId = null;
                renderBookLibrary();
                toast('✅ ویرایش شد', 'success');
            } else {
                const nb = { id: uid(), name, level, coverImage, lessons: [] };
                ensureSampleLesson(nb);
                state.books.push(nb);
                state.activeBookId = nb.id;
                state.activeLessonId = nb.lessons[0].id;
                save();
                document.getElementById('modalBook').classList.remove('active');
                document.body.classList.remove('locked');
                renderBookLibrary();
                toast('✅ اضافه شد', 'success');
            }
        });

        document.getElementById('saveLessonBtn')?.addEventListener('click', () => {
            const title = document.getElementById('lessonTitleInput').value.trim();
            if (!title) { toast('عنوان لازمه', 'error'); return; }
            const b = getBook(); if (!b) return;
            const saveBtn = document.getElementById('saveLessonBtn');
            const editId = saveBtn.dataset.editId;
            if (editId) {
                const target = b.lessons.find(x => x.id === editId);
                if (!target || target.isSample) return;
                target.title = title;
                save();
                delete saveBtn.dataset.editId;
                document.getElementById('modalLesson').classList.remove('active');
                document.body.classList.remove('locked');
                renderAll(); populateLessonTargets();
                toast('✅ ویرایش شد', 'success');
                return;
            }
            const nl = { id: uid(), title, words: [], stories: [], grammar: [], letters: [], dialogues: [], chats: [], verbs: [], videos: [], audioCollections: [], isSample: false };
            b.lessons.push(nl);
            state.activeLessonId = nl.id;
            save();
            document.getElementById('modalLesson').classList.remove('active');
            document.body.classList.remove('locked');
            renderAll(); populateLessonTargets();
            toast('✅ درس اضافه شد', 'success');
        });
        document.getElementById('lessonTitleInput')?.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); document.getElementById('saveLessonBtn').click(); }
        });

        // library
        document.getElementById('libraryAddBookBtn')?.addEventListener('click', openBookModal);
        document.getElementById('libraryImportBtn')?.addEventListener('click', openLibraryImportModal);
        document.getElementById('backToLibraryBtn')?.addEventListener('click', showBookLibrary);
        document.getElementById('changeBookBtn')?.addEventListener('click', openBookPicker);
        document.getElementById('globalSearchBtn')?.addEventListener('click', openGlobalSearch);
        document.getElementById('closeGlobalSearchBtn')?.addEventListener('click', closeGlobalSearch);
        document.getElementById('globalSearchInput')?.addEventListener('input', e => searchAllWords(e.target.value));
        document.getElementById('closeBookPickerBtn')?.addEventListener('click', closeBookPicker);
        document.getElementById('bookPickerAddBtn')?.addEventListener('click', () => { closeBookPicker(); openBookModal(); });
        document.getElementById('bookPickerImportBtn')?.addEventListener('click', () => { closeBookPicker(); openLibraryImportModal(); });
        document.getElementById('cancelLibraryImportBtn')?.addEventListener('click', closeLibraryImportModal);

        // lib import
        document.getElementById('libImportFileCard')?.addEventListener('click', () => document.getElementById('libImportFileInput').click());
        document.getElementById('libImportFileInput')?.addEventListener('change', e => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = ev => {
                try {
                    const data = JSON.parse(ev.target.result);
                    processLibraryImportData(data, file.name);
                } catch (err) { toast('❌ ' + err.message, 'error'); }
            };
            reader.readAsText(file);
            e.target.value = '';
        });
        document.getElementById('libImportUrlCard')?.addEventListener('click', () => {
            document.getElementById('libImportUrlBox').classList.remove('hidden');
            document.getElementById('libImportPasteBox').classList.add('hidden');
        });
        document.getElementById('libImportUrlFetchBtn')?.addEventListener('click', () => {
            const url = document.getElementById('libImportUrlInput').value.trim();
            const status = document.getElementById('libImportUrlStatus');
            if (!url) { status.innerHTML = `<div style="color:var(--danger);">آدرس لازمه</div>`; return; }
            status.innerHTML = `<div style="color:var(--info);">⏳...</div>`;
            if (!/^https?:\/\//i.test(url)) { status.innerHTML = `<div style="color:var(--danger);">❌ آدرس باید با http:// یا https:// شروع بشه</div>`; return; }
            const ctl = new AbortController();
            const timer = setTimeout(() => ctl.abort(), 15000);
            fetch(url, { signal: ctl.signal }).then(r => {
                clearTimeout(timer);
                if (!r.ok) throw new Error('پاسخ سرور: ' + r.status);
                return r.text();
            }).then(text => {
                try {
                    const data = JSON.parse(text);
                    processLibraryImportData(data, url.split('/').pop() || 'book.json');
                } catch (err) {
                    status.innerHTML = `<div style="color:var(--danger);">❌ ${esc(err.message)}</div>`;
                }
            }).catch(err => {
                clearTimeout(timer);
                const msg = err.name === 'AbortError' ? 'زمان اتصال تموم شد' : (err instanceof TypeError ? 'دریافت نشد (آدرس اشتباه است یا سرور اجازه‌ی دسترسی نمی‌ده). بهتره فایل رو دانلود کنی و از «انتخاب فایل» استفاده کنی.' : err.message);
                status.innerHTML = `<div style="color:var(--danger);">❌ ${esc(msg)}</div>`;
            });
        });
        document.getElementById('libImportUrlCancelBtn')?.addEventListener('click', () => document.getElementById('libImportUrlBox').classList.add('hidden'));
        document.getElementById('libImportPasteCard')?.addEventListener('click', () => {
            document.getElementById('libImportPasteBox').classList.remove('hidden');
            document.getElementById('libImportUrlBox').classList.add('hidden');
        });
        document.getElementById('libImportPasteAddBtn')?.addEventListener('click', () => {
            const raw = document.getElementById('libImportPasteInput').value.trim();
            const status = document.getElementById('libImportPasteStatus');
            if (!raw) { status.innerHTML = `<div style="color:var(--danger);">JSON خالیه</div>`; return; }
            try {
                const data = JSON.parse(raw);
                processLibraryImportData(data, 'pasted.json');
            } catch (e) { status.innerHTML = `<div style="color:var(--danger);">❌ ${esc(e.message)}</div>`; }
        });
        document.getElementById('libImportPasteCancelBtn')?.addEventListener('click', () => document.getElementById('libImportPasteBox').classList.add('hidden'));

        // import book
        document.getElementById('importAsNewBookBtn')?.addEventListener('click', chooseImportAsNewBook);
        document.getElementById('importAsReplaceBtn')?.addEventListener('click', chooseImportAsReplace);
        document.getElementById('cancelImportBookBtn')?.addEventListener('click', closeImportBookPopup);
        document.getElementById('confirmNewBookBtn')?.addEventListener('click', confirmNewBookFromImport);
        document.getElementById('cancelNewBookBtn')?.addEventListener('click', () => {
            document.getElementById('modalNewBookFromImport').classList.remove('active');
            document.body.classList.remove('locked');
            closeImportBookPopup();
        });
        document.getElementById('confirmReplaceBookBtn')?.addEventListener('click', confirmReplaceBook);
        document.getElementById('cancelReplaceBookBtn')?.addEventListener('click', () => {
            document.getElementById('modalReplaceTargetBook').classList.remove('active');
            document.body.classList.remove('locked');
            closeImportBookPopup();
        });

        // favorites
        document.querySelectorAll('[data-fav-level]').forEach(btn => {
            btn.addEventListener('click', () => {
                currentFavLevel = btn.dataset.favLevel;
                try { localStorage.setItem(FAV_LEVEL_KEY, currentFavLevel); } catch (e) { }
                renderFavoritesTab();
            });
        });
        document.querySelectorAll('[data-fav-type]').forEach(btn => {
            btn.addEventListener('click', () => {
                currentFavType = btn.dataset.favType;
                try { localStorage.setItem(FAV_TYPE_KEY, currentFavType); } catch (e) { }
                renderFavoritesTab();
            });
        });
        document.getElementById('favSearch')?.addEventListener('input', () => renderFavoritesTab());
        document.getElementById('favLessonFilter')?.addEventListener('change', () => renderFavoritesTab());
        document.getElementById('favPracticeBtn')?.addEventListener('click', () => {
            if (!practice.active) startPractice(currentFavLevel);
        });
        document.getElementById('favExportBtn')?.addEventListener('click', () => {
            if (currentFavLevel === 'heart') exportHeart();
            else if (currentFavLevel === 'star') exportStar();
            else exportFire();
        });

        // videos sub tabs
        document.querySelectorAll('[data-video-tab]').forEach(btn => {
            btn.addEventListener('click', () => switchVideoSubTab(btn.dataset.videoTab));
        });
        document.querySelectorAll('[data-goto-video-tab]').forEach(btn => {
            btn.addEventListener('click', () => switchVideoSubTab(btn.dataset.gotoVideoTab));
        });
        document.getElementById('addVideoCollectionBtn')?.addEventListener('click', () => openMediaCollectionModal('video', null));
        document.getElementById('addVideoCollectionBtn2')?.addEventListener('click', () => openMediaCollectionModal('video', null));
        document.getElementById('addSingleVideoBtn')?.addEventListener('click', () => openMediaEpisodeModal('video', null, null));
        document.getElementById('addSingleVideoBtn2')?.addEventListener('click', () => openMediaEpisodeModal('video', null, null));
        document.getElementById('addVideoPlaylistBtn')?.addEventListener('click', () => openPlaylistModal(null));

        // audios sub tabs
        document.querySelectorAll('[data-audio-tab]').forEach(btn => {
            btn.addEventListener('click', () => switchAudioSubTab(btn.dataset.audioTab));
        });
        document.querySelectorAll('[data-goto-audio-tab]').forEach(btn => {
            btn.addEventListener('click', () => switchAudioSubTab(btn.dataset.gotoAudioTab));
        });
        document.getElementById('addAudioCollectionBtn')?.addEventListener('click', () => openMediaCollectionModal('audio', null));
        document.getElementById('addAudioCollectionBtn2')?.addEventListener('click', () => openMediaCollectionModal('audio', null));
        document.getElementById('addSingleAudioBtn')?.addEventListener('click', () => openMediaEpisodeModal('audio', null, null));
        document.getElementById('addAudioPlaylistBtn')?.addEventListener('click', () => openPlaylistModal(null));
        document.getElementById('audioAllSearch')?.addEventListener('input', renderAudiosHome);
        document.getElementById('audioAllSort')?.addEventListener('change', renderAudiosHome);

        // fire audios list
        document.getElementById('fireAudiosListBtn')?.addEventListener('click', () => {
            const list = document.getElementById('fireAudiosListBox');
            if (!list) return;
            const fireAudios = getAllFireAudios();
            if (!fireAudios.length) {
                list.innerHTML = '<div class="empty">آدیو 🔥 نداری</div>';
            } else {
                list.innerHTML = fireAudios.map(a => `
          <div class="media-episode-row is-fire" data-fire-audio-open="${esc(a.id)}" data-collection-id="${esc(a._collectionId)}">
            <div class="media-episode-info">
              <div class="media-episode-title">${esc(a.title)}</div>
              <div class="media-episode-meta">${esc(a._collectionTitle)}</div>
            </div>
            <button class="btn btn-sm btn-primary">▶</button>
          </div>
        `).join('');
                list.querySelectorAll('[data-fire-audio-open]').forEach(el => {
                    el.addEventListener('click', () => {
                        document.getElementById('modalFireAudiosList').classList.remove('active');
                        document.body.classList.remove('locked');
                        playAudioEpisode(el.dataset.fireAudioOpen, el.dataset.collectionId);
                    });
                });
            }
            document.getElementById('modalFireAudiosList').classList.add('active');
            document.body.classList.add('locked');
        });
        document.getElementById('closeFireAudiosListBtn')?.addEventListener('click', () => {
            document.getElementById('modalFireAudiosList').classList.remove('active');
            document.body.classList.remove('locked');
        });

        // playlists
        document.getElementById('addPlaylistBtn')?.addEventListener('click', () => openPlaylistModal(null));
        document.querySelectorAll('[data-pl-filter]').forEach(btn => {
            btn.addEventListener('click', () => switchPlaylistFilter(btn.dataset.plFilter));
        });
        document.getElementById('exportAllPlaylistsBtn')?.addEventListener('click', () => {
            exportData(state.playlists || [], `playlists-${Date.now()}.json`);
            toast('دانلود شد', 'success');
        });
        document.getElementById('savePlaylistBtn')?.addEventListener('click', savePlaylist);
        document.getElementById('cancelPlaylistBtn')?.addEventListener('click', () => {
            document.getElementById('modalPlaylist').classList.remove('active');
            document.body.classList.remove('locked');
        });

        // add to playlist
        document.getElementById('createPlaylistFromModal')?.addEventListener('click', () => {
            const name = document.getElementById('newPlaylistNameFromModal').value.trim();
            if (!name) { toast('نام لازمه', 'error'); return; }
            if (!Array.isArray(state.playlists)) state.playlists = [];
            state.playlists.push({ id: uid(), name, mediaType: 'mixed', coverImage: '', coverColor: '#a855f7', items: [] });
            save();
            document.getElementById('newPlaylistNameFromModal').value = '';
            const item = JSON.parse(document.getElementById('modalAddToPlaylist').dataset.pendingItem || '{}');
            openAddToPlaylistModal(item);
            toast('✅ ساخته شد', 'success');
        });
        document.getElementById('confirmAddToPlaylistBtn')?.addEventListener('click', () => {
            const modal = document.getElementById('modalAddToPlaylist');
            const item = JSON.parse(modal.dataset.pendingItem || '{}');
            const checks = document.querySelectorAll('.playlist-check:checked');
            const selectedIds = Array.from(checks).map(c => c.value);
            selectedIds.forEach(pid => {
                const p = getPlaylist(pid);
                if (!p) return;
                p.items.push({
                    id: uid(),
                    mediaType: item.mediaType || 'audio',
                    sourceType: 'episode',
                    title: item.title,
                    audioUrl: item.audioUrl || '',
                    videoUrl: item.videoUrl || '',
                    coverImage: item.coverImage || '',
                    duration: item.duration || '',
                    collectionId: item.collectionId || null,
                    episodeId: item.episodeId || null
                });
            });
            save();
            modal.classList.remove('active');
            document.body.classList.remove('locked');
            toast(`✅ به ${selectedIds.length} پلی‌لیست اضافه شد`, 'success');
        });
        document.getElementById('cancelAddToPlaylistBtn')?.addEventListener('click', () => {
            document.getElementById('modalAddToPlaylist').classList.remove('active');
            document.body.classList.remove('locked');
        });

        // media modals
        document.getElementById('saveMediaCollectionBtn')?.addEventListener('click', saveMediaCollection);
        document.getElementById('cancelMediaCollectionBtn')?.addEventListener('click', () => {
            document.getElementById('modalMediaCollection').classList.remove('active');
            document.body.classList.remove('locked');
        });
        document.getElementById('saveMediaEpisodeBtn')?.addEventListener('click', saveMediaEpisode);
        document.getElementById('cancelMediaEpisodeBtn')?.addEventListener('click', () => {
            document.getElementById('modalMediaEpisode').classList.remove('active');
            document.body.classList.remove('locked');
        });
        document.querySelectorAll('input[name="mediaSourceType"]').forEach(r => {
            r.addEventListener('change', () => {
                const urlBox = document.getElementById('mediaUrlBox');
                const uploadBox = document.getElementById('mediaUploadBox');
                if (r.value === 'url' && r.checked) {
                    urlBox?.classList.remove('hidden');
                    uploadBox?.classList.add('hidden');
                } else if (r.value === 'upload' && r.checked) {
                    urlBox?.classList.add('hidden');
                    uploadBox?.classList.remove('hidden');
                }
            });
        });
        document.getElementById('addDialogueLineBtn')?.addEventListener('click', addDialogueLine);
        document.getElementById('closeDialogueModalBtn')?.addEventListener('click', () => {
            document.getElementById('modalDialogue').classList.remove('active');
            document.body.classList.remove('locked');
        });

        // admin tabs
        document.querySelectorAll('.admin-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                document.querySelectorAll('.admin-panel').forEach(p => p.classList.add('hidden'));
                const target = btn.dataset.adminTab;
                const panelMap = { videos: 'adminVideosPanel', audios: 'adminAudiosPanel', playlists: 'adminPlaylistsPanel', export: 'adminExportPanel' };
                const panel = document.getElementById(panelMap[target]);
                if (panel) panel.classList.remove('hidden');
                if (target === 'export') {
                    const out = document.getElementById('adminJsonOutput');
                    if (out) out.value = JSON.stringify(state, null, 2);
                }
            });
        });
        document.getElementById('adminAddVideoCollectionBtn')?.addEventListener('click', () => openMediaCollectionModal('video', null));
        document.getElementById('adminAddSingleVideoBtn')?.addEventListener('click', () => openMediaEpisodeModal('video', null, null));
        document.getElementById('adminAddAudioCollectionBtn')?.addEventListener('click', () => openMediaCollectionModal('audio', null));
        document.getElementById('adminAddSingleAudioBtn')?.addEventListener('click', () => openMediaEpisodeModal('audio', null, null));
        document.getElementById('adminAddPlaylistBtn')?.addEventListener('click', () => openPlaylistModal(null));
        document.getElementById('adminExportVideosBtn')?.addEventListener('click', () => {
            const l = getLesson();
            if (!l) return;
            exportData(l.videos || [], `videos-${l.title}-${Date.now()}.json`);
        });
        document.getElementById('adminExportAudiosBtn')?.addEventListener('click', () => {
            const l = getLesson();
            if (!l) return;
            exportData(l.audioCollections || [], `audios-${l.title}-${Date.now()}.json`);
        });
        document.getElementById('adminExportPlaylistsBtn')?.addEventListener('click', () => {
            exportData(state.playlists || [], `playlists-${Date.now()}.json`);
        });
        document.getElementById('adminExportAllBtn')?.addEventListener('click', () => {
            exportData(state, `german-vocab-backup-${new Date().toISOString().slice(0, 10)}.json`);
            toast('دانلود شد', 'success');
        });
        document.getElementById('adminExportLessonBtn')?.addEventListener('click', exportLesson);
        document.getElementById('adminExportBookBtn')?.addEventListener('click', exportBook);
        document.getElementById('adminCopyJsonBtn')?.addEventListener('click', () => {
            const out = document.getElementById('adminJsonOutput');
            if (out) {
                out.select();
                document.execCommand('copy');
                toast('📋 کپی شد', 'success');
            }
        });

        // setup
        setupFileDropZone();
        setupTouchDragForLessons();
        setupStickyPlayerEvents();
        setupFAB();

        // keyboard
        document.addEventListener('keydown', e => {
            const target = e.target;
            const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active'));
                document.getElementById('storyReaderModal')?.classList.remove('active');
                document.getElementById('wordViewModal')?.classList.remove('active');
                document.getElementById('wordEditModal')?.classList.remove('active');
                document.getElementById('wordTooltipModal')?.classList.remove('active');
                if (practice.active) exitPractice();
                if (document.body.classList.contains('practice-theater')) exitTheaterMode();
                document.getElementById('practiceFolderMenu')?.classList.add('hidden');
                closeFABPanel();
                document.body.classList.remove('locked');
            }
            if (e.key === ' ' && practice.active && !isTyping) {
                e.preventDefault();
                const inner = document.getElementById('flashcardInner');
                if (!inner) return;
                inner.classList.toggle('flipped');
                if (inner.classList.contains('flipped')) {
                    if (window.speechSynthesis) window.speechSynthesis.cancel();
                    if (currentAudio) { try { currentAudio.pause(); } catch (e) { } currentAudio = null; }
                }
            }
        });
        bindCustomFoldersEvents();
        bindVocabSeqPlayerEvents();
        // Global delegated fallback so any dashed lesson word anywhere opens its word card popup
        if (!window._globalClickableWordBound) {
            window._globalClickableWordBound = true;
            document.addEventListener('click', e => {
                const el = e.target && e.target.closest ? e.target.closest('.clickable-word') : null;
                if (!el || el._wired) return;
                e.stopPropagation();
                e.preventDefault();
                showWordTooltip(el.dataset.clickWord, el.dataset.lessonId, el.dataset.isActive === 'true', el.dataset.wordId);
            });
        }
    }

    // ═══════════════════════════════════════════════════════════════════
    // INIT
    // ═══════════════════════════════════════════════════════════════════
    function init() {
        hoistModals();
        applyTheme(currentTheme);
        applyFabEnabled(fabEnabled);
        state = load();
        // این سه مسیر اصلی نباید به‌خاطر تنظیمات قدیمی منوی شناور پنهان بمانند.
        const previousHiddenFabItems = fabHiddenItems.length;
        fabHiddenItems = fabHiddenItems.filter(key => !FAB_REQUIRED_ITEMS.includes(key));
        if (fabHiddenItems.length !== previousHiddenFabItems) {
            try { localStorage.setItem(FAB_HIDDEN_KEY, JSON.stringify(fabHiddenItems)); } catch (e) { }
        }
        if (!state.lastLessonByBook) state.lastLessonByBook = {};
        if (!Array.isArray(state.quizHistory)) state.quizHistory = [];
        if (!Array.isArray(state.articleHistory)) state.articleHistory = [];
        if (!Array.isArray(state.playlists)) state.playlists = [];
        if (!Array.isArray(state.reviewLog)) state.reviewLog = [];

        if (!state.activeBookId && state.books.length) state.activeBookId = state.books[0].id;
        const b = getBook();
        if (b && b.lessons.length) {
            const saved = state.lastLessonByBook[state.activeBookId];
            if (saved && b.lessons.find(l => l.id === saved)) state.activeLessonId = saved;
            else if (!state.activeLessonId || !b.lessons.find(l => l.id === state.activeLessonId)) state.activeLessonId = b.lessons[0].id;
        }

        state.books.forEach(bk => {
            if (!Array.isArray(bk.lessons) || !bk.lessons.length) ensureSampleLesson(bk);
            const samples = bk.lessons.filter(l => l.isSample);
            if (samples.length > 1) {
                const firstSample = samples[0];
                bk.lessons = bk.lessons.filter(l => !l.isSample || l === firstSample);
            }
            bk.lessons.forEach(l => {
                if (!Array.isArray(l.words)) l.words = [];
                if (!Array.isArray(l.stories)) l.stories = [];
                if (!Array.isArray(l.letters)) l.letters = [];
                l.letters.forEach(letter => {
                    if (!letter || typeof letter !== 'object') return;
                    const titleStr = String(letter.title || '');
                    const topicStr = String(letter.topic || '');
                    const isInformal = /informell/i.test(titleStr) || /غیررسمی/.test(titleStr) || /غیررسمی/.test(topicStr);
                    if (isInformal) {
                        letter.type = 'letter-informal';
                    } else if (letter.id === 'letter-l8-formal' || /\bformelle\s+e-?mail/i.test(titleStr)) {
                        letter.type = 'letter-formal';
                    } else if (letter.type === 'formal' || letter.type === 'letter-formal') {
                        letter.type = 'letter-formal';
                    } else if (letter.type === 'informal' || letter.type === 'letter-informal') {
                        letter.type = 'letter-informal';
                    }
                });

                // نامه‌هایی که نسخه‌های قبلی داخل آرایه stories ذخیره کرده‌اند
                // به آرایه letters منتقل می‌شوند تا فیلتر «نامه رسمی» آن‌ها را نمایش دهد.
                const legacyLetters = l.stories.filter(item =>
                    item && (item.type === 'letter-formal' || item.type === 'letter-informal' || item.type === 'formal' || item.type === 'informal')
                );
                if (legacyLetters.length) {
                    legacyLetters.forEach(item => {
                        if (l.letters.some(letter => letter.id === item.id)) return;
                        const lines = Array.isArray(item.sentences) ? item.sentences : (Array.isArray(item.lines) ? item.lines : []);
                        l.letters.push({
                            id: item.id || uid(),
                            title: item.title || item.name || 'نامه',
                            type: (item.type === 'formal' || item.type === 'letter-formal') ? 'letter-formal' : 'letter-informal',
                            audio: item.audio || item.audioUrl || '',
                            coverImage: item.coverImage || item.cover || '',
                            coverColor: item.coverColor || '#6366f1',
                            de: item.de || item.german || lines.map(line => line.de || line.german || '').filter(Boolean).join('\n'),
                            fa: item.fa || item.persian || lines.map(line => line.fa || line.persian || line.translation || '').filter(Boolean).join('\n'),
                            wordIds: Array.isArray(item.wordIds) ? item.wordIds : [],
                            grammarIds: Array.isArray(item.grammarIds) ? item.grammarIds : []
                        });
                    });
                    l.stories = l.stories.filter(item => !legacyLetters.includes(item));
                }

                if (!Array.isArray(l.grammar)) l.grammar = [];
                if (!Array.isArray(l.dialogues)) l.dialogues = [];
                if (!Array.isArray(l.chats)) l.chats = [];
                if (!Array.isArray(l.verbs)) l.verbs = [];
                if (!Array.isArray(l.videos)) l.videos = [];
                if (!Array.isArray(l.audioCollections)) l.audioCollections = [];
                if (!Array.isArray(l.exercises)) l.exercises = [];
                l.words.forEach(w => {
                    w.status = normalizeStatus(w);
                    if (!Array.isArray(w.notes)) w.notes = [];
                    if (!Array.isArray(w.synonyms)) w.synonyms = [];
                    if (!Array.isArray(w.related)) w.related = [];
                    if (!Array.isArray(w.extraExamples)) w.extraExamples = [];
                    if (!Array.isArray(w.collocations)) w.collocations = [];
                    if (!Array.isArray(w.commonMistakes)) w.commonMistakes = [];
                    if (!Array.isArray(w.contextExamples)) w.contextExamples = [];
                    if (!Array.isArray(w.videos)) w.videos = [];
                    if (!Array.isArray(w.audios)) w.audios = [];
                    if (!w.forms) w.forms = {};
                    if (typeof w.heart !== 'boolean') w.heart = false;
                    if (typeof w.star !== 'boolean') w.star = false;
                    if (typeof w.fire !== 'boolean') w.fire = false;
                    ensureSrs(w);
                });
            });
        });

        save();
        bindEvents();
        renderAll();
        populateLessonTargets();
        updateAutoPlayUI();
        updateAutoPlayQuizUI();
        updateDirectionLabel();

        const activeBook = getBook();
        if (activeBook && state.activeLessonId && activeBook.lessons.find(l => l.id === state.activeLessonId)) {
            showMainApp();
        } else {
            showBookLibrary();
        }
        if (recoveredFromCorrupt) {
            setTimeout(() => toast('⚠️ داده‌های ذخیره‌شده خراب بود؛ یک نسخه‌ی پشتیبان از اون نگه داشته شد.', 'warning'), 600);
        }
        bootstrapDefaultBookJson();
    }

    function _copyRichAnalysis(target, source) {
        if (!target || !source || !sentenceHasRichGrammar(source)) return false;
        if (sentenceHasRichGrammar(target)) return false;
        target.wordByWord = Array.isArray(source.wordByWord) ? source.wordByWord : [];
        target.structure = source.structure || null;
        target.grammarPoints = Array.isArray(source.grammarPoints) ? source.grammarPoints : [];
        target.grammarLevel = source.grammarLevel || null;
        target.lessonIntroduced = source.lessonIntroduced || null;
        return true;
    }

    function _mergeRichAnalysesIntoExistingBook(localBook, freshBook) {
        if (!localBook || !freshBook || !Array.isArray(freshBook.lessons)) return 0;
        let updated = 0;
        const freshByNormDe = new Map();
        const freshLettersById = new Map();
        const freshChatsById = new Map();
        for (const fl of freshBook.lessons) {
            for (const s of _collectLessonAnalyzableSentences(fl)) {
                if (s && s.de && sentenceHasRichGrammar(s)) {
                    freshByNormDe.set(_normalizeSentenceMatchText(s.de), s);
                }
            }
            for (const lt of (fl.letters || [])) {
                if (lt && lt.id && Array.isArray(lt.sentences) && lt.sentences.length) {
                    freshLettersById.set(lt.id, lt.sentences);
                }
            }
            for (const ch of (fl.chats || [])) {
                if (ch && ch.id && Array.isArray(ch.lines) && ch.lines.length) {
                    freshChatsById.set(ch.id, ch);
                }
            }
        }
        for (const ll of (localBook.lessons || [])) {
            const freshLesson = freshBook.lessons.find(fl => fl.id === ll.id || fl.title === ll.title);
            for (const st of (ll.stories || [])) for (const s of (st.sentences || [])) {
                if (s && s.de && _copyRichAnalysis(s, freshByNormDe.get(_normalizeSentenceMatchText(s.de)))) updated++;
            }
            for (const dg of (ll.dialogues || [])) for (const s of (dg.lines || [])) {
                if (s && s.de && _copyRichAnalysis(s, freshByNormDe.get(_normalizeSentenceMatchText(s.de)))) updated++;
            }
            if (!Array.isArray(ll.chats)) ll.chats = [];
            for (const ch of ll.chats) {
                const firstId = ch.lines?.[0]?.id || '';
                const isOldGeneratedChat = Array.isArray(ch.lines) && ch.lines.length > 0 && /^ch-(l13-1|13-1)-(v2-)?\d+$/.test(firstId);
                if ((!Array.isArray(ch.lines) || !ch.lines.length || isOldGeneratedChat) && freshChatsById.has(ch.id)) {
                    const freshCh = freshChatsById.get(ch.id);
                    ch.lines = freshCh.lines;
                    if (freshCh.description) ch.description = freshCh.description;
                    updated++;
                }
                for (const s of (ch.lines || [])) {
                    if (s && s.de && _copyRichAnalysis(s, freshByNormDe.get(_normalizeSentenceMatchText(s.de)))) updated++;
                }
            }
            if (freshLesson && Array.isArray(freshLesson.chats)) {
                for (const fch of freshLesson.chats) {
                    if (fch && fch.id && Array.isArray(fch.lines) && fch.lines.length && !ll.chats.some(c => c.id === fch.id)) {
                        ll.chats.push(fch);
                        updated++;
                    }
                }
            }
            for (const g of (ll.grammar || [])) for (const s of (g.examples || [])) {
                if (s && s.de && _copyRichAnalysis(s, freshByNormDe.get(_normalizeSentenceMatchText(s.de)))) updated++;
            }
            for (const v of (ll.verbs || [])) for (const s of (v.examples || [])) {
                if (s && typeof s === 'object' && s.de && _copyRichAnalysis(s, freshByNormDe.get(_normalizeSentenceMatchText(s.de)))) updated++;
            }
            for (const w of (ll.words || [])) {
                if (w && w.ex && (!w.exAnalysis || !Array.isArray(w.exAnalysis.wordByWord) || !w.exAnalysis.wordByWord.length)) {
                    const hit = freshByNormDe.get(_normalizeSentenceMatchText(w.ex));
                    if (hit && sentenceHasRichGrammar(hit)) {
                        w.exAnalysis = {
                            wordByWord: hit.wordByWord,
                            structure: hit.structure || null,
                            grammarPoints: Array.isArray(hit.grammarPoints) ? hit.grammarPoints : [],
                            grammarLevel: hit.grammarLevel || null,
                            lessonIntroduced: hit.lessonIntroduced || null
                        };
                        updated++;
                    }
                }
            }
            for (const lt of (ll.letters || [])) {
                if ((!Array.isArray(lt.sentences) || !lt.sentences.some(sentenceHasRichGrammar)) && freshLettersById.has(lt.id)) {
                    lt.sentences = freshLettersById.get(lt.id);
                    updated++;
                }
            }
        }
        return updated;
    }

    async function bootstrapDefaultBookJson() {
        try {
            const res = await fetch('./json/Menschen-A1.2.json', { cache: 'no-cache' });
            if (!res.ok) return;
            const raw = await res.json();
            const book = normalizeBook(raw, 'Menschen');
            if (!book || !book.lessons || !book.lessons.length) return;

            const hasRealBook = state.books.some(bk =>
                (bk.lessons || []).some(l => !l.isSample && ((l.words && l.words.length) || (l.stories && l.stories.length) || (l.grammar && l.grammar.length) || (l.verbs && l.verbs.length)))
            );
            if (hasRealBook) {
                // Merge missing rich sentence analyses into existing cached book without overwriting user edits/progress
                let totalUpdated = 0;
                for (const bk of state.books) {
                    if (bk.id === book.id || (bk.name === book.name && bk.level === book.level)) {
                        totalUpdated += _mergeRichAnalysesIntoExistingBook(bk, book);
                    }
                }
                if (totalUpdated > 0) {
                    save();
                    renderAll();
                }
                return;
            }
            // جایگزین کردن فقط کتاب پیش‌فرض خالی تا هیچ داده‌ی کاربری از بین نرود
            const existingIdx = state.books.findIndex(bk => bk.id === book.id || (bk.name === book.name && bk.level === book.level));
            if (existingIdx !== -1) state.books[existingIdx] = book;
            else if (state.books.length === 1 && state.books[0].lessons.every(l => l.isSample)) state.books[0] = book;
            else state.books.push(book);
            const firstRealLesson = book.lessons.find(l => !l.isSample) || book.lessons[0];
            state.activeBookId = book.id;
            state.activeLessonId = firstRealLesson.id;
            save();
            renderAll();
            populateLessonTargets();
            showMainApp();
        } catch (err) {
            console.warn('Auto-load default JSON skipped:', err);
        }
    }


    // ═══════════════════════════════════════════════════════════════════
    // UX / ACCESSIBILITY HELPERS
    // ═══════════════════════════════════════════════════════════════════
    // پاپ‌آپ‌ها باید مستقیم داخل body باشن؛ اگه داخل #mainApp بمونن، وقتی کتابخانه باز است (mainApp مخفی) دیده نمی‌شن.
    function hoistModals() {
        document.querySelectorAll('.modal-overlay').forEach(m => {
            if (m.parentElement !== document.body) document.body.appendChild(m);
            const box = m.querySelector('.modal-box');
            if (box && !box.hasAttribute('role')) {
                box.setAttribute('role', 'dialog');
                box.setAttribute('aria-modal', 'true');
                const h = box.querySelector('h3,h2');
                if (h) {
                    if (!h.id) h.id = (m.id || 'modal') + '-title';
                    box.setAttribute('aria-labelledby', h.id);
                }
            }
        });
    }

    // جایگزین confirm() مرورگر: Promise<boolean>
    function appConfirm(message, okText) {
        return new Promise(resolve => {
            const opener = document.activeElement;
            const ov = document.createElement('div');
            ov.className = 'modal-overlay active app-confirm';
            ov.innerHTML = `<div class="modal-box" role="alertdialog" aria-modal="true" aria-label="تأیید">
                <p class="app-confirm-msg"></p>
                <div class="modal-actions" style="display:flex;gap:8px;margin-top:14px;">
                    <button type="button" class="btn" data-c="no" style="flex:1">انصراف</button>
                    <button type="button" class="btn btn-danger" data-c="yes" style="flex:1"></button>
                </div></div>`;
            ov.querySelector('.app-confirm-msg').textContent = message;
            ov.querySelector('[data-c="yes"]').textContent = okText || 'تأیید';
            const done = v => {
                document.removeEventListener('keydown', onKey, true);
                ov.remove();
                if (!document.querySelector('.modal-overlay.active')) document.body.classList.remove('locked');
                if (opener && opener.focus && document.contains(opener)) { try { opener.focus(); } catch (e) { } }
                resolve(v);
            };
            const onKey = e => {
                if (e.key === 'Escape') { e.stopPropagation(); done(false); }
                else if (e.key === 'Tab') {
                    const f = [...ov.querySelectorAll('button')];
                    const i = f.indexOf(document.activeElement);
                    e.preventDefault();
                    f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
                }
            };
            ov.addEventListener('click', e => {
                if (e.target === ov) done(false);
                const b = e.target.closest('[data-c]');
                if (b) done(b.dataset.c === 'yes');
            });
            document.addEventListener('keydown', onKey, true);
            document.body.appendChild(ov);
            document.body.classList.add('locked');
            ov.querySelector('[data-c="no"]').focus();
        });
    }

    let lastGlobalErrorToast = 0;
    function reportUnexpectedError(err) {
        console.error(err);
        const now = Date.now();
        if (now - lastGlobalErrorToast > 5000) {
            lastGlobalErrorToast = now;
            try { toast('⚠️ یک خطای غیرمنتظره رخ داد. اگه تکرار شد صفحه رو دوباره باز کن.', 'error'); } catch (e) { }
        }
    }
    window.addEventListener('error', e => reportUnexpectedError(e.error || e.message));
    window.addEventListener('unhandledrejection', e => reportUnexpectedError(e.reason));

    // فوکوس داخل پاپ‌آپ بمونه + بعد از بسته شدن به دکمه‌ی بازکننده برگرده
    document.addEventListener('keydown', e => {
        if (e.key !== 'Tab') return;
        const open = [...document.querySelectorAll('.modal-overlay.active')].pop();
        if (!open || open.classList.contains('app-confirm')) return;
        const f = [...open.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')]
            .filter(el => !el.disabled && el.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (!open.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    function watchModalFocus() {
        const openers = new WeakMap();
        const mo = new MutationObserver(list => list.forEach(r => {
            const m = r.target;
            if (!m.classList || !m.classList.contains('modal-overlay') || m.classList.contains('app-confirm')) return;
            const was = (r.oldValue || '').split(/\s+/).includes('active');
            const now = m.classList.contains('active');
            if (now && !was) {
                openers.set(m, document.activeElement);
                const box = m.querySelector('.modal-box');
                if (box) { box.setAttribute('tabindex', '-1'); setTimeout(() => { if (m.classList.contains('active') && !m.contains(document.activeElement)) { try { box.focus({ preventScroll: true }); } catch (e) { } } }, 30); }
            }
            if (!now && was) {
                const o = openers.get(m);
                if (o && o.focus && document.contains(o)) { try { o.focus({ preventScroll: true }); } catch (e) { } }
            }
        }));
        document.querySelectorAll('.modal-overlay').forEach(m => mo.observe(m, { attributes: true, attributeFilter: ['class'], attributeOldValue: true }));
    }

    // نقش‌های ARIA برای تب‌ها + نام برای دکمه‌های آیکونی
    function setupA11y() {
        const tabs = [...document.querySelectorAll('[data-tab]')];
        if (tabs.length) {
            const list = tabs[0].parentElement;
            if (list) { list.setAttribute('role', 'tablist'); }
            const sync = () => tabs.forEach(t => {
                t.setAttribute('role', 'tab');
                t.setAttribute('aria-selected', t.classList.contains('active') ? 'true' : 'false');
                const pane = document.getElementById('tab-' + t.dataset.tab);
                if (pane) { pane.setAttribute('role', 'tabpanel'); }
            });
            sync();
            const mo = new MutationObserver(sync);
            tabs.forEach(t => mo.observe(t, { attributes: true, attributeFilter: ['class'] }));
        }
        let raf = 0;
        const label = () => {
            raf = 0;
            document.querySelectorAll('button:not([aria-label]),[role="button"]:not([aria-label])').forEach(b => {
                const t = b.getAttribute('title');
                if (t) b.setAttribute('aria-label', t);
            });
        };
        label();
        new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(label); })
            .observe(document.body, { childList: true, subtree: true });
    }

    // ═══════════════════════════════════════════════════════════════════
    // SERVICE WORKER
    // ═══════════════════════════════════════════════════════════════════
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./service-worker.js')
                .then(reg => { try { reg.update(); } catch (e) { } })
                .catch(err => console.warn('Service worker registration failed:', err));
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // CUSTOM FOLDERS & UNIVERSAL SAVE SHEET
    // ═══════════════════════════════════════════════════════════════════
    const CF_COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#f97316', '#ef4444', '#14b8a6', '#eab308'];

    let cfSelectedFolderId = null;
    let cfDetailTypeFilter = 'all';
    let cfEditingFolderId = null;
    let cfModalColor = '#6366f1';
    let cfSaveCtx = null;
    let cfSaveLimit = CF_CHUNK_SIZE;
    let cfHomeLimit = CF_CHUNK_SIZE;
    let cfBulkMode = false;
    const cfBulkSelectedIds = new Set();

    let fmFilterMode = 'all';
    let fmLimit = CF_CHUNK_SIZE;
    let fmBulkMode = false;
    const fmBulkSelectedIds = new Set();

    let baWordIds = [];
    let baPendingOps = new Map(); // folderId -> 'add' | 'remove'
    let baLimit = CF_CHUNK_SIZE;

    function normItemText(str) {
        return String(str || '').trim().replace(/\s+/g, ' ').toLowerCase();
    }

    function itemsMatch(a, b) {
        if (!a || !b) return false;
        if (a.type !== b.type) return false;
        if (a.refId && b.refId) return a.refId === b.refId;
        return normItemText(a.de) === normItemText(b.de);
    }

    function getFoldersContainingItem(item) {
        if (!item || (!item.de && !item.refId)) return [];
        return getCustomFolders().filter(f => Array.isArray(f.items) && f.items.some(it => itemsMatch(it, item)));
    }

    function getFolderCountForItem(item) {
        return getFoldersContainingItem(item).length;
    }

    function openSaveSheetForWord(w, onChange, ownerLesson) {
        if (!w) return;
        const lessonNow = ownerLesson || getLesson();
        const wordFull = getFullGermanWord(w);
        openSaveSheet({
            type: 'word',
            refId: w.id,
            bookId: state.activeBookId || '',
            lessonId: lessonNow ? lessonNow.id : '',
            lessonTitle: lessonNow ? lessonNow.title : '',
            source: 'لغت' + (lessonNow ? ' · ' + lessonNow.title : ''),
            de: wordFull,
            fa: w.fa || '',
            art: w.art || '',
            plural: w.plural || '',
            audio: w.audio || '',
            ex: w.ex || '',
            exMean: w.exMean || ''
        }, {
            wordObj: w,
            showMarks: true,
            showGrammar: false,
            onChange
        });
    }

    function toggleItemInCustomFolder(folderId, item) {
        const folder = getCustomFolder(folderId);
        if (!folder) return false;
        if (!Array.isArray(folder.items)) folder.items = [];
        const idx = folder.items.findIndex(it => itemsMatch(it, item));
        let added = false;
        if (idx >= 0) {
            folder.items.splice(idx, 1);
        } else {
            folder.items.unshift({
                id: 'fi-' + uid(),
                type: item.type || 'sentence',
                refId: item.refId || '',
                bookId: item.bookId || state.activeBookId || '',
                lessonId: item.lessonId || '',
                lessonTitle: item.lessonTitle || '',
                source: item.source || '',
                de: item.de || '',
                fa: item.fa || '',
                art: item.art || '',
                plural: item.plural || '',
                audio: item.audio || '',
                ex: item.ex || '',
                exMean: item.exMean || '',
                note: item.note || '',
                addedAt: Date.now()
            });
            added = true;
            // If this item lived in unsorted saved items, move it cleanly out of unsorted once filed into a folder
            if (Array.isArray(state.unsortedSavedItems) && state.unsortedSavedItems.length) {
                state.unsortedSavedItems = state.unsortedSavedItems.filter(u => !itemsMatch(u, item));
            }
        }
        save();
        return added;
    }

    function renderSaveSheetMarks() {
        const sec = document.getElementById('cfSaveMarksSection');
        if (!sec || !cfSaveCtx) return;
        const target = cfSaveCtx.sentenceObj || cfSaveCtx.wordObj;
        if (!cfSaveCtx.showMarks || !target) {
            sec.classList.add('hidden');
            return;
        }
        sec.classList.remove('hidden');
        const hb = document.getElementById('cfMarkHeart');
        const sb = document.getElementById('cfMarkStar');
        const fb = document.getElementById('cfMarkFire');
        if (hb) {
            hb.classList.toggle('active-heart', !!target.heart);
            hb.textContent = (target.heart ? '❤️' : '🤍') + ' موردعلاقه';
        }
        if (sb) {
            sb.classList.toggle('active-star', !!target.star);
            sb.textContent = (target.star ? '⭐' : '☆') + ' مهم';
        }
        if (fb) {
            fb.classList.toggle('active-fire', !!target.fire);
            fb.textContent = '🔥 خیلی مهم';
        }
    }

    function renderSaveSheetFolders() {
        const list = document.getElementById('cfSaveFoldersList');
        const moreWrap = document.getElementById('cfSaveLoadMore');
        if (!list || !cfSaveCtx) return;
        const q = (document.getElementById('cfSaveSearchInput')?.value || '').trim().toLowerCase();
        let folders = getCustomFolders();
        if (!folders.length) {
            list.innerHTML = `<div class="empty" style="padding:14px 10px;font-size:12px;">هنوز مجموعه‌ای نساختی — همین پایین یکی بساز تا فوری ذخیره بشه 👇</div>`;
            if (moreWrap) moreWrap.classList.add('hidden');
            return;
        }
        folders = sortCustomFolders(folders, 'pinned');
        if (q) folders = folders.filter(f => (f.name || '').toLowerCase().includes(q));
        if (!folders.length) {
            list.innerHTML = `<div class="empty" style="padding:14px 10px;font-size:12px;">پوشه‌ای با «${esc(q)}» پیدا نشد — پایین همین نام را بسازید.</div>`;
            if (moreWrap) moreWrap.classList.add('hidden');
            return;
        }
        const shown = folders.slice(0, cfSaveLimit);
        list.innerHTML = shown.map(f => {
            const checked = Array.isArray(f.items) && f.items.some(it => itemsMatch(it, cfSaveCtx.item));
            const color = safeCoverColor(f.color);
            const count = Array.isArray(f.items) ? f.items.length : 0;
            return `<div class="cf-picker-row ${checked ? 'checked' : ''}" data-pick-folder="${esc(f.id)}" style="--cf-color:${color};">
              <div class="cf-picker-row-info">
                <span class="cf-color-dot" style="--cf-color:${color};"></span>
                <span class="cf-picker-name">${f.pinned ? '📌 ' : ''}${esc(f.name)}</span>
              </div>
              <span class="cf-picker-count">${count} مورد</span>
              <span class="cf-picker-check">✓</span>
            </div>`;
        }).join('');
        if (moreWrap) {
            const rem = folders.length - shown.length;
            if (rem > 0) {
                moreWrap.classList.remove('hidden');
                moreWrap.innerHTML = `<button type="button" class="btn btn-sm" id="cfSaveLoadMoreBtn">نمایش بیشتر (${rem} پوشه دیگر)</button>`;
                moreWrap.querySelector('#cfSaveLoadMoreBtn')?.addEventListener('click', () => {
                    cfSaveLimit += CF_CHUNK_SIZE;
                    renderSaveSheetFolders();
                });
            } else {
                moreWrap.classList.add('hidden');
                moreWrap.innerHTML = '';
            }
        }
        list.querySelectorAll('[data-pick-folder]').forEach(row => {
            row.addEventListener('click', () => {
                const fid = row.dataset.pickFolder;
                const added = toggleItemInCustomFolder(fid, cfSaveCtx.item);
                const folder = getCustomFolder(fid);
                toast(added ? `🔖 در «${folder?.name || 'مجموعه'}» ذخیره شد` : `از «${folder?.name || 'مجموعه'}» حذف شد`, added ? 'success' : 'warning');
                renderSaveSheetFolders();
                if (typeof cfSaveCtx.onChange === 'function') cfSaveCtx.onChange();
                const cfTab = document.getElementById('tab-folders');
                if (cfTab && !cfTab.classList.contains('hidden')) renderFoldersTab();
            });
        });
    }

    function openSaveSheet(item, opts) {
        opts = opts || {};
        cfSaveCtx = {
            item,
            sentenceObj: opts.sentenceObj || null,
            wordObj: opts.wordObj || null,
            showGrammar: !!opts.showGrammar,
            showMarks: !!opts.showMarks,
            allowEditFa: !!opts.allowEditFa || !item.refId || !item.fa,
            onChange: opts.onChange || null
        };
        const modal = document.getElementById('modalSaveSheet');
        if (!modal) return;
        const typeLabel = item.type === 'word' ? 'لغت' : item.type === 'example' ? 'مثال' : 'جمله';
        document.getElementById('cfSaveSheetTitle').textContent = `🔖 ذخیره و دسته‌بندی ${typeLabel}`;
        document.getElementById('cfSavePreview').innerHTML = `
          <div class="cf-preview-de">${esc(item.de || '')}</div>
          ${item.fa ? `<div class="cf-preview-fa">${esc(item.fa)}</div>` : ''}
          ${item.source ? `<div class="cf-preview-src">📍 ${esc(item.source)}</div>` : ''}
        `;

        const editFaRow = document.getElementById('cfSaveEditFaRow');
        const faInput = document.getElementById('cfSaveFaInput');
        if (editFaRow && faInput) {
            editFaRow.classList.toggle('hidden', !cfSaveCtx.allowEditFa);
            faInput.value = item.fa || '';
            faInput.oninput = () => {
                if (!cfSaveCtx) return;
                cfSaveCtx.item.fa = faInput.value.trim();
                const faEl = document.querySelector('#cfSavePreview .cf-preview-fa');
                if (faEl) faEl.textContent = cfSaveCtx.item.fa;
            };
        }

        const quickEl = document.getElementById('cfSaveQuickActions');
        let quickHtml = `<button type="button" class="btn btn-sm" id="cfQuickSpeak">🔊 تلفظ</button>`;
        quickHtml += `<button type="button" class="btn btn-sm" id="cfQuickCopy">📋 کپی</button>`;
        if (cfSaveCtx.showGrammar) {
            quickHtml += `<button type="button" class="btn btn-sm btn-primary" id="cfQuickGrammar">📖 گرامر جمله</button>`;
        }
        quickEl.innerHTML = quickHtml;
        document.getElementById('cfQuickSpeak')?.addEventListener('click', () => speak(item.de, item.audio));
        document.getElementById('cfQuickCopy')?.addEventListener('click', () => {
            const txt = item.fa ? `${item.de}\n${item.fa}` : item.de;
            navigator.clipboard?.writeText(txt).then(() => toast('📋 کپی شد', 'success')).catch(() => toast('کپی ناموفق بود', 'warning'));
        });
        document.getElementById('cfQuickGrammar')?.addEventListener('click', () => {
            const ctx = cfSaveCtx;
            closeSaveSheet();
            openGrammarExplainModal(item.de, item.fa || '', ctx && ctx.sentenceObj, item.lessonId);
        });

        const nameInput = document.getElementById('cfQuickFolderName');
        if (nameInput) nameInput.value = '';
        const searchIn = document.getElementById('cfSaveSearchInput');
        if (searchIn) searchIn.value = '';
        cfSaveLimit = CF_CHUNK_SIZE;

        renderSaveSheetMarks();
        renderSaveSheetFolders();
        modal.classList.add('active');
        document.body.classList.add('locked');
    }

    function closeSaveSheet() {
        const modal = document.getElementById('modalSaveSheet');
        if (modal) modal.classList.remove('active');
        if (!document.querySelector('.modal-overlay.active, .story-reader-modal.active, .word-view-modal.active, .word-edit-modal.active, .word-tooltip-modal.active')) {
            document.body.classList.remove('locked');
        }
        cfSaveCtx = null;
    }

    function openCustomFolderModal(folderId) {
        cfEditingFolderId = folderId || null;
        const folder = folderId ? getCustomFolder(folderId) : null;
        document.getElementById('cfFolderModalTitle').textContent = folder ? 'ویرایش مجموعه' : 'مجموعه جدید';
        document.getElementById('cfFolderNameInput').value = folder ? folder.name : '';
        cfModalColor = folder ? safeCoverColor(folder.color) : CF_COLORS[getCustomFolders().length % CF_COLORS.length];
        document.getElementById('cfFolderColorInput').value = cfModalColor;

        const swatchBox = document.getElementById('cfColorSwatches');
        swatchBox.innerHTML = CF_COLORS.map(c => `<button type="button" class="cf-swatch ${c.toLowerCase() === cfModalColor.toLowerCase() ? 'active' : ''}" data-cf-color="${c}" style="background:${c};" aria-label="${c}"></button>`).join('');
        swatchBox.querySelectorAll('[data-cf-color]').forEach(btn => {
            btn.addEventListener('click', () => {
                cfModalColor = btn.dataset.cfColor;
                document.getElementById('cfFolderColorInput').value = cfModalColor;
                swatchBox.querySelectorAll('.cf-swatch').forEach(b => b.classList.toggle('active', b === btn));
            });
        });

        document.getElementById('modalCustomFolder').classList.add('active');
        document.body.classList.add('locked');
        setTimeout(() => document.getElementById('cfFolderNameInput')?.focus(), 40);
    }

    function closeCustomFolderModal() {
        document.getElementById('modalCustomFolder')?.classList.remove('active');
        if (!document.querySelector('.modal-overlay.active, .story-reader-modal.active, .word-view-modal.active, .word-edit-modal.active, .word-tooltip-modal.active')) {
            document.body.classList.remove('locked');
        }
        cfEditingFolderId = null;
    }

    function saveCustomFolderFromModal() {
        const name = (document.getElementById('cfFolderNameInput')?.value || '').trim();
        if (!name) { toast('لطفاً نام مجموعه را وارد کنید', 'warning'); return; }
        const color = safeCoverColor(document.getElementById('cfFolderColorInput')?.value || cfModalColor);
        if (cfEditingFolderId) {
            const f = getCustomFolder(cfEditingFolderId);
            if (f) {
                f.name = name;
                f.color = color;
            }
            toast('مجموعه ویرایش شد', 'success');
        } else {
            getCustomFolders().unshift({
                id: 'fld-' + uid(),
                name,
                color,
                createdAt: Date.now(),
                items: []
            });
            toast(`مجموعه «${name}» ساخته شد`, 'success');
        }
        save();
        closeCustomFolderModal();
        populateWordFolderFilters();
        renderWordTable();
        renderCards();
        document.querySelectorAll('.sentence-with-audio[data-sent-meta-key]').forEach(el => refreshSentenceBadgesInDOM(el.dataset.sentMetaKey));
        renderFoldersTab();
        if (document.getElementById('modalFolderManager')?.classList.contains('active')) renderFolderManagerModal();
    }

    // ─── Folder Manager / Picker Modal (1,000+ folders ready) ──────────
    function openFolderManagerModal() {
        const modal = document.getElementById('modalFolderManager');
        if (!modal) return;
        fmLimit = CF_CHUNK_SIZE;
        fmBulkMode = false;
        fmBulkSelectedIds.clear();
        const searchEl = document.getElementById('fmSearchInput');
        if (searchEl) searchEl.value = '';
        document.getElementById('fmSearchClear')?.classList.add('hidden');
        renderFolderManagerModal();
        modal.classList.add('active');
        document.body.classList.add('locked');
        setTimeout(() => searchEl?.focus(), 60);
    }

    function closeFolderManagerModal() {
        document.getElementById('modalFolderManager')?.classList.remove('active');
        syncBodyScrollLock();
    }

    function renderFolderManagerModal() {
        const list = document.getElementById('fmList');
        const meta = document.getElementById('fmMetaRow');
        const moreWrap = document.getElementById('fmLoadMoreWrap');
        const footer = document.getElementById('fmFooter');
        const bulkBtn = document.getElementById('fmBulkToggleBtn');
        if (!list) return;

        const allFolders = getCustomFolders();
        const idx = buildWordFolderIndex();
        const { countByFolder } = computeLessonWordCountsByFolder(getWords(), idx);
        const search = (document.getElementById('fmSearchInput')?.value || '').trim().toLowerCase();
        const sortMode = document.getElementById('fmSortSelect')?.value || 'pinned';

        if (bulkBtn) {
            bulkBtn.textContent = fmBulkMode ? '✓ پایان انتخاب' : '☑️ انتخاب چندتایی';
            bulkBtn.classList.toggle('btn-primary', fmBulkMode);
        }
        document.querySelectorAll('#fmFilterPills .fm-pill').forEach(p => {
            p.classList.toggle('active', p.dataset.fmFilter === fmFilterMode);
        });
        document.getElementById('fmSearchClear')?.classList.toggle('hidden', !search);

        let filtered = allFolders.filter(f => {
            if (fmFilterMode === 'pinned' && !f.pinned) return false;
            if (fmFilterMode === 'has-lesson' && !(countByFolder.get(f.id) || 0)) return false;
            if (fmFilterMode === 'empty' && Array.isArray(f.items) && f.items.length > 0) return false;
            if (search && !(f.name || '').toLowerCase().includes(search)) return false;
            return true;
        });
        filtered = sortCustomFolders(filtered, sortMode, countByFolder);

        const totalEl = document.getElementById('fmTitle');
        if (totalEl) totalEl.textContent = `🗂 مدیریت و انتخاب پوشه (${allFolders.length})`;

        if (meta) {
            meta.innerHTML = `
              <span>نمایش <strong>${Math.min(filtered.length, fmLimit)}</strong> از <strong>${filtered.length}</strong> پوشه${filtered.length !== allFolders.length ? ` (کل: ${allFolders.length})` : ''}</span>
              ${activeWordFolderFilter !== 'all' ? `<button type="button" class="fm-meta-reset" id="fmResetActiveFilter">نمایش همه لغات درس</button>` : ''}
            `;
            meta.querySelector('#fmResetActiveFilter')?.addEventListener('click', () => {
                activeWordFolderFilter = 'all';
                renderWordTable();
                renderCards();
                closeFolderManagerModal();
            });
        }

        if (!filtered.length) {
            list.innerHTML = `<div class="empty" style="padding:26px 14px;">${allFolders.length ? 'پوشه‌ای با این جستجو یا فیلتر پیدا نشد.' : 'هنوز پوشه‌ای نساخته‌اید!'}</div>`;
            if (moreWrap) moreWrap.classList.add('hidden');
        } else {
            const shown = filtered.slice(0, fmLimit);
            list.innerHTML = shown.map(f => {
                const col = safeCoverColor(f.color);
                const lCnt = countByFolder.get(f.id) || 0;
                const tCnt = Array.isArray(f.items) ? f.items.length : 0;
                const isAct = activeWordFolderFilter === f.id;
                const isSel = fmBulkMode && fmBulkSelectedIds.has(f.id);
                return `<div class="fm-row${isAct ? ' is-active' : ''}${isSel ? ' is-selected' : ''}" data-fm-row="${esc(f.id)}" style="--cf-color:${esc(col)};">
                  ${fmBulkMode ? `<input type="checkbox" class="wb-check" data-fm-check="${esc(f.id)}" ${isSel ? 'checked' : ''} aria-label="انتخاب ${esc(f.name)}">` : ''}
                  <span class="cf-color-dot" style="--cf-color:${esc(col)};"></span>
                  <div class="fm-row-info">
                    <div class="fm-row-name">${f.pinned ? '<span class="wf-pin-mark">📌</span>' : ''}${esc(f.name)}</div>
                    <div class="fm-row-sub">${lCnt} در این درس · ${tCnt} مورد کل${isAct ? ' · <strong>فعال</strong>' : ''}</div>
                  </div>
                  ${fmBulkMode ? '' : `<div class="fm-row-actions">
                    <button type="button" class="cf-icon-btn${f.pinned ? ' is-pinned' : ''}" data-fm-pin="${esc(f.id)}" title="${f.pinned ? 'برداشتن پین' : 'پین کردن'}">📌</button>
                    <button type="button" class="cf-icon-btn" data-fm-open="${esc(f.id)}" title="باز کردن پوشه">↗</button>
                    <button type="button" class="cf-icon-btn" data-fm-edit="${esc(f.id)}" title="ویرایش">✏️</button>
                    <button type="button" class="cf-icon-btn danger" data-fm-del="${esc(f.id)}" title="حذف">🗑</button>
                  </div>`}
                </div>`;
            }).join('');

            if (moreWrap) {
                const rem = filtered.length - shown.length;
                if (rem > 0) {
                    moreWrap.classList.remove('hidden');
                    moreWrap.innerHTML = `<button type="button" class="btn btn-sm" id="fmLoadMoreBtn">نمایش بیشتر (${rem} پوشه باقی‌مانده)</button>`;
                    moreWrap.querySelector('#fmLoadMoreBtn')?.addEventListener('click', () => {
                        fmLimit += CF_CHUNK_SIZE;
                        renderFolderManagerModal();
                    });
                } else {
                    moreWrap.classList.add('hidden');
                    moreWrap.innerHTML = '';
                }
            }

            list.querySelectorAll('[data-fm-check]').forEach(cb => {
                cb.addEventListener('click', e => {
                    e.stopPropagation();
                    const id = cb.dataset.fmCheck;
                    if (cb.checked) fmBulkSelectedIds.add(id);
                    else fmBulkSelectedIds.delete(id);
                    renderFolderManagerModal();
                });
            });
            list.querySelectorAll('[data-fm-row]').forEach(row => {
                row.addEventListener('click', e => {
                    if (e.target.closest('button') || e.target.closest('input')) return;
                    const id = row.dataset.fmRow;
                    if (fmBulkMode) {
                        if (fmBulkSelectedIds.has(id)) fmBulkSelectedIds.delete(id);
                        else fmBulkSelectedIds.add(id);
                        renderFolderManagerModal();
                        return;
                    }
                    activeWordFolderFilter = (activeWordFolderFilter === id) ? 'all' : id;
                    renderWordTable();
                    renderCards();
                    closeFolderManagerModal();
                });
            });
            list.querySelectorAll('[data-fm-pin]').forEach(btn => {
                btn.addEventListener('click', e => { e.stopPropagation(); togglePinCustomFolder(btn.dataset.fmPin); });
            });
            list.querySelectorAll('[data-fm-open]').forEach(btn => {
                btn.addEventListener('click', e => { e.stopPropagation(); closeFolderManagerModal(); openFolderFromFilter(btn.dataset.fmOpen); });
            });
            list.querySelectorAll('[data-fm-edit]').forEach(btn => {
                btn.addEventListener('click', e => { e.stopPropagation(); openCustomFolderModal(btn.dataset.fmEdit); });
            });
            list.querySelectorAll('[data-fm-del]').forEach(btn => {
                btn.addEventListener('click', e => { e.stopPropagation(); deleteCustomFolderWithConfirm(btn.dataset.fmDel); });
            });
        }

        if (footer) {
            if (fmBulkMode) {
                const allSel = filtered.length > 0 && filtered.every(f => fmBulkSelectedIds.has(f.id));
                footer.innerHTML = `
                  <button type="button" class="btn btn-sm" id="fmSelectAllBtn">${allSel ? 'لغو انتخاب همه' : `انتخاب همه (${filtered.length})`}</button>
                  <button type="button" class="btn btn-sm btn-danger" id="fmDeleteSelBtn" ${fmBulkSelectedIds.size ? '' : 'disabled'}>🗑 حذف ${fmBulkSelectedIds.size} پوشه</button>
                `;
                footer.querySelector('#fmSelectAllBtn')?.addEventListener('click', () => {
                    if (allSel) filtered.forEach(f => fmBulkSelectedIds.delete(f.id));
                    else filtered.forEach(f => fmBulkSelectedIds.add(f.id));
                    renderFolderManagerModal();
                });
                footer.querySelector('#fmDeleteSelBtn')?.addEventListener('click', () => deleteMultipleCustomFoldersWithConfirm(fmBulkSelectedIds));
            } else {
                footer.innerHTML = `
                  <button type="button" class="btn btn-sm" id="fmCloseFooterBtn">بستن</button>
                  <button type="button" class="btn btn-sm btn-primary" id="fmNewFolderBtn">＋ ساخت پوشه جدید</button>
                `;
                footer.querySelector('#fmCloseFooterBtn')?.addEventListener('click', closeFolderManagerModal);
                footer.querySelector('#fmNewFolderBtn')?.addEventListener('click', () => openCustomFolderModal(null));
            }
        }
    }

    // ─── Bulk Assign Words → Multiple Folders Modal ────────────────────
    function openBulkAssignModal(wordIds) {
        const modal = document.getElementById('modalBulkAssign');
        if (!modal) return;
        baWordIds = wordIds.slice();
        baPendingOps = new Map();
        baLimit = CF_CHUNK_SIZE;
        const searchEl = document.getElementById('baSearchInput');
        if (searchEl) searchEl.value = '';
        const newNameEl = document.getElementById('baQuickFolderName');
        if (newNameEl) newNameEl.value = '';
        document.getElementById('baSearchClear')?.classList.add('hidden');
        renderBulkAssignModal();
        modal.classList.add('active');
        document.body.classList.add('locked');
    }

    function closeBulkAssignModal() {
        document.getElementById('modalBulkAssign')?.classList.remove('active');
        syncBodyScrollLock();
        baPendingOps.clear();
    }

    function buildWordFolderItem(w) {
        const lessonNow = getLesson();
        return {
            id: 'fi-' + uid(),
            type: 'word',
            refId: w.id,
            bookId: state.activeBookId || '',
            lessonId: lessonNow ? lessonNow.id : '',
            lessonTitle: lessonNow ? lessonNow.title : '',
            source: 'لغت' + (lessonNow ? ' · ' + lessonNow.title : ''),
            de: getFullGermanWord(w),
            fa: w.fa || '',
            art: w.art || '',
            plural: w.plural || '',
            audio: w.audio || '',
            ex: w.ex || '',
            exMean: w.exMean || '',
            note: '',
            addedAt: Date.now()
        };
    }

    function renderBulkAssignModal() {
        const list = document.getElementById('baList');
        const preview = document.getElementById('baPreview');
        const moreWrap = document.getElementById('baLoadMoreWrap');
        const applyBtn = document.getElementById('baApplyBtn');
        const titleEl = document.getElementById('baTitle');
        const hintEl = document.getElementById('baHint');
        if (!list) return;

        const idSet = new Set(baWordIds);
        const selWords = getWords().filter(w => idSet.has(w.id));
        const totalWords = selWords.length;
        if (titleEl) titleEl.textContent = `📁 افزودن ${totalWords} لغت به پوشه‌ها`;

        if (preview) {
            const sample = selWords.slice(0, 5).map(w => `<span class="ba-word-chip" dir="ltr">${esc(getFullGermanWord(w))}</span>`).join('');
            const extra = totalWords > 5 ? `<span class="ba-word-chip is-more">＋${totalWords - 5} دیگر</span>` : '';
            preview.innerHTML = sample + extra;
        }

        const selWordRefs = selWords.map(w => ({ id: w.id, norm: normItemText(getFullGermanWord(w)) }));
        const search = (document.getElementById('baSearchInput')?.value || '').trim().toLowerCase();
        const sortMode = document.getElementById('baSortSelect')?.value || 'pinned';
        document.getElementById('baSearchClear')?.classList.toggle('hidden', !search);

        let folders = getCustomFolders();
        if (search) folders = folders.filter(f => (f.name || '').toLowerCase().includes(search));
        folders = sortCustomFolders(folders, sortMode);

        if (!folders.length) {
            list.innerHTML = `<div class="empty" style="padding:20px 10px;">${getCustomFolders().length ? 'پوشه‌ای با این نام پیدا نشد.' : 'هنوز پوشه‌ای ندارید — پایین یک پوشه جدید بسازید.'}</div>`;
            if (moreWrap) moreWrap.classList.add('hidden');
        } else {
            const shown = folders.slice(0, baLimit);
            list.innerHTML = shown.map(f => {
                const items = Array.isArray(f.items) ? f.items : [];
                const refSet = new Set();
                const deSet = new Set();
                for (let j = 0; j < items.length; j++) {
                    const it = items[j];
                    if (it && it.type === 'word') {
                        if (it.refId) refSet.add(it.refId);
                        const nm = normItemText(it.de);
                        if (nm) deSet.add(nm);
                    }
                }
                let inCount = 0;
                for (let k = 0; k < selWordRefs.length; k++) {
                    const sw = selWordRefs[k];
                    if ((sw.id && refSet.has(sw.id)) || (sw.norm && deSet.has(sw.norm))) inCount++;
                }
                const origState = inCount === 0 ? 'none' : (inCount === totalWords ? 'all' : 'partial');
                const op = baPendingOps.get(f.id) || null;
                let rowCls = origState;
                let badgeTxt = origState === 'all' ? '✓ همه داخلند' : (origState === 'partial' ? `${inCount} از ${totalWords}` : '');
                let checkChar = origState === 'all' ? '✓' : (origState === 'partial' ? '−' : '');
                if (op === 'add') {
                    rowCls = 'pending-add';
                    badgeTxt = '＋ افزودن همه';
                    checkChar = '✓';
                } else if (op === 'remove') {
                    rowCls = 'pending-remove';
                    badgeTxt = '− حذف همه';
                    checkChar = '✕';
                }
                const col = safeCoverColor(f.color);
                return `<div class="fm-row ba-row ${rowCls}" data-ba-folder="${esc(f.id)}" data-orig="${origState}" style="--cf-color:${esc(col)};">
                  <span class="ba-check">${checkChar}</span>
                  <span class="cf-color-dot" style="--cf-color:${esc(col)};"></span>
                  <div class="fm-row-info">
                    <div class="fm-row-name">${f.pinned ? '<span class="wf-pin-mark">📌</span>' : ''}${esc(f.name)}</div>
                    <div class="fm-row-sub">${items.length} مورد کل</div>
                  </div>
                  ${badgeTxt ? `<span class="ba-status-badge">${badgeTxt}</span>` : ''}
                </div>`;
            }).join('');

            if (moreWrap) {
                const rem = folders.length - shown.length;
                if (rem > 0) {
                    moreWrap.classList.remove('hidden');
                    moreWrap.innerHTML = `<button type="button" class="btn btn-sm" id="baLoadMoreBtn">نمایش بیشتر (${rem} پوشه باقی‌مانده)</button>`;
                    moreWrap.querySelector('#baLoadMoreBtn')?.addEventListener('click', () => {
                        baLimit += CF_CHUNK_SIZE;
                        renderBulkAssignModal();
                    });
                } else {
                    moreWrap.classList.add('hidden');
                    moreWrap.innerHTML = '';
                }
            }

            list.querySelectorAll('[data-ba-folder]').forEach(row => {
                row.addEventListener('click', () => {
                    const fid = row.dataset.baFolder;
                    const orig = row.dataset.orig;
                    const curOp = baPendingOps.get(fid);
                    if (orig === 'all') {
                        if (curOp === 'remove') baPendingOps.delete(fid);
                        else baPendingOps.set(fid, 'remove');
                    } else if (orig === 'none') {
                        if (curOp === 'add') baPendingOps.delete(fid);
                        else baPendingOps.set(fid, 'add');
                    } else {
                        // partial cycles: add all -> remove all -> unchanged
                        if (!curOp) baPendingOps.set(fid, 'add');
                        else if (curOp === 'add') baPendingOps.set(fid, 'remove');
                        else baPendingOps.delete(fid);
                    }
                    renderBulkAssignModal();
                });
            });
        }

        const changes = baPendingOps.size;
        if (hintEl) hintEl.textContent = changes ? `${changes} تغییر آماده اعمال` : 'روی هر پوشه بزنید';
        if (applyBtn) {
            applyBtn.disabled = changes === 0;
            applyBtn.textContent = changes ? `اعمال تغییرات (${changes} پوشه)` : 'اعمال تغییرات';
        }
    }

    function applyBulkAssignChanges() {
        if (!baPendingOps.size) return;
        const idSet = new Set(baWordIds);
        const selWords = getWords().filter(w => idSet.has(w.id));
        const targetItems = selWords.map(w => ({ w, type: 'word', refId: w.id, de: getFullGermanWord(w) }));
        let addedOps = 0;
        let removedOps = 0;
        baPendingOps.forEach((op, fid) => {
            const f = getCustomFolder(fid);
            if (!f) return;
            if (!Array.isArray(f.items)) f.items = [];
            if (op === 'add') {
                targetItems.forEach(ti => {
                    if (!f.items.some(it => itemsMatch(it, ti))) {
                        f.items.unshift(buildWordFolderItem(ti.w));
                        addedOps++;
                    }
                });
            } else if (op === 'remove') {
                const before = f.items.length;
                f.items = f.items.filter(it => !targetItems.some(ti => itemsMatch(it, ti)));
                removedOps += (before - f.items.length);
            }
        });
        save();
        const folderCount = baPendingOps.size;
        closeBulkAssignModal();
        renderWordTable();
        renderCards();
        renderFoldersTab();
        toast(`✅ تغییرات روی ${folderCount} پوشه اعمال شد (${addedOps ? `+${addedOps} افزودن` : ''}${addedOps && removedOps ? ' · ' : ''}${removedOps ? `−${removedOps} حذف` : ''})`, 'success');
    }

    function renderFoldersTab() {
        const homeView = document.getElementById('cfHomeView');
        const detailView = document.getElementById('cfDetailView');
        if (!homeView || !detailView) return;

        if (cfSelectedFolderId === '__unsorted__') {
            homeView.classList.add('hidden');
            detailView.classList.remove('hidden');
            renderUnsortedSavedDetail();
            return;
        }
        if (cfSelectedFolderId && getCustomFolder(cfSelectedFolderId)) {
            homeView.classList.add('hidden');
            detailView.classList.remove('hidden');
            renderCustomFolderDetail(cfSelectedFolderId);
            return;
        }
        cfSelectedFolderId = null;
        detailView.classList.add('hidden');
        homeView.classList.remove('hidden');

        const grid = document.getElementById('cfFoldersGrid');
        const statsBar = document.getElementById('cfStatsBar');
        const bulkBar = document.getElementById('cfBulkBar');
        const moreWrap = document.getElementById('cfLoadMoreWrap');
        const bulkToggle = document.getElementById('cfBulkToggleBtn');
        if (!grid) return;

        if (bulkToggle) {
            bulkToggle.textContent = cfBulkMode ? '✓ پایان انتخاب' : '☑️ انتخاب چندتایی';
            bulkToggle.classList.toggle('btn-primary', cfBulkMode);
        }

        const allFolders = getCustomFolders();
        const search = (document.getElementById('cfSearchInput')?.value || '').trim().toLowerCase();
        const typeFilter = document.getElementById('cfTypeFilter')?.value || 'all';
        const sortMode = document.getElementById('cfSortSelect')?.value || 'pinned';

        let folders = allFolders.filter(f => {
            const items = Array.isArray(f.items) ? f.items : [];
            if (typeFilter === 'pinned' && !f.pinned) return false;
            if (typeFilter === 'empty' && items.length > 0) return false;
            if (typeFilter !== 'all' && typeFilter !== 'pinned' && typeFilter !== 'empty') {
                if (!items.some(it => it.type === typeFilter)) return false;
            }
            if (!search) return true;
            if ((f.name || '').toLowerCase().includes(search)) return true;
            return items.some(it =>
                (it.de || '').toLowerCase().includes(search) ||
                (it.fa || '').toLowerCase().includes(search) ||
                (it.source || '').toLowerCase().includes(search) ||
                (it.note || '').toLowerCase().includes(search)
            );
        });
        folders = sortCustomFolders(folders, sortMode);

        // Clean stale selected IDs
        const validSet = new Set(allFolders.map(f => f.id));
        [...cfBulkSelectedIds].forEach(id => { if (!validSet.has(id)) cfBulkSelectedIds.delete(id); });

        if (statsBar) {
            const pinnedCnt = allFolders.filter(f => f.pinned).length;
            const totalItems = allFolders.reduce((s, f) => s + (Array.isArray(f.items) ? f.items.length : 0), 0);
            statsBar.innerHTML = allFolders.length
                ? `<span><strong>${allFolders.length}</strong> پوشه</span><span>·</span><span><strong>${totalItems}</strong> مورد ذخیره‌شده</span>${pinnedCnt ? `<span>·</span><span>📌 <strong>${pinnedCnt}</strong> پین‌شده</span>` : ''}${folders.length !== allFolders.length ? `<span>·</span><span>نتیجه فیلتر: <strong>${folders.length}</strong></span>` : ''}`
                : '';
        }

        if (bulkBar) {
            bulkBar.classList.toggle('hidden', !cfBulkMode);
            if (cfBulkMode) {
                const allSel = folders.length > 0 && folders.every(f => cfBulkSelectedIds.has(f.id));
                bulkBar.innerHTML = `
                  <div class="cf-inline-bulk-left">
                    <span><strong>${cfBulkSelectedIds.size}</strong> پوشه انتخاب شد</span>
                    <button type="button" class="btn btn-sm" id="cfBulkSelectAllBtn">${allSel ? 'لغو انتخاب همه' : `انتخاب همه (${folders.length})`}</button>
                    ${cfBulkSelectedIds.size ? `<button type="button" class="btn btn-sm" id="cfBulkClearBtn">پاک کردن</button>` : ''}
                  </div>
                  <div class="cf-inline-bulk-right">
                    <button type="button" class="btn btn-sm btn-danger" id="cfBulkDeleteBtn" ${cfBulkSelectedIds.size ? '' : 'disabled'}>🗑 حذف ${cfBulkSelectedIds.size} پوشه</button>
                  </div>
                `;
                bulkBar.querySelector('#cfBulkSelectAllBtn')?.addEventListener('click', () => {
                    if (allSel) folders.forEach(f => cfBulkSelectedIds.delete(f.id));
                    else folders.forEach(f => cfBulkSelectedIds.add(f.id));
                    renderFoldersTab();
                });
                bulkBar.querySelector('#cfBulkClearBtn')?.addEventListener('click', () => {
                    cfBulkSelectedIds.clear();
                    renderFoldersTab();
                });
                bulkBar.querySelector('#cfBulkDeleteBtn')?.addEventListener('click', () => deleteMultipleCustomFoldersWithConfirm(cfBulkSelectedIds));
            }
        }

        const unsortedItems = getUnsortedSavedItems();
        const showUnsortedCard = unsortedItems.length > 0 && !cfBulkMode;
        const unsortedCardHtml = showUnsortedCard
            ? `<div class="cf-folder-card cf-unsorted-card" data-open-unsorted="true" style="--cf-color:#f59e0b;">
                <div class="cf-folder-card-top">
                  <span class="cf-color-dot lg" style="--cf-color:#f59e0b;"></span>
                  <div class="cf-folder-actions">
                    <button type="button" class="cf-icon-btn" data-fc-unsorted="true" title="تمرین کارت پشت و رو">🃏</button>
                    <button type="button" class="cf-icon-btn" data-play-unsorted="true" title="پخش پیوسته">▶</button>
                  </div>
                </div>
                <div class="cf-folder-name">بدون پوشه (موارد آزاد)</div>
                <div class="cf-folder-meta">
                  <span>${unsortedItems.length} مورد محفوظ‌شده</span>
                </div>
              </div>`
            : '';

        if (!folders.length && !showUnsortedCard) {
            grid.innerHTML = `<div class="empty" style="grid-column:1/-1;">
              ${allFolders.length ? 'نتیجه‌ای با این فیلتر پیدا نشد.' : 'هنوز مجموعه‌ای نساختی! روی «➕ مجموعه جدید» بزن یا کنار هر لغت و جمله آیکون ذخیره را لمس کن.'}
            </div>`;
            if (moreWrap) moreWrap.classList.add('hidden');
            return;
        }

        const shown = folders.slice(0, cfHomeLimit);
        grid.innerHTML = unsortedCardHtml + shown.map(f => {
            const items = Array.isArray(f.items) ? f.items : [];
            const wCount = items.filter(x => x.type === 'word').length;
            const sCount = items.filter(x => x.type === 'sentence' || x.type === 'example').length;
            const color = safeCoverColor(f.color);
            const isSel = cfBulkMode && cfBulkSelectedIds.has(f.id);
            return `<div class="cf-folder-card${cfBulkMode ? ' is-select-mode' : ''}${isSel ? ' is-selected' : ''}" data-open-cf="${esc(f.id)}" style="--cf-color:${color};">
              <div class="cf-folder-card-top">
                <div class="cf-folder-card-lead">
                  ${cfBulkMode ? `<input type="checkbox" class="wb-check" data-cf-bulk-check="${esc(f.id)}" ${isSel ? 'checked' : ''} aria-label="انتخاب ${esc(f.name)}">` : ''}
                  <span class="cf-color-dot lg" style="--cf-color:${color};"></span>
                </div>
                <div class="cf-folder-actions">
                  ${cfBulkMode ? '' : `
                    <button type="button" class="cf-icon-btn${f.pinned ? ' is-pinned' : ''}" data-pin-cf="${esc(f.id)}" title="${f.pinned ? 'برداشتن پین' : 'پین کردن'}">📌</button>
                    ${items.length ? `<button type="button" class="cf-icon-btn" data-fc-cf="${esc(f.id)}" title="تمرین کارت پشت و رو">🃏</button>` : ''}
                    ${items.length ? `<button type="button" class="cf-icon-btn" data-play-cf="${esc(f.id)}" title="پخش پیوسته">▶</button>` : ''}
                    <button type="button" class="cf-icon-btn" data-edit-cf="${esc(f.id)}" title="ویرایش">✏️</button>
                    <button type="button" class="cf-icon-btn danger" data-del-cf="${esc(f.id)}" title="حذف">🗑</button>
                  `}
                </div>
              </div>
              <div class="cf-folder-name">${f.pinned ? '<span class="wf-pin-mark">📌</span>' : ''}${esc(f.name)}</div>
              <div class="cf-folder-meta">
                <span>${items.length} مورد</span>
                ${wCount ? `<span>· ${wCount} لغت</span>` : ''}
                ${sCount ? `<span>· ${sCount} جمله/مثال</span>` : ''}
              </div>
            </div>`;
        }).join('');

        grid.querySelector('[data-open-unsorted]')?.addEventListener('click', e => {
            if (e.target.closest('button')) return;
            cfSelectedFolderId = '__unsorted__';
            cfDetailTypeFilter = 'all';
            renderFoldersTab();
        });
        grid.querySelector('[data-fc-unsorted]')?.addEventListener('click', e => {
            e.stopPropagation();
            openFolderFlashcards(unsortedItems, 'بدون پوشه (موارد آزاد)');
        });
        grid.querySelector('[data-play-unsorted]')?.addEventListener('click', e => {
            e.stopPropagation();
            startFolderSeqPlayback('__unsorted__', unsortedItems);
        });
        grid.querySelectorAll('[data-fc-cf]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                const f = getCustomFolder(btn.dataset.fcCf);
                if (f && Array.isArray(f.items) && f.items.length) openFolderFlashcards(f.items, f.name);
            });
        });

        if (moreWrap) {
            const rem = folders.length - shown.length;
            if (rem > 0) {
                moreWrap.classList.remove('hidden');
                moreWrap.innerHTML = `<button type="button" class="btn btn-sm" id="cfHomeLoadMoreBtn">نمایش بیشتر (${rem} پوشه باقی‌مانده)</button>`;
                moreWrap.querySelector('#cfHomeLoadMoreBtn')?.addEventListener('click', () => {
                    cfHomeLimit += CF_CHUNK_SIZE;
                    renderFoldersTab();
                });
            } else {
                moreWrap.classList.add('hidden');
                moreWrap.innerHTML = '';
            }
        }

        grid.querySelectorAll('[data-cf-bulk-check]').forEach(cb => {
            cb.addEventListener('click', e => {
                e.stopPropagation();
                const id = cb.dataset.cfBulkCheck;
                if (cb.checked) cfBulkSelectedIds.add(id);
                else cfBulkSelectedIds.delete(id);
                renderFoldersTab();
            });
        });

        grid.querySelectorAll('[data-open-cf]').forEach(card => {
            card.addEventListener('click', e => {
                if (e.target.closest('button') || e.target.closest('input')) return;
                if (cfBulkMode) {
                    const id = card.dataset.openCf;
                    if (cfBulkSelectedIds.has(id)) cfBulkSelectedIds.delete(id);
                    else cfBulkSelectedIds.add(id);
                    renderFoldersTab();
                    return;
                }
                cfSelectedFolderId = card.dataset.openCf;
                cfDetailTypeFilter = 'all';
                renderFoldersTab();
            });
        });
        grid.querySelectorAll('[data-pin-cf]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                togglePinCustomFolder(btn.dataset.pinCf);
            });
        });
        grid.querySelectorAll('[data-play-cf]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                startFolderSeqPlayback(btn.dataset.playCf);
            });
        });
        grid.querySelectorAll('[data-edit-cf]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                openCustomFolderModal(btn.dataset.editCf);
            });
        });
        grid.querySelectorAll('[data-del-cf]').forEach(btn => {
            btn.addEventListener('click', e => {
                e.stopPropagation();
                deleteCustomFolderWithConfirm(btn.dataset.delCf);
            });
        });
    }

    function renderCustomFolderDetail(folderId) {
        const detailView = document.getElementById('cfDetailView');
        const folder = getCustomFolder(folderId);
        if (!detailView || !folder) return;
        const allItems = Array.isArray(folder.items) ? folder.items : [];
        const items = cfDetailTypeFilter === 'all' ? allItems : allItems.filter(it => it.type === cfDetailTypeFilter);
        const typeNames = { word: '📝 لغت', sentence: '💬 جمله', example: '📌 مثال' };

        let html = `
          <div class="cf-detail-head">
            <div class="cf-detail-title-wrap">
              <button type="button" class="btn btn-sm" id="cfBackBtn">→ برگشت</button>
              <span class="cf-color-dot lg" style="--cf-color:${esc(safeCoverColor(folder.color))};"></span>
              <h4 class="cf-detail-title">${folder.pinned ? '📌 ' : ''}${esc(folder.name)}</h4>
            </div>
            <div class="cf-detail-tools">
              ${items.length ? `<button type="button" class="btn btn-sm btn-primary" id="cfDetailFcBtn">🃏 تمرین کارت پشت و رو</button>` : ''}
              ${items.length ? `<button type="button" class="btn btn-sm" id="cfDetailPlayBtn">▶ پخش پیوسته</button>` : ''}
              <button type="button" class="btn btn-sm" id="cfDetailPinBtn">${folder.pinned ? '📌 برداشتن پین' : '📌 پین'}</button>
              <button type="button" class="btn btn-sm" id="cfDetailEditBtn">✏️ ویرایش</button>
              <button type="button" class="btn btn-sm" id="cfDetailExportBtn">📤 خروجی</button>
              <button type="button" class="btn btn-sm" id="cfDetailDeleteBtn" style="color:var(--danger);">🗑 حذف پوشه</button>
            </div>
          </div>
          <div class="cf-filter-chips">
            <button type="button" class="cf-chip ${cfDetailTypeFilter === 'all' ? 'active' : ''}" data-cf-dt="all">همه (${allItems.length})</button>
            <button type="button" class="cf-chip ${cfDetailTypeFilter === 'word' ? 'active' : ''}" data-cf-dt="word">📝 لغات (${allItems.filter(x => x.type === 'word').length})</button>
            <button type="button" class="cf-chip ${cfDetailTypeFilter === 'sentence' ? 'active' : ''}" data-cf-dt="sentence">💬 جملات (${allItems.filter(x => x.type === 'sentence').length})</button>
            <button type="button" class="cf-chip ${cfDetailTypeFilter === 'example' ? 'active' : ''}" data-cf-dt="example">📌 مثال‌ها (${allItems.filter(x => x.type === 'example').length})</button>
          </div>`;

        if (!items.length) {
            html += `<div class="empty">هنوز موردی در این فیلتر داخل این پوشه نیست.</div>`;
        } else {
            html += `<div class="cf-items-list">` + items.map((it, idx) => `
              <div class="cf-item-card" data-cf-item-id="${esc(it.id)}" data-cf-item-idx="${idx}">
                <div class="cf-item-top">
                  <div class="cf-item-source">
                    <span class="cf-type-tag">${typeNames[it.type] || '📄 مورد'}</span>
                    ${it.source ? `<span>${esc(it.source)}</span>` : ''}
                    ${it.lessonTitle ? `<span>· ${esc(it.lessonTitle)}</span>` : ''}
                  </div>
                </div>
                <div class="cf-item-de">${highlightClickableWords(it.de || '')}</div>
                ${it.fa ? `<div class="cf-item-fa">${esc(it.fa)}</div>` : ''}
                ${it.note ? `<div class="cf-item-note">📝 ${esc(it.note)}</div>` : ''}
                <div class="cf-item-actions">
                  <button type="button" class="btn btn-sm" data-cfi-speak="${esc(it.id)}">🔊 پخش</button>
                  <button type="button" class="btn btn-sm" data-cfi-copy="${esc(it.id)}">📋 کپی</button>
                  <button type="button" class="btn btn-sm" data-cfi-grammar="${esc(it.id)}">📖 گرامر</button>
                  <button type="button" class="btn btn-sm cf-detail-save-btn has-folders" data-cfi-manage="${esc(it.id)}" style="--bm-color:${esc(safeCoverColor(folder.color))};">${bookmarkIconSvg(true, 13)} ذخیره</button>
                  <button type="button" class="btn btn-sm" data-cfi-del="${esc(it.id)}" style="color:var(--danger);">🗑 حذف</button>
                </div>
              </div>`).join('') + `</div>`;
        }
        detailView.innerHTML = html;
        wireClickableWords(detailView);

        document.getElementById('cfBackBtn')?.addEventListener('click', () => { cfSelectedFolderId = null; renderFoldersTab(); });
        document.getElementById('cfDetailPinBtn')?.addEventListener('click', () => { togglePinCustomFolder(folder.id); renderCustomFolderDetail(folder.id); });
        document.getElementById('cfDetailEditBtn')?.addEventListener('click', () => openCustomFolderModal(folder.id));
        document.getElementById('cfDetailDeleteBtn')?.addEventListener('click', () => deleteCustomFolderWithConfirm(folder.id));
        document.getElementById('cfDetailExportBtn')?.addEventListener('click', () => {
            exportData(folder, `folder-${(folder.name || 'custom').replace(/[^\w\u0600-\u06FF-]+/g, '_')}.json`);
            toast('📤 خروجی پوشه آماده شد', 'success');
        });
        document.getElementById('cfDetailFcBtn')?.addEventListener('click', () => openFolderFlashcards(items, folder.name));
        document.getElementById('cfDetailPlayBtn')?.addEventListener('click', () => startFolderSeqPlayback(folder.id, items));
        detailView.querySelectorAll('[data-cf-dt]').forEach(ch => {
            ch.addEventListener('click', () => { cfDetailTypeFilter = ch.dataset.cfDt; renderCustomFolderDetail(folder.id); });
        });
        detailView.querySelectorAll('[data-cfi-speak]').forEach(btn => {
            btn.addEventListener('click', () => {
                const it = allItems.find(x => x.id === btn.dataset.cfiSpeak);
                if (it) speak(it.de, it.audio);
            });
        });
        detailView.querySelectorAll('[data-cfi-copy]').forEach(btn => {
            btn.addEventListener('click', () => {
                const it = allItems.find(x => x.id === btn.dataset.cfiCopy);
                if (!it) return;
                navigator.clipboard?.writeText(it.fa ? `${it.de}\n${it.fa}` : it.de)
                    .then(() => toast('📋 کپی شد', 'success')).catch(() => toast('کپی ناموفق بود', 'warning'));
            });
        });
        detailView.querySelectorAll('[data-cfi-grammar]').forEach(btn => {
            btn.addEventListener('click', () => {
                const it = allItems.find(x => x.id === btn.dataset.cfiGrammar);
                if (it) openGrammarExplainModal(it.de, it.fa || '', it.refId ? { id: it.refId, de: it.de, fa: it.fa } : null, it.lessonId);
            });
        });
        detailView.querySelectorAll('[data-cfi-manage]').forEach(btn => {
            btn.addEventListener('click', () => {
                const it = allItems.find(x => x.id === btn.dataset.cfiManage);
                if (it) openSaveSheet(it, { showGrammar: true, showMarks: false, onChange: () => renderCustomFolderDetail(folder.id) });
            });
        });
        detailView.querySelectorAll('[data-cfi-del]').forEach(btn => {
            btn.addEventListener('click', () => {
                folder.items = allItems.filter(x => x.id !== btn.dataset.cfiDel);
                save();
                renderWordTable();
                renderCards();
                renderCustomFolderDetail(folder.id);
                toast('از پوشه حذف شد', 'warning');
            });
        });
    }

    function renderUnsortedSavedDetail() {
        const detailView = document.getElementById('cfDetailView');
        if (!detailView) return;
        const allItems = getUnsortedSavedItems();
        if (!allItems.length) {
            cfSelectedFolderId = null;
            renderFoldersTab();
            return;
        }
        const items = cfDetailTypeFilter === 'all' ? allItems : allItems.filter(it => it.type === cfDetailTypeFilter);
        const typeNames = { word: '📝 لغت', sentence: '💬 جمله', example: '📌 مثال' };

        let html = `
          <div class="cf-detail-head">
            <div class="cf-detail-title-wrap">
              <button type="button" class="btn btn-sm" id="cfBackBtn">→ برگشت</button>
              <span class="cf-color-dot lg" style="--cf-color:#f59e0b;"></span>
              <h4 class="cf-detail-title">بدون پوشه (موارد آزاد)</h4>
            </div>
            <div class="cf-detail-tools">
              ${items.length ? `<button type="button" class="btn btn-sm btn-primary" id="cfUnsortedFcBtn">🃏 تمرین کارت پشت و رو</button>` : ''}
              ${items.length ? `<button type="button" class="btn btn-sm" id="cfUnsortedPlayBtn">▶ پخش پیوسته</button>` : ''}
              <button type="button" class="btn btn-sm" id="cfUnsortedClearBtn" style="color:var(--danger);">🗑 پاک کردن همه</button>
            </div>
          </div>
          <p class="cf-subtitle" style="margin-bottom:10px;">این موارد پس از حذف پوشه حفظ شده‌اند. می‌توانید هر کدام را به یک پوشه جدید منتقل کنید یا همین‌جا تمرین کنید.</p>
          <div class="cf-filter-chips">
            <button type="button" class="cf-chip ${cfDetailTypeFilter === 'all' ? 'active' : ''}" data-cf-dt="all">همه (${allItems.length})</button>
            <button type="button" class="cf-chip ${cfDetailTypeFilter === 'word' ? 'active' : ''}" data-cf-dt="word">📝 لغات (${allItems.filter(x => x.type === 'word').length})</button>
            <button type="button" class="cf-chip ${cfDetailTypeFilter === 'sentence' ? 'active' : ''}" data-cf-dt="sentence">💬 جملات (${allItems.filter(x => x.type === 'sentence').length})</button>
            <button type="button" class="cf-chip ${cfDetailTypeFilter === 'example' ? 'active' : ''}" data-cf-dt="example">📌 مثال‌ها (${allItems.filter(x => x.type === 'example').length})</button>
          </div>`;

        if (!items.length) {
            html += `<div class="empty">موردی در این فیلتر وجود ندارد.</div>`;
        } else {
            html += `<div class="cf-items-list">` + items.map((it, idx) => `
              <div class="cf-item-card" data-cf-item-id="${esc(it.id)}" data-cf-item-idx="${idx}">
                <div class="cf-item-top">
                  <div class="cf-item-source">
                    <span class="cf-type-tag">${typeNames[it.type] || '📄 مورد'}</span>
                    ${it.source ? `<span>${esc(it.source)}</span>` : ''}
                  </div>
                </div>
                <div class="cf-item-de">${highlightClickableWords(it.de || '')}</div>
                ${it.fa ? `<div class="cf-item-fa">${esc(it.fa)}</div>` : ''}
                <div class="cf-item-actions">
                  <button type="button" class="btn btn-sm" data-ufi-speak="${esc(it.id)}">🔊 پخش</button>
                  <button type="button" class="btn btn-sm btn-primary" data-ufi-move="${esc(it.id)}">📁 انتقال به پوشه</button>
                  <button type="button" class="btn btn-sm" data-ufi-del="${esc(it.id)}" style="color:var(--danger);">🗑 حذف</button>
                </div>
              </div>`).join('') + `</div>`;
        }
        detailView.innerHTML = html;
        wireClickableWords(detailView);

        document.getElementById('cfBackBtn')?.addEventListener('click', () => { cfSelectedFolderId = null; renderFoldersTab(); });
        document.getElementById('cfUnsortedFcBtn')?.addEventListener('click', () => openFolderFlashcards(items, 'بدون پوشه (موارد آزاد)'));
        document.getElementById('cfUnsortedPlayBtn')?.addEventListener('click', () => startFolderSeqPlayback('__unsorted__', items));
        document.getElementById('cfUnsortedClearBtn')?.addEventListener('click', async () => {
            if (!(await appConfirm(`پاک کردن دائمی همه ${allItems.length} مورد آزاد از ذخیره‌شده‌ها؟`, 'پاک کردن همه'))) return;
            state.unsortedSavedItems = [];
            save();
            cfSelectedFolderId = null;
            renderFoldersTab();
            toast('موارد آزاد پاک شدند', 'warning');
        });
        detailView.querySelectorAll('[data-cf-dt]').forEach(ch => {
            ch.addEventListener('click', () => { cfDetailTypeFilter = ch.dataset.cfDt; renderUnsortedSavedDetail(); });
        });
        detailView.querySelectorAll('[data-ufi-speak]').forEach(btn => {
            btn.addEventListener('click', () => {
                const it = allItems.find(x => x.id === btn.dataset.ufiSpeak);
                if (it) speak(it.de, it.audio);
            });
        });
        detailView.querySelectorAll('[data-ufi-move]').forEach(btn => {
            btn.addEventListener('click', () => {
                const it = allItems.find(x => x.id === btn.dataset.ufiMove);
                if (it) openSaveSheet(it, { showGrammar: it.type !== 'word', showMarks: false, allowEditFa: true, onChange: () => renderUnsortedSavedDetail() });
            });
        });
        detailView.querySelectorAll('[data-ufi-del]').forEach(btn => {
            btn.addEventListener('click', () => {
                state.unsortedSavedItems = allItems.filter(x => x.id !== btn.dataset.ufiDel);
                save();
                renderUnsortedSavedDetail();
                toast('حذف شد', 'warning');
            });
        });
    }

    // ─── Saved Items Flip Flashcard Practice (3D Card) ─────────────────
    const cfcState = {
        active: false,
        title: '',
        sourceItems: [],
        queue: [],
        index: 0,
        flipped: false,
        dir: 'de-fa', // 'de-fa' | 'fa-de'
        autoPlay: true,
        results: new Map() // idx -> 'good' | 'medium' | 'bad'
    };

    function getAllUniqueSavedItemsForPractice() {
        const list = [];
        getUnsortedSavedItems().forEach(it => {
            if (!list.some(x => itemsMatch(x, it))) list.push(it);
        });
        getCustomFolders().forEach(f => {
            if (!Array.isArray(f.items)) return;
            f.items.forEach(it => {
                if (!list.some(x => itemsMatch(x, it))) list.push(it);
            });
        });
        return list;
    }

    function openFolderFlashcards(items, title) {
        const valid = (Array.isArray(items) ? items : []).filter(it => it && (it.de || it.fa));
        if (!valid.length) {
            toast('هنوز موردی برای تمرین کارت وجود ندارد', 'warning');
            return;
        }
        cfcState.active = true;
        cfcState.title = title || 'ذخیره‌شده‌ها';
        cfcState.sourceItems = valid.slice();
        cfcState.queue = valid.slice();
        cfcState.index = 0;
        cfcState.flipped = false;
        cfcState.results = new Map();

        const modal = document.getElementById('modalFolderFlashcards');
        if (!modal) return;
        document.getElementById('cfcTitle').textContent = `🃏 تمرین: ${cfcState.title}`;
        modal.classList.add('active');
        document.body.classList.add('locked');
        renderFolderFlashcard();
    }

    function closeFolderFlashcards() {
        cfcState.active = false;
        document.getElementById('modalFolderFlashcards')?.classList.remove('active');
        syncBodyScrollLock();
    }

    function renderFolderFlashcard() {
        const body = document.getElementById('cfcBody');
        const fill = document.getElementById('cfcProgressFill');
        const progText = document.getElementById('cfcProgressText');
        const dirBtn = document.getElementById('cfcDirBtn');
        const apBtn = document.getElementById('cfcAutoPlayBtn');
        if (!body) return;

        if (dirBtn) dirBtn.textContent = cfcState.dir === 'de-fa' ? '🔄 آلمانی → فارسی' : '🔄 فارسی → آلمانی';
        if (apBtn) apBtn.textContent = cfcState.autoPlay ? '🔊 پخش خودکار: روشن' : '🔇 پخش خودکار: خاموش';

        const total = cfcState.queue.length;
        if (cfcState.index >= total) {
            // Summary screen
            let good = 0, med = 0, bad = 0;
            const hardItems = [];
            cfcState.queue.forEach((it, i) => {
                const r = cfcState.results.get(i);
                if (r === 'good') good++;
                else if (r === 'medium') { med++; hardItems.push(it); }
                else { bad++; hardItems.push(it); }
            });
            if (fill) fill.style.width = '100%';
            if (progText) progText.textContent = `${total} / ${total}`;
            body.innerHTML = `<div class="cfc-summary">
              <div class="cfc-sum-icon">🎉</div>
              <h4>پایان دور تمرین!</h4>
              <div class="cfc-sum-stats">
                <span class="cfc-stat good">✔️ بلدم: ${good}</span>
                <span class="cfc-stat med">⚠️ نصفه: ${med}</span>
                <span class="cfc-stat bad">❌ بلد نبودم: ${bad}</span>
              </div>
              <div class="cfc-sum-actions">
                ${hardItems.length ? `<button type="button" class="btn btn-primary" id="cfcRetryHardBtn">🎯 مرور موارد سخت (${hardItems.length})</button>` : ''}
                <button type="button" class="btn" id="cfcRetryAllBtn">🔁 تمرین دوباره همه</button>
                <button type="button" class="btn" id="cfcDoneBtn">بستن</button>
              </div>
            </div>`;
            body.querySelector('#cfcRetryHardBtn')?.addEventListener('click', () => openFolderFlashcards(hardItems, cfcState.title));
            body.querySelector('#cfcRetryAllBtn')?.addEventListener('click', () => openFolderFlashcards(cfcState.sourceItems, cfcState.title));
            body.querySelector('#cfcDoneBtn')?.addEventListener('click', closeFolderFlashcards);
            return;
        }

        const it = cfcState.queue[cfcState.index];
        const pct = Math.round(((cfcState.index + 1) / total) * 100);
        if (fill) fill.style.width = pct + '%';
        if (progText) progText.textContent = `${cfcState.index + 1} / ${total}`;

        const typeLabels = { word: '📝 لغت', sentence: '💬 جمله', example: '📌 مثال' };
        const isDeFront = cfcState.dir === 'de-fa';
        const frontText = isDeFront ? (it.de || '—') : (it.fa || '—');
        const backText = isDeFront ? (it.fa || 'معنی ثبت نشده است') : (it.de || '—');
        const frontDir = isDeFront ? 'ltr' : 'rtl';
        const backDir = isDeFront ? 'rtl' : 'ltr';
        const isLong = (isDeFront ? (it.de || '') : (it.fa || '')).length > 36;
        const backLong = (isDeFront ? (it.fa || '') : (it.de || '')).length > 36;

        body.innerHTML = `
          <div class="cfc-scene" id="cfcScene">
            <div class="cfc-card${cfcState.flipped ? ' is-flipped' : ''}" id="cfcCard" role="button" tabindex="0" aria-label="برگرداندن کارت">
              <div class="cfc-face cfc-front">
                <div class="cfc-face-top">
                  <span class="cf-type-tag">${typeLabels[it.type] || '📄 مورد'}</span>
                  ${isDeFront && it.art && it.art !== '–' ? `<span class="cfc-art-pill ${articleClass(it.art)}">${esc(it.art)}</span>` : ''}
                  <button type="button" class="cfc-speak-btn" id="cfcSpeakFront" title="پخش تلفظ">🔊</button>
                </div>
                <div class="cfc-face-main${isLong ? ' is-long' : ''}" dir="${frontDir}">${esc(frontText)}</div>
                <div class="cfc-tap-hint">برای دیدن پشت کارت لمس کنید</div>
              </div>
              <div class="cfc-face cfc-back">
                <div class="cfc-face-top">
                  <span class="cf-type-tag">پاسخ</span>
                  <button type="button" class="cfc-speak-btn" id="cfcSpeakBack" title="پخش تلفظ">🔊</button>
                </div>
                <div class="cfc-face-main${backLong ? ' is-long' : ''}" dir="${backDir}">${esc(backText)}</div>
                ${isDeFront && it.plural && it.plural !== '–' ? `<div class="cfc-extra-line" dir="ltr">Plural: ${esc(it.plural)}</div>` : ''}
                ${it.ex ? `<div class="cfc-ex-box"><div dir="ltr">${esc(it.ex)}</div>${it.exMean ? `<div class="cfc-ex-fa">${esc(it.exMean)}</div>` : ''}</div>` : ''}
                ${it.source ? `<div class="cfc-src-line">📍 ${esc(it.source)}</div>` : ''}
                <div class="cfc-back-tools">
                  ${(it.type !== 'word' || it.ex) ? `<button type="button" class="btn btn-sm" id="cfcGrammarBtn">📖 تحلیل جمله</button>` : ''}
                  <button type="button" class="btn btn-sm" id="cfcManageBtn">🔖 مدیریت پوشه</button>
                </div>
              </div>
            </div>
          </div>
          <div class="cfc-bottom">
            <div class="cfc-rate-row${cfcState.flipped ? '' : ' hidden'}" id="cfcRateRow">
              <button type="button" class="status-btn bad" data-cfc-rate="bad">❌ بلد نبودم</button>
              <button type="button" class="status-btn medium" data-cfc-rate="medium">⚠️ نصفه</button>
              <button type="button" class="status-btn good" data-cfc-rate="good">✔️ بلدم</button>
            </div>
            <button type="button" class="btn btn-primary cfc-flip-btn${cfcState.flipped ? ' hidden' : ''}" id="cfcFlipBtn">🔄 نمایش پاسخ</button>
            <div class="cfc-nav-row">
              <button type="button" class="btn btn-sm" id="cfcPrevBtn" ${cfcState.index === 0 ? 'disabled' : ''}>→ قبلی</button>
              <button type="button" class="btn btn-sm" id="cfcNextBtn">بعدی ←</button>
            </div>
          </div>
        `;

        const flipCardInPlace = () => {
            cfcState.flipped = !cfcState.flipped;
            document.getElementById('cfcCard')?.classList.toggle('is-flipped', cfcState.flipped);
            document.getElementById('cfcFlipBtn')?.classList.toggle('hidden', cfcState.flipped);
            document.getElementById('cfcRateRow')?.classList.toggle('hidden', !cfcState.flipped);
        };
        document.getElementById('cfcCard')?.addEventListener('click', e => {
            if (e.target.closest('button')) return;
            flipCardInPlace();
        });
        document.getElementById('cfcFlipBtn')?.addEventListener('click', flipCardInPlace);
        document.getElementById('cfcSpeakFront')?.addEventListener('click', e => { e.stopPropagation(); speak(it.de, it.audio); });
        document.getElementById('cfcSpeakBack')?.addEventListener('click', e => { e.stopPropagation(); speak(it.de, it.audio); });
        document.getElementById('cfcGrammarBtn')?.addEventListener('click', e => {
            e.stopPropagation();
            if (it.type === 'word' && it.ex) {
                openGrammarExplainModal(it.ex, it.exMean || '', null, it.lessonId);
            } else {
                openGrammarExplainModal(it.de, it.fa || '', it.refId ? { id: it.refId, de: it.de, fa: it.fa } : null, it.lessonId);
            }
        });
        document.getElementById('cfcManageBtn')?.addEventListener('click', e => {
            e.stopPropagation();
            openSaveSheet(it, { showGrammar: it.type !== 'word', showMarks: false, allowEditFa: true });
        });
        document.getElementById('cfcPrevBtn')?.addEventListener('click', () => {
            if (cfcState.index > 0) {
                cfcState.index--;
                cfcState.flipped = false;
                renderFolderFlashcard();
            }
        });
        document.getElementById('cfcNextBtn')?.addEventListener('click', () => {
            cfcState.index++;
            cfcState.flipped = false;
            renderFolderFlashcard();
        });
        body.querySelectorAll('[data-cfc-rate]').forEach(btn => {
            btn.addEventListener('click', () => {
                cfcState.results.set(cfcState.index, btn.dataset.cfcRate);
                cfcState.index++;
                cfcState.flipped = false;
                renderFolderFlashcard();
            });
        });

        if (cfcState.autoPlay && !cfcState.flipped && isDeFront && it.de) {
            try { speak(it.de, it.audio); } catch (e) { }
        }
    }

    function bindCustomFoldersEvents() {
        document.getElementById('cfCreateFolderBtn')?.addEventListener('click', () => openCustomFolderModal(null));
        document.getElementById('cfPracticeAllBtn')?.addEventListener('click', () => {
            openFolderFlashcards(getAllUniqueSavedItemsForPractice(), 'همه ذخیره‌شده‌ها');
        });
        document.getElementById('cfcCloseBtn')?.addEventListener('click', closeFolderFlashcards);
        document.getElementById('modalFolderFlashcards')?.addEventListener('click', e => {
            if (e.target.id === 'modalFolderFlashcards') closeFolderFlashcards();
        });
        document.getElementById('cfcDirBtn')?.addEventListener('click', () => {
            cfcState.dir = cfcState.dir === 'de-fa' ? 'fa-de' : 'de-fa';
            cfcState.flipped = false;
            renderFolderFlashcard();
        });
        document.getElementById('cfcShuffleBtn')?.addEventListener('click', () => {
            cfcState.queue = shuffle(cfcState.queue.slice());
            cfcState.index = 0;
            cfcState.flipped = false;
            cfcState.results = new Map();
            renderFolderFlashcard();
            toast('🎲 کارت‌ها بُر خوردند', 'success');
        });
        document.getElementById('cfcAutoPlayBtn')?.addEventListener('click', () => {
            cfcState.autoPlay = !cfcState.autoPlay;
            renderFolderFlashcard();
        });
        document.addEventListener('keydown', e => {
            if (!cfcState.active) return;
            if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
            if (document.querySelector('#modalSaveSheet.active, #modalGrammarExplain.active')) return;
            if (e.key === 'Escape') { closeFolderFlashcards(); return; }
            if (cfcState.index >= cfcState.queue.length) return;
            if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                cfcState.flipped = !cfcState.flipped;
                document.getElementById('cfcCard')?.classList.toggle('is-flipped', cfcState.flipped);
                document.getElementById('cfcFlipBtn')?.classList.toggle('hidden', cfcState.flipped);
                document.getElementById('cfcRateRow')?.classList.toggle('hidden', !cfcState.flipped);
            } else if (e.key === 'ArrowLeft') {
                cfcState.index++;
                cfcState.flipped = false;
                renderFolderFlashcard();
            } else if (e.key === 'ArrowRight' && cfcState.index > 0) {
                cfcState.index--;
                cfcState.flipped = false;
                renderFolderFlashcard();
            }
        });
        document.getElementById('cfSearchInput')?.addEventListener('input', () => { cfHomeLimit = CF_CHUNK_SIZE; renderFoldersTab(); });
        document.getElementById('cfTypeFilter')?.addEventListener('change', () => { cfHomeLimit = CF_CHUNK_SIZE; renderFoldersTab(); });
        document.getElementById('cfSortSelect')?.addEventListener('change', () => { cfHomeLimit = CF_CHUNK_SIZE; renderFoldersTab(); });
        document.getElementById('cfBulkToggleBtn')?.addEventListener('click', () => {
            cfBulkMode = !cfBulkMode;
            if (!cfBulkMode) cfBulkSelectedIds.clear();
            renderFoldersTab();
        });
        document.getElementById('cfSaveSearchInput')?.addEventListener('input', () => { cfSaveLimit = CF_CHUNK_SIZE; renderSaveSheetFolders(); });

        // Folder Manager modal events
        document.getElementById('fmCloseBtn')?.addEventListener('click', closeFolderManagerModal);
        document.getElementById('modalFolderManager')?.addEventListener('click', e => {
            if (e.target.id === 'modalFolderManager') closeFolderManagerModal();
        });
        document.getElementById('fmSearchInput')?.addEventListener('input', () => { fmLimit = CF_CHUNK_SIZE; renderFolderManagerModal(); });
        document.getElementById('fmSearchClear')?.addEventListener('click', () => {
            const el = document.getElementById('fmSearchInput');
            if (el) { el.value = ''; el.focus(); }
            fmLimit = CF_CHUNK_SIZE;
            renderFolderManagerModal();
        });
        document.getElementById('fmSortSelect')?.addEventListener('change', () => { fmLimit = CF_CHUNK_SIZE; renderFolderManagerModal(); });
        document.getElementById('fmBulkToggleBtn')?.addEventListener('click', () => {
            fmBulkMode = !fmBulkMode;
            if (!fmBulkMode) fmBulkSelectedIds.clear();
            renderFolderManagerModal();
        });
        document.querySelectorAll('#fmFilterPills .fm-pill').forEach(pill => {
            pill.addEventListener('click', () => {
                fmFilterMode = pill.dataset.fmFilter || 'all';
                fmLimit = CF_CHUNK_SIZE;
                renderFolderManagerModal();
            });
        });

        // Bulk Assign modal events
        document.getElementById('baCloseBtn')?.addEventListener('click', closeBulkAssignModal);
        document.getElementById('baCancelBtn')?.addEventListener('click', closeBulkAssignModal);
        document.getElementById('baApplyBtn')?.addEventListener('click', applyBulkAssignChanges);
        document.getElementById('modalBulkAssign')?.addEventListener('click', e => {
            if (e.target.id === 'modalBulkAssign') closeBulkAssignModal();
        });
        document.getElementById('baSearchInput')?.addEventListener('input', () => { baLimit = CF_CHUNK_SIZE; renderBulkAssignModal(); });
        document.getElementById('baSearchClear')?.addEventListener('click', () => {
            const el = document.getElementById('baSearchInput');
            if (el) { el.value = ''; el.focus(); }
            baLimit = CF_CHUNK_SIZE;
            renderBulkAssignModal();
        });
        document.getElementById('baSortSelect')?.addEventListener('change', () => { baLimit = CF_CHUNK_SIZE; renderBulkAssignModal(); });
        document.getElementById('baQuickCreateForm')?.addEventListener('submit', e => {
            e.preventDefault();
            const input = document.getElementById('baQuickFolderName');
            const name = (input?.value || '').trim();
            if (!name) { toast('نام پوشه جدید را بنویسید', 'warning'); return; }
            const color = CF_COLORS[getCustomFolders().length % CF_COLORS.length];
            const nf = { id: 'fld-' + uid(), name, color, createdAt: Date.now(), items: [] };
            getCustomFolders().unshift(nf);
            baPendingOps.set(nf.id, 'add');
            if (input) input.value = '';
            save();
            renderBulkAssignModal();
            toast(`پوشه «${name}» ساخته و برای افزودن تیک خورد`, 'success');
        });

        document.getElementById('cfFolderModalClose')?.addEventListener('click', closeCustomFolderModal);
        document.getElementById('cfFolderCancelBtn')?.addEventListener('click', closeCustomFolderModal);
        document.getElementById('cfFolderSaveBtn')?.addEventListener('click', saveCustomFolderFromModal);
        document.getElementById('cfFolderNameInput')?.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); saveCustomFolderFromModal(); }
        });
        document.getElementById('modalCustomFolder')?.addEventListener('click', e => {
            if (e.target.id === 'modalCustomFolder') closeCustomFolderModal();
        });

        document.getElementById('cfSaveSheetClose')?.addEventListener('click', closeSaveSheet);
        document.getElementById('modalSaveSheet')?.addEventListener('click', e => {
            if (e.target.id === 'modalSaveSheet') closeSaveSheet();
        });

        ['cfMarkHeart', 'cfMarkStar', 'cfMarkFire'].forEach(btnId => {
            document.getElementById(btnId)?.addEventListener('click', () => {
                if (!cfSaveCtx) return;
                const level = btnId === 'cfMarkHeart' ? 'heart' : btnId === 'cfMarkStar' ? 'star' : 'fire';
                if (cfSaveCtx.wordObj) {
                    setWordMark(cfSaveCtx.wordObj.id, cfSaveCtx.wordObj[level] ? null : level);
                    renderSaveSheetMarks();
                    renderWordTable();
                    renderCards();
                } else if (cfSaveCtx.sentenceObj) {
                    const s = cfSaveCtx.sentenceObj;
                    const was = !!s[level];
                    s.heart = false; s.star = false; s.fire = false;
                    if (!was) s[level] = true;
                    save();
                    renderSaveSheetMarks();
                    toast(s[level] ? 'نشان ذخیره شد' : 'نشان برداشته شد', 'success');
                }
                if (typeof cfSaveCtx.onChange === 'function') cfSaveCtx.onChange();
            });
        });

        document.getElementById('cfQuickCreateForm')?.addEventListener('submit', e => {
            e.preventDefault();
            if (!cfSaveCtx) return;
            const input = document.getElementById('cfQuickFolderName');
            const name = (input?.value || '').trim();
            if (!name) { toast('نام مجموعه را بنویسید', 'warning'); return; }
            const color = CF_COLORS[getCustomFolders().length % CF_COLORS.length];
            const newFolder = {
                id: 'fld-' + uid(),
                name,
                color,
                createdAt: Date.now(),
                items: []
            };
            getCustomFolders().unshift(newFolder);
            toggleItemInCustomFolder(newFolder.id, cfSaveCtx.item);
            if (input) input.value = '';
            renderSaveSheetFolders();
            if (typeof cfSaveCtx.onChange === 'function') cfSaveCtx.onChange();
            const cfTab = document.getElementById('tab-folders');
            if (cfTab && !cfTab.classList.contains('hidden')) renderFoldersTab();
            toast(`مجموعه «${name}» ساخته و ذخیره شد`, 'success');
        });
    }

    // ═══════════════════════════════════════════════════════════════════
    // SEQUENTIAL VOCAB / CARDS / FOLDER PLAYER (with Auto-Scroll)
    // ═══════════════════════════════════════════════════════════════════
    const VSP_SPEEDS = [0.75, 1, 1.25, 1.5];
    const VSP_REPEATS = [1, 2, 3, 5];
    const VSP_REPEAT_KEY = 'german-vocab-vsp-repeat';
    let savedVspRepeatIdx = 0;
    try {
        const rawRep = parseInt(localStorage.getItem(VSP_REPEAT_KEY) || '0', 10);
        if (!Number.isNaN(rawRep) && rawRep >= 0 && rawRep < VSP_REPEATS.length) savedVspRepeatIdx = rawRep;
    } catch (e) { }
    const vspState = {
        active: false,
        playing: false,
        source: 'list', // 'list' | 'cards' | 'folder'
        queue: [],
        listWords: [],
        cardWords: [],
        index: 0,
        speedIdx: 1,
        repeatIdx: savedVspRepeatIdx,
        currentRepeat: 0,
        loop: false,
        autoScroll: true,
        includeExample: false,
        timer: null,
        runToken: 0,
        inViewList: false,
        inViewCards: false,
        audio: null
    };

    function getActiveTabName() {
        const active = document.querySelector('.tab.active');
        return active ? active.dataset.tab : 'list';
    }

    function getCurrentVisibleVocabQueue() {
        const tab = getActiveTabName();
        if (tab === 'cards') return vspState.cardWords;
        if (tab === 'list') return vspState.listWords;
        return [];
    }

    function wordToVspItem(w) {
        return {
            id: w.id,
            de: getFullGermanWord(w),
            fa: w.fa || '',
            audio: w.audio || '',
            ex: w.ex || '',
            exAudio: w.exAudio || ''
        };
    }

    function syncVocabPlayerQueueAfterRender(tabName) {
        const activeTab = getActiveTabName();
        if (activeTab === tabName && vspState.source === tabName) {
            const words = tabName === 'cards' ? vspState.cardWords : vspState.listWords;
            const prevId = vspState.queue[vspState.index]?.id;
            vspState.queue = words.map(wordToVspItem);
            if (!vspState.queue.length) {
                stopVocabSeqPlayer();
            } else if (prevId) {
                const newIdx = vspState.queue.findIndex(x => x.id === prevId);
                if (newIdx >= 0) vspState.index = newIdx;
                else {
                    vspState.index = 0;
                    if (vspState.playing) stopVocabSeqPlayer();
                }
            } else {
                vspState.index = 0;
            }
            updateVocabPlayerUI();
            highlightActiveVocabItem();
        }
        requestAnimationFrame(() => updateVocabPlayerVisibility());
    }

    function isElementVisibleInViewport(el) {
        if (!el) return false;
        const rect = el.getBoundingClientRect();
        const vh = window.innerHeight || document.documentElement.clientHeight || 800;
        return rect.height > 0 && rect.bottom > 40 && rect.top < vh - 20;
    }

    function updateVocabPlayerVisibility() {
        const player = document.getElementById('vocabSeqPlayer');
        if (!player) return;
        const mainApp = document.getElementById('mainApp');
        const mainVisible = mainApp && !mainApp.classList.contains('hidden');
        const tab = getActiveTabName();

        let shouldShow = false;
        if (mainVisible) {
            if (tab === 'list' && vspState.listWords.length > 0) {
                const el = document.getElementById('wordTableContainer');
                shouldShow = vspState.playing || vspState.inViewList || isElementVisibleInViewport(el);
            } else if (tab === 'cards' && vspState.cardWords.length > 0) {
                const el = document.getElementById('cardsContainer');
                shouldShow = vspState.playing || vspState.inViewCards || isElementVisibleInViewport(el);
            } else if (tab === 'folders' && vspState.active && vspState.source === 'folder' && vspState.queue.length > 0) {
                shouldShow = true;
            }
        }

        player.classList.toggle('hidden', !shouldShow);
        document.body.classList.toggle('vsp-visible', shouldShow);
        if (shouldShow) {
            if ((tab === 'list' || tab === 'cards') && vspState.source !== tab && !vspState.playing) {
                vspState.source = tab;
                vspState.queue = getCurrentVisibleVocabQueue().map(wordToVspItem);
                vspState.index = 0;
            } else if ((tab === 'list' || tab === 'cards') && vspState.source === tab && !vspState.queue.length) {
                vspState.queue = getCurrentVisibleVocabQueue().map(wordToVspItem);
            }
            updateVocabPlayerUI();
        }
    }

    function clearVocabHighlights() {
        document.querySelectorAll('.vocab-playing-active').forEach(el => el.classList.remove('vocab-playing-active'));
    }

    function highlightActiveVocabItem() {
        clearVocabHighlights();
        if (!vspState.active || !vspState.queue.length) return;
        const item = vspState.queue[vspState.index];
        if (!item) return;
        let targetEl = null;
        if (vspState.source === 'list') {
            targetEl = document.querySelector(`#wordTableContainer tr[data-id="${CSS.escape(item.id)}"]`);
        } else if (vspState.source === 'cards') {
            targetEl = document.querySelector(`#cardsContainer .word-card[data-card-id="${CSS.escape(item.id)}"]`);
        } else if (vspState.source === 'folder') {
            targetEl = document.querySelector(`#cfDetailView .cf-item-card[data-cf-item-id="${CSS.escape(item.id)}"]`);
        }
        if (targetEl) {
            targetEl.classList.add('vocab-playing-active');
            if (vspState.autoScroll && vspState.playing) {
                try { targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { }
            }
        }
    }

    function updateVocabPlayerUI() {
        const badge = document.getElementById('vspSourceBadge');
        const title = document.getElementById('vspTitle');
        const sub = document.getElementById('vspSub');
        const counter = document.getElementById('vspCounter');
        const playBtn = document.getElementById('vspPlayBtn');
        const prevBtn = document.getElementById('vspPrevBtn');
        const nextBtn = document.getElementById('vspNextBtn');
        const prog = document.getElementById('vspProgress');
        const speedBtns = [document.getElementById('vspSpeedBtn'), document.getElementById('vspSpeedBtnMobile')].filter(Boolean);
        const repeatQuickBtn = document.getElementById('vspRepeatQuickBtn');
        const loopBtns = [document.getElementById('vspLoopBtn'), document.getElementById('vspLoopBtnMobile')].filter(Boolean);
        const autoBtns = [document.getElementById('vspAutoScrollBtn'), document.getElementById('vspAutoScrollBtnMobile')].filter(Boolean);
        const modeBtns = [document.getElementById('vspModeBtn'), document.getElementById('vspModeBtnMobile')].filter(Boolean);

        const queue = vspState.queue;
        const cur = queue[vspState.index] || null;
        const repeatTotal = VSP_REPEATS[vspState.repeatIdx] || 1;
        if (badge) badge.textContent = vspState.source === 'cards' ? '📇' : vspState.source === 'folder' ? '🔖' : '📋';
        if (title) title.textContent = cur ? cur.de : '—';
        if (sub) {
            if (cur) {
                const baseSub = cur.fa || (vspState.playing ? 'در حال پخش...' : 'آماده پخش');
                const repPrefix = (vspState.playing && repeatTotal > 1 && vspState.currentRepeat > 0)
                    ? `تکرار ${vspState.currentRepeat}/${repeatTotal} · `
                    : '';
                sub.textContent = repPrefix + baseSub;
            } else {
                sub.textContent = 'لغتی برای پخش نیست';
            }
        }
        if (counter) counter.textContent = queue.length ? `${vspState.index + 1} / ${queue.length}` : '0 / 0';
        if (playBtn) {
            playBtn.innerHTML = vspState.playing
                ? '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
                : '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
            playBtn.classList.toggle('is-playing', !!vspState.playing);
        }
        if (prevBtn) prevBtn.disabled = !queue.length || (vspState.index <= 0 && !vspState.loop);
        if (nextBtn) nextBtn.disabled = !queue.length || (vspState.index >= queue.length - 1 && !vspState.loop);
        if (prog) {
            prog.min = 0;
            prog.max = Math.max(0, queue.length - 1);
            prog.value = Math.min(vspState.index, Math.max(0, queue.length - 1));
            const pct = queue.length > 1 ? (vspState.index / (queue.length - 1)) * 100 : 0;
            prog.style.setProperty('--vsp-pct', `${pct}%`);
        }
        speedBtns.forEach(b => { b.textContent = `${VSP_SPEEDS[vspState.speedIdx]}×`; });
        document.querySelectorAll('[data-vsp-repeat]').forEach(btn => {
            const val = parseInt(btn.dataset.vspRepeat, 10);
            btn.classList.toggle('active', val === repeatTotal);
            btn.setAttribute('aria-pressed', val === repeatTotal ? 'true' : 'false');
        });
        if (repeatQuickBtn) {
            repeatQuickBtn.textContent = `🔁 ${repeatTotal}×`;
            repeatQuickBtn.classList.toggle('active', repeatTotal > 1);
        }
        loopBtns.forEach(b => {
            b.classList.toggle('active', vspState.loop);
            b.textContent = vspState.loop ? '🔁 تکرار لیست: روشن' : '🔁 تکرار لیست';
        });
        autoBtns.forEach(b => { b.classList.toggle('active', vspState.autoScroll); });
        modeBtns.forEach(b => {
            b.textContent = vspState.includeExample ? 'لغت + مثال' : 'فقط لغت';
            b.classList.toggle('active', vspState.includeExample);
            b.classList.toggle('hidden', vspState.source === 'folder');
        });
    }

    function cancelVspSpeechOnly() {
        if (vspState.timer) { clearTimeout(vspState.timer); vspState.timer = null; }
        if (vspState.audio) {
            try { vspState.audio.pause(); vspState.audio.currentTime = 0; } catch (e) { }
            vspState.audio = null;
        }
        if (window.speechSynthesis) {
            try { window.speechSynthesis.cancel(); } catch (e) { }
        }
    }

    function stopVocabSeqPlayer() {
        vspState.runToken++;
        vspState.playing = false;
        vspState.active = false;
        cancelVspSpeechOnly();
        clearVocabHighlights();
        updateVocabPlayerUI();
        updateVocabPlayerVisibility();
    }

    function playSingleVspUtterance(text, audioUrl, token) {
        return new Promise(resolve => {
            if (token !== vspState.runToken || !vspState.playing) return resolve(false);
            let settled = false;
            let safetyTimer = null;
            const finish = val => {
                if (settled) return;
                settled = true;
                if (safetyTimer) { clearTimeout(safetyTimer); safetyTimer = null; }
                resolve(val);
            };
            const cleanText = String(text || '').trim();
            const speed = VSP_SPEEDS[vspState.speedIdx] || 1;
            const runTTS = () => {
                if (token !== vspState.runToken || !vspState.playing) return finish(false);
                if (!cleanText || !('speechSynthesis' in window)) return finish(true);
                try {
                    window.speechSynthesis.cancel();
                    const u = new SpeechSynthesisUtterance(cleanText);
                    u.lang = 'de-DE';
                    u.rate = Math.max(0.5, Math.min(2, 0.9 * speed));
                    u.onend = () => finish(token === vspState.runToken && vspState.playing);
                    u.onerror = () => finish(token === vspState.runToken && vspState.playing);
                    const estMs = Math.max(2600, Math.min(12000, Math.round((cleanText.length * 160) / speed) + 1400));
                    safetyTimer = setTimeout(() => finish(token === vspState.runToken && vspState.playing), estMs);
                    window.speechSynthesis.speak(u);
                } catch (e) {
                    finish(true);
                }
            };
            const direct = audioUrl ? toDirectAudioUrl(audioUrl) : '';
            if (direct) {
                try {
                    const a = new Audio(direct);
                    a.playbackRate = speed;
                    vspState.audio = a;
                    a.onended = () => { if (vspState.audio === a) vspState.audio = null; finish(token === vspState.runToken && vspState.playing); };
                    a.onerror = () => { if (vspState.audio === a) vspState.audio = null; runTTS(); };
                    a.play().catch(() => { if (vspState.audio === a) vspState.audio = null; runTTS(); });
                    return;
                } catch (e) { }
            }
            runTTS();
        });
    }

    async function playVspCurrentIndex() {
        cancelVspSpeechOnly();
        if (!vspState.queue.length) { stopVocabSeqPlayer(); return; }
        const token = ++vspState.runToken;
        vspState.active = true;
        vspState.playing = true;
        const item = vspState.queue[vspState.index];
        vspState.currentRepeat = 1;
        updateVocabPlayerUI();
        highlightActiveVocabItem();

        for (let rep = 1; rep <= (VSP_REPEATS[vspState.repeatIdx] || 1); rep++) {
            if (token !== vspState.runToken || !vspState.playing) return;
            vspState.currentRepeat = rep;
            updateVocabPlayerUI();

            const ok1 = await playSingleVspUtterance(item.de, item.audio, token);
            if (!ok1 || token !== vspState.runToken || !vspState.playing) return;

            if (vspState.includeExample && vspState.source !== 'folder' && item.ex) {
                await new Promise(r => { vspState.timer = setTimeout(r, 320); });
                if (token !== vspState.runToken || !vspState.playing) return;
                const ok2 = await playSingleVspUtterance(item.ex, item.exAudio, token);
                if (!ok2 || token !== vspState.runToken || !vspState.playing) return;
            }

            if (rep < (VSP_REPEATS[vspState.repeatIdx] || 1)) {
                await new Promise(r => { vspState.timer = setTimeout(r, 450); });
                if (token !== vspState.runToken || !vspState.playing) return;
            }
        }

        vspState.currentRepeat = 0;
        vspState.timer = setTimeout(() => {
            if (token !== vspState.runToken || !vspState.playing) return;
            if (vspState.index < vspState.queue.length - 1) {
                vspState.index++;
                playVspCurrentIndex();
            } else if (vspState.loop && vspState.queue.length > 0) {
                vspState.index = 0;
                playVspCurrentIndex();
            } else {
                vspState.playing = false;
                updateVocabPlayerUI();
                toast('✅ پخش لیست تمام شد', 'success');
            }
        }, 550);
    }

    function startFolderSeqPlayback(folderId, customItems) {
        const folder = getCustomFolder(folderId);
        if (!folder) return;
        const items = Array.isArray(customItems) ? customItems : (folder.items || []);
        if (!items.length) { toast('این مجموعه هنوز خالی است', 'warning'); return; }
        cfSelectedFolderId = folderId;
        switchTab('folders');
        vspState.source = 'folder';
        vspState.queue = items.map(it => ({
            id: it.id,
            de: it.de || '',
            fa: it.fa || '',
            audio: it.audio || '',
            ex: '',
            exAudio: ''
        }));
        vspState.index = 0;
        vspState.active = true;
        updateVocabPlayerVisibility();
        playVspCurrentIndex();
    }

    function bindVocabSeqPlayerEvents() {
        // Ensure player sits directly on document.body so it ALWAYS spans 100% of the viewport width
        const playerEl = document.getElementById('vocabSeqPlayer');
        if (playerEl && playerEl.parentElement !== document.body) {
            document.body.appendChild(playerEl);
        }

        const bindClickBoth = (idA, idB, handler) => {
            document.getElementById(idA)?.addEventListener('click', handler);
            document.getElementById(idB)?.addEventListener('click', handler);
        };

        document.getElementById('vspPlayBtn')?.addEventListener('click', () => {
            const tab = getActiveTabName();
            if ((tab === 'list' || tab === 'cards') && vspState.source !== tab) {
                vspState.source = tab;
                vspState.queue = getCurrentVisibleVocabQueue().map(wordToVspItem);
                vspState.index = 0;
            }
            if (!vspState.queue.length) {
                vspState.queue = getCurrentVisibleVocabQueue().map(wordToVspItem);
            }
            if (!vspState.queue.length) return;
            if (vspState.playing) {
                vspState.runToken++;
                vspState.playing = false;
                cancelVspSpeechOnly();
                updateVocabPlayerUI();
            } else {
                playVspCurrentIndex();
            }
        });
        document.getElementById('vspPrevBtn')?.addEventListener('click', () => {
            if (!vspState.queue.length) return;
            if (vspState.index > 0) vspState.index--;
            else if (vspState.loop) vspState.index = vspState.queue.length - 1;
            if (vspState.playing) playVspCurrentIndex();
            else { vspState.active = true; updateVocabPlayerUI(); highlightActiveVocabItem(); }
        });
        document.getElementById('vspNextBtn')?.addEventListener('click', () => {
            if (!vspState.queue.length) return;
            if (vspState.index < vspState.queue.length - 1) vspState.index++;
            else if (vspState.loop) vspState.index = 0;
            if (vspState.playing) playVspCurrentIndex();
            else { vspState.active = true; updateVocabPlayerUI(); highlightActiveVocabItem(); }
        });
        document.getElementById('vspProgress')?.addEventListener('input', e => {
            if (!vspState.queue.length) return;
            const idx = parseInt(e.target.value, 10);
            if (Number.isNaN(idx)) return;
            vspState.index = Math.max(0, Math.min(vspState.queue.length - 1, idx));
            vspState.active = true;
            if (vspState.playing) playVspCurrentIndex();
            else { updateVocabPlayerUI(); highlightActiveVocabItem(); }
        });
        bindClickBoth('vspSpeedBtn', 'vspSpeedBtnMobile', () => {
            vspState.speedIdx = (vspState.speedIdx + 1) % VSP_SPEEDS.length;
            updateVocabPlayerUI();
        });
        const setVspRepeatIdx = (newIdx) => {
            vspState.repeatIdx = Math.max(0, Math.min(VSP_REPEATS.length - 1, newIdx));
            try { localStorage.setItem(VSP_REPEAT_KEY, String(vspState.repeatIdx)); } catch (e) { }
            updateVocabPlayerUI();
            const rep = VSP_REPEATS[vspState.repeatIdx];
            toast(rep === 1 ? 'هر لغت ۱ بار پخش می‌شود' : `هر لغت ${rep} بار تکرار می‌شود`, 'success');
        };
        document.querySelectorAll('[data-vsp-repeat]').forEach(btn => {
            btn.addEventListener('click', () => {
                const val = parseInt(btn.dataset.vspRepeat, 10);
                const idx = VSP_REPEATS.indexOf(val);
                if (idx >= 0) setVspRepeatIdx(idx);
            });
        });
        document.getElementById('vspRepeatQuickBtn')?.addEventListener('click', () => {
            setVspRepeatIdx((vspState.repeatIdx + 1) % VSP_REPEATS.length);
        });
        bindClickBoth('vspLoopBtn', 'vspLoopBtnMobile', () => {
            vspState.loop = !vspState.loop;
            updateVocabPlayerUI();
        });
        bindClickBoth('vspAutoScrollBtn', 'vspAutoScrollBtnMobile', () => {
            vspState.autoScroll = !vspState.autoScroll;
            updateVocabPlayerUI();
            if (vspState.autoScroll) highlightActiveVocabItem();
        });
        bindClickBoth('vspModeBtn', 'vspModeBtnMobile', () => {
            vspState.includeExample = !vspState.includeExample;
            updateVocabPlayerUI();
        });
        document.getElementById('vspMoreBtn')?.addEventListener('click', () => {
            const drawer = document.getElementById('vspOptionsDrawer');
            const btn = document.getElementById('vspMoreBtn');
            if (!drawer || !btn) return;
            const willOpen = drawer.classList.contains('hidden');
            drawer.classList.toggle('hidden', !willOpen);
            btn.classList.toggle('active', willOpen);
            btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        });
        document.getElementById('vspStopBtn')?.addEventListener('click', () => {
            const drawer = document.getElementById('vspOptionsDrawer');
            const btn = document.getElementById('vspMoreBtn');
            if (drawer) drawer.classList.add('hidden');
            if (btn) { btn.classList.remove('active'); btn.setAttribute('aria-expanded', 'false'); }
            stopVocabSeqPlayer();
        });

        // Observe when word list or cards container actually enter the viewport
        if ('IntersectionObserver' in window) {
            const io = new IntersectionObserver(entries => {
                entries.forEach(entry => {
                    if (entry.target.id === 'wordTableContainer') vspState.inViewList = entry.isIntersecting;
                    if (entry.target.id === 'cardsContainer') vspState.inViewCards = entry.isIntersecting;
                });
                updateVocabPlayerVisibility();
            }, { threshold: 0.01 });
            const lc = document.getElementById('wordTableContainer');
            const cc = document.getElementById('cardsContainer');
            if (lc) io.observe(lc);
            if (cc) io.observe(cc);
        }
        window.addEventListener('scroll', updateVocabPlayerVisibility, { passive: true });
        window.addEventListener('resize', updateVocabPlayerVisibility, { passive: true });
    }

    init();
    watchModalFocus();
    setupA11y();
    updateVocabPlayerVisibility();

    // file 6----------------------------------------------------------------------------------------------------------------------------------------------------------------------------






    //   JS - 1(state + helpers + normalize * + SRS + toggle helpers + autoplay)
    //   +
    //   JS - 2(book / lesson + renderWordTable + renderCards + folders + article practice)
    //   +
    //   JS - 3(practice + quiz + grammar + verbs + article quiz)
    //   +
    //   JS - 4(sentence audio + grammar explain + wordView / Edit + content + story reader)
    //   +
    //   JS - 5(videos + audios + playlists + sticky player + FAB + admin)
    //   +
    //   JS - 6(favorites + export + import + sort + switchTab + renderAll + bindEvents + init)
})();


