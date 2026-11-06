import {Fragment} from 'react';
import {messagePresentation, type MessageLink, type MessageSpan} from '@/lib/chat-message';

function spans(items: MessageSpan[]) {
  return items.map((item, index) => item.url
    ? <a key={index} href={item.url} target="_blank" rel="noopener noreferrer">{item.text}</a>
    : <Fragment key={index}>{item.text}</Fragment>);
}

export default function AssistantMessage({content, links}: {content: string; links?: MessageLink[]}) {
  const result = messagePresentation(content, links);
  return <div className="hd-answer">
    {result.blocks.map((block, index) => {
      if (block.kind === 'paragraph') return <p key={index}>{spans(block.spans)}</p>;
      const items = block.items.map((item, i) => <li key={i}>{spans(item)}</li>);
      return block.ordered ? <ol key={index} start={block.start}>{items}</ol> : <ul key={index}>{items}</ul>;
    })}
    {!!result.links.length && <div className="hd-answer-sources" aria-label="Sources">{result.links.map(link =>
      <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>
    )}</div>}
  </div>;
}
