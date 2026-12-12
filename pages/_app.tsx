import type { AppProps } from 'next/app';
import { christmasFont } from '@/constants/fonts';
import '@/styles/globals.css';

export default function App({ Component, pageProps }: AppProps) {
  return (
    <div className={christmasFont.variable}>
      <Component {...pageProps} />
    </div>
  );
}
