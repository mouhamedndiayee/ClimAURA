/** Jeux offline Open-Meteo / NASA / Climate (même logique que ABC-Map) */
window.CLIM_OFFLINE = (function () {
  var cache = {};
  var BASE = {
    openmeteo: 'data/openmeteo/',
    nasa: 'data/nasa/',
    climate: 'data/climate/'
  };

  async function getJson(url) {
    if (cache[url]) return cache[url];
    try {
      var res = await fetch(url, { cache: 'force-cache' });
      if (!res.ok) return null;
      var data = await res.json();
      cache[url] = data;
      return data;
    } catch (e) {
      return null;
    }
  }

  function resolveId(pt) {
    if (pt && pt.abc_id) return pt.abc_id;
    if (window.CLIM_ABC && pt) return CLIM_ABC.resolveId(pt);
    return null;
  }

  /** Archive offline : id_30y.json etc. */
  async function loadArchive(pt, years) {
    var id = resolveId(pt);
    if (!id) return null;
    years = years || 30;
    var candidates = [
      BASE.openmeteo + id + '_' + years + 'y.json',
      BASE.openmeteo + id + '_40y.json',
      BASE.openmeteo + id + '_30y.json',
      BASE.openmeteo + id + '_20y.json',
      BASE.openmeteo + id + '_10y.json'
    ];
    for (var i = 0; i < candidates.length; i++) {
      var data = await getJson(candidates[i]);
      if (data) return data;
    }
    return null;
  }

  async function loadNasa(pt) {
    var id = resolveId(pt);
    if (!id) return null;
    return await getJson(BASE.nasa + id + '.json');
  }

  async function loadClimate(pt, model) {
    var id = resolveId(pt);
    if (!id) return null;
    model = model || 'MRI_AGCM3_2_S';
    return await getJson(BASE.climate + id + '_' + model + '.json');
  }

  return {
    loadArchive: loadArchive,
    loadNasa: loadNasa,
    loadClimate: loadClimate,
    resolveId: resolveId
  };
})();
