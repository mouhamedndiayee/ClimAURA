/** Carte climatique Leaflet — fond OSM France + choroplèthe locale */
window.CLIM_MAP = (function () {
  var map = null;
  var layer = null;
  var geojson = null;
  var currentField = 'precip_mean';

  var FIELDS = {
    precip_mean: { label: 'Pluie moyenne (mm/an)', colors: ['#f7fbff', '#c6dbef', '#6baed6', '#2171b5', '#08306b'] },
    tmean: { label: 'T° moyenne (°C)', colors: ['#fff5f0', '#fcbba1', '#fb6a4a', '#cb181d', '#67000d'] },
    heat_days: { label: 'Jours de chaleur extrême / an', colors: ['#fff5eb', '#fdd0a2', '#fd8d3c', '#d94801', '#7f2704'] },
    dry_days: { label: 'Jours secs / an', colors: ['#f7fcf5', '#c7e9c0', '#74c476', '#238b45', '#00441b'] }
  };

  function quantiles(values, n) {
    var v = values.filter(function (x) { return x != null && !isNaN(x); }).sort(function (a, b) { return a - b; });
    if (!v.length) return [0, 1];
    var breaks = [];
    for (var i = 0; i <= n; i++) {
      var idx = Math.min(v.length - 1, Math.floor(i * (v.length - 1) / n));
      breaks.push(v[idx]);
    }
    return breaks;
  }

  function colorFor(val, breaks, colors) {
    if (val == null || isNaN(val)) return '#c5d0c8';
    var i = 0;
    for (i = 0; i < breaks.length - 1; i++) {
      if (val <= breaks[i + 1]) break;
    }
    return colors[Math.min(i, colors.length - 1)];
  }

  function updateLegend(breaks, meta) {
    var el = document.getElementById('map-legend');
    if (!el) return;
    var html = '<div class="map-leg-title">' + meta.label + '</div>';
    for (var i = 0; i < meta.colors.length; i++) {
      var a = breaks[i] != null ? Math.round(breaks[i] * 10) / 10 : '—';
      var b = breaks[i + 1] != null ? Math.round(breaks[i + 1] * 10) / 10 : '—';
      html += '<div class="map-leg-row"><span class="sw" style="background:' + meta.colors[i] + '"></span>' +
        a + ' – ' + b + '</div>';
    }
    el.innerHTML = html;
  }

  function styleFeature(feature, breaks, colors) {
    var val = feature.properties ? feature.properties[currentField] : null;
    return {
      fillColor: colorFor(val, breaks, colors),
      weight: 1.2,
      opacity: 1,
      color: '#1a2d22',
      fillOpacity: 0.78
    };
  }

  function onEachFeature(feature, lyr) {
    var p = feature.properties || {};
    lyr.on({
      mouseover: function (e) {
        e.target.setStyle({ weight: 2.5, color: '#267a47', fillOpacity: 0.9 });
        e.target.bringToFront();
      },
      mouseout: function (e) {
        if (layer) layer.resetStyle(e.target);
      },
      click: function () {
        onSelect(p);
      }
    });
    if (p.NOM_COM) {
      lyr.bindTooltip(p.NOM_COM, { sticky: true, direction: 'center', className: 'clim-tip' });
    }
  }

  function onSelect(p) {
    var box = document.getElementById('map-popup-body');
    if (box) {
      box.innerHTML =
        '<strong>' + (p.clim_name || p.NOM_COM || 'Commune') + '</strong>' +
        (p.DEPT ? '<br>Département : ' + p.DEPT : '') +
        '<br>T° moyenne : ' + (p.tmean != null ? p.tmean + ' °C' : '—') +
        '<br>Pluie moyenne : ' + (p.precip_mean != null ? p.precip_mean + ' mm/an' : '—') +
        '<br>Jours chaleur extr. : ' + (p.heat_days != null ? p.heat_days : '—') +
        '<br>Jours secs : ' + (p.dry_days != null ? p.dry_days : '—') +
        (p.years ? '<br>Période : ' + p.years : '');
    }
    try {
      var CFG = window.CLIM_CONFIG;
      if (!CFG || !p.DEPT) return;
      var deptName = String(p.DEPT);
      var match = null;
      Object.keys(CFG.TREE.departments).forEach(function (k) {
        var dn = (CFG.TREE.departments[k].name || k).toUpperCase();
        if (dn === deptName.toUpperCase() || k.toUpperCase() === deptName.toUpperCase()) match = k;
      });
      if (!match) return;
      if (document.getElementById('sel-level')) {
        document.getElementById('sel-level').value = 'com';
        if (window.onLevel) window.onLevel();
      }
      if (document.getElementById('sel-dept')) {
        document.getElementById('sel-dept').value = match;
        if (window.onDept) window.onDept();
      }
      var comSel = document.getElementById('sel-com');
      if (comSel) {
        var target = (p.clim_name || p.NOM_COM || '').toLowerCase();
        for (var i = 0; i < comSel.options.length; i++) {
          var opt = (comSel.options[i].value || comSel.options[i].text || '').toLowerCase();
          if (opt === target) { comSel.value = comSel.options[i].value; break; }
        }
        if (window.onCom) window.onCom();
      }
    } catch (e) {}
  }

  function applyField(field) {
    currentField = field || currentField;
    if (!geojson) return;
    var meta = FIELDS[currentField];
    var vals = geojson.features.map(function (f) { return f.properties[currentField]; });
    var breaks = quantiles(vals, 4);
    updateLegend(breaks, meta);
    if (layer) {
      layer.setStyle(function (feature) {
        return styleFeature(feature, breaks, meta.colors);
      });
    }
  }

  function showErr(msg) {
    var host = document.getElementById('clim-map');
    if (host) host.innerHTML = '<div style="padding:20px;color:#8b1a1a;font-size:13px;line-height:1.5">' + msg + '</div>';
  }

  function initMap() {
    if (typeof L === 'undefined') {
      showErr('Bibliothèque cartographique absente (lib/leaflet).');
      return;
    }
    var host = document.getElementById('clim-map');
    if (!host) return;
    host.innerHTML = '';
    host.style.height = '480px';
    host.style.minHeight = '480px';

    map = L.map(host, {
      zoomControl: true,
      attributionControl: true
    }).setView([14.0, -16.07], 8);

    L.tileLayer('https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '© OpenStreetMap France'
    }).addTo(map);

    var meta = FIELDS[currentField];
    var vals = geojson.features.map(function (f) { return f.properties[currentField]; });
    var breaks = quantiles(vals, 4);

    layer = L.geoJSON(geojson, {
      style: function (feature) { return styleFeature(feature, breaks, meta.colors); },
      onEachFeature: onEachFeature
    }).addTo(map);

    try {
      map.fitBounds(layer.getBounds(), { padding: [24, 24], maxZoom: 10 });
    } catch (e) {}
    updateLegend(breaks, meta);
    setTimeout(function () { map.invalidateSize(); }, 100);
    setTimeout(function () { map.invalidateSize(); }, 400);
  }

  function ensure() {
    var sel = document.getElementById('map-indicator');
    if (sel && sel.value) currentField = sel.value;

    if (map && geojson) {
      setTimeout(function () {
        map.invalidateSize();
        applyField(currentField);
      }, 80);
      return;
    }

    var host = document.getElementById('clim-map');
    if (host && !geojson) {
      host.innerHTML = '<div style="padding:20px;font-size:13px;color:#5a7264">Chargement de la carte…</div>';
    }

    fetch('data/geo/communes_climat.geojson')
      .then(function (r) {
        if (!r.ok) throw new Error('Fichier communes introuvable (' + r.status + '). Vérifiez data/geo/communes_climat.geojson');
        return r.json();
      })
      .then(function (gj) {
        geojson = gj;
        initMap();
      })
      .catch(function (e) {
        console.error(e);
        showErr('Impossible de charger la carte : ' + (e.message || e));
      });
  }

  function setField(field) {
    if (!FIELDS[field]) return;
    currentField = field;
    applyField(field);
  }

  document.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () { try { ensure(); } catch (e) {} }, 200);
    setTimeout(function () { try { ensure(); } catch (e) {} }, 800);
  });

  return { ensure: ensure, setField: setField, FIELDS: FIELDS };
})();
