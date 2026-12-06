import type { HTMLAttributes } from 'react';

type MathProps = HTMLAttributes<MathMLElement>;

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      math: MathProps & { display?: 'inline' | 'block' };
      mi: MathProps & { mathvariant?: 'normal' };
      mn: MathProps;
      mo: MathProps;
      mrow: MathProps;
      mfrac: MathProps & { linethickness?: string };
      msup: MathProps;
      msub: MathProps;
      munderover: MathProps;
    }
  }
}
