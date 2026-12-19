import { parseAdviceSections } from '@/lib/jobs/advice-format'

export function JobAdviceBlocks({ advice }: { advice: string }) {
  const sections = parseAdviceSections(advice)
  return (
    <div className="hm-jobs__advice-blocks">
      {sections.map((section, index) => (
        <div key={`${section.heading}-${index}`} className="hm-jobs__advice-block">
          {section.heading ? <p className="hm-jobs__advice-label">{section.heading}</p> : null}
          <p className="hm-jobs__advice-body">{section.body}</p>
        </div>
      ))}
    </div>
  )
}
