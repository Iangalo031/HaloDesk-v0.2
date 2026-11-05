// Pure business-rule functions; independent of any AI provider, database or API.
const risky=/\b(price|pricing|fee|cost|peso|php|discount|refund|deposit|payment\s*details|diagnos|treatment|prescri|medicine|dosage|symptom|emergency|medical|dental|patient|surgery|extraction|appointment|available|schedule|hours|open|closed|guarantee|address|phone|personal|account|password|policy|legal|consultation|duration|minute|minutes|quote|estimate|availability|time|slot|booking|procedure)\b/i;
const pii=/\b\+?\d[\d ()-]{8,}\d\b|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/;
export type LearningRisk='low'|'high';
export function hasPersonalIdentifiers(text:string):boolean{return pii.test(text);}
export function learningScore(distinctSessions:number,conflict:boolean):number{
 return Math.max(0,Math.min(100,40+Math.min(20,distinctSessions*4)+Math.min(15,Math.max(0,distinctSessions-1)*4)+10+(conflict?0:15)));
}
export function lowRiskCandidate(input:{category:string;question:string;answer:string;risk:LearningRisk}):boolean{
 return input.risk==='low'&&!hasPersonalIdentifiers(input.question+' '+input.answer)&&!risky.test(input.question+' '+input.answer)&&!/(dental|clinic|medical|health|pharmacy|hospital)/i.test(input.category);
}
export function autoApprovalEligible(score:number,distinctSessions:number,lowRisk:boolean,conflict:boolean):boolean{
 return lowRisk&&!conflict&&score>=80&&distinctSessions>=5;
}
