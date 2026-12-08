import Head from "next/head";
import { useEffect } from "react";
import { useRouter } from "next/router";
import { site_url } from "../config/config";
import { normalizeCanonicalPath } from "../lib/seo";

export default function LegacyRedirect() {
  const router = useRouter();
  const destination = normalizeCanonicalPath("/en" + router.asPath);

  useEffect(() => {
    if (router.isReady) void router.replace("/en" + router.asPath);
  }, [router]);

  return (
    <>
      <Head>
        <link rel="canonical" href={site_url + destination} />
      </Head>
      <noscript><p className="p-8"><a href={destination}>Continue to the site</a></p></noscript>
    </>
  );
}
