'use client';

// Leaflet map for Pulse. Browser-only (Leaflet touches window), so callers
// load it with next/dynamic and ssr: false.
//
// Two modes:
//  - live:  the Pulse map from the Darjeeling Pulse app. Real road shapes
//           (public/pulse/roads.geojson, from OpenStreetMap) coloured by the
//           traffic at the junctions they join, junction dots, reader report
//           pins, the reader's own position, and a street / terrain base.
//  - pick:  the reader taps the map to drop one pin (the detailed report form).

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { kindMeta, type GhumtiReport } from '@/lib/ghumti';
import { JUNCTIONS, trafficMeta, type JunctionStatus } from '@/lib/ghumtiPulse';

export type BaseMap = 'street' | 'terrain';

interface Props {
  center: [number, number];
  zoom: number;
  reports?: GhumtiReport[];
  onSelect?: (id: string) => void;
  statuses?: Map<string, JunctionStatus>;
  onJunction?: (key: string) => void;
  base?: BaseMap;
  me?: { lat: number; lng: number } | null;
  pick?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
  height?: number | string;
  rounded?: boolean;
}

const NO_DATA = '#7d8b84';
const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

type RoadFeature = { properties: { from: string; to: string }; geometry: { coordinates: [number, number][] } };

export default function PulseMap({
  center, zoom, reports = [], onSelect, statuses, onJunction, base = 'street', me, pick, onPick, height = 380, rounded = true,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const roadLayer = useRef<L.LayerGroup | null>(null);
  const junctionLayer = useRef<L.LayerGroup | null>(null);
  const reportLayer = useRef<L.LayerGroup | null>(null);
  const meMarker = useRef<L.CircleMarker | null>(null);
  const pickMarker = useRef<L.CircleMarker | null>(null);
  const roads = useRef<RoadFeature[] | null>(null);
  const cb = useRef({ onPick, onSelect, onJunction });
  useEffect(() => { cb.current = { onPick, onSelect, onJunction }; }, [onPick, onSelect, onJunction]);
  const live = !!statuses;

  // Create the map once.
  useEffect(() => {
    if (!box.current || map.current) return;
    const m = L.map(box.current, { zoomControl: false, scrollWheelZoom: live }).setView(center, zoom);
    L.control.zoom({ position: 'topleft' }).addTo(m);
    roadLayer.current = L.layerGroup().addTo(m);
    junctionLayer.current = L.layerGroup().addTo(m);
    reportLayer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => cb.current.onPick?.(e.latlng.lat, e.latlng.lng));
    map.current = m;
    return () => { m.remove(); map.current = null; tiles.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Street or terrain base map.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    tiles.current?.remove();
    tiles.current = base === 'terrain'
      ? L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
          maxZoom: 17, subdomains: 'abc',
          attribution: 'Map: <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA) · ' + OSM,
        })
      : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: OSM });
    tiles.current.addTo(m);
    tiles.current.bringToBack();
  }, [base]);

  useEffect(() => { map.current?.flyTo(center, zoom, { duration: 0.6 }); }, [center, zoom]);

  // Leaflet needs to know when its box changes size (side panel, rotation).
  useEffect(() => {
    if (!box.current || !map.current) return;
    const ro = new ResizeObserver(() => map.current?.invalidateSize());
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  // Roads coloured by the worse of the two junctions they join.
  useEffect(() => {
    if (!live) return;
    let cancelled = false;
    function draw() {
      const g = roadLayer.current;
      if (!g || !roads.current || !statuses) return;
      g.clearLayers();
      for (const f of roads.current) {
        const levels = [statuses.get(f.properties.from)?.level, statuses.get(f.properties.to)?.level].filter(Boolean) as NonNullable<JunctionStatus['level']>[];
        const worst = levels.sort((a, b) => trafficMeta(b).rank - trafficMeta(a).rank)[0];
        const line = f.geometry.coordinates.map(([lng, lat]) => [lat, lng] as [number, number]);
        L.polyline(line, { color: '#ffffff', weight: 8, opacity: 0.75, interactive: false }).addTo(g);
        L.polyline(line, worst
          ? { color: trafficMeta(worst).color, weight: 6, opacity: 0.95, interactive: false }
          : { color: NO_DATA, weight: 5, opacity: 0.7, dashArray: '2 9', lineCap: 'round', interactive: false }).addTo(g);
      }
    }
    if (roads.current) draw();
    else fetch('/pulse/roads.geojson').then((r) => r.json()).then((d) => { if (!cancelled) { roads.current = d.features; draw(); } }).catch(() => {});
    return () => { cancelled = true; };
  }, [live, statuses]);

  // Junction dots.
  useEffect(() => {
    const g = junctionLayer.current;
    if (!g || !statuses) return;
    g.clearLayers();
    for (const j of JUNCTIONS) {
      const st = statuses.get(j.key);
      const meta = st?.level ? trafficMeta(st.level) : null;
      // A ring with a white centre, like the Darjeeling Pulse app.
      const color = meta ? meta.color : NO_DATA;
      const dot = L.circleMarker([j.lat, j.lng], { radius: 10, color: '#ffffff', weight: 2.5, fillColor: color, fillOpacity: 1 });

      const tip = document.createElement('span');
      tip.textContent = j.name + ': ' + (meta ? meta.label : 'no recent report');
      dot.bindTooltip(tip, { direction: 'top', offset: [0, -8] });
      dot.on('click', (e) => { L.DomEvent.stopPropagation(e); cb.current.onJunction?.(j.key); });
      dot.addTo(g);
      L.circleMarker([j.lat, j.lng], { radius: 3.5, stroke: false, fillColor: '#ffffff', fillOpacity: 1, interactive: false }).addTo(g);
    }
  }, [statuses]);

  // Reader report pins. On the live map, quick reports already show as
  // their junction's colour, so only detailed reports get their own pin.
  useEffect(() => {
    const g = reportLayer.current;
    if (!g) return;
    g.clearLayers();
    for (const r of reports) {
      if (r.lat == null || r.lng == null || (live && r.junction)) continue;
      const k = kindMeta(r.kind);
      const marker = L.circleMarker([r.lat, r.lng], { radius: live ? 7 : 9, color: '#fff', weight: 2, fillColor: k.color, fillOpacity: 0.95 });
      // Reader text goes in as a text node, never as HTML.
      const tip = document.createElement('span');
      tip.textContent = `${k.emoji} ${k.label}: ${r.road}`;
      marker.bindTooltip(tip);
      marker.on('click', (e) => { L.DomEvent.stopPropagation(e); cb.current.onSelect?.(r.$id); });
      marker.addTo(g);
    }
  }, [reports, live]);

  // The reader's position ("Near me").
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (me) {
      if (!meMarker.current) meMarker.current = L.circleMarker([me.lat, me.lng], { radius: 8, color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).bindTooltip('You').addTo(m);
      else meMarker.current.setLatLng([me.lat, me.lng]);
    } else if (meMarker.current) {
      meMarker.current.remove();
      meMarker.current = null;
    }
  }, [me]);

  // The form's chosen point.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (pick) {
      if (!pickMarker.current) pickMarker.current = L.circleMarker([pick.lat, pick.lng], { radius: 11, color: '#fff', weight: 3, fillColor: '#e11d2e', fillOpacity: 1 }).addTo(m);
      else pickMarker.current.setLatLng([pick.lat, pick.lng]);
    } else if (pickMarker.current) {
      pickMarker.current.remove();
      pickMarker.current = null;
    }
  }, [pick]);

  return <div ref={box} style={{ height, width: '100%', borderRadius: rounded ? 12 : 0, overflow: 'hidden', zIndex: 0, position: 'relative' }} />;
}
