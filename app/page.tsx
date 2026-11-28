import type { Metadata } from "next";
import Link from "next/link";

/**
 * The site root forwards to /nyc, the only city so far.
 *
 * Static export can't do server redirects (next.config `redirects` needs a server),
 * so this page sends the browser on with a meta refresh. React hoists the <meta>
 * into <head>. The link is a fallback in case the refresh doesn't fire.
 */
export const metadata: Metadata = {
  alternates: { canonical: "/nyc/" },
};

export default function Home() {
  return (
    <>
      <meta httpEquiv="refresh" content="0; url=/nyc/" />
      <p className="p-8">
        Heading to <Link href="/nyc/">as big as NYC</Link>…
      </p>
    </>
  );
}
