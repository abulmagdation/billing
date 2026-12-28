import { baseDesign } from "../../../shared/print-design.mjs";
import arabicRegular from "@fontsource/cairo/files/cairo-arabic-400-normal.woff2?url";
import arabicBold from "@fontsource/cairo/files/cairo-arabic-700-normal.woff2?url";
import latinRegular from "@fontsource/cairo/files/cairo-latin-400-normal.woff2?url";
import latinBold from "@fontsource/cairo/files/cairo-latin-700-normal.woff2?url";

export const printDesign = `
@font-face{font-family:Cairo;font-weight:400;src:url('${arabicRegular}') format('woff2')}
@font-face{font-family:Cairo;font-weight:700;src:url('${arabicBold}') format('woff2')}
@font-face{font-family:Cairo;font-weight:400;src:url('${latinRegular}') format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
@font-face{font-family:Cairo;font-weight:700;src:url('${latinBold}') format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
${baseDesign}`;
