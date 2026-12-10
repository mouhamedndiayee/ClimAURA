/** Appels API Open-Meteo + NASA POWER */
window.CLIM_API = (function () {
  function avg(a) {
    var v = a.filter(function (x) { return x != null && !isNaN(x); });
    return v.length ? v.reduce(function (x, y) { return x + y; }, 0) / v.length : null;
  }
  function sum(a) {
    return a.filter(function (x) { return x != null && !isNaN(x); })
      .reduce(function (x, y) { return x + y; }, 0);
  }
  function r1(x) { return x == null ? null : Math.round(x * 10) / 10; }
  function r0(x) { return x == null ? null : Math.round(x); }


  /** Indicateurs type ABC-Map / adaptation (moyennes annuelles sur la période) */
  function climateExtremes(daily) {
    var times = daily.time || [];
    var tmax = daily.temperature_2m_max || [];
    var tmin = daily.temperature_2m_min || [];
    var prec = daily.precipitation_sum || [];
    var byYear = {};
    for (var i = 0; i < times.length; i++) {
      var y = times[i].slice(0, 4);
      if (!byYear[y]) byYear[y] = { heat: 0, frost: 0, dry: 0, extremeP: 0 };
      if (tmax[i] != null && tmax[i] >= 40) byYear[y].heat++;
      if (tmin[i] != null && tmin[i] <= 5) byYear[y].frost++;
      if (prec[i] != null && prec[i] < 1) byYear[y].dry++;
      if (prec[i] != null && prec[i] >= 20) byYear[y].extremeP++;
    }
    var years = Object.keys(byYear);
    var n = years.length || 1;
    var heat = 0, frost = 0, dry = 0, extremeP = 0;
    years.forEach(function (y) {
      heat += byYear[y].heat;
      frost += byYear[y].frost;
      dry += byYear[y].dry;
      extremeP += byYear[y].extremeP;
    });
    return {
      heatDays: r0(heat / n),
      frostDays: r0(frost / n),
      dryDays: r0(dry / n),
      extremePrecipDays: r0(extremeP / n),
      nYears: n,
      note: 'Seuils indicatifs alignés sur des usages agro-climatiques (chaleur ≥ 40 °C, gel ≤ 5 °C, sec < 1 mm, pluie extrême ≥ 20 mm/j). ABC-Map FAO utilise ERA5-Land avec des définitions documentées dans son guide technique.'
    };
  }

  function monthlyNormals(daily) {
    var byM = [];
    for (var i = 0; i < 12; i++) {
      byM.push({ tmean: [], tmin: [], tmax: [], prec: [], rainDays: 0, years: {} });
    }
    var times = daily.time || [];
    for (var i = 0; i < times.length; i++) {
      var d = new Date(times[i] + 'T00:00:00Z');
      var m = d.getUTCMonth();
      var y = d.getUTCFullYear();
      byM[m].years[y] = true;
      if (daily.temperature_2m_mean != null) {
        byM[m].tmean.push(daily.temperature_2m_mean[i]);
      } else if (daily.temperature_2m_max != null && daily.temperature_2m_min != null) {
        byM[m].tmean.push((daily.temperature_2m_max[i] + daily.temperature_2m_min[i]) / 2);
      }
      if (daily.temperature_2m_min != null) byM[m].tmin.push(daily.temperature_2m_min[i]);
      if (daily.temperature_2m_max != null) byM[m].tmax.push(daily.temperature_2m_max[i]);
      if (daily.precipitation_sum != null) {
        var p = daily.precipitation_sum[i];
        byM[m].prec.push(p);
        if (p >= 1) byM[m].rainDays++;
      }
    }
    return {
      tmean: byM.map(function (x) { return r1(avg(x.tmean)); }),
      tmin: byM.map(function (x) { return r1(avg(x.tmin)); }),
      tmax: byM.map(function (x) { return r1(avg(x.tmax)); }),
      precip: byM.map(function (x) {
        var ny = Object.keys(x.years).length || 1;
        return r0(sum(x.prec) / ny);
      }),
      rainy: byM.map(function (x) {
        var ny = Object.keys(x.years).length || 1;
        return r0(x.rainDays / ny);
      }),
      nYears: Math.max.apply(null, byM.map(function (x) { return Object.keys(x.years).length || 1; }))
    };
  }

  var _archiveCache = {};

  function cacheKey(lat, lon, years) {
    return Number(lat).toFixed(3) + ',' + Number(lon).toFixed(3) + ':' + years;
  }

  function friendlyHttpError(status, body) {
    var b = (body || '').toLowerCase();
    if (status === 429 || b.indexOf('limit') >= 0 || b.indexOf('quota') >= 0) {
      return 'Les données climatiques sont temporairement limitées. '
        + 'Le service se rétablit en général le lendemain. '
        + 'Si des fiches ont déjà été consultées aujourd’hui, réessayez plus tard ou contactez l’équipe ARD.';
    }
    if (status === 502 || status === 503 || status >= 500) {
      return 'Le service de données est momentanément indisponible. Réessayez dans quelques minutes.';
    }
    if (status === 400) return 'Requête incorrecte. Vérifiez le territoire sélectionné.';
    if (status === 0 || status === 404) {
      return 'Impossible de joindre le serveur de la plateforme. Vérifiez votre connexion ou contactez l’administrateur.';
    }
    return 'Chargement impossible pour le moment. Réessayez plus tard.';
  }

  async function fetchArchive(lat, lon, years, ptHint) {
    // 1) offline pack si disponible
    if (window.CLIM_OFFLINE && ptHint) {
      try {
        var off = await CLIM_OFFLINE.loadArchive(ptHint, years);
        if (off && off.normals) {
          return {
            offline: true,
            start_date: off.period && off.period.start,
            end_date: off.period && off.period.end,
            normals: off.normals,
            annual: off.annual,
            extremes: off.extremes,
            json: { daily: null },
            source: off.source || 'Open-Meteo offline'
          };
        }
      } catch (e) {}
    }
    var key = cacheKey(lat, lon, years);
    if (_archiveCache[key]) return _archiveCache[key];
    try {
      var raw = sessionStorage.getItem('climArch:' + key);
      if (raw) {
        var parsed = JSON.parse(raw);
        _archiveCache[key] = parsed;
        return parsed;
      }
    } catch (e) {}

    var end = new Date();
    end.setUTCDate(end.getUTCDate() - 10);
    var start = new Date(Date.UTC(end.getUTCFullYear() - years, end.getUTCMonth(), end.getUTCDate()));
    var start_date = start.toISOString().slice(0, 10);
    var end_date = end.toISOString().slice(0, 10);

    async function once(dailyVars) {
      var params = new URLSearchParams({
        latitude: String(lat),
        longitude: String(lon),
        start_date: start_date,
        end_date: end_date,
        daily: dailyVars,
        timezone: 'auto'
      });
      var url = '/api/archive?' + params.toString();
      var lastErr = null;
      for (var attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) await sleep(2000 * attempt);
        var res = await fetch(url, { method: 'GET', mode: 'cors', cache: 'default' });
        if (res.status === 429) {
          var body429 = '';
          try { body429 = await res.text(); } catch (e) {}
          lastErr = new Error(friendlyHttpError(429, body429));
          continue;
        }
        if (!res.ok) {
          var body = '';
          try { body = await res.text(); } catch (e) {}
          try {
            var j = JSON.parse(body);
            if (j && j.message) {
            var m = String(j.message);
            if (/quota|429|limit|satur/i.test(m)) {
              throw new Error(friendlyHttpError(429, m));
            }
            throw new Error(m);
          }
          } catch (e2) {
            if (e2.message && e2.message.indexOf('Quota') >= 0) throw e2;
          }
          throw new Error(friendlyHttpError(res.status, body));
        }
        return res.json();
      }
      throw lastErr || new Error(friendlyHttpError(429, ''));
    }

    if (typeof sleep !== 'function') {
      // sleep may be defined later — define local
    }
    var json;
    try {
      json = await once('temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum');
    } catch (e1) {
      if (e1.message && e1.message.indexOf('Quota') >= 0) throw e1;
      json = await once('temperature_2m_max,temperature_2m_min,precipitation_sum');
    }
    if (!json || !json.daily || !json.daily.time || !json.daily.time.length) {
      throw new Error('Aucune donnée climatique reçue pour ce point.');
    }
    var out = { json: json, start_date: start_date, end_date: end_date };
    _archiveCache[key] = out;
    try { sessionStorage.setItem('climArch:' + key, JSON.stringify(out)); } catch (e) {}
    return out;
  }

  async function fetchForecast(lat, lon) {
    var params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum',
      forecast_days: '14',
      timezone: 'Africa/Dakar'
    });
    var res = await fetch('/api/forecast?' + params.toString(), {
      method: 'GET', cache: 'default'
    });
    if (!res.ok) throw new Error('Service de prévisions indisponible (code ' + res.status + ').');
    return res.json();
  }

  function sleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  async function fetchClimate(lat, lon, model, start, end) {
    var params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      start_date: start,
      end_date: end,
      models: model,
      daily: 'temperature_2m_mean,precipitation_sum'
    });
    var url = '/api/climate?' + params.toString();
    var lastErr = null;
    // Jusqu'à 4 tentatives en cas de 429 (rate limit)
    for (var attempt = 0; attempt < 4; attempt++) {
      if (attempt > 0) await sleep(1500 * attempt);
      var res = await fetch(url, { method: 'GET', mode: 'cors', cache: 'no-store' });
      if (res.status === 429) {
        lastErr = new Error('Quota de projections atteint. Patientez une minute ou réessayez demain.');
        continue;
      }
      if (!res.ok) throw new Error('Service de projections indisponible (code ' + res.status + ').');
      return res.json();
    }
    throw lastErr || new Error('Climate API indisponible');
  }

  async function fetchNasaPower(lat, lon, ptHint) {
    if (window.CLIM_OFFLINE && ptHint) {
      try {
        var off = await CLIM_OFFLINE.loadNasa(ptHint);
        if (off && off.raw) return off.raw;
      } catch (e) {}
    }
    var params = new URLSearchParams({
      parameters: 'ALLSKY_SFC_SW_DWN,EVPTRNS,T2M,PRECTOTCORR',
      community: 'AG',
      longitude: String(lon),
      latitude: String(lat),
      format: 'JSON'
    });
    var res = await fetch('/api/nasa?' + params.toString(), {
      method: 'GET', cache: 'default'
    });
    if (!res.ok) throw new Error('Service de rayonnement indisponible (code ' + res.status + ').');
    return res.json();
  }

  function parseNasaClimatology(json) {
    var props = (json && json.properties && json.properties.parameter) || {};
    var months = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
    var days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    function series(key) {
      var obj = props[key];
      if (!obj) return months.map(function () { return null; });
      return months.map(function (m) {
        var v = obj[m];
        return (v == null || v === -999 || v < -900) ? null : r1(v);
      });
    }
    var rad = series('ALLSKY_SFC_SW_DWN');
    var et = series('EVPTRNS');
    var etAnn = r0(sum(et.map(function (v, i) { return v == null ? 0 : v * days[i]; })));
    var radAnn = r1(avg(rad));
    return { rad: rad, et: et, radAnn: radAnn, etAnn: etAnn };
  }

  function annualFromDaily(daily) {
    if (!daily || !daily.time || !daily.time.length) return { labels: [], t: [], p: [] };
    var byY = {};
    for (var i = 0; i < daily.time.length; i++) {
      var y = String(daily.time[i]).slice(0, 4);
      if (!byY[y]) byY[y] = { t: [], p: [] };
      if (daily.temperature_2m_mean != null && !isNaN(daily.temperature_2m_mean[i])) {
        byY[y].t.push(daily.temperature_2m_mean[i]);
      }
      if (daily.precipitation_sum != null && !isNaN(daily.precipitation_sum[i])) {
        byY[y].p.push(daily.precipitation_sum[i]);
      }
    }
    var labels = Object.keys(byY).sort();
    return {
      labels: labels,
      t: labels.map(function (y) { return r1(avg(byY[y].t)); }),
      p: labels.map(function (y) { return r0(sum(byY[y].p)); })
    };
  }

  function extractDaily(json, model) {
    if (!json) return null;
    if (json.daily && json.daily.time) return json.daily;
    if (model && json[model] && json[model].daily) return json[model].daily;
    var keys = Object.keys(json);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (json[k] && json[k].daily && json[k].daily.time) return json[k].daily;
    }
    return null;
  }

  return {
    avg: avg, sum: sum, r1: r1, r0: r0,
    monthlyNormals: monthlyNormals,
    climateExtremes: climateExtremes,
    fetchArchive: fetchArchive,
    fetchForecast: fetchForecast,
    fetchClimate: fetchClimate,
    fetchNasaPower: fetchNasaPower,
    parseNasaClimatology: parseNasaClimatology,
    annualFromDaily: annualFromDaily,
    extractDaily: extractDaily
  };
})();
