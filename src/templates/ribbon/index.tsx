import { TEMPLATE_MAP } from "../meta";
import { blocksFor, splitSections } from "../primitives/build";
import { Contacts, NameBlock, Photo } from "../primitives/parts";
import type { FrameProps, TemplateDefinition } from "../types";

function Frame({ header, main }: FrameProps) {
  return (
    <div className="cv-frame rb-frame">
      {header && <header className="rb-header">{header}</header>}
      <div className="cv-region" data-region="main">
        {main}
      </div>
    </div>
  );
}

/**
 * Ribbon: section titles on ribbons that run in from the page edge at the
 * inline start (right in Hebrew) and end in a swallowtail.
 */
export const ribbon: TemplateDefinition = {
  meta: TEMPLATE_MAP.ribbon,
  className: "tpl-ribbon",
  themeDefaults: { fontHeading: "rubik", headingStyle: "filled", sectionSpacing: 4.5 },
  build(ctx) {
    const { main } = splitSections(ctx, undefined);
    return {
      header: (
        <div className="rb-header-inner">
          <div className="rb-header-text">
            <NameBlock ctx={ctx} />
            <Contacts ctx={ctx} />
          </div>
          <Photo ctx={ctx} className="rb-photo" />
        </div>
      ),
      main: blocksFor(ctx, main, { subtitleInline: true }),
      side: [],
    };
  },
  Frame,
};
