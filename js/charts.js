/** Rendu Chart.js */
window.CLIM_CHARTS = (function () {
  var charts = {};
  var MONTHS = window.CLIM_CONFIG.MONTHS;

  function destroyAll() {
    Object.keys(charts).forEach(function (k) {
      try { charts[k].destroy(); } catch (e) {}
    });
    charts = {};
  }

  function destroyOne(id) {
    if (charts[id]) {
      try { charts[id].destroy(); } catch (e) {}
      delete charts[id];
    }
  }

  function has(id) { return !!charts[id]; }

  function resizeAll() {
    Object.keys(charts).forEach(function (k) {
      try { charts[k].resize(); } catch (e) {}
    });
  }

  function climato(canvasId, p) {
    var el = document.getElementById(canvasId);
    if (!el || typeof Chart === 'undefined') return;
    destroyOne(canvasId);
    charts[canvasId] = new Chart(el, {
      data: {
        labels: MONTHS,
        datasets: [
          {
            type: 'bar', label: 'Précip. (mm)', data: p.precip,
            backgroundColor: 'rgba(46,127,187,0.85)', borderRadius: 3, yAxisID: 'y'
          },
          {
            type: 'line', label: 'T° moy (°C)', data: p.tmean,
            borderColor: '#c44030', borderWidth: 2.5, pointRadius: 3, tension: 0.25, yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: '#6a8575', font: { size: 10 } }, grid: { display: false } },
          y: {
            position: 'left',
            title: { display: true, text: 'mm', color: '#2e7fbb', font: { size: 10 } },
            ticks: { color: '#2e7fbb' }, grid: { color: 'rgba(0,0,0,0.05)' }
          },
          y1: {
            position: 'right',
            title: { display: true, text: '°C', color: '#c44030', font: { size: 10 } },
            ticks: { color: '#c44030' }, grid: { drawOnChartArea: false }, min: 0, max: 45
          }
        }
      }
    });
  }

  function temp(canvasId, p) {
    var el = document.getElementById(canvasId);
    if (!el || typeof Chart === 'undefined') return;
    destroyOne(canvasId);
    charts[canvasId] = new Chart(el, {
      data: {
        labels: MONTHS,
        datasets: [
          {
            type: 'line', label: 'Max', data: p.tmax,
            borderColor: 'rgba(196,64,48,0.35)', backgroundColor: 'rgba(196,64,48,0.12)',
            fill: '+1', pointRadius: 0, borderWidth: 1, tension: 0.3
          },
          {
            type: 'line', label: 'Min', data: p.tmin,
            borderColor: 'rgba(196,64,48,0.35)', fill: false, pointRadius: 0, borderWidth: 1, tension: 0.3
          },
          {
            type: 'line', label: 'Moyenne', data: p.tmean,
            borderColor: '#c44030', fill: false, pointRadius: 3, borderWidth: 2.5, tension: 0.25
          }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: '#6a8575', font: { size: 10 } }, grid: { color: 'rgba(0,0,0,0.04)' } },
          y: { min: 10, max: 45, ticks: { color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });
  }

  function precip(canvasId, p) {
    var el = document.getElementById(canvasId);
    if (!el || typeof Chart === 'undefined') return;
    destroyOne(canvasId);
    charts[canvasId] = new Chart(el, {
      data: {
        labels: MONTHS,
        datasets: [
          {
            type: 'bar', label: 'Précip. (mm)', data: p.precip,
            backgroundColor: 'rgba(46,127,187,0.8)', borderRadius: 4, yAxisID: 'y'
          },
          {
            type: 'line', label: 'Jours ≥ 1 mm', data: p.rainy,
            borderColor: '#1a5f8a', borderWidth: 2, pointRadius: 3, tension: 0.2, yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: '#6a8575', font: { size: 10 } }, grid: { display: false } },
          y: {
            position: 'left', title: { display: true, text: 'mm', font: { size: 10 } },
            ticks: { color: '#2e7fbb' }, grid: { color: 'rgba(0,0,0,0.05)' }
          },
          y1: {
            position: 'right', title: { display: true, text: 'jours', font: { size: 10 } },
            ticks: { color: '#1a5f8a' }, grid: { drawOnChartArea: false }, min: 0
          }
        }
      }
    });
  }

  function line(canvasId, data, label, color) {
    var el = document.getElementById(canvasId);
    if (!el || typeof Chart === 'undefined') return;
    destroyOne(canvasId);
    charts[canvasId] = new Chart(el, {
      type: 'line',
      data: {
        labels: MONTHS,
        datasets: [{
          label: label, data: data,
          borderColor: color, backgroundColor: color + '33',
          fill: true, tension: 0.3, pointRadius: 3, borderWidth: 2
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { boxWidth: 12, font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: '#6a8575', font: { size: 10 } }, grid: { display: false } },
          y: { ticks: { color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });
  }

  function forecast(canvasId, fc) {
    var el = document.getElementById(canvasId);
    if (!el || !fc || !fc.daily || typeof Chart === 'undefined') return;
    destroyOne(canvasId);
    var d = fc.daily;
    charts[canvasId] = new Chart(el, {
      data: {
        labels: d.time.map(function (t) { return t.slice(5); }),
        datasets: [
          {
            type: 'bar', label: 'Pluie (mm)', data: d.precipitation_sum,
            backgroundColor: 'rgba(46,127,187,0.7)', yAxisID: 'y'
          },
          {
            type: 'line', label: 'T° max', data: d.temperature_2m_max,
            borderColor: '#c44030', borderWidth: 2, pointRadius: 2, yAxisID: 'y1'
          },
          {
            type: 'line', label: 'T° min', data: d.temperature_2m_min,
            borderColor: '#2e7fbb', borderWidth: 2, pointRadius: 2, yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } } },
        scales: {
          x: {
            ticks: { color: '#6a8575', font: { size: 9 }, maxRotation: 45 },
            grid: { display: false }
          },
          y: { position: 'left', ticks: { color: '#2e7fbb' }, grid: { color: 'rgba(0,0,0,0.05)' } },
          y1: { position: 'right', ticks: { color: '#c44030' }, grid: { drawOnChartArea: false } }
        }
      }
    });
  }

  function compare(canvasId, labels, values, metricLabel) {
    var el = document.getElementById(canvasId);
    if (!el || typeof Chart === 'undefined') return;
    destroyOne(canvasId);
    var colors = window.CLIM_CONFIG.CMP_COLORS;
    charts[canvasId] = new Chart(el, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: metricLabel,
          data: values,
          backgroundColor: labels.map(function (_, i) { return colors[i % colors.length]; }),
          borderRadius: 6
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: '#6a8575', font: { size: 11 } }, grid: { display: false } },
          y: {
            ticks: { color: '#6a8575' },
            grid: { color: 'rgba(0,0,0,0.06)' },
            title: { display: true, text: metricLabel, font: { size: 11 } }
          }
        }
      }
    });
  }


  function linearTrend(values) {
    var n = 0, sx = 0, sy = 0, sxy = 0, sx2 = 0;
    for (var i = 0; i < values.length; i++) {
      var y = values[i];
      if (y == null || isNaN(y)) continue;
      n++; sx += i; sy += y; sxy += i * y; sx2 += i * i;
    }
    if (n < 2) return values.map(function () { return null; });
    var den = n * sx2 - sx * sx;
    if (!den) return values.map(function () { return null; });
    var a = (n * sxy - sx * sy) / den;
    var b = (sy - a * sx) / n;
    return values.map(function (_, i) { return Math.round((a * i + b) * 10) / 10; });
  }

  function multiHorizon(canvasIdP, canvasIdT, horizons) {
    // horizons: [{ years: 20, normals: { precip, tmean, ... } }, ...]
    if (!horizons || !horizons.length) return;
    var elP = document.getElementById(canvasIdP);
    var elT = document.getElementById(canvasIdT);
    if (!elP || !elT || typeof Chart === 'undefined') return;
    destroyOne(canvasIdP);
    destroyOne(canvasIdT);
    var colors = ['#267a47', '#2e7fbb', '#c07b28', '#c44030', '#8b5a9e'];
    var dsP = horizons.map(function (h, i) {
      return {
        type: 'line', label: h.years + ' ans', data: h.normals.precip,
        borderColor: colors[i % colors.length], borderWidth: 2, pointRadius: 2, tension: 0.25
      };
    });
    var dsT = horizons.map(function (h, i) {
      return {
        type: 'line', label: h.years + ' ans', data: h.normals.tmean,
        borderColor: colors[i % colors.length], borderWidth: 2, pointRadius: 2, tension: 0.25
      };
    });
    charts[canvasIdP] = new Chart(elP, {
      data: { labels: MONTHS, datasets: dsP },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { boxWidth: 12, font: { size: 10 } } } },
        scales: {
          x: { ticks: { font: { size: 10 }, color: '#6a8575' }, grid: { display: false } },
          y: { title: { display: true, text: 'mm', font: { size: 10 } }, ticks: { color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });
    charts[canvasIdT] = new Chart(elT, {
      data: { labels: MONTHS, datasets: dsT },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { labels: { boxWidth: 12, font: { size: 10 } } } },
        scales: {
          x: { ticks: { font: { size: 10 }, color: '#6a8575' }, grid: { display: false } },
          y: { min: 15, max: 40, title: { display: true, text: '°C', font: { size: 10 } }, ticks: { color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });
  }

  function annualSeries(canvasIdT, canvasIdP, ann) {
    if (!ann || !ann.labels || !ann.labels.length) return;
    var elT = document.getElementById(canvasIdT);
    var elP = document.getElementById(canvasIdP);
    if (!elT || !elP || typeof Chart === 'undefined') return;
    destroyOne(canvasIdT);
    destroyOne(canvasIdP);
    var trendT = linearTrend(ann.t);
    var trendP = linearTrend(ann.p);

    charts[canvasIdT] = new Chart(elT, {
      type: 'line',
      data: {
        labels: ann.labels,
        datasets: [
          {
            label: 'T° moyenne annuelle', data: ann.t,
            borderColor: '#c44030', backgroundColor: 'rgba(196,64,48,0.12)',
            fill: true, tension: 0.2, pointRadius: 2.5, borderWidth: 2
          },
          {
            label: 'Tendance', data: trendT,
            borderColor: 'rgba(196,64,48,0.45)', borderDash: [6, 4],
            pointRadius: 0, borderWidth: 1.5, fill: false
          }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { boxWidth: 12, font: { size: 11 } } },
          title: { display: true, text: 'Température moyenne annuelle (°C)', font: { size: 13 } }
        },
        scales: {
          x: { ticks: { maxTicksLimit: 12, font: { size: 9 }, color: '#6a8575' }, grid: { display: false } },
          y: { ticks: { color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });

    charts[canvasIdP] = new Chart(elP, {
      data: {
        labels: ann.labels,
        datasets: [
          {
            type: 'bar', label: 'Précipitations annuelles (mm)', data: ann.p,
            backgroundColor: 'rgba(46,127,187,0.75)', borderRadius: 2
          },
          {
            type: 'line', label: 'Tendance', data: trendP,
            borderColor: '#1a5f8a', borderDash: [6, 4],
            pointRadius: 0, borderWidth: 2, yAxisID: 'y'
          }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { labels: { boxWidth: 12, font: { size: 11 } } },
          title: { display: true, text: 'Cumul pluviométrique annuel (mm)', font: { size: 13 } }
        },
        scales: {
          x: { ticks: { maxTicksLimit: 12, font: { size: 9 }, color: '#6a8575' }, grid: { display: false } },
          y: { ticks: { color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });
  }

  function globalProjection(canvasIdT, canvasIdP, labels, temperature, precipitation, observedLabels, observedTemperature, observedPrecipitation, model, modelLabel) {
    if (typeof Chart === 'undefined') return;
    destroyOne(canvasIdT);
    destroyOne(canvasIdP);
    var elT = document.getElementById(canvasIdT);
    var elP = document.getElementById(canvasIdP);
    if (!elT || !elP) return;

    var observedTMap = {};
    var observedPMap = {};
    observedLabels.forEach(function (year, index) {
      observedTMap[year] = observedTemperature[index];
      observedPMap[year] = observedPrecipitation[index];
    });

    var observedT = labels.map(function (year) { return observedTMap[year] != null ? observedTMap[year] : null; });
    var observedP = labels.map(function (year) { return observedPMap[year] != null ? observedPMap[year] : null; });
    var simulationHistoricT = labels.map(function (year) { var y = parseInt(year, 10); return y <= 2024 ? temperature[labels.indexOf(year)] : null; });
    var simulationFutureT = labels.map(function (year) { var y = parseInt(year, 10); return y >= 2024 ? temperature[labels.indexOf(year)] : null; });
    var simulationHistoricP = labels.map(function (year) { var y = parseInt(year, 10); return y <= 2024 ? precipitation[labels.indexOf(year)] : null; });
    var simulationFutureP = labels.map(function (year) { var y = parseInt(year, 10); return y >= 2024 ? precipitation[labels.indexOf(year)] : null; });

    charts[canvasIdT] = new Chart(elT, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Mesures réelles - 1981-2024',
            data: observedT,
            borderColor: '#277da1',
            backgroundColor: 'rgba(39,125,161,0.10)',
            fill: false,
            tension: 0.12,
            pointRadius: 1,
            pointHoverRadius: 3,
            borderWidth: 2
          },
          {
            label: 'Simulation historique',
            data: simulationHistoricT,
            borderColor: '#687a71',
            borderDash: [5, 4],
            tension: 0.18,
            pointRadius: 0,
            borderWidth: 2
          },
          {
            label: 'Projection future',
            data: simulationFutureT,
            borderColor: '#c44030',
            backgroundColor: 'rgba(196,64,48,0.08)',
            fill: true,
            tension: 0.18,
            pointRadius: 0,
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: { display: true, text: 'Température moyenne annuelle', font: { size: 13 } },
          legend: { labels: { boxWidth: 12, font: { size: 10 } } }
        },
        scales: {
          x: { ticks: { maxTicksLimit: 12, font: { size: 9 }, color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.05)' } },
          y: { ticks: { callback: function (value) { return value + ' °C'; }, font: { size: 10 }, color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });

    charts[canvasIdP] = new Chart(elP, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Mesures réelles - 1981-2024',
            data: observedP,
            borderColor: '#277da1',
            backgroundColor: 'rgba(39,125,161,0.10)',
            fill: false,
            tension: 0.12,
            pointRadius: 1,
            pointHoverRadius: 3,
            borderWidth: 2
          },
          {
            label: 'Simulation historique',
            data: simulationHistoricP,
            borderColor: '#687a71',
            borderDash: [5, 4],
            tension: 0.18,
            pointRadius: 0,
            borderWidth: 2
          },
          {
            label: 'Projection future',
            data: simulationFutureP,
            borderColor: '#c44030',
            backgroundColor: 'rgba(196,64,48,0.08)',
            fill: true,
            tension: 0.18,
            pointRadius: 0,
            borderWidth: 2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          title: { display: true, text: 'Précipitations annuelles', font: { size: 13 } },
          legend: { labels: { boxWidth: 12, font: { size: 10 } } }
        },
        scales: {
          x: { ticks: { maxTicksLimit: 12, font: { size: 9 }, color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.05)' } },
          y: { ticks: { callback: function (value) { return value + ' mm'; }, font: { size: 10 }, color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });
  }

  function proj(canvasIdT, canvasIdP, labels, tHist, tFut, pHist, pFut) {
    if (typeof Chart === 'undefined') return;
    destroyOne(canvasIdT);
    destroyOne(canvasIdP);
    var elT = document.getElementById(canvasIdT);
    var elP = document.getElementById(canvasIdP);
    if (!elT || !elP) return;

    charts[canvasIdT] = new Chart(elT, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          { label: 'T° moy. 2011–2020', data: tHist, borderColor: '#2e7fbb', tension: 0.15, pointRadius: 0, borderWidth: 2 },
          { label: 'T° moy. 2041–2050', data: tFut, borderColor: '#c44030', tension: 0.15, pointRadius: 0, borderWidth: 2 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          title: { display: true, text: 'Température moyenne annuelle (°C)', font: { size: 13 } },
          legend: { labels: { boxWidth: 12, font: { size: 10 } } }
        },
        scales: {
          x: { ticks: { maxTicksLimit: 12, font: { size: 9 }, color: '#6a8575' }, grid: { display: false } },
          y: { ticks: { font: { size: 10 }, color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });

    charts[canvasIdP] = new Chart(elP, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          { label: 'Pluie 2011–2020', data: pHist, borderColor: '#2e7fbb', tension: 0.15, pointRadius: 0, borderWidth: 2 },
          { label: 'Pluie 2041–2050', data: pFut, borderColor: '#c07b28', tension: 0.15, pointRadius: 0, borderWidth: 2 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          title: { display: true, text: 'Précipitations annuelles (mm)', font: { size: 13 } },
          legend: { labels: { boxWidth: 12, font: { size: 10 } } }
        },
        scales: {
          x: { ticks: { maxTicksLimit: 12, font: { size: 9 }, color: '#6a8575' }, grid: { display: false } },
          y: { ticks: { font: { size: 10 }, color: '#6a8575' }, grid: { color: 'rgba(0,0,0,0.06)' } }
        }
      }
    });
  }

  return {
    destroyAll: destroyAll,
    destroyOne: destroyOne,
    has: has,
    resizeAll: resizeAll,
    climato: climato,
    temp: temp,
    precip: precip,
    line: line,
    forecast: forecast,
    compare: compare,
    proj: proj,
    globalProjection: globalProjection,
    annualSeries: annualSeries,
    multiHorizon: multiHorizon
  };
})();
