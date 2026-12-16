import { splitBands, type AudioBands } from './vibe';

const FFT_SIZE = 2048;

/**
 * 音频反应器：加载本地音频文件 → 播放 → 实时 FFT → 输出低/中/高频段能量。
 * 与渲染解耦，`main.ts` 每帧调用 `getBands()` 取能量驱动口型/舞台。
 */
export class AudioReactor {
  private ctx?: AudioContext;
  private analyser?: AnalyserNode;
  private freq?: Uint8Array<ArrayBuffer>;
  private source?: AudioBufferSourceNode;
  public playing = false;

  /** 加载并播放一个本地音频文件（首次调用会创建 AudioContext）。 */
  async loadFile(file: File): Promise<void> {
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    const buffer = await file.arrayBuffer();
    const audio = await this.ctx.decodeAudioData(buffer);

    if (!this.analyser) {
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = FFT_SIZE;
      this.analyser.smoothingTimeConstant = 0.8;
      this.analyser.connect(this.ctx.destination);
    }
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);

    this.stop();
    const src = this.ctx.createBufferSource();
    src.buffer = audio;
    src.connect(this.analyser);
    src.onended = () => {
      if (this.source === src) this.playing = false;
    };
    src.start();
    this.source = src;
    this.playing = true;
  }

  /** 当前帧三频段能量（未播放时为全 0）。 */
  getBands(): AudioBands {
    if (!this.analyser || !this.freq || !this.ctx) {
      return { low: 0, mid: 0, high: 0 };
    }
    this.analyser.getByteFrequencyData(this.freq);
    return splitBands(this.freq, this.ctx.sampleRate, this.analyser.fftSize);
  }

  /** 停止当前播放。 */
  stop(): void {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        /* 已停止 */
      }
      this.source.disconnect();
      this.source = undefined;
    }
    this.playing = false;
  }

  /** 释放 AudioContext 等资源（换装 / 卸载时调用，避免长跑泄漏）。 */
  dispose(): void {
    this.stop();
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = undefined;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = undefined;
    }
  }
}