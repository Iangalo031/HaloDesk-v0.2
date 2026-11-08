'use client';
import {useEffect,useRef} from 'react';
import {mountProductPhotos} from '@/lib/product-gallery-view';

export default function ProductPhotos({href,name}:{href:string;name:string}) {
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>root.current?mountProductPhotos(root.current,href,name):undefined,[href,name]);
  return <div ref={root} className="hd-product-photos" aria-label={'Captured photos of '+name}/>;
}
