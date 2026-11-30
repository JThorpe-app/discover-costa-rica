import ReactMarkdown from "react-markdown";

/**
 * Renders member-facing markdown (itineraries, the playbook).
 *
 * react-markdown never renders raw HTML, and skipHtml drops it entirely
 * (rather than showing it as text), so nothing typed into a row in the
 * Table Editor can inject markup or scripts into the page.
 */

// react-markdown passes its syntax-tree node as a prop; drop it so it is
// not written onto the HTML element as node="[object Object]".
const el = (Tag, className) => function MarkdownElement({ node, ...props }) {
  return <Tag className={className} {...props} />;
};

const components = {
  h1: el("h3", "mt-8 font-display text-h3 font-normal text-navy first:mt-0"),
  h2: el("h3", "mt-8 font-display text-h3 font-normal text-navy first:mt-0"),
  h3: el("h4", "mt-6 text-[1.05rem] font-semibold text-navy first:mt-0"),
  h4: el("h5", "mt-5 text-[0.95rem] font-semibold text-navy first:mt-0"),
  p: el("p", "mt-4 leading-relaxed text-ink/75 first:mt-0"),
  ul: el("ul", "mt-4 list-disc space-y-1.5 pl-5 text-ink/75 marker:text-green first:mt-0"),
  ol: el("ol", "mt-4 list-decimal space-y-1.5 pl-5 text-ink/75 marker:text-green first:mt-0"),
  li: el("li", "leading-relaxed"),
  strong: el("strong", "font-semibold text-ink"),
  blockquote: el("blockquote", "mt-4 border-l-[3px] border-green pl-4 text-ink/65"),
  a: function MarkdownLink({ node, ...props }) {
    return (
      <a {...props} target="_blank" rel="noopener noreferrer"
        className="font-medium text-green underline underline-offset-4 hover:text-green-hi" />
    );
  },
  hr: () => <hr className="my-8 border-ink/10" />,
  // Images are not part of itineraries or the playbook; drop them.
  img: () => null,
};

export default function Markdown({ children }) {
  if (!children?.trim()) return null;
  return (
    <div className="text-[1rem]">
      <ReactMarkdown components={components} skipHtml>{children}</ReactMarkdown>
    </div>
  );
}
