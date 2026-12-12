import { useState } from 'react';
import { getItemIconUrl } from '@/lib/riotAssets';

interface ItemIconProps {
  itemId: number;
  size?: number;
}

export function ItemIcon({ itemId, size = 20 }: ItemIconProps) {
  const [hidden, setHidden] = useState(false);

  if (!itemId || itemId <= 0 || hidden) {
    return (
      <div
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderRadius: 3,
          backgroundColor: '#132f4a',
        }}
      />
    );
  }

  return (
    <img
      src={getItemIconUrl(itemId)}
      alt="item"
      loading="lazy"
      onError={() => setHidden(true)}
      style={{
        width: size,
        height: size,
        borderRadius: 3,
        backgroundColor: '#111',
      }}
    />
  );
}
