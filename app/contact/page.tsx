import type { Metadata } from "next";
import Link from "next/link";
import Burst from "@/components/Burst";
import ContactForm from "@/components/ContactForm";
import SiteHeader from "@/components/SiteHeader";
import { OG_IMAGE } from "@/lib/seo";

const TITLE = "Contact";
const DESCRIPTION = "Get in touch with As Big As: questions, corrections, city requests and press.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/contact/" },
  openGraph: {
    title: `${TITLE} | As Big As`,
    description: DESCRIPTION,
    url: "/contact/",
    siteName: "As Big As",
    type: "website",
    locale: "en_US",
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image", title: `${TITLE} | As Big As`, description: DESCRIPTION, images: [OG_IMAGE.url] },
};

export default function Contact() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl px-4 pb-16 pt-6 sm:px-6">
        <div className="flex items-center gap-4">
          <h1 className="font-display text-5xl uppercase leading-[0.95] sm:text-6xl">Holler at us</h1>
          <Burst size={72} className="shrink-0">
            <span className="text-3xl text-white">!</span>
          </Burst>
        </div>
        <p className="mt-4 leading-relaxed">
          Spotted a number that looks off? Want your city, or a city that isn&apos;t New York, to
          get the treatment? Writing a story? Send it over. A real person reads every message.
        </p>

        <div className="mt-8">
          <ContactForm />
        </div>

        <p className="mt-10 text-sm">
          Or skip the paperwork and{" "}
          <Link href="/nyc/" className="font-bold underline">
            drop Manhattan on your town
          </Link>
          .
        </p>
      </main>
    </>
  );
}
