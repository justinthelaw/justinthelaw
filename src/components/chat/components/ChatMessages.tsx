/**
 * ChatMessages Component
 * Displays chat message history and current AI response
 */

import React, { Fragment, useState } from "react";

import { GENERATION_STATUS_MESSAGES } from "@/config";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import type { ChatMessage } from "@/types";

import { LimitWarning } from "./LimitWarning";
import { Typewriter } from "./Typewriter";

export interface ChatMessagesProps {
  messages: ChatMessage[];
  currentResponse: string;
  isGenerating: boolean;
  isLoading: boolean;
  error: string | null;
  loadingMessage: string | null;
  showPersonalContextTrimWarning: boolean;
  trimmedPersonalContextCharacters: number;
  onRetryModelLoad: () => void;
}

const bubbleStyles = "relative min-w-0 max-w-[90%] sm:max-w-[85%] gap-0 rounded-2xl py-0 ring-1 [--card-spacing:0]";
const assistantBubbleStyles = "rounded-tl-sm bg-card text-card-foreground ring-white/8";
const userBubbleStyles = "rounded-tr-sm bg-secondary text-secondary-foreground ring-sky-200/12";

function GenerationStatus(): React.ReactElement {
  const [message] = useState(
    () =>
      GENERATION_STATUS_MESSAGES[
        Math.floor(Math.random() * GENERATION_STATUS_MESSAGES.length)
      ],
  );

  return (
    <div
      className="flex items-center gap-2 text-sm text-muted-foreground"
      data-testid="generation-status"
    >
      <Spinner
        aria-hidden="true"
        aria-label={undefined}
        className="size-3.5"
        role="presentation"
      />
      <span>{message}</span>
    </div>
  );
}

export function ChatMessages({
  messages,
  currentResponse,
  isGenerating,
  isLoading,
  error,
  loadingMessage,
  showPersonalContextTrimWarning,
  trimmedPersonalContextCharacters,
  onRetryModelLoad,
}: ChatMessagesProps): React.ReactElement {
  const showModelStatus = isLoading && !loadingMessage?.includes("Generating");

  return (
    <div
      className={
        showModelStatus ? "flex min-h-full flex-col items-center" : "space-y-3.5"
      }
    >
      {showModelStatus ? (
        <div
          aria-live="polite"
          className="flex w-full flex-col items-center gap-3 py-8"
          role="status"
        >
          <div
            className="flex w-fit max-w-full items-center justify-center gap-3"
            data-testid="model-loading-status-row"
          >
            <Spinner className="size-6 shrink-0 text-muted-foreground" />
            <p
              className="min-w-0 break-words text-muted-foreground tabular-nums"
              data-testid="model-loading-status"
            >
              {loadingMessage || "Loading..."}
            </p>
          </div>
        </div>
      ) : error ? (
        <Alert
          className="w-full border-destructive/40 bg-destructive/10 p-4 text-center text-foreground"
          data-testid="model-error-status"
        >
          <AlertTitle>Model failed to load</AlertTitle>
          <AlertDescription className="mt-1 text-muted-foreground">
            {error}
          </AlertDescription>
          <div className="mt-3 flex justify-center">
            <Button
              data-testid="model-retry-button"
              tooltip="Retry model download"
              onClick={onRetryModelLoad}
              className="min-h-[44px]"
              size="lg"
              type="button"
              variant="outline"
            >
              Retry download
            </Button>
          </div>
        </Alert>
      ) : (
        <Fragment>
          {messages.map((message, index) => {
            const showProfileWarning =
              showPersonalContextTrimWarning &&
              message.type === "ai" &&
              index === 0;

            return (
              <div
                className={`flex ${
                  message.type === "user" ? "justify-end" : "justify-start"
                }`}
                key={message.id}
              >
                <Card
                  className={`${bubbleStyles} ${message.type === "user" ? userBubbleStyles : assistantBubbleStyles}`}
                  data-testid={
                    message.type === "user"
                      ? "chat-message-user"
                      : "chat-message-ai"
                  }
                >
                  <CardContent className={`relative p-3 ${showProfileWarning ? "pr-10" : ""}`}>
                    <div className="sr-only">
                      {message.type === "user" ? "You" : "AI Assistant"}
                    </div>
                    <div className="whitespace-pre-line text-base leading-relaxed [overflow-wrap:anywhere]">
                      {message.type === "ai" &&
                      messages.length === 1 &&
                      message.id === messages[0].id ? (
                        <Typewriter text={message.content} delay={100} />
                      ) : (
                        message.content
                      )}
                    </div>
                    {showProfileWarning && (
                      <LimitWarning
                        className="absolute top-1.5 right-1.5"
                        message={`Profile trimmed: ${trimmedPersonalContextCharacters} characters`}
                        testId="profile-trim-warning"
                      />
                    )}
                  </CardContent>
                </Card>
              </div>
            );
          })}

          {isGenerating && (
            <div
              aria-live="polite"
              className="flex justify-start"
              role="status"
            >
              <Card className={`${bubbleStyles} ${assistantBubbleStyles}`}>
                <CardContent className="p-3">
                  <div className="sr-only">
                    AI Assistant
                  </div>
                  <div className="whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]">
                    {!currentResponse ? (
                      <GenerationStatus />
                    ) : (
                      <Fragment>
                        {currentResponse}
                        <span className="animate-pulse">|</span>
                      </Fragment>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </Fragment>
      )}
    </div>
  );
}
