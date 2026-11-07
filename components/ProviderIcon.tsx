import {providerIcons} from '@/lib/social-sign-in';
export default function ProviderIcon({provider}:{provider:'google'|'facebook'}){
 return <span className="social-provider-icon" aria-hidden="true" data-provider-icon={provider} style={{display:'inline-flex',verticalAlign:'middle',marginRight:9,lineHeight:0}} dangerouslySetInnerHTML={{__html:providerIcons[provider]}}/>;
}
