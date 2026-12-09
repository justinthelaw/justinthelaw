import Head from "next/head";
import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SITE_CONFIG } from "@/config/site";

export default function NotFound(): React.ReactElement {
  return (
    <>
      <Head>
        <title>{`Page not found | ${SITE_CONFIG.fullName}`}</title>
      </Head>
      <main className="grid min-h-svh place-items-center bg-background px-4 py-8">
        <div className="flex w-full max-w-xl flex-col items-center gap-4 rounded-xl border border-border/70 bg-card p-6 text-center sm:p-8">
          <p className="text-sm font-medium text-muted-foreground">404</p>
          <h1 className="page-title font-heading">Page not found</h1>
          <p className="page-intro">This page may have moved or the link may be outdated.</p>
          <Button asChild variant="outline" size="lg" className="mt-2 min-h-[44px]" tooltip="Back to home">
            <Link href="/">
              <ArrowLeftIcon aria-hidden="true" />
              Back to home
            </Link>
          </Button>
        </div>
      </main>
    </>
  );
}
