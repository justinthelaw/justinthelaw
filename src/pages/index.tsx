import { Fragment, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Head from "next/head";
import { BotIcon } from "lucide-react";
import { ArcadePortal } from "@/components/arcade";
import { DERIVED_CONFIG, SITE_CONFIG } from "@/config/site";
import { LinkIconButton } from "@/components/links";
import { GitHubProfile } from "@/components/profile";
import { ResumeViewer } from "@/components/resume";
import { responsiveIconStyles } from "@/components/ui/button";
import { CornerIconButton } from "@/components/ui/corner-icon-button";
import { cn } from "@/lib/utils";

const ChatContainer = dynamic(
  () => import("@/components/chat").then((mod) => ({ default: mod.ChatContainer })),
  { ssr: false }
);

interface SocialLinkItem {
  href: string;
  filename: string;
  altText: string;
  tooltip: string;
}

export default function Home(): React.ReactElement {
  const [showChatBox, setShowChatBox] = useState(false);
  const chatButtonRef = useRef<HTMLButtonElement>(null);

  function focusChatButtonSoon(): void {
    window.requestAnimationFrame(() => {
      chatButtonRef.current?.focus();
    });
  }

  function closeChatBox(): void {
    setShowChatBox(false);
    focusChatButtonSoon();
  }

  const socialLinks: SocialLinkItem[] = [
    {
      href: SITE_CONFIG.socialLinks.github,
      altText: `${SITE_CONFIG.fullName}'s GitHub Profile`,
      filename: "github.png",
      tooltip: "View GitHub profile",
    },
    {
      href: SITE_CONFIG.socialLinks.linkedin,
      altText: `${SITE_CONFIG.fullName}'s LinkedIn Profile`,
      filename: "linkedin.png",
      tooltip: "View LinkedIn profile",
    },
    {
      href: SITE_CONFIG.socialLinks.huggingface,
      altText: `${SITE_CONFIG.fullName}'s HuggingFace Profile`,
      filename: "huggingface.png",
      tooltip: "View HuggingFace profile",
    },
    {
      href: SITE_CONFIG.socialLinks.gitlab,
      altText: `${SITE_CONFIG.fullName}'s GitLab Profile`,
      filename: "gitlab.png",
      tooltip: "View GitLab profile",
    },
  ].filter((link) => link.href.length > 0);

  return (
    <Fragment>
      <Head>
        <title>{SITE_CONFIG.seo.title}</title>
        <meta name="description" content={SITE_CONFIG.seo.description} />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="canonical" href={DERIVED_CONFIG.siteUrl} />
        <meta property="og:type" content="profile" />
        <meta property="og:url" content={DERIVED_CONFIG.siteUrl} />
        <meta property="og:title" content={SITE_CONFIG.seo.title} />
        <meta property="og:description" content={SITE_CONFIG.seo.description} />
        <meta property="og:image" content={SITE_CONFIG.seo.imageUrl} />
        <meta
          property="og:image:alt"
          content={`${SITE_CONFIG.fullName}'s profile photo`}
        />
        <meta property="profile:username" content={SITE_CONFIG.githubUsername} />
        <meta name="twitter:card" content="summary" />
        <meta name="twitter:title" content={SITE_CONFIG.seo.title} />
        <meta name="twitter:description" content={SITE_CONFIG.seo.description} />
        <meta name="twitter:image" content={SITE_CONFIG.seo.imageUrl} />
        <meta
          name="twitter:image:alt"
          content={`${SITE_CONFIG.fullName}'s profile photo`}
        />
      </Head>

      <div className="relative grid min-h-svh grid-rows-[auto_minmax(min(21rem,82svh),1fr)_auto] gap-3 bg-background px-3 pt-8 text-foreground max-[440px]:pt-[72px] sm:gap-4 sm:px-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,oklch(0.24_0.008_285.95_/_0.38),transparent_68%)]"
        />

        <ArcadePortal />

        <header className="relative z-10 mx-auto flex w-full min-w-0 max-w-4xl flex-col items-center gap-3 text-center">
          <h1
            className="page-title font-heading text-foreground"
            data-testid="main-header"
          >
            {SITE_CONFIG.fullName}
          </h1>
          <GitHubProfile description={SITE_CONFIG.profileDescription} />
        </header>

        <main className="relative z-10 flex min-h-0 min-w-0 justify-center">
          <ResumeViewer />
        </main>

        <footer className="sticky bottom-0 z-20 -mx-3 flex justify-center bg-linear-to-t from-background via-background/95 to-background/0 pb-[16px] pt-2 sm:-mx-6">
          <nav
            aria-label="Social profiles"
            className="flex max-w-[calc(100%-104px)] flex-wrap items-center justify-center gap-[4px] rounded-xl border border-border/70 bg-card/90 p-[4px] shadow-sm md:gap-[8px]"
            data-testid="social-footer"
          >
            {socialLinks.map((link) => (
              <LinkIconButton
                key={link.filename}
                link={link.href}
                altText={link.altText}
                filename={link.filename}
                tooltip={link.tooltip}
              />
            ))}
          </nav>
          {!showChatBox && (
            <CornerIconButton
              ref={chatButtonRef}
              type="button"
              edge="bottom"
              onClick={() => setShowChatBox(true)}
              aria-label="Open AI chatbot"
              tooltip="Open AI chat"
              tooltipSide="left"
              data-testid="ai-chatbot-button"
            >
              <BotIcon viewBox="1 1 22 22" className={cn(responsiveIconStyles.icon, "fill-[#4c7fa7] text-[#acd6e7]")} aria-hidden="true" />
            </CornerIconButton>
          )}
        </footer>

        {showChatBox && <ChatContainer onClose={closeChatBox} />}
      </div>
    </Fragment>
  );
}
