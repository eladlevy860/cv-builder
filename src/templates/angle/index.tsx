import { TEMPLATE_MAP } from "../meta";
import { blocksFor, splitSections } from "../primitives/build";
import { Contacts, NameBlock, Photo } from "../primitives/parts";
import type { FrameProps, TemplateDefinition } from "../types";

function Frame({ header, main }: FrameProps) {
  return (
    <div className="cv-frame an-frame">
      {header && <header className="an-band">{header}</header>}
      <div className={header ? "an-body" : "an-body an-body--rest"}>
        <div className="cv-region" data-region="main">
          {main}
        </div>
      </div>
    </div>
  );
}

/**
 * Angle: a colored header cut on a diagonal, slanted markers before the
 * section titles, skills as tags.
 */
export const angle: TemplateDefinition = {
  meta: TEMPLATE_MAP.angle,
  className: "tpl-angle",
  themeDefaults: { fontHeading: "rubik", headingStyle: "plain", sectionSpacing: 4 },
  build(ctx) {
    const { main } = splitSections(ctx, undefined);
    return {
      header: (
        <div className="an-band-inner">
          <div className="an-band-text">
            <NameBlock ctx={ctx} />
            <Contacts ctx={ctx} />
          </div>
          <Photo ctx={ctx} className="an-photo" />
        </div>
      ),
      main: blocksFor(ctx, main, { subtitleInline: true, skills: "chips" }),
      side: [],
    };
  },
  Frame,
};
