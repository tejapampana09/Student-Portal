import { cookies } from "next/headers";
import { config, digest, GRANT_DAYS } from "@/server/mcp/config";
import { database, grants } from "@/server/mcp/store";
import Consent from "./Consent";

export const metadata = { title: "Connect your portal", robots: { index: false, follow: false } };

export default async function Connect() {
  const jar = await cookies();
  let message = "This request has expired. Start again from ChatGPT or Claude.";
  try {
    const browser = jar.get(config().cookie)?.value;
    if (browser) {
      const grant = await grants(await database()).findOne({
        browserHash: digest(browser), resource: config().resource, expiresAt: { $gt: new Date() },
      });
      if (grant) return <Consent provider={grant.provider} requestId={grant._id} days={GRANT_DAYS} />;
    }
  } catch {
    message = "Connections are temporarily unavailable. Please try again later.";
  }
  return <main className="grid min-h-screen place-items-center p-6 text-center">{message}</main>;
}
