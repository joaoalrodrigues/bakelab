"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface MarkdownPreviewProps {
  content: string;
  emptyText?: string;
}

export function MarkdownPreview({
  content,
  emptyText = "Nenhuma instrução ou nota de fermentação registrada nesta versão.",
}: MarkdownPreviewProps) {
  if (!content || content.trim().length === 0) {
    return (
      <p className="text-sm italic text-zinc-500">{emptyText}</p>
    );
  }

  return (
    <div className="prose-kitchen">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  );
}
