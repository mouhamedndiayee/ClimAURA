/** Application ARD Kaolack — Dashboard climatique */
(function () {
  'use strict';

  var CFG = window.CLIM_CONFIG;
  var API = window.CLIM_API;
  var CH = window.CLIM_CHARTS;
  var state = { dept: '', com: '' };
  var loaded = { nasa: false, proj: false, fc: false };

  function $(id) { return document.getElementById(id); }

  function daysPerYear(value) {
    return value + (Number(value) === 1 ? ' jour/an' : ' jours/an');
  }

  function mergeCommentParagraphs() {
    document.querySelectorAll('.narr, .note').forEach(function (block) {
      var paragraphs = Array.prototype.slice.call(block.querySelectorAll('p'));
      if (!paragraphs.length) return;

      var content = document.createDocumentFragment();
      paragraphs.forEach(function (paragraph, index) {
        if (index) content.appendChild(document.createTextNode(' '));
        while (paragraph.firstChild) content.appendChild(paragraph.firstChild);
      });

      if (block.tagName === 'P') {
        block.innerHTML = '';
        block.appendChild(content);
      } else {
        var merged = document.createElement('p');
        merged.appendChild(content);
        block.innerHTML = '';
        block.appendChild(merged);
      }
    });
  }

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

  function buildInterpretation(pt, p, period, tAnn, pAnn, rAnn, tmaxM, pMax, pMaxI, annual, extremes) {
    var dry = [], wet = [];
    for (var mi = 0; mi < 12; mi++) {
      var pr = p.precip[mi] || 0;
      if (pr < 15) dry.push(CFG.MONTHS_LONG[mi]);
      else if (pr >= 80) wet.push(CFG.MONTHS_LONG[mi]);
    }

    var tValues = annual && annual.t ? annual.t.filter(function (value) { return value != null; }) : [];
    var pValues = annual && annual.p ? annual.p.filter(function (value) { return value != null; }) : [];
    var tMinY = Math.min.apply(null, p.tmin.filter(function (value) { return value != null; }));
    var amp = API.r1(tmaxM - tMinY);
    var y0 = parseInt(period.start_date.slice(0, 4), 10);
    var y1 = parseInt(period.end_date.slice(0, 4), 10);
    var nYears = y1 - y0 + 1;
    var parts = [];

    parts.push('<p>Pour <strong>' + pt.name + '</strong>, la synthèse couvre les <strong>' + nYears + ' années</strong> de ' + y0 + ' à ' + y1 + '. Sur cette fenêtre, la température moyenne annuelle atteint <strong>' + tAnn + ' °C</strong>, tandis que les précipitations s’établissent en moyenne à <strong>' + pAnn + ' mm/an</strong>; ces deux repères décrivent respectivement le niveau thermique et le régime pluviométrique du territoire.</p>');

    if (tValues.length > 2) {
      var tThird = Math.max(1, Math.floor(tValues.length / 3));
      var tStart = API.avg(tValues.slice(0, tThird));
      var tEnd = API.avg(tValues.slice(-tThird));
      var tDelta = tEnd - tStart;
      if (Math.abs(tDelta) >= 0.3) {
        parts.push('<p>Dans le temps, la comparaison des premiers et derniers tiers de la série fait apparaître une variation thermique d’environ <strong>' + (tDelta > 0 ? '+' : '') + API.r1(tDelta) + ' °C</strong>. Elle suggère ' + (tDelta > 0 ? 'un réchauffement' : 'une légère baisse') + ' sur l’horizon sélectionné; toutefois, cette comparaison descriptive ne constitue pas un test statistique et ne démontre pas à elle seule une tendance robuste.</p>');
      } else {
        parts.push('<p>Dans ce cas, la température apparaît globalement stable sur cette fenêtre, car l’écart entre les premiers et les derniers tiers reste inférieur à 0,3 °C; cela n’exclut cependant pas des fluctuations importantes d’une année à l’autre.</p>');
      }
    }

    if (pValues.length > 2) {
      var pThird = Math.max(1, Math.floor(pValues.length / 3));
      var pStart = API.avg(pValues.slice(0, pThird));
      var pEnd = API.avg(pValues.slice(-pThird));
      var pDelta = pEnd - pStart;
      if (Math.abs(pDelta) >= 30) {
        parts.push('<p>Pour sa part, la pluviométrie moyenne passe d’environ <strong>' + API.r0(pStart) + ' mm</strong> au début de la période à <strong>' + API.r0(pEnd) + ' mm</strong> à la fin. Cette différence va dans le sens de cumuls ' + (pDelta > 0 ? 'plus élevés' : 'plus faibles') + ' en fin de fenêtre; néanmoins, la variabilité interannuelle reste forte et interdit de résumer le régime des pluies à cette seule comparaison.</p>');
      } else {
        parts.push('<p>En revanche, la comparaison des cumuls pluviométriques ne met pas en évidence d’écart durable important entre le début et la fin de la fenêtre. Les pluies demeurent toutefois très variables d’une année à l’autre, comme le montrent les années les plus sèches et les plus humides.</p>');
      }
    }

    parts.push('<p>À l’échelle de l’année, le maximum mensuel survient en <strong>' + CFG.MONTHS_LONG[pMaxI] + '</strong> avec <strong>' + pMax + ' mm</strong>, alors que les mois les plus secs se concentrent en ' + (dry.length ? dry.join(', ') : 'une courte période') + '. Cette saisonnalité structure le calendrier agricole et les besoins en eau; elle implique aussi une vigilance accrue face au ruissellement pendant les pluies les plus intenses.</p>');

    if (extremes) {
      parts.push('<p>Ces moyennes d’extrêmes complètent le profil : elles indiquent environ <strong>' + daysPerYear(extremes.heatDays) + '</strong> de chaleur extrême, <strong>' + daysPerYear(extremes.dryDays) + '</strong> secs et <strong>' + daysPerYear(extremes.extremePrecipDays) + '</strong> de pluie forte. Par conséquent, l’adaptation doit traiter ensemble les risques liés à la chaleur, la disponibilité en eau et le drainage, plutôt que de s’appuyer sur la seule moyenne annuelle.</p>');
    }

    parts.push('<p>Sur le plan thermique, les moyennes mensuelles varient d’environ <strong>' + API.r1(tMinY) + ' °C</strong> à <strong>' + tmaxM + ' °C</strong>, soit une amplitude de <strong>' + amp + ' °C</strong>. Ainsi, la planification doit tenir compte à la fois de la chaleur persistante et du déficit hydrique saisonnier.</p>');
    parts.push('<p>En définitive, ces résultats décrivent des moyennes et des tendances sur la période choisie, non le déroulement d’une année particulière. Il faut donc les confronter aux observations locales et aux alertes à court terme avant d’en tirer une décision opérationnelle.</p>');

    return parts.join('');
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
    parts.push('<p>Dans le même temps, le cumul pluviométrique annuel moyen atteint <strong>' + pMean +
      ' mm</strong>. L’année la plus sèche enregistre environ ' + pMin + ' mm (' + ann.labels[iPMin] +
      '), tandis que l’année la plus arrosée en totalise ' + pMax + ' mm (' + ann.labels[iPMax] + '). Ces extrêmes montrent pourquoi la moyenne doit être lue avec la variabilité interannuelle.</p>');
    if (Math.abs(tTrend) >= 0.3) {
      parts.push('<p>Pour examiner l’évolution temporelle, la comparaison du premier et du dernier tiers de la série indique une variation de température d’environ <strong>' +
        (tTrend > 0 ? '+' : '') + API.r1(tTrend) + ' °C</strong> : ' +
        (tTrend > 0 ? 'une tendance au réchauffement' : 'une légère baisse') +
        ' sur la fenêtre analysée (lecture indicative, non un test statistique formel).</p>');
    } else {
      parts.push('<p>À l’inverse, la température moyenne annuelle apparaît relativement stable selon ce même indicateur, l’écart entre le début et la fin de série restant inférieur à 0,3 °C.</p>');
    }
    if (Math.abs(pTrend) >= 30) {
      parts.push('<p>En ce qui concerne les précipitations, l’écart entre le début et la fin de série atteint environ <strong>' +
        (pTrend > 0 ? '+' : '') + API.r0(pTrend) + ' mm</strong> : les cumuls annuels ' +
        (pTrend > 0 ? 'paraissent globalement plus élevés' : 'paraissent globalement plus faibles') +
        ' en fin de période, avec une forte variabilité interannuelle typique du Sahel.</p>');
    } else {
      parts.push('<p>En revanche, cette comparaison ne fait pas ressortir de tendance pluviométrique durable; les précipitations demeurent néanmoins très variables d’une année à l’autre.</p>');
    }
    parts.push('<p>Ainsi, pour la planification territoriale, il faut considérer ensemble la <em>normale</em> (moyenne) et les <em>extrêmes annuels</em> : une année sèche comme ' +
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
    return '<p>À <strong>' + pt.name + '</strong>, le climatogramme situe le maximum pluviométrique en <strong>' +
      CFG.MONTHS_LONG[pMaxI] + '</strong> (~' + pMax + ' mm) et un minimum en <strong>' +
      CFG.MONTHS_LONG[pMinI] + '</strong> (~' + pMin + ' mm). Le cumul annuel moyen est de ' + pAnn +
      ' mm, tandis que la température moyenne atteint ' + tAnn + ' °C.' +
      (wet.length ? ' Ainsi, les mois les plus arrosés sont ' + wet.join(', ') + '.' : '') +
      (dry.length ? ' À l’inverse, les mois secs (&lt; 15 mm) sont ' + dry.join(', ') + ', ce qui concentre les besoins en eau hors saison des pluies.' : '') +
      ' Ces normales aident donc à situer le calendrier cultural et l’entretien des ouvrages; elles décrivent un régime moyen et non le risque d’un épisode particulier.</p>';
  }

  function buildTempAnalysis(pt, p) {
    var tmaxM = Math.max.apply(null, p.tmax.filter(function (x) { return x != null; }));
    var tminM = Math.min.apply(null, p.tmin.filter(function (x) { return x != null; }));
    var iMax = p.tmax.indexOf(tmaxM);
    var iMin = p.tmin.indexOf(tminM);
    return '<p>Sur le plan thermique, les maxima moyens culminent vers <strong>' + tmaxM + ' °C</strong> en ' +
      CFG.MONTHS_LONG[iMax] + ', tandis que les minima moyens les plus bas approchent <strong>' +
      tminM + ' °C</strong> en ' + CFG.MONTHS_LONG[iMin] + '. L’écart entre ces deux extrêmes mensuels est donc d’environ ' + API.r1(tmaxM - tminM) + ' °C.' +
      ' Comme les températures restent élevées sur une grande partie de l’année, les périodes de maximum appellent une vigilance particulière pour la santé, le travail extérieur et le bétail.</p>';
  }

  function buildPrecAnalysis(pt, p) {
    var pAnn = API.r0(API.sum(p.precip));
    var rAnn = API.r0(API.sum(p.rainy));
    var pMax = Math.max.apply(null, p.precip.filter(function (x) { return x != null; }));
    var pMaxI = p.precip.indexOf(pMax);
    var rMax = Math.max.apply(null, p.rainy.filter(function (x) { return x != null; }));
    var rMaxI = p.rainy.indexOf(rMax);
    return '<p>Sur la période retenue, environ <strong>' + rAnn + ' jours/an</strong> enregistrent au moins 1 mm de pluie, pour un cumul moyen de <strong>' + pAnn + ' mm/an</strong>.' +
      ' Cette pluie est concentrée : le maximum survient en ' + CFG.MONTHS_LONG[pMaxI] + ' (~' + pMax + ' mm), tandis que le plus grand nombre de jours pluvieux est estimé en ' + CFG.MONTHS_LONG[rMaxI] + ' (~' + rMax + ' jours).' +
      ' Par conséquent, la saison humide soutient les cultures pluviales, mais la concentration des cumuls justifie aussi l’entretien du drainage et la surveillance des zones exposées.</p>';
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
        var nY = Math.max(1, y1 - y0 + 1);
        $('period-banner-years').textContent = nY + ' ans';
      } catch (e) {
        $('period-banner-years').textContent = '';
      }
    }

    var horizonT = annual && annual.t ? annual.t.filter(function (value) { return value != null; }) : [];
    var horizonP = annual && annual.p ? annual.p.filter(function (value) { return value != null; }) : [];
    var tAnn = horizonT.length ? API.r1(API.avg(horizonT)) : API.r1(API.avg(p.tmean));
    var pAnn = horizonP.length ? API.r0(API.avg(horizonP)) : API.r0(API.sum(p.precip));
    var rAnn = API.r0(API.sum(p.rainy));
    var tmaxM = Math.max.apply(null, p.tmax.filter(function (x) { return x != null; }));
    var pMax = Math.max.apply(null, p.precip.filter(function (x) { return x != null; }));
    var pMaxI = p.precip.indexOf(pMax);

    $('k-t').textContent = tAnn + ' °C';
    $('k-t').title = 'Moyenne des températures annuelles sur ' + (annual ? annual.labels.length : 0) + ' années';
    $('k-p').textContent = pAnn + ' mm/an';
    $('k-p').title = 'Moyenne des cumuls pluviométriques annuels sur ' + (annual ? annual.labels.length : 0) + ' années';
    $('k-tx').textContent = tmaxM + ' °C';
    $('k-rd').textContent = rAnn + ' j';

    $('narrative').innerHTML = buildInterpretation(pt, p, period, tAnn, pAnn, rAnn, tmaxM, pMax, pMaxI, annual, extremes);

    // Panel Adaptation / extrêmes (esprit ABC-Map)
    if (extremes) {
      if ($('k-heat')) $('k-heat').textContent = extremes.heatDays + ' j';
      if ($('k-dry')) $('k-dry').textContent = extremes.dryDays + ' j';
      if ($('k-xp')) $('k-xp').textContent = extremes.extremePrecipDays + ' j';
      if ($('k-frost')) $('k-frost').textContent = extremes.frostDays + ' j';
      if ($('adapt-narr')) {
        $('adapt-narr').innerHTML =
          '<p>Sur <strong>' + extremes.nYears + ' années</strong> de série, le territoire enregistre en moyenne ' +
          '<strong>' + daysPerYear(extremes.heatDays) + '</strong> avec T° max ≥ 40 °C, ' +
          '<strong>' + daysPerYear(extremes.dryDays) + '</strong> secs (&lt; 1 mm), et ' +
          '<strong>' + daysPerYear(extremes.extremePrecipDays) + '</strong> de pluie forte (≥ 20 mm). ' +
          'Ces résultats conduisent à distinguer trois enjeux complémentaires : limiter l’exposition à la chaleur, sécuriser l’eau pendant les séquences sèches et réduire le ruissellement lors des pluies intenses.</p>';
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
    if ($('month-narr')) $('month-narr').innerHTML =
      '<p><strong>Note de période :</strong> ces normales mensuelles proviennent de la climatologie mensuelle de la fiche territoriale. La fenêtre sélectionnée agit sur les moyennes annuelles, les séries annuelles et les indicateurs d’extrêmes ci-dessus.</p>' +
      buildMonthlyClimAnalysis(pt, p, period);

    mergeCommentParagraphs();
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

    var period = window._lastProfile && window._lastProfile.period;
    var startYear = period && period.start_date ? parseInt(period.start_date.slice(0, 4), 10) : null;
    var endYear = period && period.end_date ? parseInt(period.end_date.slice(0, 4), 10) : null;
    var inPeriod = function (item) {
      var year = parseInt(item.year, 10);
      return !startYear || !endYear || (year >= startYear && year <= endYear);
    };

    var carb = CLIM_ABC.carbonSummary(entity);
    carb.stockSeries = (carb.stockSeries || []).filter(inPeriod);
    carb.vscSeries = (carb.vscSeries || []).filter(inPeriod);
    carb.lastStock = carb.stockSeries.length ? carb.stockSeries[carb.stockSeries.length - 1].value : null;
    var lastVsc = carb.vscSeries.length ? carb.vscSeries[carb.vscSeries.length - 1] : null;
    carb.lastVscMax = lastVsc ? lastVsc.vsc_max : null;
    carb.lastVscMin = lastVsc ? lastVsc.vsc_min : null;

    var stockMean = 0;
    if (carb.stockSeries.length) {
      carb.stockSeries.forEach(function (item) { stockMean += item.value || 0; });
      stockMean = stockMean / carb.stockSeries.length;
    }
    var vscMaxMean = 0, vscMinMean = 0;
    if (carb.vscSeries.length) {
      carb.vscSeries.forEach(function (item) {
        vscMaxMean += item.vsc_max || 0;
        vscMinMean += item.vsc_min || 0;
      });
      vscMaxMean = vscMaxMean / carb.vscSeries.length;
      vscMinMean = vscMinMean / carb.vscSeries.length;
    }
    if ($('k-cstock')) {
      $('k-cstock').textContent = carb.stockSeries.length
        ? Math.round(stockMean).toLocaleString('fr-FR')
        : '—';
      $('k-cstock').title = 'Stock moyen sur la fenêtre sélectionnée';
    }
    if ($('k-vscmax')) {
      $('k-vscmax').textContent = carb.vscSeries.length ? API.r1(vscMaxMean) : '—';
      $('k-vscmax').title = 'Valeur sociale maximale moyenne sur la fenêtre sélectionnée';
    }
    if ($('k-vscmin')) {
      $('k-vscmin').textContent = carb.vscSeries.length ? API.r1(vscMinMean) : '—';
      $('k-vscmin').title = 'Valeur sociale minimale moyenne sur la fenêtre sélectionnée';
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
            deltaTxt = ' Entre ' + y0 + ' et ' + y1 + ', la série montre une hausse d’environ <strong>' +
              Math.round(d).toLocaleString('fr-FR') + ' t</strong>. Cette variation décrit l’évolution du stock; à elle seule, elle ne permet pas d’en identifier la cause.';
          } else if (d < 0) {
            deltaTxt = ' Entre ' + y0 + ' et ' + y1 + ', la série montre une baisse d’environ <strong>' +
              Math.round(Math.abs(d)).toLocaleString('fr-FR') + ' t</strong>. Cette diminution du stock ne quantifie pas directement les émissions et ne permet pas, sans données complémentaires, d’en attribuer la cause.';
          } else {
            deltaTxt = ' Ainsi, le stock demeure globalement stable entre les deux années observées.';
          }
        }
      }
      var actualStart = carb.stockSeries.length ? carb.stockSeries[0].year : null;
      var actualEnd = carb.stockSeries.length ? carb.stockSeries[carb.stockSeries.length - 1].year : null;
      var periodText = actualStart && actualEnd ? ' de ' + actualStart + ' à ' + actualEnd : '';
      var nCarbonYears = carb.stockSeries.length;
      $('carbon-narr').innerHTML =
        '<p>Sur <strong>' + (pt.name || 'ce territoire') + '</strong>, la période d’analyse sélectionnée couvre <strong>' + periodText.replace(' de ', '') + '</strong>. ' +
        'Le stock en fin de fenêtre est d’environ <strong>' + stockTxt + '</strong>, contre une moyenne de <strong>' + (nCarbonYears ? Math.round(stockMean).toLocaleString('fr-FR') : '—') + ' tonnes</strong> sur les ' + nCarbonYears + ' années disponibles.' +
        deltaTxt +
        ' Dans le même temps, la <strong>valeur sociale moyenne du carbone</strong> se situe entre <strong>' + (carb.vscSeries.length ? API.r1(vscMinMean) : vMin) + '</strong> et <strong>' + (carb.vscSeries.length ? API.r1(vscMaxMean) : vMax) + ' USD par tonne de CO₂</strong> (fourchette basse et haute). Cette valeur monétaire est un indicateur économique distinct du stock physique; elle dépend de ses hypothèses de calcul.' +
        ' Ainsi, ces deux séries peuvent éclairer l’analyse d’un projet de restauration, mais elles ne suffisent pas à démontrer son effet causal ni à établir seules sa rentabilité.';
      mergeCommentParagraphs();
    }
  }

  function renderAbcExtremesCharts(extremes) {
    if (!extremes) return;
    seriesLine('c-heat-series', extremes.heatSeries, 'Jours chaleur extrême', '#c44030');
    seriesLine('c-dry-series', extremes.drySeries, 'Jours secs', '#c07b28');
  }


  function applyAnalysisHorizon(entity, annual, extremes) {
    var labels = annual.labels.map(function (year) { return parseInt(year, 10); });
    labels = labels.filter(function (year) { return !isNaN(year); });
    if (!labels.length) {
      var summaryYears = entity.summary && entity.summary.years;
      var match = summaryYears && String(summaryYears).match(/(19|20)\d{2}/g);
      if (match && match.length) labels = [parseInt(match[0], 10), parseInt(match[match.length - 1], 10)];
    }

    var sourceStart = labels.length ? Math.min.apply(null, labels) : 1981;
    var sourceEnd = labels.length ? Math.max.apply(null, labels) : 2024;
    var requested = parseInt($('sel-period') ? $('sel-period').value : '30', 10) || 30;
    var startYear = sourceEnd - requested + 1;
    if (startYear < sourceStart) startYear = sourceStart;

    var keepYear = function (year) { var y = parseInt(year, 10); return y >= startYear && y <= sourceEnd; };
    var annualIndices = [];
    annual.labels.forEach(function (year, index) { if (keepYear(year)) annualIndices.push(index); });

    var slicedAnnual = {
      labels: annualIndices.map(function (index) { return annual.labels[index]; }),
      t: annualIndices.map(function (index) { return annual.t[index]; }),
      p: annualIndices.map(function (index) { return annual.p[index]; })
    };

    function sliceExtreme(series) {
      if (!series || !series.length) return [];
      return series.filter(function (item) { return keepYear(item.year); });
    }

    function meanExtreme(series) {
      if (!series || !series.length) return null;
      var sum = 0, count = 0;
      series.forEach(function (item) { if (item.value != null) { sum += item.value; count++; } });
      return count ? Math.round(sum / count) : null;
    }

    var ind = entity.indicators || {};
    var heatSeries = sliceExtreme(ind.jours_chaleur);
    var drySeries = sliceExtreme(ind.jours_secs);
    var xpSeries = sliceExtreme(ind.jours_pluie_forte);
    var slicedExtremes = {
      heatDays: meanExtreme(heatSeries),
      dryDays: meanExtreme(drySeries),
      extremePrecipDays: meanExtreme(xpSeries),
      frostDays: 0,
      nYears: slicedAnnual.labels.length,
      heatSeries: heatSeries,
      drySeries: drySeries,
      xpSeries: xpSeries,
      note: 'Moyennes sur la période d’analyse sélectionnée.'
    };

    return {
      annual: slicedAnnual,
      extremes: slicedExtremes,
      period: {
        start_date: startYear + '-01-01',
        end_date: sourceEnd + '-12-31'
      },
      nYears: slicedAnnual.labels.length,
      requested: requested,
      sourceStart: sourceStart,
      sourceEnd: sourceEnd
    };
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
      var horizon = applyAnalysisHorizon(entity, annual, extremes);
      var period = horizon.period;
      annual = horizon.annual;
      extremes = horizon.extremes;

      var horizonT = annual.t.filter(function (value) { return value != null; });
      var horizonP = annual.p.filter(function (value) { return value != null; });
      var targetT = horizonT.length ? API.avg(horizonT) : API.avg(normals.tmean);
      var targetP = horizonP.length ? API.avg(horizonP) : API.sum(normals.precip);
      var baseT = API.avg(normals.tmean);
      var baseP = API.sum(normals.precip);
      var tempShift = targetT - baseT;
      var rainScale = baseP > 0 ? targetP / baseP : 1;

      normals.tmean = normals.tmean.map(function (value) { return value == null ? null : API.r1(value + tempShift); });
      normals.tmin = normals.tmin.map(function (value) { return value == null ? null : API.r1(value + tempShift); });
      normals.tmax = normals.tmax.map(function (value) { return value == null ? null : API.r1(value + tempShift); });
      normals.precip = normals.precip.map(function (value) { return value == null ? null : API.r1(value * rainScale); });
      normals.rainy = normals.precip.map(function (value) { return value == null ? null : Math.max(0, Math.round(value / 9)); });
      normals.nYears = horizon.nYears + ' ans (' + horizon.period.start_date.slice(0, 4) + '–' + horizon.period.end_date.slice(0, 4) + ')';

      var yearsLabel = String(horizon.period.start_date).slice(0, 4) + '-' + String(horizon.period.end_date).slice(0, 4);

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

      // La synthèse principale est générée par buildInterpretation à partir de la période réellement chargée.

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
      $('nasa-period').textContent = 'Climatologie mensuelle fixe';
      if ($('k-rad')) $('k-rad').textContent = n.radAnn != null ? n.radAnn + ' kWh/m²/j' : '—';
      if ($('k-et')) $('k-et').textContent = n.etAnn != null ? n.etAnn + ' mm/an' : '—';
      var selectedPeriod = window._lastProfile && window._lastProfile.period;
      var periodText = selectedPeriod
        ? selectedPeriod.start_date.slice(0, 4) + '–' + selectedPeriod.end_date.slice(0, 4)
        : 'période active';
      $('nasa-note').innerHTML =
        'Point <strong>' + pt.name + '</strong>. Rayonnement solaire et évapotranspiration proviennent d’une climatologie mensuelle NASA POWER, indépendantes du choix de période <strong>' + periodText + '</strong>. Elles décrivent le régime moyen mensuel du territoire, pas une série historique modifiée par 10, 20, 30, 40 ou 50 ans.';
      mergeCommentParagraphs();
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
    var modelLabels = {
      MRI_AGCM3_2_S: 'Modèle atmosphérique fin',
      AWI_CM_1_1_MR: 'Modèle couplé océan-climat',
      CMCC_CM2_VHR4: 'Modèle haute résolution locale'
    };
    var modelLabel = modelLabels[model] || 'Modèle climatique';
    showLoad(true, 'Chargement de l’évolution 1950–2050…');
    setStatus('Chargement…', 'load');
    try {
      var temperatures = {};
      var precipitation = {};

      for (var start = 1950; start <= 2050; start += 30) {
        var end = Math.min(start + 29, 2050);
        var response = await API.fetchClimate(
          pt.lat,
          pt.lon,
          model,
          start + '-01-01',
          end + '-12-31'
        );
        var annual = API.annualFromDaily(API.extractDaily(response, model));
        annual.labels.forEach(function (year, index) {
          temperatures[year] = annual.t[index];
          precipitation[year] = annual.p[index];
        });
        await new Promise(function (resolve) { setTimeout(resolve, 150); });
      }

      var labels = Object.keys(temperatures).map(Number).sort(function (a, b) { return a - b; }).map(String);
      if (!labels.length) throw new Error('Série 1950–2099 vide');

      var temperatureValues = labels.map(function (year) { return temperatures[year]; });
      var precipitationValues = labels.map(function (year) { return precipitation[year]; });
      var abcId = CLIM_ABC.resolveId(pt);
      var entity = await CLIM_ABC.loadEntity(abcId);
      if (!entity) entity = await CLIM_ABC.loadEntity(CLIM_ABC.slugify(pt.shortName || pt.name));
      var observed = entity ? CLIM_ABC.toAnnual(entity) : { labels: [], t: [], p: [] };

      CH.globalProjection(
        'c-proj-t',
        'c-proj-p',
        labels,
        temperatureValues,
        precipitationValues,
        observed.labels,
        observed.t,
        observed.p,
        model,
        modelLabel
      );

      var firstYear = labels[0];
      var lastYear = labels[labels.length - 1];
      var firstT = temperatureValues[0];
      var lastT = temperatureValues[temperatureValues.length - 1];
      var firstP = precipitationValues[0];
      var lastP = precipitationValues[precipitationValues.length - 1];
      var deltaT = firstT != null && lastT != null ? API.r1(lastT - firstT) : null;
      var deltaP = firstP != null && lastP != null ? API.r0(lastP - firstP) : null;

      $('proj-note').innerHTML =
        '<p><strong>' + pt.name + '</strong> — le <strong>' + modelLabel + '</strong> (<strong>' + model + '</strong>) simule ici une évolution annuelle de ' + firstYear + ' à ' + lastYear + '. La température moyenne annuelle passe de <strong>' + (firstT != null ? firstT + ' °C' : '—') + '</strong> à <strong>' + (lastT != null ? lastT + ' °C' : '—') + '</strong>' +
        (deltaT != null ? ', soit une différence de <strong>' + (deltaT > 0 ? '+' : '') + deltaT + ' °C</strong>' : '') + '.</p>' +
        '<p>Pour les précipitations, le cumul annuel évolue de <strong>' + (firstP != null ? firstP + ' mm' : '—') + '</strong> en ' + firstYear + ' à <strong>' + (lastP != null ? lastP + ' mm' : '—') + '</strong> en ' + lastYear +
        (deltaP != null ? ', soit une différence de <strong>' + (deltaP > 0 ? '+' : '') + deltaP + ' mm/an</strong>' : '') + '. Il s’agit des valeurs aux bornes de la série, et non d’une moyenne sur toute la période.</p>' +
        '<p>La courbe bleue montre les observations ABC-Map; la grise, la simulation historique; la rouge, la projection future. Cette comparaison met en regard des sources distinctes : elle renseigne sur leur évolution, mais ne constitue pas à elle seule une validation du modèle. En outre, un seul modèle est affiché ici, sans scénarios SSP multiples ni intervalle d’incertitude multi-modèles.</p>' +
        '<p>Enfin, la source testée s’arrête à 2050 pour cette configuration; les valeurs ultérieures ne sont donc pas représentées.</p>';
      mergeCommentParagraphs();

      loaded.proj = true;
      setStatus('Évolution 1950–2050 à jour', 'live');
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
      mergeCommentParagraphs();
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
