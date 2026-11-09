/**
 * Microphone capture for Shadowing: live level + spectrum for the visualiser
 * and a recording the learner can play back. Every session is tracked so the
 * page can release the mic (tracks + AudioContext) the moment the learner
 * leaves, and the browser's recording indicator goes away.
 */

export type MicIssue = 'not-allowed' | 'not-found' | 'in-use' | 'insecure' | 'unsupported' | 'ended';

export class MicError extends Error {
  constructor(public kind: MicIssue, message?: string) {
    super(message || kind);
  }
}

export function classifyMicError(err: unknown): MicIssue {
  const name = (err as { name?: string })?.name || '';
  if (err instanceof MicError) return err.kind;
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') return 'not-allowed';
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') return 'not-found';
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') return 'in-use';
  return 'unsupported';
}

const active = new Set<MicSession>();

export function releaseAllMicSessions(): void {
  Array.from(active).forEach((s) => s.release());
}

export function activeMicSessionCount(): number {
  return active.size;
}

export const SPECTRUM_BARS = 12;

export class MicSession {
  private stream: MediaStream;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private raf = 0;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private released = false;

  private constructor(stream: MediaStream) {
    this.stream = stream;
  }

  static async open(
    onLevel: (level: number, bars: number[]) => void,
    onEnded?: () => void
  ): Promise<MicSession> {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new MicError(window?.isSecureContext === false ? 'insecure' : 'unsupported');
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      throw new MicError(classifyMicError(err));
    }
    const session = new MicSession(stream);
    active.add(session);
    stream.getAudioTracks().forEach((t) =>
      t.addEventListener('ended', () => {
        if (!session.released) onEnded?.();
      })
    );
    session.startMeter(onLevel);
    session.startRecorder();
    return session;
  }

  private startMeter(onLevel: (level: number, bars: number[]) => void) {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      const source = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.7;
      source.connect(this.analyser);
      const time = new Uint8Array(this.analyser.fftSize);
      const freq = new Uint8Array(this.analyser.frequencyBinCount);
      const tick = () => {
        if (!this.analyser || this.released) return;
        this.analyser.getByteTimeDomainData(time);
        this.analyser.getByteFrequencyData(freq);
        let sum = 0;
        for (let i = 0; i < time.length; i++) {
          const v = (time[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / time.length);
        const level = Math.min(1, rms * 4.5);
        // Voice sits in the lower bins; spread them over the bars.
        const usable = Math.floor(freq.length * 0.55);
        const per = Math.max(1, Math.floor(usable / SPECTRUM_BARS));
        const bars: number[] = [];
        for (let b = 0; b < SPECTRUM_BARS; b++) {
          let peak = 0;
          for (let k = b * per; k < (b + 1) * per && k < usable; k++) peak = Math.max(peak, freq[k]);
          bars.push(peak / 255);
        }
        onLevel(level, bars);
        this.raf = requestAnimationFrame(tick);
      };
      this.raf = requestAnimationFrame(tick);
    } catch {
      // Visualiser is optional.
    }
  }

  private startRecorder() {
    if (typeof MediaRecorder === 'undefined') return;
    try {
      const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const mimeType = types.find((t) => MediaRecorder.isTypeSupported?.(t));
      this.recorder = new MediaRecorder(this.stream, mimeType ? { mimeType } : undefined);
      this.recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };
      this.recorder.start();
    } catch {
      this.recorder = null;
    }
  }

  /** Stop recording and release the mic; resolves with the recording, if any. */
  stop(): Promise<Blob | null> {
    return new Promise((resolve) => {
      const rec = this.recorder;
      if (!rec || rec.state === 'inactive') {
        const blob = this.chunks.length ? new Blob(this.chunks, { type: this.chunks[0].type }) : null;
        this.release();
        resolve(blob);
        return;
      }
      rec.onstop = () => {
        const blob = this.chunks.length ? new Blob(this.chunks, { type: rec.mimeType || this.chunks[0]?.type }) : null;
        this.release();
        resolve(blob);
      };
      try {
        rec.stop();
      } catch {
        this.release();
        resolve(null);
      }
    });
  }

  release(): void {
    if (this.released) return;
    this.released = true;
    active.delete(this);
    cancelAnimationFrame(this.raf);
    try {
      if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    } catch {
      // ignore
    }
    this.stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    this.analyser?.disconnect();
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => {});
    this.ctx = null;
    this.analyser = null;
  }
}

/** Where to turn the microphone back on, in the learner's browser. */
export function micPermissionSteps(): { browser: string; steps: string[] } {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg\//.test(ua);
  const isMac = /Macintosh/.test(ua);
  if (isSafari) {
    return {
      browser: 'Safari',
      steps: [
        'Mở menu Safari → Cài đặt cho trang web này… (Settings for This Website)',
        'Ở mục Micrô (Microphone), chọn Cho phép (Allow)',
        isMac ? 'Nếu vẫn bị chặn: Cài đặt hệ thống → Quyền riêng tư & Bảo mật → Micrô → bật Safari' : 'Tải lại trang rồi bấm micro lần nữa',
      ],
    };
  }
  return {
    browser: /Edg\//.test(ua) ? 'Edge' : 'Chrome',
    steps: [
      'Bấm biểu tượng ổ khóa / cài đặt bên trái thanh địa chỉ',
      'Bật Micrô (Microphone) → Cho phép',
      isMac ? 'Nếu vẫn bị chặn: Cài đặt hệ thống → Quyền riêng tư & Bảo mật → Micrô → bật Chrome' : 'Tải lại trang rồi bấm micro lần nữa',
    ],
  };
}

export const MIC_ISSUE_TEXT: Record<MicIssue, string> = {
  'not-allowed': 'Micro đang bị chặn cho trang này.',
  'not-found': 'Không tìm thấy micro. Kiểm tra micro hoặc tai nghe đã được kết nối.',
  'in-use': 'Micro đang được ứng dụng khác dùng (Zoom, Meet…). Đóng ứng dụng đó rồi thử lại.',
  insecure: 'Trình duyệt chỉ cho dùng micro trên trang https.',
  unsupported: 'Trình duyệt này không thu âm được.',
  ended: 'Micro bị ngắt giữa chừng (rút tai nghe hoặc đổi thiết bị).',
};
