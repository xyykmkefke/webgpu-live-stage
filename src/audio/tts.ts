/**
 * TTS 说话：用 Web Speech API（系统中文语音）朗读文本，零依赖即时可用。
 * 后续可替换为 GPT-SoVITS 自定义音色（返回音频 → 走已有的音频分析与口型链路）。
 */
export class Tts {
  private readonly synth = typeof window !== 'undefined' ? window.speechSynthesis : null;

  /** 是否正在说（含排队）。 */
  get speaking(): boolean {
    return !!this.synth && (this.synth.speaking || this.synth.pending);
  }

  /** 朗读文本（打断上一句）。 */
  speak(text: string): void {
    if (!this.synth || !text.trim()) return;
    this.synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    utterance.rate = 1.0;
    utterance.pitch = 1.1;
    const voices = this.synth.getVoices();
    const zh = voices.find(
      (v) =>
        /zh|Chinese/i.test(v.lang) ||
        /Chinese|Huihui|Xiaoxiao|Yaoyao|Kangkang/i.test(v.name),
    );
    if (zh) utterance.voice = zh;
    this.synth.speak(utterance);
  }

  /** 停止朗读。 */
  cancel(): void {
    this.synth?.cancel();
  }
}