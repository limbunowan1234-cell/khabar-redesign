'use client';

// Leaflet + OpenStreetMap map for Ghumti. Browser-only (Leaflet touches
// window), so callers load it with next/dynamic and ssr: false.
//
// Two modes:
//  - view:   coloured pins for reader reports; clicking one calls onSelect
//  - pick:   the reader taps the map to drop one pin (the report form)

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { kindMeta, type GhumtiReport } from '@/lib/ghumti';

interface Props {
  center: [number, number];
  zoom: number;
  reports?: GhumtiReport[];
  onSelect?: (id: string) => void;
  pick?: { lat: number; lng: number } | null;
  onPick?: (lat: number, lng: number) => void;
  height?: number;
}

export default function GhumtiMap({ center, zoom, reports = [], onSelect, pick, onPick, height = 380 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pickMarker = useRef<L.CircleMarker | null>(null);
  const onPickRef = useRef(onPick);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onPickRef.current = onPick;
    onSelectRef.current = onSelect;
  }, [onPick, onSelect]);

  // Create the map once.
  useEffect(() => {
    if (!box.current || map.current) return;
    const m = L.map(box.current, { scrollWheelZoom: false }).setView(center, zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => onPickRef.current?.(e.latlng.lat, e.latlng.lng));
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Move when the area tab changes.
  useEffect(() => {
    map.current?.flyTo(center, zoom, { duration: 0.6 });
  }, [center, zoom]);

  // Report pins.
  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    for (const r of reports) {
      if (r.lat == null || r.lng == null) continue;
      const k = kindMeta(r.kind);
      const marker = L.circleMarker([r.lat, r.lng], { radius: 9, color: '#fff', weight: 2, fillColor: k.color, fillOpacity: 0.95 });
      // Reader text goes in as a text node, never as HTML.
      const tip = document.createElement('span');
      tip.textContent = `${k.emoji} ${k.label}: ${r.road}`;
      marker.bindTooltip(tip);
      marker.on('click', () => onSelectRef.current?.(r.$id));
      marker.addTo(g);
    }
  }, [reports]);

  // The form's chosen point.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (pick) {
      if (!pickMarker.current) {
        pickMarker.current = L.circleMarker([pick.lat, pick.lng], { radius: 11, color: '#fff', weight: 3, fillColor: '#e11d2e', fillOpacity: 1 }).addTo(m);
      } else {
        pickMarker.current.setLatLng([pick.lat, pick.lng]);
      }
    } else if (pickMarker.current) {
      pickMarker.current.remove();
      pickMarker.current = null;
    }
  }, [pick]);

  return <div ref={box} style={{ height, width: '100%', borderRadius: 12, overflow: 'hidden', zIndex: 0, position: 'relative' }} />;
}
