import Head from "next/head";
import { site_url } from "../config/config";

export function StaticRedirect({
  destination,
  preserveLocation = false,
}: {
  destination: string;
  preserveLocation?: boolean;
}) {
  const target = JSON.stringify(destination).replace(/</g, "\\u003c");
  return (
    <>
      <Head>
        <title>Continue to lojban.pw</title>
        <link rel="canonical" href={site_url + destination} />
        <meta httpEquiv="refresh" content={`0;url=${destination}`} />
      </Head>
      {preserveLocation ? (
        <script dangerouslySetInnerHTML={{
          __html: `if (location.search || location.hash) location.replace(${target} + location.search + location.hash);`,
        }} />
      ) : null}
      <p className="p-8">
        <a href={destination}>Continue to the site</a>
      </p>
    </>
  );
}
