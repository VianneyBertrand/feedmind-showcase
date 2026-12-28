// Le paquet publié designmd-live@0.1.3 n'embarque pas de déclarations pour
// ./next-config (la v2 locale en aura). Déclaration minimale en attendant la
// publication de la 0.1.4.
declare module 'designmd-live/next-config' {
  import type { NextConfig } from 'next';
  export function withDesignmdLive(config: NextConfig): NextConfig;
}
