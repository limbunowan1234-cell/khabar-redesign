// Voice for OUTWIT friend rooms: every pair of players with their mic on gets
// a direct WebRTC audio call (a small mesh; a room has at most 7 people). The
// Worker only passes each pair's offer and answer; the audio goes straight
// between the phones. Only free public STUN servers are used, so on networks
// that block direct calls (some mobile carriers) a pair shows "can't connect".
//
// Who calls whom: the lower seat always sends the offer, so two phones never
// call each other at the same time. Candidates are gathered before the offer
// or answer is sent (no trickle), so a call needs one round trip.

export type PeerStatus = 'connecting' | 'connected' | 'failed';
export interface VoiceUI { on: boolean; starting: boolean; muted: boolean; peers: Record<number, PeerStatus>; error: string }
export interface Signal { id: number; from: number; kind: string; data: string }

const ICE: RTCIceServer[] = [
  { urls: ['stun:stun.cloudflare.com:3478'] },
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
];
const GATHER_MS = 3000;
const CONNECT_TIMEOUT_MS = 20_000;
const RETRY_MS = 5000;
const MAX_TRIES = 3;

interface Peer {
  pc: RTCPeerConnection;
  sid: string;
  audio: HTMLAudioElement;
  status: PeerStatus;
  startedAt: number;
}

const rid = () => Math.random().toString(36).slice(2, 10);

export const voiceSupported = () =>
  typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

export class VoiceMesh {
  private stream: MediaStream | null = null;
  private peers = new Map<number, Peer>();
  private tries = new Map<number, number>();
  private failedAt = new Map<number, number>();
  private ui: VoiceUI = { on: false, starting: false, muted: false, peers: {}, error: '' };

  constructor(
    private me: number,
    private send: (to: number, kind: 'offer' | 'answer', data: string) => Promise<void>,
    private notify: (ui: VoiceUI) => void,
  ) {}

  get on() { return this.ui.on; }

  private emit(patch: Partial<VoiceUI> = {}) {
    const peers: Record<number, PeerStatus> = {};
    for (const [seat, p] of this.peers) peers[seat] = p.status;
    for (const [seat] of this.failedAt) if (!(seat in peers)) peers[seat] = 'failed';
    this.ui = { ...this.ui, ...patch, peers };
    this.notify(this.ui);
  }

  async start(): Promise<boolean> {
    if (this.ui.on || this.ui.starting) return this.ui.on;
    this.emit({ starting: true, error: '' });
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch {
      this.emit({ starting: false, error: 'mic' });
      return false;
    }
    this.emit({ on: true, starting: false, muted: false });
    return true;
  }

  stop() {
    for (const seat of [...this.peers.keys()]) this.drop(seat);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.tries.clear();
    this.failedAt.clear();
    this.emit({ on: false, starting: false, muted: false });
  }

  setMuted(muted: boolean) {
    this.stream?.getAudioTracks().forEach((t) => { t.enabled = !muted; });
    this.emit({ muted });
  }

  /** After each room poll: the seats with voice on, and new signals for me. */
  sync(voiceSeats: number[], signals: Signal[]) {
    if (!this.ui.on) return;
    for (const s of signals) {
      let msg: { sid?: string; sdp?: RTCSessionDescriptionInit };
      try { msg = JSON.parse(s.data); } catch { continue; }
      if (!msg.sid || !msg.sdp) continue;
      if (s.kind === 'offer' && s.from < this.me) void this.answer(s.from, msg.sid, msg.sdp);
      if (s.kind === 'answer' && s.from > this.me) void this.accept(s.from, msg.sid, msg.sdp);
    }
    const now = Date.now();
    for (const [seat, p] of this.peers) {
      if (!voiceSeats.includes(seat)) { this.drop(seat); this.tries.delete(seat); this.failedAt.delete(seat); continue; }
      if (p.status === 'connecting' && now - p.startedAt > CONNECT_TIMEOUT_MS) this.fail(seat);
    }
    for (const seat of [...this.failedAt.keys()]) if (!voiceSeats.includes(seat)) { this.failedAt.delete(seat); this.tries.delete(seat); }
    for (const seat of voiceSeats) {
      if (seat <= this.me || this.peers.has(seat)) continue;
      const failed = this.failedAt.get(seat);
      if (failed !== undefined && (now - failed < RETRY_MS || (this.tries.get(seat) ?? 0) >= MAX_TRIES)) continue;
      void this.call(seat);
    }
    this.emit();
  }

  private open(seat: number, sid: string): RTCPeerConnection {
    this.drop(seat);
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const audio = document.createElement('audio');
    audio.autoplay = true;
    audio.setAttribute('playsinline', '');
    audio.style.display = 'none';
    document.body.appendChild(audio);
    this.stream?.getTracks().forEach((t) => pc.addTrack(t, this.stream!));
    pc.ontrack = (e) => {
      audio.srcObject = e.streams[0] ?? new MediaStream([e.track]);
      audio.play().catch(() => { /* plays once the page has been tapped */ });
    };
    pc.onconnectionstatechange = () => {
      const p = this.peers.get(seat);
      if (!p || p.pc !== pc) return;
      if (pc.connectionState === 'connected') {
        p.status = 'connected';
        this.tries.delete(seat);
        this.failedAt.delete(seat);
        this.emit();
      } else if (pc.connectionState === 'failed') {
        this.fail(seat);
      }
    };
    this.peers.set(seat, { pc, sid, audio, status: 'connecting', startedAt: Date.now() });
    this.failedAt.delete(seat);
    return pc;
  }

  private drop(seat: number) {
    const p = this.peers.get(seat);
    if (!p) return;
    this.peers.delete(seat);
    p.pc.ontrack = null;
    p.pc.onconnectionstatechange = null;
    p.pc.close();
    p.audio.srcObject = null;
    p.audio.remove();
  }

  private fail(seat: number) {
    this.drop(seat);
    this.failedAt.set(seat, Date.now());
    this.emit();
  }

  private gathered(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => { pc.removeEventListener('icegatheringstatechange', check); clearTimeout(t); resolve(); };
      const check = () => { if (pc.iceGatheringState === 'complete') done(); };
      const t = setTimeout(done, GATHER_MS);
      pc.addEventListener('icegatheringstatechange', check);
    });
  }

  private async call(seat: number) {
    const sid = rid();
    this.tries.set(seat, (this.tries.get(seat) ?? 0) + 1);
    const pc = this.open(seat, sid);
    this.emit();
    try {
      await pc.setLocalDescription(await pc.createOffer({ offerToReceiveAudio: true }));
      await this.gathered(pc);
      if (this.peers.get(seat)?.pc !== pc) return;
      await this.send(seat, 'offer', JSON.stringify({ sid, sdp: pc.localDescription }));
    } catch {
      if (this.peers.get(seat)?.pc === pc) this.fail(seat);
    }
  }

  private async answer(from: number, sid: string, sdp: RTCSessionDescriptionInit) {
    const pc = this.open(from, sid);
    this.emit();
    try {
      await pc.setRemoteDescription(sdp);
      await pc.setLocalDescription(await pc.createAnswer());
      await this.gathered(pc);
      if (this.peers.get(from)?.pc !== pc) return;
      await this.send(from, 'answer', JSON.stringify({ sid, sdp: pc.localDescription }));
    } catch {
      if (this.peers.get(from)?.pc === pc) this.fail(from);
    }
  }

  private async accept(from: number, sid: string, sdp: RTCSessionDescriptionInit) {
    const p = this.peers.get(from);
    if (!p || p.sid !== sid || p.pc.signalingState !== 'have-local-offer') return;
    try { await p.pc.setRemoteDescription(sdp); } catch { this.fail(from); }
  }
}
