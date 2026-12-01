// The launch desk's page. It reads window.RADAR (written beside dashboard/ by main.ts) and renders the
// ranked board, a watchlist-only view, the traded-token view set aside from the ranking, and a detail
// panel per protocol. Every figure shown is in data.js and every factor shown is multiplied in view,
// so the page never states a number the model did not produce. No fetch, no framework, no network.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('desk');
  if (!DATA || !app) return;

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  var state = {
    view: 'board',
    q: '',
    category: 'all',
    chain: 'all',
    sort: 'implied',
    dir: -1,
    selected: null
  };

  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var abs = Math.abs(n);
    if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return '$' + (n / 1e6).toFixed(abs >= 1e8 ? 0 : 1) + 'M';
    if (abs >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMultiple(m) {
    if (m === null || m === undefined || !isFinite(m)) return 'n/a';
    return m.toFixed(2) + 'x';
  }

  // The model, restated in the page: the row's implied value is recomputed from the factors it ships
  // with, and the panel says whether the recomputation agrees with the board.
  function recompute(row) {
    var product = row.tvl_usd * row.peer_multiple * row.growth_adjust * row.age_adjust * row.chain_tilt;
    return Math.max(1, Math.round(product));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v);
      });
    }
    for (var i = 2; i < arguments.length; i++) add(node, arguments[i]);
    return node;
  }
  function add(node, child) {
    if (child === null || child === undefined) return;
    if (Array.isArray(child)) { child.forEach(function (c) { add(node, c); }); return; }
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  // ------------------------------------------------------------ filter state

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { seen[r.category || 'Other'] = true; });
    return Object.keys(seen).sort();
  }
  function chains() {
    var seen = {};
    DATA.rows.forEach(function (r) { if (r.chain) seen[r.chain] = true; });
    return Object.keys(seen).sort();
  }
  function baseRows() {
    return state.view === 'watchlist' ? DATA.rows.filter(function (r) { return r.on_watchlist; }) : DATA.rows;
  }
  function visibleRows() {
    var q = state.q.trim().toLowerCase();
    return baseRows().filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && r.chain !== state.chain) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, r.chain, r.reasoning].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortValue(r, key) {
    if (key === 'name') return r.name.toLowerCase();
    if (key === 'tvl') return r.tvl_usd;
    if (key === 'growth') return r.change_7d === null ? -Infinity : r.change_7d;
    if (key === 'age') return r.age_days === null ? -1 : r.age_days;
    if (key === 'multiple') return r.peer_multiple;
    if (key === 'rank') return r.rank;
    return r.implied_value_usd;
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av = sortValue(a, key);
      var bv = sortValue(b, key);
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.rank - b.rank;
    });
  }

  // ------------------------------------------------------------ url state

  function readHash() {
    var raw = window.location.hash.replace(/^#/, '');
    if (!raw) return;
    var params = new URLSearchParams(raw);
    ['q', 'category', 'chain', 'sort', 'view', 'p'].forEach(function (k) {
      var v = params.get(k);
      if (!v) return;
      if (k === 'p') state.selected = v;
      else if (k === 'view') state.view = v === 'watchlist' || v === 'live' ? v : 'board';
      else if (k === 'sort') state.sort = v;
      else if (k === 'dir') state.dir = v === 'asc' ? 1 : -1;
      else state[k] = v;
    });
    var dir = params.get('dir');
    if (dir) state.dir = dir === 'asc' ? 1 : -1;
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.view !== 'board') params.set('view', state.view);
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.dir !== -1) params.set('dir', 'asc');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    var url = next ? '#' + next : window.location.pathname + window.location.search;
    window.history.replaceState(null, '', url);
  }

  // ------------------------------------------------------------ chrome

  function masthead() {
    return el('header', { class: 'masthead' },
      el('div', { class: 'masthead-in' },
        el('div', { class: 'wordmark' },
          el('span', { class: 'glyph', 'aria-hidden': 'true' }),
          el('span', { class: 'name', text: 'Launch Desk' }),
          el('span', { class: 'sub', text: 'pre-token protocol research' })
        ),
        el('div', { class: 'mast-meta' },
          el('span', null, el('span', { class: 'dot' }), 'snapshot ', el('b', { text: DATA.as_of })),
          el('span', { text: 'DefiLlama, sealed' }),
          el('span', null, 'model ', el('b', { text: DATA.model_version }))
        )
      )
    );
  }

  function hero() {
    var covered = DATA.rows.filter(function (r) { return r.on_watchlist; }).length;
    return el('section', { class: 'hero' },
      el('div', null,
        el('div', { class: 'kicker', text: 'Token launch radar · ' + DATA.rows.length + ' protocols, no token on record' }),
        el('h1', { text: 'What would the launch be worth?' }),
        el('p', { class: 'lede' },
          'Every protocol here records no token in the snapshot. Each row multiplies its ',
          el('em', { text: 'TVL' }),
          ' by the launch multiple its closest traded comparables actually carry, then tilts for ',
          el('em', { text: 'growth, age and chain' }),
          '. The result is an implied scale, not a promise: a launch is never forecast, only priced as if the record held.'
        )
      ),
      el('div', { class: 'stat-strip' },
        el('div', { class: 'stat' }, el('span', { text: 'Watchlist covered' }), el('b', { text: covered + ' / ' + DATA.watchlist_size }), el('small', { text: 'the floor, never the ceiling' })),
        el('div', { class: 'stat' }, el('span', { text: 'Rows ranked' }), el('b', { text: String(DATA.board_size) }), el('small', { text: DATA.early_size + ' below the floor' })),
        el('div', { class: 'stat' }, el('span', { text: 'Market median' }), el('b', { text: fmtMultiple(DATA.market_median) }), el('small', { text: 'market cap per $1 of TVL' })),
        el('div', { class: 'stat' }, el('span', { text: 'Traded, set aside' }), el('b', { text: String(DATA.live_size) }), el('small', { text: 'a fact, not a model' }))
      )
    );
  }

  function viewButton(view, label, count) {
    return el('button', {
      type: 'button',
      role: 'tab',
      'aria-selected': state.view === view ? 'true' : 'false',
      onclick: function () { state.view = view; state.selected = null; writeHash(); render(); }
    }, label, count !== null ? el('span', { class: 'n', text: String(count) }) : null);
  }

  function consoleBar() {
    var search = el('input', {
      type: 'search', id: 'q', placeholder: 'Search a protocol, category or chain',
      value: state.q, 'aria-label': 'Search the desk'
    });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); renderTableOnly(); });

    var cat = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'Every category' }),
      categories().map(function (c) { return el('option', { value: c, text: c }); })
    );
    cat.value = state.category;
    cat.addEventListener('change', function () { state.category = cat.value; writeHash(); render(); });

    var chain = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'Every chain' }),
      chains().map(function (c) { return el('option', { value: c, text: c }); })
    );
    chain.value = state.chain;
    chain.addEventListener('change', function () { state.chain = chain.value; writeHash(); render(); });

    var clearBtn = el('button', {
      class: 'clear', type: 'button', text: 'Clear',
      onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; writeHash(); render(); }
    });

    var shown = el('span', { class: 'shown', id: 'shown' });

    return el('div', { class: 'console' },
      el('div', { class: 'console-bar', role: 'toolbar', 'aria-label': 'Views and filters' },
        el('div', { class: 'views', role: 'tablist', 'aria-label': 'Views' },
          viewButton('board', 'Board', DATA.rows.length),
          viewButton('watchlist', 'Watchlist only', DATA.watchlist_size),
          viewButton('live', 'Traded', DATA.live.length)
        ),
        el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
        el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), cat),
        el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chain),
        el('div', { class: 'field' }, el('span', { class: 'lbl', text: ' ' }), clearBtn),
        el('span', { class: 'spacer' }),
        shown
      ),
      el('div', { class: 'note-bar' },
        el('span', { class: 'key' }, el('span', { class: 'swatch rust' }), 'implied launch value, ranked'),
        el('span', { class: 'key' }, el('span', { class: 'swatch green' }), 'below the $' + Math.round(DATA.floor_usd / 1e6) + 'M floor'),
        el('span', { text: 'Click a row for its comparables and farm plan.' })
      )
    );
  }

  // ------------------------------------------------------------ table

  function sortHeader(key, label, numeric) {
    var active = state.sort === key;
    return el('th', {
      scope: 'col',
      'aria-sort': active ? (state.dir > 0 ? 'ascending' : 'descending') : 'none',
      class: numeric ? 'num' : null
    }, el('button', {
      type: 'button',
      onclick: function () {
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
        writeHash(); render();
      }
    }, label, active ? el('span', { class: 'caret', text: state.dir > 0 ? '\u25B2' : '\u25BC' }) : null));
  }

  function boardTable() {
    var list = sortedRows(visibleRows());
    if (list.length === 0) {
      return el('div', { class: 'empty' },
        el('h3', { text: 'No protocol matches those filters' }),
        el('p', { text: 'The desk is still here. Clear the search or widen the category and chain filters to bring the board back.' }),
        el('button', {
          class: 'btn', type: 'button', text: 'Clear every filter',
          onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; writeHash(); render(); }
        })
      );
    }
    var max = list.reduce(function (m, r) { return Math.max(m, r.implied_value_usd); }, 1);
    var body = el('tbody');

    list.forEach(function (r) {
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'good' : 'bad';
      var width = Math.max(2, Math.round((r.implied_value_usd / max) * 100));
      var row = el('tr', {
        tabindex: '0',
        'data-slug': r.slug,
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); }
        }
      },
        el('td', { class: 'rank' }, el('b', { text: String(r.rank) })),
        el('td', { class: 'p-cell' },
          el('div', { class: 'p-name' },
            el('strong', { text: r.name }),
            r.on_watchlist ? el('span', { class: 'chip watch', text: 'watchlist' }) : null
          ),
          el('div', { class: 'p-sub' },
            el('span', { text: r.category || 'Uncategorised' }),
            el('span', { class: 'chip', text: r.chain }),
            r.chains.length > 1 ? el('span', { text: '+' + (r.chains.length - 1) + ' chains' }) : null
          )
        ),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num' }, el('span', { class: 'mult', text: fmtMultiple(r.peer_multiple) }),
          el('span', { class: 'muted', text: ' \u00B7 ' + r.peer_count })),
        el('td', null,
          el('div', { class: 'iv' },
            el('div', { class: 'v', text: fmtUsd(r.implied_value_usd) }),
            el('div', { class: 'bar', 'aria-hidden': 'true' },
              el('i', { class: r.on_watchlist ? '' : 'short', style: 'width:' + width + '%' })
            )
          )
        )
      );
      body.appendChild(row);
    });

    return el('div', { class: 'table-wrap' },
      el('table', null,
        el('caption', { class: 'hidden-visually', text: 'Pre-token protocols ranked by implied launch value' }),
        el('thead', null, el('tr', null,
          sortHeader('rank', 'Rank'),
          sortHeader('name', 'Protocol'),
          sortHeader('tvl', 'TVL', true),
          sortHeader('growth', '7d change', true),
          sortHeader('age', 'Age', true),
          sortHeader('multiple', 'Peer multiple', true),
          sortHeader('implied', 'Implied value', true)
        )),
        body
      )
    );
  }

  function liveTable() {
    var body = el('tbody');
    DATA.live.forEach(function (r) {
      body.appendChild(el('tr', { tabindex: '0' },
        el('td', { class: 'p-cell' },
          el('div', { class: 'p-name' }, el('strong', { text: r.name })),
          el('div', { class: 'p-sub' },
            el('span', { text: r.category || 'Uncategorised' }),
            el('span', { class: 'chip', text: r.chain || (r.chains[0] || 'unknown') })
          )
        ),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'good' : 'bad'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', { class: 'num', text: fmtMultiple(r.multiple) })
      ));
    });
    return el('div', null,
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Protocol' }),
            el('th', { scope: 'col', class: 'num', text: 'TVL' }),
            el('th', { scope: 'col', class: 'num', text: '7d change' }),
            el('th', { scope: 'col', class: 'num', text: 'Market cap' }),
            el('th', { scope: 'col', class: 'num', text: 'Market multiple' })
          )),
          body
        )
      )
    );
  }

  // ------------------------------------------------------------ model panel

  function modelPanel() {
    var m = DATA.model;
    return el('section', { class: 'model' },
      el('div', null,
        el('div', { class: 'kicker', text: 'The formula, in full' }),
        el('h2', { text: 'A multiple borrowed from the protocols that already trade' }),
        el('p', { text: 'The snapshot carries no score, so the desk builds one. Every token-bearing protocol gives a market multiple of market cap per dollar of TVL; a pre-token protocol takes the median multiple of its closest peers and multiplies its own TVL by it. Growth, age and chain then tilt the result. The same function scores every row, and no name is special-cased.' }),
        el('div', { class: 'formula' },
          'implied = tvl_usd \u00D7 peer_multiple\n' +
          '        \u00D7 (1 + clamp(change_7d, -50, 100)/100 \u00D7 ' + m.growth_weight + ')\n' +
          '        \u00D7 (' + m.age_floor + ' + min(age_days, ' + m.age_days + ')/' + m.age_days + ' \u00D7 ' + m.age_range + ')\n' +
          '        \u00D7 clamp(chain median multiple / market median, ' + m.chain_tilt_floor + ', ' + m.chain_tilt_cap + ')'
        )
      ),
      el('div', { class: 'tiers' },
        el('h3', { text: 'Where a peer multiple comes from' }),
        el('div', { class: 'tier-row' },
          el('span', { class: 'n', text: '1' }),
          el('span', { class: 'what', text: 'Same category, TVL within ' + m.peer_band_low + 'x to ' + m.peer_band_high + 'x' }),
          el('span', { class: 'when', text: 'at least ' + m.min_peers + ' peers' })
        ),
        el('div', { class: 'tier-row' },
          el('span', { class: 'n', text: '2' }),
          el('span', { class: 'what', text: 'Same category, any size' }),
          el('span', { class: 'when', text: 'at least ' + m.min_peers + ' peers' })
        ),
        el('div', { class: 'tier-row' },
          el('span', { class: 'n', text: '3' }),
          el('span', { class: 'what', text: 'No traded protocol in its category: the whole market median, ' + fmtMultiple(DATA.market_median) }),
          el('span', { class: 'when', text: 'always available' })
        ),
        el('p', { class: 'detail-foot', text: 'A thin category is shrunk toward the market: effective = (peers x peer median + ' + m.prior_peers + ' x market median) / (peers + ' + m.prior_peers + '), so three odd peers cannot set a sector. Multiples are clamped to ' + m.multiple_floor + 'x to ' + m.multiple_cap + 'x, an unknown age takes a neutral 1.00, and a chain with fewer than ' + m.chain_min_peers + ' traded protocols takes a neutral 1.00. Implied value is the entry\u2019s own claim, not make.fun\u2019s and not a price.' })
      )
    );
  }

  function foot() {
    return el('div', { class: 'foot' },
      el('span', { text: 'Source: ' + DATA.source }),
      el('span', { text: DATA.rows.length + ' rows \u00B7 ' + DATA.model_version + ' \u00B7 sealed input, no live calls' })
    );
  }

  // ------------------------------------------------------------ detail panel

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () {
    state.selected = null;
    writeHash();
    var row = document.querySelector('tr[data-selected="true"]');
    if (row) row.removeAttribute('data-selected');
  });

  function factor(k, v, d) {
    return el('div', { class: 'factor' },
      el('span', { class: 'k', text: k }),
      el('span', { class: 'v', text: v }),
      el('span', { class: 'd', text: d })
    );
  }

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    clear(dialog);
    document.querySelectorAll('tr[data-selected="true"]').forEach(function (r) { r.removeAttribute('data-selected'); });
    var tr = document.querySelector('tr[data-slug="' + slug + '"]');
    if (tr) tr.setAttribute('data-selected', 'true');

    var agree = recompute(row) === row.implied_value_usd;
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', { class: 'topline' },
        el('span', { text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.on_watchlist ? ' \u00B7 on the watchlist' : ' \u00B7 below the floor') }),
        el('button', { class: 'close', type: 'button', 'aria-label': 'Close the detail view', text: '\u2715', onclick: function () { dialog.close(); } })
      ),
      el('h2', { id: 'detail-title', text: row.name }),
      el('div', { class: 'where' },
        el('span', { text: row.category || 'Uncategorised' }),
        el('span', { text: '\u00B7' }),
        el('span', { text: (row.chains && row.chains.length) ? row.chains.join(' \u00B7 ') : 'unknown chain' })
      )
    ));

    var body = el('div', { class: 'detail-body' });

    body.appendChild(el('div', { class: 'headline-value' },
      el('div', null,
        el('span', { class: 'cap', text: 'Implied launch value' }),
        el('div', { class: 'big', text: fmtUsd(row.implied_value_usd) })
      ),
      el('div', { class: 'delta' },
        fmtUsd(row.tvl_usd) + ' TVL\n',
        el('div', null, fmtPct(row.change_7d) + ' over 7 days'),
        el('div', null, fmtAge(row.age_days) + ' with no token')
      )
    ));

    body.appendChild(el('div', { class: 'reason', text: row.reasoning }));

    body.appendChild(el('div', { class: 'factors' },
      factor('TVL', fmtUsd(row.tvl_usd), 'snapshot figure'),
      factor('Peer multiple', fmtMultiple(row.peer_multiple), row.peer_count + ' comparables'),
      factor('Growth tilt', row.growth_adjust.toFixed(2) + 'x', fmtPct(row.change_7d) + ' 7d'),
      factor('Age tilt', row.age_adjust.toFixed(2) + 'x', fmtAge(row.age_days) + ' listed'),
      factor('Chain tilt', row.chain_tilt.toFixed(2) + 'x', row.chain + ' vs market'),
      factor('Market median', fmtMultiple(DATA.market_median), 'all traded protocols'),
      factor('Board check', agree ? 'agrees' : 'drifted', agree ? 'recomputed in this page' : 'data.js is stale')
    ));

    var peerRows = el('tbody');
    (row.peers || []).forEach(function (p) {
      peerRows.appendChild(el('tr', null,
        el('td', { text: p.name }),
        el('td', { class: 'n', text: fmtUsd(p.tvl_usd) }),
        el('td', { class: 'n', text: fmtUsd(p.mcap_usd) }),
        el('td', { class: 'n', text: fmtMultiple(p.multiple) })
      ));
    });
    body.appendChild(el('section', { class: 'block' },
      el('h3', null, 'Comparables ', el('span', { class: 'tag', text: 'nearest by size' })),
      el('table', { class: 'peers' },
        el('thead', null, el('tr', null,
          el('th', { scope: 'col', text: 'Protocol' }),
          el('th', { scope: 'col', class: 'n', text: 'TVL' }),
          el('th', { scope: 'col', class: 'n', text: 'Market cap' }),
          el('th', { scope: 'col', class: 'n', text: 'Multiple' })
        )),
        peerRows
      ),
      el('p', { class: 'detail-foot', text: 'The median of the peers the model used, not a hand-picked set: they are every traded protocol in the same category and size band (or the wider tier the row names).' })
    ));

    var steps = el('ol', { class: 'steps' });
    (row.farm_steps || []).forEach(function (s) {
      var at = s.indexOf(' Cost: ');
      var action = at >= 0 ? s.slice(0, at) : s;
      var tail = at >= 0 ? s.slice(at + 7) : '';
      var timeAt = tail.indexOf('. Time: ');
      var cost = timeAt >= 0 ? tail.slice(0, timeAt) : tail;
      var time = timeAt >= 0 ? tail.slice(timeAt + 8).replace(/\.$/, '') : '';
      steps.appendChild(el('li', null,
        el('div', null, el('div', { class: 'act', text: action }), el('div', { class: 'meta' },
          cost ? el('span', { text: cost }) : null,
          time ? el('span', { text: time }) : null
        ))
      ));
    });
    body.appendChild(el('section', { class: 'block' },
      el('h3', null, 'Farm plan before a launch ', el('span', { class: 'tag', text: 'six concrete steps' })),
      steps
    ));

    body.appendChild(el('p', { class: 'detail-foot', text: 'No launch is promised by this row. The protocol records no token in the ' + DATA.as_of + ' snapshot; open its own docs, status page and governance forum before you deposit, and never pay to claim.' }));

    dialog.appendChild(body);
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
      dialog.style.display = 'block';
    }
  }

  // ------------------------------------------------------------ render

  // The row counter lives in the toolbar, which is attached only after a full render: update it last.
  function updateShown() {
    var shown = document.getElementById('shown');
    if (!shown) return;
    clear(shown);
    if (state.view === 'live') add(shown, [el('b', { text: String(DATA.live.length) }), ' traded protocols']);
    else add(shown, [el('b', { text: String(visibleRows().length) }), ' of ' + baseRows().length + ' rows']);
  }

  function renderTableOnly() {
    var current = document.querySelector('.console');
    if (!current) return render();
    var tableArea = document.getElementById('table-area');
    if (!tableArea) return render();
    clear(tableArea);
    add(tableArea, state.view === 'live' ? liveTable() : boardTable());
    updateShown();
  }

  function render() {
    clear(app);
    var shell = el('div', { class: 'shell' });
    shell.appendChild(hero());
    var controls = consoleBar();
    shell.appendChild(controls);
    var area = el('div', { id: 'table-area' });
    add(area, state.view === 'live' ? liveTable() : boardTable());
    controls.appendChild(area);
    if (state.view !== 'live') shell.appendChild(modelPanel());
    shell.appendChild(foot());
    app.appendChild(shell);
    app.appendChild(dialog);
    app.setAttribute('aria-busy', 'false');
    updateShown();
    if (state.selected) openDetail(state.selected);
    window.__radarReady = true;
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) { dialog.close(); return; }
    if (e.key === '/' && !dialog.open) {
      var input = document.getElementById('q');
      if (input && document.activeElement !== input) { e.preventDefault(); input.focus(); }
    }
  });
})();
