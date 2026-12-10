/** Carte climatique Leaflet — fond OSM France + choroplèthe locale */
window.CLIM_MAP = (function () {
  var map = null;
  var layer = null;
  var geojson = null;
  var currentField = 'precip_mean';
  var currentDepartment = 'all';
  var currentCommune = 'all';
  var currentMode = 'choropleth';
  var isolineLayer = null;

  var FIELDS = {
    precip_mean: { label: 'Pluie moyenne', unit: 'mm/an', colors: ['#f7fbff', '#c6dbef', '#6baed6', '#2171b5', '#08306b'] },
    tmean: { label: 'Température moyenne', unit: '°C', colors: ['#fff5f0', '#fcbba1', '#fb6a4a', '#cb181d', '#67000d'] },
    heat_days: { label: 'Jours de chaleur extrême', unit: 'jours/an', colors: ['#fff5eb', '#fdd0a2', '#fd8d3c', '#d94801', '#7f2704'] },
    dry_days: { label: 'Jours secs', unit: 'jours/an', colors: ['#f7fcf5', '#c7e9c0', '#74c476', '#238b45', '#00441b'] }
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
    var html = '<div class="map-leg-title">' + meta.label + ' (' + meta.unit + ')</div>';
    if (breaks.length && breaks.every(function (v) { return v === breaks[0]; })) {
      var exact = breaks[0] != null ? Math.round(breaks[0] * 10) / 10 : '—';
      html += '<div class="map-leg-row"><span class="sw" style="background:' + meta.colors[4] + '"></span>' + exact + '</div>';
      el.innerHTML = html;
      return;
    }
    for (var i = 0; i < meta.colors.length; i++) {
      var a = breaks[i] != null ? Math.round(breaks[i] * 10) / 10 : '—';
      var b = breaks[i + 1] != null ? Math.round(breaks[i + 1] * 10) / 10 : '—';
      html += '<div class="map-leg-row"><span class="sw" style="background:' + meta.colors[i] + '"></span>' +
        a + ' – ' + b + '</div>';
    }
    el.innerHTML = html;
  }

  function styleFeature(feature, breaks, colors) {
    var p = feature.properties || {};
    var val = p[currentField];
    return {
      fillColor: colorFor(val, breaks, colors),
      weight: currentMode === 'isopleth' ? 1.6 : 1.2,
      opacity: 1,
      color: currentMode === 'isopleth' ? '#ffffff' : '#1a2d22',
      fillOpacity: currentMode === 'isopleth' ? 0.72 : 0.78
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
        '<br>T° moyenne : ' + (p.tmean != null ? p.tmean : '—') +
        '<br>Pluie moyenne : ' + (p.precip_mean != null ? p.precip_mean : '—') +
        '<br>Jours de chaleur extrême : ' + (p.heat_days != null ? p.heat_days : '—') +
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

  function clearIsolines() {
    if (isolineLayer) {
      isolineLayer.remove();
      isolineLayer = null;
    }
  }

  function idwValue(lat, lon, stations) {
    var numerator = 0;
    var denominator = 0;
    stations.forEach(function (station) {
      var dlat = lat - station.lat;
      var dlon = lon - station.lon;
      var d2 = dlat * dlat + dlon * dlon;
      if (d2 < 1e-12) return;
      var weight = 1 / (d2 * d2);
      numerator += weight * station.value;
      denominator += weight;
    });
    return denominator ? numerator / denominator : null;
  }

  function getFilteredFeatures() {
    if (!geojson) return [];
    var features = geojson.features.filter(function (feature) {
      var p = feature.properties || {};
      var dept = String(p.DEPT || '').toUpperCase();
      var commune = String(p.clim_name || p.NOM_COM || '').toUpperCase();
      if (currentDepartment !== 'all' && dept !== currentDepartment) return false;
      if (currentCommune !== 'all' && commune !== currentCommune) return false;
      return true;
    });
    return features;
  }

  function getStations(field) {
    return getFilteredFeatures().map(function (feature) {
      var tmp = L.geoJSON(feature);
      var center = tmp.getBounds().getCenter();
      return {
        lat: center.lat,
        lon: center.lng,
        value: feature.properties ? feature.properties[field] : null
      };
    }).filter(function (station) { return station.value != null && !isNaN(station.value); });
  }

  function marchingSegments(grid, cols, rows, threshold, west, east, south, north) {
    var segments = [];
    var edgePoint = function (edge, x0, y0, x1, y1, v0, v1) {
      var t = (threshold - v0) / (v1 - v0);
      t = Math.max(0, Math.min(1, isNaN(t) ? 0.5 : t));
      return [west + (x0 + t * (x1 - x0)) * (east - west) / cols,
              south + (y0 + t * (y1 - y0)) * (north - south) / rows];
    };

    for (var y = 0; y < rows - 1; y++) {
      for (var x = 0; x < cols - 1; x++) {
        var tl = grid[y][x], tr = grid[y][x + 1];
        var br = grid[y + 1][x + 1], bl = grid[y + 1][x];
        var crossings = [];
        if ((tl >= threshold) !== (tr >= threshold)) crossings.push(edgePoint('top', x, y, x + 1, y, tl, tr));
        if ((tr >= threshold) !== (br >= threshold)) crossings.push(edgePoint('right', x + 1, y, x + 1, y + 1, tr, br));
        if ((br >= threshold) !== (bl >= threshold)) crossings.push(edgePoint('bottom', x + 1, y + 1, x, y + 1, br, bl));
        if ((bl >= threshold) !== (tl >= threshold)) crossings.push(edgePoint('left', x, y + 1, x, y, bl, tl));
        if (crossings.length === 2) segments.push(crossings);
        if (crossings.length === 4) {
          segments.push([crossings[0], crossings[1]]);
          segments.push([crossings[2], crossings[3]]);
        }
      }
    }
    return segments;
  }

  function updateIsolineLegend(field, breaks) {
    var el = document.getElementById('map-legend');
    if (!el) return;
    var meta = FIELDS[field];
    var colors = meta.colors;
    var meta = FIELDS[field];
    var unit = ' ' + meta.unit;
    var html = '<div class="map-leg-title">' + meta.label + ' · Isolignes</div>';
    html += '<div class="map-leg-row"><span class="sw" style="background:' + (field === 'precip_mean' ? '#08306b' : '#67000d') + '"></span>Lignes : seuil de valeur</div>';
    var unique = breaks.filter(function (v, i, arr) { return arr.indexOf(v) === i; });
    if (unique.length === 1) {
      html += '<div class="map-leg-row"><span class="sw" style="background:' + colors[4] + '"></span>' + Math.round(unique[0] * 10) / 10 + ' ' + meta.unit + '</div>';
      el.innerHTML = html;
      return;
    }
    for (var i = 0; i < 5 && i < breaks.length - 1; i++) {
      var threshold = breaks[i];
      var next = breaks[i + 1] != null ? breaks[i + 1] : '—';
      html += '<div class="map-leg-row"><span class="sw" style="background:' + colors[i % colors.length] + '"></span>' +
        Math.round(threshold * 10) / 10 + ' – ' + (next === '—' ? next : Math.round(next * 10) / 10) + unit + '</div>';
    }
    el.innerHTML = html;
  }

  function renderIsolines(field) {
    clearIsolines();
    if (!geojson || !map || !layer) return;
    var stations = getStations(field);
    if (!stations.length) return;
    var bounds = layer.getBounds();
    var west = bounds.getWest(), east = bounds.getEast();
    var south = bounds.getSouth(), north = bounds.getNorth();
    var cols = 24, rows = 18;
    var grid = [];
    for (var y = 0; y < rows; y++) {
      var row = [];
      var lat = south + (y / (rows - 1)) * (north - south);
      for (var x = 0; x < cols; x++) {
        var lon = west + (x / (cols - 1)) * (east - west);
        row.push(idwValue(lat, lon, stations));
      }
      grid.push(row);
    }
    var vals = stations.map(function (s) { return s.value; }).sort(function (a, b) { return a - b; });
    var thresholdBreaks = quantiles(vals, 5).slice(1, -1);
    var lineColor = field === 'precip_mean' ? '#08306b' : field === 'tmean' ? '#7f1d1d' : field === 'heat_days' ? '#b91c1c' : '#166534';
    isolineLayer = L.layerGroup().addTo(map);
    thresholdBreaks.forEach(function (threshold) {
      var segments = marchingSegments(grid, cols - 1, rows - 1, threshold, west, east, south, north);
      segments.forEach(function (segment) {
        L.polyline([[segment[0][1], segment[0][0]], [segment[1][1], segment[1][0]]], {
          color: lineColor,
          weight: 2.2,
          dashArray: '8, 5',
          opacity: 0.95
        }).addTo(isolineLayer);
      });

      if (segments.length) {
        var labelSegment = segments[Math.floor(segments.length * (thresholdBreaks.indexOf(threshold) + 1) / (thresholdBreaks.length + 1))] || segments[0];
        var lon = (labelSegment[0][0] + labelSegment[1][0]) / 2;
        var lat = (labelSegment[0][1] + labelSegment[1][1]) / 2;
        L.tooltip({ permanent: true, direction: 'center', className: 'clim-tip' })
          .setLatLng([lat, lon])
          .setContent(String(Math.round(threshold * 10) / 10))
          .addTo(isolineLayer);
      }
    });
    updateIsolineLegend(field, quantiles(vals, 5));
  }

  function applyField(field) {
    currentField = field || currentField;
    if (!geojson) return;
    var meta = FIELDS[currentField];
    var visibleFeatures = getFilteredFeatures();
    var vals = visibleFeatures.map(function (f) { return f.properties[currentField]; });
    var breaks = quantiles(vals, 4);
    clearIsolines();
    if (currentMode === 'isopleth') {
      renderIsolines(currentField);
    } else {
      updateLegend(breaks, meta);
    }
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
    if (map) {
      map.invalidateSize();
      applyField(currentField);
      return;
    }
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
    var visibleFeatures = getFilteredFeatures();
    var vals = visibleFeatures.map(function (f) { return f.properties[currentField]; });
    var breaks = quantiles(vals, 4);
    var filteredGeoJSON = { type: 'FeatureCollection', features: visibleFeatures };

    layer = L.geoJSON(filteredGeoJSON, {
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
    if (geojson) populateCommunes();
    var territorySel = document.getElementById('map-territory');
    if (territorySel && territorySel.value) currentDepartment = territorySel.value;
    var modeSel = document.getElementById('map-mode');
    if (modeSel && modeSel.value) currentMode = modeSel.value;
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
        populateCommunes();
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

  function setMode(mode) {
    if (['choropleth', 'isopleth'].indexOf(mode) === -1) return;
    currentMode = mode;
    applyField(currentField);
  }

  function rebuildFilteredLayer() {
    if (!map || !geojson) return;
    if (layer) {
      map.removeLayer(layer);
      layer = null;
    }
    clearIsolines();
    var visibleFeatures = getFilteredFeatures();
    var filteredGeoJSON = { type: 'FeatureCollection', features: visibleFeatures };
    var meta = FIELDS[currentField];
    var vals = visibleFeatures.map(function (f) { return f.properties[currentField]; });
    var breaks = quantiles(vals, 4);

    layer = L.geoJSON(filteredGeoJSON, {
      style: function (feature) { return styleFeature(feature, breaks, meta.colors); },
      onEachFeature: onEachFeature
    }).addTo(map);

    try {
      map.fitBounds(layer.getBounds(), { padding: [24, 24], maxZoom: 10 });
    } catch (e) {}

    applyField(currentField);
  }

  function populateCommunes() {
    var select = document.getElementById('map-commune');
    if (!select || !geojson) return;
    var communes = getCommunesForDepartment(currentDepartment);
    select.innerHTML = '<option value="all">Toutes les communes</option>';
    communes.forEach(function (commune) {
      select.innerHTML += '<option value="' + escapeHtml(commune) + '">' + commune + '</option>';
    });
    select.value = communes.indexOf(currentCommune) !== -1 ? currentCommune : 'all';
  }

  function getCommunesForDepartment(department) {
    var communes = [];
    geojson.features.forEach(function (feature) {
      var p = feature.properties || {};
      var dept = String(p.DEPT || '').toUpperCase();
      if (department !== 'all' && dept !== department) return;
      var commune = p.clim_name || p.NOM_COM;
      if (commune && communes.indexOf(commune) === -1) communes.push(commune);
    });
    return communes.sort(function (a, b) { return a.localeCompare(b, 'fr'); });
  }

  function escapeHtml(value) {
    return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function setTerritory(department) {
    currentDepartment = department || 'all';
    currentCommune = 'all';
    populateCommunes();
    rebuildFilteredLayer();
  }

  function setCommune(commune) {
    currentCommune = commune ? String(commune).toUpperCase() : 'all';
    rebuildFilteredLayer();
  }

  document.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () { try { ensure(); } catch (e) {} }, 200);
    setTimeout(function () { try { ensure(); } catch (e) {} }, 800);
  });

  return { ensure: ensure, setField: setField, setMode: setMode, setTerritory: setTerritory, setCommune: setCommune, FIELDS: FIELDS };
})();
