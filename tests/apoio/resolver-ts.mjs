// Deixa o Node 24 correr o TypeScript do site nos testes: «./vigia» (sem extensão, como o Next escreve) → «./vigia.ts».
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(esp, ctx, seguinte) {
    if ((esp.startsWith("./") || esp.startsWith("../")) && !/\\.[cm]?[jt]sx?$/.test(esp) && ctx.parentURL?.endsWith(".ts")) {
      try { return await seguinte(esp + ".ts", ctx); } catch {}
    }
    return seguinte(esp, ctx);
  }
`));
