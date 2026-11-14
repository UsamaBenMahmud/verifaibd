import { Link } from "@tanstack/react-router";
import { useT, useLang, t } from "@/lib/i18n";
import { KaggleButton, HfButton } from "@/components/nav/KaggleButton";
import { Logo } from "@/components/brand/Logo";
import { CONTACT_EMAIL } from "@/lib/links";

export function Footer() {
  const tr = useT();
  const { lang } = useLang();
  const cls = "hover:text-foreground transition";
  return (
    <footer className="border-t border-border mt-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 grid gap-8 md:grid-cols-[1.2fr_1fr_auto] text-sm text-muted-foreground">
        <div>
          <Logo size="sm" />
          <p className="mt-3 max-w-sm">{t("Automated deepfake estimates with privacy by design. Not proof.", "গোপনীয়তা মাথায় রেখে স্বয়ংক্রিয় ডিপফেক অনুমান। প্রমাণ নয়।", lang)}</p>
          {CONTACT_EMAIL && <p className="mt-2"><a className={cls} href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>}
          <p className="mt-3 text-xs">Team JUSTNova · International AI Builders Congress</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-2">
          <Link to="/analyze" className={cls}>{tr("nav.analyze")}</Link>
          <Link to="/trust" className={cls}>{tr("nav.trust")}</Link>
          <Link to="/developers" className={cls}>{tr("nav.developers")}</Link>
          <Link to="/model" className={cls}>{tr("nav.model")}</Link>
          <Link to="/use-cases" className={cls}>{t("Use cases", "ব্যবহারের ক্ষেত্র", lang)}</Link>
          <Link to="/pricing" className={cls}>{t("Pricing", "মূল্য", lang)}</Link>
          <Link to="/architecture" className={cls}>{t("Architecture", "আর্কিটেকচার", lang)}</Link>
          <Link to="/roadmap" className={cls}>{t("Roadmap", "রোডম্যাপ", lang)}</Link>
          <Link to="/status" className={cls}>{t("Status", "স্ট্যাটাস", lang)}</Link>
          <Link to="/changelog" className={cls}>{t("Changelog", "পরিবর্তন", lang)}</Link>
          <Link to="/about" className={cls}>{t("About", "আমাদের কথা", lang)}</Link>
          <Link to="/extension" className={cls}>{t("Extension (Beta)", "এক্সটেনশন (বেটা)", lang)}</Link>
          <Link to="/privacy" className={cls}>{t("Privacy", "গোপনীয়তা", lang)}</Link>
          <Link to="/terms" className={cls}>{t("Terms", "শর্তাবলি", lang)}</Link>
          <Link to="/responsible-use" className={cls}>{t("Responsible use", "দায়িত্বশীল ব্যবহার", lang)}</Link>
          <Link to="/contact" className={cls}>{t("Contact", "যোগাযোগ", lang)}</Link>
        </nav>
        <div className="flex flex-col gap-2">
          <KaggleButton />
          <HfButton />
        </div>
      </div>
    </footer>
  );
}
