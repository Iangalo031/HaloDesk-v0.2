import type {ReactNode} from 'react';
import styles from './landing-dolly.module.css';

export default function LandingDollySurface({name,children}:{name:string;children:ReactNode}){
  return <div className={styles.viewport}><div className={styles.surface} data-landing-dolly-surface={name}>{children}</div></div>;
}
