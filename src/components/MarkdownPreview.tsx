"use client";

import { useTranslations } from "next-intl";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { normalizeMarkdownLineBreaks } from "@/lib/markdown";

interface MarkdownPreviewProps {
  content: string;
  emptyText?: string;
}

export function MarkdownPreview({ content, emptyText }: MarkdownPreviewProps) {
  const t = useTranslations("recipe");
  if (!content || content.trim().length === 0) {
    return (
      <p className="text-sm italic text-zinc-500">
        {emptyText ?? t("noInstructions")}
      </p>
    );
  }

  return (
    <div className="prose-kitchen">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>
        {normalizeMarkdownLineBreaks(content)}
      </ReactMarkdown>
    </div>
  );
}
