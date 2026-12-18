/**
 * modules/blog.js — filterable publication archive and decorative domain field.
 * Classic script; loaded by assets/js/boot.js only on the blog page.
 */
(function (root) {
  'use strict';

  const NS = (root.ASilva = root.ASilva || {});
  const doc = root.document;
  const STORAGE_KEY = 'asilva:blog:reading-list:v1';
  const DOMAIN_IDS = [
    'drr-cca-resilience',
    'wellbeing-personal-resilience',
    'systems-strategic-thinking',
    'ai-data-digital-divide'
  ];
  const DOMAIN_LABELS = {
    'drr-cca-resilience': 'DRR–CCA & Resilience',
    'wellbeing-personal-resilience': 'Well-Being & Personal Resilience',
    'systems-strategic-thinking': 'Systems, Innovation & Strategy',
    'ai-data-digital-divide': 'AI, Data & Digital Inclusion'
  };
  const SORTS = new Set(['newest', 'oldest', 'shortest']);

  function string(value) {
    return value == null ? '' : String(value).trim();
  }

  function escapeHtml(value) {
    return NS.util.escapeHtml(string(value));
  }

  function escapeAttr(value) {
    return NS.util.escapeAttr(string(value));
  }

  function validSlug(value) {
    const slug = string(value).toLowerCase();
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : '';
  }

  function siteBase() {
    if (root.ASilvaShell && root.ASilvaShell.base) {
      return string(root.ASilvaShell.base).replace(/([^/])$/, '$1/');
    }
    /* Clean URLs (/blog or /blog/) and blog.html both resolve to the same root. */
    const path = root.location.pathname;
    const match = /^(.*)\/blog(?:\.html|\/index\.html|\/)?$/.exec(path);
    if (match) return match[1] + '/';
    return './';
  }

  function articleUrl(slug) {
    const clean = validSlug(slug);
    if (!clean) return '';
    try {
      const url = new root.URL(siteBase() + 'blog/' + encodeURIComponent(clean), root.location.href);
      if (!/^(https?|file):$/.test(url.protocol)) return '';
      return url.href;
    } catch (_) {
      return '';
    }
  }

  function manifestUrl() {
    try {
      return new root.URL(siteBase() + 'assets/data/blog/index.json', root.location.href).href;
    } catch (_) {
      return siteBase() + 'assets/data/blog/index.json';
    }
  }

  function slugify(value) {
    return string(value).toLowerCase()
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  function inferDomain(post) {
    const candidates = [post.domain, post.domainId, post.topic, post.category]
      .concat(Array.isArray(post.domains) ? post.domains : []);
    for (const candidate of candidates) {
      const id = slugify(candidate);
      if (DOMAIN_IDS.indexOf(id) !== -1) return id;
    }

    /* Older manifests predate domains. This fallback keeps them useful without
       inventing metadata: only explicit subject words select a specialist domain. */
    const text = [post.title, post.excerpt, (post.tags || []).join(' ')].join(' ').toLowerCase();
    if (/\b(ai|artificial intelligence|digital divide|digital|algorithm|data)\b/.test(text)) {
      return 'ai-data-digital-divide';
    }
    if (/\b(wellbeing|well-being|personal resilience|burnout|mental health)\b/.test(text)) {
      return 'wellbeing-personal-resilience';
    }
    if (/\b(drr|cca|disaster|climate|hazard|adaptation)\b/.test(text)) {
      return 'drr-cca-resilience';
    }
    return 'systems-strategic-thinking';
  }

  function validDate(value) {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(string(value));
    if (!match) return { date: '', timestamp: 0 };
    const timestamp = Date.parse(match[1] + 'T00:00:00Z');
    if (!Number.isFinite(timestamp)) return { date: '', timestamp: 0 };
    return { date: match[1], timestamp };
  }

  function searchNormal(value) {
    const input = string(value).toLowerCase();
    return (input.normalize ? input.normalize('NFKD') : input)
      .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  }

  function normalizeManifest(manifest) {
    if (!manifest || !Array.isArray(manifest.posts)) {
      throw new Error('Blog manifest does not contain a posts array');
    }
    const seen = new Set();
    const posts = [];
    manifest.posts.forEach(function (raw, index) {
      if (!raw || string(raw.status).toLowerCase() !== 'published') return;
      const slug = validSlug(raw.slug);
      const title = string(raw.title);
      if (!slug || !title || seen.has(slug)) return;
      seen.add(slug);
      const date = validDate(raw.date || raw.publishedAt || raw.published);
      const minutes = Number(raw.readingMinutes != null ? raw.readingMinutes : (raw.readingTime || raw.minutes));
      const domain = inferDomain(raw);
      const tags = (Array.isArray(raw.tags) ? raw.tags : [])
        .map(string).filter(Boolean).slice(0, 12);
      const post = {
        slug: slug,
        title: title,
        excerpt: string(raw.excerpt || raw.summary || raw.description),
        date: date.date,
        timestamp: date.timestamp,
        tags: tags,
        readingMinutes: Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : null,
        domain: domain,
        domainLabel: DOMAIN_LABELS[domain],
        featured: raw.featured === true || manifest.featured === slug,
        order: index,
        url: articleUrl(slug)
      };
      post.searchText = searchNormal([
        post.title, post.excerpt, post.tags.join(' '), post.domain, post.domainLabel
      ].join(' '));
      posts.push(post);
    });
    return posts.sort(function (a, b) {
      return b.timestamp - a.timestamp || a.order - b.order;
    });
  }

  function formatDate(post) {
    if (!post.date) return '';
    try {
      return new Intl.DateTimeFormat('en', {
        year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC'
      }).format(new Date(post.timestamp));
    } catch (_) {
      return post.date;
    }
  }

  function metaHtml(post) {
    const parts = [];
    if (post.date) {
      parts.push('<span><time datetime="' + escapeAttr(post.date) + '">' +
        escapeHtml(formatDate(post)) + '</time></span>');
    }
    if (post.readingMinutes) {
      parts.push('<span>' + post.readingMinutes + ' min read</span>');
    }
    return '<div class="blog-card-meta">' + parts.join('') + '</div>';
  }

  function tagsHtml(tags) {
    if (!tags.length) return '<ul class="blog-tag-list" aria-label="Topics"></ul>';
    return '<ul class="blog-tag-list" aria-label="Topics">' + tags.map(function (tag) {
      return '<li>' + escapeHtml(tag) + '</li>';
    }).join('') + '</ul>';
  }

  function bookmarkSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"></path></svg>';
  }

  function saveButtonHtml(post, saved) {
    const isSaved = saved.has(post.slug);
    const action = isSaved ? 'Remove' : 'Save';
    return '<button type="button" class="blog-save" data-blog-save="' + escapeAttr(post.slug) +
      '" aria-pressed="' + String(isSaved) + '" aria-label="' + escapeAttr(action + ' ' + post.title +
      (isSaved ? ' from' : ' to') + ' reading list') + '">' + bookmarkSvg() +
      '<span>' + (isSaved ? 'Saved' : 'Save') + '</span></button>';
  }

  function cardHtml(post, index, saved) {
    return '<li class="blog-list-item"><article class="blog-card" data-domain="' +
      escapeAttr(post.domain) + '" data-slug="' + escapeAttr(post.slug) + '">' +
      '<span class="blog-card-index" aria-hidden="true">' + String(index + 1).padStart(2, '0') + '</span>' +
      '<div><p class="blog-card-domain">' + escapeHtml(post.domainLabel) + '</p>' +
      '<h2><a href="' + escapeAttr(post.url) + '">' + escapeHtml(post.title) + '</a></h2>' +
      metaHtml(post) +
      '<p class="blog-card-excerpt">' + escapeHtml(post.excerpt) + '</p>' +
      '<div class="blog-card-footer">' + tagsHtml(post.tags) + saveButtonHtml(post, saved) +
      '</div></div></article></li>';
  }

  function featuredHtml(post, saved) {
    return '<article class="blog-featured-card" data-domain="' + escapeAttr(post.domain) +
      '" data-slug="' + escapeAttr(post.slug) + '">' +
      '<div class="blog-featured-visual" aria-hidden="true"><span class="blog-featured-mark">' +
      escapeHtml(post.title.charAt(0).toUpperCase()) + '</span></div>' +
      '<div class="blog-featured-body"><p class="blog-card-domain">' + escapeHtml(post.domainLabel) + '</p>' +
      '<h2><a href="' + escapeAttr(post.url) + '">' + escapeHtml(post.title) + '</a></h2>' +
      metaHtml(post) + '<p>' + escapeHtml(post.excerpt) + '</p>' +
      '<div class="blog-card-footer">' + tagsHtml(post.tags) + saveButtonHtml(post, saved) +
      '</div></div></article>';
  }

  function setupBlog(ctx) {
    const mount = ctx.mountEl;
    const list = mount.querySelector('[data-blog-list]');
    const featured = mount.querySelector('[data-blog-featured]');
    const count = mount.querySelector('[data-blog-count]');
    const search = mount.querySelector('[data-blog-search]');
    const searchClear = mount.querySelector('[data-blog-search-clear]');
    const sort = mount.querySelector('[data-blog-sort]');
    const savedToggle = mount.querySelector('[data-blog-saved]');
    const savedCount = mount.querySelector('[data-blog-saved-count]');
    const total = mount.querySelector('[data-blog-total]') || doc.querySelector('[data-blog-total]');
    const readingItems = mount.querySelector('[data-blog-reading-items]');
    const readingEmpty = mount.querySelector('[data-blog-reading-empty]');
    const retry = mount.querySelector('[data-blog-retry]');
    const topicButtons = Array.prototype.slice.call(doc.querySelectorAll('[data-blog-topic]'));
    const motionQuery = typeof root.matchMedia === 'function'
      ? root.matchMedia('(prefers-reduced-motion: reduce)')
      : { matches: false };

    const state = { query: '', topic: 'all', savedOnly: false, sort: 'newest' };
    let posts = [];
    let archiveReady = false;
    let loading = false;
    let saved = readSaved();
    let status = mount.querySelector('[data-blog-status]');
    let field = null;

    if (!status && list) {
      status = doc.createElement('div');
      status.className = 'blog-status';
      status.setAttribute('data-blog-status', '');
      list.parentNode.insertBefore(status, list);
    }
    if (status) {
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.setAttribute('aria-atomic', 'true');
      status.hidden = true;
    }
    if (count) {
      count.setAttribute('role', 'status');
      count.setAttribute('aria-live', 'polite');
      count.setAttribute('aria-atomic', 'true');
    }
    if (retry) {
      retry.type = 'button';
      retry.hidden = true;
      if (status) {
        if (!status.id) status.id = 'blog-archive-status';
        retry.setAttribute('aria-describedby', status.id);
      }
    }
    if (savedToggle) savedToggle.setAttribute('aria-pressed', 'false');
    if (sort && SORTS.has(sort.value)) state.sort = sort.value;

    const enhancementControls = topicButtons.concat(
      [search, searchClear, sort, savedToggle].filter(Boolean)
    );
    function syncEnhancementControls(enabled) {
      enhancementControls.forEach(function (control) { control.disabled = !enabled; });
    }
    syncEnhancementControls(false);

    function readSaved() {
      const value = ctx.util.storage.getJSON(STORAGE_KEY, []);
      if (!Array.isArray(value)) return new Set();
      return new Set(value.map(validSlug).filter(Boolean));
    }

    function writeSaved() {
      ctx.util.storage.setJSON(STORAGE_KEY, Array.from(saved));
    }

    function savedPosts() {
      return posts.filter(function (post) { return saved.has(post.slug); });
    }

    function toast(message) {
      if (root.ASilvaShell && typeof root.ASilvaShell.toast === 'function') {
        root.ASilvaShell.toast(message);
        return;
      }
      let node = doc.getElementById('blog-toast');
      if (!node) {
        node = doc.createElement('div');
        node.id = 'blog-toast';
        node.className = 'toast shl-toast';
        node.setAttribute('role', 'status');
        node.setAttribute('aria-live', 'polite');
        doc.body.appendChild(node);
      }
      node.textContent = message;
      node.classList.add('show');
      root.clearTimeout(node._blogToastTimer);
      node._blogToastTimer = root.setTimeout(function () { node.classList.remove('show'); }, 2800);
    }

    function filteredPosts() {
      const query = searchNormal(state.query);
      const result = posts.filter(function (post) {
        if (state.topic !== 'all' && post.domain !== state.topic) return false;
        if (state.savedOnly && !saved.has(post.slug)) return false;
        return !query || post.searchText.indexOf(query) !== -1;
      });
      result.sort(function (a, b) {
        if (state.sort === 'oldest') return a.timestamp - b.timestamp || a.order - b.order;
        if (state.sort === 'shortest') {
          const am = a.readingMinutes || Number.MAX_SAFE_INTEGER;
          const bm = b.readingMinutes || Number.MAX_SAFE_INTEGER;
          return am - bm || b.timestamp - a.timestamp || a.order - b.order;
        }
        return b.timestamp - a.timestamp || a.order - b.order;
      });
      return result;
    }

    function updateTopics() {
      topicButtons.forEach(function (button) {
        const topic = button.getAttribute('data-topic') || 'all';
        const active = topic === state.topic;
        button.setAttribute('aria-pressed', String(active));
        const number = topic === 'all' ? posts.length : posts.filter(function (post) {
          return post.domain === topic;
        }).length;
        let badge = button.querySelector('[data-blog-topic-count], [data-topic-count], .domain-field-count');
        if (!badge && button.classList.contains('blog-topic-button')) badge = button.querySelector('span');
        if (!badge) {
          badge = doc.createElement('span');
          badge.setAttribute('data-blog-topic-count', '');
          button.appendChild(badge);
        }
        badge.textContent = String(number);
      });
      if (total) total.textContent = String(posts.length);
    }

    function renderReadingList() {
      const items = savedPosts();
      if (savedCount) savedCount.textContent = String(items.length);
      if (readingItems) {
        readingItems.innerHTML = items.map(function (post) {
          return '<li><a href="' + escapeAttr(post.url) + '">' + escapeHtml(post.title) + '</a></li>';
        }).join('');
      }
      if (readingEmpty) readingEmpty.hidden = items.length > 0;
    }

    function renderTeaser() {
      if (list || featured) return;
      const latest = posts.slice().sort(function (a, b) {
        return b.timestamp - a.timestamp || a.order - b.order;
      }).slice(0, 3);
      mount.innerHTML = '<div class="blog-grid">' + latest.map(function (post) {
        return '<article class="blog-card" data-domain="' + escapeAttr(post.domain) + '">' +
          '<p class="blog-card-meta"><span class="blog-tag">' + escapeHtml(post.domainLabel) + '</span>' +
          '<span>' + escapeHtml(formatDate(post)) + '</span></p>' +
          '<h3><a href="' + escapeAttr(post.url) + '">' + escapeHtml(post.title) + '</a></h3>' +
          '<p class="blog-excerpt">' + escapeHtml(post.excerpt) + '</p>' +
          '<p class="blog-read">' + escapeHtml(post.readingMinutes) + ' min read</p></article>';
      }).join('') + '</div><p class="blog-more"><a href="' + escapeAttr(siteBase() + 'blog.html') + '">Browse all ' + posts.length + ' essays →</a></p>';
    }

    function renderArchive() {
      if (archiveReady) {
        updateTopics();
        renderReadingList();
      } else if (savedCount) {
        savedCount.textContent = '0';
      }
      if (!archiveReady) return;
      const visible = filteredPosts();
      if (count) {
        count.textContent = visible.length === 0
          ? 'No articles found'
          : visible.length + (visible.length === 1 ? ' article' : ' articles');
      }
      if (searchClear) searchClear.hidden = !state.query;
      if (savedToggle) savedToggle.setAttribute('aria-pressed', String(state.savedOnly));
      if (sort && sort.value !== state.sort) sort.value = state.sort;
      if (search && search.value !== state.query) search.value = state.query;

      const featuredPost = visible[0];
      if (featured) {
        featured.innerHTML = featuredPost ? featuredHtml(featuredPost, saved) : '';
        featured.hidden = !featuredPost;
      }
      if (!list) return;
      if (visible.length) {
        list.innerHTML = visible.map(function (post, index) {
          return cardHtml(post, index, saved);
        }).join('');
      } else {
        const tag = /^(UL|OL)$/.test(list.tagName) ? 'li' : 'div';
        list.innerHTML = '<' + tag + ' class="blog-status" data-blog-empty>' +
          '<h2>No articles match this view</h2>' +
          '<p>Try a different topic or search, or return to the complete archive.</p>' +
          '<div class="blog-status-actions"><button type="button" class="blog-inline-button" ' +
          'data-blog-reset>Reset filters</button></div></' + tag + '>';
      }
    }

    function resetFilters() {
      state.query = '';
      state.topic = 'all';
      state.savedOnly = false;
      state.sort = 'newest';
      renderArchive();
      if (root.location.hash && root.location.hash !== '#/blog') root.location.hash = '#/blog';
    }

    function selectTopic(topic, fromField) {
      if (!archiveReady) return;
      state.topic = topic === 'all' || DOMAIN_IDS.indexOf(topic) !== -1 ? topic : 'all';
      renderArchive();
      const nextHash = state.topic === 'all' ? '#/blog' : '#/blog/topic/' + state.topic;
      if (root.location.hash !== nextHash) root.location.hash = nextHash;
      if (fromField && list && typeof list.scrollIntoView === 'function') {
        list.scrollIntoView({ behavior: motionQuery.matches ? 'auto' : 'smooth', block: 'start' });
      }
    }

    function handleRoute() {
      const hash = root.location.hash || '';
      let match = /^#\/blog\/topic\/([^/]+)\/?$/.exec(hash);
      if (match) {
        let topic = '';
        try { topic = decodeURIComponent(match[1]); } catch (_) { topic = ''; }
        state.topic = DOMAIN_IDS.indexOf(topic) !== -1 ? topic : 'all';
        renderArchive();
        return;
      }
      match = /^#\/blog\/([^/]+)\/?$/.exec(hash);
      if (match && match[1] !== 'topic') {
        let slug = '';
        try { slug = validSlug(decodeURIComponent(match[1])); } catch (_) { slug = ''; }
        const destination = articleUrl(slug);
        if (destination) {
          root.location.replace(destination);
          return;
        }
      }
      if (hash === '#/blog' || hash === '#/blog/') {
        state.topic = 'all';
        renderArchive();
      }
    }

    function updateStaticSaveButtons() {
      mount.querySelectorAll('.blog-save').forEach(function (button) {
        let slug = validSlug(button.getAttribute('data-blog-save'));
        if (!slug) {
          const card = button.closest('[data-slug]');
          slug = card ? validSlug(card.getAttribute('data-slug')) : '';
        }
        if (!slug) return;
        button.setAttribute('data-blog-save', slug);
        button.disabled = !archiveReady;
        const isSaved = saved.has(slug);
        button.setAttribute('aria-pressed', String(isSaved));
        let label = button.querySelector('span');
        if (!label) {
          label = doc.createElement('span');
          button.appendChild(label);
        }
        label.textContent = isSaved ? 'Saved' : 'Save';
      });
    }

    function toggleSave(slug) {
      if (!archiveReady || !validSlug(slug)) return;
      const post = posts.find(function (item) { return item.slug === slug; });
      const removing = saved.has(slug);
      if (removing) saved.delete(slug); else saved.add(slug);
      writeSaved();
      toast((post ? '“' + post.title + '”' : 'Article') +
        (removing ? ' removed from your reading list.' : ' saved to your reading list.'));
      renderArchive();
      if (!archiveReady) updateStaticSaveButtons();
      const replacement = mount.querySelector('[data-blog-save="' + slug + '"]');
      if (replacement && typeof replacement.focus === 'function') replacement.focus({ preventScroll: true });
      else if (state.savedOnly && removing && savedToggle) savedToggle.focus({ preventScroll: true });
    }

    async function loadPosts() {
      if (loading) return;
      loading = true;
      if (retry) {
        retry.disabled = true;
        retry.hidden = true;
      }
      if (status) {
        status.textContent = archiveReady ? 'Refreshing articles…' : 'Loading articles…';
        status.hidden = false;
      }
      try {
        const response = await root.fetch(manifestUrl(), { cache: 'no-cache' });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const manifest = await response.json();
        posts = normalizeManifest(manifest);
        archiveReady = true;
        if (status) status.hidden = true;
        renderArchive();
        renderTeaser();
      } catch (_) {
        /* Static HTML is a deliberate offline fallback: never clear it here. */
        if (!list && !featured) {
          mount.innerHTML = '<p class="blog-status">Latest writing could not be refreshed. ' +
            '<a href="' + escapeAttr(siteBase() + 'blog.html') + '">Open the essay archive</a>.</p>';
        }
        if (status) {
          status.textContent = 'The archive could not be refreshed. The articles currently shown are still available.';
          status.hidden = false;
        }
        if (retry) {
          retry.hidden = false;
          retry.disabled = false;
          retry.textContent = 'Retry loading articles';
        }
        if (archiveReady) updateTopics();
      } finally {
        loading = false;
        syncEnhancementControls(archiveReady);
      }
    }

    function onDocumentClick(event) {
      const topicButton = event.target.closest && event.target.closest('[data-blog-topic]');
      if (topicButton && topicButtons.indexOf(topicButton) !== -1) {
        event.preventDefault();
        selectTopic(topicButton.getAttribute('data-topic') || 'all', !!topicButton.closest('[data-domain-field]'));
        return;
      }
      const saveButton = event.target.closest && event.target.closest('[data-blog-save]');
      if (saveButton && mount.contains(saveButton)) {
        event.preventDefault();
        toggleSave(saveButton.getAttribute('data-blog-save'));
        return;
      }
      const reset = event.target.closest && event.target.closest('[data-blog-reset]');
      if (reset && mount.contains(reset)) {
        event.preventDefault();
        resetFilters();
      }
    }

    function isTyping(target) {
      if (!target) return false;
      if (target.isContentEditable) return true;
      if (!target.closest) return false;
      return !!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]');
    }

    function onKeydown(event) {
      if (!search || !archiveReady) return;
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !isTyping(event.target)) {
        event.preventDefault();
        search.focus();
        return;
      }
      if (event.key === 'Escape' && state.query) {
        event.preventDefault();
        state.query = '';
        renderArchive();
        search.focus();
      }
    }

    function onStorage(event) {
      if (event.key !== STORAGE_KEY) return;
      saved = readSaved();
      renderArchive();
      if (!archiveReady) updateStaticSaveButtons();
    }

    doc.addEventListener('click', onDocumentClick);
    doc.addEventListener('keydown', onKeydown);
    root.addEventListener('hashchange', handleRoute);
    root.addEventListener('storage', onStorage);
    if (search) {
      search.addEventListener('input', function () {
        state.query = search.value;
        renderArchive();
      });
    }
    if (searchClear) {
      searchClear.type = 'button';
      searchClear.addEventListener('click', function () {
        state.query = '';
        renderArchive();
        if (search) search.focus();
      });
    }
    if (sort) {
      sort.addEventListener('change', function () {
        if (SORTS.has(sort.value)) state.sort = sort.value;
        renderArchive();
      });
    }
    if (savedToggle) {
      savedToggle.type = 'button';
      savedToggle.addEventListener('click', function () {
        state.savedOnly = !state.savedOnly;
        renderArchive();
      });
    }
    if (retry) retry.addEventListener('click', loadPosts);

    field = initDomainField(doc, motionQuery);
    updateStaticSaveButtons();
    handleRoute();
    loadPosts();

    return {
      refresh: loadPosts,
      getPosts: function () { return posts.slice(); },
      destroy: function () {
        doc.removeEventListener('click', onDocumentClick);
        doc.removeEventListener('keydown', onKeydown);
        root.removeEventListener('hashchange', handleRoute);
        root.removeEventListener('storage', onStorage);
        if (field) field.destroy();
      }
    };
  }

  /* Decorative canvas: bounded particle count, capped DPR, and no animation
     when offscreen, hidden, paused, or reduced motion is requested. */
  function initDomainField(mount, motionQuery) {
    const container = mount.querySelector('[data-domain-field]');
    if (!container) return null;
    const canvas = container.querySelector('[data-domain-canvas]');
    const toggle = container.querySelector('[data-field-toggle]');
    if (!canvas || typeof canvas.getContext !== 'function') {
      if (toggle) {
        toggle.disabled = true;
        toggle.textContent = 'Motion unavailable';
      }
      return null;
    }

    let context = null;
    try { context = canvas.getContext('2d'); } catch (_) { context = null; }
    if (!context) {
      if (toggle) {
        toggle.disabled = true;
        toggle.textContent = 'Motion unavailable';
      }
      return null;
    }

    canvas.setAttribute('aria-hidden', 'true');
    if (toggle) {
      toggle.type = 'button';
      toggle.style.minWidth = '44px';
      toggle.style.minHeight = '44px';
    }

    const raf = typeof root.requestAnimationFrame === 'function'
      ? root.requestAnimationFrame.bind(root)
      : function (fn) { return root.setTimeout(function () { fn(Date.now()); }, 32); };
    const caf = typeof root.cancelAnimationFrame === 'function'
      ? root.cancelAnimationFrame.bind(root)
      : root.clearTimeout.bind(root);
    let particles = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let lastTime = 0;
    let playing = true;
    let visible = typeof root.IntersectionObserver !== 'function';
    let destroyed = false;
    let pointer = { x: 0, y: 0, active: false };

    function palette() {
      return doc.documentElement.getAttribute('data-theme') === 'dark'
        ? ['#5bd7a5', '#f1c876', '#c0a7ff', '#70c9f4']
        : ['#0f7d51', '#8a5a12', '#5b34c9', '#0069a8'];
    }

    function makeParticles() {
      const number = Math.max(16, Math.min(42, Math.round(width * height / 14500)));
      particles = Array.from({ length: number }, function (_, index) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * 6;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 1.1 + Math.random() * 1.5,
          color: index % 4
        };
      });
    }

    function resize() {
      const rect = container.getBoundingClientRect();
      const nextWidth = Math.round(rect.width);
      const nextHeight = Math.round(rect.height);
      if (!nextWidth || !nextHeight || (nextWidth === width && nextHeight === height)) return;
      width = nextWidth;
      height = nextHeight;
      const ratio = Math.min(2, Math.max(1, root.devicePixelRatio || 1));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      makeParticles();
      draw(0);
    }

    function draw(delta) {
      if (!width || !height) return;
      const colors = palette();
      context.clearRect(0, 0, width, height);
      if (delta > 0) {
        particles.forEach(function (particle) {
          particle.x += particle.vx * delta;
          particle.y += particle.vy * delta;
          if (particle.x < -8) particle.x = width + 8;
          if (particle.x > width + 8) particle.x = -8;
          if (particle.y < -8) particle.y = height + 8;
          if (particle.y > height + 8) particle.y = -8;
          if (pointer.active) {
            const dx = particle.x - pointer.x;
            const dy = particle.y - pointer.y;
            const distance = Math.sqrt(dx * dx + dy * dy) || 1;
            if (distance < 100) {
              const force = (100 - distance) / 100 * delta * 5;
              particle.x += dx / distance * force;
              particle.y += dy / distance * force;
            }
          }
        });
      }

      context.lineWidth = 0.7;
      for (let i = 0; i < particles.length; i += 1) {
        const a = particles[i];
        for (let j = i + 1; j < particles.length; j += 1) {
          const b = particles[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance >= 108) continue;
          context.globalAlpha = (1 - distance / 108) * 0.2;
          context.strokeStyle = colors[a.color];
          context.beginPath();
          context.moveTo(a.x, a.y);
          context.lineTo(b.x, b.y);
          context.stroke();
        }
      }

      if (pointer.active) {
        particles.forEach(function (particle) {
          const dx = particle.x - pointer.x;
          const dy = particle.y - pointer.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance >= 125) return;
          context.globalAlpha = (1 - distance / 125) * 0.34;
          context.strokeStyle = colors[particle.color];
          context.beginPath();
          context.moveTo(pointer.x, pointer.y);
          context.lineTo(particle.x, particle.y);
          context.stroke();
        });
      }

      particles.forEach(function (particle) {
        context.globalAlpha = 0.58;
        context.fillStyle = colors[particle.color];
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fill();
      });
      context.globalAlpha = 1;
    }

    function canAnimate() {
      return !destroyed && playing && visible && !motionQuery.matches && !doc.hidden;
    }

    function stop() {
      if (frame) caf(frame);
      frame = 0;
      lastTime = 0;
    }

    function tick(time) {
      frame = 0;
      if (!canAnimate()) return;
      const delta = lastTime ? Math.min(0.04, Math.max(0, (time - lastTime) / 1000)) : 0;
      lastTime = time;
      draw(delta);
      frame = raf(tick);
    }

    function syncPlayback() {
      stop();
      if (canAnimate()) frame = raf(tick);
      else draw(0);
      if (toggle) {
        toggle.disabled = motionQuery.matches;
        if (motionQuery.matches) {
          toggle.textContent = 'Motion off';
          toggle.setAttribute('aria-label', 'Animation off because reduced motion is preferred');
          toggle.setAttribute('aria-pressed', 'false');
        } else {
          toggle.textContent = playing ? 'Pause motion' : 'Play motion';
          toggle.setAttribute('aria-label', playing ? 'Pause decorative animation' : 'Play decorative animation');
          toggle.setAttribute('aria-pressed', String(playing));
        }
      }
    }

    function onPointerMove(event) {
      const rect = container.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
      if (!canAnimate()) draw(0);
    }

    function onPointerLeave() {
      pointer.active = false;
      if (!canAnimate()) draw(0);
    }

    function onMotionChange() {
      syncPlayback();
    }

    const resizeObserver = typeof root.ResizeObserver === 'function'
      ? new root.ResizeObserver(resize)
      : null;
    if (resizeObserver) resizeObserver.observe(container);
    else root.addEventListener('resize', resize);

    const intersectionObserver = typeof root.IntersectionObserver === 'function'
      ? new root.IntersectionObserver(function (entries) {
          visible = !!(entries[0] && entries[0].isIntersecting);
          syncPlayback();
        }, { rootMargin: '80px' })
      : null;
    if (intersectionObserver) intersectionObserver.observe(container);

    container.addEventListener('pointermove', onPointerMove, { passive: true });
    container.addEventListener('pointerleave', onPointerLeave);
    doc.addEventListener('visibilitychange', syncPlayback);
    if (toggle) {
      toggle.addEventListener('click', function () {
        if (motionQuery.matches) return;
        playing = !playing;
        syncPlayback();
      });
    }
    if (typeof motionQuery.addEventListener === 'function') motionQuery.addEventListener('change', onMotionChange);
    else if (typeof motionQuery.addListener === 'function') motionQuery.addListener(onMotionChange);

    resize();
    syncPlayback();

    return {
      destroy: function () {
        destroyed = true;
        stop();
        if (resizeObserver) resizeObserver.disconnect();
        else root.removeEventListener('resize', resize);
        if (intersectionObserver) intersectionObserver.disconnect();
        container.removeEventListener('pointermove', onPointerMove);
        container.removeEventListener('pointerleave', onPointerLeave);
        doc.removeEventListener('visibilitychange', syncPlayback);
        if (typeof motionQuery.removeEventListener === 'function') motionQuery.removeEventListener('change', onMotionChange);
        else if (typeof motionQuery.removeListener === 'function') motionQuery.removeListener(onMotionChange);
      }
    };
  }

  if (NS.registry) {
    NS.registry.define({
      id: 'blog',
      version: '2.0.0',
      requires: ['data', 'util'],
      mount: '[data-asilva-blog]',
      routes: ['#/blog', '#/blog/topic/:topic'],
      setup: setupBlog
    });
  }
})(window);
