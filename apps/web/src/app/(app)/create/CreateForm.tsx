"use client";
import { FORMAT_CATALOG, LENGTHS, PLATFORM_CATALOG, STYLE_CATALOG } from "@reels/ai/catalog";
import { useRef, useState } from "react";
import type { VoiceOption } from "@/lib/voices";
import { useFormStatus } from "react-dom";

const BHAKTI_TEMPLATES = [
  "हनुमान जी से सपने में अपने प्रश्न का उत्तर पाने की विधि",
  "सोमवार को शिवलिंग पर जल चढ़ाने का सही तरीका",
  "शुक्रवार को माँ लक्ष्मी का ये उपाय, घर में बरकत के लिए",
  "बुधवार को गणेश जी को दूर्वा क्यों चढ़ाते हैं",
  "रात को सोने से पहले बोलने वाला राम नाम का मंत्र",
  "कृष्ण जी की बांसुरी की कथा जो बहुत कम लोग जानते हैं",
];

const LANGS = [
  ["hinglish", "Hinglish"],
  ["hindi", "हिन्दी"],
  ["english", "English"],
] as const;

function Submit({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn w-full py-3.5 text-base" disabled={disabled || pending}>
      {pending ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> Starting…
        </>
      ) : (
        <>✦ Generate video</>
      )}
    </button>
  );
}

const Step: React.FC<{ n: number; title: string; sub: string; children: React.ReactNode }> = ({ n, title, sub, children }) => (
  <section className="panel">
    <div className="mb-5 flex items-center gap-3">
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-orange-500 text-sm font-bold">{n}</div>
      <div>
        <div className="font-semibold">{title}</div>
        <div className="text-xs text-zinc-500">{sub}</div>
      </div>
    </div>
    {children}
  </section>
);

export function CreateForm({ action, voices }: { action: (fd: FormData) => Promise<void>; voices: VoiceOption[] }) {
  const [hook, setHook] = useState("");
  const [platform, setPlatform] = useState<(typeof PLATFORM_CATALOG)[number]["id"]>("instagram-reel");
  const plat = PLATFORM_CATALOG.find((p) => p.id === platform)!;
  const [lengthSec, setLength] = useState(30);
  const [format, setFormat] = useState<(typeof FORMAT_CATALOG)[number]["id"]>("auto");
  const [style, setStyle] = useState<(typeof STYLE_CATALOG)[number]["id"] | "auto">("auto");
  const [language, setLanguage] = useState("hinglish");
  const [voiceId, setVoiceId] = useState("");
  const player = useRef<HTMLAudioElement | null>(null);
  const voiceList = voices.filter((v) => (language === "english" ? true : v.lang === "hi" || v.mine));
  const play = (url: string | null) => {
    if (!url) return;
    player.current?.pause();
    player.current = new Audio(url);
    void player.current.play();
  };
  const lengths = LENGTHS[plat.form];
  const len = (lengths as readonly number[]).includes(lengthSec) ? lengthSec : lengths[1];
  const fm = FORMAT_CATALOG.find((f) => f.id === format)!;
  const st = STYLE_CATALOG.find((s) => s.id === style);
  const preview = st?.preview ?? fm.preview;
  const fmtLen = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);

  return (
    <form action={action} className="grid grid-cols-[1fr_360px] gap-6">
      <input type="hidden" name="platform" value={platform} />
      <input type="hidden" name="lengthSec" value={len} />
      <input type="hidden" name="style" value={style} />
      <input type="hidden" name="format" value={format} />
      <input type="hidden" name="voiceId" value={voiceId} />
      <input type="hidden" name="language" value={language} />
      <div className="space-y-6">
        <Step n={1} title="The brief" sub="What should this video say?">
          <div className="space-y-4">
            <div>
              <label className="label">Topic, place, story or ad angle *</label>
              <textarea name="hook" required value={hook} onChange={(e) => setHook(e.target.value)} rows={3} className="input resize-none text-base" placeholder="Anything: “Why people come to Kashi to die” · “How the Konark sun temple tells time” · “Why your gut slows down after 40” · or a product angle with a link below" />
              <p className="mt-1.5 text-xs text-zinc-500">We research it first (places, dates, facts, what it looks like), then direct every shot from that research.</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Key message</label>
                <input name="message" className="input" placeholder="What should viewers remember?" />
              </div>
              <div>
                <label className="label">Audience</label>
                <input name="audience" className="input" placeholder="e.g. Indian parents 35-60" />
              </div>
              <div>
                <label className="label">Product link (optional)</label>
                <input name="productUrl" className="input" placeholder="https://yourstore.com/products/…" />
              </div>
              <div>
                <label className="label">Call to action</label>
                <input name="cta" className="input" placeholder="Optional, e.g. comment KASHI" />
              </div>
            </div>
            <div>
              <label className="label">Language</label>
              <div className="flex gap-2">
                {LANGS.map(([id, label]) => (
                  <button type="button" key={id} onClick={() => setLanguage(id)} className={`chip ${language === id ? "chip-on" : ""}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {voiceList.length > 0 && (
              <div>
                <label className="label">Narrator voice</label>
                <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto pr-1">
                  <button type="button" onClick={() => setVoiceId("")} className={`chip ${voiceId === "" ? "chip-on" : ""}`}>
                    Auto
                  </button>
                  {voiceList.map((v) => (
                    <span key={v.id} className={`chip gap-2 ${voiceId === v.id ? "chip-on" : ""}`}>
                      <button type="button" onClick={() => setVoiceId(v.id)} title={v.note}>
                        {v.name}
                        <span className="ml-1 text-[10px] text-zinc-500">{v.mine ? "yours" : v.lang === "hi" ? "हिं" : "EN"}</span>
                      </button>
                      {v.preview && (
                        <button type="button" onClick={() => play(v.preview)} className="text-zinc-400 hover:text-white" aria-label={`Play ${v.name}`}>
                          ▶
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Step>

        <Step n={2} title="Where it goes" sub="Platform sets the shape; length sets the pace">
          <div className="grid grid-cols-4 gap-3">
            {PLATFORM_CATALOG.map((p) => {
              const on = p.id === platform;
              const [w, h] = p.aspect.split(":").map(Number) as [number, number];
              return (
                <button type="button" key={p.id} onClick={() => setPlatform(p.id)} className={`rounded-2xl border p-4 text-left transition ${on ? "border-violet-400/80 bg-violet-500/10 ring-2 ring-violet-500/20" : "border-white/10 hover:border-white/25"}`}>
                  <div className="mb-3 flex h-16 items-center">
                    <div className={`rounded-md border-2 ${on ? "border-violet-300" : "border-zinc-500"}`} style={{ width: (w / Math.max(w, h)) * 56, height: (h / Math.max(w, h)) * 56 }} />
                  </div>
                  <div className="text-sm font-semibold">{p.name}</div>
                  <div className="text-xs text-zinc-500">
                    {p.aspect} · {p.form === "long" ? "long form" : "short form"}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-5">
            <label className="label">Length</label>
            <div className="flex gap-2">
              {lengths.map((l) => (
                <button type="button" key={l} onClick={() => setLength(l)} className={`chip ${len === l ? "chip-on" : ""}`}>
                  {fmtLen(l)}
                </button>
              ))}
            </div>
          </div>
        </Step>

        <Step n={3} title="Format" sub="How the story is told: each one is a different visual grammar">
          <div className="grid grid-cols-6 gap-3">
            {FORMAT_CATALOG.map((f) => {
              const on = f.id === format;
              return (
                <button
                  type="button"
                  key={f.id}
                  onClick={() => {
                    setFormat(f.id);
                    if (f.id === "devotional") setLanguage("hindi");
                  }} className={`group overflow-hidden rounded-2xl border text-left transition ${on ? "border-violet-400/80 ring-2 ring-violet-500/30" : "border-white/10 hover:border-white/30"}`}>
                  <div className="relative aspect-[9/12] overflow-hidden bg-zinc-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.preview} alt={`${f.name} preview`} className="h-full w-full object-cover object-top transition duration-500 group-hover:scale-105" />
                    {on && <div className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-violet-500 text-xs">✓</div>}
                  </div>
                  <div className="p-3">
                    <div className="text-sm font-semibold">{f.name}</div>
                    <div className="line-clamp-2 text-xs text-zinc-500">{f.tagline}</div>
                    {f.ref && <div className="mt-1 text-[10px] uppercase tracking-wider text-violet-300/70">{f.ref}</div>}
                  </div>
                </button>
              );
            })}
          </div>
          {format === "devotional" && (
            <div className="mt-5 rounded-2xl border border-amber-400/20 bg-amber-500/5 p-4">
              <div className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-amber-300">Bhakti templates</div>
              <div className="flex flex-wrap gap-2">
                {BHAKTI_TEMPLATES.map((tp) => (
                  <button type="button" key={tp} onClick={() => setHook(tp)} className="chip text-left">
                    {tp}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-zinc-500">Hook with the secret and what it promises, save and comment before the विधि, the authentic mantra or doha, the result as मान्यता, one rule, then share and comment.</p>
            </div>
          )}
        </Step>

        <Step n={4} title="Visual style" sub="All drawn in code: consistent characters, real places, real motion">
          <div className="grid grid-cols-4 gap-4">
            <button type="button" onClick={() => setStyle("auto")} className={`overflow-hidden rounded-2xl border text-left transition ${style === "auto" ? "border-violet-400/80 ring-2 ring-violet-500/30" : "border-white/10 hover:border-white/30"}`}>
              <div className="relative flex aspect-[9/14] items-center justify-center bg-gradient-to-br from-violet-600/30 via-zinc-900 to-orange-500/20 text-5xl">✦
                {style === "auto" && <div className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-violet-500 text-xs">✓</div>}
              </div>
              <div className="p-3">
                <div className="text-sm font-semibold">Auto</div>
                <div className="line-clamp-2 text-xs text-zinc-500">Best match for the format</div>
              </div>
            </button>
            {STYLE_CATALOG.map((s) => {
              const on = s.id === style;
              return (
                <button type="button" key={s.id} onClick={() => setStyle(s.id)} className={`group overflow-hidden rounded-2xl border text-left transition ${on ? "border-violet-400/80 ring-2 ring-violet-500/30" : "border-white/10 hover:border-white/30"}`}>
                  <div className="relative aspect-[9/14] overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.preview} alt={`${s.name} preview`} className="h-full w-full object-cover object-top transition duration-500 group-hover:scale-105" />
                    {on && <div className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-violet-500 text-xs">✓</div>}
                  </div>
                  <div className="p-3">
                    <div className="text-sm font-semibold">{s.name}</div>
                    <div className="line-clamp-2 text-xs text-zinc-500">{s.tagline}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </Step>
      </div>

      <aside className="sticky top-8 h-fit space-y-4">
        <div className="panel overflow-hidden p-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="" className="aspect-[4/3] w-full object-cover object-top" />
          <div className="space-y-3 p-5">
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">Summary</div>
            <div className="line-clamp-3 min-h-[3.75rem] text-sm text-zinc-200">{hook || <span className="text-zinc-500">Your hook appears here…</span>}</div>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-zinc-500">Format</dt>
              <dd className="text-right">{fm.name}</dd>
              <dt className="text-zinc-500">Style</dt>
              <dd className="text-right">{st?.name ?? "Auto"}</dd>
              <dt className="text-zinc-500">Platform</dt>
              <dd className="text-right">{plat.name}</dd>
              <dt className="text-zinc-500">Shape</dt>
              <dd className="text-right">{plat.aspect}</dd>
              <dt className="text-zinc-500">Length</dt>
              <dd className="text-right">{fmtLen(len)}</dd>
              <dt className="text-zinc-500">Voice</dt>
              <dd className="text-right">{voices.find((v) => v.id === voiceId)?.name ?? "Auto"}</dd>
              <dt className="text-zinc-500">Language</dt>
              <dd className="text-right">{LANGS.find(([id]) => id === language)?.[1]}</dd>
            </dl>
            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-white/10 p-3 text-sm">
              <input type="checkbox" name="review" defaultChecked className="mt-1 accent-violet-500" />
              <span>
                <b>Show me the storyboard first</b>
                <span className="block text-xs text-zinc-500">Script line by line with the scene for each line. Edit, then approve to render.</span>
              </span>
            </label>
            <Submit disabled={hook.trim().length < 8} />
            <p className="text-center text-xs text-zinc-500">Research, script, voice, animation and captions. Usually ready in about 2 minutes.</p>
          </div>
        </div>
      </aside>
    </form>
  );
}
