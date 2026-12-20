import React from 'react';

/**
 * Safe inline markdown renderer using pure React JSX bindings.
 * Supports **bold**, `code`, bullet lists, numbered lists, and headings without raw HTML injection.
 */
function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-[12.5px] px-1.5 py-0.5 rounded bg-[#080B11] text-[#38BDF8] border border-[#1E293B]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const FormattedText: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuffer: { ordered: boolean; items: string[] } | null = null;

  const flushList = (key: string) => {
    if (!listBuffer) return;
    if (listBuffer.ordered) {
      blocks.push(
        <ol key={key} className="list-decimal list-inside space-y-1.5 my-2 text-[#CBD5E1]">
          {listBuffer.items.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
    } else {
      blocks.push(
        <ul key={key} className="list-disc list-inside space-y-1.5 my-2 text-[#CBD5E1]">
          {listBuffer.items.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
    }
    listBuffer = null;
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`list-${index}`);
      return;
    }

    if (line.startsWith('### ') || line.startsWith('## ') || line.startsWith('# ')) {
      flushList(`list-${index}`);
      const clean = line.replace(/^#{1,3}\s+/, '');
      blocks.push(
        <h4 key={`h-${index}`} className="text-sm font-semibold text-white mt-3 mb-1.5">
          {renderInline(clean)}
        </h4>,
      );
      return;
    }

    const bulletMatch = line.match(/^[-*]\s+(.+)/);
    if (bulletMatch) {
      if (!listBuffer || listBuffer.ordered) {
        flushList(`list-pre-${index}`);
        listBuffer = { ordered: false, items: [] };
      }
      listBuffer.items.push(bulletMatch[1]);
      return;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.+)/);
    if (orderedMatch) {
      if (!listBuffer || !listBuffer.ordered) {
        flushList(`list-pre-${index}`);
        listBuffer = { ordered: true, items: [] };
      }
      listBuffer.items.push(orderedMatch[1]);
      return;
    }

    flushList(`list-${index}`);
    blocks.push(
      <p key={`p-${index}`} className="leading-relaxed text-[#E2E8F0] my-1.5">
        {renderInline(line)}
      </p>,
    );
  });

  flushList('list-end');

  return <div className="text-[14.5px] space-y-0.5 break-words">{blocks}</div>;
};
