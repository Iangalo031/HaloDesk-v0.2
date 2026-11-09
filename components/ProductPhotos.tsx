'use client';
import {useEffect,useRef} from 'react';
import {mountProductPhotos} from '@/lib/product-gallery-view';

export default function ProductPhotos({href,name,productUrl,focusUrl}:{href:string;name:string;productUrl:string;focusUrl?:string}) {
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>root.current?mountProductPhotos(root.current,href,name,{productUrl,focusUrl}):undefined,[href,name,productUrl,focusUrl]);
  return <div ref={root} className="hd-product-photos" aria-label={'Captured photos of '+name}/>;
}
