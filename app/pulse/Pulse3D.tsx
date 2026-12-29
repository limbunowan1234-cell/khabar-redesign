'use client';

// The 3D hills view, from the Darjeeling Pulse app (see terrain3d.js for its
// MIT licence). Browser-only (WebGL), so PulseApp loads it with next/dynamic.
// Fed by the same live junction statuses as the flat map.

import { useEffect, useRef, useState } from 'react';
import { init3D, update3D, setFogVisible, dispose3D } from './terrain3d';
import { JUNCTIONS, type JunctionStatus, type TrafficLevel } from '@/lib/ghumtiPulse';

// Junction heights in metres, from Darjeeling Pulse's data/nodes.geojson.
const ELEVATION: Record<string, number> = {
  'chowk-bazaar': 2042, clubside: 2060, 'darjeeling-station': 2076, kakjhora: 2110, 'batasia-loop': 2190,
  ghoom: 2258, lebong: 1850, sonada: 1995, kurseong: 1458, tindharia: 860, 'siliguri-njp': 122, mirik: 1495, sukhiapokhri: 2195,
};
// Pulse's traffic levels in Darjeeling Pulse's words.
const STATUS: Record<TrafficLevel, string> = { clear: 'smooth', slow: 'slow', jam: 'jam', blocked: 'blocked' };

type Road = { properties: { from: string; to: string; corridor: string }; geometry: { coordinates: [number, number][] } };

function nodesFrom(statuses: Map<string, JunctionStatus>) {
  return JUNCTIONS.map((j) => {
    const level = statuses.get(j.key)?.level;
    return { id: j.key, lat: j.lat, lng: j.lng, elevation: ELEVATION[j.key] ?? 1600, status: level ? STATUS[level] : 'none' };
  });
}

export default function Pulse3D({ statuses, foggy, onJunction }: { statuses: Map<string, JunctionStatus>; foggy: boolean; onJunction: (key: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [roads, setRoads] = useState<Road[] | null>(null);
  const [failed, setFailed] = useState(false);
  const pick = useRef(onJunction);
  useEffect(() => { pick.current = onJunction; }, [onJunction]);

  useEffect(() => {
    fetch('/pulse/roads.geojson').then((r) => r.json()).then((d) => setRoads(d.features)).catch(() => setRoads([]));
  }, []);

  // Build the scene once the roads are in; tear it down when leaving 3D.
  const ready = roads !== null;
  useEffect(() => {
    if (!ready || !host.current) return;
    try {
      init3D(host.current, { nodes: nodesFrom(statuses), routes: roads, onPick: (id: string) => pick.current(id) });
    } catch {
      setTimeout(() => setFailed(true), 0); // no WebGL on this device
    }
    return () => dispose3D();
    // statuses are pushed in by the next effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => { if (ready) update3D(nodesFrom(statuses), roads); }, [statuses, ready, roads]);
  useEffect(() => { setFogVisible(foggy); }, [foggy, ready]);

  if (failed) {
    return <div style={{ height: '100%', display: 'grid', placeItems: 'center', background: '#0d171b', color: '#cbd5cf', padding: 24, textAlign: 'center' }}>3D is not supported on this device. Switch back to the map.</div>;
  }
  return <div ref={host} style={{ position: 'absolute', inset: 0, background: '#0d171b', touchAction: 'none' }} />;
}
