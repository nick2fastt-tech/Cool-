// Ears and mouth of T10: the phone app's own microphone, or the browser's.
export class Voice {
  constructor(G) { this.G = G; this.on = false; const S = window.SpeechRecognition || window.webkitSpeechRecognition; this.S = S; this.nat = window.T10Native; this.bad = !S && !this.nat; if (window.claude?.use) window.claude.use('tts').then(t => { this.tts = t; }).catch(() => { }); if (window.claude?.use) window.claude.use('dictation').then(d => { if (!d) return; this.d = d; this.bad = false; d.onFinal(({ text }) => { if (!this.on || !text?.trim()) return; const wake = /\bt\s*-?\s*(10|ten)\b|\btee ten\b|\bteeten\b/i.test(text); if (this.first || wake) { this.first = false; this.heard(text); if (G.touch) d.stop().catch(() => { }); } }); d.onState(({ state }) => { if (state === 'idle') this.set(false); }); }).catch(() => { }); window.onNativeSpeech = (t, end, alts, err) => { clearTimeout(this.to); if (end !== false) this.set(false); if (t) { const wake = alts?.find(q => /\bt\s*-?\s*(10|ten)\b|\btee ten\b/i.test(q)); this.heard(wake || t, alts); } else if (err) { this.bad = err === 'no-speech-service'; G.ui.type(true); } }; }
  set(v) { this.on = v; this.G.ui.listening(v); }
  stop() { clearTimeout(this.to); this.want = false; if (this.nat) this.nat.stopListening?.(); else if (this.d) this.d.stop().catch(() => { }); else try { this.r?.stop(); } catch { } this.set(false); }
  /** true when the microphone started. false: type instead */
  start() {
    if (this.on) { this.stop(); return true; } if (this.bad) return false; this.G.audio?.listen(); this.set(true); this.first = true; if (this.nat) { this.nat.startListening(); this.to = setTimeout(() => this.set(false), 12000); return true; }
    if (this.d) { this.d.start().catch(e => { this.set(false); if (e?.code !== 'dismissed') this.d = null, this.bad = !this.S; this.G.ui.type(true); }); return true; }
    const r = this.r = new this.S(), live = !this.G.touch; r.lang = navigator.language?.startsWith('en') ? navigator.language : 'en-US'; r.continuous = live; r.interimResults = false; r.maxAlternatives = 3; this.want = live; this.t0 = Date.now();
    r.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { const a = [...e.results[i]].map(q => q.transcript), wake = a.find(q => /\bt\s*-?\s*(10|ten)\b|\btee ten\b|\bteeten\b/i.test(q)); if (this.first || wake) { this.heard(wake || a[0], a); this.first = false; this.t0 = Date.now(); } } };
    r.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture' || e.error === 'language-not-supported') { this.bad = e.error !== 'audio-capture' || this.bad; this.want = false; this.set(false); this.G.ui.type(true); } else if (e.error === 'network') { this.bad = true; this.want = false; this.set(false); this.G.ui.type(true); } };
    r.onend = () => { if (this.want && Date.now() - this.t0 < 90000) { try { r.start(); return; } catch { } } this.set(false); }; try { r.start(); } catch { this.set(false); return false; } return true;
  }
  async heard(t, alts) { this.G.say_t = t; await this.G.command(t, alts); }
  say(t) { if (this.tts) { this.tts.speak(t, { voice: 'rounded' }).catch(e => { if (e?.code === 'not_granted') this.tts = null; if (!/stop|replac|abort/.test(e?.code || '')) this.say0(t); }); return; } this.say0(t); }
  say0(t) { try { if (this.nat?.speak) return this.nat.speak(t); const s = window.speechSynthesis; if (!s) return; s.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = 1.04; u.pitch = .92; s.speak(u); } catch { } }
}
