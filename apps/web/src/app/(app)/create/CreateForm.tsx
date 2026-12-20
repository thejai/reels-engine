"use client";
import { LENGTHS, PLATFORM_CATALOG, STYLE_CATALOG } from "@reels/ai/catalog";
import { useState } from "react";
import { useFormStatus } from "react-dom";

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

export function CreateForm({ action }: { action: (fd: FormData) => Promise<void> }) {
  const [hook, setHook] = useState("");
  const [platform, setPlatform] = useState<(typeof PLATFORM_CATALOG)[number]["id"]>("instagram-reel");
  const plat = PLATFORM_CATALOG.find((p) => p.id === platform)!;
  const [lengthSec, setLength] = useState(30);
  const [style, setStyle] = useState<(typeof STYLE_CATALOG)[number]["id"]>("chibi");
  const [language, setLanguage] = useState("hinglish");
  const lengths = LENGTHS[plat.form];
  const len = (lengths as readonly number[]).includes(lengthSec) ? lengthSec : lengths[1];
  const st = STYLE_CATALOG.find((s) => s.id === style)!;
  const fmtLen = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : s > 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);

  return (
    <form action={action} className="grid grid-cols-[1fr_360px] gap-6">
      <input type="hidden" name="platform" value={platform} />
      <input type="hidden" name="lengthSec" value={len} />
      <input type="hidden" name="style" value={style} />
      <input type="hidden" name="language" value={language} />
      <div className="space-y-6">
        <Step n={1} title="The brief" sub="What should this video say?">
          <div className="space-y-4">
            <div>
              <label className="label">Hook / ad angle *</label>
              <textarea name="hook" required value={hook} onChange={(e) => setHook(e.target.value)} rows={3} className="input resize-none text-base" placeholder="e.g. Subah 4 glass paani peete ho, phir bhi pet saaf nahi hota? Asli wajah fibre ki kami hai." />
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
                <input name="cta" className="input" placeholder="Comment keyword, e.g. FIBRE" />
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

        <Step n={3} title="Visual style" sub="All drawn in code — consistent characters, real motion">
          <div className="grid grid-cols-4 gap-4">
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
          <img src={st.preview} alt="" className="aspect-[4/3] w-full object-cover object-top" />
          <div className="space-y-3 p-5">
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-zinc-500">Summary</div>
            <div className="line-clamp-3 min-h-[3.75rem] text-sm text-zinc-200">{hook || <span className="text-zinc-500">Your hook appears here…</span>}</div>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-zinc-500">Style</dt>
              <dd className="text-right">{st.name}</dd>
              <dt className="text-zinc-500">Platform</dt>
              <dd className="text-right">{plat.name}</dd>
              <dt className="text-zinc-500">Shape</dt>
              <dd className="text-right">{plat.aspect}</dd>
              <dt className="text-zinc-500">Length</dt>
              <dd className="text-right">{fmtLen(len)}</dd>
              <dt className="text-zinc-500">Language</dt>
              <dd className="text-right">{LANGS.find(([id]) => id === language)?.[1]}</dd>
            </dl>
            <Submit disabled={hook.trim().length < 8} />
            <p className="text-center text-xs text-zinc-500">Script, voice, animation and captions — usually ready in 1–2 minutes.</p>
          </div>
        </div>
      </aside>
    </form>
  );
}
