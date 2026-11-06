import type { Metadata } from 'next';
import './globals.css';
import '@/components/chat-message.css';
import {marketingBootstrap} from '@/lib/marketing-boot';
export const metadata:Metadata={title:'HaloDesk | AI Receptionist',description:'An AI receptionist starter platform for small businesses'};
export default function RootLayout({children}:{children:React.ReactNode}){
  return <html lang="en"><head><script dangerouslySetInnerHTML={{__html:marketingBootstrap}}/></head><body>{children}</body></html>;
}
