/* TravelMap 静态导出页 — 只读展示脚本（MapLibre GL + OpenStreetMap）
 *
 * 界面结构对齐主站（Next 应用）：
 * - 首页：顶栏（品牌 Logo + 行程搜索框）+「我的行程」卡片（真实底图缩略图）
 * - 详情页：顶栏 + 左侧地点/路线面板 + OSM 底图 + 右下角只读详情卡
 * 只保留查看类交互；所有会改变数据的操作（新建/编辑/删除/拖拽/导入/导出）都不提供。
 *
 * 数据来源：<script type="application/json" id="tm-data">
 */
(function () {
  "use strict";

  var dataEl = document.getElementById("tm-data");
  if (!dataEl) return;
  var DATA = JSON.parse(dataEl.textContent);
  var assetBase = document.body.getAttribute("data-asset-base") || "";
  var IS_DETAIL = !!DATA.trip;

  // ---------- 通用工具 ----------
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var ICON_PATHS = {
    close: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    chevronRight:
      '<path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    chevronDown:
      '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    arrowRight:
      '<path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    pin: '<path d="M12 21c4-4.6 6.5-8 6.5-11A6.5 6.5 0 0 0 5.5 10c0 3 2.5 6.4 6.5 11z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="10" r="2.3" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    route:
      '<circle cx="6" cy="18" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="18" cy="6" r="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 18h6.5A3.5 3.5 0 0 0 18 14.5v-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2 2"/>',
    eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    eyeOff:
      '<path d="M4 4l16 16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M9.5 6.4A9.9 9.9 0 0 1 12 6c6 0 9.5 6 9.5 6a15 15 0 0 1-3 3.6M6.1 8.2A14.6 14.6 0 0 0 2.5 12S6 18 12 18c1 0 2-.2 2.9-.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    calendar:
      '<rect x="3.5" y="5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 9.5h17M8 3v4M16 3v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  };

  function icon(name, size, style) {
    return (
      '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" aria-hidden style="display:inline-block;vertical-align:middle;flex-shrink:0' +
      (style ? ";" + style : "") +
      '">' +
      ICON_PATHS[name] +
      "</svg>"
    );
  }

  var TRANSPORT_IMG = { car: 1, plane: 1, train: 1, ferry: 1, walk: 1 };
  var TRANSPORT_LABELS = {
    walk: "步行",
    bike: "自行车",
    car: "汽车",
    motorbike: "摩托车",
    coach: "长途汽车",
    train: "高铁",
    ferry: "轮船",
    plane: "飞机",
  };
  var TRANSPORT_COLOR = {
    walk: "#0e9f8a",
    bike: "#4a6fa5",
    car: "#4a6fa5",
    motorbike: "#4a6fa5",
    coach: "#4a6fa5",
    train: "#d98a2b",
    ferry: "#2e8fa6",
    plane: "#7c5cc4",
    pending: "#9aa6b1",
  };

  function transportText(t) {
    if (t === "pending") return "待选择";
    return TRANSPORT_LABELS[t] || t;
  }

  function defaultTransportColor(t) {
    return TRANSPORT_COLOR[t] || "#4a6fa5";
  }

  /** 交通方式图标：汽车/飞机/高铁火车/轮船/步行用透明底位图，其余回退线性 route 图标 */
  function transportIconHtml(transport, size) {
    if (TRANSPORT_IMG[transport]) {
      return (
        '<img src="' +
        assetBase +
        "assets/transport/" +
        transport +
        '.png" alt="" width="' +
        size +
        '" height="' +
        size +
        '" draggable="false" style="flex:none;object-fit:contain;border-radius:' +
        Math.round(size * 0.28) +
        'px">'
      );
    }
    return icon("route", Math.max(12, size - 2));
  }

  function wrapMarker(inner) {
    var w = document.createElement("div");
    w.appendChild(inner);
    return w;
  }

  // ============================================================
  // 首页（我的行程）
  // ============================================================
  function initHome() {
    var grid = document.getElementById("tm-trip-grid");
    var emptyEl = document.getElementById("tm-trip-empty");
    var searchEl = document.getElementById("tm-search");
    var clearEl = document.getElementById("tm-search-clear");
    var trips = DATA.trips || [];

    function fmtKm(km) {
      if (!km) return "暂无距离";
      return km < 100 ? km.toFixed(1) + " km" : Math.round(km).toLocaleString() + " km";
    }
    function fmtRange(a, b) {
      var f = function (d) {
        return d.replace(/-/g, ".");
      };
      if (a && b) return f(a) + " - " + f(b);
      return a || b ? f(a || b) : "日期待定";
    }

    /** 静态 SVG 缩略图（无地点/无路线时使用，与主站 TripThumb 一致） */
    function svgThumbHtml(places, lines) {
      var width = 360,
        height = 150,
        pad = 22;
      var pts = (places || []).filter(function (p) {
        return isFinite(p.lat) && isFinite(p.lng);
      });
      var lineList = (lines || []).filter(function (l) {
        return l.points && l.points.length > 0;
      });
      var allPts = pts.concat(
        lineList.reduce(function (acc, l) {
          return acc.concat(
            l.points.map(function (p) {
              return { lat: p[0], lng: p[1] };
            })
          );
        }, [])
      );
      var project = function () {
        return { x: 0, y: 0 };
      };
      var spanDeg = 0;
      if (allPts.length > 0) {
        var lats = allPts.map(function (p) {
          return p.lat;
        });
        var lngs = allPts.map(function (p) {
          return p.lng;
        });
        var minLat = Math.min.apply(null, lats),
          maxLat = Math.max.apply(null, lats);
        var minLng = Math.min.apply(null, lngs),
          maxLng = Math.max.apply(null, lngs);
        var spanLat = Math.max(maxLat - minLat, 0.0008);
        var spanLng = Math.max(maxLng - minLng, 0.0008);
        spanDeg = Math.max(spanLat, spanLng);
        var s = Math.min((width - pad * 2) / spanLng, (height - pad * 2) / spanLat);
        var offX = (width - spanLng * s) / 2;
        var offY = (height - spanLat * s) / 2;
        project = function (p) {
          return { x: offX + (p.lng - minLng) * s, y: height - (offY + (p.lat - minLat) * s) };
        };
      }
      // 标记点大小随视野地理跨度自适应，范围越大点越小（与主站一致）
      var pinScale = getThumbPinScale(spanDeg);
      var mapped = pts.map(function (p) {
        var q = project(p);
        return { x: q.x, y: q.y, visited: p.status === "visited" };
      });
      var mappedLines = lineList.map(function (l) {
        return {
          color: l.color,
          dash: l.dash,
          pts: l.points.map(function (p) {
            return project({ lat: p[0], lng: p[1] });
          }),
        };
      });
      var path =
        mapped.length > 1
          ? mapped
              .map(function (m, i) {
                return (i === 0 ? "M" : "L") + m.x.toFixed(1) + " " + m.y.toFixed(1);
              })
              .join(" ")
          : "";
      var h = '<svg viewBox="0 0 ' + width + " " + height + '" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" style="display:block" aria-hidden>';
      h +=
        '<defs><linearGradient id="tm-land" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#eef2ee"/><stop offset="1" stop-color="#e7ede9"/></linearGradient></defs>';
      h += '<rect width="' + width + '" height="' + height + '" fill="url(#tm-land)"/>';
      h += '<ellipse cx="' + width * 0.18 + '" cy="' + height * 0.7 + '" rx="' + width * 0.16 + '" ry="' + height * 0.22 + '" fill="#d7e8ee" opacity="0.8"/>';
      h += '<ellipse cx="' + width * 0.82 + '" cy="' + height * 0.28 + '" rx="' + width * 0.2 + '" ry="' + height * 0.2 + '" fill="#d7e8ee" opacity="0.6"/>';
      h +=
        '<g stroke="#ffffff" stroke-width="2.5" opacity="0.9"><path d="M0 ' +
        height * 0.36 +
        " C " +
        width * 0.3 +
        " " +
        height * 0.2 +
        ", " +
        width * 0.6 +
        " " +
        height * 0.6 +
        ", " +
        width +
        " " +
        height * 0.44 +
        '" fill="none"/><path d="M' +
        width * 0.35 +
        " 0 C " +
        width * 0.4 +
        " " +
        height * 0.4 +
        ", " +
        width * 0.25 +
        " " +
        height * 0.7 +
        ", " +
        width * 0.45 +
        " " +
        height +
        '" fill="none"/></g>';
      mappedLines.forEach(function (l) {
        var d = l.pts
          .map(function (p, j) {
            return (j === 0 ? "M" : "L") + p.x.toFixed(1) + " " + p.y.toFixed(1);
          })
          .join(" ");
        h +=
          '<path d="' +
          d +
          '" fill="none" stroke="' +
          esc(l.color) +
          '" stroke-width="2.6"' +
          (l.dash ? ' stroke-dasharray="5 4"' : "") +
          ' stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>';
      });
      if (mapped.length > 1) {
        h += '<path d="' + path + '" fill="none" stroke="#0e9f8a" stroke-width="2.4" stroke-dasharray="5 5" stroke-linecap="round" opacity="0.85"/>';
      }
      mapped.forEach(function (m, i) {
        h +=
          '<circle cx="' +
          m.x +
          '" cy="' +
          m.y +
          '" r="' +
          (i === 0 ? 5 : 4.5) * pinScale +
          '" fill="' +
          (m.visited ? "#0e9f8a" : "#ffffff") +
          '" stroke="#0e9f8a" stroke-width="' +
          2.4 * Math.max(pinScale, 0.7) +
          '"/>';
      });
      if (mapped.length === 0 && mappedLines.length === 0) {
        h +=
          '<circle cx="' +
          width / 2 +
          '" cy="' +
          (height / 2 - 6) +
          '" r="11" fill="#ffffff" stroke="#afb7c1" stroke-width="2" stroke-dasharray="3 3"/><circle cx="' +
          width / 2 +
          '" cy="' +
          (height / 2 - 6) +
          '" r="3.5" fill="#afb7c1"/>';
      }
      h += "</svg>";
      return h;
    }

    // ---------- 缩略图烘焙缓存（localStorage）：首次渲染后存成图片，下次直接贴图秒出 ----------
    var THUMB_CACHE_PREFIX = "travelmap:thumb:v1:";

    /** 缩略图标记直径：按视野地理跨度自适应，范围越大点越小（8~16px） */
    function thumbPinSize(spanDeg) {
      if (spanDeg > 20) return 8;
      if (spanDeg > 8) return 10;
      if (spanDeg > 2) return 12;
      if (spanDeg > 0.5) return 14;
      return 16;
    }
    /** SVG 缩略图的点半径缩放系数（相对 16px） */
    function getThumbPinScale(spanDeg) {
      return thumbPinSize(spanDeg) / 16;
    }
    function thumbHash(s) {
      var h = 5381;
      for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
      return (h >>> 0).toString(36);
    }
    function thumbContentKey(t) {
      var places = t.preview || [];
      var lines = t.route_preview || [];
      return (
        places
          .map(function (p) {
            return p.lat + "," + p.lng + "," + (p.status || "");
          })
          .join("|") +
        "#" +
        lines
          .map(function (l) {
            return (
              l.color +
              (l.dash ? 1 : 0) +
              ":" +
              l.points
                .map(function (p) {
                  return p.join(",");
                })
                .join(";")
            );
          })
          .join("|")
      );
    }
    function thumbCacheKey(t) {
      return THUMB_CACHE_PREFIX + thumbHash((DATA.style_url || "") + "\n" + thumbContentKey(t));
    }
    function readThumbCache(t) {
      try {
        var raw = window.localStorage.getItem(thumbCacheKey(t));
        if (!raw) return null;
        var e = JSON.parse(raw);
        if (!e || typeof e.src !== "string" || e.src.indexOf("data:image/") !== 0) return null;
        if (!e.pins || !e.pins.length) e.pins = [];
        return e;
      } catch (err) {
        return null;
      }
    }
    function writeThumbCache(t, entry) {
      var key = thumbCacheKey(t);
      try {
        window.localStorage.setItem(key, JSON.stringify(entry));
        return;
      } catch (err) {}
      try {
        var stale = [];
        for (var i = 0; i < window.localStorage.length; i++) {
          var k = window.localStorage.key(i);
          if (k && k.indexOf(THUMB_CACHE_PREFIX) === 0) stale.push(k);
        }
        stale.forEach(function (k) {
          window.localStorage.removeItem(k);
        });
        window.localStorage.setItem(key, JSON.stringify(entry));
      } catch (err) {}
    }
    function cachedThumbHtml(entry) {
      var size = entry.pinSize || 16;
      var pins = (entry.pins || [])
        .map(function (p) {
          return (
            '<span aria-hidden class="pin thumb-pin' +
            (p.visited ? " visited" : "") +
            '" style="position:absolute;left:' +
            p.x +
            "px;top:" +
            p.y +
            "px;width:" +
            size +
            "px;height:" +
            size +
            'px;transform:translate(-50%,-50%);pointer-events:none"></span>'
          );
        })
        .join("");
      return (
        '<div class="thumb-map" style="width:100%;height:100%;position:relative;background:var(--map-land)">' +
        '<img src="' +
        entry.src +
        '" alt="" draggable="false" style="width:100%;height:100%;display:block;object-fit:cover">' +
        pins +
        "</div>"
      );
    }

    function thumbHtml(t, i) {
      var places = t.preview || [];
      var lines = t.route_preview || [];
      var hasContent = places.length > 0 || lines.length > 0;
      var inner;
      var baked = hasContent ? readThumbCache(t) : null;
      if (hasContent && baked) {
        // 命中烘焙缓存：直接贴图，不初始化地图
        inner = cachedThumbHtml(baked);
      } else if (hasContent) {
        inner =
          '<div class="thumb-map" data-thumb="' +
          i +
          '" style="width:100%;height:100%;position:relative;background:var(--map-land)">' +
          '<div aria-hidden style="position:absolute;inset:0;display:grid;place-items:center;color:var(--disabled);font-size:12px;background:linear-gradient(160deg, #eef2ee 0%, #e7ede9 100%)">地图预览</div>' +
          "</div>";
      } else {
        inner = svgThumbHtml(places, lines);
      }
      var overlay = "";
      if (t.place_count === 0 && lines.length === 0) {
        overlay =
          '<div style="position:absolute;inset:0;display:grid;place-items:center;color:var(--muted);font-size:12px"><span style="background:rgba(255,255,255,0.85);padding:3px 10px;border-radius:999px">暂无地点</span></div>';
      }
      return inner + overlay;
    }

    function cardHtml(t, i) {
      return (
        '<article class="card" data-trip-index="' +
        i +
        '" style="padding:0;overflow:visible;position:relative;display:flex;flex-direction:column;cursor:pointer;box-shadow:var(--shadow-sm)">' +
        '<div style="height:152px;border-top-left-radius:15px;border-top-right-radius:15px;overflow:hidden;position:relative">' +
        thumbHtml(t, i) +
        "</div>" +
        '<div style="padding:14px 16px 16px;display:flex;flex-direction:column;flex:1">' +
        '<div style="display:flex;align-items:flex-start;gap:8px">' +
        '<span style="flex:1;font-size:17px;font-weight:600;color:var(--text);text-decoration:none;line-height:1.35">' +
        esc(t.name) +
        "</span>" +
        "</div>" +
        '<div style="font-size:13px;color:var(--muted);margin-top:3px">' +
        icon("calendar", 14, "margin-right:5px;vertical-align:-2px") +
        esc(fmtRange(t.start_date, t.end_date)) +
        "</div>" +
        '<div style="display:flex;gap:16px;margin-top:14px;font-size:13px;color:var(--muted)">' +
        '<span><b style="color:var(--text)">' +
        t.place_count +
        "</b> 个地点</span>" +
        '<span><b style="color:var(--text)">' +
        t.route_count +
        "</b> 条路线</span>" +
        '<span style="margin-left:auto;color:var(--primary-dark);font-weight:500">' +
        esc(fmtKm(t.total_km)) +
        "</span>" +
        "</div>" +
        "</div>" +
        "</article>"
      );
    }

    function render() {
      grid.innerHTML = trips.map(cardHtml).join("");
      var cards = [].slice.call(grid.children);
      cards.forEach(function (card, i) {
        card.addEventListener("click", function () {
          window.location.href = "./" + encodeURIComponent(trips[i].id) + "/index.html";
        });
      });
      setupThumbs();
    }

    function applyFilter() {
      var q = searchEl.value.trim().toLowerCase();
      clearEl.style.display = searchEl.value ? "" : "none";
      var shown = 0;
      var cards = [].slice.call(grid.children);
      cards.forEach(function (card, i) {
        var match = !q || trips[i].name.toLowerCase().indexOf(q) >= 0;
        card.style.display = match ? "" : "none";
        if (match) shown++;
      });
      if (trips.length === 0) {
        grid.style.display = "none";
        emptyEl.style.display = "";
        emptyEl.innerHTML = '<div class="empty-dashed" style="padding:56px 24px;font-size:14px">还没有行程</div>';
      } else if (shown === 0) {
        grid.style.display = "none";
        emptyEl.style.display = "";
        emptyEl.innerHTML = '<div class="empty-dashed" style="padding:56px 24px;font-size:14px">没有匹配“' + esc(searchEl.value.trim()) + "”的行程</div>";
      } else {
        grid.style.display = "grid";
        emptyEl.style.display = "none";
      }
    }

    // ---------- 卡片真实底图缩略图（MapLibre，无交互） ----------
    var createdThumbs = [];
    function setupThumbs() {
      createdThumbs.forEach(function (cleanup) {
        try {
          cleanup();
        } catch (e) {}
      });
      createdThumbs = [];
      var els = [].slice.call(grid.querySelectorAll(".thumb-map[data-thumb]"));
      els.forEach(function (el) {
        var i = Number(el.getAttribute("data-thumb"));
        var t = trips[i];
        if (!t) return;
        var make = function () {
          createThumb(el, t);
        };
        if (typeof IntersectionObserver === "undefined") {
          make();
          return;
        }
        var io = new IntersectionObserver(
          function (entries) {
            if (
              entries.some(function (e) {
                return e.isIntersecting;
              })
            ) {
              io.disconnect();
              make();
            }
          },
          { rootMargin: "240px" }
        );
        io.observe(el);
      });
    }
    function createThumb(el, t) {
      if (!window.maplibregl || !DATA.style_url) return;
      var lib = window.maplibregl;
      try {
        lib.setWorkerUrl(assetBase + "assets/maplibre/maplibre-gl-csp-worker.js");
      } catch (e) {}
      var places = t.preview || [];
      var lines = t.route_preview || [];
      var lngs = places.map(function (p) {
        return p.lng;
      });
      var lats = places.map(function (p) {
        return p.lat;
      });
      lines.forEach(function (l) {
        l.points.forEach(function (p) {
          lats.push(p[0]);
          lngs.push(p[1]);
        });
      });
      if (!lngs.length) return;
      var minLng = Math.min.apply(null, lngs),
        maxLng = Math.max.apply(null, lngs);
      var minLat = Math.min.apply(null, lats),
        maxLat = Math.max.apply(null, lats);
      var pinSize = thumbPinSize(Math.max(maxLng - minLng, maxLat - minLat));
      var ph = el.firstElementChild; // 「地图预览」占位，地图加载完成后移除
      var map = new lib.Map({
        container: el,
        style: DATA.style_url,
        interactive: false,
        attributionControl: false,
        // 便于把画布烘焙成缩略图缓存
        preserveDrawingBuffer: true,
        center: [(minLng + maxLng) / 2, (minLat + maxLat) / 2],
        zoom: 4,
      });
      var markers = [];
      // 相机适配不依赖样式与瓦片，创建后立即执行，避免等 load 才缩放
      if (lngs.length > 1 && (maxLng > minLng || maxLat > minLat)) {
        map.fitBounds(
          [
            [minLng, minLat],
            [maxLng, maxLat],
          ],
          { padding: 26, maxZoom: 12, duration: 0 }
        );
      } else {
        map.jumpTo({ center: [minLng, minLat], zoom: 11 });
      }
      map.once("style.load", function () {
        if (lines.length) {
          map.addSource("thumb-routes", {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: lines
                .filter(function (l) { return l.points.length > 1; })
                .map(function (l) {
                  return {
                    type: "Feature",
                    properties: { color: l.color, dash: l.dash ? 1 : 0 },
                    geometry: {
                      type: "LineString",
                      coordinates: l.points.map(function (p) { return [p[1], p[0]]; }),
                    },
                  };
                }),
            },
          });
          map.addLayer({
            id: "thumb-routes-solid",
            type: "line",
            source: "thumb-routes",
            filter: ["==", ["get", "dash"], 0],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": ["get", "color"], "line-width": 2.6, "line-opacity": 0.92 },
          });
          map.addLayer({
            id: "thumb-routes-dash",
            type: "line",
            source: "thumb-routes",
            filter: ["==", ["get", "dash"], 1],
            layout: { "line-cap": "butt", "line-join": "round" },
            paint: {
              "line-color": ["get", "color"],
              "line-width": 2.4,
              "line-opacity": 0.92,
              "line-dasharray": [2, 1.6],
            },
          });
          map.addSource("thumb-route-ends", {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: lines.reduce(function (acc, l) {
                if (l.points.length < 2) return acc;
                var ends = [l.points[0], l.points[l.points.length - 1]];
                ends.forEach(function (p) {
                  acc.push({
                    type: "Feature",
                    properties: { color: l.color },
                    geometry: { type: "Point", coordinates: [p[1], p[0]] },
                  });
                });
                return acc;
              }, []),
            },
          });
          map.addLayer({
            id: "thumb-route-ends",
            type: "circle",
            source: "thumb-route-ends",
            paint: {
              "circle-radius": 3.4,
              "circle-color": "#ffffff",
              "circle-stroke-color": ["get", "color"],
              "circle-stroke-width": 2,
            },
          });
        }
        places.forEach(function (p) {
          var mEl = document.createElement("div");
          mEl.className = "pin thumb-pin" + (p.status === "visited" ? " visited" : "");
          mEl.style.width = pinSize + "px";
          mEl.style.height = pinSize + "px";
          markers.push(new lib.Marker({ element: mEl, anchor: "center" }).setLngLat([p.lng, p.lat]).addTo(map));
        });
        if (ph && ph.parentNode === el) ph.parentNode.removeChild(ph);

        // 瓦片全部就绪后把底图 + 路线烘焙成图片缓存，连同标记点屏幕坐标一起存
        map.once("idle", function () {
          try {
            var src = map.getCanvas().toDataURL("image/png");
            var pins = places.map(function (p) {
              var pt = map.project([p.lng, p.lat]);
              return {
                x: Math.round(pt.x * 10) / 10,
                y: Math.round(pt.y * 10) / 10,
                visited: p.status === "visited",
              };
            });
            writeThumbCache(t, { src: src, pins: pins, pinSize: pinSize });
          } catch (err) {}
        });
      });
      createdThumbs.push(function () {
        markers.forEach(function (m) {
          m.remove();
        });
        markers = [];
        map.remove();
      });
    }

    // ---------- 事件 ----------
    searchEl.addEventListener("input", applyFilter);
    clearEl.addEventListener("click", function () {
      searchEl.value = "";
      applyFilter();
      searchEl.focus();
    });

    if (trips.length === 0) {
      grid.innerHTML = "";
      emptyEl.style.display = "";
      emptyEl.innerHTML = '<div class="empty-dashed" style="padding:56px 24px;font-size:14px">还没有行程</div>';
      return;
    }
    render();
    applyFilter();
  }

  // ============================================================
  // 行程详情页
  // ============================================================
  function initDetail() {
    var trip = DATA.trip;
    var ALL_PLACES = DATA.places || [];
    var ROUTES = DATA.routes || [];
    var COLLECTIONS = DATA.collections || [];
    var visiblePlaces = ALL_PLACES.filter(function (p) {
      return !p.is_route_endpoint_only;
    });
    var placeById = {};
    ALL_PLACES.forEach(function (p) {
      placeById[p.id] = p;
    });
    var routeById = {};
    ROUTES.forEach(function (r) {
      routeById[r.id] = r;
    });
    var collectionById = {};
    COLLECTIONS.forEach(function (c) {
      collectionById[c.id] = c;
    });

    var CATEGORIES = ["landmark", "food", "lodging", "shopping", "transport", "other"];
    var CATEGORY_LABELS = {
      landmark: "景点",
      food: "餐饮",
      lodging: "住宿",
      shopping: "购物",
      transport: "交通枢纽",
      other: "其他",
    };
    var SELECTABLE_TRANSPORTS = ["car", "plane", "train", "walk", "ferry"];

    var hiddenKey = "travelmap.static.hiddenCollectionIds." + trip.id;

    var state = {
      tab: "places",
      panelOpen: true,
      selectedPlaceId: null,
      selectedRouteId: null,
      filterQ: "",
      filters: { categories: [], transport: "all" },
      showPlaces: true,
      showRoutes: true,
      showPlaceLabels: false,
      showRouteLabels: false,
      hiddenCollectionIds: (function () {
        var s = {};
        try {
          var raw = window.localStorage.getItem(hiddenKey);
          var list = raw ? JSON.parse(raw) : [];
          if (Array.isArray(list)) {
            list.forEach(function (x) {
              if (typeof x === "string") s[x] = 1;
            });
          }
        } catch (e) {}
        return s;
      })(),
      collapsedCollectionIds: {},
    };

    // ---------- DOM ----------
    var mapEl = document.getElementById("map");
    var dockEl = document.getElementById("tm-dock");
    var panelEl = document.getElementById("tm-panel");
    var listEl = document.getElementById("tm-panel-list");
    var tabPlaces = document.getElementById("tm-tab-places");
    var tabRoutes = document.getElementById("tm-tab-routes");
    var countPlacesEl = document.getElementById("tm-count-places");
    var countRoutesEl = document.getElementById("tm-count-routes");
    var foldAllBtn = document.getElementById("tm-fold-all");
    var hideAllBtn = document.getElementById("tm-hide-all");
    var locateAllBtn = document.getElementById("tm-locate-all");
    var layersBtn = document.getElementById("tm-layers-btn");
    var layersPop = document.getElementById("tm-layers-pop");
    var layersBackdrop = document.getElementById("tm-layers-backdrop");
    var chkPlaces = document.getElementById("tm-chk-places");
    var chkRoutes = document.getElementById("tm-chk-routes");
    var chkPlaceLabels = document.getElementById("tm-chk-place-labels");
    var chkRouteLabels = document.getElementById("tm-chk-route-labels");
    var collapsePanelBtn = document.getElementById("tm-collapse-panel");
    var reopenPanelBtn = document.getElementById("tm-reopen-panel");
    var searchRow = document.getElementById("tm-search-row");
    var filterQEl = document.getElementById("tm-filter-q");
    var filterClearEl = document.getElementById("tm-filter-clear");
    var filterBtnEl = document.getElementById("tm-filter-btn");
    var filterChipWrap = document.getElementById("tm-filter-chip-wrap");
    var filterChip = document.getElementById("tm-filter-chip");
    var footStat = document.getElementById("tm-foot-stat");
    var backBtn = document.getElementById("tm-back");

    countPlacesEl.textContent = String(visiblePlaces.length);
    countRoutesEl.textContent = String(ROUTES.length);

    // ---------- 文本工具 ----------
    function placeLabel(p, fallback) {
      if (!p) return fallback || "";
      var alias = p.alias && p.alias.trim();
      return alias || p.name || fallback || "";
    }
    function placeFullTitle(p, fallback) {
      if (!p) return fallback || "";
      var alias = p.alias && p.alias.trim();
      return alias && p.name && alias !== p.name ? alias + "（" + p.name + "）" : p.name || fallback || "";
    }
    function fmtKmRoute(km) {
      if (km == null || km <= 0) return "距离未知";
      return km < 1 ? Math.round(km * 1000) + " m" : km < 100 ? km.toFixed(1) + " km" : Math.round(km).toLocaleString() + " km";
    }
    function fmtKmStat(km) {
      return km < 100 ? km.toFixed(1) + " km" : Math.round(km).toLocaleString() + " km";
    }
    function fmtDateShort(d) {
      return d ? d.slice(5).replace("-", ".") : "";
    }
    function fmtDateFull(d) {
      if (!d) return "出发日期未定";
      var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(d);
      if (!m) return d;
      return m[1] + "年" + Number(m[2]) + "月" + Number(m[3]) + "日";
    }
    function visitTimeShort(v) {
      if (!v) return "";
      return v.slice(0, 10).slice(5);
    }
    function isMobileNow() {
      return typeof window !== "undefined" && window.innerWidth <= 760;
    }

    // ---------- 筛选匹配（与主站一致） ----------
    function filtersActive() {
      return state.filters.categories.length > 0 || state.filters.transport !== "all";
    }
    function matchesFilters(p) {
      if (state.filters.categories.length && state.filters.categories.indexOf(p.category) < 0) return false;
      return true;
    }
    function matchesQuery(p) {
      var q = state.filterQ.trim().toLowerCase();
      if (!q) return true;
      return (
        (p.name || "").toLowerCase().indexOf(q) >= 0 ||
        (p.alias || "").toLowerCase().indexOf(q) >= 0 ||
        (p.city || "").toLowerCase().indexOf(q) >= 0 ||
        (p.country || "").toLowerCase().indexOf(q) >= 0
      );
    }
    function listPlacesNow() {
      return visiblePlaces.filter(function (p) {
        return matchesQuery(p) && (!filtersActive() || matchesFilters(p));
      });
    }
    function fadedPlaceIds() {
      var ids = {};
      visiblePlaces.forEach(function (p) {
        if (!matchesQuery(p) || (filtersActive() && !matchesFilters(p))) ids[p.id] = 1;
      });
      return ids;
    }

    // ---------- 列表渲染 ----------
    function placeRowHtml(p) {
      var visit = visitTimeShort(p.visit_time);
      return (
        '<div class="plist-row' +
        (state.selectedPlaceId === p.id ? " selected" : "") +
        '" id="plist-row-' +
        esc(p.id) +
        '" data-place-id="' +
        esc(p.id) +
        '">' +
        '<span class="plist-idx">' +
        p.sort_order +
        "</span>" +
        '<div class="plist-main">' +
        '<div class="plist-name"' +
        (p.alias ? ' title="' + esc(p.name) + '"' : "") +
        ">" +
        esc(placeLabel(p)) +
        "</div>" +
        '<div class="plist-sub"><span class="plist-cat" title="' +
        esc(p.category_label) +
        '" aria-label="' +
        esc(p.category_label) +
        '">' +
        esc(p.icon || "📍") +
        "</span>" +
        (visit ? '<span class="plist-dot"></span><span class="plist-time">' + esc(visit) + "</span>" : "") +
        "</div>" +
        "</div>" +
        "</div>"
      );
    }

    function renderPlacesList() {
      var sorted = visiblePlaces.slice().sort(function (a, b) {
        return a.sort_order - b.sort_order;
      });
      var shown = sorted.filter(function (p) {
        return matchesQuery(p) && (!filtersActive() || matchesFilters(p));
      });
      if (!visiblePlaces.length) {
        listEl.innerHTML = '<div class="empty-dashed" style="margin-top:12px">还没有地点</div>';
      } else if (!shown.length) {
        listEl.innerHTML = '<div class="empty-dashed" style="margin-top:12px">没有符合条件的地点</div>';
      } else {
        listEl.innerHTML = shown.map(placeRowHtml).join("");
      }
    }

    function sortRoutes(list) {
      var orderOf = function (id) {
        var p = placeById[id];
        return p ? p.sort_order : Number.MAX_SAFE_INTEGER;
      };
      return list.slice().sort(function (a, b) {
        if (a.depart_date && b.depart_date) {
          if (a.depart_date < b.depart_date) return -1;
          if (a.depart_date > b.depart_date) return 1;
          return orderOf(a.from_place_id) - orderOf(b.from_place_id);
        }
        if (a.depart_date) return -1;
        if (b.depart_date) return 1;
        return orderOf(a.from_place_id) - orderOf(b.from_place_id) || orderOf(a.to_place_id) - orderOf(b.to_place_id);
      });
    }

    function groupedRoutes() {
      var map = {};
      COLLECTIONS.forEach(function (c) {
        map[c.id] = [];
      });
      ROUTES.forEach(function (r) {
        var key = r.collection_id && map[r.collection_id] ? r.collection_id : COLLECTIONS[0] && COLLECTIONS[0].id;
        if (key) map[key].push(r);
      });
      Object.keys(map).forEach(function (k) {
        map[k] = sortRoutes(map[k]);
      });
      return map;
    }

    function routeRowHtml(r, c) {
      var fromP = placeById[r.from_place_id];
      var toP = placeById[r.to_place_id];
      var from = placeLabel(fromP, "（已删除）");
      var to = placeLabel(toP, "（已删除）");
      var fromFull = fromP && fromP.alias && fromP.alias.trim() ? from + "（" + fromP.name + "）" : from;
      var toFull = toP && toP.alias && toP.alias.trim() ? to + "（" + toP.name + "）" : to;
      var hasTemp = !!(fromP && fromP.is_route_endpoint_only) || !!(toP && toP.is_route_endpoint_only);
      var sub = "· " + esc(fmtKmRoute(r.distance_km));
      if (r.carrier_note) sub += " · " + esc(r.carrier_note);
      if (r.depart_time || r.arrive_time) sub += " · " + esc(r.depart_time || "--:--") + "→" + esc(r.arrive_time || "--:--");
      return (
        '<div class="rlist-row' +
        (state.selectedRouteId === r.id ? " active" : "") +
        '" data-route-id="' +
        esc(r.id) +
        '" title="点击查看">' +
        '<span class="rlist-colorbar' +
        (c.color ? " set" : "") +
        '"' +
        (c.color ? ' style="background:' + esc(c.color) + '"' : "") +
        " aria-hidden></span>" +
        '<span class="rlist-body">' +
        '<span class="rlist-name" title="' +
        esc(fromFull + " → " + toFull) +
        '"><span class="rlist-from">' +
        esc(from) +
        '</span><span class="rlist-arrow">→</span><span class="rlist-to">' +
        esc(to) +
        "</span></span>" +
        '<span class="rlist-meta">' +
        '<span class="rlist-date' +
        (r.depart_date ? "" : " muted") +
        '">' +
        esc(fmtDateShort(r.depart_date) || "未定") +
        "</span>" +
        '<span class="rlist-tx">' +
        transportIconHtml(r.transport, 18) +
        esc(transportText(r.transport)) +
        "</span>" +
        '<span class="rlist-sub-text">' +
        sub +
        "</span>" +
        (hasTemp ? '<span class="chip tmp rlist-tmp">临时地点</span>' : "") +
        "</span>" +
        "</span>" +
        "</div>"
      );
    }

    function collectionHtml(c, grouped) {
      var list = grouped[c.id] || [];
      var collapsed = !!state.collapsedCollectionIds[c.id];
      var hidden = !!state.hiddenCollectionIds[c.id];
      var rows = collapsed
        ? ""
        : '<div class="rcoll-body">' +
          (list.length
            ? list
                .map(function (r) {
                  return routeRowHtml(r, c);
                })
                .join("")
            : '<div class="rcoll-empty">暂无路线</div>') +
          "</div>";
      return (
        '<section class="rcoll' +
        (collapsed ? " collapsed" : "") +
        (hidden ? " rcoll-hidden" : "") +
        '" data-collection-id="' +
        esc(c.id) +
        '">' +
        '<div class="rcoll-head" data-act="fold" title="' +
        (collapsed ? "点击展开集合" : "点击收起集合") +
        '">' +
        '<button class="rcoll-fold" data-act="fold" aria-label="' +
        (collapsed ? "展开集合" : "收起集合") +
        '"><span class="rcoll-chev' +
        (collapsed ? "" : " open") +
        '">' +
        icon("chevronRight", 14) +
        "</span></button>" +
        '<span class="rcoll-color-dot' +
        (c.color ? " set" : "") +
        '"' +
        (c.color ? ' style="background:' + esc(c.color) + ";cursor:default" : ' style="cursor:default"') +
        ' title="' +
        (c.color ? "连线颜色 " + esc(c.color) : "默认线色（按交通方式）") +
        '"></span>' +
        '<span class="rcoll-name" title="' +
        esc(c.name) +
        '">' +
        esc(c.name) +
        "</span>" +
        '<span class="rcoll-count">' +
        list.length +
        "</span>" +
        '<div class="rcoll-actions">' +
        '<button class="rcoll-icon rcoll-eye' +
        (hidden ? " off" : "") +
        '" data-act="eye" title="' +
        (hidden ? "在地图上显示该集合的路线" : "在地图上隐藏该集合的路线") +
        '" aria-label="' +
        (hidden ? "显示该集合的路线" : "隐藏该集合的路线") +
        '" aria-pressed="' +
        (hidden ? "true" : "false") +
        '">' +
        icon(hidden ? "eyeOff" : "eye", 14) +
        "</button>" +
        '<button class="rcoll-icon" data-act="locate" title="定位该集合全部地点" aria-label="定位该集合全部地点">' +
        icon("locate", 14) +
        "</button>" +
        "</div>" +
        "</div>" +
        rows +
        "</section>"
      );
    }

    function renderRoutesList() {
      var grouped = groupedRoutes();
      var html = '<div class="rcolls">' + COLLECTIONS.map(function (c) { return collectionHtml(c, grouped); }).join("");
      if (!ROUTES.length) {
        html += '<div class="empty-dashed" style="margin-top:4px">还没有路线</div>';
      }
      html += "</div>";
      listEl.innerHTML = html;
    }

    function renderPanel() {
      tabPlaces.className = state.tab === "places" ? "active" : "";
      tabRoutes.className = state.tab === "routes" ? "active" : "";
      searchRow.style.display = state.tab === "places" ? "" : "none";
      foldAllBtn.style.display = state.tab === "routes" ? "" : "none";
      filterChipWrap.style.display = state.tab === "places" && filtersActive() ? "" : "none";
      if (filtersActive()) {
        filterChip.innerHTML = "筛选结果 " + listPlacesNow().length + " 个地点 " + icon("close", 11);
      }
      if (state.tab === "places") renderPlacesList();
      else renderRoutesList();
      footStat.textContent =
        state.tab === "places" ? "共 " + visiblePlaces.length + " 个地点" : "按出发日期排序 · 共 " + ROUTES.length + " 条路线";
      var allCollapsed =
        COLLECTIONS.length > 0 &&
        COLLECTIONS.every(function (c) {
          return !!state.collapsedCollectionIds[c.id];
        });
      foldAllBtn.title = allCollapsed ? "展开全部集合" : "折叠全部集合";
      foldAllBtn.setAttribute("aria-label", allCollapsed ? "展开全部集合" : "折叠全部集合");
      foldAllBtn.innerHTML = icon(allCollapsed ? "chevronRight" : "chevronDown", 15);
      foldAllBtn.disabled = !COLLECTIONS.length;
      var allHidden =
        COLLECTIONS.length > 0 &&
        COLLECTIONS.every(function (c) {
          return !!state.hiddenCollectionIds[c.id];
        });
      hideAllBtn.title = allHidden ? "显示所有路线" : "隐藏所有路线";
      hideAllBtn.setAttribute("aria-label", allHidden ? "显示所有路线" : "隐藏所有路线");
      hideAllBtn.innerHTML = icon(allHidden ? "eye" : "eyeOff", 15);
      hideAllBtn.disabled = !COLLECTIONS.length;
    }

    // ---------- 只读详情卡 ----------
    function placeCardHtml(p) {
      var label = placeLabel(p);
      var sub = [p.city, p.country].filter(Boolean).join(" · ");
      var chips = [];
      chips.push('<span class="chip">' + (p.status === "visited" ? "已去" : "想去") + "</span>");
      chips.push('<span class="chip">' + esc(p.category_label) + "</span>");
      if (p.status === "visited" && p.visited_date) chips.push('<span class="chip">到访 ' + esc(p.visited_date) + "</span>");
      if (p.visit_time) chips.push('<span class="chip">' + esc(p.visit_time) + "</span>");
      return (
        '<div class="card place-card-panel">' +
        '<button class="card-close" title="关闭" aria-label="关闭">' +
        icon("close", 16) +
        "</button>" +
        '<div class="place-card-head">' +
        '<span class="cat-badge">' +
        esc(p.icon || "📍") +
        "</span>" +
        '<div style="min-width:0;flex:1">' +
        '<div class="place-card-title">' +
        esc(label) +
        "</div>" +
        (sub ? '<div class="place-card-sub">' + esc(sub) + "</div>" : "") +
        "</div>" +
        "</div>" +
        '<div class="rvd-meta">' +
        chips.join("") +
        "</div>" +
        '<div class="place-card-meta"><span>' +
        icon("pin", 14) +
        esc(p.lat.toFixed(5)) +
        ", " +
        esc(p.lng.toFixed(5)) +
        "</span></div>" +
        (p.notes
          ? '<p class="place-card-notes" style="display:block;overflow:visible;-webkit-line-clamp:unset;white-space:pre-wrap;color:var(--text);font-size:13px;margin-top:10px">' +
            esc(p.notes) +
            "</p>"
          : "") +
        "</div>"
      );
    }

    function routeCardHtml(r) {
      var fromP = placeById[r.from_place_id];
      var toP = placeById[r.to_place_id];
      var fromName = placeLabel(fromP, "（已删除）");
      var toName = placeLabel(toP, "（已删除）");
      var fromTemp = !!(fromP && fromP.is_route_endpoint_only);
      var toTemp = !!(toP && toP.is_route_endpoint_only);
      var showTimes = !!(r.depart_time || r.arrive_time);
      var col = r.collection_id ? collectionById[r.collection_id] : null;
      var images = r.ticket_images || [];
      var html =
        '<div class="card route-card-panel route-detail-panel">' +
        '<button class="card-close" title="关闭" aria-label="关闭">' +
        icon("close", 16) +
        "</button>" +
        '<div class="rvd-head">' +
        '<span class="rvd-transport">' +
        transportIconHtml(r.transport, 18) +
        "<span>" +
        esc(transportText(r.transport)) +
        "</span></span>" +
        (r.carrier_note ? '<span class="rvd-carrier">' + esc(r.carrier_note) + "</span>" : "") +
        "</div>" +
        '<div class="rvd-route">' +
        '<div class="rvd-end">' +
        (showTimes ? '<div class="rvd-time">' + esc(r.depart_time || "--:--") + "</div>" : "") +
        '<div class="rvd-place"' +
        (fromP && fromP.name ? ' title="' + esc(fromP.name) + '"' : "") +
        ">" +
        esc(fromName) +
        "</div>" +
        (fromTemp ? '<span class="chip tmp">临时</span>' : "") +
        "</div>" +
        '<div class="rvd-mid" aria-hidden>' +
        icon("arrowRight", 16) +
        "</div>" +
        '<div class="rvd-end rvd-end-to">' +
        (showTimes ? '<div class="rvd-time">' + esc(r.arrive_time || "--:--") + "</div>" : "") +
        '<div class="rvd-place"' +
        (toP && toP.name ? ' title="' + esc(toP.name) + '"' : "") +
        ">" +
        esc(toName) +
        "</div>" +
        (toTemp ? '<span class="chip tmp">临时</span>' : "") +
        "</div>" +
        "</div>" +
        '<div class="rvd-meta">' +
        '<span class="chip">' +
        esc(fmtDateFull(r.depart_date)) +
        "</span>" +
        '<span class="chip">' +
        esc(fmtKmRoute(r.distance_km)) +
        "</span>" +
        (col ? '<span class="chip">' + esc(col.name) + "</span>" : "") +
        "</div>";
      if (images.length) {
        html +=
          '<div class="rvd-tickets"><div class="rvd-tickets-title">机票图片 <span class="rvd-tickets-count">' +
          images.length +
          '</span></div><div class="ticket-grid rvd-ticket-grid">' +
          images
            .map(function (img, i) {
              return (
                '<div class="ticket-cell"><button type="button" class="ticket-thumb" data-ticket="' +
                i +
                '" title="查看大图" aria-label="查看机票图片大图"><img ' + (DATA.encryptedTickets ? 'data-encrypted-ticket' : 'src') + '="' +
                esc(img.url) +
                '" alt="机票图片"></button></div>'
              );
            })
            .join("") +
          "</div></div>";
        html += '<div class="route-card-actions"><span class="rvd-hint">点击图片可看大图</span></div>';
      } else if (r.transport === "plane") {
        html += '<div class="rvd-empty-tickets">还没有上传机票图片</div>';
      }
      html += "</div>";
      return html;
    }

    function renderDock() {
      if (state.selectedPlaceId && placeById[state.selectedPlaceId]) {
        dockEl.innerHTML = placeCardHtml(placeById[state.selectedPlaceId]);
        dockEl.style.display = "";
      } else if (state.selectedRouteId && routeById[state.selectedRouteId]) {
        dockEl.innerHTML = routeCardHtml(routeById[state.selectedRouteId]);
        dockEl.style.display = "";
      } else {
        dockEl.innerHTML = "";
        dockEl.style.display = "none";
      }
    }

    function updateMobileClass() {
      var detailOpen = isMobileNow() && !!(state.selectedPlaceId || state.selectedRouteId);
      panelEl.classList.toggle("mobile-detail-open", detailOpen);
    }

    function syncUrl() {
      try {
        var params = new URLSearchParams(window.location.search);
        params.delete("place");
        params.delete("route");
        if (state.selectedPlaceId) params.set("place", state.selectedPlaceId);
        if (state.selectedRouteId) params.set("route", state.selectedRouteId);
        var qs = params.toString();
        window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));
      } catch (e) {}
    }

    // ---------- 浮层 ----------
    function closeLayers() {
      layersPop.style.display = "none";
      layersBackdrop.style.display = "none";
      layersBtn.removeAttribute("data-active");
    }
    function closeOverlays() {
      closeLayers();
      closeFilterModal();
    }

    function clearSelection() {
      state.selectedPlaceId = null;
      state.selectedRouteId = null;
      renderDock();
      renderPanel();
      renderMarkers();
      renderRoutes();
      updateMobileClass();
      syncUrl();
    }

    function openPlaceCard(id, opts) {
      if (!placeById[id]) return;
      closeOverlays();
      state.selectedPlaceId = id;
      state.selectedRouteId = null;
      renderDock();
      renderPanel();
      renderMarkers();
      renderRoutes();
      updateMobileClass();
      syncUrl();
      if (opts && opts.focus) focusPlace(id);
      if (opts && opts.scroll) scrollPlaceIntoView(id);
    }

    function openRouteCard(id, opts) {
      if (!routeById[id]) return;
      closeOverlays();
      state.selectedRouteId = id;
      state.selectedPlaceId = null;
      renderDock();
      renderPanel();
      renderMarkers();
      renderRoutes();
      updateMobileClass();
      syncUrl();
      if (!opts || opts.fit !== false) fitRouteInView(id);
    }

    /** 把地点行滚动到列表可视区；被筛选隐藏时放宽筛选后重试（与主站一致） */
    function scrollPlaceIntoView(id) {
      setPanelOpen(true);
      if (state.tab !== "places") {
        state.tab = "places";
        renderPanel();
      }
      var scrollRowToCenter = function () {
        var el = document.getElementById("plist-row-" + id);
        if (!el) return false;
        var list = listEl;
        var r = el.getBoundingClientRect();
        var lr = list.getBoundingClientRect();
        var top = list.scrollTop + (r.top - lr.top) - (lr.height - r.height) / 2;
        list.scrollTo({ top: Math.max(0, top) });
        return true;
      };
      setTimeout(function () {
        if (scrollRowToCenter()) return;
        state.filterQ = "";
        filterQEl.value = "";
        filterClearEl.style.display = "none";
        state.filters = { categories: [], transport: "all" };
        renderPanel();
        setTimeout(scrollRowToCenter, 160);
      }, 120);
    }

    function setPanelOpen(open) {
      state.panelOpen = open;
      panelEl.style.display = open ? "" : "none";
      reopenPanelBtn.style.display = open ? "none" : "";
      if (open) renderPanel();
      if (map) {
        setTimeout(function () {
          map.resize();
        }, 0);
      }
    }

    // ---------- 筛选弹窗（只读） ----------
    var filterOverlay = null;
    function openFilterModal() {
      closeLayers();
      closeProviderMenu();
      if (!filterOverlay) {
        filterOverlay = document.createElement("div");
        filterOverlay.className = "overlay";
        filterOverlay.style.display = "none";
        filterOverlay.addEventListener("click", closeFilterModal);
        document.body.appendChild(filterOverlay);
      }
      renderFilterModal();
      filterOverlay.style.display = "";
    }
    function closeFilterModal() {
      if (filterOverlay) filterOverlay.style.display = "none";
    }

    function statBoxHtml(label, value) {
      return (
        '<div style="background:var(--surface-2);border-radius:12px;padding:10px 12px">' +
        '<div style="font-size:20px;font-weight:700;color:var(--text)">' +
        esc(value) +
        "</div>" +
        '<div class="muted" style="font-size:12px">' +
        esc(label) +
        "</div>" +
        "</div>"
      );
    }

    function renderFilterModal() {
      if (!filterOverlay) return;
      var matchedPlaces = visiblePlaces.filter(matchesFilters);
      var matchedRoutes = ROUTES.filter(function (r) {
        return state.filters.transport === "all" || r.transport === state.filters.transport;
      });
      var totalKm = matchedRoutes.reduce(function (n, r) {
        return n + (r.distance_km || 0);
      }, 0);
      var placeCount = matchedPlaces.length;
      var countries = {};
      visiblePlaces.forEach(function (p) {
        if (p.country) countries[p.country] = 1;
      });
      var countryCount = Object.keys(countries).length;

      var byTransport = [];
      var kmByT = {};
      matchedRoutes.forEach(function (r) {
        kmByT[r.transport] = (kmByT[r.transport] || 0) + (r.distance_km || 0);
      });
      Object.keys(kmByT).forEach(function (t) {
        byTransport.push([t, kmByT[t]]);
      });
      byTransport.sort(function (a, b) {
        return b[1] - a[1];
      });
      var maxTransportKm = Math.max.apply(null, [1].concat(byTransport.map(function (x) { return x[1]; })));

      var transportBars = "";
      if (byTransport.length) {
        transportBars =
          '<div style="margin-bottom:18px"><div class="muted" style="font-size:12px;font-weight:600;margin-bottom:8px">按交通方式距离</div>' +
          byTransport
            .map(function (pair) {
              var t = pair[0],
                km = pair[1];
              return (
                '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:12px">' +
                '<span style="width:62px;color:var(--muted);display:inline-flex;align-items:center;gap:4px">' +
                transportIconHtml(t, 16) +
                esc(t === "pending" ? "待定" : TRANSPORT_LABELS[t] || t) +
                "</span>" +
                '<div style="flex:1;height:8px;background:var(--surface-2);border-radius:4px;overflow:hidden"><div style="width:' +
                (km / maxTransportKm) * 100 +
                "%;height:100%;background:" +
                (TRANSPORT_COLOR[t] || "#4a6fa5") +
                '"></div></div>' +
                '<span style="width:58px;text-align:right;color:var(--text)">' +
                esc(fmtKmStat(km)) +
                "</span>" +
                "</div>"
              );
            })
            .join("") +
          "</div>";
      }

      var catChips = CATEGORIES.map(function (c) {
        var active = state.filters.categories.indexOf(c) >= 0;
        return (
          '<button type="button" class="chip' +
          (active ? " primary" : "") +
          '" data-cat="' +
          c +
          '" style="cursor:pointer;padding:4px 12px;font-size:12px">' +
          esc(CATEGORY_LABELS[c]) +
          "</button>"
        );
      }).join("");

      var transportOptions =
        '<option value="all"' +
        (state.filters.transport === "all" ? " selected" : "") +
        ">全部</option>" +
        SELECTABLE_TRANSPORTS.map(function (t) {
          return '<option value="' + t + '"' + (state.filters.transport === t ? " selected" : "") + ">" + esc(TRANSPORT_LABELS[t]) + "</option>";
        }).join("");

      filterOverlay.innerHTML =
        '<div class="modal" style="max-width:440px;padding:0">' +
        '<div style="display:flex;align-items:center;padding:22px 24px 0">' +
        '<h3 class="modal-title" style="flex:1">搜索与筛选</h3>' +
        '<button class="btn btn-ghost btn-icon" data-act="close" aria-label="关闭">' +
        icon("close", 18) +
        "</button>" +
        "</div>" +
        '<div class="thin-scroll" style="padding:16px 24px 24px;max-height:78vh;overflow:auto">' +
        '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:18px">' +
        statBoxHtml("地点数", String(placeCount)) +
        statBoxHtml("路线距离", fmtKmStat(totalKm)) +
        statBoxHtml("国家数", String(countryCount)) +
        "</div>" +
        transportBars +
        '<hr class="divider">' +
        '<div class="field" style="margin-bottom:14px">' +
        '<label class="label">分类</label>' +
        '<div style="display:flex;flex-wrap:wrap;gap:6px">' +
        catChips +
        "</div>" +
        "</div>" +
        '<div class="field" style="margin-bottom:14px">' +
        '<label class="label">交通方式</label>' +
        '<select class="select" data-act="transport">' +
        transportOptions +
        "</select>" +
        "</div>" +
        '<div style="display:flex;align-items:center;gap:8px;background:var(--primary-tint);border-radius:12px;padding:10px 14px">' +
        '<span style="color:var(--primary-dark);font-size:13px">符合 <b>' +
        placeCount +
        "</b> 个地点 / <b>" +
        matchedRoutes.length +
        "</b> 条路线</span>" +
        '<div style="flex:1"></div>' +
        '<button class="btn-text" data-act="reset">重置</button>' +
        "</div>" +
        (matchedPlaces.length === 0
          ? '<p class="muted" style="font-size:12px;margin-top:10px">没有符合条件的地点，试试放宽筛选。</p>'
          : "") +
        "</div>" +
        "</div>";

      var modal = filterOverlay.firstElementChild;
      modal.addEventListener("click", function (e) {
        e.stopPropagation();
      });
      filterOverlay.querySelector('[data-act="close"]').addEventListener("click", closeFilterModal);
      filterOverlay.querySelector('[data-act="reset"]').addEventListener("click", function () {
        state.filters = { categories: [], transport: "all" };
        applyFiltersChanged();
        renderFilterModal();
      });
      var sel = filterOverlay.querySelector('[data-act="transport"]');
      sel.addEventListener("change", function () {
        state.filters.transport = sel.value;
        applyFiltersChanged();
        renderFilterModal();
      });
      [].slice.call(filterOverlay.querySelectorAll("[data-cat]")).forEach(function (btn) {
        btn.addEventListener("click", function () {
          var c = btn.getAttribute("data-cat");
          var idx = state.filters.categories.indexOf(c);
          if (idx >= 0) state.filters.categories.splice(idx, 1);
          else state.filters.categories.push(c);
          applyFiltersChanged();
          renderFilterModal();
        });
      });
    }

    function applyFiltersChanged() {
      renderPanel();
      renderMarkers();
    }

    // ---------- 机票图片看大图 ----------
    var lightboxEl = null;
    var lbImages = [];
    var lbIndex = 0;
    function openLightbox(images, idx) {
      lbImages = images;
      lbIndex = idx;
      if (!lightboxEl) {
        lightboxEl = document.createElement("div");
        lightboxEl.className = "ticket-lightbox";
        lightboxEl.setAttribute("role", "dialog");
        lightboxEl.setAttribute("aria-label", "机票图片预览");
        lightboxEl.addEventListener("click", closeLightbox);
        document.body.appendChild(lightboxEl);
      }
      renderLightbox();
    }
    function closeLightbox() {
      if (lightboxEl) {
        lightboxEl.parentNode.removeChild(lightboxEl);
        lightboxEl = null;
      }
      lbImages = [];
    }
    function renderLightbox() {
      if (!lightboxEl) return;
      var count = lbImages.length;
      var canNav = count > 1;
      var cur = lbImages[lbIndex];
      lightboxEl.innerHTML =
        '<button type="button" class="ticket-lightbox-close" data-act="close" aria-label="关闭预览">' +
        icon("close", 18) +
        "</button>" +
        (canNav
          ? '<button type="button" class="ticket-lightbox-nav prev" data-act="prev" aria-label="上一张" title="上一张（←）">' +
            icon("chevronRight", 22, "transform:scaleX(-1)") +
            "</button>" +
            '<button type="button" class="ticket-lightbox-nav next" data-act="next" aria-label="下一张" title="下一张（→）">' +
            icon("chevronRight", 22) +
            "</button>" +
            '<div class="ticket-lightbox-count">' +
            (lbIndex + 1) +
            " / " +
            count +
            "</div>"
          : "") +
        '<img class="ticket-lightbox-img" ' + (DATA.encryptedTickets ? 'data-encrypted-ticket' : 'src') + '="' +
        esc(cur.url) +
        '" alt="机票图片">';
      lightboxEl.querySelector('[data-act="close"]').addEventListener("click", function (e) {
        e.stopPropagation();
        closeLightbox();
      });
      var img = lightboxEl.querySelector(".ticket-lightbox-img");
      img.addEventListener("click", function (e) {
        e.stopPropagation();
      });
      if (canNav) {
        var go = function (step) {
          lbIndex = (lbIndex + step + count) % count;
          renderLightbox();
        };
        lightboxEl.querySelector('[data-act="prev"]').addEventListener("click", function (e) {
          e.stopPropagation();
          go(-1);
        });
        lightboxEl.querySelector('[data-act="next"]').addEventListener("click", function (e) {
          e.stopPropagation();
          go(1);
        });
      }
    }

    // ---------- 地图（OSM / MapLibre，对齐主站 TripMapOsm） ----------
    var map = null;
    var ml = null;
    var markerObjs = [];
    var markerEls = {};
    var routeDecorationMarkers = [];

    var SOLID_TRANSPORTS = ["bike", "car", "motorbike", "coach", "plane"];
    var DASHED_TRANSPORTS = ["walk", "ferry", "pending", "train"];
    var ROUTE_COLOR = [
      "coalesce",
      ["get", "lineColor"],
      [
        "match",
        ["get", "transport"],
        "walk",
        "#0e9f8a",
        "train",
        "#d98a2b",
        "plane",
        "#7c5cc4",
        "ferry",
        "#2e8fa6",
        "coach",
        "#4a6fa5",
        "bike",
        "#4a6fa5",
        "car",
        "#4a6fa5",
        "motorbike",
        "#4a6fa5",
        "pending",
        "#9aa6b1",
        "#4a6fa5",
      ],
    ];
    var SOLID_BASE_WIDTH = ["case", ["==", ["get", "transport"], "plane"], 1.3, 3];
    var DASHED_BASE_WIDTH = ["case", ["==", ["get", "transport"], "train"], 1.3, 3];

    // 缩放分档（与 lib/config/zoom-tiers.ts 一致；初始定位完成后动态改写阈值）
    var TIERS_DESC = [
      { id: "near", minZoom: 14, marker: 1.05, line: 1.0, dot: false, dotSize: 0 },
      { id: "default", minZoom: 7, marker: 0.9, line: 0.7, dot: false, dotSize: 0 },
      { id: "far", minZoom: 3.5, marker: 0.6, line: 0.5, dot: false, dotSize: 0 },
      { id: "min", minZoom: -Infinity, marker: 1, line: 0, dot: true, dotSize: 1 },
    ];
    var tierBounds = [14, 7, 3.5, -Infinity];

    function setZoomTierCenter(zoom) {
      var low = Math.max(zoom - 1, 3.5 + 0.01);
      var high = Math.max(zoom + 1, low + 0.01);
      tierBounds[0] = high;
      tierBounds[1] = low;
    }
    function zoomScale(zoom) {
      for (var i = 0; i < TIERS_DESC.length; i++) {
        if (zoom >= tierBounds[i]) {
          return {
            marker: TIERS_DESC[i].marker,
            line: TIERS_DESC[i].line,
            dot: TIERS_DESC[i].dot,
            dotSize: TIERS_DESC[i].dotSize,
            tier: i,
          };
        }
      }
      var last = TIERS_DESC[TIERS_DESC.length - 1];
      return { marker: last.marker, line: 0, dot: last.dot, dotSize: last.dotSize, tier: TIERS_DESC.length - 1 };
    }
    function applyPinScale(zoom) {
      var s = zoomScale(zoom);
      if (mapEl.dataset.zoomTierIndex !== String(s.tier)) {
        mapEl.dataset.zoomTierIndex = String(s.tier);
        mapEl.style.setProperty("--pin-scale", String(s.marker));
        mapEl.style.setProperty("--pin-dot-size", (s.dotSize || 2) + "px");
        if (s.dot) mapEl.setAttribute("data-zoom-tier", TIERS_DESC[s.tier].id);
        else mapEl.removeAttribute("data-zoom-tier");
      }
      return s.tier;
    }
    function zoomTierLineFactors() {
      var entries = [];
      for (var i = 0; i < TIERS_DESC.length; i++) {
        if (isFinite(TIERS_DESC[i].minZoom)) entries.push({ minZoom: tierBounds[i], factor: TIERS_DESC[i].line });
      }
      entries.sort(function (a, b) {
        return a.minZoom - b.minZoom;
      });
      var kept = [];
      entries.forEach(function (e) {
        var prev = kept[kept.length - 1];
        if (prev && !(e.minZoom > prev.minZoom)) return;
        kept.push(e);
      });
      if (kept.length === 1) kept.push({ minZoom: kept[0].minZoom, factor: kept[0].factor });
      return kept;
    }
    function zoomLineWidth(baseExpr, highlightedPx) {
      var expr = ["step", ["zoom"]];
      zoomTierLineFactors().forEach(function (e, i) {
        if (i > 0) expr.push(e.minZoom);
        var out = ["max", 1, ["*", baseExpr, e.factor]];
        if (highlightedPx) out = ["case", ["==", ["get", "highlighted"], 1], highlightedPx, out];
        expr.push(out);
      });
      return expr;
    }

    // 视野计算工具（与 TripMapOsm 一致：从不向地图传 padding，自算中心后无 padding 飞行）
    var MERCATOR_MAX_LAT = 85.05112878;
    function mercatorWorldSize(z) {
      return 512 * Math.pow(2, z);
    }
    function lngToWorldX(lng, size) {
      return ((lng + 180) / 360) * size;
    }
    function latToWorldY(lat, size) {
      var c = Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, lat));
      var s = Math.sin((c * Math.PI) / 180);
      return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size;
    }
    function worldXToLng(x, size) {
      var v = (x / size) * 360 - 180;
      return ((v + 540) % 360) - 180;
    }
    function worldYToLat(y, size) {
      var n = Math.PI - (2 * Math.PI * y) / size;
      return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    }
    function centerForPixel(lng, lat, zoom, width, height, px, py) {
      var size = mercatorWorldSize(zoom);
      var wx = lngToWorldX(lng, size);
      var wy = latToWorldY(lat, size);
      var cxw = wx - (px - width / 2);
      var cyw = wy - (py - height / 2);
      return [worldXToLng(cxw, size), worldYToLat(cyw, size)];
    }
    function paddedCenterPixel(width, height, padding) {
      return [(padding.left + (width - padding.right)) / 2, (padding.top + (height - padding.bottom)) / 2];
    }
    function fitBoundsNoPadding(bbox, padding, maxZoom, duration) {
      var bounds = [
        [bbox[0], bbox[1]],
        [bbox[2], bbox[3]],
      ];
      var cam = map.cameraForBounds(bounds, { padding: padding, maxZoom: maxZoom });
      if (cam && isFinite(cam.zoom) && cam.center) {
        map.flyTo({ center: cam.center, zoom: cam.zoom, duration: duration });
      } else {
        map.fitBounds(bounds, { maxZoom: maxZoom, duration: duration });
      }
    }
    function fitPath(points, padding) {
      if (!map || !points.length) return;
      if (points.length === 1) {
        map.jumpTo({ center: [points[0][1], points[0][0]], zoom: Math.max(map.getZoom(), 13) });
        return;
      }
      var lngs = points.map(function (p) {
        return p[1];
      });
      var lats = points.map(function (p) {
        return p[0];
      });
      fitBoundsNoPadding(
        [Math.min.apply(null, lngs), Math.min.apply(null, lats), Math.max.apply(null, lngs), Math.max.apply(null, lats)],
        padding,
        16,
        600
      );
    }
    function fitToPlaces() {
      if (!map || !ALL_PLACES.length) return;
      if (ALL_PLACES.length === 1) {
        map.jumpTo({ center: [ALL_PLACES[0].lng, ALL_PLACES[0].lat], zoom: 9 });
        return;
      }
      var lngs = ALL_PLACES.map(function (p) {
        return p.lng;
      });
      var lats = ALL_PLACES.map(function (p) {
        return p.lat;
      });
      var mobile = isMobileNow();
      var padding = mobile
        ? { top: 100, right: 40, bottom: Math.max(200, Math.round(window.innerHeight * 0.64)), left: 40 }
        : { top: 100, right: 80, bottom: 100, left: 392 };
      fitBoundsNoPadding(
        [Math.min.apply(null, lngs), Math.min.apply(null, lats), Math.max.apply(null, lngs), Math.max.apply(null, lats)],
        padding,
        13,
        600
      );
    }
    function focusPadding() {
      if (isMobileNow()) {
        return { top: 90, right: 24, bottom: Math.max(220, Math.round(window.innerHeight * 0.56)), left: 24 };
      }
      var left = state.panelOpen ? 392 : 80;
      var right = Math.min(520, Math.max(80, window.innerWidth - 160 - left));
      return { top: 100, right: right, bottom: 120, left: left };
    }
    function initialFitPadding() {
      if (isMobileNow()) {
        return { top: 108, right: 44, bottom: Math.max(200, Math.round(window.innerHeight * 0.64)), left: 44 };
      }
      var canKeepPanel = window.innerWidth - 160 - 392 >= 200;
      var left = state.panelOpen && canKeepPanel ? 392 + 12 : 44;
      return { top: 108, right: 44, bottom: 44, left: left };
    }
    function focusPlace(id) {
      var p = placeById[id];
      if (!p || !map) return;
      var target = 12;
      var padding = focusPadding();
      var el = map.getContainer();
      var c = paddedCenterPixel(el.clientWidth, el.clientHeight, padding);
      var center = centerForPixel(p.lng, p.lat, target, el.clientWidth, el.clientHeight, c[0], c[1]);
      map.flyTo({ center: center, zoom: target, duration: 650 });
    }
    function fitRouteInView(id) {
      var r = routeById[id];
      if (!r || !r.path || r.path.length < 2) return;
      var padding;
      if (isMobileNow()) {
        padding = { top: 100, right: 40, bottom: Math.max(200, Math.round(window.innerHeight * 0.64)), left: 40 };
      } else {
        var canKeepPanel = window.innerWidth - 160 - 392 >= 520;
        var keepPanel = state.panelOpen && canKeepPanel;
        if (state.panelOpen && !canKeepPanel) setPanelOpen(false);
        var left = keepPanel ? 392 : 80;
        var maxRight = Math.max(80, window.innerWidth - 160 - left);
        padding = { top: 100, right: Math.min(520, maxRight), bottom: 140, left: left };
      }
      fitPath(r.path, padding);
    }
    function fitDefaultCollection() {
      if (!map) return;
      var def = null;
      for (var i = 0; i < COLLECTIONS.length; i++) {
        if (COLLECTIONS[i].is_default) {
          def = COLLECTIONS[i].id;
          break;
        }
      }
      if (def == null && COLLECTIONS.length) def = COLLECTIONS[0].id;
      var ids = {};
      ROUTES.forEach(function (r) {
        if (r.collection_id === def) {
          ids[r.from_place_id] = 1;
          ids[r.to_place_id] = 1;
        }
      });
      var pts = [];
      Object.keys(ids).forEach(function (pid) {
        var p = placeById[pid];
        if (p) pts.push([p.lat, p.lng]);
      });
      if (!pts.length) {
        fitToPlaces();
        return;
      }
      ALL_PLACES.forEach(function (p) {
        pts.push([p.lat, p.lng]);
      });
      fitPath(pts, initialFitPadding());
    }
    function focusCollection(collectionId) {
      var list = ROUTES.filter(function (r) {
        return r.collection_id === collectionId;
      });
      var ids = {};
      list.forEach(function (r) {
        ids[r.from_place_id] = 1;
        ids[r.to_place_id] = 1;
      });
      var pts = [];
      var firstId = null;
      Object.keys(ids).forEach(function (pid) {
        var p = placeById[pid];
        if (!p) return;
        pts.push([p.lat, p.lng]);
        if (!firstId) firstId = pid;
      });
      if (!pts.length || !firstId) return;
      if (pts.length === 1) {
        focusPlace(firstId);
        return;
      }
      var padding;
      if (isMobileNow()) {
        padding = { top: 100, right: 40, bottom: Math.max(200, Math.round(window.innerHeight * 0.64)), left: 40 };
      } else {
        var canKeepPanel = window.innerWidth - 160 - 392 >= 200;
        var keepPanel = state.panelOpen && canKeepPanel;
        if (state.panelOpen && !canKeepPanel) setPanelOpen(false);
        var left = keepPanel ? 392 : 80;
        var maxRight = Math.max(40, window.innerWidth - 160 - left);
        padding = { top: 100, right: Math.min(260, maxRight), bottom: 120, left: left };
      }
      fitPath(pts, padding);
    }
    function initZoomTiers() {
      if (!map) return;
      var z = map.getZoom();
      if (z == null || !isFinite(z)) return;
      setZoomTierCenter(z);
      try {
        map.setPaintProperty("route-solid", "line-width", zoomLineWidth(SOLID_BASE_WIDTH, 0));
        map.setPaintProperty("route-dashed", "line-width", zoomLineWidth(DASHED_BASE_WIDTH, 4));
      } catch (e) {}
      delete mapEl.dataset.zoomTierIndex;
      applyPinScale(map.getZoom());
    }

    function mapRoutes() {
      return ROUTES.filter(function (r) {
        return !(r.collection_id && state.hiddenCollectionIds[r.collection_id]);
      });
    }
    function highlightedRouteIds() {
      var ids = {};
      if (state.selectedPlaceId) {
        ROUTES.forEach(function (r) {
          if (r.from_place_id === state.selectedPlaceId || r.to_place_id === state.selectedPlaceId) ids[r.id] = 1;
        });
      }
      if (state.selectedRouteId) ids[state.selectedRouteId] = 1;
      return ids;
    }
    function markerColorByPlace() {
      var colors = {};
      mapRoutes().forEach(function (r) {
        var c = r.color || defaultTransportColor(r.transport);
        if (!(r.from_place_id in colors)) colors[r.from_place_id] = c;
        if (!(r.to_place_id in colors)) colors[r.to_place_id] = c;
      });
      return colors;
    }

    function renderRoutes() {
      if (!map || !ml || !map.getSource("routes")) return;
      var hl = highlightedRouteIds();
      var features = [];
      if (state.showRoutes) {
        mapRoutes().forEach(function (r) {
          if (!r.path || r.path.length < 2) return;
          features.push({
            type: "Feature",
            properties: {
              id: r.id,
              transport: r.transport,
              highlighted: hl[r.id] ? 1 : 0,
              lineColor: r.color || null,
            },
            geometry: {
              type: "LineString",
              coordinates: r.path.map(function (p) {
                return [p[1], p[0]];
              }),
            },
          });
        });
      }
      map.getSource("routes").setData({ type: "FeatureCollection", features: features });
      renderRouteDecorations();
    }

    function renderRouteDecorations() {
      routeDecorationMarkers.forEach(function (m) {
        m.remove();
      });
      routeDecorationMarkers = [];
      if (!map || !ml || !state.showRoutes) return;
      mapRoutes().forEach(function (r) {
        if (!r.path || r.path.length < 2) return;
        if (r.transport === "plane" && r.arrow) {
          var arrowEl = document.createElement("div");
          arrowEl.className = "route-plane-arrow";
          arrowEl.style.transform = "rotate(" + Math.round(r.arrow.heading) + "deg)";
          arrowEl.style.background = r.color || defaultTransportColor(r.transport);
          routeDecorationMarkers.push(
            new ml.Marker({ element: wrapMarker(arrowEl), anchor: "center" }).setLngLat([r.arrow.lng, r.arrow.lat]).addTo(map)
          );
        }
        if ((state.showRouteLabels || state.selectedRouteId === r.id) && r.mid) {
          var labelEl = document.createElement("div");
          labelEl.className = "route-mid-label";
          labelEl.textContent = r.label;
          routeDecorationMarkers.push(
            new ml.Marker({ element: wrapMarker(labelEl), anchor: "bottom" }).setLngLat([r.mid[1], r.mid[0]]).addTo(map)
          );
        }
      });
    }

    function renderMarkers() {
      markerObjs.forEach(function (m) {
        m.remove();
      });
      markerObjs = [];
      markerEls = {};
      if (!map || !ml || !state.showPlaces) return;
      var colors = markerColorByPlace();
      var faded = fadedPlaceIds();
      ALL_PLACES.forEach(function (p) {
        if (p.is_route_endpoint_only) {
          var tempEl = document.createElement("div");
          tempEl.className = "pin-temp-saved";
          tempEl.title = placeFullTitle(p) + "（临时地点）";
          if (colors[p.id]) tempEl.style.setProperty("--pin-c", colors[p.id]);
          var tempRoot = tempEl;
          if (state.showPlaceLabels) {
            var tw = document.createElement("div");
            tw.className = "pin-temp-wrap";
            tw.appendChild(tempEl);
            var tl = document.createElement("span");
            tl.className = "pin-name";
            tl.textContent = placeLabel(p);
            tw.appendChild(tl);
            tempRoot = tw;
          }
          markerObjs.push(
            new ml.Marker({ element: wrapMarker(tempRoot), anchor: "center" }).setLngLat([p.lng, p.lat]).addTo(map)
          );
          return;
        }
        var el = document.createElement("div");
        el.className =
          "pin" +
          (p.status === "visited" ? " visited" : "") +
          (state.selectedPlaceId === p.id ? " selected" : "") +
          (faded[p.id] ? " faded" : "");
        el.dataset.placeId = p.id;
        el.title = placeFullTitle(p);
        el.textContent = String(p.sort_order);
        el.addEventListener("click", function (ev) {
          ev.stopPropagation();
          onMarkerClick(p.id);
        });
        markerEls[p.id] = el;
        var root = el;
        if (state.showPlaceLabels) {
          var w = document.createElement("div");
          w.className = "pin-wrap";
          w.appendChild(el);
          var lb = document.createElement("span");
          lb.className = "pin-name";
          lb.textContent = placeLabel(p);
          w.appendChild(lb);
          root = w;
        }
        markerObjs.push(new ml.Marker({ element: wrapMarker(root), anchor: "center" }).setLngLat([p.lng, p.lat]).addTo(map));
      });
    }

    function onMarkerClick(id) {
      openPlaceCard(id, { scroll: true });
    }

    function initMap() {
      if (!window.maplibregl) {
        mapEl.innerHTML = '<div class="empty-dashed" style="margin:40px 16px">地图库加载失败，请检查 assets/maplibre 是否完整</div>';
        return;
      }
      if (!DATA.style_url) return;
      ml = window.maplibregl;
      try {
        ml.setWorkerUrl(assetBase + "assets/maplibre/maplibre-gl-csp-worker.js");
      } catch (e) {}
      map = new ml.Map({
        container: mapEl,
        style: DATA.style_url,
        center: [105, 35],
        zoom: 2,
        attributionControl: { compact: true },
      });
      window.__tmMap = map;
      map.dragRotate.disable();
      map.touchZoomRotate.disableRotation();
      map.setPadding({ top: 0, right: 0, bottom: 0, left: 0 });
      map.on("error", function (e) {
        if (e && e.error && /style/i.test(String(e.error.message || ""))) {
          mapEl.innerHTML = '<div class="empty-dashed" style="margin:40px 16px">底图样式加载失败，请检查网络后刷新</div>';
        }
      });

      map.on("load", function () {
        map.addSource("routes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({
          id: "route-solid",
          type: "line",
          source: "routes",
          filter: [
            "all",
            ["in", ["get", "transport"], ["literal", SOLID_TRANSPORTS]],
            ["!=", ["get", "highlighted"], 1],
          ],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": ROUTE_COLOR, "line-width": zoomLineWidth(SOLID_BASE_WIDTH, 0), "line-opacity": 0.95 },
        });
        map.addLayer({
          id: "route-dashed",
          type: "line",
          source: "routes",
          filter: [
            "any",
            ["in", ["get", "transport"], ["literal", DASHED_TRANSPORTS]],
            ["==", ["get", "highlighted"], 1],
          ],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": ROUTE_COLOR,
            "line-width": zoomLineWidth(DASHED_BASE_WIDTH, 4),
            "line-opacity": 0.95,
            "line-dasharray": [4, 3],
          },
        });
        ["route-solid", "route-dashed"].forEach(function (lid) {
          map.on("click", lid, function (e) {
            var f = e.features && e.features[0];
            if (f && f.properties && f.properties.id) openRouteCard(String(f.properties.id));
          });
          map.on("mouseenter", lid, function () {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", lid, function () {
            map.getCanvas().style.cursor = "";
          });
        });

        renderRoutes();
        renderMarkers();
        applyPinScale(map.getZoom());
        map.on("zoom", function () {
          applyPinScale(map.getZoom());
        });

        fitDefaultCollection();
        setTimeout(fitDefaultCollection, 500);
        setTimeout(initZoomTiers, 1300);
        setTimeout(applyPendingUrlSelection, 1400);
      });
    }

    var pendingUrlApplied = false;
    function applyPendingUrlSelection() {
      if (pendingUrlApplied) return;
      pendingUrlApplied = true;
      try {
        var params = new URLSearchParams(window.location.search);
        var placeId = params.get("place");
        var routeId = params.get("route");
        if (placeId && placeById[placeId]) {
          openPlaceCard(placeId, { scroll: true });
        } else if (routeId && routeById[routeId]) {
          openRouteCard(routeId);
        }
      } catch (e) {}
    }

    // ---------- 事件绑定 ----------
    backBtn.addEventListener("click", function () {
      window.location.href = "../index.html";
    });

    tabPlaces.addEventListener("click", function () {
      handleTabChange("places");
    });
    tabRoutes.addEventListener("click", function () {
      handleTabChange("routes");
    });
    function handleTabChange(next) {
      closeOverlays();
      if (next !== "places") {
        state.filterQ = "";
        filterQEl.value = "";
        filterClearEl.style.display = "none";
      }
      state.tab = next;
      renderPanel();
      renderMarkers();
    }

    collapsePanelBtn.addEventListener("click", function () {
      setPanelOpen(false);
    });
    reopenPanelBtn.addEventListener("click", function () {
      setPanelOpen(true);
    });

    hideAllBtn.addEventListener("click", function () {
      var allHidden =
        COLLECTIONS.length > 0 &&
        COLLECTIONS.every(function (c) {
          return !!state.hiddenCollectionIds[c.id];
        });
      var next = {};
      if (!allHidden) {
        COLLECTIONS.forEach(function (c) {
          next[c.id] = 1;
        });
      }
      state.hiddenCollectionIds = next;
      try {
        window.localStorage.setItem(hiddenKey, JSON.stringify(Object.keys(next)));
      } catch (err) {}
      renderPanel();
      renderRoutes();
    });

    locateAllBtn.addEventListener("click", function () {
      state.selectedPlaceId = null;
      state.selectedRouteId = null;
      renderDock();
      renderPanel();
      renderMarkers();
      renderRoutes();
      updateMobileClass();
      syncUrl();
      fitToPlaces();
    });

    foldAllBtn.addEventListener("click", function () {
      var allCollapsed =
        COLLECTIONS.length > 0 &&
        COLLECTIONS.every(function (c) {
          return !!state.collapsedCollectionIds[c.id];
        });
      if (allCollapsed) state.collapsedCollectionIds = {};
      else {
        var next = {};
        COLLECTIONS.forEach(function (c) {
          next[c.id] = 1;
        });
        state.collapsedCollectionIds = next;
      }
      var sc = listEl.scrollTop;
      renderPanel();
      listEl.scrollTop = sc;
    });

    layersBtn.addEventListener("click", function () {
      if (layersPop.style.display !== "none") {
        closeLayers();
        return;
      }
      closeOverlays();
      layersPop.style.display = "";
      layersBackdrop.style.display = "";
      layersBtn.setAttribute("data-active", "");
    });
    layersBackdrop.addEventListener("click", closeLayers);
    chkPlaces.addEventListener("change", function () {
      state.showPlaces = chkPlaces.checked;
      renderMarkers();
    });
    chkRoutes.addEventListener("change", function () {
      state.showRoutes = chkRoutes.checked;
      renderRoutes();
    });
    chkPlaceLabels.addEventListener("change", function () {
      state.showPlaceLabels = chkPlaceLabels.checked;
      renderMarkers();
    });
    chkRouteLabels.addEventListener("change", function () {
      state.showRouteLabels = chkRouteLabels.checked;
      renderRouteDecorations();
    });

    filterQEl.addEventListener("input", function () {
      state.filterQ = filterQEl.value;
      filterClearEl.style.display = state.filterQ ? "" : "none";
      renderPanel();
      renderMarkers();
    });
    filterClearEl.addEventListener("click", function () {
      state.filterQ = "";
      filterQEl.value = "";
      filterClearEl.style.display = "none";
      renderPanel();
      renderMarkers();
    });
    filterBtnEl.addEventListener("click", openFilterModal);
    filterChip.addEventListener("click", function () {
      state.filters = { categories: [], transport: "all" };
      applyFiltersChanged();
    });

    // 面板列表点击（事件委托）
    listEl.addEventListener("click", function (e) {
      var actEl = e.target.closest("[data-act]");
      if (actEl) {
        var collEl = actEl.closest("[data-collection-id]");
        var cid = collEl ? collEl.getAttribute("data-collection-id") : null;
        var act = actEl.getAttribute("data-act");
        if (act === "fold" && cid) {
          if (state.collapsedCollectionIds[cid]) delete state.collapsedCollectionIds[cid];
          else state.collapsedCollectionIds[cid] = 1;
          var sc = listEl.scrollTop;
          renderPanel();
          listEl.scrollTop = sc;
          return;
        }
        if (act === "eye" && cid) {
          if (state.hiddenCollectionIds[cid]) delete state.hiddenCollectionIds[cid];
          else state.hiddenCollectionIds[cid] = 1;
          try {
            window.localStorage.setItem(hiddenKey, JSON.stringify(Object.keys(state.hiddenCollectionIds)));
          } catch (err) {}
          var sc2 = listEl.scrollTop;
          renderPanel();
          listEl.scrollTop = sc2;
          renderRoutes();
          return;
        }
        if (act === "locate" && cid) {
          focusCollection(cid);
          return;
        }
      }
      var placeRow = e.target.closest(".plist-row");
      if (placeRow) {
        var pid = placeRow.getAttribute("data-place-id");
        if (pid) openPlaceCard(pid, { focus: true });
        return;
      }
      var routeRow = e.target.closest(".rlist-row");
      if (routeRow) {
        var rid = routeRow.getAttribute("data-route-id");
        if (rid) openRouteCard(rid);
      }
    });

    // 详情卡点击（关闭 / 机票图片看大图）
    dockEl.addEventListener("click", function (e) {
      if (e.target.closest(".card-close")) {
        clearSelection();
        return;
      }
      var thumb = e.target.closest("[data-ticket]");
      if (thumb) {
        var r = state.selectedRouteId ? routeById[state.selectedRouteId] : null;
        if (r && r.ticket_images && r.ticket_images.length) {
          openLightbox(r.ticket_images, Number(thumb.getAttribute("data-ticket")) || 0);
        }
      }
    });

    // 键盘：Esc 关闭浮层 / 清除选中
    window.addEventListener("keydown", function (e) {
      if (lightboxEl) {
        if (e.key === "Escape") {
          e.preventDefault();
          closeLightbox();
          return;
        }
        if (lbImages.length > 1 && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          var step = e.key === "ArrowLeft" ? -1 : 1;
          lbIndex = (lbIndex + step + lbImages.length) % lbImages.length;
          renderLightbox();
          return;
        }
      }
      if (e.key !== "Escape") return;
      if (filterOverlay && filterOverlay.style.display !== "none") {
        closeFilterModal();
        return;
      }
      if (layersPop.style.display !== "none") {
        closeOverlays();
        return;
      }
      if (state.selectedPlaceId || state.selectedRouteId) clearSelection();
    });

    // 断点变化
    if (window.matchMedia) {
      var mq = window.matchMedia("(max-width: 760px)");
      var onMq = function () {
        updateMobileClass();
      };
      if (mq.addEventListener) mq.addEventListener("change", onMq);
      else if (mq.addListener) mq.addListener(onMq);
    }

    // ---------- 启动 ----------
    renderPanel();
    renderDock();
    updateMobileClass();
    initMap();
  }

  if (IS_DETAIL) initDetail();
  else initHome();
})();
