/** Small shared presentation grammar. Model/source HTML is always literal text. */
export type MessageLink = {label: string; url: string};
export type MessageSpan = {text: string; url?: string};
export type MessageBlock =
  | {kind: 'paragraph'; spans: MessageSpan[]}
  | {kind: 'list'; ordered: boolean; start: number; items: MessageSpan[][]};

export function messageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || /[\s<>\\]/.test(value)) return;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return;
    return url.href.replace(/[()]/g, char => char === '(' ? '%28' : '%29');
  } catch { return; }
}

// Only the server creates these links from approved evidence. Encoding parentheses
// keeps genuine product paths intact without letting them break the link syntax.
export function messageLink(text: string, url: string) {
  const href = messageUrl(url);
  if (!href) return text;
  return `[${text.replace(/[\\\[\]]/g, '\\$&')}](${href.replace(/[()]/g, char => char === '(' ? '%28' : '%29')})`;
}

function inlineSpans(text: string): MessageSpan[] {
  const spans: MessageSpan[] = [];
  const pattern = /\[((?:\\.|[^\]\\\n])+)\]\(([^\s()<>]+)\)/g;
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    const url = messageUrl(match[2]);
    if (!url) continue;
    if (match.index! > offset) spans.push({text: text.slice(offset, match.index)});
    spans.push({text: match[1].replace(/\\([\\\[\]])/g, '$1'), url});
    offset = match.index! + match[0].length;
  }
  if (offset < text.length) spans.push({text: text.slice(offset)});
  return spans;
}

export function messagePresentation(content: string, links: MessageLink[] = []) {
  const blocks: MessageBlock[] = [], sourceLinks: MessageLink[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({kind: 'paragraph', spans: inlineSpans(paragraph.join('\n'))});
    paragraph = [];
  };
  for (const line of content.replace(/\r\n?/g, '\n').split('\n')) {
    const namedSource = line.startsWith('Source · ') ? inlineSpans(line.slice('Source · '.length)) : [];
    if (namedSource.length === 1 && namedSource[0].url) {
      flush(); sourceLinks.push({label: namedSource[0].text, url: namedSource[0].url}); continue;
    }
    const legacySource = line.match(/^Source · (https?:\/\/\S+)$/);
    const legacyUrl = legacySource && messageUrl(legacySource[1]);
    if (legacyUrl) {
      flush();
      const url = new URL(legacyUrl);
      sourceLinks.push({label: `${url.hostname}${url.pathname}`, url: legacyUrl});
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    const bullet = line.match(/^ {0,3}(?:[-•*]|(\d{1,2})[.)])\s+(.+)$/);
    if (bullet) {
      flush();
      const ordered = !!bullet[1], start = Number(bullet[1] || 1), previous = blocks.at(-1);
      if (previous?.kind === 'list' && previous.ordered === ordered && (!ordered || start === previous.start + previous.items.length)) {
        previous.items.push(inlineSpans(bullet[2]));
      } else blocks.push({kind: 'list', ordered, start, items: [inlineSpans(bullet[2])]});
    } else paragraph.push(line);
  }
  flush();
  const inlineUrls = new Set(blocks.flatMap(block => block.kind === 'paragraph' ? block.spans : block.items.flat()).flatMap(span => span.url ? [span.url] : []));
  const unique = new Map<string, MessageLink>();
  for (const link of [...(Array.isArray(links) ? links : []), ...sourceLinks]) {
    const url = messageUrl(link?.url);
    if (url && typeof link.label === 'string' && link.label.trim() && !inlineUrls.has(url) && !unique.has(url)) {
      unique.set(url, {label: link.label.slice(0, 200), url});
    }
  }
  return {blocks, links: [...unique.values()].slice(0, 4)};
}

// Keep generated presentation syntax out of model history and owner snippets.
// Call only for assistant messages, never reinterpret customer or staff wording.
export function messagePlainText(content: string): string {
  return messagePresentation(content).blocks.map(block => block.kind === 'paragraph'
    ? block.spans.map(span => span.text).join('')
    : block.items.map((item, index) => `${block.ordered ? `${block.start + index}.` : '-'} ${item.map(span => span.text).join('')}`).join('\n')
  ).join('\n\n');
}

/** Plain DOM counterpart of AssistantMessage; no innerHTML or HTML interpretation. */
export function renderAssistantMessage(element: HTMLElement, content: string, links?: MessageLink[]) {
  const doc = element.ownerDocument, body = doc.createElement('div');
  body.className = 'hd-answer';
  const presentation = messagePresentation(content, links);
  function appendSpans(parent: HTMLElement, spans: MessageSpan[]) {
    for (const span of spans) {
      if (!span.url) { parent.append(doc.createTextNode(span.text)); continue; }
      const anchor = doc.createElement('a');
      anchor.href = span.url; anchor.textContent = span.text;
      anchor.target = '_blank'; anchor.rel = 'noopener noreferrer';
      parent.append(anchor);
    }
  }
  for (const block of presentation.blocks) {
    if (block.kind === 'paragraph') {
      const paragraph = doc.createElement('p'); appendSpans(paragraph, block.spans); body.append(paragraph);
    } else {
      const list = doc.createElement(block.ordered ? 'ol' : 'ul');
      if (block.ordered) list.setAttribute('start', String(block.start));
      for (const spans of block.items) {
        const item = doc.createElement('li'); appendSpans(item, spans); list.append(item);
      }
      body.append(list);
    }
  }
  if (presentation.links.length) {
    const sources = doc.createElement('div'); sources.className = 'hd-answer-sources'; sources.setAttribute('aria-label', 'Sources');
    for (const link of presentation.links) appendSpans(sources, [{text: link.label, url: link.url}]);
    body.append(sources);
  }
  element.replaceChildren(body);
}

declare global {
  interface Window { HaloDeskMessageRenderer?: typeof renderAssistantMessage }
}
