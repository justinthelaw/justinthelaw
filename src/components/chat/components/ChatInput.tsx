/**
 * ChatInput Component
 * Input field and send button for user messages
 */

import React, { KeyboardEvent, useId, useRef, useState } from "react";

import { ArrowUpIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getMessageInputBudget } from "@/services/ai/contextProvider";

import { LimitWarning } from "./LimitWarning";

export interface ChatInputProps {
  onSend: (message: string) => void;
  isSendDisabled: boolean;
  isInputDisabled: boolean;
  placeholder: string;
}

export function ChatInput({
  onSend,
  isSendDisabled,
  isInputDisabled,
  placeholder,
}: ChatInputProps): React.ReactElement {
  const [inputText, setInputText] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();
  const inputBudget = getMessageInputBudget(inputText);
  const showInputLimitWarning =
    inputText.trim().length > 0 && inputBudget.isTrimmed;

  function handleSend(): void {
    if (!inputText.trim() || isSendDisabled) {
      return;
    }

    onSend(inputText.trim());
    setInputText("");

    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="shrink-0 border-t border-border/70 bg-popover px-3 py-2 sm:px-4 sm:py-3">
      <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-background/55 p-1.5 transition-colors focus-within:border-sky-200/35">
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="sr-only">
            Message to AI assistant
          </label>
          <Textarea
            aria-describedby={
              showInputLimitWarning ? "chat-input-limit-warning" : undefined
            }
            className="field-sizing-fixed min-h-[44px]! max-h-[min(6rem,25dvh)] resize-none border-transparent bg-transparent px-2 py-1.5 text-base placeholder:text-muted-foreground focus-visible:border-transparent focus-visible:ring-0 dark:bg-transparent dark:disabled:bg-transparent"
            data-testid="chat-input"
            disabled={isInputDisabled}
            id={inputId}
            onChange={(event) => setInputText(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            ref={inputRef}
            rows={2}
            value={inputText}
          />
        </div>
        <div className="relative flex size-[44px] shrink-0 items-end justify-center">
          {showInputLimitWarning && (
            <LimitWarning
              className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2"
              id="chat-input-limit-warning"
              message={`Message trimmed: ${inputBudget.trimmedCharacters} characters`}
              testId="chat-input-limit-warning"
            />
          )}
          <Button
            className="size-[44px] rounded-xl bg-sky-100 text-slate-950 hover:bg-white disabled:bg-muted disabled:text-muted-foreground"
            aria-label="Send message"
            tooltip="Send message"
            data-testid="chat-send-button"
            disabled={isSendDisabled || !inputText.trim()}
            onClick={handleSend}
            type="button"
          >
            <ArrowUpIcon aria-hidden="true" className="size-5" />
          </Button>
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        AI answers may be inaccurate.
      </p>
    </div>
  );
}
