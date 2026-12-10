/** ABC-Map FAO — données offline normalisées */
window.CLIM_ABC = (function () {
  var cache = {};
  var catalogue = null;
  var BASE = (window.CLIM_CONFIG && window.CLIM_CONFIG.ABC_BASE) || 'data/abcmap/';

  function slugify(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
  }

  async function loadCatalogue() {
    if (catalogue) return catalogue;
    var res = await fetch(BASE + 'catalogue.json', { cache: 'force-cache' });
    if (!res.ok) throw new Error('Catalogue ABC-Map introuvable');
    catalogue = await res.json();
    return catalogue;
  }

  async function loadEntity(id) {
    if (!id) return null;
    if (cache[id]) return cache[id];
    var res = await fetch(BASE + id + '.json', { cache: 'force-cache' });
    if (!res.ok) {
      // essais d'alias
      var alt = id.replace(/^region_/, 'region_de_');
      if (alt !== id) {
        res = await fetch(BASE + alt + '.json', { cache: 'force-cache' });
      }
    }
    if (!res.ok) return null;
    var data = await res.json();
    cache[id] = data;
    return data;
  }

  function resolveId(pt) {
    if (pt.abc_id) return pt.abc_id;
    var CFG = window.CLIM_CONFIG;
    if (pt.level === 'Région' || pt.level === 'Region' || /r[eé]gion/i.test(pt.name)) {
      return (CFG.ABC_IDS && CFG.ABC_IDS.region) || 'region_de_kaolack';
    }
    if (pt.level === 'Département' || pt.level === 'Departement') {
      var map = CFG.ABC_IDS || {};
      if (map[pt.name]) return map[pt.name];
      if (/guinguin/i.test(pt.name)) return 'guingineo';
      if (/nioro/i.test(pt.name)) return 'nioro';
      if (/kaolack/i.test(pt.name)) return 'kaolack';
    }
    return slugify(pt.name);
  }

  /** Convertit un profil ABC en forme « normals » compatible graphiques existants */
  function toNormals(entity) {
    var ind = (entity && entity.indicators) || {};
    var clim = ind.climatogramme || {};
    var tmean = clim.tmean || null;
    var precip = clim.precip || null;
    // si pas de climatogramme, approx nulls
    if (!tmean) tmean = [null,null,null,null,null,null,null,null,null,null,null,null];
    if (!precip) precip = [null,null,null,null,null,null,null,null,null,null,null,null];
    return {
      tmean: tmean,
      tmin: tmean.map(function (v) { return v == null ? null : Math.round((v - 3.5) * 10) / 10; }),
      tmax: tmean.map(function (v) { return v == null ? null : Math.round((v + 5.5) * 10) / 10; }),
      precip: precip,
      rainy: precip.map(function (v) {
        if (v == null) return null;
        // proxy jours pluvieux : ~1 j pour 8–10 mm (indicatif uniquement)
        return Math.max(0, Math.round(v / 9));
      }),
      nYears: (entity.summary && entity.summary.years) ? entity.summary.years : '1981-2024',
      source: 'ABC-Map FAO'
    };
  }

  function toAnnual(entity) {
    var ind = (entity && entity.indicators) || {};
    var tSeries = ind.temp_annuelle || [];
    var pSeries = ind.precip_annuelle || [];
    var years = {};
    tSeries.forEach(function (x) { years[x.year] = years[x.year] || {}; years[x.year].t = x.value; });
    pSeries.forEach(function (x) { years[x.year] = years[x.year] || {}; years[x.year].p = x.value; });
    var labels = Object.keys(years).map(Number).sort(function (a, b) { return a - b; });
    return {
      labels: labels.map(String),
      t: labels.map(function (y) { return years[y].t != null ? Math.round(years[y].t * 10) / 10 : null; }),
      p: labels.map(function (y) { return years[y].p != null ? Math.round(years[y].p) : null; })
    };
  }

  function toExtremes(entity) {
    var ind = (entity && entity.indicators) || {};
    function mean(series) {
      if (!series || !series.length) return null;
      var s = 0, n = 0;
      series.forEach(function (x) { if (x.value != null) { s += x.value; n++; } });
      return n ? Math.round(s / n) : null;
    }
    return {
      heatDays: mean(ind.jours_chaleur),
      dryDays: mean(ind.jours_secs),
      extremePrecipDays: mean(ind.jours_pluie_forte),
      frostDays: 0,
      nYears: (ind.jours_chaleur && ind.jours_chaleur.length) || 0,
      heatSeries: ind.jours_chaleur || [],
      drySeries: ind.jours_secs || [],
      xpSeries: ind.jours_pluie_forte || [],
      note: 'Moyennes sur la période de la série territoriale.'
    };
  }

  function carbonSummary(entity) {
    var ind = (entity && entity.indicators) || {};
    var stock = ind.carbone_stock || [];
    var vsc = ind.carbone_vsc || [];
    var lastStock = stock.length ? stock[stock.length - 1].value : null;
    var lastVsc = vsc.length ? vsc[vsc.length - 1] : null;
    return {
      stockSeries: stock,
      vscSeries: vsc,
      lastStock: lastStock,
      lastVscMax: lastVsc ? lastVsc.vsc_max : null,
      lastVscMin: lastVsc ? lastVsc.vsc_min : null
    };
  }

  return {
    loadCatalogue: loadCatalogue,
    loadEntity: loadEntity,
    resolveId: resolveId,
    toNormals: toNormals,
    toAnnual: toAnnual,
    toExtremes: toExtremes,
    carbonSummary: carbonSummary,
    slugify: slugify
  };
})();
