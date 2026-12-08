import { handleAutomation } from "../../../../lib/automation/handler";
import { site } from "../../../../lib/automation/site";

type Ctx = { params: Promise<{ path?: string[] }> };

async function run(req: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  return handleAutomation(req, path ?? [], site);
}

export { run as GET, run as POST, run as PATCH };
