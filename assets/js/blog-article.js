/* Static article enhancements: progress, sharing, reading list, and printing. */
(function () {
  'use strict';

  var STORAGE_KEY = 'asilva:blog:reading-list:v1';
  var toastTimer = null;

  function toast(message) {
    var element = document.getElementById('toast');
    if (!element) return;
    if (toastTimer) window.clearTimeout(toastTimer);
    element.textContent = message;
    element.classList.add('show');
    toastTimer = window.setTimeout(function () {
      element.classList.remove('show');
    }, 3600);
  }

  function readingProgress() {
    var progress = document.querySelector('[data-article-progress]');
    var article = document.querySelector('[data-article-body]');
    if (!progress || !article) return;
    var bar = progress.querySelector('[data-article-progress-bar]') || progress.firstElementChild;
    if (!bar) return;
    var frame = 0;
    var motion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var reduced = !!(motion && motion.matches);

    function update() {
      frame = 0;
      var top = article.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop || 0);
      var scroll = window.pageYOffset || document.documentElement.scrollTop || 0;
      var end = top + article.offsetHeight - (window.innerHeight || document.documentElement.clientHeight || 0);
      var fraction = end <= top ? (scroll >= top ? 1 : 0) : (scroll - top) / (end - top);
      fraction = Math.max(0, Math.min(1, fraction));
      var percentage = Math.round(fraction * 100);
      progress.style.setProperty('--article-progress', String(fraction));
      progress.setAttribute('data-progress', String(percentage));
      if (reduced) {
        /* Width changes communicate position without a sliding/scaling effect. */
        bar.style.transform = 'none';
        bar.style.width = percentage + '%';
      } else {
        bar.style.width = '100%';
        bar.style.transform = 'scaleX(' + fraction + ')';
      }
    }

    function schedule() {
      if (!frame) {
        frame = window.requestAnimationFrame ? window.requestAnimationFrame(update) : window.setTimeout(update, 16);
      }
    }

    function motionChanged(event) {
      reduced = event.matches;
      schedule();
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('load', schedule, { once: true });
    window.addEventListener('pageshow', schedule);
    if (motion) {
      if (typeof motion.addEventListener === 'function') motion.addEventListener('change', motionChanged);
      else if (typeof motion.addListener === 'function') motion.addListener(motionChanged);
    }
    schedule();
  }

  function articleDetails() {
    var canonical = document.querySelector('link[rel="canonical"]');
    var heading = document.querySelector('.blog-article h1');
    var lede = document.querySelector('.article-lede');
    return {
      title: heading ? heading.textContent.trim() : document.title,
      text: lede ? lede.textContent.trim() : '',
      url: canonical ? canonical.href : window.location.href.split('#')[0]
    };
  }

  function legacyCopy(url) {
    var previousFocus = document.activeElement;
    var field = document.createElement('textarea');
    field.value = url;
    field.setAttribute('readonly', '');
    field.setAttribute('aria-hidden', 'true');
    field.style.position = 'fixed';
    field.style.left = '-9999px';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length);
    var copied = false;
    try {
      copied = typeof document.execCommand === 'function' && document.execCommand('copy');
    } catch (_) {
      copied = false;
    }
    field.remove();
    if (previousFocus && typeof previousFocus.focus === 'function') {
      try { previousFocus.focus({ preventScroll: true }); } catch (_) { /* no-op */ }
    }
    return copied;
  }

  async function copyLink(url) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(url);
        toast('Article link copied to your clipboard.');
        return;
      } catch (_) {
        /* Use the selection-based fallback below. */
      }
    }
    if (legacyCopy(url)) {
      toast('Article link copied to your clipboard.');
    } else {
      toast('Could not copy automatically. Copy the URL from your browser’s address bar.');
    }
  }

  function sharing() {
    var button = document.querySelector('[data-article-share]');
    if (!button) return;
    button.disabled = false;
    button.addEventListener('click', async function () {
      var details = articleDetails();
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share(details);
          toast('Article shared.');
          return;
        } catch (error) {
          if (error && error.name === 'AbortError') return;
          /* Native sharing can be present but unavailable; copying still works. */
        }
      }
      await copyLink(details.url);
    });
  }

  function readList() {
    try {
      var parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (slug, index) {
        return typeof slug === 'string' && parsed.indexOf(slug) === index;
      });
    } catch (_) {
      return [];
    }
  }

  function writeList(list) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch (_) {
      return false;
    }
  }

  function readingList() {
    var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-article-save]'));
    if (!buttons.length) return;

    function slugFor(button) {
      return button.getAttribute('data-article-save') || document.body.getAttribute('data-article-slug') || '';
    }

    function sync() {
      var list = readList();
      buttons.forEach(function (button) {
        var saved = list.indexOf(slugFor(button)) !== -1;
        button.setAttribute('aria-pressed', String(saved));
        var label = button.querySelector('[data-article-save-label]');
        if (label) label.textContent = saved ? 'Saved to reading list' : 'Save to reading list';
        button.setAttribute('aria-label', saved ? 'Remove article from reading list' : 'Save article to reading list');
        button.title = saved ? 'Remove from your reading list' : 'Save to your reading list';
      });
    }

    buttons.forEach(function (button) {
      button.disabled = false;
      button.addEventListener('click', function () {
        var slug = slugFor(button);
        if (!slug) {
          toast('This article cannot be added to the reading list.');
          return;
        }
        var list = readList();
        var position = list.indexOf(slug);
        var saving = position === -1;
        if (saving) list.push(slug);
        else list.splice(position, 1);
        if (!writeList(list)) {
          toast('Reading list storage is unavailable in this browser.');
          sync();
          return;
        }
        sync();
        toast(saving ? 'Saved to your reading list.' : 'Removed from your reading list.');
      });
    });

    window.addEventListener('storage', function (event) {
      if (event.key === STORAGE_KEY || event.key === null) sync();
    });
    sync();
  }

  function printing() {
    var button = document.querySelector('[data-article-print]');
    if (!button) return;
    button.disabled = false;
    button.addEventListener('click', function () {
      if (typeof window.print === 'function') window.print();
      else toast('Use your browser menu to print this article.');
    });
  }

  function init() {
    readingProgress();
    sharing();
    readingList();
    printing();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
