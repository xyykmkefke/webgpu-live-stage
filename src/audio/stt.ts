type AnyRec = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onresult: ((e: any) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type RecCtor = new () => AnyRec;

/**
 * 语音识别（STT）：Web Speech Recognition（中文）。
 * 注意：Tauri 的 WebView2 通常不支持 SpeechRecognition，浏览器（Chrome/Edge）可用；
 * 不支持时 `supported=false`，调用方应给出提示。
 */
export class Stt {
  private readonly Ctor: RecCtor | null =
    (window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor })
      .SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: RecCtor }).webkitSpeechRecognition ??
    null;
  private rec: AnyRec | null = null;

  get supported(): boolean {
    return !!this.Ctor;
  }

  /** 开始一次识别；返回是否成功启动。 */
  start(onText: (text: string) => void, onEnd?: () => void): boolean {
    if (!this.Ctor) return false;
    this.stop();
    const rec = new this.Ctor();
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rec.onresult = (e: any) => {
      const text = e?.results?.[0]?.[0]?.transcript ?? '';
      if (text) onText(text);
    };
    rec.onend = () => onEnd?.();
    rec.onerror = () => onEnd?.();
    try {
      rec.start();
      this.rec = rec;
      return true;
    } catch {
      return false;
    }
  }

  stop(): void {
    try {
      this.rec?.stop();
    } catch {
      /* ignore */
    }
    this.rec = null;
  }
}