import { TEMPLATE_MAP } from "../meta";
import { blocksFor, splitSections } from "../primitives/build";
import { Contacts, NameBlock, Photo } from "../primitives/parts";
import type { FrameProps, TemplateDefinition } from "../types";

function Frame({ header, main }: FrameProps) {
  return (
    <div className="cv-frame fm-frame">
      {header && <header className="fm-header">{header}</header>}
      <div className="cv-region" data-region="main">
        {main}
      </div>
    </div>
  );
}

/**
 * Formal: the layout most Israeli CVs use — a centered name with one contact
 * line separated by bars, section titles on a shaded strip, and dates in a
 * column at the start of each entry.
 */
export const formal: TemplateDefinition = {
  meta: TEMPLATE_MAP.formal,
  className: "tpl-formal",
  themeDefaults: { fontBody: "assistant", fontHeading: "assistant", headingStyle: "filled", showIcons: false, sectionSpacing: 4.5 },
  build(ctx) {
    const { main } = splitSections(ctx, undefined);
    return {
      header: (
        <>
          <Photo ctx={ctx} className="fm-photo" />
          <NameBlock ctx={ctx} />
          <Contacts ctx={ctx} />
        </>
      ),
      main: blocksFor(ctx, main, { subtitleInline: true }),
      side: [],
    };
  },
  Frame,
};
