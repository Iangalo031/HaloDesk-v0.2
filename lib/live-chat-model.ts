export const liveChatStatuses = ['idle', 'waiting', 'offered', 'active', 'offline', 'timed_out', 'closed', 'busy'] as const;
export type LiveChatStatus = typeof liveChatStatuses[number];

export const followUpKinds = ['quote', 'callback'] as const;
export const followUpStatuses = ['new', 'contacted', 'booked', 'closed'] as const;
export type FollowUpKind = typeof followUpKinds[number];
export type FollowUpStatus = typeof followUpStatuses[number];

export type LiveChatTicket = {
  id: string;
  session_id: string;
  status: LiveChatStatus;
  mine: boolean;
  agent_name: string | null;
  created_at: string;
};

export type LiveChatAlert = Pick<LiveChatTicket, 'id' | 'status'> & {messageId?: string};
export type LiveChatOverview = {
  available: boolean;
  count: number;
  alerts: LiveChatAlert[];
};

export const supportId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isAgentRequest(message: string) {
  const text = message.toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ').trim();
  if (/\b(?:don't|do not|no need|not now|ayoko|huwag|wag|hindi kailangan)\b/.test(text)) return false;
  const person = '(?:(?:a |an |the |your )?(?:real |live |human )?(?:person|agent|representative|staff|support team)|somebody|someone|a human)';
  const start = '(?:^|[.!?,]\\s*)(?:(?:hi|hey|hello|please) )?';
  const ask = '(?:(?:can|could|may) i (?:please )?|i (?:want to |need to |would like to |wanna )|let me )?';
  return new RegExp(start + ask + '(?:talk|speak|chat) (?:to|with) ' + person + '\\b').test(text) ||
    new RegExp(start + '(?:(?:can|could) you )?(?:connect|transfer|put|get) me (?:to|with|through to|in touch with) ' + person + '\\b').test(text) ||
    new RegExp(start + '(?:i (?:need|want|would like) )' + person + '\\b').test(text) ||
    /\b(?:makausap|makakausap|makipag[- ]?usap|kausapin|pa[- ]?connect)\b.{0,48}\b(?:tao|agent|staff|representative)\b/.test(text) ||
    /^(?:(?:real|live|human)\s+)?(?:agent|person|human|tao)\s+(?:please|pls|po)\W*$/.test(text);
}
