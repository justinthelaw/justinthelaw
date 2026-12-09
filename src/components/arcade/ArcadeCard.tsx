import Image from "next/image";
import { PlayIcon } from "lucide-react";
import { DERIVED_CONFIG } from "@/config/site";
import type { ArcadeGame } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription } from "@/components/ui/card";
import { PixelBlob } from "./PixelBlob";
import styles from "./Arcade.module.css";

interface ArcadeCardProps {
  game: ArcadeGame;
  onPlay: (game: ArcadeGame) => void;
}

export function ArcadeCard({ game, onPlay }: ArcadeCardProps): React.ReactElement {
  const headingId = `arcade-${game.id}`;
  const previewSrc = game.preview?.src.startsWith("/")
    ? `${DERIVED_CONFIG.basePath}${game.preview.src}`
    : game.preview?.src;

  return (
    <article aria-labelledby={headingId} className="min-w-0">
      <Card className="gap-0 border border-border/70 bg-card/70 py-0 shadow-sm ring-0">
        <div className={`${styles.preview} ${styles[game.blobVariant]} ${game.preview ? styles.imagePreview : ""}`}>
          {game.preview && previewSrc ? (
            <Image src={previewSrc} alt={game.preview.alt} width={640} height={360} className={styles.previewImage} unoptimized />
          ) : (
            <PixelBlob variant={game.blobVariant} className={styles.previewSprite} />
          )}
        </div>
        <CardContent className="p-4 sm:p-5">
          <h2 id={headingId} className="font-heading text-xl font-semibold leading-snug tracking-tight [overflow-wrap:anywhere]">{game.title}</h2>
          <CardDescription className="mt-2 text-base leading-relaxed [overflow-wrap:anywhere]">{game.description}</CardDescription>
          <div className="mt-4 flex justify-end">
            <Button
              id={`play-${game.id}`}
              variant="outline"
              size="lg"
              className="min-h-[44px] min-w-24 max-w-full"
              disabled={!game.entryPoint}
              tooltip={game.entryPoint ? "Play game" : "Coming soon"}
              aria-label={game.entryPoint ? `Play ${game.title}` : "Play, coming soon"}
              onClick={() => onPlay(game)}
            >
              {game.entryPoint && <PlayIcon aria-hidden="true" />}
              {game.entryPoint ? "Play" : "Unavailable"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </article>
  );
}
