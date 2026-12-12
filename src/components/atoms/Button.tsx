import type { ButtonHTMLAttributes, CSSProperties } from 'react';
import { theme } from '@/constants/theme';

type ButtonVariant = 'primary' | 'success' | 'ghost';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
}

const variants: Record<ButtonVariant, CSSProperties> = {
  primary: {
    background: 'linear-gradient(180deg, #ff7a7a 0%, #b94848 100%)',
    color: '#fff7f7',
    border: '1px solid #cf6a6a',
    boxShadow: '0 6px 16px rgba(185, 72, 72, 0.25)',
  },
  success: {
    background: 'linear-gradient(180deg, #4fbf88 0%, #3a9e6e 100%)',
    color: '#f3fff9',
    border: '1px solid #63c996',
    boxShadow: '0 6px 16px rgba(58, 158, 110, 0.2)',
  },
  ghost: {
    backgroundColor: theme.surfaceAlt,
    color: theme.highlight,
    border: `1px solid ${theme.border}`,
  },
};

export function Button({ variant = 'primary', disabled, style, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled}
      style={{
        padding: '10px 20px',
        borderRadius: '8px',
        fontWeight: 700,
        fontSize: '0.95rem',
        cursor: disabled ? 'not-allowed' : 'pointer',
        transition: 'transform 0.15s ease, filter 0.15s ease',
        ...variants[variant],
        ...(disabled
          ? {
              background: theme.border,
              color: '#9aa8a1',
              border: `1px solid ${theme.border}`,
              boxShadow: 'none',
            }
          : {}),
        ...style,
      }}
    />
  );
}
