import { TEMPLATE_MAP } from "../meta";
import { blocksFor, splitSections } from "../primitives/build";
import { Contacts, initials, NameBlock } from "../primitives/parts";
import { TwoColumnFrame } from "../primitives/two-column";
import type { FrameProps, TemplateDefinition } from "../types";

function Frame(props: FrameProps) {
  return <TwoColumnFrame {...props} prefix="mg" />;
}

/**
 * Monogram: the initials in a double ring beside the name, a contact strip,
 * and a narrow column (right in Hebrew, right in English too) for skills and
 * languages.
 */
export const monogram: TemplateDefinition = {
  meta: TEMPLATE_MAP.monogram,
  className: "tpl-monogram",
  themeDefaults: { fontHeading: "secular-one", headingStyle: "line" },
  sideTypes: ["skills", "languages"],
  build(ctx) {
    const { main, side } = splitSections(ctx, this.sideTypes);
    const mono = initials(ctx.doc.basics.name);
    return {
      header: (
        <>
          <div className="mg-id">
            {mono && (
              <div className="mg-mono" aria-hidden>
                <span>{mono}</span>
              </div>
            )}
            <div className="mg-id-text">
              <NameBlock ctx={ctx} />
            </div>
          </div>
          <Contacts ctx={ctx} />
        </>
      ),
      main: blocksFor(ctx, main, { subtitleInline: true }),
      side: blocksFor(ctx, side, { subtitleInline: false, skills: "chips", datePlacement: "above", languageBars: true }),
    };
  },
  Frame,
};
