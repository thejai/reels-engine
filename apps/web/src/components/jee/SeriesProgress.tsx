import Link from "next/link";
import { istDate, type BoardDay, type DayState, type SeriesBoard } from "@/lib/jee";

const LABEL: Record<DayState, [string, string]> = {
  posted: ["Posted ✓", "text-emerald-300"],
  ready: ["Ready to post", "text-amber-200"],
  making: ["Being made…", "text-zinc-300"],
  choose: ["Choose a pattern", "text-violet-300"],
  failed: ["Failed, open to retry", "text-red-300"],
  planned: ["To be created", "text-zinc-400"],
  missed: ["Missed", "text-zinc-500"],
};

function Tile({ d, here, board }: { d: BoardDay; here: boolean; board: SeriesBoard }) {
  const made = d.state === "posted" || d.state === "ready";
  const body = (
    <>
      <div className={`relative flex aspect-[9/16] items-center justify-center overflow-hidden rounded-xl border ${here ? "border-violet-400 ring-2 ring-violet-400/60" : d.videoId ? "border-white/15" : "border-dashed border-white/20"} bg-white/[0.03]`}>
        {made && d.videoId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/thumb/${d.videoId}`} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="text-2xl font-black" style={{ color: board.color, opacity: d.videoId ? 1 : 0.55 }}>
            {d.day}
          </span>
        )}
      </div>
      <div className="mt-1.5 text-xs font-semibold text-zinc-200">
        Day {d.day}
        {here ? " · this reel" : d.day === board.today ? " · today" : ""}
      </div>
      <div className={`text-[11px] ${LABEL[d.state][1]}`}>{LABEL[d.state][0]}</div>
      <div className="truncate text-[11px] text-zinc-500" title={d.title}>
        {d.title || istDate(d.date)}
      </div>
    </>
  );
  return d.videoId ? (
    <Link href={`/library/${d.videoId}`} className="block min-w-0 hover:opacity-80">
      {body}
    </Link>
  ) : (
    <div className="min-w-0">{body}</div>
  );
}

/** Where a series stands: the reels created so far, and the ones still to be created. */
export function SeriesProgress({ board: b, videoId, title = true }: { board: SeriesBoard; videoId?: string; title?: boolean }) {
  const mine = b.days.find((d) => videoId && d.videoId === videoId);
  const filled = b.days.filter((d) => d.state !== "planned" && d.state !== "missed");
  // the newest ones, always including the reel being looked at
  const shown = filled.slice(-5);
  if (mine && !shown.includes(mine)) shown.splice(0, 1, mine);
  const next = b.days.filter((d) => d.state === "planned");
  const pct = (n: number) => `${(100 * n) / b.totalDays}%`;
  return (
    <section className="panel space-y-4" aria-label={`Series ${b.name}`}>
      <div className="flex items-center justify-between gap-4">
        <div className="font-semibold">
          {title ? (
            <Link href={`/jee/series/${b.id}`} className="hover:underline">
              <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />
              {b.name}
              {mine ? ` · Day ${mine.day} of ${b.totalDays}` : ""}
            </Link>
          ) : (
            "Series progress"
          )}
        </div>
        <div className="text-xs text-zinc-400">
          <b className="text-emerald-300">{b.created} created</b>
          {b.waiting ? ` · ${b.waiting} in progress` : ""} · <b className="text-zinc-200">{b.toCreate} to be created</b>
          {b.missed ? ` · ${b.missed} missed` : ""}
        </div>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Reels created" aria-valuenow={b.created} aria-valuemin={0} aria-valuemax={b.totalDays}>
        <div className="bg-emerald-500" style={{ width: pct(b.created) }} />
        <div className="bg-violet-400" style={{ width: pct(b.waiting) }} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <div className="label">Created and in progress</div>
          {shown.length ? (
            <div className="grid grid-cols-5 gap-2.5">
              {shown.map((d) => (
                <Tile key={d.day} d={d} here={d === mine} board={b} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-zinc-500">No reel yet.</p>
          )}
          {filled.length > shown.length && (
            <Link href={`/jee/series/${b.id}`} className="mt-2 inline-block text-xs text-violet-300 hover:underline">
              See all {filled.length}
            </Link>
          )}
        </div>
        <div className="min-w-0">
          <div className="label">To be created</div>
          {next.length ? (
            <div className="grid grid-cols-5 gap-2.5">
              {next.slice(0, 5).map((d) => (
                <Tile key={d.day} d={d} here={false} board={b} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-zinc-500">Nothing left: every day has its reel.</p>
          )}
          <p className="mt-2 text-xs text-zinc-500">{next.length > 5 ? `+${next.length - 5} more days. ` : ""}{b.active ? `${b.autopilot ? "The daily autopilot makes the next one." : `An empty day gets an automatic reel at ${b.dailyAt} IST.`} Add your own question before that to use it instead.` : "This series is paused: empty days are not filled automatically."}</p>
        </div>
      </div>
    </section>
  );
}
