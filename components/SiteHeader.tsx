import Link from "next/link";
import Burst from "./Burst";

/** The tabloid masthead for the article pages. The map tool has its own, with Share. */
export default function SiteHeader() {
  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b-4 border-ink bg-taxi px-3 sm:px-5">
      <Link href="/nyc/" className="flex items-center gap-2.5">
        <Burst size={46} shadow={false}>
          <span className="text-[26px] text-white">!</span>
        </Burst>
        <span className="font-display text-[30px] uppercase leading-none sm:text-[34px]">
          As Big As
        </span>
      </Link>
      <Link
        href="/nyc/"
        className="border-[3px] border-ink bg-white px-3 py-1.5 text-sm font-extrabold
                   shadow-[4px_4px_0_var(--color-ink)]"
      >
        Try the map
      </Link>
    </header>
  );
}
