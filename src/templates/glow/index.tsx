import { TEMPLATE_MAP } from "../meta";
import { blocksFor, splitSections } from "../primitives/build";
import { Contacts, NameBlock, Photo } from "../primitives/parts";
import { TwoColumnFrame } from "../primitives/two-column";
import type { FrameProps, TemplateDefinition } from "../types";

function Frame(props: FrameProps) {
  return <TwoColumnFrame {...props} prefix="gl" sideFirst />;
}

/**
 * Glow: a gradient header with soft circles, pill-shaped section titles and
 * a rounded tinted column at the inline start with skills and language bars.
 */
export const glow: TemplateDefinition = {
  meta: TEMPLATE_MAP.glow,
  className: "tpl-glow",
  themeDefaults: { fontHeading: "rubik", headingStyle: "filled" },
  sideTypes: ["skills", "languages"],
  build(ctx) {
    const { main, side } = splitSections(ctx, this.sideTypes);
    return {
      header: (
        <div className="gl-band-inner">
          <Photo ctx={ctx} className="gl-photo" />
          <div className="gl-band-text">
            <NameBlock ctx={ctx} />
            <Contacts ctx={ctx} />
          </div>
        </div>
      ),
      main: blocksFor(ctx, main, { subtitleInline: true }),
      side: blocksFor(ctx, side, { subtitleInline: false, skills: "chips", datePlacement: "above", languageBars: true }),
    };
  },
  Frame,
};
