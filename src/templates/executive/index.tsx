import { TEMPLATE_MAP } from "../meta";
import { blocksFor, splitSections } from "../primitives/build";
import { contactEntries, Contacts, NameBlock, PersonalDetailsHeading, Photo } from "../primitives/parts";
import type { Block, FrameProps, TemplateDefinition } from "../types";

function Frame({ header, main, side }: FrameProps) {
  return (
    <div className="cv-frame ex-frame">
      <aside className="ex-side">
        {header && <div className="ex-id">{header}</div>}
        <div className="cv-region" data-region="side">
          {side}
        </div>
      </aside>
      <div className="ex-main">
        <div className="cv-region" data-region="main">
          {main}
        </div>
      </div>
    </div>
  );
}

/**
 * Executive: a dark full-height column at the inline start (right in Hebrew)
 * with the photo, name, personal details, skills and language bars; the main
 * column has section titles with round icons.
 */
export const executive: TemplateDefinition = {
  meta: TEMPLATE_MAP.executive,
  className: "tpl-executive",
  themeDefaults: { headingStyle: "plain" },
  sideTypes: ["skills", "languages"],
  build(ctx) {
    const { main, side } = splitSections(ctx, this.sideTypes);
    const contact: Block[] = contactEntries(ctx).length
      ? [
          {
            key: "side:contact",
            node: (
              <div className="ex-contact">
                <PersonalDetailsHeading ctx={ctx} />
                <Contacts ctx={ctx} layout="stack" />
              </div>
            ),
          },
        ]
      : [];
    return {
      header: (
        <>
          <Photo ctx={ctx} className="ex-photo" />
          <NameBlock ctx={ctx} />
        </>
      ),
      main: blocksFor(ctx, main, { subtitleInline: true, headingIcons: true }),
      side: [...contact, ...blocksFor(ctx, side, { subtitleInline: false, skills: "chips", datePlacement: "above", languageBars: true })],
    };
  },
  Frame,
};
