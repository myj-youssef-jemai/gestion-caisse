import { CircleCheck, Clock, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { GUIDE, guidePoster, guideVideo } from "@/lib/guide";
import { GuideVideo } from "./guide-video";

export const metadata: Metadata = { title: "Guide d'utilisation" };

const minutes = (s: number) => {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m ? `${m} min${r ? ` ${String(r).padStart(2, "0")}` : ""}` : `${s} s`;
};

const anchor = (id: number) => `chapitre-${id}`;

export default async function GuidePage() {
  await requireUser();
  const total = Math.round(GUIDE.reduce((s, c) => s + c.duration, 0) / 60);

  return (
    <>
      <PageHeader
        title="Guide d'utilisation"
        description={`${GUIDE.length} courtes vidéos commentées, avec un résumé écrit pour chacune. Durée totale : environ ${total} minutes.`}
      />

      <Card id="sommaire" className="mb-8 scroll-mt-24 p-5">
        <h2 className="text-base font-semibold text-ink">Sommaire</h2>
        <p className="mt-1 text-sm text-ink-2">
          Appuyez sur un chapitre pour y aller directement. Vous pouvez mettre chaque vidéo en pause et la revoir autant
          de fois que vous le souhaitez.
        </p>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {GUIDE.map((c) => (
            <li key={c.id}>
              <a
                href={`#${anchor(c.id)}`}
                className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 transition-colors hover:border-line-strong hover:bg-surface-2"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-ink">
                  {c.id}
                </span>
                <span className="min-w-0 flex-1 text-[15px] font-medium text-ink">{c.title}</span>
                <span className="tabular shrink-0 text-xs text-ink-3">{minutes(c.duration)}</span>
              </a>
            </li>
          ))}
        </ol>
      </Card>

      <div className="flex flex-col gap-8">
        {GUIDE.map((c) => (
          <Card key={c.id} id={anchor(c.id)} className="scroll-mt-24 p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary text-base font-semibold text-primary-ink">
                {c.id}
              </span>
              <h2 className="min-w-0 flex-1 text-lg font-semibold tracking-tight text-ink">{c.title}</h2>
              <span className="flex items-center gap-1.5 text-sm text-ink-3">
                <Clock size={15} aria-hidden />
                {minutes(c.duration)}
              </span>
            </div>

            {/* Téléphone : vidéo, résumé, puis « À retenir ». Ordinateur : « À retenir » sous la vidéo. */}
            <div className="grid items-start gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <GuideVideo src={guideVideo(c.id)} poster={guidePoster(c.id)} title={c.title} />

              <div className="flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
                <p className="text-[15px] leading-relaxed text-ink-2">{c.intro}</p>
                <ol className="flex flex-col gap-3">
                  {c.steps.map((s, i) => (
                    <li key={s} className="flex gap-3 text-[15px] leading-relaxed text-ink">
                      <span className="tabular mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line-strong text-xs font-semibold text-ink-2">
                        {i + 1}
                      </span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>
                {c.warnings?.map((w) => (
                  <p
                    key={w}
                    className="flex gap-2 rounded-xl bg-warning-bg px-4 py-3 text-[15px] leading-snug text-warning-ink"
                  >
                    <TriangleAlert size={18} className="mt-px shrink-0" aria-hidden />
                    {w}
                  </p>
                ))}
              </div>

              <div className="rounded-xl bg-surface-2 px-4 py-3.5 lg:col-start-1 lg:row-start-2">
                <p className="text-sm font-semibold text-ink">À retenir</p>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {c.remember.map((r) => (
                    <li key={r} className="flex gap-2 text-[15px] leading-snug text-ink">
                      <CircleCheck size={18} className="mt-px shrink-0 text-positive" aria-hidden />
                      {r}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <a href="#sommaire" className="text-sm text-ink-3 underline-offset-4 hover:text-ink hover:underline">
                Retour au sommaire ↑
              </a>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
