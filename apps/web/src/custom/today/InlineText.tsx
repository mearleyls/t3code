import { type InlinePart, inlineParts } from "./inline";
import { openIn } from "./openExternal";

function Piece({ part, onError }: { part: InlinePart; onError: (message: string) => void }) {
  switch (part.kind) {
    case "text":
      return part.text;
    case "bold":
      return (
        <strong className="font-semibold">
          {part.parts.map((inner) => (
            <Piece key={inner.at} part={inner} onError={onError} />
          ))}
        </strong>
      );
    case "code":
      return <code className="rounded-xs bg-muted px-1 font-mono text-xs">{part.text}</code>;
    case "struck":
      return <s>{part.text}</s>;
    case "link":
      return (
        <button
          type="button"
          className="cursor-pointer text-primary underline-offset-2 hover:underline"
          onClick={() => openIn(part.url, onError)}
        >
          {part.text}
        </button>
      );
  }
}

/**
 * A line of vault Markdown with bold, code and strikethrough shown, and web links that open in
 * the browser; a link that fails to open passes its error to `onError`.
 */
export function InlineText({
  text,
  onError,
}: {
  text: string;
  onError: (message: string) => void;
}) {
  return inlineParts(text).map((part) => <Piece key={part.at} part={part} onError={onError} />);
}
