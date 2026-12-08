import { BriefItem } from "@/components/assistant/brief-card";

/** A brief with three sections (fixed per page by the backend), what to do and a risk to watch. */
export interface SectionBrief {
  headline: string;
  sections: { key: string; label: string; text: string }[];
  actions: string[];
  watch: string;
}

/** The body of an Insights tab's or Selling page's brief: headline, three sections, actions and a risk to watch. */
export function SectionBriefBody({ brief, icons }: { brief: SectionBrief; icons: Record<string, string> }) {
  return (
    <>
      <p className="daily-brief-headline m-0 mb-3">{brief.headline}</p>
      <div className="grid">
        {brief.sections.map((s) => (
          <div key={s.key} className="col-12 md:col-4">
            <BriefItem icon={icons[s.key] ?? "pi pi-info-circle"} label={s.label}>
              {s.text}
            </BriefItem>
          </div>
        ))}
      </div>
      <div className="grid mt-1">
        {brief.actions.length > 0 && (
          <div className="col-12 md:col-8">
            <BriefItem icon="pi pi-bolt" label="What to do">
              <ul className="brief-list">
                {brief.actions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </BriefItem>
          </div>
        )}
        {brief.watch && (
          <div className="col-12 md:col-4">
            <BriefItem icon="pi pi-exclamation-triangle" label="Watch out">
              {brief.watch}
            </BriefItem>
          </div>
        )}
      </div>
    </>
  );
}
