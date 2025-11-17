import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
} from '~/components/ai-elements/prompt-input';

interface RecipeChatInputProps {
  onSubmit: (
    message: { text?: string; files?: Array<{ url: string }> },
    e: React.FormEvent,
  ) => void;
  isSubmitting: boolean;
  placeholder?: string;
}

export function RecipeChatInput({
  onSubmit,
  isSubmitting,
  placeholder = 'Tell me about your recipe...',
}: RecipeChatInputProps) {
  return (
    <div className="border-t px-3 py-3 shrink-0">
      <PromptInput onSubmit={onSubmit}>
        <PromptInputTextarea
          placeholder={placeholder}
          disabled={isSubmitting}
        />
        <PromptInputSubmit
          status={isSubmitting ? 'submitted' : undefined}
          className="mr-3"
        />
      </PromptInput>
    </div>
  );
}
