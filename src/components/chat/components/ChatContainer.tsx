/**
 * ChatContainer Component
 * Main container orchestrating chat functionality with all hooks and child components
 */

import React, { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRightIcon, BotIcon, LockKeyholeIcon, Trash2Icon, XIcon } from "lucide-react";

import { MODEL_DOWNLOAD_SIZE_MB } from "@/config/models";
import { useChatStore } from "@/stores/chatStore";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useAIGeneration, useChatHistory, useModelManagement } from "../hooks";
import { ChatInput } from "./ChatInput";
import { ChatMessages } from "./ChatMessages";

export interface ChatContainerProps {
  onClose: () => void;
}

export function ChatContainer({ onClose }: ChatContainerProps): React.ReactElement {
  const shouldReduceMotion = useReducedMotion();
  const { messages, clearHistory, canClear } = useChatHistory();
  const { isGenerating, currentResponse, generate } = useAIGeneration();
  const {
    isLoading,
    isReady,
    error,
    loadingMessage,
    startModelLoad,
  } = useModelManagement();
  const trimmedProfileCharacters = useChatStore((state) => state.trimmedProfileCharacters) ?? 0;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: shouldReduceMotion ? "auto" : "smooth",
    });
  }, [messages, currentResponse, isGenerating, isLoading, shouldReduceMotion]);

  function handleSend(message: string): void {
    if (error) {
      if (typeof window !== "undefined") {
        window.location.reload();
      }
      return;
    }

    if (!isReady) {
      return;
    }

    generate(message);
  }

  function handleClearHistory(): void {
    if (canClear) {
      clearHistory();
    }
  }

  function handleOpenChange(isOpen: boolean): void {
    if (!isOpen) {
      onClose();
    }
  }

  const placeholder = error
    ? "Retry loading to chat…"
    : isLoading && !isReady
      ? "Loading…"
      : isGenerating
        ? "Replying…"
        : !isReady
          ? "Start chat to ask a question…"
          : "Ask a question…";

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex h-[min(88dvh,46rem)] w-[calc(100%-1.5rem)] max-w-lg flex-col gap-0 overflow-hidden rounded-3xl border border-white/10 bg-popover p-0 shadow-[0_28px_80px_-20px_rgba(0,0,0,.85)] ring-0 max-lg:[@media(max-height:600px)]:h-[calc(100dvh-1.5rem)] lg:top-auto lg:right-6 lg:bottom-6 lg:left-auto lg:h-[min(43rem,calc(100dvh-3rem))] lg:w-[30rem] lg:max-w-none lg:translate-x-0 lg:translate-y-0"
        onCloseAutoFocus={(event) => event.preventDefault()}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          titleRef.current?.focus();
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
        showCloseButton={false}
      >
        <DialogHeader className="shrink-0 flex-row items-center justify-between gap-2 border-b border-white/8 bg-popover px-3 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <div aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl border border-sky-200/12 bg-sky-200/8">
              <BotIcon viewBox="1 1 22 22" className="size-6 fill-[#4c7fa7] text-[#acd6e7]" />
            </div>
            <div className="min-w-0 space-y-1">
              <DialogTitle ref={titleRef} tabIndex={-1} className="text-base font-semibold tracking-tight outline-none">
                AI Chatbot
              </DialogTitle>
              <DialogDescription className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <LockKeyholeIcon aria-hidden="true" className="size-3 text-sky-200/80" />
                Private, on-device
              </DialogDescription>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button
              aria-label="Clear chat history"
              className="size-11 rounded-xl text-muted-foreground"
              data-testid="chat-clear-button"
              disabled={isGenerating}
              onClick={handleClearHistory}
              size="icon"
              type="button"
              variant="ghost"
              tooltip={isGenerating ? "Clear after reply" : "Clear chat history"}
              tooltipId="chat-clear-tooltip"
              tooltipSide="bottom"
            >
              <Trash2Icon aria-hidden="true" className="size-4" />
            </Button>

            <DialogClose asChild>
              <Button
                aria-label="Close chat"
                className="size-11 rounded-xl text-muted-foreground"
                tooltip="Close chat"
                tooltipSide="bottom"
                size="icon"
                type="button"
                variant="ghost"
              >
                <XIcon aria-hidden="true" className="size-4" />
              </Button>
            </DialogClose>
          </div>
        </DialogHeader>

        {!isReady && !isLoading && !error ? (
          <section
            aria-label="Start private chat"
            className="flex min-h-0 flex-1 flex-col bg-[radial-gradient(ellipse_at_50%_32%,rgba(125,179,216,.11),transparent_67%)] px-5 py-4 [@media(max-height:600px)]:py-2"
            data-testid="model-download-consent"
          >
            <div
              aria-label="Model download details"
              className="flex min-h-0 flex-1 overflow-y-auto"
              role="region"
              tabIndex={0}
            >
              <div className="m-auto flex w-full max-w-xs flex-col items-center text-center">
                <div aria-hidden="true" className="mb-5 grid size-15 shrink-0 place-items-center rounded-2xl border border-sky-200/16 bg-sky-200/8 shadow-[0_10px_40px_-15px_rgba(125,179,216,.35)] [@media(max-height:600px)]:mb-3 [@media(max-height:600px)]:size-11">
                  <LockKeyholeIcon className="size-6 text-sky-100" strokeWidth={1.7} />
                </div>
                <h2 className="text-2xl font-semibold tracking-tight sm:text-[1.65rem]">Chat privately</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Ask about the experience, education, and projects in this portfolio.
                </p>
                <p id="chat-model-download-details" className="mt-4 w-full rounded-xl border border-white/8 bg-background/35 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                  Downloads about {MODEL_DOWNLOAD_SIZE_MB} MB; a compatibility fallback
                  may download another {MODEL_DOWNLOAD_SIZE_MB} MB. Chats stay in this browser.
                </p>
              </div>
            </div>
            <Button
              aria-describedby="chat-model-download-details"
              className="mx-auto mt-3 h-11 min-h-11 w-full max-w-xs shrink-0 gap-2 rounded-xl bg-sky-100 px-4 font-semibold text-slate-950 hover:bg-white"
              data-testid="model-load-button"
              onClick={startModelLoad}
              size="lg"
              type="button"
              tooltip="Start private chat"
            >
              Start chat
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </Button>
          </section>
        ) : (
          <ScrollArea
            className="min-h-0 flex-1 bg-background/45"
            data-testid="chat-messages-scroll"
          >
            <div className="flex min-h-full flex-col px-3 py-5 sm:px-5">
              <ChatMessages
                currentResponse={currentResponse}
                error={error}
                isGenerating={isGenerating}
                isLoading={isLoading}
                loadingMessage={loadingMessage}
                messages={messages}
                onRetryModelLoad={startModelLoad}
                showPersonalContextTrimWarning={trimmedProfileCharacters > 0}
                trimmedPersonalContextCharacters={trimmedProfileCharacters}
              />
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>
        )}

        <ChatInput
          isInputDisabled={!isReady || isGenerating || !!error}
          isSendDisabled={!isReady || isGenerating || !!error}
          onSend={handleSend}
          placeholder={placeholder}
        />
      </DialogContent>
    </Dialog>
  );
}
