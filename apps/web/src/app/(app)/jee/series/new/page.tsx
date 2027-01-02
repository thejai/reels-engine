import { NewSeriesForm } from "./NewSeriesForm";

export default function NewSeries() {
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300">New series</div>
        <h1 className="mt-1 text-3xl font-bold">Plan a daily reel series</h1>
        <p className="mt-1 text-sm text-zinc-400">Describe the series in your words. The AI turns it into a title, a daily hook (&quot;Day 1 of 30…&quot;), an angle and hashtags. Edit anything, then create. One reel a day, made automatically at the time you choose.</p>
      </div>
      <NewSeriesForm />
    </div>
  );
}
