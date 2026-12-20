// Button: primary (default) / secondary / ghost / danger / link. Never uses the disabled attribute:
// disabled and loading set aria-disabled, keep focus, and swallow clicks (no double submit, focus not lost).
import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link';
type Common = { variant?: ButtonVariant; size?: 'md' | 'lg'; block?: boolean; icon?: ReactNode };
export type ButtonProps = Common & ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Shows a spinner, sets aria-disabled and ignores clicks. Use while a request runs. */
  loading?: boolean;
};

export const btnClass = ({ variant = 'primary', size = 'md', block }: Common, extra?: string) =>
  ['btn', variant !== 'primary' && variant, size === 'lg' && 'lg', block && 'block', extra].filter(Boolean).join(' ');

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, block, icon, loading, disabled, className, onClick, type = 'button', children, ...rest }, ref) {
  const inert = !!(loading || disabled);
  const click = (e: MouseEvent<HTMLButtonElement>) => {
    if (inert) { e.preventDefault(); return; } // also blocks form submit
    onClick?.(e);
  };
  return (
    <button ref={ref} type={type} className={btnClass({ variant, size, block }, (loading ? 'is-loading ' : '') + (className ?? ''))}
      aria-disabled={inert || undefined} aria-busy={loading || undefined} onClick={click} {...rest}>
      {icon}{children}
    </button>
  );
});

/** A link that looks like a button (navigation, not an action). */
export function ButtonLink({ variant, size, block, icon, className, children, ...rest }: Common & LinkProps) {
  return <Link className={btnClass({ variant, size, block }, className)} {...rest}>{icon}{children}</Link>;
}
