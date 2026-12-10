/** Application ARD Kaolack — Dashboard climatique */
(function () {
  'use strict';

  var CFG = window.CLIM_CONFIG;
  var API = window.CLIM_API;
  var CH = window.CLIM_CHARTS;
  var state = { dept: '', com: '' };
  var loaded = { nasa: false, proj: false, fc: false };

  function $(id) { return document.getElementById(id); }

  function setStatus(text, cls) {
    var el = $('api-status');
    if (!el) return;
    el.textContent = text;
    el.className = 'status' + (cls ? ' ' + cls : '');
  }

  function showLoad(on, msg) {
    var bar = $('load-bar');
    if (bar) {
      if (on) { bar.classList.add('on'); bar.classList.remove('done'); }
      else { bar.classList.add('done'); bar.classList.remove('on'); setTimeout(function(){ bar.classList.remove('done'); bar.style.width=''; }, 500); }
    }

    var ov = $('overlay');
    if (ov) ov.classList.toggle('show', !!on);
    if (msg && $('overlay-txt')) $('overlay-txt').textContent = msg;
    var btn = $('btn-load');
    if (btn) btn.disabled = !!on;
  }

  function currentPoint() {
    if (state.com && state.dept && CFG.TREE.departments[state.dept] &&
        CFG.TREE.departments[state.dept].communes[state.com]) {
      var c = CFG.TREE.departments[state.dept].communes[state.com];
      return {
        name: 'Commune de ' + state.com,
        level: 'Commune',
        lat: c.lat,
        lon: c.lon,
        abc_id: c.abc_id || null,
        shortName: state.com
      };
    }
    if (state.dept && CFG.TREE.departments[state.dept]) {
      var d = CFG.TREE.departments[state.dept];
      var abcDept = (CFG.ABC_IDS && CFG.ABC_IDS[state.dept]) || (CFG.ABC_IDS && CFG.ABC_IDS[d.name]) || null;
      return {
        name: 'Département de ' + d.name,
        level: 'Département',
        lat: d.lat,
        lon: d.lon,
        abc_id: abcDept,
        shortName: d.name
      };
    }
    return {
      name: CFG.TREE.region.name,
      level: 'Région',
      lat: CFG.TREE.region.lat,
      lon: CFG.TREE.region.lon,
      abc_id: (CFG.TREE.region.abc_id) || (CFG.ABC_IDS && CFG.ABC_IDS.region) || 'region_de_kaolack',
      shortName: 'Kaolack'
    };
  }

  function allCommunes() {
    var list = [];
    Object.keys(CFG.TREE.departments).forEach(function (d) {
      Object.keys(CFG.TREE.departments[d].communes).forEach(function (c) {
        var p = CFG.TREE.departments[d].communes[c];
        list.push({ dept: d, name: c, lat: p.lat, lon: p.lon });
      });
    });
    return list;
  }

  function fillDepts() {
    var s = $('sel-dept');
    if (!s) return;
    s.innerHTML = '<option value="">— Choisir un département —</option>';
    Object.keys(CFG.TREE.departments).sort().forEach(function (k) {
      s.innerHTML += '<option value="' + k + '">' + CFG.TREE.departments[k].name + '</option>';
    });
  }

  function fillComs() {
    var s = $('sel-com');
    if (!s) return;
    s.innerHTML = '';
    if (!state.dept || !CFG.TREE.departments[state.dept]) {
      s.innerHTML = '<option value="">— Choisir d’abord un département —</option>';
      s.disabled = true;
      return;
    }
    s.disabled = false;
    s.innerHTML = '<option value="">— Tout le département —</option>';
    Object.keys(CFG.TREE.departments[state.dept].communes).sort().forEach(function (c) {
      s.innerHTML += '<option value="' + c + '">' + c + '</option>';
    });
  }

  function syncFilterUI() {
    var level = ($('sel-level') && $('sel-level').value) || 'region';
    var wrapD = $('wrap-dept');
    var wrapC = $('wrap-com');
    var selD = $('sel-dept');
    var selC = $('sel-com');
    if (level === 'region') {
      state.dept = '';
      state.com = '';
      if (selD) { selD.value = ''; selD.disabled = true; }
      if (selC) { selC.value = ''; selC.disabled = true; selC.innerHTML = '<option value="">— Niveau région : toutes les communes —</option>'; }
      if (wrapD) wrapD.classList.add('is-disabled');
      if (wrapC) wrapC.classList.add('is-disabled');
    } else if (level === 'dept') {
      if (selD) selD.disabled = false;
      if (wrapD) wrapD.classList.remove('is-disabled');
      state.com = '';
      if (selC) { selC.value = ''; selC.disabled = true; }
      if (wrapC) wrapC.classList.add('is-disabled');
      fillComs();
      if (selC) {
        selC.disabled = true;
        selC.innerHTML = '<option value="">— Niveau département (sans commune) —</option>';
      }
    } else {
      if (selD) selD.disabled = false;
      if (wrapD) wrapD.classList.remove('is-disabled');
      if (wrapC) wrapC.classList.remove('is-disabled');
      fillComs();
    }
    updateLevelPill();
  }

  function updateLevelPill() {
    var pt = currentPoint();
    if ($('level-pill')) $('level-pill').textContent = 'Niveau : ' + pt.level;
    if ($('title')) $('title').textContent = 'Climat — ' + pt.name.replace(/^Commune de |^Département de /, '');
  }

  var _reloadTimer = null;
  function scheduleReload() {
    loaded = { nasa: false, proj: false, fc: false };
    updateLevelPill();
    if (_reloadTimer) clearTimeout(_reloadTimer);
    _reloadTimer = setTimeout(function () {
      if (typeof window.loadAll === 'function') window.loadAll();
    }, 280);
  }

  window.onLevel = function () {
    var level = $('sel-level').value;
    if (level === 'region') {
      state.dept = '';
      state.com = '';
    } else if (level === 'dept') {
      state.com = '';
      if (!state.dept && $('sel-dept')) {
        /* keep empty until user picks */
      }
    }
    syncFilterUI();
    if (level === 'region') scheduleReload();
    else if (level === 'dept' && state.dept) scheduleReload();
    else if (level === 'com' && state.dept && state.com) scheduleReload();
  };

  window.onDept = function () {
    state.dept = $('sel-dept').value;
    state.com = '';
    var level = ($('sel-level') && $('sel-level').value) || 'dept';
    if (level === 'region' && state.dept) {
      if ($('sel-level')) $('sel-level').value = 'dept';
    }
    fillComs();
    if (level === 'com') {
      var selC = $('sel-com');
      if (selC) selC.disabled = !state.dept;
    } else if (level === 'dept') {
      var selC2 = $('sel-com');
      if (selC2) {
        selC2.disabled = true;
        selC2.innerHTML = '<option value="">— Niveau département (sans commune) —</option>';
      }
    }
    if (state.dept) scheduleReload();
    else updateLevelPill();
  };

  window.onCom = function () {
    state.com = $('sel-com').value;
    if (state.com && $('sel-level')) $('sel-level').value = 'com';
    scheduleReload();
  };

  window.resetFilters = function () {
    state.dept = '';
    state.com = '';
    if ($('sel-level')) $('sel-level').value = 'region';
    if ($('sel-dept')) $('sel-dept').value = '';
    if ($('sel-period')) $('sel-period').value = '30';
    syncFilterUI();
    scheduleReload();
  };

  function renderTable(p) {
    var thead = document.querySelector('#tbl thead');
    var tbody = document.querySelector('#tbl tbody');
    if (!thead || !tbody) return;
    thead.innerHTML = '<tr><th></th>' + CFG.MONTHS.map(function (m) {
      return '<th>' + m + '</th>';
    }).join('') + '</tr>';
    var rows = [
      ['T° moyenne (°C)', p.tmean, 't'],
      ['T° min (°C)', p.tmin, 't'],
      ['T° max (°C)', p.tmax, 't'],
      ['Précipitations (mm)', p.precip, 'p'],
      ['Jours ≥ 1 mm', p.rainy, 'r']
    ];
    tbody.innerHTML = rows.map(function (r) {
      return '<tr><td class="rl">' + r[0] + '</td>' + r[1].map(function (v) {
        var bg = '#f8fafc';
        if (r[2] === 't' && v != null) {
          bg = v >= 36 ? '#f87171' : v >= 32 ? '#fb923c' : v >= 28 ? '#fbbf24' : v >= 24 ? '#fde68a' : '#fed7aa';
        }
        if (r[2] === 'p' && v != null) {
          bg = v >= 150 ? '#1d4ed8' : v >= 80 ? '#3b82f6' : v >= 20 ? '#93c5fd' : v > 0 ? '#dbeafe' : '#f8fafc';
        }
        return '<td style="background:' + bg + '">' + (v == null ? '—' : v) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    var pMax = Math.max.apply(null, p.precip.filter(function (x) { return x != null; }));
    var note = $('tbl-note');
    if (note) {
      note.innerHTML = 'Normales sur <strong>' + p.nYears + ' an(s)</strong> · pic ≈ <strong>' +
        pMax + ' mm</strong> en ' + CFG.MONTHS_LONG[p.precip.indexOf(pMax)] + '.';
    }
  }


  function pick(arr, n) {
    var copy = arr.slice();
    var out = [];
    while (out.length < n && copy.length) {
      var i = Math.floor(Math.random() * copy.length);
      out.push(copy.splice(i, 1)[0]);
    }
    return out;
  }

  function buildInterpretation(pt, p, period, tAnn, pAnn, rAnn, tmaxM, pMax, pMaxI) {
    var dry = [], wet = [], mild = [];
    for (var mi = 0; mi < 12; mi++) {
      var pr = p.precip[mi] || 0;
      if (pr < 15) dry.push(CFG.MONTHS_LONG[mi]);
      else if (pr >= 80) wet.push(CFG.MONTHS_LONG[mi]);
      else mild.push(CFG.MONTHS_LONG[mi]);
    }
    var tMinY = Math.min.apply(null, p.tmin.filter(function (x) { return x != null; }));
    var amp = API.r1(tmaxM - tMinY);
    var pool = [];

    pool.push(
      pt.name + ' se caractérise par un climat de type soudano-sahélien, avec une saison des pluies concentrée et une longue période sèche bien marquée.'
    );
    pool.push(
      'Sur la période ' + period.start_date + ' à ' + period.end_date + ', la température moyenne annuelle s’élève à ' + tAnn +
      ' °C, ce qui place le territoire dans une gamme thermique élevée toute l’année.'
    );
    pool.push(
      'Les maxima mensuels peuvent atteindre environ ' + tmaxM + ' °C, tandis que les minima moyens descendent près de ' +
      API.r1(tMinY) + ' °C : l’amplitude thermique moyenne est de l’ordre de ' + amp + ' °C.'
    );
    pool.push(
      'Le cumul pluviométrique annuel moyen est estimé à ' + pAnn + ' mm, répartis sur près de ' + rAnn +
      ' jours avec précipitations d’au moins 1 mm.'
    );
    pool.push(
      'Le pic pluviométrique intervient en ' + CFG.MONTHS_LONG[pMaxI] + ', avec une moyenne mensuelle d’environ ' + pMax +
      ' mm : c’est la fenêtre la plus critique pour le remplissage des sols et le risque d’inondation localisée.'
    );
    if (wet.length) {
      pool.push(
        'Les mois les plus arrosés sont ' + wet.join(', ') +
        '. Durant cette fenêtre, les activités agricoles pluviales et la vigilance face aux débordements doivent être prioritaires.'
      );
    }
    if (dry.length) {
      pool.push(
        'À l’inverse, ' + dry.join(', ') +
        ' restent très secs (souvent moins de 15 mm). Ces mois correspondent à une forte demande en eau pour l’élevage, le maraîchage irrigué et les besoins domestiques.'
      );
    }
    pool.push(
      'La transition entre saison sèche et hivernage conditionne le calendrier cultural : semis, gestion des pâturages et entretien des ouvrages de drainage doivent s’aligner sur ce rythme.'
    );
    pool.push(
      'Pour les décideurs locaux, ces normales constituent un repère de planification : dimensionnement des retenues, entretien des axes inondables et sensibilisation des populations exposées.'
    );
    pool.push(
      'Les valeurs présentées sont des moyennes calculées sur plusieurs années : une année isolée peut être nettement plus sèche ou plus humide, d’où l’intérêt de croiser ces indicateurs avec les observations de terrain.'
    );
    pool.push(
      'Le rayonnement et l’évapotranspiration (disponibles dans l’onglet dédié) complètent ce diagnostic en précisant le stress hydrique potentiel des cultures en saison sèche.'
    );
    pool.push(
      'Enfin, toute action d’adaptation — reboisement, protection des bas-fonds, sécurisation de l’accès à l’eau — gagne à s’appuyer sur cette lecture saisonnière plutôt que sur des moyennes annuelles seules.'
    );
    pool.push(
      'Les écarts entre communes de la région restent possibles : proximité du Saloum, nature des sols et exposition aux flux de mousson peuvent localement modifier le ressenti climatique.'
    );
    pool.push(
      'En synthèse, ' + pt.name + ' combine chaleur quasi permanente, pluies estivales intenses sur une courte saison, et une longue période de déficit hydrique qu’il faut anticiper dans les politiques territoriales.'
    );

    // 6 à 15 phrases, ordre stable pour les 5 premières (logique), reste aléatoire
    var core = pool.slice(0, 5);
    var rest = pool.slice(5);
    var nExtra = 3 + Math.floor(Math.random() * 8); // 3..10 → total 8..15
    if (nExtra > rest.length) nExtra = rest.length;
    var chosen = core.concat(pick(rest, nExtra));
    // garantir entre 6 et 15
    if (chosen.length < 6) chosen = pool.slice(0, 6);
    if (chosen.length > 15) chosen = chosen.slice(0, 15);

    return chosen.map(function (s) { return '<p>' + s + '</p>'; }).join('');
  }




  function renderAnnualTable(ann) {
    var thead = document.querySelector('#tbl-ann thead');
    var tbody = document.querySelector('#tbl-ann tbody');
    if (!thead || !tbody) return;
    thead.innerHTML = '<tr><th>Année</th><th>T° moy (°C)</th><th>Précipitations (mm)</th></tr>';
    var rows = [];
    for (var i = 0; i < ann.labels.length; i++) {
      rows.push('<tr><td class="rl">' + ann.labels[i] + '</td><td>' +
        (ann.t[i] != null ? ann.t[i] : '—') + '</td><td>' +
        (ann.p[i] != null ? ann.p[i] : '—') + '</td></tr>');
    }
    tbody.innerHTML = rows.join('');
  }

  function buildAnnualAnalysis(pt, ann, period) {
    if (!ann.labels.length) return '<p>Données annuelles insuffisantes.</p>';
    var tVals = ann.t.filter(function (x) { return x != null; });
    var pVals = ann.p.filter(function (x) { return x != null; });
    if (!tVals.length || !pVals.length) return '<p>Données annuelles insuffisantes.</p>';
    var tMin = Math.min.apply(null, tVals), tMax = Math.max.apply(null, tVals);
    var pMin = Math.min.apply(null, pVals), pMax = Math.max.apply(null, pVals);
    var iTMin = ann.t.indexOf(tMin), iTMax = ann.t.indexOf(tMax);
    var iPMin = ann.p.indexOf(pMin), iPMax = ann.p.indexOf(pMax);
    var tMean = API.r1(API.avg(tVals));
    var pMean = API.r0(API.avg(pVals));
    // tendance simple
    var n = tVals.length;
    var tFirst = API.avg(tVals.slice(0, Math.max(1, Math.floor(n / 3))));
    var tLast = API.avg(tVals.slice(-Math.max(1, Math.floor(n / 3))));
    var pFirst = API.avg(pVals.slice(0, Math.max(1, Math.floor(n / 3))));
    var pLast = API.avg(pVals.slice(-Math.max(1, Math.floor(n / 3))));
    var tTrend = tLast - tFirst;
    var pTrend = pLast - pFirst;
    var parts = [];
    parts.push('<p>Sur la période ' + period.start_date + ' → ' + period.end_date +
      ', la température moyenne annuelle à <strong>' + pt.name + '</strong> s’établit autour de <strong>' +
      tMean + ' °C</strong>, avec un minimum de ' + tMin + ' °C (' + ann.labels[iTMin] +
      ') et un maximum de ' + tMax + ' °C (' + ann.labels[iTMax] + ').</p>');
    parts.push('<p>Le cumul pluviométrique annuel moyen est de <strong>' + pMean +
      ' mm</strong>. L’année la plus sèche enregistre environ ' + pMin + ' mm (' + ann.labels[iPMin] +
      '), contre ' + pMax + ' mm pour l’année la plus arrosée (' + ann.labels[iPMax] + ').</p>');
    if (Math.abs(tTrend) >= 0.3) {
      parts.push('<p>La comparaison du premier et du dernier tiers de la série indique une variation de température d’environ <strong>' +
        (tTrend > 0 ? '+' : '') + API.r1(tTrend) + ' °C</strong> : ' +
        (tTrend > 0 ? 'une tendance au réchauffement' : 'une légère baisse') +
        ' sur la fenêtre analysée (lecture indicative, non un test statistique formel).</p>');
    } else {
      parts.push('<p>La température moyenne annuelle reste relativement stable sur la période (écart de tendance inférieur à 0,3 °C entre le début et la fin de série).</p>');
    }
    if (Math.abs(pTrend) >= 30) {
      parts.push('<p>Côté pluie, l’écart de tendance entre le début et la fin de série est d’environ <strong>' +
        (pTrend > 0 ? '+' : '') + API.r0(pTrend) + ' mm</strong> : les cumuls annuels ' +
        (pTrend > 0 ? 'paraissent globalement plus élevés' : 'paraissent globalement plus faibles') +
        ' en fin de période, avec une forte variabilité interannuelle typique du Sahel.</p>');
    } else {
      parts.push('<p>Les précipitations annuelles restent très variables d’une année à l’autre, sans tendance nette et durable sur cette fenêtre seule.</p>');
    }
    parts.push('<p>Pour la planification territoriale, il faut retenir à la fois la <em>normale</em> (moyenne) et les <em>extrêmes annuels</em> : une année sèche type ' +
      ann.labels[iPMin] + ' ou une année très humide type ' + ann.labels[iPMax] +
      ' conditionnent différemment l’agriculture, l’élevage et le risque d’inondation.</p>');
    return parts.join('');
  }

  function buildMonthlyClimAnalysis(pt, p, period) {
    var pAnn = API.r0(API.sum(p.precip));
    var tAnn = API.r1(API.avg(p.tmean));
    var pMax = Math.max.apply(null, p.precip.filter(function (x) { return x != null; }));
    var pMaxI = p.precip.indexOf(pMax);
    var pMin = Math.min.apply(null, p.precip.filter(function (x) { return x != null; }));
    var pMinI = p.precip.indexOf(pMin);
    var wet = [], dry = [];
    for (var i = 0; i < 12; i++) {
      if ((p.precip[i] || 0) >= 80) wet.push(CFG.MONTHS_LONG[i]);
      if ((p.precip[i] || 0) < 15) dry.push(CFG.MONTHS_LONG[i]);
    }
    return '<p>À <strong>' + pt.name + '</strong>, le climatogramme montre une saison des pluies centrée sur <strong>' +
      CFG.MONTHS_LONG[pMaxI] + '</strong> (~' + pMax + ' mm) et un minimum en <strong>' +
      CFG.MONTHS_LONG[pMinI] + '</strong> (~' + pMin + ' mm). Le cumul annuel moyen est de ' + pAnn +
      ' mm pour une température moyenne de ' + tAnn + ' °C.</p>' +
      (wet.length ? '<p>Mois les plus arrosés : ' + wet.join(', ') + '.</p>' : '') +
      (dry.length ? '<p>Mois secs (&lt; 15 mm) : ' + dry.join(', ') + ' — période critique pour l’eau et les cultures irriguées.</p>' : '') +
      '<p>Ces normales mensuelles guident le calendrier cultural, l’entretien des ouvrages et la prévention des inondations localisées.</p>';
  }

  function buildTempAnalysis(pt, p) {
    var tmaxM = Math.max.apply(null, p.tmax.filter(function (x) { return x != null; }));
    var tminM = Math.min.apply(null, p.tmin.filter(function (x) { return x != null; }));
    var iMax = p.tmax.indexOf(tmaxM);
    var iMin = p.tmin.indexOf(tminM);
    return '<p>Les maxima moyens culminent vers <strong>' + tmaxM + ' °C</strong> en ' +
      CFG.MONTHS_LONG[iMax] + ', tandis que les minima moyens les plus bas approchent <strong>' +
      tminM + ' °C</strong> en ' + CFG.MONTHS_LONG[iMin] + '.</p>' +
      '<p>L’amplitude thermique mensuelle reste modérée, mais la chaleur est quasi permanente : ' +
      'les pics de T° max concernent surtout la santé, le travail de plein air et le stress du bétail.</p>';
  }

  function buildPrecAnalysis(pt, p) {
    var pAnn = API.r0(API.sum(p.precip));
    var rAnn = API.r0(API.sum(p.rainy));
    var pMax = Math.max.apply(null, p.precip.filter(function (x) { return x != null; }));
    var pMaxI = p.precip.indexOf(pMax);
    var rMax = Math.max.apply(null, p.rainy.filter(function (x) { return x != null; }));
    var rMaxI = p.rainy.indexOf(rMax);
    return '<p>Environ <strong>' + rAnn + ' jours/an</strong> enregistrent au moins 1 mm de pluie, ' +
      'pour un cumul moyen de <strong>' + pAnn + ' mm</strong>.</p>' +
      '<p>Le mois le plus arrosé (' + CFG.MONTHS_LONG[pMaxI] + ', ~' + pMax +
      ' mm) concentre aussi souvent le plus grand nombre de jours pluvieux (~' + rMax +
      ' j en ' + CFG.MONTHS_LONG[rMaxI] + ').</p>' +
      '<p>La concentration des pluies sur peu de mois explique à la fois le potentiel agricole de l’hivernage et le risque de débordements lors d’épisodes intenses.</p>';
  }


  function updateUI(pt, p, period, extremes, annual) {
    $('title').textContent = 'Climat — ' + pt.name;
    $('subtitle').textContent = 'Période d’analyse : ' + period.start_date + ' → ' + period.end_date;
    $('level-pill').textContent = 'Niveau : ' + pt.level;
    $('m-coord').textContent = Number(pt.lat).toFixed(3) + ' N, ' + Math.abs(Number(pt.lon)).toFixed(3) + ' W';
    $('m-period').textContent = period.start_date + ' → ' + period.end_date;
    if ($('period-banner-value')) {
      $('period-banner-value').textContent = period.start_date + '  →  ' + period.end_date;
    }
    if ($('period-banner-years') && period.start_date && period.end_date) {
      try {
        var y0 = parseInt(period.start_date.slice(0, 4), 10);
        var y1 = parseInt(period.end_date.slice(0, 4), 10);
        var nY = Math.max(1, y1 - y0);
        $('period-banner-years').textContent = nY + ' ans';
      } catch (e) {
        $('period-banner-years').textContent = '';
      }
    }

    var tAnn = API.r1(API.avg(p.tmean));
    var pAnn = API.r0(API.sum(p.precip));
    var rAnn = API.r0(API.sum(p.rainy));
    var tmaxM = Math.max.apply(null, p.tmax.filter(function (x) { return x != null; }));
    var pMax = Math.max.apply(null, p.precip.filter(function (x) { return x != null; }));
    var pMaxI = p.precip.indexOf(pMax);

    $('k-t').textContent = tAnn + ' °C';
    $('k-p').textContent = pAnn + ' mm';
    $('k-tx').textContent = tmaxM + ' °C';
    $('k-rd').textContent = rAnn + ' j';

    $('narrative').innerHTML = buildInterpretation(pt, p, period, tAnn, pAnn, rAnn, tmaxM, pMax, pMaxI);

    // Panel Adaptation / extrêmes (esprit ABC-Map)
    if (extremes) {
      if ($('k-heat')) $('k-heat').textContent = extremes.heatDays + ' j';
      if ($('k-dry')) $('k-dry').textContent = extremes.dryDays + ' j';
      if ($('k-xp')) $('k-xp').textContent = extremes.extremePrecipDays + ' j';
      if ($('k-frost')) $('k-frost').textContent = extremes.frostDays + ' j';
      if ($('adapt-narr')) {
        $('adapt-narr').innerHTML =
          '<p>Sur <strong>' + extremes.nYears + ' années</strong> de série, le territoire enregistre en moyenne ' +
          '<strong>' + extremes.heatDays + '</strong> jours/an avec T° max ≥ 40 °C, ' +
          '<strong>' + extremes.dryDays + '</strong> jours secs (&lt; 1 mm), et ' +
          '<strong>' + extremes.extremePrecipDays + '</strong> jours de pluie forte (≥ 20 mm).</p>' +
          '<p>Ces indicateurs aident à prioriser l’adaptation : stress thermique, disponibilité en eau, et risque d’inondation localisée pendant l’hivernage.</p>' +
          '';
      }
      if ($('adapt-list')) {
        $('adapt-list').innerHTML =
          '<li><strong>Chaleur extrême</strong> — anticipation santé, travail de plein air, élevage</li>' +
          '<li><strong>Jours secs</strong> — irrigation, retenues, fourrages</li>' +
          '<li><strong>Pluies fortes</strong> — drainage, bas-fonds, axes routiers</li>' +
          '<li><strong>Période</strong> — indicateurs calculés sur la série territoriale disponible</li>' +
          '<li><strong>Carbone</strong> — voir la vue dédiée (stock et valeur sociale)</li>';
      }
    }


    CH.destroyAll();
    loaded = { nasa: false, proj: false, fc: false };
    CH.climato('c-clim-syn', p);
    CH.temp('c-temp-syn', p);
    CH.climato('c-clim', p);
    CH.temp('c-temp', p);
    CH.precip('c-prec', p);
    renderTable(p);

    // Séries annuelles
    if (annual && annual.labels && annual.labels.length) {
      CH.annualSeries('c-ann-t', 'c-ann-p', annual);
      renderAnnualTable(annual);
      if ($('ann-narr')) $('ann-narr').innerHTML = buildAnnualAnalysis(pt, annual, period);
    }

    // Analyses ciblées par vue
    if ($('clim-narr')) $('clim-narr').innerHTML = buildMonthlyClimAnalysis(pt, p, period);
    if ($('temp-narr')) $('temp-narr').innerHTML = buildTempAnalysis(pt, p);
    if ($('prec-narr')) $('prec-narr').innerHTML = buildPrecAnalysis(pt, p);
    if ($('month-narr')) $('month-narr').innerHTML = buildMonthlyClimAnalysis(pt, p, period);

  }


  function selectedHorizons() {
    var boxes = document.querySelectorAll('#horizon-list input:checked');
    var ys = [];
    boxes.forEach(function (b) { ys.push(parseInt(b.value, 10)); });
    if (!ys.length) ys = [10, 20, 30, 40];
    ys.sort(function (a, b) { return a - b; });
    return ys;
  }

  function renderMultiPeriod(pt, horizons) {
    if (!horizons || !horizons.length) return;
    if ($('multi-src')) {
      $('multi-src').textContent = pt.name + ' · horizons ' + horizons.map(function (h) { return h.years + ' ans'; }).join(', ');
    }
    // Table mensuelle: rows = indicator+month structure simplified: one block per metric
    var thead = document.querySelector('#tbl-multi-month thead');
    var tbody = document.querySelector('#tbl-multi-month tbody');
    if (thead && tbody) {
      thead.innerHTML = '<tr><th>Indicateur</th><th>Mois</th>' +
        horizons.map(function (h) { return '<th>' + h.years + ' ans</th>'; }).join('') + '</tr>';
      var rows = [];
      var metrics = [
        { key: 'precip', label: 'Pluie (mm)' },
        { key: 'tmean', label: 'T° moy (°C)' },
        { key: 'tmax', label: 'T° max (°C)' },
        { key: 'tmin', label: 'T° min (°C)' },
        { key: 'rainy', label: 'Jours ≥ 1 mm' }
      ];
      metrics.forEach(function (m) {
        for (var mi = 0; mi < 12; mi++) {
          rows.push('<tr><td class="rl">' + m.label + '</td><td>' + CFG.MONTHS[mi] + '</td>' +
            horizons.map(function (h) {
              var v = h.normals[m.key][mi];
              return '<td>' + (v != null ? v : '—') + '</td>';
            }).join('') + '</tr>');
        }
      });
      tbody.innerHTML = rows.join('');
    }
    var theadY = document.querySelector('#tbl-multi-year thead');
    var tbodyY = document.querySelector('#tbl-multi-year tbody');
    if (theadY && tbodyY) {
      theadY.innerHTML = '<tr><th>Horizon</th><th>T° moy (°C)</th><th>Pluie (mm/an)</th><th>Jours pluvieux</th><th>Chaleur ≥40°C</th><th>Jours secs</th><th>Pluie forte</th></tr>';
      tbodyY.innerHTML = horizons.map(function (h) {
        var n = h.normals;
        var e = h.extremes || {};
        return '<tr><td class="rl">' + h.years + ' ans</td><td>' + API.r1(API.avg(n.tmean)) +
          '</td><td>' + API.r0(API.sum(n.precip)) + '</td><td>' + API.r0(API.sum(n.rainy)) +
          '</td><td>' + (e.heatDays != null ? e.heatDays : '—') +
          '</td><td>' + (e.dryDays != null ? e.dryDays : '—') +
          '</td><td>' + (e.extremePrecipDays != null ? e.extremePrecipDays : '—') + '</td></tr>';
      }).join('');
    }
    if (CH.multiHorizon) CH.multiHorizon('c-multi-p', 'c-multi-t', horizons);
    if ($('multi-narr')) {
      var h0 = horizons[0], hN = horizons[horizons.length - 1];
      var p0 = API.r0(API.sum(h0.normals.precip));
      var pN = API.r0(API.sum(hN.normals.precip));
      var t0 = API.r1(API.avg(h0.normals.tmean));
      var tN = API.r1(API.avg(hN.normals.tmean));
      $('multi-narr').innerHTML =
        '<p>Pour <strong>' + pt.name + '</strong>, le profil sur <strong>' + h0.years +
        ' ans</strong> donne environ ' + t0 + ' °C et ' + p0 + ' mm/an, contre ' + tN + ' °C et ' + pN +
        ' mm/an sur <strong>' + hN.years + ' ans</strong>.</p>' +
        '<p>Un écart marqué entre horizon court et long signale une sensibilité à la période choisie (variabilité sahélienne). ' +
        'Les graphiques mensuels superposent les courbes pour chaque horizon coché.</p>' +
        '<p>Utilisez le tableau mensuel pour lire mois par mois les normales de chaque fenêtre (10, 20, 30, 40 ans), ' +
        'et le tableau annuel pour les extrêmes moyens associés.</p>';
    }
  }


  function seriesLine(canvasId, series, label, color) {
    if (!series || !series.length || typeof Chart === 'undefined') return;
    var el = document.getElementById(canvasId);
    if (!el) return;
    if (window._seriesCharts && window._seriesCharts[canvasId]) {
      try { window._seriesCharts[canvasId].destroy(); } catch (e) {}
      delete window._seriesCharts[canvasId];
    } else if (CH.destroyOne) {
      CH.destroyOne(canvasId);
    }
    window._seriesCharts = window._seriesCharts || {};
    window._seriesCharts[canvasId] = new Chart(el, {
      type: 'line',
      data: {
        labels: series.map(function (x) { return String(x.year); }),
        datasets: [{
          label: label,
          data: series.map(function (x) { return x.value; }),
          borderColor: color,
          backgroundColor: color + '33',
          fill: true,
          tension: 0.2,
          pointRadius: 1.5,
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { boxWidth: 12, font: { size: 11 } } } },
        scales: {
          x: { ticks: { maxTicksLimit: 12, font: { size: 9 }, color: '#6a8575' }, grid: { display: false } },
          y: { ticks: { color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });
  }

  function renderCarbon(pt, entity) {
    if (!window.CLIM_ABC || !entity) return;
    var carb = CLIM_ABC.carbonSummary(entity);
    if ($('k-cstock')) {
      $('k-cstock').textContent = carb.lastStock != null
        ? Math.round(carb.lastStock).toLocaleString('fr-FR')
        : '—';
    }
    if ($('k-vscmax')) {
      $('k-vscmax').textContent = carb.lastVscMax != null ? API.r1(carb.lastVscMax) : '—';
    }
    if ($('k-vscmin')) {
      $('k-vscmin').textContent = carb.lastVscMin != null ? API.r1(carb.lastVscMin) : '—';
    }
    seriesLine('c-carbon-stock', carb.stockSeries, 'Stock carbone', '#267a47');
    if (carb.vscSeries && carb.vscSeries.length && typeof Chart !== 'undefined') {
      var el = document.getElementById('c-carbon-vsc');
      if (el) {
        if (window._seriesCharts && window._seriesCharts['c-carbon-vsc']) {
          try { window._seriesCharts['c-carbon-vsc'].destroy(); } catch (e) {}
        }
        window._seriesCharts = window._seriesCharts || {};
        window._seriesCharts['c-carbon-vsc'] = new Chart(el, {
          type: 'line',
          data: {
            labels: carb.vscSeries.map(function (x) { return String(x.year); }),
            datasets: [
              {
                label: 'VSC max',
                data: carb.vscSeries.map(function (x) { return x.vsc_max; }),
                borderColor: '#c07b28',
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.2
              },
              {
                label: 'VSC min',
                data: carb.vscSeries.map(function (x) { return x.vsc_min; }),
                borderColor: '#2e7fbb',
                borderWidth: 2,
                pointRadius: 0,
                tension: 0.2
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { boxWidth: 12, font: { size: 11 } } } },
            scales: {
              x: { ticks: { maxTicksLimit: 12, font: { size: 9 }, color: '#6a8575' }, grid: { display: false } },
              y: { ticks: { color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
            }
          }
        });
      }
    }
    if ($('carbon-narr')) {
      var stockTxt = carb.lastStock != null ? (Math.round(carb.lastStock).toLocaleString('fr-FR') + ' tonnes') : '—';
      var vMin = carb.lastVscMin != null ? carb.lastVscMin.toFixed(1) : '—';
      var vMax = carb.lastVscMax != null ? carb.lastVscMax.toFixed(1) : '—';
      var stockSeries = carb.stockSeries || [];
      var deltaTxt = '';
      if (stockSeries.length >= 2) {
        var a = stockSeries[0].value, b = stockSeries[stockSeries.length - 1].value;
        if (a != null && b != null) {
          var d = b - a;
          var y0 = stockSeries[0].year, y1 = stockSeries[stockSeries.length - 1].year;
          if (d > 0) {
            deltaTxt = '<p>Entre ' + y0 + ' et ' + y1 + ', le stock a <strong>augmenté</strong> d’environ <strong>' +
              Math.round(d).toLocaleString('fr-FR') + ' t</strong> : cela correspond à une séquestration nette de carbone sur la période (végétation, sols, biomasse).</p>';
          } else if (d < 0) {
            deltaTxt = '<p>Entre ' + y0 + ' et ' + y1 + ', le stock a <strong>diminué</strong> d’environ <strong>' +
              Math.round(Math.abs(d)).toLocaleString('fr-FR') + ' t</strong> : une partie du carbone a été relâchée (pression sur les terres, dégradation).</p>';
          } else {
            deltaTxt = '<p>Sur la période disponible, le stock reste globalement stable.</p>';
          }
        }
      }
      $('carbon-narr').innerHTML =
        '<p>Sur <strong>' + (pt.name || 'ce territoire') + '</strong>, le stock de carbone en dernière année disponible est d’environ <strong>' + stockTxt + '</strong>. ' +
        'Ce volume représente le carbone déjà « capté » et conservé localement.</p>' +
        deltaTxt +
        '<p>La <strong>valeur sociale du carbone</strong> se situe entre <strong>' + vMin + '</strong> et <strong>' + vMax + ' USD par tonne de CO₂</strong> (fourchette basse / haute). ' +
        'Elle traduit le coût évité pour la collectivité lorsqu’une tonne de carbone n’est pas émise, ou le bénéfice social d’une tonne séquestrée supplémentaire.</p>' +
        '<p>En pratique : un projet qui augmente le stock (reboisement, haies, restauration de sols) améliore à la fois le bilan climatique local et la valeur sociale associée. ' +
        'La fourchette VSC permet d’estimer un ordre de grandeur prudente (min) ou plus ambitieuse (max) pour appuyer les choix d’investissement.</p>';
    }
  }

  function renderAbcExtremesCharts(extremes) {
    if (!extremes) return;
    seriesLine('c-heat-series', extremes.heatSeries, 'Jours chaleur extrême', '#c44030');
    seriesLine('c-dry-series', extremes.drySeries, 'Jours secs', '#c07b28');
  }


  window.loadAll = async function () {
    if (typeof Chart === 'undefined') {
      setStatus('Composant graphique manquant', 'err');
      $('narrative').textContent = 'Impossible d’afficher les graphiques. Vérifiez l’installation de l’application.';
      return;
    }
    var pt = currentPoint();
    showLoad(true, 'Chargement du profil — ' + pt.name + '…');
    setStatus('Chargement…', 'load');
    try {
      if (!window.CLIM_ABC) throw new Error('Module de données territoriales non chargé');
      var abcId = CLIM_ABC.resolveId(pt);
      var entity = await CLIM_ABC.loadEntity(abcId);
      if (!entity) {
        // essai slug du nom court
        entity = await CLIM_ABC.loadEntity(CLIM_ABC.slugify(pt.shortName || pt.name));
      }
      if (!entity) {
        throw new Error('Aucune fiche disponible pour « ' + pt.name + ' ».');
      }

      var normals = CLIM_ABC.toNormals(entity);
      var annual = CLIM_ABC.toAnnual(entity);
      var extremes = CLIM_ABC.toExtremes(entity);
      var yearsLabel = (entity.summary && entity.summary.years) || '1981-2024';
      var period = {
        start_date: (yearsLabel.split('-')[0] || '1981') + '-01-01',
        end_date: (yearsLabel.split('-')[1] || '2024') + '-12-31'
      };

      window._lastProfile = { pt: pt, normals: normals, period: period, extremes: extremes, annual: annual };
      updateUI(pt, normals, period, extremes, annual);
      if (typeof window.loadMulti === 'function') window.loadMulti();
      // KPI rayonnement si pack local dispo (sans bloquer)
      setTimeout(function () { if (!loaded.nasa) window.loadNasaPower(); }, 100);
      renderAbcExtremesCharts(extremes);
      renderCarbon(pt, entity);

      if ($('data-source-pill')) {
        $('data-source-pill').textContent = 'Données territoriales';
        $('data-source-pill').style.background = '#e8f5ee';
        $('data-source-pill').style.color = '#1a5c38';
      }
      if ($('subtitle')) {
        $('subtitle').textContent = 'Période ' + yearsLabel + ' · profil territorial';
      }

      // Enrichir narrative avec synthèse ABC
      if (entity.summary && $('narrative')) {
        var sm = entity.summary;
        var extra =
          '<p><strong>Synthèse :</strong> T° moyenne ' + (sm.tmean != null ? sm.tmean + ' °C' : '—') +
          ', pluie moyenne ' + (sm.precip_mean != null ? sm.precip_mean + ' mm/an' : '—') +
          ' (min ' + (sm.precip_min != null ? sm.precip_min : '—') +
          ' · max ' + (sm.precip_max != null ? sm.precip_max : '—') +
          '), environ ' + (sm.heat_days_mean != null ? sm.heat_days_mean : '—') +
          ' jours de chaleur extrême/an et ' + (sm.dry_days_mean != null ? sm.dry_days_mean : '—') +
          ' jours secs/an sur ' + yearsLabel + '.</p>';
        $('narrative').innerHTML = extra + $('narrative').innerHTML;
      }

      setStatus('Profil à jour', 'live');
    } catch (e) {
      console.error(e);
      setStatus('Erreur de chargement', 'err');
      var msg = e && e.message ? e.message : String(e);
      $('narrative').innerHTML = '<strong>Impossible de charger le profil :</strong> ' + msg +
        '<br><span class="src">Vous pouvez réessayer ou choisir un autre territoire.</span>';
      if ($('data-source-pill')) {
        $('data-source-pill').textContent = 'Source : indisponible';
        $('data-source-pill').style.background = '#fde8e8';
        $('data-source-pill').style.color = '#8b1a1a';
      }
    } finally {
      showLoad(false);
    }
  };


  window.loadNasaPower = async function (silent) {
    var pt = currentPoint();
    showLoad(true, 'Chargement rayonnement…');
    setStatus('Chargement…', 'load');
    try {
      var json = await API.fetchNasaPower(pt.lat, pt.lon, pt);
      var n = API.parseNasaClimatology(json);
      CH.line('c-rad', n.rad, 'kWh/m²/j', '#d4a843');
      CH.line('c-et', n.et, 'mm/j', '#0d9488');
      $('nasa-rad-ann').textContent = n.radAnn != null ? n.radAnn + ' kWh/m²/j' : '—';
      $('nasa-et-ann').textContent = n.etAnn != null ? n.etAnn + ' mm/an' : '—';
      $('nasa-period').textContent = 'Climatologie POWER';
      if ($('k-rad')) $('k-rad').textContent = n.radAnn != null ? n.radAnn + ' kWh/m²/j' : '—';
      if ($('k-et')) $('k-et').textContent = n.etAnn != null ? n.etAnn + ' mm/an' : '—';
      $('nasa-note').innerHTML =
        'Point <strong>' + pt.name + '</strong>. Rayonnement solaire et évapotranspiration estimés pour ce territoire.'
      loaded.nasa = true;
      setStatus('Rayonnement à jour', 'live');
    } catch (e) {
      console.error(e);
      if (!silent) { setStatus('Erreur rayonnement', 'err');
      $('nasa-note').textContent = 'Erreur de chargement : ' + (e.message || e);
    }
    } finally {
      showLoad(false);
    }
  };

  window.loadClimateProj = async function () {
    var pt = currentPoint();
    var model = ($('clim-model') && $('clim-model').value) || 'MRI_AGCM3_2_S';
    showLoad(true, 'Chargement des projections…');
    setStatus('Chargement…', 'load');
    try {
      // Périodes plus courtes = moins de charge API (évite HTTP 429)
      var hist = await API.fetchClimate(pt.lat, pt.lon, model, '2011-01-01', '2020-12-31');
      await new Promise(function (r) { setTimeout(r, 800); }); // pause entre les 2 appels
      var fut = await API.fetchClimate(pt.lat, pt.lon, model, '2041-01-01', '2050-12-31');
      var h = API.annualFromDaily(API.extractDaily(hist, model));
      var f = API.annualFromDaily(API.extractDaily(fut, model));
      if (!h.labels.length && !f.labels.length) throw new Error('Séries CMIP vides');

      var labels = h.labels.concat(f.labels);
      var tHist = h.t.concat(f.labels.map(function () { return null; }));
      var tFut = h.labels.map(function () { return null; }).concat(f.t);
      var pHist = h.p.concat(f.labels.map(function () { return null; }));
      var pFut = h.labels.map(function () { return null; }).concat(f.p);

      CH.proj('c-proj-t', 'c-proj-p', labels, tHist, tFut, pHist, pFut);

      var tH = API.r1(API.avg(h.t)), tF = API.r1(API.avg(f.t));
      var pH = API.r0(API.avg(h.p)), pF = API.r0(API.avg(f.p));
      var dT = (tH != null && tF != null) ? API.r1(tF - tH) : null;

      var tendanceT = dT == null ? '' :
        (dT > 0.3 ? 'réchauffement sensible' : dT < -0.3 ? 'légère baisse' : 'relative stabilité');
      var dP = (pH != null && pF != null) ? API.r0(pF - pH) : null;
      var tendanceP = dP == null ? '' :
        (dP < -30 ? 'baisse des cumuls annuels' : dP > 30 ? 'hausse des cumuls annuels' : 'cumuls proches de la période récente');
      $('proj-note').innerHTML =
        '<p><strong>' + pt.name + '</strong> — projection selon le modèle sélectionné.</p>' +
        '<p>Température moyenne : <strong>' + tH + ' °C</strong> (2011–2020) → <strong>' + tF + ' °C</strong> (2041–2050)' +
        (dT != null ? ', soit <strong>' + (dT > 0 ? '+' : '') + dT + ' °C</strong> (' + tendanceT + ')' : '') + '.</p>' +
        '<p>Précipitations annuelles moyennes : <strong>' + pH + ' mm</strong> → <strong>' + pF + ' mm</strong>' +
        (dP != null ? ' (Δ ' + (dP > 0 ? '+' : '') + dP + ' mm, ' + tendanceP + ')' : '') + '.</p>' +
        '<p>Ces tendances sont indicatives : elles dépendent du modèle et ne remplacent pas une étude d’impact locale. ' +
        'Elles servent à anticiper les besoins en adaptation (eau, agriculture, risques climatiques).</p>';

      loaded.proj = true;
      setStatus('Projections à jour', 'live');
    } catch (e) {
      console.error(e);
      setStatus('Erreur projections', 'err');
      $('proj-note').innerHTML = '<strong>Projections indisponibles pour le moment :</strong> ' + (e.message || e);
    } finally {
      showLoad(false);
    }
  };

  window.loadForecast = async function () {
    var pt = currentPoint();
    showLoad(true, 'Chargement des prévisions…');
    setStatus('Chargement…', 'load');
    try {
      var fc = await API.fetchForecast(pt.lat, pt.lon);
      CH.forecast('c-fc', fc);
      loaded.fc = true;
      setStatus('Prévisions à jour', 'live');
    } catch (e) {
      console.error(e);
      setStatus('Erreur prévisions', 'err');
    } finally {
      showLoad(false);
    }
  };

  window.runCompare = function () { showP("ann"); };

  var VIEW_META = {
    profile: {
      title: 'Profil climatique',
      purpose: 'Six analyses climatiques réunies dans une page interactive avec sections déroulantes.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    syn: {
      title: 'Synthèse territoriale',
      purpose: 'Vue d’ensemble : indicateurs clés et lecture globale du territoire sélectionné.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    clim: {
      title: 'Climatogramme',
      purpose: 'Températures et précipitations moyennes mois par mois sur la période d’étude.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    temp: {
      title: 'Régime thermique',
      purpose: 'Profil des températures (moyenne, minimale, maximale) au fil de l’année.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    prec: {
      title: 'Régime pluviométrique',
      purpose: 'Répartition mensuelle des pluies et intensité de la saison humide.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    tbl: {
      title: 'Tableau mensuel',
      purpose: 'Valeurs mensuelles détaillées pour une lecture précise ou un export.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    ann: {
      title: 'Séries & périodes',
      purpose: 'Évolution année par année, synthèse de la période du profil et normales mensuelles associées.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    map: {
      title: 'Carte climatique',
      purpose: 'Répartition communale des indicateurs (pluie, température, extrêmes) sur le territoire de Kaolack.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    adapt: {
      title: 'Extrêmes climatiques',
      purpose: 'Jours de chaleur extrême, jours secs et fortes pluies — utiles pour l’adaptation.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    carbon: {
      title: 'Carbone',
      purpose: 'Stock de carbone et valeur sociale du carbone pour le territoire.',
      source: 'Données territoriales', sourceStyle: 'abc'
    },
    nasa: {
      title: 'Rayonnement & ETP',
      purpose: 'Rayonnement solaire et évapotranspiration, utiles pour l’agriculture et l’énergie.',
      source: 'Actualisation plateforme', sourceStyle: 'live'
    },
    fc: {
      title: 'Prévisions 14 jours',
      purpose: 'Tendance météo à court terme pour le point du territoire sélectionné.',
      source: 'Actualisation plateforme', sourceStyle: 'live'
    },
    proj: {
      title: 'Projections climatiques',
      purpose: 'Tendances à plus long terme, à titre indicatif pour la planification.',
      source: 'Actualisation plateforme', sourceStyle: 'live'
    },
    src: {
      title: 'Sources & méthode',
      purpose: 'Présentation du module et mode de lecture des indicateurs.',
      source: 'Plateforme ARD', sourceStyle: 'doc'
    }
  };

  function setSourcePill(meta) {
    var pill = $('data-source-pill');
    if (!pill || !meta) return;
    pill.textContent = 'Source : ' + meta.source;
    if (meta.sourceStyle === 'abc') {
      pill.style.background = '#e8f5ee';
      pill.style.color = '#1a5c38';
    } else if (meta.sourceStyle === 'live') {
      pill.style.background = '#e8f1fb';
      pill.style.color = '#1e4d7b';
    } else {
      pill.style.background = '#f0f0f0';
      pill.style.color = '#444';
    }
  }


  window.loadMulti = function () {
    var prof = window._lastProfile;
    var boxN = $('multi-src');
    var boxNarr = $('multi-narr');
    if (!prof || !prof.normals) {
      if (boxN) boxN.textContent = 'Chargez d’abord un profil territorial (filtres + Actualiser).';
      if (boxNarr) boxNarr.innerHTML = '<p>Aucun profil n’est encore disponible. Choisissez un territoire puis actualisez le profil.</p>';
      return;
    }
    var p = prof.normals;
    var period = prof.period || {};
    var yearsLabel = '';
    if (period.start_date && period.end_date) {
      yearsLabel = period.start_date.slice(0, 4) + '–' + period.end_date.slice(0, 4);
    } else if (p.nYears) {
      yearsLabel = String(p.nYears);
    } else {
      yearsLabel = 'période du profil';
    }
    if (boxN) {
      boxN.textContent = 'Période du profil chargé : ' + yearsLabel + ' · ' + (prof.pt && prof.pt.name ? prof.pt.name : '');
    }
    // Table of monthly normals for the loaded period
    var thead = document.querySelector('#multi-tbl thead');
    var tbody = document.querySelector('#multi-tbl tbody');
    if (!thead) {
      // create simple display if no multi-tbl
      var host = document.querySelector('#p-multi .card');
    }
    // Fill multi monthly table if exists
    var mt = document.getElementById('multi-month-tbl');
    if (!mt) {
      var card = document.querySelector('#p-multi .card');
      // use multi-src parent
    }
    // Charts: single-horizon lines using same climato data
    if (typeof CH !== 'undefined') {
      if (CH.precip) CH.precip('c-multi-p', p);
      if (CH.temp) CH.temp('c-multi-t', p);
    }
    // Annual summary row
    var sumP = (p.precip || []).reduce(function (a, b) { return a + (b || 0); }, 0);
    var avgT = null;
    if (p.tmean && p.tmean.length) {
      var s = 0, n = 0;
      p.tmean.forEach(function (v) { if (v != null) { s += v; n++; } });
      avgT = n ? Math.round(s / n * 10) / 10 : null;
    }
    var annBox = document.getElementById('multi-ann-body');
    if (annBox) {
      annBox.innerHTML = '<tr><td>' + yearsLabel + '</td><td>' +
        (avgT != null ? avgT + ' °C' : '—') + '</td><td>' +
        (sumP ? Math.round(sumP) + ' mm' : '—') + '</td><td>' +
        (prof.extremes && prof.extremes.heatDays != null ? prof.extremes.heatDays : '—') + '</td><td>' +
        (prof.extremes && prof.extremes.dryDays != null ? prof.extremes.dryDays : '—') + '</td></tr>';
    }
    // Monthly normals table
    var mbody = document.getElementById('multi-month-body');
    if (mbody && p.tmean) {
      var months = (window.CLIM_CONFIG && CLIM_CONFIG.MONTHS) || ['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'];
      mbody.innerHTML = months.map(function (m, i) {
        return '<tr><td class="rl">' + m + '</td><td>' +
          (p.tmean[i] != null ? p.tmean[i] : '—') + '</td><td>' +
          (p.precip && p.precip[i] != null ? p.precip[i] : '—') + '</td></tr>';
      }).join('');
    }
    if (boxNarr) {
      boxNarr.innerHTML =
        '<p>Pour <strong>' + (prof.pt ? prof.pt.name : 'le territoire') + '</strong>, le profil porte sur <strong>' +
        yearsLabel + '</strong>' +
        (avgT != null ? ', avec une température moyenne d’environ <strong>' + avgT + ' °C</strong>' : '') +
        (sumP ? ' et un cumul pluviométrique de l’ordre de <strong>' + Math.round(sumP) + ' mm/an</strong>' : '') +
        '.</p>' +
        '<p>Les graphiques ci-dessus reprennent les normales mensuelles de cette période. ' +
        'Les comparaisons entre plusieurs horizons (10, 20, 30 ans…) n’apparaissent que lorsque ces séries complémentaires sont disponibles sur la plateforme.</p>';
    }
    setTimeout(function () { if (CH && CH.resizeAll) CH.resizeAll(); }, 40);
  };


  function openUnifiedProfile(section) {
    var profile = $('p-profile');
    if (!profile) return;
    document.querySelectorAll('.profile-jump button').forEach(function (button) {
      button.classList.toggle('on', button.getAttribute('data-section') === section);
    });
    var details = document.getElementById('profile-' + section);
    if (details) {
      details.open = true;
      setTimeout(function () { details.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 40);
    }
  }

  function buildUnifiedProfile() {
    var profile = $('p-profile');
    if (!profile || profile.getAttribute('data-built') === 'true') return;
    var sections = [
      ['syn', 'Synthèse territoriale'],
      ['clim', 'Climatogramme'],
      ['temp', 'Régime thermique'],
      ['prec', 'Régime pluviométrique'],
      ['tbl', 'Tableau mensuel'],
      ['ann', 'Séries & périodes']
    ];
    sections.forEach(function (item, index) {
      var source = $('p-' + item[0]);
      if (!source) return;
      var details = document.createElement('details');
      details.className = 'profile-accordion';
      details.id = 'profile-' + item[0];
      details.open = index === 0;
      var summary = document.createElement('summary');
      summary.textContent = item[1];
      var body = document.createElement('div');
      body.className = 'profile-accordion-body';
      body.appendChild(source);
      details.appendChild(summary);
      details.appendChild(body);
      profile.appendChild(details);
    });
    profile.setAttribute('data-built', 'true');
    profile.querySelectorAll('.profile-jump button').forEach(function (button) {
      button.addEventListener('click', function () {
        openUnifiedProfile(button.getAttribute('data-section'));
      });
    });
  }

  window.showP = function (id) {
    if (id === 'multi') id = 'ann';
    var unifiedIds = ['syn', 'clim', 'temp', 'prec', 'tbl', 'ann'];
    var requestedProfileSection = unifiedIds.indexOf(id) !== -1 ? id : null;
    if (requestedProfileSection) id = 'profile';
    if (id === 'profile') {
      buildUnifiedProfile();
      setTimeout(function () { openUnifiedProfile(requestedProfileSection || 'syn'); }, 0);
    }
    document.querySelectorAll('.panel').forEach(function (p) { p.classList.remove('on'); });
    document.querySelectorAll('.nav button').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-p') === id);
    });
    var panel = $('p-' + id);
    if (panel) {
      panel.classList.add('on');
    } else {
      console.warn('Panneau absent: p-' + id);
    }

    var meta = VIEW_META[id];
    if (meta) {
      setSourcePill(meta);
      if ($('view-purpose')) $('view-purpose').textContent = meta.purpose;
      if ($('subtitle')) $('subtitle').textContent = meta.title;
    }

    if (id === 'nasa' && !loaded.nasa) {
      setTimeout(function () { window.loadNasaPower(); }, 50);
    }
    if (id === 'proj' && !loaded.proj) {
      setTimeout(function () { window.loadClimateProj(); }, 50);
    }
    if (id === 'fc' && !loaded.fc) {
      setTimeout(function () { window.loadForecast(); }, 50);
    }
    if (id === 'profile' || id === 'ann') {
      setTimeout(function () {
        if (typeof window.loadMulti === 'function') window.loadMulti();
      }, 50);
    }

    if (id === 'map') {
      setTimeout(function () {
        if (window.CLIM_MAP && typeof window.CLIM_MAP.ensure === 'function') {
          window.CLIM_MAP.ensure();
        }
      }, 50);
      setTimeout(function () {
        if (window.CLIM_MAP && typeof window.CLIM_MAP.ensure === 'function') {
          window.CLIM_MAP.ensure();
        }
      }, 300);
    }

    // KPI rayonnement si pack local dispo (sans bloquer le profil)
    if (id === 'syn' || id === 'map') {
      setTimeout(function () { if (!loaded.nasa && window.loadNasaPower) window.loadNasaPower(true); }, 120);
    }

    setTimeout(function () {
      if (CH && CH.resizeAll) CH.resizeAll();
      try {
        window.dispatchEvent(new Event('resize'));
      } catch (e) {}
    }, 60);
  };

  document.addEventListener('DOMContentLoaded', function () {
    buildUnifiedProfile();
    if (location.protocol === 'file:') {
      var b = $('file-banner');
      if (b) b.style.display = 'block';
    }
    fillDepts();
    syncFilterUI();
    setTimeout(function () { window.loadAll(); }, 150);
    setTimeout(function () {
      window.showP('map');
      if (window.CLIM_MAP) window.CLIM_MAP.ensure();
    }, 250);
  });
})();
