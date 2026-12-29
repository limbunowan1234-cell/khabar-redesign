// Types for terrain3d.js (the Darjeeling Pulse 3D scene).
export interface Node3D { id: string; lat: number; lng: number; elevation: number; status: string }
export interface Route3D { properties: { from: string; to: string; corridor: string }; geometry: { coordinates: [number, number][] } }
export function init3D(host: HTMLElement, opts: { nodes: Node3D[]; routes: Route3D[] | null; onPick?: (id: string) => void }): void;
export function update3D(nodes: Node3D[], routes: Route3D[] | null): void;
export function setPaused(val: boolean): void;
export function setFogVisible(val: boolean): void;
export function dispose3D(): void;
