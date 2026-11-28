import type { Metadata, Viewport } from "next";
import { Anton, Inter } from "next/font/google";
import Script from "next/script";
import { OG_IMAGE } from "@/lib/seo";
import { CONSENT_KEY } from "@/lib/consent";
import CookieConsent from "@/components/CookieConsent";
import "./globals.css";

/** Google Tag Manager container. GA4 and any other tags are configured inside GTM. */
const GTM_ID = "GTM-5KJ6MZF2";

const anton = Anton({
  variable: "--font-anton",
  weight: "400",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const DESCRIPTION =
  "How big is New York City, really? Drop Manhattan, Brooklyn or all of NYC onto any US town and compare area, population and density at true ground scale.";

export const metadata: Metadata = {
  metadataBase: new URL("https://asbigas.com"),
  title: {
    default: "As Big As: drop NYC on any town",
    template: "%s | As Big As",
  },
  description: DESCRIPTION,
  applicationName: "As Big As",
  openGraph: {
    siteName: "As Big As",
    type: "website",
    locale: "en_US",
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    description: DESCRIPTION,
    images: [OG_IMAGE.url],
  },
  // Listed explicitly: setting any `icons` key replaces Next's automatic favicon tag,
  // which is how the favicon once went missing. Files come from scripts/build-favicons.mjs.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/apple-touch-icon.png",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#ffd100",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${anton.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <CookieConsent />
        {/*
          Consent Mode defaults first, then Google's standard GTM loader, in one script so
          the order can't slip. Analytics cookies stay off unless this visitor already said
          yes (CONSENT_KEY in localStorage); the banner's answer updates it live. The
          `gtm.js` start event is what GTM's page-view triggers listen for.
          afterInteractive: loads after hydration so it never delays the map.
        */}
        <Script id="gtm" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
var c=null;try{c=localStorage.getItem('${CONSENT_KEY}');}catch(e){}
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:c==='granted'?'granted':'denied',wait_for_update:500});
(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}
        </Script>
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
            title="Google Tag Manager"
          />
        </noscript>
      </body>
    </html>
  );
}
