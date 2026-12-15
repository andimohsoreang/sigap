import { cn } from '@/lib/utils';
import { Camera, Music2, ThumbsUp, type LucideIcon } from 'lucide-react';

/** Ikon platform media sosial (X ditulis huruf karena lucide tidak punya logonya). */
const ICON: Record<string, LucideIcon | null> = { instagram: Camera, x: null, facebook: ThumbsUp, tiktok: Music2 };

export function PlatformIcon({ platform, className }: { platform: string; className?: string }) {
    const Icon = ICON[platform];
    if (!Icon) return <span className={cn('inline-flex items-center justify-center text-[11px] leading-none font-bold', className)}>X</span>;
    return <Icon className={className} aria-hidden="true" />;
}
